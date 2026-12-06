import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { allow, clientIp } from "@/lib/rate-limit";
import { openData } from "@/lib/glow/plan-link";
import { confirmDeposit, type DepositBooking } from "@/lib/glow/confirm-deposit";
import { createPaymentLink, isInvoicePaid } from "@/lib/zenoti";

type PayToken = DepositBooking;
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

  await confirmDeposit(token, parsed.data.plan, origin).catch((err) => console.error("Deposit confirmation failed:", err));
  return NextResponse.json({ paid: true, startTime: token.start, tier: token.tier });
}
