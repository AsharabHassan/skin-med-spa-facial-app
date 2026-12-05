"use client";

import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { useApp } from "@/lib/store";
import { formatUsd, PlanLine } from "@/lib/glow/plan";
import { buildPackages, packageView, planInputs, TIERS, tierName } from "@/lib/glow/packages";
import { ANNUAL_RESET } from "@/lib/glow/menu";
import { DISCLAIMER, PRICE_HOLD_LINE } from "@/lib/glow/copy";
import BookingPicker from "@/components/glow/BookingPicker";
import StepBar from "@/components/glow/StepBar";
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
const SEVERITY_LABEL: Record<string, string> = { healthy: "Looking good", mild: "Mild", moderate: "Worth treating" };

function sessionsNote(l: PlanLine): string | null {
  if (l.sessions === 1) return null;
  if (l.paidSessions < l.sessions) return `${l.sessions} sessions for the price of ${l.paidSessions}`;
  return `${l.sessions} sessions at ${formatUsd(l.unitPrice)}`;
}

/** One menu line: serif name, dotted leader, price. */
function MenuRow({ name, price, muted }: { name: string; price: string; muted?: boolean }) {
  return (
    <div className="flex items-baseline gap-2">
      <span className={`font-heading text-[18px] leading-snug ${muted ? "text-dark/70" : "text-dark"}`}>{name}</span>
      <span aria-hidden="true" className="flex-1 min-w-[16px] border-b-2 border-dotted border-line translate-y-[-4px]" />
      <span className={`font-heading text-[18px] tabular-nums ${muted ? "text-dark/70" : "text-dark"}`}>{price}</span>
    </div>
  );
}

function Line({ line }: { line: PlanLine }) {
  const note = sessionsNote(line);
  return (
    <div className="py-3">
      <MenuRow name={line.name} price={formatUsd(line.lineTotal)} />
      {note && <p className="text-[13px] font-semibold text-pine mt-0.5">{note}</p>}
      <p className="text-[14px] text-gray leading-relaxed mt-1">{line.reason}</p>
    </div>
  );
}

function Season({ title, note, children }: { title: string; note: string; children: React.ReactNode }) {
  return (
    <section className="space-y-0.5">
      <div className="flex items-baseline justify-between gap-3 border-b border-dark/80 pb-1.5">
        <h3 className="font-heading text-[15px] text-dark">{title}</h3>
        <span className="text-[12px] text-gray">{note}</span>
      </div>
      <div className="divide-y divide-line">{children}</div>
    </section>
  );
}

export default function PlanScreen() {
  const { state, dispatch } = useApp();
  const { glow, leadData, imageDataUrl, tickedAddOns } = state;
  const [bookInView, setBookInView] = useState(false);

  useEffect(() => {
    if (!glow) dispatch({ type: "SET_SCREEN", screen: "landing" });
  }, [glow, dispatch]);

  // Hide the sticky booking bar once the time picker is on screen.
  useEffect(() => {
    const el = document.getElementById("book");
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setBookInView(e.isIntersecting), { threshold: 0.15 });
    io.observe(el);
    return () => io.disconnect();
  }, [glow]);

  const tier = state.tier;
  const packages = useMemo(() => (glow ? buildPackages(glow) : null), [glow]);
  const plan = useMemo(() => (glow ? packageView(glow, tier, tickedAddOns) : null), [glow, tier, tickedAddOns]);
  if (!glow || !plan || !packages) return null;

  const chosen = planInputs(glow, tier, tickedAddOns);
  const pdfPayload = JSON.stringify({
    firstName: leadData?.firstName ?? "",
    picks: chosen.picks,
    tickedAddOns: chosen.tickedAddOns,
    summary: glow.overallSummary,
  });
  const packageLabel = `${tierName(tier)} package`;
  const name = leadData?.firstName?.trim();

  return (
    <div className="screen gap-9 pb-32">
      <StepBar step={3} />

      <motion.header
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        className="space-y-4"
      >
        <h1 className="font-heading text-[2.2rem] leading-[1.06] text-dark">
          {name ? `${name}, here is your Christmas Glow Plan` : "Here is your Christmas Glow Plan"}
        </h1>
        <div className="flex gap-4 items-start">
          {imageDataUrl && (
            <img src={imageDataUrl} alt="Your selfie" className="w-16 h-20 rounded-xl object-cover flex-shrink-0" />
          )}
          <p className="text-[15px] text-dark/80 leading-relaxed">{glow.overallSummary}</p>
        </div>
      </motion.header>

      <section className="space-y-2" aria-labelledby="skin-read">
        <h2 id="skin-read" className="label-xs">{imageDataUrl ? "What your scan shows" : "Based on your answers"}</h2>
        <ul className="rounded-[18px] bg-white border border-line divide-y divide-line">
          {glow.dimensions.map((d) => (
            <li key={d.id} className="flex items-center justify-between px-4 py-3">
              <span className="text-[15px] text-dark">{d.name}</span>
              <span className={SEVERITY_PILL[d.severity]}>{SEVERITY_LABEL[d.severity] ?? d.severity}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* Three packages. Recommended is picked by default. */}
      <section className="space-y-3" aria-labelledby="packages-title">
        <h2 id="packages-title" className="font-heading text-[1.5rem] leading-tight text-dark">Choose your package</h2>
        <div role="radiogroup" aria-labelledby="packages-title" className="grid grid-cols-3 gap-2 pt-3">
          {TIERS.map((t) => {
            const on = tier === t.id;
            const p = packages[t.id];
            const count = p.picks.length;
            return (
              <button
                key={t.id}
                role="radio"
                aria-checked={on}
                data-testid={`package-${t.id}`}
                onClick={() => dispatch({ type: "SET_TIER", tier: t.id })}
                className={`relative rounded-[14px] border-[1.5px] px-2 pt-4 pb-3 text-center transition-colors ${
                  on ? "border-pink bg-blush" : "border-line bg-white hover:border-pink"
                }`}
              >
                {t.id === "recommended" && (
                  <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-pine px-2 py-0.5 text-[11px] font-bold text-white">
                    Most popular
                  </span>
                )}
                <span className="block font-heading text-[14px] text-dark">{t.name}</span>
                <span className="block font-heading text-[20px] text-dark tabular-nums mt-1">{formatUsd(p.plan.total)}</span>
                <span className="block text-[12px] text-gray mt-0.5">
                  {count} {count === 1 ? "treatment" : "treatments"}
                </span>
              </button>
            );
          })}
        </div>
        <p className="text-[14px] text-gray">{TIERS.find((t) => t.id === tier)!.tagline}.</p>
      </section>

      {/* The plan: printed like a Christmas menu card */}
      <motion.article
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, delay: 0.15, ease: [0.16, 1, 0.3, 1] }}
        className="relative rounded-[6px] bg-white px-5 pt-7 pb-6 space-y-7 shadow-[0_1px_0_#ECDDE3,0_18px_40px_-24px_rgba(168,50,90,0.35)]"
        data-testid="glow-plan"
      >
        <div aria-hidden="true" className="absolute inset-x-0 top-0 h-1.5 rounded-t-[6px] bg-[repeating-linear-gradient(90deg,#A8325A_0_14px,#24594F_14px_28px)]" />
        <div className="text-center space-y-1">
          <p className="font-heading text-[13px] text-gray">SKIN Med Spa &amp; Laser</p>
          <h2 className="font-heading text-[1.65rem] leading-tight text-dark">{packageLabel}</h2>
          {name && <p className="text-[13px] text-gray">Prepared for {name}</p>}
        </div>

        <Season title="Before Christmas" note="No downtime">
          {plan.beforeChristmas.map((l) => <Line key={l.id} line={l} />)}
        </Season>

        {plan.fromJanuary.length > 0 && (
          <Season title="From January" note="Courses that build">
            {plan.fromJanuary.map((l) => <Line key={l.id} line={l} />)}
          </Season>
        )}

        {plan.extras.length > 0 && (
        <Season title="Add to your plan" note="Optional, or as a gift">
          {plan.extras.map((l) => {
            const on = tickedAddOns.includes(l.id);
            return (
              <button
                key={l.id}
                onClick={() => dispatch({ type: "TOGGLE_ADD_ON", id: l.id })}
                aria-pressed={on}
                className="w-full text-left py-3 flex gap-3 items-start group"
              >
                <span
                  aria-hidden="true"
                  className={`mt-1 w-[22px] h-[22px] rounded-md border-2 flex items-center justify-center flex-shrink-0 transition-colors ${
                    on ? "border-pink bg-pink text-white" : "border-[#D9C3CC] bg-white group-hover:border-pink"
                  }`}
                >
                  {on && (
                    <svg width="12" height="12" viewBox="0 0 12 12" fill="none"><path d="M2 6.5l2.5 2.5L10 3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  )}
                </span>
                <span className="flex-1 min-w-0">
                  <MenuRow name={l.name.replace(" (add-on)", "")} price={formatUsd(l.lineTotal)} muted={!on} />
                  {sessionsNote(l) && <span className="block text-[13px] font-semibold text-pine mt-0.5">{sessionsNote(l)}</span>}
                  <span className="block text-[14px] text-gray mt-0.5">{l.reason}</span>
                </span>
              </button>
            );
          })}
        </Season>
        )}

        <div className="border-t-2 border-dark pt-4 space-y-3">
          <div className="flex items-baseline justify-between">
            <span className="font-heading text-[20px] text-dark">{packageLabel}</span>
            <span className="font-heading text-[2rem] leading-none text-pink tabular-nums" data-testid="plan-total">
              {formatUsd(plan.total)}
            </span>
          </div>
          <p className="text-[14px] text-dark leading-relaxed">{PRICE_HOLD_LINE}</p>
          <p className="text-[13px] text-gray">
            Want the whole year covered? Ask about the {ANNUAL_RESET.name} ({formatUsd(ANNUAL_RESET.price)}) at your consultation.
          </p>
          <a href="#book" className="btn-pink" data-testid="book-package">Book this package</a>
        </div>
      </motion.article>

      <BookingPicker />

      <form method="POST" action="/api/plan-pdf" target="_blank" className="-mt-4">
        <input type="hidden" name="payload" value={pdfPayload} />
        <button type="submit" className="btn-outline">Save my plan as a PDF</button>
      </form>

      <div className="space-y-9 pt-2">
        <VideoTestimonials />
        <BeforeAfter />
        <AwardsStrip />
        <ClinicPhotoGrid />
        <DistanceDisplay />
      </div>

      <p className="text-[12px] text-gray text-center leading-relaxed">{DISCLAIMER}</p>

      {!state.booking && !bookInView && (
        <div className="fixed inset-x-0 bottom-0 z-30 bg-snow/95 backdrop-blur border-t border-line">
          <div className="max-w-[440px] mx-auto px-5 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] flex items-center gap-4">
            <div className="flex-shrink-0">
              <p className="text-[12px] text-gray leading-none">{tierName(tier)}</p>
              <p className="font-heading text-[20px] text-dark tabular-nums">{formatUsd(plan.total)}</p>
            </div>
            <a href="#book" className="btn-pink flex-1 whitespace-nowrap">Book this package</a>
          </div>
        </div>
      )}
    </div>
  );
}
