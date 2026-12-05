import { describe, it, expect } from "vitest";
import { glowAnalysisSchema } from "./schema";
import { buildGlowPrompt } from "./prompt";
import { GLOW_MENU } from "./menu";

const dim = (id: number) => ({ id, name: `D${id}`, concern: "c", severity: "mild", highlightAreas: [] });
const valid = {
  skinType: "dry",
  estimatedAgeRange: "40s",
  overallSummary: "s",
  dimensions: [1, 2, 3, 4, 5].map(dim),
  picks: [{ id: "pigment-control-peel", reason: "r" }],
};

describe("glowAnalysisSchema", () => {
  it("accepts a valid analysis", () => expect(glowAnalysisSchema.safeParse(valid).success).toBe(true));
  it("rejects an analysis with no picks", () =>
    expect(glowAnalysisSchema.safeParse({ ...valid, picks: [] }).success).toBe(false));
  it("rejects an analysis with 4 dimensions", () =>
    expect(glowAnalysisSchema.safeParse({ ...valid, dimensions: valid.dimensions.slice(0, 4) }).success).toBe(false));
});

describe("buildGlowPrompt", () => {
  it("lists every menu id and nothing excluded", () => {
    const p = buildGlowPrompt("photo");
    for (const m of GLOW_MENU) expect(p).toContain(m.id);
    expect(p).not.toMatch(/teen|lip filler|botox/i);
  });
  it("includes the visitor's answers in answers mode", () => {
    const p = buildGlowPrompt("answers", { mainConcern: "dark-spots", skinFeel: "dry", ageBand: "40-49" });
    expect(p).toContain("dark-spots");
    expect(p).toContain("40-49");
  });
});
