import type { GlowAnalysis, QuizAnswers } from "./glow/schema";
import type { TreatmentId } from "./glow/menu";

export type Screen =
  | "landing"
  | "capture"
  | "questions"
  | "analyzing"
  | "gate"
  | "results";

export interface SkinDimension {
  id: number;
  name: string;
  concern: string;
  severity: "healthy" | "mild" | "moderate";
  highlightAreas: string[];
}

export interface LeadData {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  marketingConsent: boolean;
}

export interface AppState {
  screen: Screen;
  imageDataUrl: string | null;
  answers: QuizAnswers | null;
  glow: GlowAnalysis | null;
  leadData: LeadData | null;
  tickedAddOns: TreatmentId[];
  booking: { startTime: string } | null;
}
