import { it, expect } from "vitest";
import { buildGlowPrompt } from "./prompt";
it("tells the model not to promise course results by Christmas", () => {
  expect(buildGlowPrompt("photo")).toMatch(/never say .*(fotona-4d-facelift|course).*(by|before) christmas/i);
});
