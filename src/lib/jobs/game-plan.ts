/**
 * Turns the NFL's sets of games into refresh jobs:
 *   before each set   refresh-live    rosters, injuries, projections (inactives are out by then)
 *   after each set    refresh-scores  live scores, plus rosters and injuries
 *   after the week's last set, also refresh-season, so the week is verified as soon as ESPN finalises it
 *                     (the Tuesday 5:00 refresh-season still runs as the backstop)
 * Dedupe keys are built from the time, so planning again never queues a job twice.
 */
import { gameWindows, type GameWindow, type Kickoff } from "@/lib/espn/game-windows";

export type PlannedJob = { kind: string; runAt: Date; dedupeKey: string; payload: { season: number; period: number; set: string } };

/** Wait this long after the week's last set before trying to verify it. */
export const VERIFY_AFTER_MIN = 60;

export function planJobs(kickoffs: Kickoff[], season: number, now: Date, label: (w: GameWindow) => string): PlannedJob[] {
  const out: PlannedJob[] = [];
  for (const w of gameWindows(kickoffs)) {
    const payload = { season, period: w.period, set: label(w) };
    const add = (kind: string, runAt: Date) => {
      if (runAt.getTime() > now.getTime()) out.push({ kind, runAt, dedupeKey: `${kind}:games:${runAt.toISOString()}`, payload });
    };
    add("refresh-live", w.before);
    add("refresh-scores", w.after);
    if (w.lastOfPeriod) add("refresh-season", new Date(w.after.getTime() + VERIFY_AFTER_MIN * 60_000));
  }
  return out.sort((a, b) => a.runAt.getTime() - b.runAt.getTime());
}

/** "Sun 12:00 PM (2 games)" in the league's time zone, for the job log. */
export function windowLabel(w: GameWindow, timeZone: string): string {
  const when = w.first.toLocaleString("en-US", { timeZone, weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  return `week ${w.period}, ${when} (${w.games} game${w.games === 1 ? "" : "s"})`;
}
