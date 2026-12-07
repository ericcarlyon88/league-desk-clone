/**
 * Live (unverified) data for the week being played: each team's roster with injury status and ESPN's projection,
 * and the best free agents. Fetched read-only from ESPN, normalised to the few fields the site shows (no ESPN news
 * text), and stored as one snapshot per kind in live_snapshots. Pages label it as live and never mix it with
 * verified results.
 */
import { eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { liveSnapshots } from "@/db/schema";
import { fetchEspn, type EspnAuth } from "./client";
import { BENCH_SLOTS, POSITION_LABEL, SLOT_LABEL } from "./normalize";

type Obj = Record<string, unknown>;
const asObj = (v: unknown): Obj | undefined => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : undefined);
const asArr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
const centi = (v: number | null) => (v === null ? null : Math.round(v * 100));

/** ESPN injury words, as the site shows them. ACTIVE / NORMAL mean healthy. */
export const INJURY_LABEL: Record<string, string> = {
  QUESTIONABLE: "Questionable",
  DOUBTFUL: "Doubtful",
  OUT: "Out",
  INJURY_RESERVE: "Injured reserve",
  SUSPENSION: "Suspended",
  DAY_TO_DAY: "Day to day",
};
export const isHurt = (s: string | null) => !!s && s in INJURY_LABEL;

export type LivePlayer = {
  playerId: number;
  name: string;
  position: string | null;
  slot: string;
  started: boolean;
  injury: string | null;
  /** ESPN's projection for this scoring period, hundredths. */
  projCenti: number | null;
  acquired: "draft" | "add" | "trade" | null;
};
export type LiveTeam = { clubId: number; players: LivePlayer[]; projCenti: number };
export type LiveRosters = { season: number; scoringPeriod: number; teams: LiveTeam[] };

export type FreeAgent = { playerId: number; name: string; position: string | null; projCenti: number | null; ownedPct: number | null; injury: string | null; status: "free agent" | "waivers" };
export type LiveFreeAgents = { season: number; scoringPeriod: number; players: FreeAgent[] };

function projectionFor(player: Obj, period: number): number | null {
  const s = asArr(player.stats).map(asObj).find((x) => x && num(x.statSourceId) === 1 && num(x.scoringPeriodId) === period);
  return centi(num(s?.appliedTotal));
}

export function parseLiveRosters(raw: unknown, season: number, period: number): LiveRosters {
  const r = asObj(raw) ?? {};
  const teams: LiveTeam[] = asArr(r.teams).map((t) => {
    const o = asObj(t) ?? {};
    const players: LivePlayer[] = asArr(asObj(o.roster)?.entries).flatMap((e) => {
      const en = asObj(e) ?? {};
      const pl = asObj(asObj(en.playerPoolEntry)?.player) ?? {};
      const id = num(en.playerId) ?? num(pl.id);
      if (id === null) return [];
      const slotId = num(en.lineupSlotId) ?? 20;
      const acq = str(en.acquisitionType);
      return [{
        playerId: id,
        name: str(pl.fullName) ?? `Player ${id}`,
        position: POSITION_LABEL[num(pl.defaultPositionId) ?? -1] ?? null,
        slot: SLOT_LABEL[slotId] ?? String(slotId),
        started: !BENCH_SLOTS.has(slotId),
        injury: str(pl.injuryStatus) ?? str(en.injuryStatus),
        projCenti: projectionFor(pl, period),
        acquired: acq === "DRAFT" ? "draft" : acq === "ADD" ? "add" : acq === "TRADE" ? "trade" : null,
      }];
    });
    const projCenti = players.filter((p) => p.started).reduce((a, p) => a + (p.projCenti ?? 0), 0);
    return { clubId: num(o.id) ?? 0, players, projCenti };
  });
  return { season, scoringPeriod: period, teams };
}

export function parseFreeAgents(raw: unknown, season: number, period: number): LiveFreeAgents {
  const r = asObj(raw) ?? {};
  const players: FreeAgent[] = asArr(r.players).flatMap((x) => {
    const o = asObj(x) ?? {};
    const pl = asObj(o.player) ?? {};
    const id = num(pl.id) ?? num(o.id);
    if (id === null) return [];
    return [{
      playerId: id,
      name: str(pl.fullName) ?? `Player ${id}`,
      position: POSITION_LABEL[num(pl.defaultPositionId) ?? -1] ?? null,
      projCenti: projectionFor(pl, period),
      ownedPct: num(asObj(pl.ownership)?.percentOwned),
      injury: str(pl.injuryStatus),
      status: str(o.status) === "WAIVERS" ? "waivers" : "free agent",
    }];
  });
  return { season, scoringPeriod: period, players };
}

const FA_FILTER = (limit: number) =>
  JSON.stringify({ players: { filterStatus: { value: ["FREEAGENT", "WAIVERS"] }, filterSlotIds: { value: [0, 2, 4, 6, 16, 17] }, limit, sortPercOwned: { sortAsc: false, sortPriority: 1 } } });

/** Fetches the current week's rosters and free agents from ESPN and saves both snapshots. Three read-only calls. */
export async function refreshLive(db: Db, leagueId: string, auth: EspnAuth, season: number): Promise<{ scoringPeriod: number; teams: number; freeAgents: number }> {
  const status = (await fetchEspn(leagueId, season, "view=mStatus", auth)).json as Obj;
  const period = num(status.scoringPeriodId) ?? num(asObj(status.status)?.currentMatchupPeriod);
  if (period === null) throw new Error("ESPN didn't say which week is current");
  const rosters = parseLiveRosters((await fetchEspn(leagueId, season, `view=mTeam&view=mRoster&scoringPeriodId=${period}`, auth)).json, season, period);
  const fa = parseFreeAgents((await fetchEspn(leagueId, season, `view=kona_player_info&scoringPeriodId=${period}`, auth, fetch, { "X-Fantasy-Filter": FA_FILTER(150) })).json, season, period);
  if (!rosters.teams.length) throw new Error("ESPN returned no rosters");
  await saveSnapshot(db, "rosters", season, period, rosters);
  await saveSnapshot(db, "free-agents", season, period, fa);
  return { scoringPeriod: period, teams: rosters.teams.length, freeAgents: fa.players.length };
}

async function saveSnapshot(db: Db, kind: string, season: number, scoringPeriod: number, data: unknown) {
  const row = { kind, season, scoringPeriod, data, fetchedAt: new Date() };
  await db.insert(liveSnapshots).values(row).onConflictDoUpdate({ target: liveSnapshots.kind, set: row });
}

export async function loadSnapshot<T>(db: Db, kind: "rosters" | "free-agents" | "scores"): Promise<{ fetchedAt: Date; scoringPeriod: number; season: number; data: T } | null> {
  const [row] = await db.select().from(liveSnapshots).where(eq(liveSnapshots.kind, kind));
  return row ? { fetchedAt: row.fetchedAt, scoringPeriod: row.scoringPeriod, season: row.season, data: row.data as T } : null;
}

/** One matchup's live (unofficial) score: ESPN's running total and its projection for the rest of the week. */
export type LiveGame = { homeClubId: number; awayClubId: number; homeCenti: number; awayCenti: number; homeProjCenti: number | null; awayProjCenti: number | null };
export type LiveScores = { season: number; matchupPeriod: number; games: LiveGame[] };

/** The current matchup period's scores from view=mScoreboard (totalPointsLive / totalProjectedPointsLive). */
export function parseLiveScores(raw: unknown, season: number): LiveScores {
  const r = asObj(raw) ?? {};
  const period = num(asObj(r.status)?.currentMatchupPeriod);
  if (period === null) throw new Error("ESPN didn't say which matchup period is current");
  const games: LiveGame[] = [];
  for (const m of asArr(r.schedule)) {
    const o = asObj(m);
    if (!o || num(o.matchupPeriodId) !== period) continue;
    const h = asObj(o.home), a = asObj(o.away);
    const hc = num(h?.teamId), ac = num(a?.teamId);
    if (hc === null || ac === null) continue; // a bye has no away side
    games.push({
      homeClubId: hc,
      awayClubId: ac,
      homeCenti: centi(num(h?.totalPointsLive) ?? num(h?.totalPoints) ?? 0)!,
      awayCenti: centi(num(a?.totalPointsLive) ?? num(a?.totalPoints) ?? 0)!,
      homeProjCenti: centi(num(h?.totalProjectedPointsLive)),
      awayProjCenti: centi(num(a?.totalProjectedPointsLive)),
    });
  }
  return { season, matchupPeriod: period, games };
}

/** Saves the live scores of the matchups being played. Read-only on ESPN; never touches verified data. */
export async function refreshScores(db: Db, leagueId: string, auth: EspnAuth, season: number): Promise<{ matchupPeriod: number; games: number }> {
  const scores = parseLiveScores((await fetchEspn(leagueId, season, "view=mScoreboard&view=mStatus", auth)).json, season);
  if (!scores.games.length) throw new Error("ESPN returned no matchups for the current week");
  await saveSnapshot(db, "scores", season, scores.matchupPeriod, scores);
  return { matchupPeriod: scores.matchupPeriod, games: scores.games.length };
}
