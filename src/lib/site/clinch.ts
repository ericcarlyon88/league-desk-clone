/** Proven clinched / eliminated flags for the season in progress, memoised per verified week. */
import { clinchStatus, type Clinch } from "@/lib/analytics/clinch";
import { byeCount } from "@/lib/analytics/playoff-odds";
import type { League } from "./model";

// On globalThis so the start-up warm-up (./warm.ts) and the pages share it (they are bundled separately).
const memo: Map<string, Map<number, Clinch>> = ((globalThis as { __ldClinchMemo?: Map<string, Map<number, Clinch>> }).__ldClinchMemo ??= new Map());

export function seasonClinch(L: League): Map<number, Clinch> {
  const s = L.current;
  if (!s || s.complete || s.standingsThrough === 0) return new Map();
  const key = `${s.year}:${s.standingsThrough}:${L.gamesOf(s.year).length}`;
  const hit = memo.get(key);
  if (hit) return hit;
  const teams = L.teamsOf(s.year);
  const stats = new Map(L.stats(s.year).map((x) => [x.clubId, x]));
  const remaining = [
    ...L.gamesOf(s.year).filter((g) => !g.isPlayoff && g.awayClubId !== null && g.matchupPeriod > s.standingsThrough && g.matchupPeriod <= s.regularWeeks),
    ...L.schedule.filter((g) => g.season === s.year && !g.isPlayoff && g.matchupPeriod <= s.regularWeeks),
  ].map((g) => ({ homeClubId: g.homeClubId, awayClubId: g.awayClubId! }));
  const r = clinchStatus({
    clubs: teams.map((t) => t.clubId),
    wins: new Map(teams.map((t) => [t.clubId, (stats.get(t.clubId)?.wins ?? 0) + (stats.get(t.clubId)?.ties ?? 0) / 2])),
    divisionOf: new Map(teams.map((t) => [t.clubId, t.divisionId])),
    remaining,
    playoffTeams: s.playoffTeams,
    byes: byeCount(s.playoffTeams),
  });
  const out = new Map(r.map((x) => [x.clubId, x]));
  memo.clear();
  memo.set(key, out);
  return out;
}

/** The strongest true statement for a team, as a short label. */
export function clinchLabel(c: Clinch | undefined): { text: string; tone: "ok" | "bad" } | null {
  if (!c) return null;
  if (c.playoffs === "eliminated") return { text: "Eliminated", tone: "bad" };
  if (c.division) return { text: c.bye ? "Clinched division & bye" : "Clinched division", tone: "ok" };
  if (c.bye) return { text: "Clinched bye", tone: "ok" };
  if (c.playoffs === "clinched") return { text: "Clinched playoffs", tone: "ok" };
  return null;
}
