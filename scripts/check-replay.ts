/**
 * npm run check:replay
 * Proves the import is repeatable: replays the saved ESPN files into a scratch database twice and compares every
 * season with your database. Nothing in your database is changed.
 */
import { existsSync } from "node:fs";
import { openDb } from "../src/db/client";
import { manualLineupFills, players } from "../src/db/schema";
import { loadRaw, rawPath } from "../src/lib/espn/raw-store";
import { allFingerprints } from "../src/lib/integrity/fingerprint";
import { importSeason, type SeasonSource } from "../src/lib/import/season";

try {
  process.loadEnvFile(".env");
} catch {
  // no .env
}
const main = await openDb();
const mine = await allFingerprints(main.db);
// Kept outside the ESPN files: names looked up later and hand-filled lineups. The scratch copy starts with them.
const knownPlayers = await main.db.select().from(players);
const fills = await main.db.select().from(manualLineupFills);
await main.close();
const years = [...mine.keys()].filter((y) => existsSync(rawPath(y, "season")));

const offline: SeasonSource = {
  season: async (y) => ({ json: await loadRaw(y, "season") }),
  period: async (y, p) => ({ json: await loadRaw(y, `period-${String(p).padStart(2, "0")}`) }),
};
const scratch = await openDb({ url: "", dir: "" });
for (let i = 0; i < knownPlayers.length; i += 500) await scratch.db.insert(players).values(knownPlayers.slice(i, i + 500));
for (let i = 0; i < fills.length; i += 500) await scratch.db.insert(manualLineupFills).values(fills.slice(i, i + 500));
for (const y of years) await importSeason(scratch.db, offline, y);
const first = await allFingerprints(scratch.db);
for (const y of years) await importSeason(scratch.db, offline, y);
const second = await allFingerprints(scratch.db);
await scratch.close();

let ok = true;
for (const y of years) {
  const repeat = first.get(y) === second.get(y);
  const replay = first.get(y) === mine.get(y);
  ok &&= repeat && replay;
  console.log(`${y}  repeat import: ${repeat ? "same" : "DIFFERENT"}   replay vs your database: ${replay ? "same" : "DIFFERENT"}`);
}
console.log(ok ? "PASS: importing twice and replaying saved files both give your database exactly." : "FAIL: see the seasons marked DIFFERENT.");
if (!ok && years.some((y) => first.get(y) === second.get(y) && first.get(y) !== mine.get(y))) {
  console.log("If only 'replay vs your database' differs, your database was built with older import code: run `npm run import -- all --offline`, then check again.");
}
process.exit(ok ? 0 : 1);
