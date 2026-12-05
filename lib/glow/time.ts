const TZ = "America/Chicago";

const dayFmt = new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "short", month: "short", day: "numeric" });
const timeFmt = new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true });
const keyFmt = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });

export interface SlotDay {
  dayLabel: string;
  slots: { iso: string; timeLabel: string }[];
}

/** Groups ISO slot times into clinic-time (CT) days, both in time order. */
export function groupSlotsByDay(isoSlots: string[]): SlotDay[] {
  const sorted = [...isoSlots].sort((a, b) => Date.parse(a) - Date.parse(b));
  const days = new Map<string, SlotDay>();
  for (const iso of sorted) {
    const d = new Date(iso);
    const key = keyFmt.format(d);
    if (!days.has(key)) days.set(key, { dayLabel: dayFmt.format(d), slots: [] });
    days.get(key)!.slots.push({ iso, timeLabel: timeFmt.format(d) });
  }
  return Array.from(days.values());
}
