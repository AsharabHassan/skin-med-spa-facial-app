import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { addTags, sendEmail, sendSms, upsertContact } from "@/lib/ghl-calendar";
import { allow, clientIp } from "@/lib/rate-limit";
import { buildPlan, formatUsd } from "@/lib/glow/plan";
import { planEmailHtml } from "@/lib/glow/ghl-fields";
import { openData, openPlan } from "@/lib/glow/plan-link";
import { groupSlotsByDay } from "@/lib/glow/time";
import { tierName } from "@/lib/glow/packages";
import { treatmentBookedEmail, treatmentOfficeEmail } from "@/lib/glow/emails";
import type { TreatmentId } from "@/lib/glow/menu";
import { createPaymentLink, isInvoicePaid } from "@/lib/zenoti";

type PayToken = {
  inv: string;
  start: string;
  cid: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  tier: "essential" | "recommended" | "ultimate";
};

const bodySchema = z.object({ t: z.string().max(2000), plan: z.string().max(8000).optional() });
const WEEK = 7 * 864e5;

/** Called when Zenoti sends the guest back: checks the $50 really arrived, then confirms by email. */
export async function POST(req: NextRequest) {
  if (!allow(`treatment-paid:${clientIp(req)}`, 20, 60 * 60 * 1000)) {
    return NextResponse.json({ error: "too-many" }, { status: 429 });
  }
  let parsed;
  try {
    parsed = bodySchema.safeParse(await req.json());
  } catch {
    return NextResponse.json({ error: "bad-request" }, { status: 400 });
  }
  const token = parsed.success ? openData<PayToken>(parsed.data.t, WEEK) : null;
  if (!parsed.success || !token) return NextResponse.json({ error: "bad-request" }, { status: 400 });
  const origin = new URL(req.url).origin;

  try {
    if (!(await isInvoicePaid(token.inv))) {
      const payUrl = await createPaymentLink(token.inv, `${origin}/paid?t=${parsed.data.t}`);
      return NextResponse.json({ paid: false, payUrl });
    }
  } catch (err) {
    console.error("Payment check failed:", err);
    return NextResponse.json({ error: "check-failed" }, { status: 502 });
  }

  await addTags(token.cid, ["glow-deposit-paid"]);
  await sendConfirmations(token, parsed.data.plan, origin).catch((err) => console.error("Confirmation emails failed:", err));
  return NextResponse.json({ paid: true, startTime: token.start, tier: token.tier });
}

async function sendConfirmations(t: PayToken, planToken: string | undefined, origin: string) {
  const saved = planToken ? openPlan(planToken) : null;
  const plan = saved ? buildPlan(saved.picks, saved.tickedAddOns as TreatmentId[]) : null;
  const planHtml = plan && saved ? planEmailHtml(plan, saved.tickedAddOns) : "";
  const pdfUrl = planToken && saved ? `${origin}/api/plan-pdf/${planToken}` : origin;
  const [day] = groupSlotsByDay([t.start]);
  const when = `${day.dayLabel} at ${day.slots[0].timeLabel} CT`;
  const packageName = tierName(t.tier);

  await sendSms(
    t.cid,
    `Hi ${t.firstName}, your $50 deposit is paid and your Christmas Glow appointment at SKIN Med Spa McKinney is booked for ${when}. ` +
      `Your deposit comes off your treatment on the day. Questions or changes? Call (214) 935-9697.`
  );

  const mine = treatmentBookedEmail({ firstName: t.firstName, when, packageName, planHtml, pdfUrl });
  await sendEmail({ contactId: t.cid, subject: mine.subject, html: mine.html, ...(saved ? { attachments: [pdfUrl] } : {}) });

  const office = process.env.BACK_OFFICE_EMAIL;
  if (!office) return;
  const officeId = await upsertContact(
    { firstName: "SKIN", lastName: "Back Office", email: office, phone: "", marketingConsent: false },
    ["internal-back-office"]
  );
  const mail = treatmentOfficeEmail({
    name: `${t.firstName} ${t.lastName}`.trim(),
    phone: t.phone,
    email: t.email,
    when,
    total: plan ? `${formatUsd(plan.total)} (${packageName} package)` : `${packageName} package`,
    planHtml,
    pdfUrl,
  });
  await sendEmail({ contactId: officeId, subject: mail.subject, html: mail.html, ...(saved ? { attachments: [pdfUrl] } : {}) });
}
