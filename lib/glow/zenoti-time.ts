// Zenoti speaks the clinic's wall-clock time with no offset ("2026-12-10T13:00:00").
// The app works in real instants (ISO, UTC). McKinney is in America/Chicago.

const TZ = "America/Chicago";

const partsFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

/** "2026-12-10T19:00:00.000Z" → "2026-12-10T13:00:00" (clinic time). */
export function isoToChicagoLocal(iso: string): string {
  const p = Object.fromEntries(partsFmt.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}`;
}

/** "2026-12-10T13:00:00" (clinic time) → "2026-12-10T19:00:00.000Z". */
export function chicagoLocalToIso(local: string): string {
  const asUtc = Date.parse(`${local.slice(0, 19)}Z`);
  // How far the clinic clock is from UTC around that moment; a second pass settles DST edges.
  let guess = asUtc;
  for (let i = 0; i < 2; i++) {
    const shown = Date.parse(`${isoToChicagoLocal(new Date(guess).toISOString())}Z`);
    guess += asUtc - shown;
  }
  return new Date(guess).toISOString();
}
