import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { upsertContact } from "@/lib/ghl-calendar";
import { allow, clientIp } from "@/lib/rate-limit";
import { buildPlan, formatUsd } from "@/lib/glow/plan";
import { planSummaryText } from "@/lib/glow/summary";
import { planContactFields } from "@/lib/glow/ghl-fields";
import { sealData, sealPlan } from "@/lib/glow/plan-link";
import type { TreatmentId } from "@/lib/glow/menu";
import { tierName } from "@/lib/glow/packages";
import { pdfMarkersSchema } from "@/lib/glow/face-map";
import { bookGlowSlot, cancelInvoice, createPaymentLink, findOrCreateGuest } from "@/lib/zenoti";

const LEAD_TAG = "christmas-glow-2026";
const PENDING_TAG = "glow-deposit-pending";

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

/** Books the Christmas Glow appointment in Zenoti and returns Zenoti's $50 deposit page. */
export async function POST(req: NextRequest) {
  if (!allow(`treatment-book:${clientIp(req)}`, 4, 60 * 60 * 1000)) {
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
  if (Date.parse(startTime) <= Date.now()) return NextResponse.json({ error: "bad-request" }, { status: 400 });
  const packageName = tierName(tier);
  const name = `${lead.firstName} ${lead.lastName}`.trim();

  try {
    const plan = buildPlan(picks, tickedAddOns as TreatmentId[]);
    const notes = [
      `${name}, ${lead.phone}, ${lead.email}.`,
      `${packageName} package, Christmas total ${formatUsd(plan.total)}.`,
      `$50 deposit (non-refundable) taken online; take it off the bill. Unpaid bookings cancel automatically after 2 hours.`,
      planSummaryText(plan, tickedAddOns, ""),
    ].join("\n").slice(0, 1800);

    // Everything that can fail on our side happens before Zenoti holds a slot.
    const origin = new URL(req.url).origin;
    const planToken = sealPlan({ firstName: lead.firstName, picks, tickedAddOns, summary, markers });
    const pdfUrl = `${origin}/api/plan-pdf/${planToken}`;

    const guestId = await findOrCreateGuest(lead);
    const booked = await bookGlowSlot({ guestId, startIso: startTime, notes });
    if (!booked.ok) {
      return booked.slotTaken
        ? NextResponse.json({ error: "slot-taken" }, { status: 409 })
        : NextResponse.json({ error: "booking-failed" }, { status: 502 });
    }

    try {
      const cid = await upsertContact(lead, [LEAD_TAG, PENDING_TAG], planContactFields({ plan, tickedAddOns, summary, pdfUrl }));
      const t = sealData({
        inv: booked.invoiceId,
        start: startTime,
        cid,
        firstName: lead.firstName,
        lastName: lead.lastName,
        email: lead.email,
        phone: lead.phone,
        tier,
      });
      const payUrl = await createPaymentLink(booked.invoiceId, `${origin}/paid?t=${t}`);
      return NextResponse.json({ payUrl, planToken });
    } catch (err) {
      // No way to pay, so don't leave the slot blocked in Romana's diary.
      await cancelInvoice(booked.invoiceId, "Christmas Glow app: booking could not be finished online, slot released.").catch((e) =>
        console.error("Could not release Zenoti booking", booked.invoiceId, e)
      );
      throw err;
    }
  } catch (err) {
    console.error("Treatment booking error:", err);
    return NextResponse.json({ error: "booking-failed" }, { status: 502 });
  }
}
