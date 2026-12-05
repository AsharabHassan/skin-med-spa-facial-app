import { it, expect } from "vitest";
import { buildGlowPrompt } from "./prompt";
it("tells the model not to promise course results by Christmas", () => {
  expect(buildGlowPrompt("photo")).toMatch(/never say .*(fotona-4d-facelift|course).*(by|before) christmas/i);
});
it("asks the model for an Essential and an Ultimate package", () => {
  const p = buildGlowPrompt("answers", { mainConcern: "dark-spots", skinFeel: "dry", ageBand: "30-39" });
  expect(p).toMatch(/"essential":/);
  expect(p).toMatch(/"ultimate":/);
  expect(p).toMatch(/essential.*exactly 1/i);
});
