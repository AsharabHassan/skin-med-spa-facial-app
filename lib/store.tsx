"use client";

import { createContext, useContext, useEffect, useReducer, useRef, ReactNode } from "react";
import { STORAGE_KEY, fromSaved, toSaved } from "./persist";
import { AppState, Screen, LeadData } from "./types";
import type { GlowAnalysis, QuizAnswers } from "./glow/schema";
import type { TreatmentId } from "./glow/menu";
import type { Tier } from "./glow/packages";

type Action =
  | { type: "SET_SCREEN"; screen: Screen }
  | { type: "SET_IMAGE"; imageDataUrl: string }
  | { type: "SET_ANSWERS"; answers: QuizAnswers }
  | { type: "SET_GLOW"; glow: GlowAnalysis }
  | { type: "SET_LEAD"; lead: LeadData }
  | { type: "TOGGLE_ADD_ON"; id: TreatmentId }
  | { type: "SET_TIER"; tier: Tier }
  | { type: "SET_BOOKING"; startTime: string; kind?: "treatment" | "consult" }
  | { type: "RESTORE"; state: AppState }
  | { type: "SET_NOTICE"; notice: string | null }
  | { type: "RESET" };

const initialState: AppState = {
  screen: "landing",
  imageDataUrl: null,
  answers: null,
  glow: null,
  leadData: null,
  tickedAddOns: [],
  tier: "recommended",
  booking: null,
};

function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case "SET_SCREEN":
      return { ...state, screen: action.screen };
    case "SET_IMAGE":
      return { ...state, imageDataUrl: action.imageDataUrl, answers: null };
    case "SET_ANSWERS":
      return { ...state, answers: action.answers, imageDataUrl: null };
    case "SET_GLOW":
      return { ...state, glow: action.glow };
    case "SET_LEAD":
      return { ...state, leadData: action.lead };
    case "TOGGLE_ADD_ON":
      return {
        ...state,
        tickedAddOns: state.tickedAddOns.includes(action.id)
          ? state.tickedAddOns.filter((id) => id !== action.id)
          : [...state.tickedAddOns, action.id],
      };
    case "SET_TIER":
      return { ...state, tier: action.tier };
    case "SET_BOOKING":
      return { ...state, booking: { startTime: action.startTime, kind: action.kind ?? "consult" } };
    case "RESTORE":
      return action.state;
    case "SET_NOTICE":
      return { ...state, notice: action.notice };
    case "RESET":
      return initialState;
    default:
      return state;
  }
}

const AppContext = createContext<{ state: AppState; dispatch: React.Dispatch<Action> } | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, initialState);
  const restored = useRef(false);

  // Instagram / Facebook browsers can reload the page (e.g. after opening the PDF).
  // Keep the plan for this browser session so the visitor lands back on it.
  useEffect(() => {
    try {
      const saved = fromSaved(sessionStorage.getItem(STORAGE_KEY));
      if (saved) dispatch({ type: "RESTORE", state: saved });
    } catch {}
    restored.current = true;

    // "Book my package" link from the plan email: reopen that visitor's plan.
    const token = new URLSearchParams(window.location.search).get("plan");
    if (!token) return;
    window.history.replaceState(null, "", window.location.pathname);
    const notFound = () =>
      dispatch({
        type: "SET_NOTICE",
        notice: "We couldn't open your plan from that link. Take the free scan again below, or call us on (214) 935-9697 to book.",
      });
    if (token === "expired") return notFound();
    fetch("/api/plan-resume", { method: "POST", body: JSON.stringify({ token }) })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { glow: GlowAnalysis; lead: LeadData } | null) => {
        if (!d?.glow || !d.lead) return notFound();
        dispatch({
          type: "RESTORE",
          state: { ...initialState, screen: "results", glow: d.glow, leadData: d.lead },
        });
      })
      .catch(notFound);
  }, []);

  useEffect(() => {
    if (!restored.current) return;
    try {
      if (state.screen === "results") sessionStorage.setItem(STORAGE_KEY, toSaved(state));
    } catch {}
  }, [state]);

  return <AppContext.Provider value={{ state, dispatch }}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used within AppProvider");
  return ctx;
}
