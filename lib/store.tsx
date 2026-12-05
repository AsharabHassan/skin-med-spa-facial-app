"use client";

import { createContext, useContext, useReducer, ReactNode } from "react";
import { AppState, Screen, LeadData } from "./types";
import type { GlowAnalysis, QuizAnswers } from "./glow/schema";
import type { TreatmentId } from "./glow/menu";

type Action =
  | { type: "SET_SCREEN"; screen: Screen }
  | { type: "SET_IMAGE"; imageDataUrl: string }
  | { type: "SET_ANSWERS"; answers: QuizAnswers }
  | { type: "SET_GLOW"; glow: GlowAnalysis }
  | { type: "SET_LEAD"; lead: LeadData }
  | { type: "TOGGLE_ADD_ON"; id: TreatmentId }
  | { type: "SET_BOOKING"; startTime: string }
  | { type: "RESET" };

const initialState: AppState = {
  screen: "landing",
  imageDataUrl: null,
  answers: null,
  glow: null,
  leadData: null,
  tickedAddOns: [],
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
    case "SET_BOOKING":
      return { ...state, booking: { startTime: action.startTime } };
    case "RESET":
      return initialState;
    default:
      return state;
  }
}

const AppContext = createContext<{ state: AppState; dispatch: React.Dispatch<Action> } | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, initialState);
  return <AppContext.Provider value={{ state, dispatch }}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used within AppProvider");
  return ctx;
}
