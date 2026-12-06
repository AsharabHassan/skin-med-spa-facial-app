import { NextRequest, NextResponse } from "next/server";
import { findContactIdByEmail, upsertContact } from "@/lib/ghl-calendar";
import { confirmDeposit } from "@/lib/glow/confirm-deposit";
import { paidGlowAppointments } from "@/lib/zenoti";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Every 15 minutes (Vercel cron): guests who paid the $50 but never came back to /paid
 * still get their confirmation text and emails. Already-confirmed bookings are skipped.
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const origin = new URL(req.url).origin;
  const confirmed: string[] = [];
  for (const b of await paidGlowAppointments()) {
    try {
      const cid =
        (await findContactIdByEmail(b.email)) ??
        (await upsertContact({ ...b, marketingConsent: false }, ["christmas-glow-2026"]));
      const done = await confirmDeposit(
        { inv: b.invoiceId, start: b.startIso, cid, firstName: b.firstName, lastName: b.lastName, email: b.email, phone: b.phone, tier: b.tier },
        undefined,
        origin
      );
      if (done) confirmed.push(b.invoiceId);
    } catch (err) {
      console.error("Background confirmation failed for", b.invoiceId, err);
    }
  }
  return NextResponse.json({ confirmed });
}
