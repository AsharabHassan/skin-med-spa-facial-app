import { describe, expect, it } from "vitest";
import { chicagoLocalToIso, isoToChicagoLocal } from "./zenoti-time";

describe("Zenoti clinic-time conversion", () => {
  it("turns Zenoti's clinic time (no offset) into a real instant in winter (CST, UTC-6)", () => {
    expect(chicagoLocalToIso("2026-12-10T13:00:00")).toBe("2026-12-10T19:00:00.000Z");
  });

  it("handles summer time (CDT, UTC-5)", () => {
    expect(chicagoLocalToIso("2027-06-01T09:30:00")).toBe("2027-06-01T14:30:00.000Z");
  });

  it("turns an instant back into Zenoti's clinic time", () => {
    expect(isoToChicagoLocal("2026-12-10T19:00:00.000Z")).toBe("2026-12-10T13:00:00");
    expect(isoToChicagoLocal("2027-06-01T14:30:00.000Z")).toBe("2027-06-01T09:30:00");
  });

  it("round-trips", () => {
    expect(isoToChicagoLocal(chicagoLocalToIso("2026-12-24T11:15:00"))).toBe("2026-12-24T11:15:00");
  });
});
