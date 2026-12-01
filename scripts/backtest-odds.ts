/**
 * Back-test of the playoff chances over every finished, verified season.
 *
 *   npm run backtest                 forecasts from week 7 (what the site shows from week 8)
 *   npm run backtest -- --from 4     start earlier
 *   npm run backtest -- --json out.json
 *
 * With PGlite only one process may open the database: stop the site first.
 */
import { writeFileSync } from "node:fs";
import { openDb } from "../src/db/client";
import { buildLeague } from "../src/lib/site/model";
import { backtest, type Calibration } from "../src/lib/analytics/backtest";
import { BACKTEST_SIMS, backtestSeasons } from "../src/lib/site/backtest";
import { ODDS_FROM_WEEK } from "../src/lib/site/odds";

try {
  process.loadEnvFile(".env");
} catch {
  // no .env
}
const arg = (name: string) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const fromWeek = Number(arg("--from") ?? ODDS_FROM_WEEK - 1);
const sims = Number(arg("--sims") ?? BACKTEST_SIMS);
const prior = arg("--prior") ? Number(arg("--prior")) : undefined;

const { db, close } = await openDb();
const L = await buildLeague(db);
await close();

const seasons = backtestSeasons(L);

const r = backtest(seasons, { fromWeek, sims, prior });
const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
const show = (label: string, c: Calibration) => {
  console.log(`\n${label}: ${c.n} forecasts, Brier ${c.brier.toFixed(4)} (always-the-average ${c.baselineBrier.toFixed(4)}, skill ${pct(c.skill)}); ${c.sureButWrong} of ${c.sure} "certain" forecasts wrong`);
  console.log("  given          forecasts  avg given  happened");
  for (const b of c.bins) {
    const range = b.lo === 0 && b.hi < 0.001 ? "0%" : b.hi >= 1 && b.lo > 0.99 ? "100%" : `${Math.round(b.lo * 100)}-${Math.round(b.hi * 100)}%`;
    console.log(`  ${range.padEnd(14)} ${String(b.n).padStart(9)}  ${pct(b.meanForecast).padStart(9)}  ${pct(b.hitRate).padStart(8)}`);
  }
};
console.log(`Seasons ${r.seasons.join(", ")}; forecasts after weeks ${fromWeek} to the end of the regular season; ${sims} runs each.`);
show("Make the playoffs", r.playoffs);
show("First-round bye", r.bye);
show("Win the title", r.title);
const out = arg("--json");
if (out) {
  writeFileSync(out, JSON.stringify({ ...r, forecasts: r.forecasts }, null, 1));
  console.log(`\nWrote ${out}`);
}
