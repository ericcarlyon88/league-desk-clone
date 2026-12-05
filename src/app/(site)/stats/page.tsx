import Link from "next/link";
import { PageTabs } from "@/components/site/page-tabs";
import { getDb } from "@/db/client";
import { loadSeason, namedLineupsOf, picksOf, transactionsOf } from "@/lib/data/league";
import { DraftTab, ManagersTab } from "@/components/site/history";
import { DraftValue, PickupValue } from "@/components/site/value-board";
import { getSeasonHonours } from "@/lib/hardware/honours-data";
import { lineupEfficiency } from "@/lib/analytics/lineup-efficiency";
import { getLeague, type League, type SeasonInfo } from "@/lib/site/model";
import { standings } from "@/lib/site/derive";
import { milli, pts, record, signedPts } from "@/lib/site/format";
import { QueryPicker, SortTable, SubTabs, Tab, TeamPicker } from "@/components/site/client";
import { Bars, EmptyState, LineChart, PageHead, Sec, TeamWho } from "@/components/site/ui";
import type { Game } from "@/lib/analytics/types";
import { perfectStandings, powerHistory, scheduleSwap, swapWeeks } from "@/lib/analytics/insights";
import { PerfectLineups, ScheduleSwap, type Person, type SwapCell } from "@/components/site/insights";

export const dynamic = "force-dynamic";
import { HeatGrid } from "@/components/site/moments";

export const metadata = { title: "Stats" };

type Line = Awaited<ReturnType<typeof namedLineupsOf>>[number];
/** The team picked with ?owner= in the shown season, or null for every team. */
type Focus = { clubId: number; key: string; name: string; color: string; ownerId: number } | null;
const GROUPS = ["QB", "RB", "WR", "TE", "FLEX", "D/ST", "K"] as const;
const groupOf = (slot: string) => (slot === "RB/WR/TE" || slot === "OP" || slot.includes("FLEX") ? "FLEX" : (GROUPS as readonly string[]).includes(slot) ? slot : "FLEX");

export default async function Stats({ searchParams }: { searchParams: Promise<{ season?: string; owner?: string; tab?: string }> }) {
  const L = await getLeague();
  if (!L.current) return <PageHead title="Stats"><EmptyState title="No seasons yet" /></PageHead>;
  const sp = await searchParams;
  const s = L.season(Number(sp.season)) ?? L.current;
  // One team picked (by owner, so the pick carries across seasons).
  const focusOwner = L.owner(Number(sp.owner));
  const focusTeam = focusOwner ? L.teamsOf(s.year).find((t) => t.ownerId === focusOwner.id) : undefined;
  const f: Focus = focusTeam ? { clubId: focusTeam.clubId, key: String(focusTeam.clubId), name: focusTeam.name, color: L.ownerColor(focusOwner!.id), ownerId: focusOwner!.id } : null;
  const ownerQ = focusOwner ? `&owner=${focusOwner.id}` : "";
  const db = await getDb();
  const [{ slotCounts }, lines, moves, picks] = await Promise.all([loadSeason(db, s.year), s.lineupCoverage === "none" ? Promise.resolve([] as Line[]) : namedLineupsOf(db, s.year), transactionsOf(db, s.year), s.lineupCoverage === "none" ? Promise.resolve([]) : picksOf(db, s.year)]);
  const regular = L.gamesOf(s.year).filter((g) => !g.isPlayoff && g.awayClubId !== null && g.matchupPeriod <= s.standingsThrough);
  // Sides whose lineup is complete: the only ones whose player points may be used.
  const ok = new Set<string>();
  for (const g of regular) {
    if (g.homeLineupComplete) ok.add(`${g.matchupPeriod}:${g.homeClubId}`);
    if (g.awayLineupComplete) ok.add(`${g.matchupPeriod}:${g.awayClubId}`);
  }
  const values = (await getSeasonHonours(db)).find((h) => h.year === s.year)?.players?.values ?? null;
  const usable = lines.filter((l) => l.scoringPeriod <= s.standingsThrough && ok.has(`${l.scoringPeriod}:${l.clubId}`));

  return (
    <>
      <PageHead kicker={`${s.year} season · through week ${s.standingsThrough}`} title="Stats" lede="Deeper numbers behind the standings: luck, form, schedule strength, lineup decisions, projections and pickups. All from verified games and, where noted, complete lineups only.">
        <div className="pickers">
          <QueryPicker label="Season" param="season" value={String(s.year)} options={L.seasons.map((x) => ({ value: String(x.year), label: `${x.year}${x.complete ? "" : " (now)"}` }))} />
        <TeamPicker teams={[...L.teamsOf(s.year)].filter((t) => t.ownerId != null).sort((a, b) => a.name.localeCompare(b.name)).map((t) => ({ id: t.ownerId!, name: t.name, sub: t.ownerName ?? undefined }))} value={focusTeam ? focusOwner!.id : undefined} />
        </div>
      </PageHead>
      {focusOwner && (
        <div className="focusbar" role="status">
          {f ? <span>Showing <b style={{ color: f.color }}>{f.name}</b> ({focusOwner.name}) only.</span> : <span><b>{focusOwner.name}</b> didn&rsquo;t have a team in {s.year}. Showing every team.</span>}
          {f && <Link href={`/owners/${focusOwner.id}`}>Career page</Link>}
          <Link href={`/stats?season=${s.year}`}>Show all teams</Link>
        </div>
      )}
      <PageTabs label={`${s.year} stats`} tab={sp.tab}>
        <Tab id="scoring" intro="Who scores the most, week by week, and where each team&rsquo;s points come from by position." title="Scoring"><Scoring L={L} s={s} regular={regular} lines={usable} f={f} /></Tab>
        <Tab id="lineups" intro="How well each team set its lineup: points left on the bench and how close to the best lineup possible." title="Lineups"><Lineups L={L} s={s} lines={usable} slotCounts={slotCounts} regular={regular} f={f} /></Tab>
        <Tab id="pickups" intro="The best waiver and free-agent adds, by points and by wins added." title="Pickups"><Pickups L={L} s={s} lines={usable} moves={moves} f={f} /><PickupValue L={L} year={s.year} adds={addsOf(moves, lines)} values={values} only={f?.clubId} /></Tab>
        <Tab id="draft" intro="Which picks paid off: best picks, late steals and early misses by wins added, then the full draft board." title="Draft"><DraftValue L={L} year={s.year} picks={picks} values={values} only={f?.clubId} /><DraftTab L={L} s={s} picks={picks} lines={lines} only={f?.clubId} /></Tab>
        <Tab id="trends" intro="How scoring across the league has changed season to season." title="League trends"><Trends L={L} f={f} /></Tab>
        <Tab id="advanced" intro="For the numbers fans: power and luck, schedule swaps, perfect lineups and manager activity." title="Advanced" sub={["power", "swap", "perfect", "managers"]}>
          <SubTabs
            label="Advanced stats"
            views={[
              { id: "power", title: "Power & luck", note: "Power rankings by all-play record, and how much luck moved each record.", children: <Power L={L} s={s} regular={regular} f={f} /> },
              { id: "swap", title: "Schedule swap", note: "Every team's record if it had played someone else's schedule.", children: <SwapTab L={L} s={s} regular={regular} /> },
              { id: "perfect", title: "Perfect lineups", note: "How close each lineup came to the best one the roster allowed.", children: <PerfectTab L={L} s={s} regular={regular} lines={usable} slotCounts={slotCounts} /> },
              { id: "managers", title: "Manager activity", note: "Lineup moves, adds and trades for each team this season.", children: <ManagersTab L={L} s={s} only={f?.clubId} /> },
            ]}
          />
        </Tab>
      </PageTabs>
    </>
  );
}

function Power({ L, s, regular, f }: { L: League; s: SeasonInfo; regular: Game[]; f: Focus }) {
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
        only={f?.key}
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
      <PowerHistory L={L} s={s} regular={regular} f={f} />
    </>
  );
}

/** Power rankings after every week (all-play to date), one line per team; tap teams to compare. */
function PowerHistory({ L, s, regular, f }: { L: League; s: SeasonInfo; regular: Game[]; f: Focus }) {
  const clubs = L.teamsOf(s.year).map((t) => t.clubId);
  const p = powerHistory(regular, s.standingsThrough, clubs);
  if (p.weeks.length < 2) return null;
  return (
    <Sec title="Power rankings by week" note="Each team's rank after every week by all-play record to date (its record if it had played every team every week). The top three are picked to start; tap teams below the chart to add or remove them.">
      <div className="panel">
        <LineChart
          label={`${s.year} power rankings by week`}
          xLabels={p.weeks.map((w) => `Wk ${w}`)}
          yFormat="rank"
          invert
          multi
          height={340}
          focus={f ? [f.name] : standings(L, s.year).slice(0, 3).map((r) => r.team.name)}
          series={clubs.map((c) => ({ name: L.team(s.year, c)?.name ?? String(c), color: L.ownerColor(L.team(s.year, c)?.ownerId), values: p.ranks.get(c) ?? [] }))}
        />
      </div>
    </Sec>
  );
}

const personOf = (L: League, year: number, clubId: number): Person => {
  const t = L.team(year, clubId);
  return { id: t?.ownerId ?? clubId, name: t?.ownerName ?? t?.name ?? "", short: L.ownerInitials(t?.ownerId), color: L.ownerColor(t?.ownerId) };
};

function SwapTab({ L, s, regular }: { L: League; s: SeasonInfo; regular: Game[] }) {
  const order = standings(L, s.year).map((r) => r.team.clubId);
  if (!regular.length) return <EmptyState title="No games yet" />;
  const m = scheduleSwap(regular, s.standingsThrough, order);
  const name = (c: number) => L.team(s.year, c)?.name ?? "A team";
  const cells: Record<string, SwapCell> = {};
  for (const a of order) for (const b of order) {
    const r = m.get(a)!.get(b)!;
    cells[`${a}:${b}`] = { ...r, weeks: swapWeeks(regular, s.standingsThrough, a, b).map((w) => ({ week: w.week, foe: name(w.foe), us: w.us, them: w.them })) };
  }
  return (
    <>
      <p className="muted" style={{ marginTop: 0, maxWidth: "70ch" }}>What each team&rsquo;s record would be with every other team&rsquo;s schedule{s.complete ? "" : `, through week ${s.standingsThrough}`}: its own scores each week against the opponent that schedule had.</p>
      <ScheduleSwap teams={order.map((c) => ({ clubId: c, name: name(c), person: personOf(L, s.year, c) }))} cells={cells} />
    </>
  );
}

function PerfectTab({ L, s, regular, lines, slotCounts }: { L: League; s: SeasonInfo; regular: Game[]; lines: Line[]; slotCounts: Record<string, number> }) {
  if (s.lineupCoverage !== "full") return <EmptyState title="Bench data starts in 2018">ESPN&rsquo;s history before 2018 has starters only, so the best possible lineup can&rsquo;t be worked out for {s.year}.</EmptyState>;
  const best = new Map(lineupEfficiency(lines.map((l) => ({ ...l, position: l.position })), slotCounts).map((e) => [`${e.scoringPeriod}:${e.clubId}`, e.optimalCenti]));
  const clubs = L.teamsOf(s.year).map((t) => t.clubId);
  const rows = perfectStandings(regular, s.standingsThrough, clubs, (w, c) => best.get(`${w}:${c}`) ?? null);
  const name = (c: number) => L.team(s.year, c)?.name ?? "A team";
  return (
    <PerfectLineups
      teams={rows.map((r) => ({
        clubId: r.clubId,
        name: name(r.clubId),
        person: personOf(L, s.year, r.clubId),
        asPlayed: r.asPlayed,
        youPerfect: r.youPerfect,
        allPerfect: r.allPerfect,
        benchLost: r.benchLost,
        costly: r.costly.map((c) => ({ ...c, opp: name(c.opp) })),
      }))}
    />
  );
}

function Scoring({ L, s, regular, lines, f }: { L: League; s: SeasonInfo; regular: Game[]; lines: Line[]; f: Focus }) {
  const weeks = [...new Set(regular.map((g) => g.matchupPeriod))].sort((a, b) => a - b);
  const all = (w: number) => regular.filter((g) => g.matchupPeriod === w).flatMap((g) => [g.homePointsCenti, g.awayPointsCenti]);
  const avg = weeks.map((w) => { const xs = all(w); return xs.reduce((a, b) => a + b, 0) / xs.length / 100; });
  const hi = weeks.map((w) => Math.max(...all(w)) / 100);
  const lo = weeks.map((w) => Math.min(...all(w)) / 100);
  const mine = f ? weeks.map((w) => { const g = regular.find((x) => x.matchupPeriod === w && (x.homeClubId === f.clubId || x.awayClubId === f.clubId)); return g ? (g.homeClubId === f.clubId ? g.homePointsCenti : g.awayPointsCenti) / 100 : null; }) : null;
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
        <Sec title="Scores by week" note={f ? `${f.name}'s score each week against the league's average, best and worst, regular season.` : "League average, the week's best and the week's worst, regular season."}>
          <div className="panel">
            <LineChart label={`${s.year} weekly scores: high, average and low${f ? `, and ${f.name}` : ""}`} xLabels={weeks.map((w) => `Wk ${w}`)} yFormat="int" highlight={f ? f.name : "Average"} legend={false} series={[{ name: "High", values: hi }, { name: "Average", values: avg }, { name: "Low", values: lo }, ...(f && mine ? [{ name: f.name, values: mine, color: f.color }] : [])]} />
          </div>
        </Sec>
      )}
      {weeks.length > 0 && (
        <Sec id="every-score" title="Every score, every week" note="Each team's score in each verified week, darker for lower scores. Switch to Result to see wins and losses. Tap a score for that week.">
          <HeatGrid L={L} year={s.year} through={Math.min(s.standingsThrough, s.regularWeeks)} clubIds={[...L.teamsOf(s.year)].sort((a, b) => (a.playoffSeed ?? 99) - (b.playoffSeed ?? 99)).map((t) => t.clubId)} />
        </Sec>
      )}
      <Sec title="Where the points come from" note="Share of each team's starting-lineup points by position slot.">
        {share.size ? (
          <>
            <div className="tbl">
              <table style={{ "--tmin": "760px" } as React.CSSProperties}>
                <thead><tr><th>Team</th>{GROUPS.map((g) => <th key={g} className="num">{g}</th>)}<th className="num">Total</th></tr></thead>
                <tbody>
                  {[...share.entries()].filter(([c]) => !f || c === f.clubId).sort((a, b) => sum(b[1]) - sum(a[1])).map(([c, m]) => (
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

function Lineups({ L, s, lines, slotCounts, regular, f }: { L: League; s: SeasonInfo; lines: Line[]; slotCounts: Record<string, number>; regular: Game[]; f: Focus }) {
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
        only={f?.key}
        initial={hasBench ? "eff" : "vp"}
        minWidth={900}
        cols={[
          { key: "t", label: "Team", type: "text" },
          ...(hasBench ? [{ key: "eff", label: "Efficiency", num: true, title: "Starters' points as a share of the best legal lineup from the roster each week." }, { key: "lost", label: "Bench pts lost", num: true, firstAsc: true, title: "Points the best legal lineup would have added over the lineup started, over the season." }, { key: "pf", label: "Perfect weeks", num: true, title: "Weeks where nothing on the bench would have scored more." }] : []),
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

/** Waiver and free-agent adds (not trades): first add week per team and player. */
function addsOf(moves: Awaited<ReturnType<typeof transactionsOf>>, lines: Line[]) {
  if (!moves) return [];
  const names = new Map(lines.map((l) => [l.playerId, { name: l.name, pos: l.position }]));
  const first = new Map<string, { clubId: number; playerId: number; name: string; pos: string | null; week: number }>();
  for (const t of moves)
    for (const i of t.items) {
      if (i.action !== "add" || i.toClubId == null || t.scoringPeriod == null) continue;
      const k = `${i.toClubId}:${i.playerId}`;
      const cur = first.get(k);
      if (!cur || cur.week > t.scoringPeriod) first.set(k, { clubId: i.toClubId, playerId: i.playerId, name: names.get(i.playerId)?.name ?? `Player ${i.playerId}`, pos: names.get(i.playerId)?.pos ?? null, week: t.scoringPeriod });
    }
  return [...first.values()];
}

function Pickups({ L, s, lines, moves, f }: { L: League; s: SeasonInfo; lines: Line[]; moves: Awaited<ReturnType<typeof transactionsOf>>; f: Focus }) {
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
  const top = [...tot.values()].filter((e) => !f || e.club === f.clubId).sort((a, b) => b.pts - a.pts).slice(0, 15);
  const byTeam = new Map<number, number>();
  for (const e of tot.values()) byTeam.set(e.club, (byTeam.get(e.club) ?? 0) + e.pts);
  return (
    <div className="cols c21">
      <div>
        <h3 className="subhead">{f ? `${f.name}: best pickups` : "Best pickups"}</h3>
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
        <Bars rows={[...byTeam.entries()].sort((a, b) => b[1] - a[1]).map(([c, v]) => ({ key: String(c), label: <span style={{ fontSize: 14, ...(f?.clubId === c ? { color: f.color, fontWeight: 700 } : {}) }}>{L.team(s.year, c)?.name}</span>, value: v }))} format={pts} />
      </div>
      <p className="tnote" style={{ gridColumn: "1 / -1" }}>Players added from waivers or free agency (not trades), counting only regular-season weeks they started for the team that added them.</p>
    </div>
  );
}

function Trends({ L, f }: { L: League; f: Focus }) {
  const yrs = [...L.seasons].reverse();
  const reg = (y: number) => L.gamesOf(y).filter((g) => !g.isPlayoff && g.awayClubId !== null && g.matchupPeriod <= (L.season(y)?.standingsThrough ?? 0));
  const avg = yrs.map((s) => { const gs = reg(s.year); const xs = gs.flatMap((g) => [g.homePointsCenti, g.awayPointsCenti]); return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length / 100 : null; });
  const margin = yrs.map((s) => { const gs = reg(s.year); return gs.length ? gs.reduce((a, g) => a + Math.abs(g.homePointsCenti - g.awayPointsCenti), 0) / gs.length / 100 : null; });
  const mineAvg = f ? yrs.map((s) => { const t = L.teamsOf(s.year).find((x) => x.ownerId === f.ownerId); if (!t) return null; const xs = reg(s.year).flatMap((g) => (g.homeClubId === t.clubId ? [g.homePointsCenti] : g.awayClubId === t.clubId ? [g.awayPointsCenti] : [])); return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length / 100 : null; }) : null;
  const ownerName = f ? (L.owner(f.ownerId)?.name ?? f.name) : "";
  const big = yrs.map((s) => reg(s.year).flatMap((g) => [g.homePointsCenti, g.awayPointsCenti]).filter((x) => x >= 15000).length);
  return (
    <>
      <Sec title="Average weekly score" note={f ? `${ownerName}'s average weekly score each season against the league's. Regular season. Scoring settings and league size changed over the years.` : "Regular season, every team. Scoring settings and league size changed over the years."}>
        <div className="panel"><LineChart label={`Average weekly score by season${f ? `, league and ${ownerName}` : ""}`} xLabels={yrs.map((s) => String(s.year))} yFormat="int" legend={false} highlight={f ? ownerName : undefined} series={[{ name: "League average", values: avg }, ...(mineAvg ? [{ name: ownerName, values: mineAvg, color: f!.color }] : [])]} /></div>
      </Sec>
      <Sec title="Season by season">
        <div className="tbl">
          <table style={{ "--tmin": "520px" } as React.CSSProperties}>
            <thead><tr><th>Season</th><th className="num">Teams</th><th className="num">Avg score</th>{mineAvg && <th className="num">{ownerName}</th>}<th className="num">Avg margin</th><th className="num">150+ games</th></tr></thead>
            <tbody>
              {yrs.map((s, i) => (
                <tr key={s.year}><td><Link href={`/seasons/${s.year}`}>{s.year}</Link></td><td className="num">{s.teamCount}</td><td className="num">{avg[i] === null ? "—" : avg[i]!.toFixed(2)}</td>{mineAvg && <td className="num">{mineAvg[i] == null ? "—" : mineAvg[i]!.toFixed(2)}</td>}<td className="num">{margin[i] === null ? "—" : margin[i]!.toFixed(2)}</td><td className="num">{big[i]}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </Sec>
    </>
  );
}
