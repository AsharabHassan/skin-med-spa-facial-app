import { describe, it, expect } from "vitest";
import { groupSlotsByDay } from "./time";

describe("groupSlotsByDay", () => {
  it("labels a Central Time slot", () => {
    const [day] = groupSlotsByDay(["2026-12-09T10:30:00-06:00"]);
    expect(day.dayLabel).toBe("Wed, Dec 9");
    expect(day.slots[0].timeLabel).toBe("10:30 AM");
  });
  it("converts a UTC slot to Central Time", () => {
    expect(groupSlotsByDay(["2026-12-09T16:00:00Z"])[0].slots[0].timeLabel).toBe("10:00 AM");
  });
  it("groups two days in date order", () => {
    const days = groupSlotsByDay(["2026-12-10T09:00:00-06:00", "2026-12-09T15:00:00-06:00", "2026-12-09T09:00:00-06:00"]);
    expect(days.map((d) => d.dayLabel)).toEqual(["Wed, Dec 9", "Thu, Dec 10"]);
    expect(days[0].slots.map((s) => s.timeLabel)).toEqual(["9:00 AM", "3:00 PM"]);
  });
  it("puts a late-evening UTC slot on the Central Time day", () => {
    expect(groupSlotsByDay(["2026-12-10T02:00:00Z"])[0].dayLabel).toBe("Wed, Dec 9");
  });
});
