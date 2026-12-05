import { describe, it, expect } from "vitest";
import { toSaved, fromSaved } from "./persist";

const state: any = {
  screen: "results", imageDataUrl: "data:image/jpeg;base64,AAAA", answers: null,
  glow: { skinType: "dry", picks: [] }, leadData: { firstName: "A" }, tickedAddOns: ["ipl-photofacial"], booking: null,
};

describe("plan persistence", () => {
  it("saves the plan without the photo", () => {
    const saved = toSaved(state);
    expect(saved).not.toContain("base64");
    const back = fromSaved(saved)!;
    expect(back.screen).toBe("results");
    expect(back.tickedAddOns).toEqual(["ipl-photofacial"]);
    expect(back.imageDataUrl).toBeNull();
  });
  it("keeps the chosen package, and defaults to recommended", () => {
    expect(fromSaved(toSaved({ ...state, tier: "ultimate" }))!.tier).toBe("ultimate");
    expect(fromSaved(toSaved(state))!.tier).toBe("recommended");
    expect(fromSaved(toSaved({ ...state, tier: "bogus" }))!.tier).toBe("recommended");
  });
  it("ignores saved state from before the plan screen", () => {
    expect(fromSaved(toSaved({ ...state, screen: "capture", glow: null }))).toBeNull();
  });
  it("ignores broken saved data", () => {
    expect(fromSaved("{not json")).toBeNull();
    expect(fromSaved(null)).toBeNull();
  });
});
