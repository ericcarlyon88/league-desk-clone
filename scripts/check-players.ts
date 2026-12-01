/**
 * Cross-check for the Players pages: in every counted team-week (verified game, complete lineup), the players'
 * started points must add up exactly to the team's score. Prints any side that doesn't and exits 1.
 *
 *   npm run check:players      (stop the site first when using PGlite)
 */
import { openDb } from "../src/db/client";
import { buildLeague } from "../src/lib/site/model";
import { allPlayerLines } from "../src/lib/data/league";

try {
  process.loadEnvFile(".env");
} catch {
  // no .env
}
const { db, close } = await openDb();
const L = await buildLeague(db);
const lines = await allPlayerLines(db);
await close();

const started = new Map<string, number>();
for (const l of lines) if (l.started) started.set(`${l.season}:${l.week}:${l.clubId}`, (started.get(`${l.season}:${l.week}:${l.clubId}`) ?? 0) + l.pointsCenti);
let sides = 0;
const bad: string[] = [];
for (const g of L.games) {
  if (g.awayClubId === null) continue;
  for (const [club, score, complete] of [[g.homeClubId, g.homePointsCenti, g.homeLineupComplete], [g.awayClubId, g.awayPointsCenti, g.awayLineupComplete]] as const) {
    if (complete === false) continue;
    sides++;
    const sum = started.get(`${g.season}:${g.matchupPeriod}:${club}`) ?? 0;
    if (sum !== score) bad.push(`${g.season} week ${g.matchupPeriod} club ${club}: players ${sum / 100}, team ${score / 100}`);
  }
}
console.log(`${sides} counted team-weeks checked; ${bad.length} don't add up.`);
for (const b of bad.slice(0, 20)) console.log(`  ${b}`);
process.exit(bad.length ? 1 : 0);
