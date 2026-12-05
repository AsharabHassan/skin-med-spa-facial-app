import { describe, it, expect } from "vitest";
import { GLOW_MENU, getMenuItem, lineTotal } from "./menu";

describe("Christmas menu", () => {
  it("prices Fotona 4D as a 3-session course", () => {
    expect(lineTotal(getMenuItem("fotona-4d-facelift")!)).toBe(179700);
  });
  it("prices IPL as 4 sessions for the price of 3", () => {
    expect(lineTotal(getMenuItem("ipl-photofacial")!)).toBe(119700);
  });
  it("prices a single treatment at its Christmas price", () => {
    expect(lineTotal(getMenuItem("pigment-control-peel")!)).toBe(14900);
  });
  it("has unique ids and nothing excluded by the spec", () => {
    const ids = GLOW_MENU.map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(getMenuItem("teen-acne")).toBeUndefined();
    expect(GLOW_MENU.some((m) => /teen|lip|botox/i.test(m.name))).toBe(false);
  });
});
