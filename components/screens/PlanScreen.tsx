"use client";

import { useEffect, useMemo, useRef } from "react";
import { motion } from "framer-motion";
import { useApp } from "@/lib/store";
import { buildPlan, formatUsd, PlanLine } from "@/lib/glow/plan";
import { ANNUAL_RESET } from "@/lib/glow/menu";
import { DISCLAIMER, PRICE_HOLD_LINE } from "@/lib/glow/copy";
import BookingPicker from "@/components/glow/BookingPicker";
import VideoTestimonials from "@/components/trust/VideoTestimonials";
import BeforeAfter from "@/components/trust/BeforeAfter";
import ClinicPhotoGrid from "@/components/trust/ClinicPhotoGrid";
import AwardsStrip from "@/components/trust/AwardsStrip";
import DistanceDisplay from "@/components/trust/DistanceDisplay";

const SEVERITY_PILL: Record<string, string> = {
  healthy: "pill-healthy",
  mild: "pill-mild",
  moderate: "pill-moderate",
};

function sessionsNote(l: PlanLine): string | null {
  if (l.sessions === 1) return null;
  if (l.paidSessions < l.sessions) return `${l.sessions} sessions for the price of ${l.paidSessions}`;
  return `${l.sessions} sessions × ${formatUsd(l.unitPrice)}`;
}

function Line({ line }: { line: PlanLine }) {
  const note = sessionsNote(line);
  return (
    <div className="py-3 border-b border-gray-100 last:border-b-0">
      <div className="flex justify-between items-baseline gap-3">
        <p className="font-heading text-[1.05rem] font-semibold text-dark">{line.name}</p>
        <p className="font-mono text-[13px] text-dark flex-shrink-0">{formatUsd(line.lineTotal)}</p>
      </div>
      {note && <p className="font-mono text-[10px] text-gray mt-0.5">{note}</p>}
      <p className="font-body text-[0.85rem] text-dark/60 mt-1 leading-relaxed">{line.reason}</p>
    </div>
  );
}

export default function PlanScreen() {
  const { state, dispatch } = useApp();
  const { glow, leadData, imageDataUrl, tickedAddOns } = state;
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (!glow) dispatch({ type: "SET_SCREEN", screen: "landing" });
  }, [glow, dispatch]);

  const plan = useMemo(() => (glow ? buildPlan(glow.picks, tickedAddOns) : null), [glow, tickedAddOns]);
  if (!glow || !plan) return null;

  const pdfPayload = JSON.stringify({
    firstName: leadData?.firstName ?? "",
    picks: glow.picks,
    tickedAddOns,
    summary: glow.overallSummary,
  });

  return (
    <div className="screen pb-12">
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.5 }} className="w-full space-y-6">
        {/* Header */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="label-xs">Pre-consultation skin scan</span>
            <span className="font-mono text-[9px] text-gray/40 tracking-wider uppercase">{glow.skinType} skin</span>
          </div>
          <div className="w-full h-px bg-gray-100" />
          <h2 className="font-heading text-[2.4rem] font-light text-dark leading-[1.0]">
            {leadData?.firstName ? `${leadData.firstName}'s` : "Your"}
            <br />
            <span className="text-pink">Christmas Glow Plan.</span>
          </h2>
        </div>

        {imageDataUrl && <img src={imageDataUrl} alt="Your selfie" className="w-full rounded-2xl" />}

        {/* Skin read */}
        <div className="border-l-2 border-pink/30 pl-4 py-1 space-y-1.5">
          <p className="label-xs">{imageDataUrl ? "What we see" : "Based on your answers"}</p>
          <p className="font-body text-[0.95rem] text-dark/70 leading-relaxed">{glow.overallSummary}</p>
        </div>

        <div className="space-y-1">
          {glow.dimensions.map((d) => (
            <div key={d.id} className="flex items-center justify-between py-2 border-b border-gray-50">
              <span className="font-mono text-[11px] text-dark/70">{d.name}</span>
              <span className={SEVERITY_PILL[d.severity]}>{d.severity}</span>
            </div>
          ))}
        </div>

        {/* The plan */}
        <div className="rounded-2xl border-2 border-pink/30 p-5 space-y-5" data-testid="glow-plan">
          <div>
            <p className="label-xs mb-1">Before Christmas</p>
            {plan.beforeChristmas.map((l) => <Line key={l.id} line={l} />)}
          </div>

          {plan.fromJanuary.length > 0 && (
            <div>
              <p className="label-xs mb-1">From January</p>
              {plan.fromJanuary.map((l) => <Line key={l.id} line={l} />)}
            </div>
          )}

          <div>
            <p className="label-xs mb-2">Add to your plan</p>
            <div className="space-y-2">
              {plan.addOns.map((l) => {
                const on = tickedAddOns.includes(l.id);
                return (
                  <button
                    key={l.id}
                    onClick={() => dispatch({ type: "TOGGLE_ADD_ON", id: l.id })}
                    aria-pressed={on}
                    className={`w-full text-left rounded-xl p-3 border-2 transition-all flex gap-3 items-start ${
                      on ? "bg-blush border-pink" : "bg-gray-50 border-transparent hover:border-pink/30"
                    }`}
                  >
                    <span
                      className={`mt-0.5 w-5 h-5 rounded-md border-2 flex items-center justify-center flex-shrink-0 ${
                        on ? "border-pink bg-pink text-white" : "border-gray-300"
                      }`}
                    >
                      {on && <span className="text-[11px]">✓</span>}
                    </span>
                    <span className="flex-1">
                      <span className="flex justify-between gap-3">
                        <span className="font-heading text-[0.98rem] font-semibold text-dark">{l.name}</span>
                        <span className="font-mono text-[12px] text-dark">{formatUsd(l.lineTotal)}</span>
                      </span>
                      {sessionsNote(l) && <span className="block font-mono text-[10px] text-gray">{sessionsNote(l)}</span>}
                      <span className="block font-body text-[0.8rem] text-dark/55 mt-0.5">{l.reason}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-3 border-t-2 border-dark/10 flex justify-between items-baseline">
            <span className="font-heading text-[1.2rem] font-semibold text-dark">Plan total</span>
            <span className="font-heading text-[1.6rem] font-semibold text-pink" data-testid="plan-total">
              {formatUsd(plan.total)}
            </span>
          </div>
          <p className="font-mono text-[10px] text-gray">
            Or do the whole year: {ANNUAL_RESET.name}, {formatUsd(ANNUAL_RESET.price)}
          </p>
          <p className="font-body text-[0.85rem] text-dark font-semibold leading-relaxed">{PRICE_HOLD_LINE}</p>
        </div>

        {/* PDF (form POST so it opens inside Instagram / Facebook browsers) */}
        <form ref={formRef} method="POST" action="/api/plan-pdf" target="_blank">
          <input type="hidden" name="payload" value={pdfPayload} />
          <button type="submit" className="btn-outline w-full">Download my plan (PDF)</button>
        </form>

        <div className="w-full h-px bg-gradient-to-r from-transparent via-pink to-transparent" />

        <BookingPicker />

        <div className="w-full h-px bg-gradient-to-r from-transparent via-pink to-transparent my-2" />
        <VideoTestimonials />
        <BeforeAfter />
        <AwardsStrip />
        <ClinicPhotoGrid />
        <DistanceDisplay />

        <p className="font-mono text-[9px] text-gray text-center leading-relaxed">{DISCLAIMER}</p>

        {!state.booking && (
          <a href="#book" className="btn-pink w-full text-center block">
            Book my free online consultation →
          </a>
        )}
      </motion.div>
    </div>
  );
}
