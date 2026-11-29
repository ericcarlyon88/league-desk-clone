/**
 * Read-only: replays each club's saved adds, drops and trades from its draft and compares with ESPN's saved weekly
 * rosters, for both timing rules (a move shows the same period, or the next). Changes nothing.
 *
 *   npm run check:rosters -- 2021 2022 2023 2024
 */
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { loadRaw, RAW_DIR } from "../src/lib/espn/raw-store";
import { parseLineups, parseSeason } from "../src/lib/espn/normalize";
import { mergeTrades, parseTransactions, tradeMarkers, type TxRow } from "../src/lib/espn/transactions";
import { periodMap } from "../src/lib/import/season";
import { inferTrades, replayRosters, type RosterSnapshot } from "../src/lib/verify/roster-moves";

const years = process.argv.slice(2).map(Number).filter(Boolean);
if (!years.length) {
  console.log("Usage: npm run check:rosters -- <season> [season...]");
  process.exit(1);
}

for (const year of years) {
  const dir = path.join(RAW_DIR, String(year));
  if (!existsSync(path.join(dir, "season.json"))) {
    console.log(`${year}: no saved files`);
    continue;
  }
  const files = readdirSync(dir).sort();
  const season = parseSeason(await loadRaw(year, "season"));
  const periodsOf = periodMap(season.settings);
  const snaps: RosterSnapshot[] = [];
  for (const f of files.filter((f) => /^period-\d+\.json$/.test(f))) {
    const p = Number(/\d+/.exec(f)![0]);
    const box = parseLineups(await loadRaw(year, f.replace(/\.json$/, "")), p, periodsOf);
    for (const r of box.rosters.filter((r) => r.source === "week")) {
      snaps.push({ clubId: r.clubId, scoringPeriod: p, players: box.lineups.filter((l) => l.clubId === r.clubId && l.scoringPeriod === p).map((l) => l.playerId) });
    }
  }
  const byId = new Map<string, TxRow>();
  const txRaws: unknown[] = [];
  for (const f of files.filter((f) => f.startsWith("transactions-"))) txRaws.push(await loadRaw(year, f.replace(/\.json$/, "")));
  for (const raw of txRaws) for (const t of parseTransactions(raw)) byId.set(t.id, t);
  const rows = mergeTrades([...byId.values()]);
  console.log(`\n=== ${year}: ${snaps.length} weekly rosters, ${rows.length} moves, ${season.draft.length} draft picks ===`);
  const results = ([0, 1] as const).map((lag) => ({ lag, r: replayRosters(season.draft, snaps, rows, lag) }));
  for (const { lag, r } of results) console.log(`  a move shows ${lag ? "the next period" : "the same period"}: ${r.matched} of ${r.checked} club-weeks match`);
  const same = results[0]!.r;
  const trades = inferTrades(same, tradeMarkers(txRaws), year);
  if (trades.length) {
    const after = replayRosters(season.draft, snaps, [...rows, ...trades], 0);
    console.log(`  with ${trades.length} trade(s) read from the rosters: ${after.matched} of ${after.checked} club-weeks match`);
    for (const t of trades) console.log(`    week ${t.scoringPeriod}: ${t.items.map((i) => (i.action === "trade" ? `${i.playerId} ${i.fromClubId}>${i.toClubId}` : `${i.playerId} released by ${i.fromClubId}`)).join(", ")}`);
  }
  const best = results.sort((a, b) => b.r.matched - a.r.matched)[0]!;
  console.log(`  mismatches with the better rule (${best.lag ? "next period" : "same period"}), first 25:`);
  for (const m of best.r.mismatches.slice(0, 25)) {
    console.log(`    club ${m.clubId} p${m.scoringPeriod}: on roster, no move: [${m.unexplainedIn.join(", ")}]; expected from the moves, not on ESPN's roster: [${m.unexplainedOut.join(", ")}]`);
    if (m.moves.length) console.log(`      moves applied: ${m.moves.join("; ")}`);
  }
}
