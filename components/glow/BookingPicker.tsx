"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useApp } from "@/lib/store";
import { groupSlotsByDay } from "@/lib/glow/time";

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
          picks: state.glow?.picks ?? [],
          tickedAddOns: state.tickedAddOns,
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
      <div className="rounded-2xl bg-blush border-2 border-pink p-5 space-y-2" data-testid="booking-success">
        <p className="label-xs">Booked</p>
        <h3 className="font-heading text-[1.6rem] font-light text-dark leading-tight">
          You&apos;re booked for {day.dayLabel} at {day.slots[0].timeLabel} CT.
        </h3>
        <p className="font-body text-[0.9rem] text-dark/70 leading-relaxed">
          We&apos;ll confirm by text and email. Keep your plan handy: your skin consultant will go through it with you.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4" id="book">
      <div>
        <p className="label-xs mb-1">Free online consultation</p>
        <h3 className="font-heading text-[1.6rem] font-light text-dark leading-tight">Pick a time that suits you</h3>
        <p className="font-mono text-[10px] text-gray mt-1">{minutes ? `${minutes} minutes · ` : ""}free · times in Central Time (CT)</p>
      </div>

      {message && <p className="font-body text-[0.85rem] text-pink" role="alert">{message}</p>}

      {status === "loading" && <p className="font-mono text-[11px] text-gray">Loading available times…</p>}

      {status === "empty" && (
        <p className="font-body text-[0.9rem] text-dark/70" data-testid="booking-empty">
          Our online diary is full right now. We&apos;ll text you to arrange a time.
        </p>
      )}

      {(status === "ready" || status === "booking") && days.length > 0 && (
        <>
          <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
            {days.map((d, i) => (
              <button
                key={d.dayLabel}
                onClick={() => {
                  setDayIndex(i);
                  setChosen(null);
                }}
                className={`flex-shrink-0 rounded-full px-4 py-2 font-mono text-[11px] border-2 transition-all ${
                  i === dayIndex ? "bg-pink text-white border-pink" : "bg-white text-dark border-gray-200 hover:border-pink/40"
                }`}
              >
                {d.dayLabel}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-2">
            {days[Math.min(dayIndex, days.length - 1)].slots.map((s) => (
              <button
                key={s.iso}
                onClick={() => setChosen(s.iso)}
                className={`rounded-xl py-3 font-mono text-[12px] border-2 transition-all ${
                  chosen === s.iso ? "bg-blush border-pink text-dark" : "bg-gray-50 border-transparent text-dark hover:border-pink/40"
                }`}
              >
                {s.timeLabel}
              </button>
            ))}
          </div>

          <button
            className="btn-pink w-full disabled:opacity-40"
            disabled={!chosen || status === "booking"}
            onClick={book}
          >
            {status === "booking"
              ? "Booking…"
              : chosen
                ? (() => {
                    const [d] = groupSlotsByDay([chosen]);
                    return `Book ${d.dayLabel} at ${d.slots[0].timeLabel} CT →`;
                  })()
                : "Pick a time above"}
          </button>
        </>
      )}
    </div>
  );
}
