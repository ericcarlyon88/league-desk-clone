/**
 * Runs every award rule over the verified seasons and prints what it granted.
 *
 *   npm run awards            grant (idempotent: a second run adds nothing)
 *   npm run awards -- --check only the ESPN cross-check: computed final vs ESPN champion and final ranks, every season
 *
 * With PGlite only one process may open the database: stop the site first.
 */
import { openDb } from "../src/db/client";
import { loadLeagueSetup } from "../src/lib/league-setup";
import { seedDefaults } from "../src/db/seed-defaults";
import { buildContext, crossCheck, runAwardRules } from "../src/lib/hardware/engine";

try {
  process.loadEnvFile(".env");
} catch {
  // no .env
}
const { db, close } = await openDb();
await loadLeagueSetup(db); // League setup values saved in the browser (names, ESPN league, cookies)
await seedDefaults(db);
if (process.argv.includes("--check")) {
  const { seasons } = await buildContext(db);
  let bad = 0;
  for (const s of seasons) {
    const problem = crossCheck(s);
    if (problem) bad++;
    console.log(`${s.year}  ${s.complete ? (problem ? `FLAGGED: ${problem}` : "matches ESPN (champion, runner-up, last place)") : "in progress"}`);
  }
  await close();
  process.exit(bad ? 1 : 0);
}
const r = await runAwardRules(db, "cli");
await close();
console.log(`Seasons: ${r.seasons.join(", ")}`);
console.log(`Granted ${r.inserted} new trophies${r.replacedOpen ? `, replaced ${r.replacedOpen} provisional` : ""}${r.skippedPaused ? `, ${r.skippedPaused} skipped (paused or retired awards)` : ""}.`);
for (const [id, n] of Object.entries(r.byAward).sort((a, b) => b[1] - a[1])) console.log(`  ${id.padEnd(22)} ${n}`);
console.log(`Locked seasons: ${r.locked.join(", ") || "none"}`);
console.log(`Thresholds: Big Number ${r.thresholds.bigNumberCenti / 100}, Monster Game ${r.thresholds.monsterGameCenti / 100}, Career Points ${r.thresholds.careerPoints.map((x) => x / 100).join(" / ")}`);
if (r.flagged.length) console.log(`FLAGGED seasons (grants hidden): ${r.flagged.map((f) => `${f.season}: ${f.problem}`).join("; ")}`);
if (r.missingRules.length) console.log(`Awards with no rule: ${r.missingRules.join(", ")}`);
