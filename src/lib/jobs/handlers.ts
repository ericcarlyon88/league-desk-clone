/** What each job kind does, and when the recurring ones run (league time zone). */
import { league } from "@/config/league";
import { pruneSessions } from "@/lib/auth/accounts";
import { currentSeason } from "@/lib/current-season";
import { espnAuthFromEnv, liveSource, playerLookup, athleteLookup } from "@/lib/import/live";
import { resolvePlayerNames } from "@/lib/import/player-names";
import { importSeason } from "@/lib/import/season";
import { verifyBackup, writeBackup } from "@/lib/integrity/backup";
import { runAwardRules } from "@/lib/hardware/engine";
import { refreshLive } from "@/lib/espn/live-week";
import type { JobHandler, Recurring } from "./runner";

export const RECURRING: Recurring[] = [
  // After Monday night's game, before the Tuesday recap is drafted (6:00).
  { kind: "refresh-season", time: "05:00", days: [2] },
  // Live rosters, injuries and free agents for the week in play (unverified; shown on the live pages only).
  { kind: "refresh-live", time: "07:00" },
  { kind: "refresh-live", time: "11:30", days: [0] },
  { kind: "backup", time: "03:00" },
  { kind: "prune-sessions", time: "03:30" },
];

export const HANDLERS: Record<string, JobHandler> = {
  /** Re-imports the current season live. If ESPN's data fails a check, the last verified copy stays and the job fails. */
  "refresh-season": async ({ db, payload }) => {
    const cfg = league();
    const leagueId = process.env.ESPN_LEAGUE_ID || cfg.espnLeagueId;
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
    const cfg = league();
    const year = (payload as { season?: number } | null)?.season ?? currentSeason();
    return refreshLive(db, process.env.ESPN_LEAGUE_ID || cfg.espnLeagueId, espnAuthFromEnv(), year);
  },

  /** Runs every award rule over the verified seasons (also queued from Admin > Hardware). */
  "award-rules": async ({ db }) => {
    const r = await runAwardRules(db, "job");
    return { inserted: r.inserted, replacedOpen: r.replacedOpen, flagged: r.flagged, locked: r.locked };
  },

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
