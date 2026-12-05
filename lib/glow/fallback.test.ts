import { describe, it, expect } from "vitest";
import { fallbackAnalysis } from "./fallback";
import { glowAnalysisSchema } from "./schema";
import { buildPlan } from "./plan";

describe("fallbackAnalysis", () => {
  it("is a valid analysis for every concern", () => {
    for (const mainConcern of ["dark-spots", "pores-texture", "dull-dry", "fine-lines-sagging", "breakouts"] as const) {
      const a = fallbackAnalysis({ mainConcern, skinFeel: "dry", ageBand: "40-49" });
      expect(glowAnalysisSchema.safeParse(a).success).toBe(true);
    }
  });
  it("maps dark spots to the pigment peel", () => {
    const a = fallbackAnalysis({ mainConcern: "dark-spots", skinFeel: "oily", ageBand: "30-39" });
    expect(buildPlan(a.picks, []).beforeChristmas[0].id).toBe("pigment-control-peel");
  });
  it("maps sagging to Fotona 4D from January", () => {
    const a = fallbackAnalysis({ mainConcern: "fine-lines-sagging", skinFeel: "dry", ageBand: "50+" });
    expect(buildPlan(a.picks, []).fromJanuary.map((l) => l.id)).toContain("fotona-4d-facelift");
  });
});
