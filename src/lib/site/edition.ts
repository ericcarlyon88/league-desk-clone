/**
 * The date an article belongs to: the day it would have run in its own season, from the NFL calendar and the
 * publishing schedule. Articles written late (a 2024 recap written in 2026) are dated and sorted by this date, not by
 * the day the writer produced them.
 */

export type Slot = { publishDay: number; publishTime: string };
export type EditionContext = {
  slots: Map<string, Slot>;
  /** Per season: matchup period → its scoring periods (NFL weeks). Missing → one week per period. */
  periods: Map<number, Map<number, number[]>>;
  /** Per season: the last matchup period played (the championship). */
  finalWeek: Map<number, number>;
  tz: string;
};

/** Types written before their week is played (the week is the upcoming one). */
const BEFORE_THE_WEEK = new Set(["preview", "waiver-wire", "playoff-preview"]);
/** How late an article can publish and still count as on time. */
const GRACE_MS = 7 * 86_400_000;

/** NFL week 1 opens the Thursday after Labor Day (the first Monday of September). UTC midnight of that day. */
export function week1Thursday(year: number): Date {
  const sept1 = new Date(Date.UTC(year, 8, 1));
  const toMonday = (8 - sept1.getUTCDay()) % 7; // 0 when Sept 1 is a Monday
  return new Date(Date.UTC(year, 8, 1 + toMonday + 3));
}

/** The Tuesday after NFL week `nflWeek` is played (week 0 → the Tuesday before week 1). UTC midnight. */
export function tuesdayAfter(year: number, nflWeek: number): Date {
  const t = week1Thursday(year);
  return new Date(t.getTime() + (7 * (nflWeek - 1) + 5) * 86_400_000);
}

/** Wall-clock `hh:mm` on a calendar day in `tz`, as an instant. */
export function zonedTime(day: Date, hhmm: string, tz: string): Date {
  const [h, m] = hhmm.split(":").map(Number) as [number, number];
  const guess = Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), h, m);
  // The zone's offset at that moment: format the guess in tz and read it back as UTC.
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" })
      .formatToParts(new Date(guess))
      .map((p) => [p.type, p.value]),
  );
  const seen = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute));
  return new Date(guess - (seen - guess));
}

/** The day this article would have published in its own season, or null when it isn't tied to a week. */
export function editionDate(a: { type: string; season: number | null; week: number | null }, ctx: EditionContext): Date | null {
  if (a.season == null) return null;
  const year = a.season;
  const map = ctx.periods.get(year);
  const weeksOf = (mp: number) => map?.get(mp) ?? [mp];
  let base: Date;
  let slot = ctx.slots.get(a.type);
  if (a.type === "season-review") {
    const fw = ctx.finalWeek.get(year);
    if (fw == null) return null;
    // The week after the championship recap.
    base = new Date(tuesdayAfter(year, Math.max(...weeksOf(fw))).getTime() + 7 * 86_400_000);
    slot = { publishDay: 2, publishTime: "12:00" };
  } else {
    if (a.week == null || a.week < 1) return null;
    base = BEFORE_THE_WEEK.has(a.type) ? tuesdayAfter(year, Math.min(...weeksOf(a.week)) - 1) : tuesdayAfter(year, Math.max(...weeksOf(a.week)));
  }
  const day = slot ? new Date(base.getTime() + ((slot.publishDay - 2 + 7) % 7) * 86_400_000) : base;
  return zonedTime(day, slot?.publishTime ?? "09:00", ctx.tz);
}

/**
 * The date to show and sort by. An article that published on time keeps its real publish time; one written more than
 * a week after its slot (an archive article) takes its edition date.
 */
export function articleDate(a: { type: string; season: number | null; week: number | null; publishedAt: Date | null }, ctx: EditionContext): { date: Date | null; archive: boolean } {
  const ed = editionDate(a, ctx);
  if (ed && (!a.publishedAt || a.publishedAt.getTime() > ed.getTime() + GRACE_MS)) return { date: ed, archive: true };
  return { date: a.publishedAt, archive: false };
}
