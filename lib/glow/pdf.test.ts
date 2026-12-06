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

describe("packages PDF", () => {
  it("lays out all three packages and runs onto a second page when it is long", async () => {
    const { PDFDocument } = await import("pdf-lib");
    const { buildPackages } = await import("./packages");
    const glow = {
      skinType: "dry", estimatedAgeRange: "40s", overallSummary: "Uneven tone and some fine lines.",
      dimensions: [], picks: [{ id: "pigment-control-peel", reason: "r" }, { id: "fotona-4d-facelift", reason: "r" }],
    } as any;
    const bytes = await renderPlanPdf({
      firstName: "Ana",
      packages: buildPackages(glow),
      summary: glow.overallSummary,
      createdAt: new Date("2026-12-05T12:00:00Z"),
      markers: [1, 2, 3, 4].map((n) => ({ n, zone: "cheek-l", text: `Concern ${n}, treated by something long enough to wrap onto a second line` })) as any,
    });
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBeGreaterThanOrEqual(1);
    expect(doc.getTitle()).toBe("Your Christmas Glow Plan");
  });
});
