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

export const glowAnalysisSchema = z.object({
  skinType: z.string(),
  estimatedAgeRange: z.string(),
  overallSummary: z.string(),
  dimensions: z.array(dimensionSchema).length(5),
  picks: z.array(z.object({ id: z.string(), reason: z.string() })).min(1).max(5),
});

export type GlowAnalysis = z.infer<typeof glowAnalysisSchema>;
