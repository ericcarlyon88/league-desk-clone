/** Everything the admin data health page shows, read straight from the database (and the backup folder). */
import { espnAuth } from "@/lib/league-setup";
import { readdirSync, statSync } from "node:fs";
import path from "node:path";
import { and, asc, desc, eq, inArray, max, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { jobs, manualLineupFills, matchups, rawImports, seasons } from "@/db/schema";

export type SeasonHealth = {
  year: number;
  status: string;
  verified: boolean;
  importedAt: Date | null;
  verifiedAt: Date | null;
  lineupCoverage: string | null;
  problems: number;
  incompleteLineups: number;
  /** Sides whose player points include a stat correction ESPN made after the game. */
  statCorrections: number;
  handFilled: number;
  transactions: string;
  lastFetch: Date | null;
};

export async function seasonHealth(db: Db): Promise<SeasonHealth[]> {
  const rows = await db.select().from(seasons).orderBy(desc(seasons.year));
  const gaps = await db
    .select({
      season: matchups.season,
      n: sql<number>`sum((case when ${matchups.homeLineupComplete} = false then 1 else 0 end) + (case when ${matchups.awayLineupComplete} = false then 1 else 0 end))`,
      corrections: sql<number>`sum((case when ${matchups.homeStatCorrectionCenti} is not null then 1 else 0 end) + (case when ${matchups.awayStatCorrectionCenti} is not null then 1 else 0 end))`,
    })
    .from(matchups)
    .groupBy(matchups.season);
  const fills = await db
    .select({ season: manualLineupFills.season, n: sql<number>`count(distinct (${manualLineupFills.scoringPeriod}, ${manualLineupFills.clubId}))` })
    .from(manualLineupFills)
    .where(sql`${manualLineupFills.playerId} is not null`)
    .groupBy(manualLineupFills.season);
  const fetched = await db.select({ season: rawImports.season, at: max(rawImports.fetchedAt) }).from(rawImports).groupBy(rawImports.season);
  const by = <T extends { season: number }>(list: T[]) => new Map(list.map((r) => [r.season, r]));
  const gapOf = by(gaps);
  const fillOf = by(fills);
  const fetchOf = by(fetched);
  return rows.map((s) => {
    const v = (s.verification ?? {}) as { problems?: unknown[]; transactions?: { status?: string } };
    return {
      year: s.year,
      status: s.status,
      verified: Boolean(s.verifiedAt),
      importedAt: s.importedAt,
      verifiedAt: s.verifiedAt,
      lineupCoverage: s.lineupCoverage,
      problems: v.problems?.length ?? 0,
      incompleteLineups: Number(gapOf.get(s.year)?.n ?? 0),
      statCorrections: Number(gapOf.get(s.year)?.corrections ?? 0),
      handFilled: Number(fillOf.get(s.year)?.n ?? 0),
      transactions: v.transactions?.status ?? "not imported",
      lastFetch: fetchOf.get(s.year)?.at ?? null,
    };
  });
}

export async function recentJobs(db: Db, limit = 25) {
  return db.select().from(jobs).orderBy(desc(jobs.id)).limit(limit);
}

/** Failed jobs an admin hasn't dismissed yet (a dismissal is stored in the job's result, so the failure itself stays on record). */
export async function failedJobs(db: Db) {
  return db
    .select()
    .from(jobs)
    .where(and(eq(jobs.status, "failed"), sql`(${jobs.result} ->> 'dismissedAt') is null`))
    .orderBy(asc(jobs.id));
}

/** Marks failed jobs as seen. Only failed jobs change; returns the ids dismissed. */
export async function dismissFailedJobs(db: Db, ids: number[], by: string, at = new Date()) {
  if (!ids.length) return [];
  const rows = await db
    .update(jobs)
    .set({ result: { dismissedBy: by, dismissedAt: at.toISOString() } })
    .where(and(eq(jobs.status, "failed"), inArray(jobs.id, ids)))
    .returning({ id: jobs.id });
  return rows.map((r) => r.id);
}

/** Whether the ESPN cookies are set (never their values). */
/** Whether ESPN cookies are in use: saved in Admin › League setup, or ESPN_S2 / ESPN_SWID on the server. */
export function espnCookiesSet() {
  const a = espnAuth();
  return { espnS2: Boolean(a.espnS2), swid: Boolean(a.swid) };
}

/** The newest backup: PGlite .tar.gz files in data/backups, or on the server the pg_dump files in BACKUP_DIR. */
export function latestBackup(
  dir = process.env.BACKUP_DIR || path.join(/* turbopackIgnore: true */ process.cwd(), "data", "backups"),
): { file: string; at: Date; bytes: number } | null {
  try {
    const files = readdirSync(dir)
      .filter((f) => f.endsWith(".tar.gz") || f.endsWith(".dump"))
      .map((f) => ({ file: f, stat: statSync(path.join(dir, f)) }))
      .sort((a, b) => b.stat.mtimeMs - a.stat.mtimeMs);
    const f = files[0];
    return f ? { file: f.file, at: f.stat.mtime, bytes: f.stat.size } : null;
  } catch {
    return null;
  }
}
