"use client";

import { useEffect, useState } from "react";
import { STORAGE_KEY } from "@/lib/persist";
import { groupSlotsByDay } from "@/lib/glow/time";
import { PLAN_TOKEN_KEY } from "@/components/glow/BookingPicker";
import { CLINIC } from "@/lib/glow/copy";

type View =
  | { kind: "checking" }
  | { kind: "paid"; startTime: string }
  | { kind: "unpaid"; payUrl: string }
  | { kind: "error" };

const doneKey = (t: string) => `christmas-glow-paid-${t.slice(-32)}`;

/** Zenoti sends the guest here after the $50 deposit page. */
export default function PaidPage() {
  const [view, setView] = useState<View>({ kind: "checking" });

  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("t");
    if (!t) return setView({ kind: "error" });
    const already = sessionStorage.getItem(doneKey(t));
    if (already) return setView({ kind: "paid", startTime: already });

    (async () => {
      try {
        const res = await fetch("/api/treatment/paid", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ t, plan: sessionStorage.getItem(PLAN_TOKEN_KEY) || undefined }),
        });
        if (!res.ok) return setView({ kind: "error" });
        const data = await res.json();
        if (!data.paid) return setView({ kind: "unpaid", payUrl: data.payUrl });

        sessionStorage.setItem(doneKey(t), data.startTime);
        try {
          // Show the booking on the plan screen too.
          const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY) || "null");
          if (saved) sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ ...saved, booking: { startTime: data.startTime, kind: "treatment" } }));
        } catch {}
        const fbq = (window as unknown as { fbq?: (...a: unknown[]) => void }).fbq;
        fbq?.("track", "Schedule");
        fbq?.("track", "Purchase", { value: 50, currency: "USD" });
        setView({ kind: "paid", startTime: data.startTime });
      } catch {
        setView({ kind: "error" });
      }
    })();
  }, []);

  return (
    <main className="min-h-screen bg-snow px-5 py-10">
      <div className="max-w-[440px] mx-auto space-y-5" aria-live="polite">
        <p className="font-heading text-[15px] text-gray">{CLINIC.name}, McKinney</p>

        {view.kind === "checking" && (
          <h1 className="font-heading text-[1.8rem] leading-tight text-dark">Checking your deposit…</h1>
        )}

        {view.kind === "paid" &&
          (() => {
            const [day] = groupSlotsByDay([view.startTime]);
            return (
              <section className="rounded-[18px] bg-pine text-white p-6 space-y-3" data-testid="paid-success">
                <p className="text-[14px] font-semibold text-white/80">Deposit paid</p>
                <h1 className="font-heading text-[1.8rem] leading-tight">
                  You&apos;re booked for {day.dayLabel} at {day.slots[0].timeLabel} CT.
                </h1>
                <p className="text-[15px] text-white/85 leading-relaxed">
                  Your $50 deposit comes off your treatment on the day. We&apos;ve emailed your confirmation and your plan.
                  See you at {CLINIC.address}.
                </p>
                <p className="text-[14px] text-white/85">
                  Need to move your time? Call <a className="underline" href="tel:+12149359697">{CLINIC.phone}</a>.
                </p>
              </section>
            );
          })()}

        {view.kind === "unpaid" && (
          <section className="rounded-[18px] bg-white border border-line p-6 space-y-3">
            <h1 className="font-heading text-[1.8rem] leading-tight text-dark">Your deposit hasn&apos;t gone through yet</h1>
            <p className="text-[15px] text-dark/80 leading-relaxed">
              We&apos;re holding your time for 2 hours. Pay the $50 deposit to confirm it; after that the time is released.
            </p>
            <a className="btn-pink" href={view.payUrl}>Pay $50 deposit</a>
          </section>
        )}

        {view.kind === "error" && (
          <section className="rounded-[18px] bg-white border border-line p-6 space-y-3">
            <h1 className="font-heading text-[1.8rem] leading-tight text-dark">We couldn&apos;t check your deposit</h1>
            <p className="text-[15px] text-dark/80 leading-relaxed">
              If you paid, your booking is safe. Call us on{" "}
              <a className="text-pink font-semibold" href="tel:+12149359697">{CLINIC.phone}</a> and we&apos;ll confirm it.
            </p>
          </section>
        )}

        <a href="/" className="block text-center text-[14px] font-semibold text-pink underline underline-offset-4">
          Back to my plan
        </a>
      </div>
    </main>
  );
}
