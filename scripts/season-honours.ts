// Season honours prototype: All-League team, Season MVP (Wins Added) and Manager of the Year per season.
// To become the award rules on this branch. MVP must exclude K and D/ST (D/ST shown as a note only).
// Usage: npx tsx scripts/season-honours.ts <out.json>
import { writeFileSync } from "node:fs";
import { openDb } from "../src/db/client";
import { loadLeagueSetup } from "../src/lib/league-setup";
import { buildLeague } from "../src/lib/site/model";
import { allPlayerLines, playerDirectory } from "../src/lib/data/league";
try { process.loadEnvFile(".env"); } catch {}
const { db, close } = await openDb();
await loadLeagueSetup(db); // League setup values saved in the browser (names, ESPN league, cookies)
const L = await buildLeague(db);
const lines = await allPlayerLines(db);
const dir = new Map((await playerDirectory(db)).map((p) => [p.id, p]));
await close();
const K: Record<string, number> = { QB: 1, RB: 2, WR: 2, TE: 1, K: 1, "D/ST": 1 };
const out: Record<number, unknown> = {};
for (const s of L.seasons) {
  if (!s.complete) continue;
  const n = s.teamCount;
  // Team scores and results per week (regular season, complete lineups only count for players).
  const score = new Map<string, number>(), opp = new Map<string, number>(), ok = new Set<string>();
  const weekScores = new Map<number, number[]>();
  for (const g of L.gamesOf(s.year)) {
    if (g.isPlayoff || g.matchupPeriod > s.standingsThrough || g.awayClubId == null) continue;
    const w = g.matchupPeriod;
    for (const [c, sc, o, comp] of [[g.homeClubId, g.homePointsCenti, g.awayPointsCenti, g.homeLineupComplete], [g.awayClubId, g.awayPointsCenti, g.homePointsCenti, g.awayLineupComplete]] as const) {
      score.set(`${w}:${c}`, sc); opp.set(`${w}:${c}`, o); if (comp !== false) ok.add(`${w}:${c}`);
      weekScores.set(w, [...(weekScores.get(w) ?? []), sc]);
    }
  }
  const started = lines.filter((l) => l.season === s.year && l.started && ok.has(`${l.week}:${l.clubId}`));
  // Replacement: the last starter-level score at the position that week.
  const repl = new Map<string, number>();
  const byWP = new Map<string, number[]>();
  for (const l of started) { const p = String(dir.get(l.playerId)?.position); if (!K[p]) continue; const k = `${l.week}:${p}`; byWP.set(k, [...(byWP.get(k) ?? []), l.pointsCenti]); }
  for (const [k, v] of byWP) { v.sort((a, b) => b - a); const p = k.split(":")[1]!; repl.set(k, v[Math.min(v.length - 1, n * K[p]! - 1)]!); }
  const ap = (mine: number, others: number[]) => others.reduce((a, o) => a + (mine > o ? 1 : mine === o ? 0.5 : 0), 0) / others.length;
  const tot = new Map<number, { pts: number; wa: number; swing: number; weeks: number; by: Map<number, number>; byPts: Map<number, number>; flex: number; flexWeeks: number }>();
  for (const l of started) {
    const p = String(dir.get(l.playerId)?.position); if (!K[p]) continue;
    const key = `${l.week}:${l.clubId}`; const S = score.get(key)!; const others = [...weekScores.get(l.week)!]; others.splice(others.indexOf(S), 1);
    const delta = l.pointsCenti - repl.get(`${l.week}:${p}`)!;
    const wa = ap(S, others) - ap(S - delta, others);
    const o = opp.get(key)!; const swing = S > o && S - delta < o ? 1 : 0;
    const t = tot.get(l.playerId) ?? { pts: 0, wa: 0, swing: 0, weeks: 0, by: new Map(), byPts: new Map(), flex: 0, flexWeeks: 0 };
    t.byPts.set(l.clubId, (t.byPts.get(l.clubId) ?? 0) + l.pointsCenti); if (l.slot === "FLEX") { t.flex += l.pointsCenti; t.flexWeeks++; } t.pts += l.pointsCenti; t.wa += wa; t.swing += swing; t.weeks++; t.by.set(l.clubId, (t.by.get(l.clubId) ?? 0) + wa); tot.set(l.playerId, t);
  }
  const who = (m: Map<number, number>) => { const club = [...m.entries()].sort((a, b) => b[1] - a[1])[0]![0]; const tm = L.team(s.year, club); return { owner: L.owner(tm?.ownerId)?.name, team: tm?.name }; };
  const rows = [...tot.entries()].map(([id, t]) => ({ id, name: dir.get(id)?.name, pos: String(dir.get(id)?.position), pts: t.pts / 100, wa: Math.round(t.wa * 100) / 100, swing: t.swing, weeks: t.weeks, flex: t.flex / 100, flexWeeks: t.flexWeeks, ...who(t.byPts), mvpBy: who(t.by) }));
  const byPos = (p: string) => rows.filter((r) => r.pos === p).sort((a, b) => b.pts - a.pts);
  const st = L.stats(s.year);
  const rank = (f: (x: (typeof st)[number]) => number) => { const o = [...st].sort((a, b) => f(b) - f(a)); return (c: number) => o.findIndex((x) => x.clubId === c) + 1; };
  const rW = rank((x) => x.wins + x.ties / 2), rP = rank((x) => x.pointsForCenti), rA = rank((x) => x.allPlayWins + x.allPlayTies / 2);
  const moty = st.map((x) => ({ club: x.clubId, avg: (rW(x.clubId) + rP(x.clubId) + rA(x.clubId)) / 3, ranks: [rW(x.clubId), rP(x.clubId), rA(x.clubId)], rec: `${x.wins}-${x.losses}${x.ties ? "-" + x.ties : ""}`, pf: x.pointsForCenti / 100 })).sort((a, b) => a.avg - b.avg || b.pf - a.pf).slice(0, 2).map((m) => ({ ...m, owner: L.owner(L.team(s.year, m.club)?.ownerId)?.name, team: L.team(s.year, m.club)?.name }));
  // First and Second Teams: QB 1+1, RB 2+2, WR 3+3, TE 1+1, K 1+1, D/ST 1+1. FLEX 1+1 from FLEX-slot points (2018 on),
  // among RBs, WRs and TEs not already picked at their position.
  const PER: Record<string, number> = { QB: 1, RB: 2, WR: 3, TE: 1, K: 1, "D/ST": 1 };
  const first: Record<string, typeof rows> = {}, second: Record<string, typeof rows> = {};
  for (const [p, k] of Object.entries(PER)) { const r = byPos(p); first[p] = r.slice(0, k); second[p] = r.slice(k, 2 * k); }
  const picked = new Set(Object.values(first).concat(Object.values(second)).flat().map((r) => r.id));
  const flex = rows.filter((r) => r.flexWeeks > 0 && !picked.has(r.id)).sort((a, b) => b.flex - a.flex);
  first["FLEX"] = flex.slice(0, 1); second["FLEX"] = flex.slice(1, 2);
  // MVP: quarterbacks, running backs, receivers and tight ends only. The best defence is a note, not an award.
  const mvp = rows.filter((r) => ["QB", "RB", "WR", "TE"].includes(r.pos)).sort((a, b) => b.wa - a.wa).slice(0, 3).map((r) => ({ ...r, owner: r.mvpBy.owner, team: r.mvpBy.team }));
  const dst = rows.filter((r) => r.pos === "D/ST").sort((a, b) => b.wa - a.wa)[0];
  const flexLeaders = rows.filter((r) => r.flexWeeks >= 3).sort((a, b) => b.flex / b.flexWeeks - a.flex / a.flexWeeks).slice(0, 3);
  out[s.year] = { mvp, moty, first, second, flexAvailable: flex.length > 0, flexLeaders, dst: dst ? { name: dst.name, wa: dst.wa, swing: dst.swing, pts: dst.pts, owner: dst.mvpBy.owner, team: dst.mvpBy.team } : null };
}
writeFileSync(process.argv[2]!, JSON.stringify(out, null, 1));
for (const [y, v] of Object.entries(out) as [string, any][]) console.log(y, "MVP", v.mvp[0]?.name, "| D", v.dst?.name, v.dst?.wa, "| FLEX", v.first.FLEX[0]?.name ?? "-", v.first.FLEX[0]?.flex ?? "", "| WR1", v.first.WR.map((r: any) => r.name).join(","), "| 2nd WR", v.second.WR.map((r: any) => r.name).join(","));
