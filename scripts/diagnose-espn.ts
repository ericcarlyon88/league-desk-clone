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
import { checkTransactions, parseTransactionCounters, parseTransactions } from "../src/lib/espn/transactions";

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
  const check = checkTransactions([...parsed.values()], counters);
  console.log(`check: ${check.status}`);
  for (const d of check.differences) console.log(`  ${d}`);

  const teams = (season as Obj | null)?.teams;
  if (Array.isArray(teams)) {
    console.log("ESPN transactionCounter per team:");
    for (const t of teams as Obj[]) console.log(`  club ${t.id}: ${JSON.stringify(t.transactionCounter ?? null)}`);
  }

  // Up to 2 raw examples for each club that differs, so the rule can be seen.
  const bad = new Set(check.differences.map((d) => Number(/club (\d+)/.exec(d)?.[1])));
  for (const club of bad) {
    const mine = raw.filter((t) => (Array.isArray(t.items) ? (t.items as Obj[]) : []).some((i) => i.fromTeamId === club || i.toTeamId === club) || t.teamId === club);
    const kinds = new Map<string, number>();
    for (const t of mine) kinds.set(`${t.type}/${t.status}`, (kinds.get(`${t.type}/${t.status}`) ?? 0) + 1);
    console.log(`club ${club}: ${mine.length} raw rows touching it: ${[...kinds].map(([k, n]) => `${k}=${n}`).join(", ")}`);
    for (const t of mine.filter((t) => !["WAIVER", "FREEAGENT"].includes(String(t.type)) || t.status !== "EXECUTED").slice(0, 2)) {
      const { id, type, status, teamId, scoringPeriodId, isPending, executionType, relatedTransactionId } = t as Obj;
      console.log(`  ${JSON.stringify({ id, type, status, teamId, scoringPeriodId, isPending, executionType, relatedTransactionId, items: (t.items as Obj[] | undefined)?.map((i) => ({ type: i.type, playerId: i.playerId, from: i.fromTeamId, to: i.toTeamId })) })}`);
    }
  }

  const pf = files.filter((f) => f.startsWith("players-"));
  console.log(`player-name answers saved: ${pf.length}`);
  for (const f of pf.slice(0, 2)) {
    const text = JSON.stringify(await loadRaw(year, f.replace(/\.json$/, "")));
    console.log(`  ${f} (${statSync(path.join(dir, f)).size} bytes): ${text.slice(0, 600)}`);
  }
}
