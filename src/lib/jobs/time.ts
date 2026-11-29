/** Wall-clock times in the league's time zone, without a date library. */

/** Minutes the zone is ahead of UTC at this instant (Chicago in winter: -360). */
export function zoneOffsetMinutes(at: Date, timeZone: string): number {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" })
      .formatToParts(at)
      .map((p) => [p.type, p.value]),
  );
  const asUtc = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute), Number(parts.second));
  return Math.round((asUtc - Math.floor(at.getTime() / 1000) * 1000) / 60_000);
}

/** The instant that reads year-month-day hour:minute on a clock in `timeZone`. */
export function zonedTime(year: number, month: number, day: number, hour: number, minute: number, timeZone: string): Date {
  const guess = Date.UTC(year, month - 1, day, hour, minute);
  let t = guess - zoneOffsetMinutes(new Date(guess), timeZone) * 60_000;
  // Near a daylight-saving change the first guess can be an hour off; one correction settles it.
  t = guess - zoneOffsetMinutes(new Date(t), timeZone) * 60_000;
  return new Date(t);
}

/** The local date (y, m, d) and weekday (0 = Sunday) of an instant in `timeZone`. */
export function localDate(at: Date, timeZone: string) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "numeric", day: "numeric", weekday: "short" }).formatToParts(at).map((p) => [p.type, p.value]),
  );
  const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(parts.weekday ?? "");
  return { year: Number(parts.year), month: Number(parts.month), day: Number(parts.day), weekday };
}

/**
 * The latest slot at or before `now` for a schedule "on these weekdays at HH:MM local time" (days omitted = daily).
 */
export function latestSlot(now: Date, timeZone: string, time: string, days?: number[]): Date | null {
  const [h, m] = time.split(":").map(Number);
  for (let back = 0; back <= 7; back++) {
    const d = localDate(new Date(now.getTime() - back * 86_400_000), timeZone);
    if (days && !days.includes(d.weekday)) continue;
    const slot = zonedTime(d.year, d.month, d.day, h ?? 0, m ?? 0, timeZone);
    if (slot <= now) return slot;
  }
  return null;
}
