/**
 * The live (unverified) week: ESPN's rosters, injuries and projections, and free agents, from the latest snapshot.
 * Shown only on This Week, always labelled live. A snapshot for a week that's already verified is treated as stale.
 */
import type { Db } from "@/db/client";
import { and, asc, eq, gt, inArray } from "drizzle-orm";
import { jobs } from "@/db/schema";
import { isHurt, loadSnapshot, type FreeAgent, type LivePlayer, type LiveFreeAgents, type LiveRosters, type LiveScores } from "@/lib/espn/live-week";
import type { League } from "./model";

export type LiveWeek = {
  fetchedAt: Date;
  week: number;
  rosters: LiveRosters;
  freeAgents: LiveFreeAgents | null;
};

export async function liveWeek(db: Db, L: League): Promise<LiveWeek | null> {
  const s = L.current;
  const r = await loadSnapshot<LiveRosters>(db, "rosters");
  if (!s || !r || r.season !== s.year || r.scoringPeriod <= s.decidedThrough) return null;
  const fa = await loadSnapshot<LiveFreeAgents>(db, "free-agents");
  return { fetchedAt: r.fetchedAt, week: r.scoringPeriod, rosters: r.data, freeAgents: fa && fa.season === s.year && fa.scoringPeriod === r.scoringPeriod ? fa.data : null };
}

/**
 * Live (unofficial) scores of the week being played, from the latest refresh. Null once that week is verified: the
 * checked results take over.
 */
export async function liveScores(db: Db, L: League): Promise<{ fetchedAt: Date; week: number; scores: LiveScores; next: Date | null } | null> {
  const s = L.current;
  const r = await loadSnapshot<LiveScores>(db, "scores");
  if (!s || !r || r.season !== s.year || r.data.matchupPeriod <= s.decidedThrough || !r.data.games.length) return null;
  return { fetchedAt: r.fetchedAt, week: r.data.matchupPeriod, scores: r.data, next: await nextScoreRefresh(db) };
}

/** When the next planned live-score refresh is due, if one is queued. */
export async function nextScoreRefresh(db: Db, now = new Date()): Promise<Date | null> {
  const [row] = await db
    .select({ runAt: jobs.runAt })
    .from(jobs)
    .where(and(inArray(jobs.kind, ["refresh-scores"]), eq(jobs.status, "queued"), gt(jobs.runAt, now)))
    .orderBy(asc(jobs.runAt))
    .limit(1);
  return row?.runAt ?? null;
}

/** Lineup slots a player of each position can fill. */
const SLOTS_FOR: Record<string, string[]> = {
  QB: ["QB", "OP"],
  RB: ["RB", "RB/WR", "FLEX", "OP"],
  WR: ["WR", "RB/WR", "WR/TE", "FLEX", "OP"],
  TE: ["TE", "WR/TE", "FLEX", "OP"],
  K: ["K"],
  "D/ST": ["D/ST"],
};

export type Upgrade = { clubId: number; replaces: LivePlayer; gainCenti: number };

/** Teams a free agent would start for: his projection beats their weakest starter in a slot he can fill. */
export function wouldStartFor(fa: FreeAgent, rosters: LiveRosters): Upgrade[] {
  if (fa.projCenti === null || !fa.position || isHurt(fa.injury)) return [];
  const slots = SLOTS_FOR[fa.position] ?? [];
  const out: Upgrade[] = [];
  for (const t of rosters.teams) {
    const weakest = t.players
      .filter((p) => p.started && slots.includes(p.slot))
      .sort((a, b) => (a.projCenti ?? 0) - (b.projCenti ?? 0))[0];
    if (weakest && (weakest.projCenti ?? 0) < fa.projCenti) out.push({ clubId: t.clubId, replaces: weakest, gainCenti: fa.projCenti - (weakest.projCenti ?? 0) });
  }
  return out.sort((a, b) => b.gainCenti - a.gainCenti);
}

export const hurtStarters = (r: LiveRosters) =>
  r.teams.flatMap((t) => t.players.filter((p) => p.started && isHurt(p.injury)).map((p) => ({ clubId: t.clubId, player: p })));
