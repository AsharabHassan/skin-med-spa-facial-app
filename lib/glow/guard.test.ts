import { describe, it, expect } from "vitest";
import { guardPicks } from "./guard";
import { getMenuItem } from "./menu";

describe("guardPicks", () => {
  it("replaces a reason that promises a course result by Christmas", () => {
    const [p] = guardPicks([{ id: "fotona-4d-facelift", reason: "You'll look lifted by Christmas!" }]);
    expect(p.reason).toBe(getMenuItem("fotona-4d-facelift")!.blurb);
  });
  it("replaces a reason with a banned word", () => {
    const [p] = guardPicks([{ id: "pigment-control-peel", reason: "Proven to clear your spots." }]);
    expect(p.reason).toBe(getMenuItem("pigment-control-peel")!.blurb);
  });
  it("keeps a clean reason, including Christmas on a before-Christmas item", () => {
    const [p] = guardPicks([{ id: "glow-hydrofacial", reason: "A quick glow before Christmas." }]);
    expect(p.reason).toBe("A quick glow before Christmas.");
  });
});
