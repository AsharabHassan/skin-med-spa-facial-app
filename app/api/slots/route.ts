import { NextResponse } from "next/server";
import { getFreeSlots } from "@/lib/ghl-calendar";

export const dynamic = "force-dynamic";

const DAYS = 14;

export async function GET() {
  const now = Date.now();
  const slots = await getFreeSlots(now, now + DAYS * 24 * 60 * 60 * 1000);
  const minutes = Number(process.env.GHL_CONSULT_MINUTES) || 30;
  return NextResponse.json({ slots: slots.filter((s) => Date.parse(s) > now), minutes });
}
