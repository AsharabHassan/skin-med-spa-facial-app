import { describe, it, expect, beforeEach } from "vitest";
import { sealPlan, openPlan } from "./plan-link";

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
