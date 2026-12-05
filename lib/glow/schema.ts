import { z } from "zod";

export const quizAnswersSchema = z.object({
  mainConcern: z.enum(["dark-spots", "pores-texture", "dull-dry", "fine-lines-sagging", "breakouts"]),
  skinFeel: z.enum(["oily", "dry", "combination", "sensitive"]),
  ageBand: z.enum(["18-29", "30-39", "40-49", "50+"]),
});

export type QuizAnswers = z.infer<typeof quizAnswersSchema>;

const dimensionSchema = z.object({
  id: z.number(),
  name: z.string(),
  concern: z.string(),
  severity: z.enum(["healthy", "mild", "moderate"]),
  highlightAreas: z.array(z.string()),
});

const pickSchema = z.object({ id: z.string(), reason: z.string() });

export const glowAnalysisSchema = z.object({
  skinType: z.string(),
  estimatedAgeRange: z.string(),
  overallSummary: z.string(),
  dimensions: z.array(dimensionSchema).length(5),
  picks: z.array(pickSchema).min(1).max(5),
  /** Budget package (1 treatment). Optional: buildPackages() derives it when missing. */
  essential: z.array(pickSchema).max(3).optional(),
  /** Top package. Optional: buildPackages() derives it when missing. */
  ultimate: z.array(pickSchema).max(7).optional(),
});

export type GlowAnalysis = z.infer<typeof glowAnalysisSchema>;
