"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useApp } from "@/lib/store";
import type { QuizAnswers } from "@/lib/glow/schema";
import StepBar from "@/components/glow/StepBar";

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
    <div className="screen gap-7">
      <StepBar step={1} />
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <p className="label-xs">Question {step + 1} of {QUESTIONS.length}</p>
          <button
            className="link-quiet text-[14px]"
            onClick={() => (step === 0 ? dispatch({ type: "SET_SCREEN", screen: "capture" }) : setStep(step - 1))}
          >
            Back
          </button>
        </div>
        <h1 className="font-heading text-[1.9rem] leading-[1.12] text-dark">{q.title}</h1>
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={q.key}
          initial={{ opacity: 0, x: 12 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -12 }}
          transition={{ duration: 0.18 }}
          className="w-full space-y-2.5"
        >
          {q.options.map((o) => (
            <button
              key={o.value}
              onClick={() => choose(o.value)}
              className="w-full min-h-[56px] text-left rounded-[14px] px-4 py-3.5 bg-white border-[1.5px] border-line hover:border-pink active:bg-blush transition-colors text-[16px] text-dark"
            >
              {o.label}
            </button>
          ))}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
