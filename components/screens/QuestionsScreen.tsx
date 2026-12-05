"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useApp } from "@/lib/store";
import type { QuizAnswers } from "@/lib/glow/schema";

type Key = keyof QuizAnswers;

const QUESTIONS: { key: Key; title: string; options: { value: string; label: string }[] }[] = [
  {
    key: "mainConcern",
    title: "What would you most like to change before the holidays?",
    options: [
      { value: "dark-spots", label: "Dark spots or uneven tone" },
      { value: "pores-texture", label: "Pores or rough texture" },
      { value: "dull-dry", label: "Dull or dry skin" },
      { value: "fine-lines-sagging", label: "Fine lines or sagging" },
      { value: "breakouts", label: "Breakouts or redness" },
    ],
  },
  {
    key: "skinFeel",
    title: "How does your skin usually feel?",
    options: [
      { value: "oily", label: "Oily" },
      { value: "dry", label: "Dry" },
      { value: "combination", label: "Oily in places, dry in others" },
      { value: "sensitive", label: "Sensitive" },
    ],
  },
  {
    key: "ageBand",
    title: "Your age",
    options: [
      { value: "18-29", label: "18–29" },
      { value: "30-39", label: "30–39" },
      { value: "40-49", label: "40–49" },
      { value: "50+", label: "50+" },
    ],
  },
];

export default function QuestionsScreen() {
  const { dispatch } = useApp();
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<Partial<QuizAnswers>>({});
  const q = QUESTIONS[step];

  function choose(value: string) {
    const next = { ...answers, [q.key]: value } as Partial<QuizAnswers>;
    setAnswers(next);
    if (step < QUESTIONS.length - 1) {
      setStep(step + 1);
    } else {
      dispatch({ type: "SET_ANSWERS", answers: next as QuizAnswers });
      dispatch({ type: "SET_SCREEN", screen: "analyzing" });
    }
  }

  return (
    <div className="screen gap-6 py-8">
      <div className="flex items-start justify-between w-full">
        <div>
          <p className="label-xs mb-1.5">Question {step + 1} / {QUESTIONS.length}</p>
          <h2 className="font-heading text-[2rem] font-light text-dark leading-[1.05]">{q.title}</h2>
        </div>
        <button
          className="font-mono text-[9px] text-gray tracking-widest uppercase hover:text-pink transition-colors mt-1 flex-shrink-0"
          onClick={() => (step === 0 ? dispatch({ type: "SET_SCREEN", screen: "capture" }) : setStep(step - 1))}
        >
          ← Back
        </button>
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={q.key}
          initial={{ opacity: 0, x: 16 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -16 }}
          transition={{ duration: 0.2 }}
          className="w-full space-y-3"
        >
          {q.options.map((o) => (
            <button
              key={o.value}
              onClick={() => choose(o.value)}
              className="w-full text-left rounded-xl p-4 border-2 border-transparent bg-gray-50 hover:border-pink/40 hover:bg-blush transition-all font-body text-[0.95rem] text-dark"
            >
              {o.label}
            </button>
          ))}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
