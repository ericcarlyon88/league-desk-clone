/**
 * Read-only look at the saved ESPN files, to see why transactions or player names don't match.
 *
 *   npm run diagnose -- 2020 2023      transactions and player-name answers for those seasons
 *
 * Changes nothing. Prints no cookies or personal details, only ids, types and counts.
 */
import { existsSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { loadRaw, RAW_DIR } from "../src/lib/espn/raw-store";
import { checkTransactions, mergeTrades, missingTradeIds, parseTransactionCounters, parseTransactions } from "../src/lib/espn/transactions";

type Obj = Record<string, unknown>;
const years = process.argv.slice(2).map(Number).filter(Boolean);
if (!years.length) {
  console.log("Usage: npm run diagnose -- <season> [season...]");
  process.exit(1);
}

for (const year of years) {
  const dir = path.join(RAW_DIR, String(year));
  if (!existsSync(dir)) {
    console.log(`${year}: no saved files`);
    continue;
  }
  const files = readdirSync(dir).sort();
  const txFiles = files.filter((f) => f.startsWith("transactions-"));
  console.log(`\n=== ${year}: ${txFiles.length} transaction files ===`);

  const combos = new Map<string, number>();
  const seen = new Map<string, Set<string>>();
  const raw: Obj[] = [];
  for (const f of txFiles) {
    const json = (await loadRaw(year, f.replace(/\.json$/, ""))) as Obj;
    const list = Array.isArray(json?.transactions) ? (json.transactions as Obj[]) : [];
    for (const t of list) {
      raw.push(t);
      const items = (Array.isArray(t.items) ? (t.items as Obj[]) : []).map((i) => String(i.type)).sort().join("+") || "no items";
      const key = `${t.type} / ${t.status} / ${items}`;
      combos.set(key, (combos.get(key) ?? 0) + 1);
      const id = String(t.id);
      seen.set(id, (seen.get(id) ?? new Set()).add(`${t.status}@${f}`));
    }
  }
  console.log("type / status / items: count (every period file counted)");
  for (const [k, n] of [...combos].sort((a, b) => b[1] - a[1])) console.log(`  ${k}: ${n}`);
  const multi = [...seen].filter(([, s]) => new Set([...s].map((x) => x.split("@")[0])).size > 1);
  console.log(`ids in several files: ${[...seen].filter(([, s]) => s.size > 1).length}; with different statuses: ${multi.length}`);
  for (const [id, s] of multi.slice(0, 3)) console.log(`  ${id}: ${[...s].join(", ")}`);

  const season = existsSync(path.join(dir, "season.json")) ? await loadRaw(year, "season") : null;
  const counters = parseTransactionCounters(season);
  const parsed = new Map<string, ReturnType<typeof parseTransactions>[number]>();
  for (const f of txFiles) for (const t of parseTransactions(await loadRaw(year, f.replace(/\.json$/, "")))) parsed.set(t.id, t);
  const periodOf = new Map<number, number>();
  const mp = ((season as Obj | null)?.settings as Obj | undefined)?.scheduleSettings as Obj | undefined;
  for (const [m, ps] of Object.entries((mp?.matchupPeriods ?? {}) as Record<string, number[]>)) for (const p of ps) periodOf.set(p, Number(m));
  const check = checkTransactions(mergeTrades([...parsed.values()]), counters, (p) => periodOf.get(p) ?? null);
  console.log(`check: ${check.status}`);
  for (const d of check.differences) console.log(`  ${d}`);
  for (const n of check.notes ?? []) console.log(`  note: ${n}`);
  const missing = missingTradeIds([{ transactions: raw }]);
  console.log(`trade proposals still not in the saved files: ${missing.length ? missing.join(", ") : "none"}`);

  const teams = (season as Obj | null)?.teams;
  if (Array.isArray(teams)) {
    console.log("ESPN transactionCounter per team:");
    for (const t of teams as Obj[]) console.log(`  club ${t.id}: ${JSON.stringify(t.transactionCounter ?? null)}`);
  }

  // Trades: every TRADE_* row in full (ids and team numbers only), to see where the players of an item-less trade are.
  const trades = raw.filter((t) => String(t.type).startsWith("TRADE"));
  console.log(`trade rows: ${trades.length}`);
  for (const t of trades) {
    const pick = ["id", "type", "status", "teamId", "scoringPeriodId", "proposedDate", "processDate", "acceptedDate", "expirationDate", "relatedTransactionId", "executionType", "isPending", "isActingAsTeamOwner", "isLeagueManager"];
    const shown = Object.fromEntries(pick.filter((k) => k in t).map((k) => [k, t[k]]));
    console.log(`  ${JSON.stringify({ ...shown, keys: Object.keys(t).sort(), items: (t.items as Obj[] | undefined)?.map((i) => ({ type: i.type, playerId: i.playerId, from: i.fromTeamId, to: i.toTeamId })) })}`);
  }

  // Each club that differs: adds per matchup period next to ESPN's matchupAcquisitionTotals, then its moves.
  const short = (t: Obj) => `p${t.scoringPeriodId} ${t.type} ${t.status} team${t.teamId}${t.executionType ? ` ${t.executionType}` : ""} [${((t.items as Obj[] | undefined) ?? []).map((i) => `${i.type} ${i.playerId} ${i.fromTeamId}>${i.toTeamId}`).join(", ")}]`;
  const bad = new Set(check.differences.map((d) => Number(/club (\d+)/.exec(d)?.[1])));
  if (!bad.size) console.log("every club matches ESPN");
  for (const club of bad) {
    const espn = ((teams as Obj[] | undefined) ?? []).find((t) => t.id === club)?.transactionCounter as Obj | undefined;
    const byMatchup = new Map<number, number>();
    for (const t of parsed.values()) {
      if (t.type === "trade") continue;
      for (const i of t.items) if (i.action === "add" && i.toClubId === club) {
        const m = periodOf.get(t.scoringPeriod ?? -1) ?? -1;
        byMatchup.set(m, (byMatchup.get(m) ?? 0) + 1);
      }
    }
    const totals = (espn?.matchupAcquisitionTotals ?? {}) as Record<string, number>;
    const ms = [...new Set([...Object.keys(totals).map(Number), ...byMatchup.keys()])].sort((a, b) => a - b);
    const off = ms.filter((m) => (totals[String(m)] ?? 0) !== (byMatchup.get(m) ?? 0));
    console.log(`club ${club}: adds by matchup period that differ (ESPN/imported): ${off.map((m) => `${m}: ${totals[String(m)] ?? 0}/${byMatchup.get(m) ?? 0}`).join(", ") || "none"}`);
    const mine = raw.filter((t) => !["DRAFT", "FUTURE_ROSTER"].includes(String(t.type)) && ((Array.isArray(t.items) ? (t.items as Obj[]) : []).some((i) => i.fromTeamId === club || i.toTeamId === club) || t.teamId === club));
    mine.sort((a, b) => Number(a.scoringPeriodId) - Number(b.scoringPeriodId));
    for (const t of mine) console.log(`    ${short(t)}`);
  }

  const pf = files.filter((f) => f.startsWith("players-"));
  console.log(`player-name answers saved: ${pf.length}`);
  for (const f of pf.slice(0, 2)) {
    const text = JSON.stringify(await loadRaw(year, f.replace(/\.json$/, "")));
    console.log(`  ${f} (${statSync(path.join(dir, f)).size} bytes): ${text.slice(0, 600)}`);
  }
}
