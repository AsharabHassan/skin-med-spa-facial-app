import { describe, it, expect, beforeEach } from "vitest";
import { shortCode, openShortCode } from "./short-link";

beforeEach(() => {
  process.env.PLAN_LINK_SECRET = "s";
});

describe("short plan link", () => {
  it("round-trips the contact id and stays short", () => {
    const code = shortCode("TGAP7XCr8U4lUUNeTOix");
    expect(code.length).toBeLessThan(40);
    expect(code).toMatch(/^[A-Za-z0-9_.-]+$/);
    expect(openShortCode(code)).toBe("TGAP7XCr8U4lUUNeTOix");
  });

  it("rejects a guessed or edited code", () => {
    expect(openShortCode("TGAP7XCr8U4lUUNeTOix")).toBeNull();
    expect(openShortCode("TGAP7XCr8U4lUUNeTOiy." + shortCode("TGAP7XCr8U4lUUNeTOix").split(".")[1])).toBeNull();
    expect(openShortCode("")).toBeNull();
  });
});
