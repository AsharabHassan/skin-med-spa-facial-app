import type { AppState } from "./types";

export const STORAGE_KEY = "christmas-glow-v1";

/** The photo is never saved; only the plan, the visitor's details and the booking. */
export function toSaved(state: AppState): string {
  const { imageDataUrl: _photo, ...rest } = state;
  return JSON.stringify(rest);
}

/** Restores a saved plan screen, or null if there is nothing usable. */
export function fromSaved(raw: string | null): AppState | null {
  if (!raw) return null;
  try {
    const s = JSON.parse(raw);
    if (s?.screen !== "results" || !s.glow || !s.leadData) return null;
    return {
      screen: "results",
      imageDataUrl: null,
      answers: s.answers ?? null,
      glow: s.glow,
      leadData: s.leadData,
      tickedAddOns: Array.isArray(s.tickedAddOns) ? s.tickedAddOns : [],
      tier: ["essential", "recommended", "ultimate"].includes(s.tier) ? s.tier : "recommended",
      booking: s.booking ?? null,
    };
  } catch {
    return null;
  }
}
