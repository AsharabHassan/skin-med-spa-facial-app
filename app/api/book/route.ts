import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { addNote, addTags, createAppointment, sendEmail, upsertContact } from "@/lib/ghl-calendar";
import { bookedEmail, backOfficeEmail } from "@/lib/glow/emails";
import { groupSlotsByDay } from "@/lib/glow/time";
import { formatUsd } from "@/lib/glow/plan";
import { allow, clientIp } from "@/lib/rate-limit";
import { buildPlan } from "@/lib/glow/plan";
import { planSummaryText } from "@/lib/glow/summary";
import { planContactFields, planEmailHtml } from "@/lib/glow/ghl-fields";
import { sealPlan } from "@/lib/glow/plan-link";
import type { TreatmentId } from "@/lib/glow/menu";
import { tierName } from "@/lib/glow/packages";
import { pdfMarkersSchema } from "@/lib/glow/face-map";

const LEAD_TAG = "christmas-glow-2026";
const BOOKED_TAG = "online-consultation-booked";
const TITLE = "Christmas Glow – Free Online Consultation";

const bodySchema = z.object({
  startTime: z.string().refine((s) => !Number.isNaN(Date.parse(s)), "bad date"),
  lead: z.object({
    firstName: z.string().min(1).max(60),
    lastName: z.string().max(60).default(""),
    email: z.string().email(),
    phone: z.string().min(7).max(25),
    marketingConsent: z.boolean().default(false),
  }),
  picks: z.array(z.object({ id: z.string(), reason: z.string().max(400) })).max(8).default([]),
  tickedAddOns: z.array(z.string()).max(4).default([]),
  summary: z.string().max(1200).default(""),
  tier: z.enum(["essential", "recommended", "ultimate"]).default("recommended"),
  markers: pdfMarkersSchema,
});

export async function POST(req: NextRequest) {
  if (!allow(`book:${clientIp(req)}`, 3, 60 * 60 * 1000)) {
    return NextResponse.json({ error: "too-many" }, { status: 429 });
  }
  let parsed;
  try {
    parsed = bodySchema.safeParse(await req.json());
  } catch {
    return NextResponse.json({ error: "bad-request" }, { status: 400 });
  }
  if (!parsed.success) return NextResponse.json({ error: "bad-request" }, { status: 400 });

  const { startTime, lead, picks, tickedAddOns, summary, tier, markers } = parsed.data;
  const packageName = tierName(tier);
  if (Date.parse(startTime) <= Date.now()) {
    return NextResponse.json({ error: "bad-request" }, { status: 400 });
  }

  try {
    // Save the final plan (with ticked add-ons) so the back-office reminder shows it.
    const plan = buildPlan(picks, tickedAddOns as TreatmentId[]);
    const pdfUrl = `${new URL(req.url).origin}/api/plan-pdf/${sealPlan({ firstName: lead.firstName, picks, tickedAddOns, summary, markers })}`;
    const contactId = await upsertContact(lead, [LEAD_TAG], planContactFields({ plan, tickedAddOns, summary, pdfUrl }));
    const booked = await createAppointment(contactId, startTime, TITLE);
    if (!booked.ok) {
      return booked.slotTaken
        ? NextResponse.json({ error: "slot-taken" }, { status: 409 })
        : NextResponse.json({ error: "booking-failed" }, { status: 502 });
    }
    await addTags(contactId, [BOOKED_TAG]);
    await addNote(contactId, `Package chosen: ${packageName}

${planSummaryText(plan, tickedAddOns, summary)}`);
    await sendBookingEmails({ contactId, lead, startTime, plan, tickedAddOns, pdfUrl, packageName });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Booking error:", err);
    return NextResponse.json({ error: "booking-failed" }, { status: 502 });
  }
}

async function sendBookingEmails(i: {
  contactId: string;
  lead: { firstName: string; lastName: string; email: string; phone: string; marketingConsent: boolean };
  startTime: string;
  plan: ReturnType<typeof buildPlan>;
  tickedAddOns: string[];
  pdfUrl: string;
  packageName: string;
}): Promise<void> {
  try {
    const [day] = groupSlotsByDay([i.startTime]);
    const when = `${day.dayLabel} at ${day.slots[0].timeLabel} CT`;
    const planHtml = planEmailHtml(i.plan, i.tickedAddOns);

    const mine = bookedEmail({ firstName: i.lead.firstName, when, phone: i.lead.phone, planHtml, pdfUrl: i.pdfUrl });
    await sendEmail({ contactId: i.contactId, subject: mine.subject, html: mine.html, attachments: [i.pdfUrl] });

    const office = process.env.BACK_OFFICE_EMAIL;
    if (!office) return;
    const officeId = await upsertContact(
      { firstName: "SKIN", lastName: "Back Office", email: office, phone: "", marketingConsent: false },
      ["internal-back-office"]
    );
    const mail = backOfficeEmail({
      name: `${i.lead.firstName} ${i.lead.lastName}`.trim(),
      phone: i.lead.phone,
      email: i.lead.email,
      when,
      total: `${formatUsd(i.plan.total)} (${i.packageName} package)`,
      planHtml,
      pdfUrl: i.pdfUrl,
    });
    await sendEmail({
      contactId: officeId,
      subject: mail.subject,
      html: mail.html,
      attachments: [i.pdfUrl],
      sendAt: new Date(Date.parse(i.startTime) - 15 * 60 * 1000),
    });
  } catch (err) {
    console.error("Booking emails failed:", err);
  }
}
