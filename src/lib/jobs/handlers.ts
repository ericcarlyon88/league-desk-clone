/** What each job kind does, and when the recurring ones run (league time zone). */
import { espnLeagueId, isConnected, league } from "@/config/league";
import { pruneSessions } from "@/lib/auth/accounts";
import { currentSeason } from "@/lib/current-season";
import { espnAuthFromEnv, liveSource, playerLookup, athleteLookup } from "@/lib/import/live";
import { resolvePlayerNames } from "@/lib/import/player-names";
import { applyOwnerMerges, applyOwnerNames } from "@/lib/import/owner-merges";
import { importSeason } from "@/lib/import/season";
import { verifyBackup, writeBackup } from "@/lib/integrity/backup";
import { runAwardRules } from "@/lib/hardware/engine";
import { refreshLive, refreshScores } from "@/lib/espn/live-week";
import { fetchEspn } from "@/lib/espn/client";
import { fetchProSchedule, parseProSchedule } from "@/lib/espn/game-windows";
import type { Db } from "@/db/client";
import { planJobs, windowLabel } from "./game-plan";
import { eq } from "drizzle-orm";
import { articleSchedules } from "@/db/schema";
import { buildLeague } from "@/lib/site/model";
import { ARTICLE_TYPES, type ArticleType } from "@/lib/articles/facts";
import { draftArticle, publishDue, writerKey } from "@/lib/articles/write";
import { recheckPublished } from "@/lib/articles/recheck";
import { enqueue } from "./runner";
import type { JobHandler, Recurring } from "./runner";

const NOT_CONNECTED = "no ESPN league connected yet (Admin › League setup)";

export const RECURRING: Recurring[] = [
  // Backstop: after Monday night's game, before the Tuesday recap is drafted (6:00). The week is usually verified
  // earlier, by the refresh-season planned after the week's last game (see plan-game-windows).
  { kind: "refresh-season", time: "05:00", days: [2] },
  // Before and after every set of NFL games, whatever the day: planned from ESPN's NFL schedule twice a day, so
  // flexed games and newly set Saturday kickoffs are picked up.
  { kind: "plan-game-windows", time: "04:00" },
  { kind: "plan-game-windows", time: "16:00" },
  // Live rosters, injuries and free agents each morning too (unverified; shown on the live pages only).
  { kind: "refresh-live", time: "07:00" },
  // Articles: each type is drafted on its schedule's draft day (all at 06:00) and published at its publish time.
  { kind: "draft-articles", time: "06:05" },
  { kind: "publish-articles", time: "09:05" },
  { kind: "publish-articles", time: "12:05" },
  { kind: "backup", time: "03:00" },
  { kind: "prune-sessions", time: "03:30" },
];

export const HANDLERS: Record<string, JobHandler> = {
  /** Re-imports the current season live. If ESPN's data fails a check, the last verified copy stays and the job fails. */
  "refresh-season": async ({ db, payload }) => {
    if (!isConnected()) return { skipped: NOT_CONNECTED };
    const cfg = league();
    const leagueId = espnLeagueId();
    const auth = espnAuthFromEnv();
    const year = (payload as { season?: number } | null)?.season ?? currentSeason();
    const r = await importSeason(db, liveSource(leagueId, auth), year, { keepVerified: true });
    const names = await resolvePlayerNames(db, playerLookup(leagueId, auth, false), year, athleteLookup(false));
    if (!r.verified) {
      const first = r.problems.slice(0, 3).map((p) => p.message).join("; ");
      throw new Error(`${year} failed ${r.problems.length} check(s)${r.kept ? "; the last verified copy is still shown" : ""}: ${first}`);
    }
    // Newly verified weeks can earn hardware: run the award rules (idempotent; locked seasons are left alone).
    const awards = await runAwardRules(db, "refresh-season");
    // Published articles are checked again against the refreshed data (a stat correction can change a score).
    await enqueue(db, "recheck-articles", { payload: { actor: "refresh-season" }, maxAttempts: 1, dedupeKey: `recheck-articles:${new Date().toISOString().slice(0, 16)}` });
    return { season: year, status: r.status, counts: r.counts, transactions: r.transactions.status, named: names.named.length, awardsAdded: awards.inserted, flagged: awards.flagged };
  },

  /** Nightly backup, restored into memory and compared before it counts as good. */
  backup: async ({ open }) => {
    if (!open.pglite) return { skipped: "Postgres: backed up by pg_dump on the server" };
    const file = await writeBackup(open);
    const check = await verifyBackup(open, file, { live: true });
    if (!check.ok) throw new Error(`backup ${file} did not restore identically`);
    return { file, seasons: check.seasons.length };
  },

  /** Live data for the week in play: rosters with injuries and projections, and free agents. Read-only. */
  "refresh-live": async ({ db, payload }) => {
    if (!isConnected()) return { skipped: NOT_CONNECTED };
    const cfg = league();
    const year = (payload as { season?: number } | null)?.season ?? currentSeason();
    return refreshLive(db, espnLeagueId(), espnAuthFromEnv(), year);
  },

  /** Live scores after a set of games, with rosters and injuries. Unverified: shown labelled live, never in standings. */
  "refresh-scores": async ({ db, payload }) => {
    if (!isConnected()) return { skipped: NOT_CONNECTED };
    const cfg = league();
    const leagueId = espnLeagueId();
    const year = (payload as { season?: number } | null)?.season ?? currentSeason();
    const scores = await refreshScores(db, leagueId, espnAuthFromEnv(), year);
    const live = await refreshLive(db, leagueId, espnAuthFromEnv(), year);
    return { ...scores, rostersPeriod: live.scoringPeriod, set: (payload as { set?: string } | null)?.set ?? null };
  },

  /** Reads ESPN's NFL schedule for this week and next and queues a refresh before and after each set of games. */
  "plan-game-windows": async ({ db }) => (isConnected() ? planGameWindows(db) : { skipped: NOT_CONNECTED }),

  /**
   * League setup: imports one past or current season live from ESPN and verifies it. A season that fails a check is
   * a result (shown on the setup page with what didn't match), not a job failure; ESPN refusing or not answering is.
   */
  "import-season": async ({ db, payload }) => {
    if (!isConnected()) throw new Error(NOT_CONNECTED);
    const year = (payload as { season?: number } | null)?.season;
    if (!year) throw new Error("import-season needs { season }");
    const r = await importSeason(db, liveSource(espnLeagueId(), espnAuthFromEnv()), year, { keepVerified: true });
    return {
      season: year,
      verified: r.verified,
      status: r.status,
      lineupCoverage: r.lineupCoverage,
      counts: r.counts,
      incompleteLineups: r.notes.filter((n) => n.code !== "manual-fill-rejected").length,
      kept: !!r.kept,
      problems: r.problems.slice(0, 10).map((p) => p.message),
      moreProblems: Math.max(0, r.problems.length - 10),
    };
  },

  /** League setup's last step after an import: player names, owners' names and merges, then the award rules. */
  "setup-finish": async ({ db }) => {
    const names = await resolvePlayerNames(db, playerLookup(espnLeagueId(), espnAuthFromEnv(), false), currentSeason(), athleteLookup(false));
    const cfg = league();
    await applyOwnerMerges(db, cfg.ownerMerges, "league setup");
    await applyOwnerNames(db, cfg.ownerNames, "league setup");
    const awards = await runAwardRules(db, "league setup");
    return { named: names.named.length, unnamed: names.missing.length, awardsAdded: awards.inserted, flagged: awards.flagged };
  },

  /** Runs every award rule over the verified seasons (also queued from Admin > Hardware). */
  "award-rules": async ({ db }) => {
    const r = await runAwardRules(db, "job");
    return { inserted: r.inserted, replacedOpen: r.replacedOpen, flagged: r.flagged, locked: r.locked };
  },

  /**
   * Drafts today's articles (schedule draft day = today, league time), or one type on demand ({ type, force }).
   * Without an Anthropic API key nothing is drafted and the job says so.
   */
  "draft-articles": async ({ db, payload }) => {
    if (!writerKey()) return { skipped: "ANTHROPIC_API_KEY is not set on the server" };
    const p = (payload as { type?: string; force?: boolean; actor?: string } | null) ?? {};
    const L = await buildLeague(db);
    const today = new Date(new Date().toLocaleString("en-US", { timeZone: league().timezone })).getDay();
    const types: ArticleType[] = p.type
      ? (ARTICLE_TYPES as readonly string[]).includes(p.type) ? [p.type as ArticleType] : []
      : (await db.select().from(articleSchedules).where(eq(articleSchedules.draftDay, today))).map((x) => x.type as ArticleType).filter((t) => t !== "season-review" && (ARTICLE_TYPES as readonly string[]).includes(t));
    const results: Record<string, unknown> = {};
    for (const t of types) {
      try {
        results[t] = await draftArticle(db, L, t, { force: p.force, actor: p.actor });
      } catch (e) {
        results[t] = { status: "failed", error: e instanceof Error ? e.message : String(e) };
      }
    }
    return results;
  },

  /** Catch-up: writes one past article ({ type: "recap", year, week } or { type: "season-review", year }), published if it passes. */
  "write-article": async ({ db, payload }) => {
    if (!writerKey()) return { skipped: "ANTHROPIC_API_KEY is not set on the server" };
    const p = payload as { type: ArticleType; year: number; week?: number; actor?: string };
    return draftArticle(db, await buildLeague(db), p.type, { target: { year: p.year, week: p.week }, actor: p.actor });
  },

  /**
   * Checks every published article again, against the data as it stands now, with the current fact check and style
   * rules ({ rewrite: true } also sends failing ones back to the writer). Anything that fails is held, so it leaves
   * the site, and the job then fails on purpose so the alert reaches the admins.
   */
  "recheck-articles": async ({ db, payload }) => {
    const p = (payload as { rewrite?: boolean; actor?: string } | null) ?? {};
    const r = await recheckPublished(db, await buildLeague(db), { rewrite: p.rewrite, actor: p.actor });
    const summary = { checked: r.checked, passed: r.passed, held: r.held.map((x) => `#${x.id} ${x.title}: ${x.reasons.slice(0, 2).join("; ")}`), rewritten: r.rewritten.map((x) => `#${x.id} ${x.title}`), styleOnly: r.styleOnly.map((x) => `#${x.id} ${x.title}: ${x.phrases.join(", ")}`) };
    if (r.held.length) throw new Error(`Re-check held ${r.held.length} published article(s), now off the site until fixed in Admin > Articles: ${summary.held.join(" | ")}`);
    return summary;
  },

  /** Publishes scheduled articles whose time has come (fact check passed, type auto-publishes). */
  "publish-articles": async ({ db }) => ({ published: await publishDue(db) }),

  "prune-sessions": async ({ db }) => {
    await pruneSessions(db);
    return { ok: true };
  },

  /** For the phase 3 exit check: { fail: true } fails every try, so the retries and the alert can be seen. */
  "test-job": async ({ payload }) => {
    if ((payload as { fail?: boolean } | null)?.fail) throw new Error("test failure, as asked");
    return { ok: true, at: new Date().toISOString() };
  },
};

/** Queue the refreshes around this week's and next week's sets of games. Safe to run any number of times. */
export async function planGameWindows(db: Db, now = new Date()) {
  const cfg = league();
  const year = currentSeason();
  const status = (await fetchEspn(espnLeagueId(), year, "view=mStatus", espnAuthFromEnv())).json as { scoringPeriodId?: number; status?: { finalScoringPeriod?: number; isActive?: boolean } };
  const period = status.scoringPeriodId ?? 0;
  const last = status.status?.finalScoringPeriod ?? 18;
  if (!period || status.status?.isActive === false || period > last) return { season: year, period, queued: [], note: "season not active" };
  const periods = [period, period + 1].filter((p) => p <= last);
  const kickoffs = parseProSchedule(await fetchProSchedule(year), periods);
  const plan = planJobs(kickoffs, year, now, (w) => windowLabel(w, cfg.timezone));
  const queued: string[] = [];
  for (const j of plan) if (await enqueue(db, j.kind, { runAt: j.runAt, payload: j.payload, dedupeKey: j.dedupeKey })) queued.push(`${j.kind} ${j.runAt.toISOString()} (${j.payload.set})`);
  return { season: year, periods, kickoffs: kickoffs.length, planned: plan.length, queued };
}

/** On worker start: plan the game windows now rather than waiting for the next 04:00 or 16:00. */
export async function queueStartupJobs(db: Db, now = new Date()) {
  return enqueue(db, "plan-game-windows", { dedupeKey: `plan-game-windows:start:${now.toISOString().slice(0, 13)}` });
}
