import { describe, it, expect, vi } from "vitest";

vi.mock("@/lib/ghl-calendar", () => ({
  getFreeSlots: vi.fn(async () => ["2020-01-01T10:00:00Z", "2099-01-01T10:00:00Z"]),
}));

import { GET } from "./route";

describe("GET /api/slots", () => {
  it("returns only future slots and the consultation length", async () => {
    process.env.GHL_CONSULT_MINUTES = "15";
    const data = await (await GET()).json();
    expect(data.slots).toEqual(["2099-01-01T10:00:00Z"]);
    expect(data.minutes).toBe(15);
  });
});
