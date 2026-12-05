import { describe, it, expect } from "vitest";
import { buildPlan, formatUsd } from "./plan";

const peelAnd4d = [
  { id: "pigment-control-peel", reason: "r" },
  { id: "fotona-4d-facelift", reason: "r" },
];

describe("buildPlan", () => {
  it("totals before-Christmas and January courses", () => {
    expect(buildPlan(peelAnd4d, []).total).toBe(14900 + 179700);
  });
  it("adds a ticked add-on to the total", () => {
    expect(buildPlan(peelAnd4d, ["ipl-photofacial"]).total).toBe(14900 + 179700 + 119700);
  });
  it("puts lines in the part their menu timing says", () => {
    const plan = buildPlan(peelAnd4d, []);
    expect(plan.beforeChristmas.map((l) => l.id)).toEqual(["pigment-control-peel"]);
    expect(plan.fromJanuary.map((l) => l.id)).toEqual(["fotona-4d-facelift"]);
  });
  it("drops unknown ids and keeps the first of duplicates", () => {
    const plan = buildPlan(
      [{ id: "made-up", reason: "r" }, { id: "glow-hydration", reason: "a" }, { id: "glow-hydration", reason: "b" }],
      []
    );
    expect(plan.beforeChristmas).toHaveLength(1);
    expect(plan.beforeChristmas[0]).toMatchObject({ id: "glow-hydration", reason: "a" });
  });
  it("adds a Glow HydroFacial when nothing is before Christmas", () => {
    expect(buildPlan([{ id: "fotona-neck-lift", reason: "r" }], []).beforeChristmas[0].id).toBe("glow-hydrofacial");
  });
  it("always offers the two add-ons", () => {
    const ids = buildPlan(peelAnd4d, []).addOns.map((l) => l.id);
    expect(ids).toEqual(expect.arrayContaining(["mens-laser-grooming", "ipl-photofacial"]));
  });
  it("keeps the AI's reason when it picked an add-on", () => {
    const plan = buildPlan([...peelAnd4d, { id: "ipl-photofacial", reason: "for your sun spots" }], []);
    expect(plan.addOns.find((l) => l.id === "ipl-photofacial")!.reason).toBe("for your sun spots");
  });
});

describe("formatUsd", () => {
  it("drops cents for whole dollars", () => expect(formatUsd(179700)).toBe("$1,797"));
  it("keeps cents otherwise", () => expect(formatUsd(12950)).toBe("$129.50"));
});
