import Link from "next/link";
import { getDb } from "@/db/client";
import { loadSeason, namedLineupsOf, picksOf, transactionsOf } from "@/lib/data/league";
import { DraftTab, ManagersTab } from "@/components/site/history";
import { lineupEfficiency } from "@/lib/analytics/lineup-efficiency";
import { getLeague, type League, type SeasonInfo } from "@/lib/site/model";
import { standings } from "@/lib/site/derive";
import { milli, pts, record, signedPts } from "@/lib/site/format";
import { SortTable, Tab, Tabs } from "@/components/site/client";
import { Bars, EmptyState, LineChart, PageHead, Sec, TeamWho } from "@/components/site/ui";
import type { Game } from "@/lib/analytics/types";

export const dynamic = "force-dynamic";
export const metadata = { title: "Stats" };

type Line = Awaited<ReturnType<typeof namedLineupsOf>>[number];
const GROUPS = ["QB", "RB", "WR", "TE", "FLEX", "D/ST", "K"] as const;
const groupOf = (slot: string) => (slot === "RB/WR/TE" || slot === "OP" || slot.includes("FLEX") ? "FLEX" : (GROUPS as readonly string[]).includes(slot) ? slot : "FLEX");

export default async function Stats({ searchParams }: { searchParams: Promise<{ season?: string }> }) {
  const L = await getLeague();
  if (!L.current) return <PageHead title="Stats"><EmptyState title="No seasons yet" /></PageHead>;
  const q = Number((await searchParams).season);
  const s = L.season(q) ?? L.current;
  const db = await getDb();
  const [{ slotCounts }, lines, moves, picks] = await Promise.all([loadSeason(db, s.year), s.lineupCoverage === "none" ? Promise.resolve([] as Line[]) : namedLineupsOf(db, s.year), transactionsOf(db, s.year), s.lineupCoverage === "none" ? Promise.resolve([]) : picksOf(db, s.year)]);
  const regular = L.gamesOf(s.year).filter((g) => !g.isPlayoff && g.awayClubId !== null && g.matchupPeriod <= s.standingsThrough);
  // Sides whose lineup is complete: the only ones whose player points may be used.
  const ok = new Set<string>();
  for (const g of regular) {
    if (g.homeLineupComplete) ok.add(`${g.matchupPeriod}:${g.homeClubId}`);
    if (g.awayLineupComplete) ok.add(`${g.matchupPeriod}:${g.awayClubId}`);
  }
  const usable = lines.filter((l) => l.scoringPeriod <= s.standingsThrough && ok.has(`${l.scoringPeriod}:${l.clubId}`));

  return (
    <>
      <PageHead kicker={`${s.year} season · through week ${s.standingsThrough}`} title="Stats" lede="Deeper numbers behind the standings: luck, form, schedule strength, lineup decisions, projections and pickups. All from verified games and, where noted, complete lineups only.">
        <nav className="chips" aria-label="Pick a season" style={{ marginTop: 16 }}>
          {L.seasons.map((x) => <Link key={x.year} href={`/stats?season=${x.year}`} aria-current={x.year === s.year ? "page" : undefined}>{x.year}</Link>)}
        </nav>
      </PageHead>
      <Tabs label={`${s.year} stats`}>
        <Tab id="power" title="Power & luck"><Power L={L} s={s} regular={regular} /></Tab>
        <Tab id="scoring" title="Scoring"><Scoring L={L} s={s} regular={regular} lines={usable} /></Tab>
        <Tab id="lineups" title="Lineups"><Lineups L={L} s={s} lines={usable} slotCounts={slotCounts} regular={regular} /></Tab>
        <Tab id="pickups" title="Pickups"><Pickups L={L} s={s} lines={usable} moves={moves} /></Tab>
        <Tab id="draft" title="Draft"><DraftTab L={L} s={s} picks={picks} lines={lines} /></Tab>
        <Tab id="managers" title="Managers"><ManagersTab L={L} s={s} /></Tab>
        <Tab id="trends" title="League trends"><Trends L={L} /></Tab>
      </Tabs>
    </>
  );
}

function Power({ L, s, regular }: { L: League; s: SeasonInfo; regular: Game[] }) {
  const rows = standings(L, s.year);
  if (!rows.length) return <EmptyState title="No games yet" />;
  const ppg = new Map(rows.map((r) => [r.team.clubId, r.stats.meanCenti]));
  const last3 = (c: number) => {
    const xs = regular.filter((g) => g.homeClubId === c || g.awayClubId === c).sort((a, b) => b.matchupPeriod - a.matchupPeriod).slice(0, 3).map((g) => (g.homeClubId === c ? g.homePointsCenti : g.awayPointsCenti));
    return xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : 0;
  };
  const sos = (c: number) => {
    const opp = regular.filter((g) => g.homeClubId === c || g.awayClubId === c).map((g) => (g.homeClubId === c ? g.awayClubId! : g.homeClubId));
    return opp.length ? Math.round(opp.reduce((a, o) => a + (ppg.get(o) ?? 0), 0) / opp.length) : 0;
  };
  const future = L.schedule.filter((g) => g.season === s.year && !g.isPlayoff && g.matchupPeriod <= s.regularWeeks);
  const rest = (c: number) => {
    const opp = future.filter((g) => g.homeClubId === c || g.awayClubId === c).map((g) => (g.homeClubId === c ? g.awayClubId! : g.homeClubId));
    return opp.length ? Math.round(opp.reduce((a, o) => a + (ppg.get(o) ?? 0), 0) / opp.length) : null;
  };
  const apPct = (r: (typeof rows)[number]) => { const g = r.stats.allPlayWins + r.stats.allPlayLosses + r.stats.allPlayTies; return g ? (r.stats.allPlayWins + r.stats.allPlayTies / 2) / g : 0; };
  const showRest = !s.complete && future.length > 0;
  return (
    <>
      <SortTable
        caption={`${s.year} power and luck`}
        initial="ap"
        minWidth={showRest ? 1080 : 960}
        cols={[
          { key: "t", label: "Team", type: "text" },
          { key: "wl", label: "W-L", num: true },
          { key: "ap", label: "All-play %", num: true, title: "Win share if you'd played everyone every week" },
          { key: "xw", label: "Exp. W", num: true },
          { key: "lk", label: "Luck", num: true },
          { key: "avg", label: "Avg", num: true },
          { key: "l3", label: "Last 3", num: true, title: "Average of the last three games" },
          { key: "sos", label: "Opp. avg", num: true, title: "Season average of the opponents faced" },
          ...(showRest ? [{ key: "rest", label: "Still to face", num: true, title: "Season average of opponents left" }] : []),
        ]}
        rows={[...rows].sort((a, b) => apPct(b) - apPct(a)).map((r) => {
          const c = r.team.clubId;
          const l3 = last3(c), so = sos(c), re = rest(c);
          return {
            key: String(c),
            values: [r.team.name, r.stats.wins + r.stats.ties / 2, apPct(r), r.stats.expectedWinsMilli, r.stats.luckMilli, r.stats.meanCenti, l3, so, ...(showRest ? [re] : [])],
            cells: [
              <TeamWho key="t" L={L} season={s.year} clubId={c} />,
              record(r.stats.wins, r.stats.losses, r.stats.ties),
              `${(apPct(r) * 100).toFixed(1)}%`,
              milli(r.stats.expectedWinsMilli),
              <span key="l" className={r.stats.luckMilli > 0 ? "w" : r.stats.luckMilli < 0 ? "l" : ""}>{milli(r.stats.luckMilli, true)}</span>,
              pts(r.stats.meanCenti),
              <span key="l3" className={l3 > r.stats.meanCenti ? "w" : l3 < r.stats.meanCenti ? "l" : ""}>{pts(l3)}</span>,
              pts(so),
              ...(showRest ? [re === null ? "—" : pts(re)] : []),
            ],
          };
        })}
      />
      <p className="tnote">Sorted by all-play %, the best single measure of how good a team has been regardless of schedule. Luck: wins minus expected wins. Last 3 in green or red when above or below the team&rsquo;s season average. Opp. avg: how much the opponents you faced score on average, so a high number means a hard schedule.</p>
    </>
  );
}

function Scoring({ L, s, regular, lines }: { L: League; s: SeasonInfo; regular: Game[]; lines: Line[] }) {
  const weeks = [...new Set(regular.map((g) => g.matchupPeriod))].sort((a, b) => a - b);
  const all = (w: number) => regular.filter((g) => g.matchupPeriod === w).flatMap((g) => [g.homePointsCenti, g.awayPointsCenti]);
  const avg = weeks.map((w) => { const xs = all(w); return xs.reduce((a, b) => a + b, 0) / xs.length / 100; });
  const hi = weeks.map((w) => Math.max(...all(w)) / 100);
  const lo = weeks.map((w) => Math.min(...all(w)) / 100);
  // Where points came from: started points by slot group, complete sides only.
  const share = new Map<number, Map<string, number>>();
  for (const l of lines) {
    if (!l.started) continue;
    const m = share.get(l.clubId) ?? new Map<string, number>();
    const k = groupOf(l.slot);
    m.set(k, (m.get(k) ?? 0) + l.pointsCenti);
    share.set(l.clubId, m);
  }
  return (
    <>
      {weeks.length > 1 && (
        <Sec title="Scores by week" note="League average, the week's best and the week's worst, regular season.">
          <div className="panel">
            <LineChart label={`${s.year} weekly scores: high, average and low`} xLabels={weeks.map((w) => `Wk ${w}`)} yFormat={(v) => v.toFixed(0)} highlight="Average" series={[{ name: "High", values: hi }, { name: "Average", values: avg }, { name: "Low", values: lo }]} />
          </div>
        </Sec>
      )}
      <Sec title="Where the points come from" note="Share of each team's starting-lineup points by position slot.">
        {share.size ? (
          <>
            <div className="tbl">
              <table style={{ "--tmin": "760px" } as React.CSSProperties}>
                <thead><tr><th>Team</th>{GROUPS.map((g) => <th key={g} className="num">{g}</th>)}<th className="num">Total</th></tr></thead>
                <tbody>
                  {[...share.entries()].sort((a, b) => sum(b[1]) - sum(a[1])).map(([c, m]) => (
                    <tr key={c}>
                      <td><TeamWho L={L} season={s.year} clubId={c} /></td>
                      {GROUPS.map((g) => <td key={g} className="num">{sum(m) ? `${Math.round(((m.get(g) ?? 0) / sum(m)) * 100)}%` : "—"}</td>)}
                      <td className="num">{pts(sum(m))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="tnote">Totals here are player points from complete lineups only{s.lineupCoverage === "partial" ? "; weeks with an incomplete lineup are left out, so totals are below each team's points for" : ""}.</p>
          </>
        ) : (
          <EmptyState title="No player data for this season">ESPN has no lineups for this season.</EmptyState>
        )}
      </Sec>
    </>
  );
}

const sum = (m: Map<string, number>) => [...m.values()].reduce((a, b) => a + b, 0);

function Lineups({ L, s, lines, slotCounts, regular }: { L: League; s: SeasonInfo; lines: Line[]; slotCounts: Record<string, number>; regular: Game[] }) {
  const hasBench = s.lineupCoverage === "full";
  const hasProj = lines.some((l) => l.projectedCenti !== null);
  if (!hasBench && !hasProj) return <EmptyState title="Bench and projections start in 2018">ESPN&rsquo;s history before 2018 has starters only, so lineup decisions can&rsquo;t be judged for {s.year}.</EmptyState>;
  const eff = hasBench ? lineupEfficiency(lines.map((l) => ({ ...l, position: l.position })), slotCounts) : [];
  const per = new Map<number, { actual: number; optimal: number; perfect: number; weeks: number; proj: number; projActual: number; underdogW: number; underdogG: number }>();
  const get = (c: number) => per.get(c) ?? (per.set(c, { actual: 0, optimal: 0, perfect: 0, weeks: 0, proj: 0, projActual: 0, underdogW: 0, underdogG: 0 }), per.get(c)!);
  for (const e of eff) {
    const p = get(e.clubId);
    p.actual += e.actualCenti; p.optimal += e.optimalCenti; p.weeks++;
    if (e.benchLossCenti === 0) p.perfect++;
  }
  const projOf = new Map<string, number>();
  for (const l of lines) {
    if (!l.started || l.projectedCenti === null) continue;
    const p = get(l.clubId);
    p.proj += l.projectedCenti; p.projActual += l.pointsCenti;
    projOf.set(`${l.scoringPeriod}:${l.clubId}`, (projOf.get(`${l.scoringPeriod}:${l.clubId}`) ?? 0) + l.projectedCenti);
  }
  for (const g of regular) {
    const hp = projOf.get(`${g.matchupPeriod}:${g.homeClubId}`), ap = projOf.get(`${g.matchupPeriod}:${g.awayClubId}`);
    if (hp === undefined || ap === undefined || hp === ap) continue;
    const dog = hp < ap ? g.homeClubId : g.awayClubId!;
    get(dog).underdogG++;
    if ((g.winner === "home" && dog === g.homeClubId) || (g.winner === "away" && dog === g.awayClubId)) get(dog).underdogW++;
  }
  return (
    <>
      <SortTable
        caption={`${s.year} lineup decisions`}
        initial={hasBench ? "eff" : "vp"}
        minWidth={900}
        cols={[
          { key: "t", label: "Team", type: "text" },
          ...(hasBench ? [{ key: "eff", label: "Efficiency", num: true }, { key: "lost", label: "Bench pts lost", num: true, firstAsc: true }, { key: "pf", label: "Perfect weeks", num: true }] : []),
          ...(hasProj ? [{ key: "vp", label: "Vs projection", num: true, title: "Starters' points minus their projections" }, { key: "ud", label: "As underdog", num: true, title: "Record when your starters were projected to score less" }] : []),
        ]}
        rows={[...per.entries()].map(([c, p]) => ({
          key: String(c),
          values: [L.team(s.year, c)?.name ?? "", ...(hasBench ? [p.optimal ? p.actual / p.optimal : 0, p.optimal - p.actual, p.perfect] : []), ...(hasProj ? [p.projActual - p.proj, p.underdogG ? p.underdogW / p.underdogG : -1] : [])],
          cells: [
            <TeamWho key="t" L={L} season={s.year} clubId={c} />,
            ...(hasBench ? [p.optimal ? `${((p.actual / p.optimal) * 100).toFixed(1)}%` : "—", pts(p.optimal - p.actual), `${p.perfect} of ${p.weeks}`] : []),
            ...(hasProj ? [<span key="vp" className={p.projActual >= p.proj ? "w" : "l"}>{signedPts(p.projActual - p.proj)}</span>, p.underdogG ? record(p.underdogW, p.underdogG - p.underdogW) : "—"] : []),
          ],
        }))}
      />
      <p className="tnote">Efficiency: starters&rsquo; points as a share of the best legal lineup from the roster each week. Perfect weeks: nothing on the bench would have scored more. Vs projection: how far starters beat (or missed) ESPN&rsquo;s projections. As underdog: record in games where your starters were projected to score less than your opponent&rsquo;s.</p>
    </>
  );
}

function Pickups({ L, s, lines, moves }: { L: League; s: SeasonInfo; lines: Line[]; moves: Awaited<ReturnType<typeof transactionsOf>> }) {
  if (!moves) return <EmptyState title="Moves aren't available for this season">Transaction history is shown only when it matches ESPN&rsquo;s own per-team counts (2018 on).</EmptyState>;
  // First add week per (club, player), from waivers or free agency (not trades).
  const added = new Map<string, number>();
  for (const t of moves) for (const i of t.items) if (i.action === "add" && i.toClubId != null && t.scoringPeriod != null) {
    const k = `${i.toClubId}:${i.playerId}`;
    if (!added.has(k) || added.get(k)! > t.scoringPeriod) added.set(k, t.scoringPeriod);
  }
  const tot = new Map<string, { club: number; name: string; pos: string | null; pts: number; starts: number; week: number }>();
  for (const l of lines) {
    const k = `${l.clubId}:${l.playerId}`;
    const w = added.get(k);
    if (w === undefined || !l.started || l.scoringPeriod < w) continue;
    const e = tot.get(k) ?? { club: l.clubId, name: l.name, pos: l.position, pts: 0, starts: 0, week: w };
    e.pts += l.pointsCenti; e.starts++;
    tot.set(k, e);
  }
  const top = [...tot.values()].sort((a, b) => b.pts - a.pts).slice(0, 15);
  const byTeam = new Map<number, number>();
  for (const e of tot.values()) byTeam.set(e.club, (byTeam.get(e.club) ?? 0) + e.pts);
  return (
    <div className="cols c21">
      <div>
        <h3 className="subhead">Best pickups</h3>
        {top.length ? (
          <div className="tbl">
            <table style={{ "--tmin": "520px" } as React.CSSProperties}>
              <thead><tr><th>Player</th><th>Picked up by</th><th className="num">Week</th><th className="num">Starts</th><th className="num">Started pts</th></tr></thead>
              <tbody>
                {top.map((e) => (
                  <tr key={`${e.club}-${e.name}`}>
                    <td>{e.name} <span className="muted">{e.pos}</span></td>
                    <td>{L.team(s.year, e.club)?.name}</td>
                    <td className="num">{e.week}</td>
                    <td className="num">{e.starts}</td>
                    <td className="num">{pts(e.pts)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <EmptyState title="No pickups started yet" />}
      </div>
      <div>
        <h3 className="subhead">Pickup points by team</h3>
        <Bars rows={[...byTeam.entries()].sort((a, b) => b[1] - a[1]).map(([c, v]) => ({ key: String(c), label: <span style={{ fontSize: 14 }}>{L.team(s.year, c)?.name}</span>, value: v }))} format={pts} />
      </div>
      <p className="tnote" style={{ gridColumn: "1 / -1" }}>Players added from waivers or free agency (not trades), counting only regular-season weeks they started for the team that added them.</p>
    </div>
  );
}

function Trends({ L }: { L: League }) {
  const yrs = [...L.seasons].reverse();
  const reg = (y: number) => L.gamesOf(y).filter((g) => !g.isPlayoff && g.awayClubId !== null && g.matchupPeriod <= (L.season(y)?.standingsThrough ?? 0));
  const avg = yrs.map((s) => { const gs = reg(s.year); const xs = gs.flatMap((g) => [g.homePointsCenti, g.awayPointsCenti]); return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length / 100 : null; });
  const margin = yrs.map((s) => { const gs = reg(s.year); return gs.length ? gs.reduce((a, g) => a + Math.abs(g.homePointsCenti - g.awayPointsCenti), 0) / gs.length / 100 : null; });
  const big = yrs.map((s) => reg(s.year).flatMap((g) => [g.homePointsCenti, g.awayPointsCenti]).filter((x) => x >= 15000).length);
  return (
    <>
      <Sec title="Average weekly score" note="Regular season, every team. Scoring settings and league size changed over the years.">
        <div className="panel"><LineChart label="Average weekly score by season" xLabels={yrs.map((s) => String(s.year))} yFormat={(v) => v.toFixed(0)} series={[{ name: "Average", values: avg }]} /></div>
      </Sec>
      <Sec title="Season by season">
        <div className="tbl">
          <table style={{ "--tmin": "520px" } as React.CSSProperties}>
            <thead><tr><th>Season</th><th className="num">Teams</th><th className="num">Avg score</th><th className="num">Avg margin</th><th className="num">150+ games</th></tr></thead>
            <tbody>
              {yrs.map((s, i) => (
                <tr key={s.year}><td><Link href={`/seasons/${s.year}`}>{s.year}</Link></td><td className="num">{s.teamCount}</td><td className="num">{avg[i] === null ? "—" : avg[i]!.toFixed(2)}</td><td className="num">{margin[i] === null ? "—" : margin[i]!.toFixed(2)}</td><td className="num">{big[i]}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </Sec>
    </>
  );
}
