import { describe, it, expect } from "vitest";
import { renderPlanPdf } from "./pdf";
import { buildPlan } from "./plan";

describe("renderPlanPdf", () => {
  it("produces a PDF document", async () => {
    const bytes = await renderPlanPdf({
      firstName: "Ana",
      plan: buildPlan([{ id: "pigment-control-peel", reason: "Evens out your tone" }], []),
      summary: "Your skin looks healthy with some uneven tone.",
      createdAt: new Date("2026-12-05T12:00:00Z"),
    });
    expect(new TextDecoder().decode(bytes.slice(0, 4))).toBe("%PDF");
  });
});
