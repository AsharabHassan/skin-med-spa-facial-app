import { describe, expect, it } from "vitest";
import { buildPackages, packageView, planInputs, TIERS } from "./packages";
import type { GlowAnalysis } from "./schema";

const base = (over: Partial<GlowAnalysis>): GlowAnalysis => ({
  skinType: "combination",
  estimatedAgeRange: "40s",
  overallSummary: "Lovely skin.",
  dimensions: [],
  picks: [
    { id: "pigment-control-peel", reason: "Evens tone." },
    { id: "glow-hydrofacial", reason: "Adds glow." },
  ],
  ...over,
});

describe("buildPackages", () => {
  it("returns the three tiers in order: essential, recommended, ultimate", () => {
    expect(TIERS.map((t) => t.id)).toEqual(["essential", "recommended", "ultimate"]);
    const p = buildPackages(base({}));
    expect(Object.keys(p)).toEqual(["essential", "recommended", "ultimate"]);
  });

  it("uses the AI's picks as the recommended package", () => {
    const p = buildPackages(base({}));
    expect(p.recommended.picks.map((x) => x.id)).toEqual(["pigment-control-peel", "glow-hydrofacial"]);
    expect(p.recommended.plan.total).toBe(14900 + 12900);
  });

  it("uses a valid AI essential and ultimate", () => {
    const p = buildPackages(
      base({
        essential: [{ id: "pigment-control-peel", reason: "Start here." }],
        ultimate: [
          { id: "pigment-control-peel", reason: "a" },
          { id: "glow-hydrofacial", reason: "b" },
          { id: "fotona-2d-laser-facial", reason: "c" },
          { id: "ipl-photofacial", reason: "d" },
        ],
      })
    );
    expect(p.essential.picks).toEqual([{ id: "pigment-control-peel", reason: "Start here." }]);
    expect(p.essential.plan.total).toBe(14900);
    // IPL is an add-on on the menu but is counted when it is part of a package: 3 paid sessions.
    expect(p.ultimate.plan.total).toBe(14900 + 12900 + 19900 + 3 * 39900);
  });

  it("derives essential as the first before-Christmas treatment when the AI gives none", () => {
    const p = buildPackages(base({ picks: [{ id: "fotona-4d-facelift", reason: "Lift." }, { id: "glow-hydration", reason: "Hydrate." }] }));
    expect(p.essential.picks.map((x) => x.id)).toEqual(["glow-hydration"]);
  });

  it("derives ultimate by adding Fotona 2D and a January course when the AI gives none", () => {
    const p = buildPackages(base({}));
    expect(p.ultimate.picks.map((x) => x.id)).toEqual([
      "pigment-control-peel",
      "glow-hydrofacial",
      "fotona-2d-laser-facial",
      "ipl-photofacial",
    ]);
    // The session offer is shown on its own line, so the reason does not repeat it.
    expect(p.ultimate.picks.find((x) => x.id === "ipl-photofacial")!.reason).not.toMatch(/sessions/);
  });

  it("replaces AI tiers that break the price ladder", () => {
    const p = buildPackages(
      base({
        essential: [{ id: "fotona-4d-facelift", reason: "too dear" }],
        ultimate: [{ id: "glow-hydration", reason: "too cheap" }],
      })
    );
    expect(p.essential.plan.total).toBeLessThan(p.recommended.plan.total);
    expect(p.ultimate.plan.total).toBeGreaterThan(p.recommended.plan.total);
    expect(p.essential.picks.map((x) => x.id)).toEqual(["pigment-control-peel"]);
  });

  it("tops up a one-treatment recommendation so the three packages differ", () => {
    const p = buildPackages(base({ picks: [{ id: "glow-hydrofacial", reason: "Glow." }] }));
    expect(p.recommended.picks.length).toBe(2);
    expect(p.essential.plan.total).toBeLessThan(p.recommended.plan.total);
    expect(p.recommended.plan.total).toBeLessThan(p.ultimate.plan.total);
  });

  it("ignores unknown treatment ids from the AI", () => {
    const p = buildPackages(base({ essential: [{ id: "made-up", reason: "x" }] }));
    expect(p.essential.picks.map((x) => x.id)).toEqual(["pigment-control-peel"]);
  });
});

describe("planInputs", () => {
  it("counts add-ons inside the package plus the visitor's extra add-ons", () => {
    const glow = base({});
    const { picks, tickedAddOns } = planInputs(glow, "ultimate", ["mens-laser-grooming"]);
    expect(picks.map((x) => x.id)).toContain("ipl-photofacial");
    expect(tickedAddOns.sort()).toEqual(["ipl-photofacial", "mens-laser-grooming"]);
  });
});

describe("packageView", () => {
  it("files included add-ons under their season and lists the rest as optional extras", () => {
    const v = packageView(base({}), "ultimate", ["mens-laser-grooming"]);
    expect(v.beforeChristmas.map((l) => l.id)).toEqual(["pigment-control-peel", "glow-hydrofacial", "fotona-2d-laser-facial"]);
    expect(v.fromJanuary.map((l) => l.id)).toEqual(["ipl-photofacial"]);
    expect(v.extras.map((l) => l.id)).toEqual(["mens-laser-grooming"]);
    expect(v.total).toBe(14900 + 12900 + 19900 + 3 * 39900 + 49900);
  });
});
