import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { addNote, createAppointment, upsertContact } from "@/lib/ghl-calendar";
import { buildPlan } from "@/lib/glow/plan";
import { planSummaryText } from "@/lib/glow/summary";
import type { TreatmentId } from "@/lib/glow/menu";

const TAGS = ["christmas-glow-2026", "online-consultation-booked"];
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
});

export async function POST(req: NextRequest) {
  let parsed;
  try {
    parsed = bodySchema.safeParse(await req.json());
  } catch {
    return NextResponse.json({ error: "bad-request" }, { status: 400 });
  }
  if (!parsed.success) return NextResponse.json({ error: "bad-request" }, { status: 400 });

  const { startTime, lead, picks, tickedAddOns, summary } = parsed.data;
  if (Date.parse(startTime) <= Date.now()) {
    return NextResponse.json({ error: "bad-request" }, { status: 400 });
  }

  try {
    const contactId = await upsertContact(lead, TAGS);
    const booked = await createAppointment(contactId, startTime, TITLE);
    if (!booked.ok) {
      return booked.slotTaken
        ? NextResponse.json({ error: "slot-taken" }, { status: 409 })
        : NextResponse.json({ error: "booking-failed" }, { status: 502 });
    }
    const plan = buildPlan(picks, tickedAddOns as TreatmentId[]);
    await addNote(contactId, planSummaryText(plan, tickedAddOns, summary));
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Booking error:", err);
    return NextResponse.json({ error: "booking-failed" }, { status: 502 });
  }
}
