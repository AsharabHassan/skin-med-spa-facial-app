"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useApp } from "@/lib/store";
import { groupSlotsByDay } from "@/lib/glow/time";
import { planInputs, tierName } from "@/lib/glow/packages";
import { buildMarkers, toPdfMarkers } from "@/lib/glow/face-map";

type Status = "loading" | "ready" | "empty" | "booking" | "booked";

export default function BookingPicker() {
  const { state, dispatch } = useApp();
  const [slots, setSlots] = useState<string[]>([]);
  const [status, setStatus] = useState<Status>(state.booking ? "booked" : "loading");
  const [dayIndex, setDayIndex] = useState(0);
  const [chosen, setChosen] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [minutes, setMinutes] = useState<number | null>(null);

  const days = useMemo(() => groupSlotsByDay(slots), [slots]);

  const loadSlots = useCallback(async () => {
    setStatus("loading");
    try {
      const res = await fetch("/api/slots", { cache: "no-store" });
      const data = await res.json();
      const list: string[] = Array.isArray(data.slots) ? data.slots : [];
      setSlots(list);
      if (typeof data.minutes === "number") setMinutes(data.minutes);
      setDayIndex(0);
      setChosen(null);
      setStatus(list.length ? "ready" : "empty");
    } catch {
      setStatus("empty");
    }
  }, []);

  useEffect(() => {
    if (!state.booking) loadSlots();
  }, [loadSlots, state.booking]);

  async function book() {
    if (!chosen || !state.leadData) return;
    setStatus("booking");
    setMessage(null);
    try {
      const res = await fetch("/api/book", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          startTime: chosen,
          lead: state.leadData,
          ...(state.glow ? planInputs(state.glow, state.tier, state.tickedAddOns) : { picks: [], tickedAddOns: [] }),
          tier: state.tier,
          markers: state.glow ? toPdfMarkers(buildMarkers(state.glow, state.tier)) : [],
          summary: state.glow?.overallSummary ?? "",
        }),
      });
      if (res.ok) {
        dispatch({ type: "SET_BOOKING", startTime: chosen });
        setStatus("booked");
        const fbq = (window as unknown as { fbq?: (...a: unknown[]) => void }).fbq;
        fbq?.("track", "Schedule");
        return;
      }
      if (res.status === 409) {
        setMessage("That time was just taken, please pick another.");
        await loadSlots();
        return;
      }
      setMessage("We couldn't book that just now. Please try again, or call us on (214) 935-9697.");
      setStatus("ready");
    } catch {
      setMessage("We couldn't book that just now. Please try again, or call us on (214) 935-9697.");
      setStatus("ready");
    }
  }

  if (status === "booked" && state.booking) {
    const [day] = groupSlotsByDay([state.booking.startTime]);
    return (
      <section className="rounded-[18px] bg-pine text-white p-6 space-y-2" data-testid="booking-success" id="book" aria-live="polite">
        <p className="text-[14px] font-semibold text-white/80">{tierName(state.tier)} package reserved</p>
        <h2 className="font-heading text-[1.7rem] leading-tight">
          You&apos;re booked for {day.dayLabel} at {day.slots[0].timeLabel} CT.
        </h2>
        <p className="text-[15px] text-white/85 leading-relaxed">
          Your skin consultant will call you then to confirm your package and book your first treatment. We&apos;ll confirm by email.
        </p>
      </section>
    );
  }

  const day = days[Math.min(dayIndex, days.length - 1)];

  return (
    <section className="rounded-[18px] bg-white border border-line p-5 space-y-5 scroll-mt-6" id="book" aria-labelledby="book-title">
      <div className="space-y-1">
        <h2 id="book-title" className="font-heading text-[1.6rem] leading-tight text-dark">Reserve your {tierName(state.tier)} package</h2>
        <p className="text-[14px] text-gray">
          Pick a time for a free {minutes ? `${minutes}-minute ` : ""}call. Your skin consultant confirms your package,
          holds your Christmas prices and books your first treatment. Times are Central Time.
        </p>
      </div>

      {message && <p className="text-[14px] font-semibold text-pink" role="alert">{message}</p>}

      {status === "loading" && <p className="text-[14px] text-gray">Loading available times…</p>}

      {status === "empty" && (
        <p className="text-[15px] text-dark/80" data-testid="booking-empty">
          Our online diary is full right now. We&apos;ll text you to arrange a time.
        </p>
      )}

      {(status === "ready" || status === "booking") && days.length > 0 && (
        <>
          <div className="space-y-2">
            <p className="label-xs">1. Choose a day</p>
            <div className="flex gap-2 overflow-x-auto pb-1 -mx-5 px-5 snap-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {days.map((d, i) => {
                const [wk, ...rest] = d.dayLabel.split(", ");
                const on = i === dayIndex;
                return (
                  <button
                    key={d.dayLabel}
                    onClick={() => {
                      setDayIndex(i);
                      setChosen(null);
                    }}
                    aria-pressed={on}
                    className={`snap-start flex-shrink-0 w-[72px] rounded-[14px] py-2.5 border-[1.5px] text-center transition-colors ${
                      on ? "bg-pink text-white border-pink" : "bg-white text-dark border-line hover:border-pink"
                    }`}
                  >
                    <span className="block text-[12px] font-semibold opacity-80">{wk}</span>
                    <span className="block text-[15px] font-bold">{rest.join(", ")}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <p className="label-xs">2. Choose a time</p>
            <div className="grid grid-cols-3 gap-2">
              {day.slots.map((s) => (
                <button
                  key={s.iso}
                  onClick={() => setChosen(s.iso)}
                  aria-pressed={chosen === s.iso}
                  className={`min-h-[48px] rounded-[12px] text-[15px] font-semibold border-[1.5px] transition-colors tabular-nums ${
                    chosen === s.iso ? "bg-blush border-pink text-pink" : "bg-white border-line text-dark hover:border-pink"
                  }`}
                >
                  {s.timeLabel}
                </button>
              ))}
            </div>
          </div>

          <button className="btn-pink" disabled={!chosen || status === "booking"} onClick={book}>
            {status === "booking"
              ? "Booking…"
              : chosen
                ? (() => {
                    const [d] = groupSlotsByDay([chosen]);
                    return `Book ${d.dayLabel} at ${d.slots[0].timeLabel}`;
                  })()
                : "Choose a time to book"}
          </button>
        </>
      )}
    </section>
  );
}
