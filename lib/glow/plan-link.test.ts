import { describe, it, expect, beforeEach } from "vitest";
import { sealPlan, openPlan, sealResume, openResume, sealData } from "./plan-link";

const plan = {
  firstName: "Ana",
  picks: [{ id: "pigment-control-peel", reason: "Fades uneven tone." }],
  tickedAddOns: ["ipl-photofacial"],
  summary: "Uneven tone on the cheeks.",
};

beforeEach(() => {
  process.env.PLAN_LINK_SECRET = "test-secret-one";
});

describe("plan link", () => {
  it("round-trips the plan", () => {
    const back = openPlan(sealPlan(plan));
    expect(back).toMatchObject(plan);
  });
  it("is URL-safe and does not show the plan in plain text", () => {
    const t = sealPlan(plan);
    expect(t).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(t).not.toContain("Ana");
    expect(Buffer.from(t, "base64url").toString("latin1")).not.toContain("Ana");
  });
  it("rejects a tampered token", () => {
    const t = sealPlan(plan);
    const bad = t.slice(0, -3) + (t.endsWith("AAA") ? "BBB" : "AAA");
    expect(openPlan(bad)).toBeNull();
  });
  it("rejects a token made with another secret", () => {
    const t = sealPlan(plan);
    process.env.PLAN_LINK_SECRET = "different";
    expect(openPlan(t)).toBeNull();
  });
  it("rejects an expired token", () => {
    const t = sealPlan(plan, Date.now() - 200 * 24 * 3600 * 1000);
    expect(openPlan(t)).toBeNull();
  });
  it("rejects junk", () => {
    expect(openPlan("abc")).toBeNull();
    expect(openPlan("")).toBeNull();
  });
});

describe("resume link", () => {
  const glow = {
    skinType: "dry", estimatedAgeRange: "40s", overallSummary: "Some uneven tone on the cheeks.",
    dimensions: [1, 2, 3, 4, 5].map((id) => ({ id, name: `Dimension ${id}`, concern: "A longer concern sentence about the skin here.", severity: "mild", highlightAreas: ["cheeks"] })),
    picks: [{ id: "pigment-control-peel", reason: "Fades uneven tone." }],
  } as any;
  const lead = { firstName: "Ana", lastName: "Lopez", email: "ana@example.com", phone: "+12145550100", marketingConsent: true };

  it("round-trips the analysis and the visitor's details", () => {
    expect(openResume(sealResume({ glow, lead }))).toMatchObject({ glow, lead });
  });

  it("is compressed, URL-safe and hides the email", () => {
    const token = sealResume({ glow, lead });
    expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(token.length).toBeLessThan(sealData({ glow, lead }).length);
    expect(Buffer.from(token, "base64url").toString("latin1")).not.toContain("ana@example.com");
  });

  it("is not accepted as a PDF plan token, and a plan token is not a resume token", () => {
    expect(openResume(sealPlan(plan))).toBeNull();
    expect(openResume("junk")).toBeNull();
  });
});
