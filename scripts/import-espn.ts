/**
 * Import ESPN seasons into the database and verify them.
 *
 *   npm run import -- 2025            one season, live from ESPN (needs ESPN_S2 and ESPN_SWID in .env)
 *   npm run import -- 2013-2026       a range
 *   npm run import -- all             every season from the league's first to this year
 *   LEAGUE=<slug> npm run import ...   another league (leagues/<slug>.json)
 *   npm run import -- all --offline   replay the saved files in data/espn-raw/ (no network)
 *   npm run refresh                   the current season only, live; if ESPN's new data fails a check, the last
 *                                     verified copy stays on the site (exit code 1 so the job runner alerts)
 *
 * Every response is saved under data/espn-raw/<season>/. Exit code 1 if any season fails verification.
 */
import { league } from "../src/config/league";
import { currentSeason } from "../src/lib/current-season";
import { openDb } from "../src/db/client";
import { seedDefaults } from "../src/db/seed-defaults";
import { fetchEspn } from "../src/lib/espn/client";
import { loadRaw, saveRaw } from "../src/lib/espn/raw-store";
import { TRANSACTION_VIEWS } from "../src/lib/espn/transactions";
import { createHash } from "node:crypto";
import { PLAYER_INFO_QUERY, playerFilterHeader, resolvePlayerNames, type PlayerLookup } from "../src/lib/import/player-names";
import { offlineSource } from "../src/lib/import/offline";
import { importSeason, PERIOD_VIEWS, SEASON_VIEWS, type SeasonSource } from "../src/lib/import/season";

try {
  process.loadEnvFile(".env");
} catch {
  // no .env: use the environment as is
}
const args = process.argv.slice(2);
const offline = args.includes("--offline");
const spec = args.find((a) => !a.startsWith("--")) ?? "all";
const keepVerified = args.includes("--keep-verified");
const cfg = league();
const FIRST = cfg.firstSeason;
const thisYear = currentSeason();

function yearsOf(s: string): number[] {
  if (s === "current") return [currentSeason()];
  if (s === "all") return Array.from({ length: thisYear - FIRST + 1 }, (_, i) => FIRST + i);
  const [a, b] = s.split("-").map(Number);
  if (!a || (s.includes("-") && !b)) throw new Error(`Not a season or range: ${s}`);
  return Array.from({ length: (b ?? a) - a + 1 }, (_, i) => a + i);
}

const leagueId = process.env.ESPN_LEAGUE_ID || cfg.espnLeagueId;
const auth = { espnS2: process.env.ESPN_S2, swid: process.env.ESPN_SWID };
if (!offline && (!auth.espnS2 || !auth.swid)) {
  console.warn("ESPN_S2 / ESPN_SWID are not set; ESPN will refuse past seasons of a private league.");
}

const source: SeasonSource = offline
  ? offlineSource()
  : {
      season: async (y) => {
        const r = await fetchEspn(leagueId, y, SEASON_VIEWS, auth);
        return { json: r.json, saved: await saveRaw(y, "season", r.text) };
      },
      period: async (y, p) => {
        const r = await fetchEspn(leagueId, y, PERIOD_VIEWS(p), auth);
        return { json: r.json, saved: await saveRaw(y, `period-${String(p).padStart(2, "0")}`, r.text) };
      },
      transactions: async (y, p) => {
        try {
          const r = await fetchEspn(leagueId, y, TRANSACTION_VIEWS(p), auth);
          return { json: r.json, saved: await saveRaw(y, `transactions-${String(p).padStart(2, "0")}`, r.text) };
        } catch {
          return null; // ESPN keeps no moves for some old seasons; the season result says "none"
        }
      },
    };

const { db, close } = await openDb();
await seedDefaults(db);
let failed = 0;
for (const year of yearsOf(spec)) {
  try {
    const r = await importSeason(db, source, year, { keepVerified });
    const c = r.counts;
    console.log(
      `${year}  ${r.verified ? "VERIFIED" : "FAILED  "}  ${r.status.padEnd(11)}  players: ${r.lineupCoverage.padEnd(8)}  ${c.teams} teams, ${c.matchups} games, ${c.lineups} lineup rows, ${c.picks} picks`,
    );
    if (r.kept) console.log(`        kept the copy verified ${r.kept.toISOString()}; the new ESPN data was not written`);
    const gaps = r.notes.filter((n) => n.code !== "manual-fill-rejected");
    if (gaps.length) console.log(`        note: ${gaps.length} team-weeks where ESPN's history is missing a player; those lineups are marked incomplete`);
    const tx = r.transactions;
    console.log(`        transactions: ${tx.count} (${tx.status === "matches" ? "match ESPN's counts" : tx.status === "differs" ? "DIFFER from ESPN's counts, not shown on the site" : tx.status === "none" ? "none from ESPN" : "ESPN gave no counts to check against, not shown"})`);
    for (const d of tx.differences.slice(0, 5)) console.log(`          ${d}`);
    if (r.counts.manualLineups) console.log(`        ${r.counts.manualLineups} hand-filled starters applied`);
    for (const n of r.notes.filter((n) => n.code === "manual-fill-rejected")) console.log(`        ${n.message}`);
    for (const p of r.problems.slice(0, 20)) console.log(`        ${p.code}: ${p.message}`);
    if (r.problems.length > 20) console.log(`        … ${r.problems.length - 20} more`);
    if (!r.verified) failed++;
  } catch (err) {
    failed++;
    console.log(`${year}  ERROR     ${err instanceof Error ? err.message : String(err)}`);
  }
}
// Names for players ESPN's old box scores left unnamed. Each answer is saved too, so --offline replays it.
const batchName = (ids: number[]) => `players-${createHash("sha256").update(ids.join(",")).digest("hex").slice(0, 12)}`;
const lookup: PlayerLookup = async (season, ids) => {
  try {
    if (offline) return await loadRaw(season, batchName(ids));
    const r = await fetchEspn(leagueId, season, PLAYER_INFO_QUERY, auth, fetch, playerFilterHeader(ids));
    await saveRaw(season, batchName(ids), r.text);
    return r.json;
  } catch {
    return null;
  }
};
const names = await resolvePlayerNames(db, lookup, currentSeason());
if (names.named.length || names.missing.length) {
  console.log(`players: ${names.named.length} names looked up${names.missing.length ? `, ${names.missing.length} still unnamed (ids ${names.missing.join(", ")})` : ""}`);
}
await close();
process.exit(failed ? 1 : 0);
