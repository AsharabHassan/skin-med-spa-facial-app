"use client";

import { motion } from "framer-motion";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useApp } from "@/lib/store";
import { leadSchema, LeadFormData } from "@/lib/validation";
import { buildPlan, formatUsd } from "@/lib/glow/plan";
import StepBar from "@/components/glow/StepBar";

export default function GateScreen() {
  const { state, dispatch } = useApp();
  const hasScan = !!state.glow;

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LeadFormData>({ resolver: zodResolver(leadSchema) });

  function onSubmit(data: LeadFormData) {
    const metaEventId = crypto.randomUUID();

    const getCookie = (name: string) => {
      const match = document.cookie.match(new RegExp("(^| )" + name + "=([^;]+)"));
      return match ? match[2] : null;
    };
    const fbp = getCookie("_fbp");
    const fbc = getCookie("_fbc");

    if (typeof window !== "undefined" && (window as any).fbq) {
      (window as any).fbq("track", "Lead", {}, { eventID: metaEventId });
    }

    fetch("/api/leads", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        firstName: data.firstName,
        lastName: data.lastName,
        email: data.email,
        phone: data.phone,
        marketingConsent: data.marketingConsent,
        glow: state.glow,
        answers: state.answers,
        metaEventId,
        metaEventSourceUrl: window.location.href,
        metaUserAgent: navigator.userAgent,
        metaFbp: fbp,
        metaFbc: fbc,
      }),
    }).catch((err) => console.error("Lead submission error:", err));

    dispatch({
      type: "SET_LEAD",
      lead: {
        firstName: data.firstName,
        lastName: data.lastName,
        email: data.email,
        phone: data.phone,
        marketingConsent: data.marketingConsent,
      },
    });
    dispatch({ type: "SET_SCREEN", screen: "results" });
  }

  const preview = state.glow ? buildPlan(state.glow.picks, []) : null;
  const previewLines = preview ? [...preview.beforeChristmas, ...preview.fromJanuary] : [];

  return (
    <div className="screen gap-7">
      <StepBar step={2} />

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        className="w-full space-y-7"
      >
        <div className="space-y-2">
          <h1 className="font-heading text-[2.15rem] leading-[1.08] text-dark">
            Your Christmas Glow Plan is ready
          </h1>
          <p className="text-[15px] text-gray leading-relaxed">
            {previewLines.length
              ? `We picked ${previewLines.length} treatments for your skin, with Christmas prices. Tell us where to send it.`
              : "Tell us where to send your plan and Christmas prices."}
          </p>
        </div>

        {previewLines.length > 0 && (
          <div className="rounded-[20px] bg-white border border-line px-5 py-4" aria-hidden="true">
            {previewLines.slice(0, 3).map((l) => (
              <div key={l.id} className="flex items-baseline gap-2 py-2">
                <span className="font-heading text-[17px] text-dark">{l.name}</span>
                <span className="flex-1 border-b border-dotted border-line translate-y-[-3px]" />
                <span className="font-heading text-[17px] text-dark blur-[6px] select-none">{formatUsd(l.lineTotal)}</span>
              </div>
            ))}
            <p className="text-[13px] text-gray pt-1">Prices unlock below</p>
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="firstName" className="label-xs">First name</label>
              <input id="firstName" {...register("firstName")} autoComplete="given-name" className="input-field" />
              {errors.firstName && <p className="text-[13px] text-pink">{errors.firstName.message}</p>}
            </div>
            <div className="space-y-1.5">
              <label htmlFor="lastName" className="label-xs">Last name</label>
              <input id="lastName" {...register("lastName")} autoComplete="family-name" className="input-field" />
              {errors.lastName && <p className="text-[13px] text-pink">{errors.lastName.message}</p>}
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="email" className="label-xs">Email</label>
            <input id="email" {...register("email")} type="email" autoComplete="email" inputMode="email" className="input-field" />
            {errors.email && <p className="text-[13px] text-pink">{errors.email.message}</p>}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="phone" className="label-xs">Mobile number</label>
            <input id="phone" {...register("phone")} type="tel" autoComplete="tel" inputMode="tel" placeholder="(214) 555-0100" className="input-field" />
            {errors.phone && <p className="text-[13px] text-pink">{errors.phone.message}</p>}
          </div>

          <label className="flex items-start gap-3 cursor-pointer pt-1">
            <input {...register("marketingConsent")} type="checkbox" className="mt-0.5 h-5 w-5 flex-shrink-0 accent-[#A8325A]" />
            <span className="text-[13px] text-gray leading-relaxed">
              Send me my plan and skincare updates from SKIN Med Spa &amp; Laser by email and text. You can opt out any time.
            </span>
          </label>
          {errors.marketingConsent && <p className="text-[13px] text-pink">{errors.marketingConsent.message}</p>}

          <button type="submit" disabled={isSubmitting} className="btn-pink">
            {isSubmitting ? "Opening your plan…" : "Show my plan and prices"}
          </button>
          <p className="text-[13px] text-gray text-center">Free. Your photo is not stored.</p>
        </form>
      </motion.div>
    </div>
  );
}
