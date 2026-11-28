/**
 * Loads the hand-filled lineup sheet, then re-imports the seasons it touches from the saved ESPN files.
 *
 *   npm run lineups:load                         reads data/manual/lineup-fill.csv
 *   npm run lineups:load -- path/to/sheet.csv
 *
 * A team-week is accepted only if ESPN's starters plus your players add up exactly to its score. Rejected rows are
 * listed with the reason and nothing from them is saved. Exit code 1 if any row was rejected.
 */
import { readFileSync } from "node:fs";
import { openDb } from "../src/db/client";
import { loadRaw } from "../src/lib/espn/raw-store";
import { storeFills } from "../src/lib/import/load-fills";
import { parseFillSheet } from "../src/lib/import/manual-lineups";
import { importSeason, type SeasonSource } from "../src/lib/import/season";

try {
  process.loadEnvFile(".env");
} catch {
  // no .env
}
const file = process.argv.slice(2).find((a) => !a.startsWith("--")) ?? "data/manual/lineup-fill.csv";
const { sides, errors } = parseFillSheet(readFileSync(file, "utf8"));
for (const e of errors) console.log(`  sheet: ${e}`);
if (!sides.length) {
  console.log(errors.length ? "Nothing loaded; fix the lines above." : "No filled-in rows found in the sheet.");
  process.exit(errors.length ? 1 : 0);
}

const { db, close } = await openDb();
const outcomes = await storeFills(db, sides);
for (const o of outcomes) {
  const where = `${o.season} week ${o.week}, club ${o.clubId} (line ${o.lines.join(", ")})`;
  if (o.result === "rejected") console.log(`  REJECTED  ${where}: ${o.reason}`);
}

// Apply what was kept: replay the saved ESPN files for each season touched (no network).
const offline: SeasonSource = {
  season: async (y) => ({ json: await loadRaw(y, "season") }),
  period: async (y, p) => ({ json: await loadRaw(y, `period-${String(p).padStart(2, "0")}`) }),
};
const touched = [...new Set(outcomes.filter((o) => o.result !== "rejected").map((o) => o.season))].sort();
for (const year of touched) {
  const r = await importSeason(db, offline, year);
  const gaps = r.notes.filter((n) => n.code !== "manual-fill-rejected").length;
  console.log(`${year}  ${r.verified ? "VERIFIED" : "FAILED  "}  players: ${r.lineupCoverage.padEnd(8)}  ${r.counts.manualLineups} hand-filled starters, ${gaps} team-weeks still incomplete`);
  for (const n of r.notes.filter((n) => n.code === "manual-fill-rejected")) console.log(`        ${n.message}`);
}
await close();

const count = (k: string) => outcomes.filter((o) => o.result === k).length;
console.log(`\n${count("accepted")} team-weeks filled, ${count("not-on-espn")} marked "not on ESPN", ${count("rejected")} rejected.`);
process.exit(count("rejected") || errors.length ? 1 : 0);
