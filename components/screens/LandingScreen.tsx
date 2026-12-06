"use client";

import Image from "next/image";
import { motion } from "framer-motion";
import { useApp } from "@/lib/store";
import Snowfall from "@/components/glow/Snowfall";

const AWARDS = [
  { src: "/awards/readers-choice-2025.jpg", alt: "Readers' Choice 2025, Best of McKinney" },
  { src: "/awards/best-of-mckinney-2021.png", alt: "Winner, Best of McKinney 2021" },
  { src: "/awards/expertise-laser-2022.jpg", alt: "Expertise.com Best Laser 2022" },
];

const STEPS = [
  { title: "Take one selfie", body: "Or answer 3 quick questions instead. Your photo is not stored." },
  { title: "See your skin map and 3 packages", body: "Each area of your face matched to a treatment, with the Christmas price on every package." },
  { title: "Book your package at the clinic", body: "Pick a time with our skin consultant in McKinney. A $50 deposit holds it and comes off your treatment." },
];

export default function LandingScreen() {
  const { state, dispatch } = useApp();
  const start = () => dispatch({ type: "SET_SCREEN", screen: "capture" });

  return (
    <div className="w-full max-w-[440px] mx-auto min-h-screen flex flex-col pb-28">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.6 }}
        className="relative w-full aspect-[4/3] overflow-hidden"
      >
        <Image src="/clinic/exterior.jpg" alt="SKIN Med Spa & Laser in McKinney" fill priority className="object-cover object-center" sizes="440px" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#2B2026]/75 via-[#2B2026]/10 to-transparent" />
        <div className="absolute left-5 right-5 bottom-4 flex items-end justify-between">
          <Image src="/logo.png" alt="SKIN Med Spa & Laser" width={110} height={48} className="brightness-0 invert" />
          <p className="text-white text-[13px] font-semibold">
            <span aria-hidden="true" className="text-blossom">★</span> 4.9 Google rating
          </p>
        </div>
      </motion.div>

      <div className="px-5 pt-7 space-y-8">
        {state.notice && (
          <p role="status" className="rounded-xl border border-line bg-white px-4 py-3 text-[14px] text-dark">
            {state.notice}
          </p>
        )}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.15, ease: [0.16, 1, 0.3, 1] }}
          className="space-y-3"
        >
          <h1 className="font-heading text-[2.5rem] leading-[1.04] text-dark">
            Your Christmas skin plan, priced in 60 seconds
          </h1>
          <p className="text-[16px] text-gray leading-relaxed max-w-[36ch]">
            Every spa hands you a menu. We hand you your plan: what your skin needs, and what it costs, before anyone talks to you.
          </p>
        </motion.div>

        <ol className="space-y-5">
          {STEPS.map((s, i) => (
            <li key={s.title} className="flex gap-4">
              <span className="font-heading text-[22px] leading-none text-pink w-6 flex-shrink-0 pt-0.5">{i + 1}</span>
              <div>
                <p className="font-semibold text-[16px] text-dark">{s.title}</p>
                <p className="text-[14px] text-gray leading-snug">{s.body}</p>
              </div>
            </li>
          ))}
        </ol>

        <p className="text-[14px] text-gray leading-snug">
          Rather talk it through first? You can book a free 15-minute call with a skin consultant from your plan.
        </p>

        <div className="space-y-3 pt-2">
          <p className="label-xs">Voted best in McKinney</p>
          <div className="grid grid-cols-3 gap-3">
            {AWARDS.map((a) => (
              <div key={a.alt} className="h-16 rounded-xl bg-white border border-line flex items-center justify-center p-2">
                <Image src={a.src} alt={a.alt} width={64} height={56} className="object-contain max-h-12 w-auto" />
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 bg-snow/95 backdrop-blur border-t border-line">
        <div className="max-w-[440px] mx-auto px-5 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] space-y-1.5">
          <button className="btn-pink" onClick={start}>Start my free skin scan</button>
          <p className="text-[12px] text-gray text-center">Free. About a minute. Christmas slots are limited.</p>
        </div>
      </div>

      <Snowfall />
    </div>
  );
}
