import { describe, expect, it } from "vitest";
import { buildMarkers, faceCrop, toPdfMarkers, ZONES } from "./face-map";
import type { GlowAnalysis } from "./schema";

const dim = (id: number, name: string, severity: "healthy" | "mild" | "moderate", highlightAreas: string[] = []) => ({
  id, name, concern: `${name} concern`, severity, highlightAreas,
});

const glow = (over: Partial<GlowAnalysis> = {}): GlowAnalysis => ({
  skinType: "combination",
  estimatedAgeRange: "40s",
  overallSummary: "s",
  dimensions: [
    dim(1, "Texture & Pores", "mild", ["nose", "t-zone"]),
    dim(2, "Tone & Pigmentation", "moderate", ["cheeks", "forehead"]),
    dim(3, "Acne & Congestion", "healthy"),
    dim(4, "Aging & Firmness", "mild", ["under-eyes", "jawline"]),
    dim(5, "Hydration & Sensitivity", "healthy"),
  ],
  picks: [
    { id: "pigment-control-peel", reason: "r" },
    { id: "glow-hydrofacial", reason: "r" },
  ],
  ...over,
});

describe("buildMarkers", () => {
  it("puts one numbered marker on the face for each concern that is not healthy", () => {
    const m = buildMarkers(glow(), "recommended");
    expect(m.map((x) => x.n)).toEqual([1, 2, 3]);
    expect(m.map((x) => x.dimensionId)).toEqual([1, 2, 4]);
  });

  it("uses the face areas the AI reported", () => {
    const m = buildMarkers(glow(), "recommended");
    expect(m[0].zone).toBe("nose");
    expect(m[1].zone).toMatch(/^cheek-/);
    expect(m[2].zone).toMatch(/^under-eye-/);
  });

  it("falls back to the usual area for a concern when the AI gives none", () => {
    const g = glow();
    g.dimensions[1].highlightAreas = [];
    expect(buildMarkers(g, "recommended")[1].zone).toMatch(/^cheek-/);
  });

  it("copes with a concern that comes without face areas", () => {
    const g = glow();
    (g.dimensions[1] as any).highlightAreas = undefined;
    expect(buildMarkers(g, "recommended")[1].zone).toMatch(/^cheek-/);
  });

  it("never puts two markers on the same spot", () => {
    const g = glow();
    g.dimensions[0].highlightAreas = ["cheeks"];
    g.dimensions[1].highlightAreas = ["cheeks"];
    const zones = buildMarkers(g, "recommended").map((x) => x.zone);
    expect(new Set(zones).size).toBe(zones.length);
  });

  it("names the treatment in the chosen package that covers the concern", () => {
    const m = buildMarkers(glow(), "recommended");
    expect(m[1].treatment).toEqual({ name: "Pigment Control Peel", inPackage: true });
    expect(m[0].treatment).toEqual({ name: "Glow HydroFacial", inPackage: true });
  });

  it("points to the Ultimate package when the chosen package does not cover a concern", () => {
    // Aging & Firmness: nothing in Recommended covers it, Ultimate adds Fotona 2D.
    const m = buildMarkers(glow(), "recommended");
    expect(m[2].treatment).toEqual({ name: "Fotona 2D Laser Facial", inPackage: false });
  });

  it("every zone has a landmark and a drawn-face position", () => {
    for (const z of ZONES) {
      expect(z.landmark).toBeGreaterThanOrEqual(0);
      expect(z.drawn.x).toBeGreaterThan(0);
      expect(z.drawn.y).toBeLessThan(1);
    }
  });
});

describe("faceCrop", () => {
  it("frames the face in a 3:4 box with room around it, inside the photo", () => {
    // Face in the middle of a square photo.
    const pts = [{ x: 0.4, y: 0.3 }, { x: 0.6, y: 0.3 }, { x: 0.5, y: 0.7 }];
    const c = faceCrop(pts, 1);
    expect(c.w / c.h).toBeCloseTo(3 / 4, 2); // in photo pixels: (w*1)/(h*1)
    expect(c.x).toBeGreaterThanOrEqual(0);
    expect(c.y).toBeGreaterThanOrEqual(0);
    expect(c.x + c.w).toBeLessThanOrEqual(1.0001);
    expect(c.y + c.h).toBeLessThanOrEqual(1.0001);
    expect(c.x).toBeLessThan(0.4);
    expect(c.x + c.w).toBeGreaterThan(0.6);
  });

  it("keeps the 3:4 shape on a tall phone photo", () => {
    const pts = [{ x: 0.3, y: 0.3 }, { x: 0.7, y: 0.3 }, { x: 0.5, y: 0.6 }];
    const aspect = 3 / 4; // width / height of the photo
    const c = faceCrop(pts, aspect);
    expect((c.w * aspect) / c.h).toBeCloseTo(3 / 4, 2);
  });
});

describe("toPdfMarkers", () => {
  it("turns markers into one line each for the PDF", () => {
    const lines = toPdfMarkers(buildMarkers(glow(), "recommended"));
    expect(lines[1]).toEqual({ n: 2, zone: expect.stringMatching(/^cheek-/), text: "Cheeks: tone & pigmentation. Treated by Pigment Control Peel" });
    expect(lines[2].text).toBe("Under-eyes: aging & firmness. The Ultimate package adds Fotona 2D Laser Facial");
  });
});
