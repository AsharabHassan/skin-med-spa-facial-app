import { NextResponse } from "next/server";
import { cancelUnpaidGlowAppointments, freeGlowSlots } from "@/lib/zenoti";
import { isoToChicagoLocal } from "@/lib/glow/zenoti-time";

export const dynamic = "force-dynamic";

const DAYS = 14;
const LEAD_MS = 2 * 60 * 60 * 1000; // no same-hour bookings: Romana needs notice

/** Romana's free Christmas Glow times in Zenoti for the next two weeks. */
export async function GET() {
  // Release slots whose $50 was not paid within 2 hours, so they show as free again.
  await cancelUnpaidGlowAppointments().catch((err) => console.error("Auto-cancel failed:", err));

  const now = Date.now();
  const dates: string[] = [];
  for (let d = 0; d < DAYS; d++) dates.push(isoToChicagoLocal(new Date(now + d * 864e5).toISOString()).slice(0, 10));
  const slots = await freeGlowSlots(dates);
  return NextResponse.json({ slots: slots.filter((s) => Date.parse(s) >= now + LEAD_MS) });
}
