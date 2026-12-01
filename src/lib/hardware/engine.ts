/**
 * The award engine: verified data in, grants out (award_grants, grantedBy "rule").
 *
 * Rules it follows (hardware-design/RULES-HANDOVER.md):
 * - Verified seasons only; games of an open season only through its last verified week.
 * - ESPN cross-check: a finished season whose computed final disagrees with ESPN's champion or final ranks grants
 *   nothing and is listed in site_settings "hardware_flagged_seasons" (shown on Data health; its grants are hidden).
 * - Locking: an open season's season/weekly grants are provisional and replaced on each run. A finished season is
 *   granted once, then locked (site_settings "hardware_locked_seasons") and never recomputed. Career grants are only
 *   ever added.
 * - Disabled and archived awards get no new grants; existing grants always stay.
 * - Idempotent: each grant has a unique natural key, so a second run adds nothing.
 * - Thresholds (Big Number, Monster Game, Career Points) are set once from history and stored with how they were
 *   chosen (site_settings "hardware_thresholds"); never changed afterwards.
 */
import { and, eq, inArray, isNotNull } from "drizzle-orm";
import type { Db } from "@/db/client";
import { awardGrants, siteSettings } from "@/db/schema";
import { league } from "@/config/league";
import { gamesOf, loadSeason, namedLineupsOf, picksOf, seasonTeamsOf, transactionsOf, verifiedSeasons } from "@/lib/data/league";
import { listAwards } from "./index";
import { RULES, naturalKey, type Ctx, type Draft, type SeasonCtx, type Thresholds } from "./rules";
import { finalOf, loserOf, regularGames, sides, winnerOf } from "./rules/util";

/** Awards added after seasons were first locked (Dec 1, 2026): granted into the locked seasons once. */
export const NEW_SINCE_LOCK = new Set(["champion-banner", "division-banner-east", "division-banner-west", "founder-banner", "manager-of-the-year", "season-mvp", "all-league-first", "all-league-second"]);

export type Report = {
  ranAt: string;
  seasons: number[];
  inserted: number;
  replacedOpen: number;
  skippedPaused: number;
  byAward: Record<string, number>;
  flagged: { season: number; problem: string }[];
  locked: number[];
  thresholds: StoredThresholds;
  missingRules: string[];
};

export type StoredThresholds = Thresholds & { setAt: string; method: Record<string, string> };

async function readSetting<T>(db: Db, key: string): Promise<T | undefined> {
  const [row] = await db.select().from(siteSettings).where(eq(siteSettings.key, key));
  return row?.value as T | undefined;
}
async function writeSetting(db: Db, key: string, value: unknown, actor: string) {
  await db.insert(siteSettings).values({ key, value, updatedBy: actor }).onConflictDoUpdate({ target: siteSettings.key, set: { value, updatedBy: actor, updatedAt: new Date() } });
}

export async function buildContext(db: Db): Promise<{ seasons: SeasonCtx[] }> {
  const list = (await verifiedSeasons(db)).sort((a, b) => a.year - b.year);
  const seasons: SeasonCtx[] = [];
  for (const s of list) {
    const v = s.verification as { decidedThrough?: number } | null;
    const complete = s.status === "complete";
    const regularWeeks = s.regularSeasonWeeks ?? 0;
    const decidedThrough = complete ? Math.max(s.lastScoredWeek ?? 0, regularWeeks) : (v?.decidedThrough ?? 0);
    const [{ slotCounts }, teams, games, lines, moves, picks] = await Promise.all([
      loadSeason(db, s.year),
      seasonTeamsOf(db, s.year),
      gamesOf(db, s.year),
      s.lineupCoverage && s.lineupCoverage !== "none" ? namedLineupsOf(db, s.year) : Promise.resolve(null),
      transactionsOf(db, s.year),
      s.lineupCoverage && s.lineupCoverage !== "none" ? picksOf(db, s.year) : Promise.resolve([]),
    ]);
    seasons.push({
      year: s.year,
      complete,
      teamCount: s.teamCount ?? teams.length,
      regularWeeks,
      standingsThrough: Math.min(regularWeeks, decidedThrough),
      decidedThrough,
      playoffTeams: s.playoffTeams ?? 0,
      championClubId: complete ? s.championClubId : null,
      coverage: s.lineupCoverage,
      slotCounts,
      teams: teams.map((t) => ({ clubId: t.clubId, ownerId: t.ownerId, seed: t.playoffSeed, finalRank: complete ? t.finalRank : null, divisionId: t.divisionId })),
      divisions: ((s.settings as { scheduleSettings?: { divisions?: { id: number; name: string }[] } } | null)?.scheduleSettings?.divisions ?? []).map((x) => ({ id: x.id, name: x.name })),
      games: games.filter((g) => g.awayClubId !== null && g.winner !== "undecided" && g.matchupPeriod <= decidedThrough),
      lines: lines ? lines.filter((l) => l.scoringPeriod <= decidedThrough).map((l) => ({ week: l.scoringPeriod, clubId: l.clubId, playerId: l.playerId, name: l.name, position: l.position, slot: l.slot, started: l.started, pts: l.pointsCenti, proj: l.projectedCenti })) : null,
      moves: moves ? moves.map((m) => ({ id: m.id, week: m.scoringPeriod, type: m.type, clubId: m.clubId, items: m.items.map((i) => ({ playerId: i.playerId, action: i.action as "add" | "drop" | "trade", fromClubId: i.fromClubId, toClubId: i.toClubId })) })) : null,
      picks: picks.map((p) => ({ clubId: p.clubId, playerId: p.playerId })),
    });
  }
  return { seasons };
}

/** Thresholds from finished seasons' history. Only called when none are stored yet. */
export function chooseThresholds(seasons: SeasonCtx[]): StoredThresholds {
  const done = seasons.filter((s) => s.complete);
  const scores = done.flatMap((s) => s.games.flatMap(sides).map((x) => x.for)).sort((a, b) => a - b);
  const nearestRank = (q: number) => scores[Math.max(0, Math.ceil(q * scores.length) - 1)] ?? 15000;
  const big = nearestRank(0.95);
  const starts = done.flatMap((s) => (s.lines ?? []).filter((l) => l.started).map((l) => l.pts));
  const monster = 4000;
  const monsterShare = starts.length ? starts.filter((x) => x >= monster).length / starts.length : 0;
  // Career points: career regular-season totals of owners with at least three finished seasons (short stints would
  // drag the steps down), rounded down to the nearest 1,000 points.
  const tot = new Map<number, number>();
  const yrs = new Map<number, Set<number>>();
  for (const s of done) for (const g of regularGames(s)) for (const x of sides(g)) {
    const o = s.teams.find((t) => t.clubId === x.club)?.ownerId;
    if (o == null) continue;
    tot.set(o, (tot.get(o) ?? 0) + x.for);
    yrs.set(o, (yrs.get(o) ?? new Set()).add(s.year));
  }
  const careers = [...tot.entries()].filter(([o]) => (yrs.get(o)?.size ?? 0) >= 3).map(([, v]) => v).sort((a, b) => a - b);
  const pick = (q: number) => Math.max(100000, Math.floor((careers[Math.max(0, Math.ceil(q * careers.length) - 1)] ?? 0) / 100000) * 100000);
  let cp: [number, number, number] = [pick(0.25), pick(0.5), pick(0.9)];
  if (!(cp[0] < cp[1] && cp[1] < cp[2])) cp = [cp[0], cp[0] + 500000, cp[0] + 1000000];
  return {
    bigNumberCenti: big,
    monsterGameCenti: monster,
    careerPoints: cp,
    setAt: new Date().toISOString(),
    method: {
      bigNumber: `95th percentile (nearest rank) of ${scores.length} team scores in ${done.length} finished seasons`,
      monsterGame: `40.00 points, as proposed; checked against ${starts.length} starts in history: ${(monsterShare * 100).toFixed(2)}% reached it`,
      careerPoints: `25th, 50th and 90th percentile of the career regular-season points of the ${careers.length} owners with at least three finished seasons, through ${done[done.length - 1]?.year ?? "—"}, rounded down to the nearest 1,000`,
    },
  };
}

/** The cross-check: a finished season's computed final must agree with ESPN's champion and final ranks. */
export function crossCheck(s: SeasonCtx): string | null {
  if (!s.complete) return null;
  const f = finalOf(s);
  if (!f) return "no single championship game found";
  const w = winnerOf(f), l = loserOf(f);
  if (w !== s.championClubId) return `computed champion (club ${w}) is not ESPN's champion (club ${s.championClubId})`;
  if (s.teams.find((t) => t.clubId === w)?.finalRank !== 1) return "champion's ESPN final rank is not 1";
  if (s.teams.find((t) => t.clubId === l)?.finalRank !== 2) return "final loser's ESPN final rank is not 2";
  if (!s.teams.some((t) => t.finalRank === s.teamCount)) return "no team has ESPN's last-place final rank";
  return null;
}

/** Milestone targets from step labels like "Bronze 50". */
export function stepTargets(awards: { id: string; steps: { label: string }[] | null }[]): Record<string, [number, number, number]> {
  const out: Record<string, [number, number, number]> = {};
  for (const a of awards) {
    const nums = (a.steps ?? []).map((s) => Number(/(\d[\d,]*)/.exec(s.label)?.[1]?.replace(/,/g, "")));
    if (nums.length === 3 && nums.every((n) => Number.isFinite(n) && n > 0)) out[a.id] = nums as [number, number, number];
  }
  return out;
}

/** Pure part: drafts for a context, minus flagged seasons. */
export function computeDrafts(ctx: Ctx, flagged: Set<number>): Draft[] {
  const all = Object.values(RULES).flatMap((r) => r(ctx));
  const seen = new Set<string>();
  return all.filter((d) => {
    if (flagged.has(d.season)) return false;
    const k = naturalKey(d);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export async function runAwardRules(db: Db, actor = "rules"): Promise<Report> {
  const awards = await listAwards(db);
  const byId = new Map(awards.map((a) => [a.id, a]));
  const { seasons } = await buildContext(db);

  let thresholds = await readSetting<StoredThresholds>(db, "hardware_thresholds");
  if (!thresholds) {
    thresholds = chooseThresholds(seasons);
    await writeSetting(db, "hardware_thresholds", thresholds, actor);
  }
  const ctx: Ctx = { seasons, firstSeason: league().firstSeason, thresholds, stepTargets: stepTargets(awards) };

  const flaggedList = seasons.map((s) => ({ season: s.year, problem: crossCheck(s) })).filter((x): x is { season: number; problem: string } => x.problem !== null);
  await writeSetting(db, "hardware_flagged_seasons", flaggedList, actor);
  const flagged = new Set(flaggedList.map((f) => f.season));
  const locked = new Set(((await readSetting<number[]>(db, "hardware_locked_seasons")) ?? []).map(Number));

  const isCareer = (id: string) => (byId.get(id)?.cadence ?? "").startsWith("Career");
  // Awards that have already had their one pass over the locked seasons. The first time this runs, every award
  // except those added since (NEW_SINCE_LOCK) counts as done, so existing trophies in locked seasons never change.
  const storedBackfill = await readSetting<string[]>(db, "hardware_backfilled_awards");
  const backfilled = new Set(storedBackfill ?? [...byId.keys()].filter((id) => !NEW_SINCE_LOCK.has(id)));
  let skippedPaused = 0;
  const existingKeys = new Set((await db.select({ k: awardGrants.naturalKey }).from(awardGrants)).map((r) => r.k).filter((k): k is string => k != null));
  const candidates = computeDrafts(ctx, flagged).filter((d) => {
    const a = byId.get(d.awardId);
    if (!a) return false;
    if (a.status !== "enabled") {
      skippedPaused++;
      return false;
    }
    return !locked.has(d.season) || isCareer(d.awardId) || !backfilled.has(d.awardId);
  });

  // Owner milestones are once per owner (per step, per rival), whichever club or ESPN account earned them: an owner
  // merged from two accounts must not hold two "Career Wins · Bronze".
  const PER_OWNER = new Set(["career-wins", "career-points", "playoff-regular", "gameball-collector", "landlord", "original", "founder-banner", "iron-man"]);
  const ownerKey = (g: { awardId: string; step: string | null; ownerId: number | null; rivalOwnerId: number | null }) => `${g.awardId}|${g.step ?? ""}|${g.ownerId}|${g.rivalOwnerId ?? ""}`;
  const held = new Set(
    (await db.select({ awardId: awardGrants.awardId, step: awardGrants.step, ownerId: awardGrants.ownerId, rivalOwnerId: awardGrants.rivalOwnerId, key: awardGrants.naturalKey }).from(awardGrants).where(inArray(awardGrants.awardId, [...PER_OWNER])))
      .filter((g) => g.ownerId != null)
      .map(ownerKey),
  );
  const drafts = candidates
    .sort((a, b) => a.season - b.season || (a.week ?? 0) - (b.week ?? 0))
    .filter((d) => {
      if (!PER_OWNER.has(d.awardId) || d.ownerId == null) return true;
      const k = ownerKey(d);
      if (held.has(k) && !existingKeys.has(naturalKey(d))) return false;
      held.add(k);
      return true;
    });

  // Open seasons: replace provisional season/weekly grants of enabled awards (career grants are never removed).
  let replacedOpen = 0;
  const open = seasons.filter((s) => !s.complete).map((s) => s.year);
  const enabledNonCareer = awards.filter((a) => a.status === "enabled" && !a.cadence.startsWith("Career")).map((a) => a.id);
  if (open.length && enabledNonCareer.length) {
    const keep = new Set(drafts.filter((d) => open.includes(d.season)).map(naturalKey));
    const existing = await db
      .select({ id: awardGrants.id, key: awardGrants.naturalKey })
      .from(awardGrants)
      .where(and(inArray(awardGrants.season, open), eq(awardGrants.grantedBy, "rule"), inArray(awardGrants.awardId, enabledNonCareer), isNotNull(awardGrants.naturalKey)));
    const stale = existing.filter((e) => !keep.has(e.key!)).map((e) => e.id);
    if (stale.length) {
      await db.delete(awardGrants).where(inArray(awardGrants.id, stale));
      replacedOpen = stale.length;
    }
  }

  let inserted = 0;
  const byAward: Record<string, number> = {};
  for (let i = 0; i < drafts.length; i += 500) {
    const chunk = drafts.slice(i, i + 500);
    const rows = await db
      .insert(awardGrants)
      .values(chunk.map((d) => ({ awardId: d.awardId, step: d.step, season: d.season, week: d.week, clubId: d.clubId, ownerId: d.ownerId, rivalOwnerId: d.rivalOwnerId, reason: d.reason, naturalKey: naturalKey(d), grantedBy: "rule" })))
      .onConflictDoNothing({ target: awardGrants.naturalKey })
      .returning({ awardId: awardGrants.awardId });
    inserted += rows.length;
    for (const r of rows) byAward[r.awardId] = (byAward[r.awardId] ?? 0) + 1;
  }

  // Finished, verified, unflagged seasons are locked after their first full run.
  const nowLocked = [...new Set([...locked, ...seasons.filter((s) => s.complete && !flagged.has(s.year)).map((s) => s.year)])].sort((a, b) => a - b);
  await writeSetting(db, "hardware_locked_seasons", nowLocked, actor);
  // Every enabled award has now had its pass over the locked seasons.
  await writeSetting(db, "hardware_backfilled_awards", [...new Set([...backfilled, ...[...byId.values()].filter((a) => a.status === "enabled").map((a) => a.id)])].sort(), actor);

  const report: Report = {
    ranAt: new Date().toISOString(),
    seasons: seasons.map((s) => s.year),
    inserted,
    replacedOpen,
    skippedPaused,
    byAward,
    flagged: flaggedList,
    locked: nowLocked,
    thresholds,
    missingRules: awards.filter((a) => !RULES[a.id]).map((a) => a.id),
  };
  await writeSetting(db, "hardware_last_run", report, actor);
  return report;
}

export async function hardwareStatus(db: Db) {
  return {
    thresholds: await readSetting<StoredThresholds>(db, "hardware_thresholds"),
    flagged: (await readSetting<{ season: number; problem: string }[]>(db, "hardware_flagged_seasons")) ?? [],
    locked: (await readSetting<number[]>(db, "hardware_locked_seasons")) ?? [],
    lastRun: await readSetting<Report>(db, "hardware_last_run"),
  };
}
