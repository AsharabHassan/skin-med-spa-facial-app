import type { GlowAnalysis, QuizAnswers } from "./schema";
import type { Pick } from "./plan";

// Used when the AI call fails on the no-photo path, so a visitor is never left without a plan.
const PICKS: Record<QuizAnswers["mainConcern"], Pick[]> = {
  "dark-spots": [
    { id: "pigment-control-peel", reason: "Gently evens out dark spots and uneven tone, with no downtime." },
    { id: "fotona-2d-laser-facial", reason: "Laser renewal to keep your tone bright and even into the new year." },
  ],
  "pores-texture": [
    { id: "glow-hydrofacial", reason: "Deep-cleans pores and smooths texture for an instant glow." },
    { id: "fotona-2d-laser-facial", reason: "Refines texture and pores with laser renewal." },
  ],
  "dull-dry": [
    { id: "glow-hydration", reason: "Plumps dry winter skin with deep hydration." },
    { id: "glow-hydrofacial", reason: "Brings back radiance before the holidays." },
  ],
  "fine-lines-sagging": [
    { id: "glow-hydrofacial", reason: "A quick glow before Christmas while your lift plan starts." },
    { id: "fotona-4d-facelift", reason: "Non-surgical laser lifting for firmer, more defined contours." },
  ],
  breakouts: [
    { id: "winterberry-aox", reason: "Calms breakouts and redness with antioxidants and LED light." },
    { id: "pigment-control-peel", reason: "Helps fade marks left behind by breakouts." },
  ],
};

const CONCERN_DIMENSION: Record<QuizAnswers["mainConcern"], number> = {
  "pores-texture": 1,
  "dark-spots": 2,
  breakouts: 3,
  "fine-lines-sagging": 4,
  "dull-dry": 5,
};

const NAMES = ["Texture & Pores", "Tone & Pigmentation", "Acne & Congestion", "Aging & Firmness", "Hydration & Sensitivity"];

export function fallbackAnalysis(answers: QuizAnswers): GlowAnalysis {
  const focus = CONCERN_DIMENSION[answers.mainConcern];
  return {
    skinType: answers.skinFeel,
    estimatedAgeRange: answers.ageBand,
    overallSummary:
      "Based on your answers, here is a Christmas Glow Plan focused on your main concern. Your provider will look at your skin with you at your free consultation.",
    dimensions: NAMES.map((name, i) => ({
      id: i + 1,
      name,
      concern: i + 1 === focus ? "Your main concern, based on your answers" : "Not your main concern",
      severity: i + 1 === focus ? "moderate" : "healthy",
      highlightAreas: [],
    })),
    picks: PICKS[answers.mainConcern],
  };
}
