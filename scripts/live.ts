/**
 * Fetches live data for the week in play (rosters with injury status and ESPN projections, and free agents) and saves
 * it for the live pages. Read-only, three ESPN calls. Needs ESPN_S2 / ESPN_SWID for a private league.
 *
 *   npm run live            the current season
 *
 * With PGlite only one process may open the database: stop the site first.
 */
import { espnLeagueId, league } from "../src/config/league";
import { loadLeagueSetup } from "../src/lib/league-setup";
import { openDb } from "../src/db/client";
import { currentSeason } from "../src/lib/current-season";
import { refreshLive } from "../src/lib/espn/live-week";
import { espnAuthFromEnv } from "../src/lib/import/live";

try {
  process.loadEnvFile(".env");
} catch {
  // no .env
}
const { db, close } = await openDb();
await loadLeagueSetup(db); // League setup values saved in the browser (names, ESPN league, cookies)
const r = await refreshLive(db, espnLeagueId(), espnAuthFromEnv(), currentSeason());
await close();
console.log(`Live week ${r.scoringPeriod}: ${r.teams} rosters, ${r.freeAgents} free agents saved.`);
