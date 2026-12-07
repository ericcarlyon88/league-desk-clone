import Link from "next/link";
import { PageTabs } from "@/components/site/page-tabs";
import { getDb } from "@/db/client";
import { loadSeason, namedLineupsOf, picksOf, transactionsOf } from "@/lib/data/cached";
import { hasBench, hasGaps, hasPlayerData, usableLines } from "@/lib/data/lineup-status";
import { DraftTab, ManagersTab } from "@/components/site/history";
import { DraftValue, PickupValue } from "@/components/site/value-board";
import { getSeasonHonours } from "@/lib/hardware/honours-data";
import { lineupEfficiency } from "@/lib/analytics/lineup-efficiency";
import { getLeague, type League, type SeasonInfo } from "@/lib/site/model";
import { standings } from "@/lib/site/derive";
import { milli, pts, record, signedPts } from "@/lib/site/format";
import { QueryPicker, SortTable, SubTabs, Tab, TeamPicker } from "@/components/site/client";
import { EmptyState, LineChart, PageHead, Sec, TeamWho } from "@/components/site/ui";
import type { Game } from "@/lib/analytics/types";
import { perfectStandings, powerHistory, scheduleSwap, swapWeeks } from "@/lib/analytics/insights";
import { PerfectLineups, ScheduleSwap, type Person, type SwapCell } from "@/components/site/insights";

export const dynamic = "force-dynamic";
import { HeatGrid } from "@/components/site/moments";
import { Fact, LeaderCards, RankList, SeasonStrip, ShareBars } from "@/components/site/stat-viz";

export const metadata = { title: "Stats" };

type Line = Awaited<ReturnType<typeof namedLineupsOf>>[number];
/** The team picked with ?owner= in the shown season, or null for every team. */
type Focus = { clubId: number; key: string; name: string; color: string; ownerId: number } | null;
const GROUPS = ["QB", "RB", "WR", "TE", "FLEX", "D/ST", "K"] as const;
const GROUP_COLOR: Record<(typeof GROUPS)[number], string> = { QB: "#fbbf24", RB: "#4ade80", WR: "#7dd3fc", TE: "#f9a8d4", FLEX: "#c4b5fd", "D/ST": "#fdba74", K: "#b8b2a6" };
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
  const [{ slotCounts }, lines, moves, picks] = await Promise.all([loadSeason(db, s.year), hasPlayerData(s) ? namedLineupsOf(db, s.year) : Promise.resolve([] as Line[]), transactionsOf(db, s.year), hasPlayerData(s) ? picksOf(db, s.year) : Promise.resolve([])]);
  const regular = L.gamesOf(s.year).filter((g) => !g.isPlayoff && g.awayClubId !== null && g.matchupPeriod <= s.standingsThrough);
  const values = (await getSeasonHonours(db)).find((h) => h.year === s.year)?.players?.values ?? null;
  // Only complete sides' player points may be used.
  const usable = usableLines(lines, regular, (l) => l.scoringPeriod, (l) => l.clubId);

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
  const me = f ? String(f.clubId) : undefined;
  const ranked = [...rows].sort((a, b) => apPct(b) - apPct(a));
  const lucky = [...rows].sort((a, b) => b.stats.luckMilli - a.stats.luckMilli);
  return (
    <>
      <div className="stack" style={{ gap: 0 }}>
        <Sec title="Power rankings" note="By all-play %: how often a team's score beat everyone else's that week, the best single measure of how good a team has been regardless of schedule.">
          <RankList
            label={`${s.year} power rankings by all-play`}
            me={me}
            max={1}
            rows={ranked.map((r) => {
              const c = r.team.clubId;
              const l3 = last3(c), so = sos(c), re = rest(c);
              return {
                key: String(c),
                who: <TeamWho L={L} season={s.year} clubId={c} size={28} />,
                value: apPct(r),
                text: `${(apPct(r) * 100).toFixed(1)}%`,
                sub: record(r.stats.wins, r.stats.losses, r.stats.ties),
                facts: (
                  <>
                    <Fact k="Avg">{pts(r.stats.meanCenti)}</Fact>
                    <Fact k="Last 3" tone={l3 > r.stats.meanCenti ? "w" : l3 < r.stats.meanCenti ? "l" : undefined}>{pts(l3)}</Fact>
                    <Fact k="Opp. avg">{pts(so)}</Fact>
                    {showRest && <Fact k="Still to face">{re === null ? "—" : pts(re)}</Fact>}
                  </>
                ),
              };
            })}
          />
        </Sec>
        <Sec title="Luck" note="Wins minus the wins an average schedule gives (expected wins). Green: the schedule helped.">
          <RankList
            label={`${s.year} luck`}
            me={me}
            diverge
            numbered={false}
            rows={lucky.map((r) => ({
              key: String(r.team.clubId),
              who: <TeamWho L={L} season={s.year} clubId={r.team.clubId} size={24} />,
              value: r.stats.luckMilli,
              text: milli(r.stats.luckMilli, true),
              sub: `exp. ${milli(r.stats.expectedWinsMilli)} W`,
              tone: r.stats.luckMilli > 0 ? ("w" as const) : r.stats.luckMilli < 0 ? ("l" as const) : undefined,
            }))}
          />
        </Sec>
      </div>
      <p className="tnote">Last 3 in green or red when above or below the team&rsquo;s season average. Opp. avg: how much the opponents a team faced score on average, so a high number means a hard schedule.{showRest ? " Still to face: the same for the games left." : ""}</p>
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
  if (!hasBench(s)) return <EmptyState title="Bench data starts in 2018">ESPN&rsquo;s history before 2018 has starters only, so the best possible lineup can&rsquo;t be worked out for {s.year}.</EmptyState>;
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
      <Sec title="Where the points come from" note="Share of each team's starting-lineup points by position slot. The number on the right is the total.">
        {share.size ? (
          <>
            <ShareBars
              label={`${s.year} share of starting-lineup points by position`}
              me={f ? String(f.clubId) : undefined}
              parts={GROUPS.map((g) => ({ key: g, label: g, color: GROUP_COLOR[g] }))}
              rows={[...share.entries()].sort((a, b) => sum(b[1]) - sum(a[1])).map(([c, m]) => ({
                key: String(c),
                who: <TeamWho L={L} season={s.year} clubId={c} size={28} />,
                shares: Object.fromEntries(GROUPS.map((g) => [g, m.get(g) ?? 0])),
                total: pts(sum(m)),
              }))}
            />
            <p className="tnote">Totals here are player points from complete lineups only{hasGaps(s) ? "; weeks with an incomplete lineup are left out, so totals are below each team's points for" : ""}.</p>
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
  const bench = hasBench(s);
  const hasProj = lines.some((l) => l.projectedCenti !== null);
  if (!bench && !hasProj) return <EmptyState title="Bench and projections start in 2018">ESPN&rsquo;s history before 2018 has starters only, so lineup decisions can&rsquo;t be judged for {s.year}.</EmptyState>;
  const eff = bench ? lineupEfficiency(lines.map((l) => ({ ...l, position: l.position })), slotCounts) : [];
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
  const name = (c: number) => L.team(s.year, c)?.name ?? "";
  const me = f ? String(f.clubId) : undefined;
  const effOf = (p: { actual: number; optimal: number }) => (p.optimal ? p.actual / p.optimal : 0);
  const rowsAll = [...per.entries()];
  const byEff = rowsAll.filter(([, p]) => p.weeks > 0).sort((x, y) => effOf(y[1]) - effOf(x[1]));
  const byLost = [...byEff].sort((x, y) => (y[1].optimal - y[1].actual) - (x[1].optimal - x[1].actual));
  const byPerfect = [...byEff].sort((x, y) => y[1].perfect - x[1].perfect || effOf(y[1]) - effOf(x[1]));
  const withProj = rowsAll.filter(([, p]) => p.proj > 0);
  const byProj = [...withProj].sort((x, y) => (y[1].projActual - y[1].proj) - (x[1].projActual - x[1].proj));
  const pctTxt = (v: number) => `${(v * 100).toFixed(1)}%`;
  const minEff = byEff.length ? effOf(byEff[byEff.length - 1]![1]) : 0;
  return (
    <>
      <LeaderCards
        cards={[
          ...(bench && byEff[0] ? [{ key: "eff", kicker: "Best lineup setter", title: name(byEff[0][0]), value: pctTxt(effOf(byEff[0][1])), sub: "of the best possible points started", hi: true }] : []),
          ...(bench && byLost[0] ? [{ key: "lost", kicker: "Most left on the bench", title: name(byLost[0][0]), value: pts(byLost[0][1].optimal - byLost[0][1].actual), sub: "points the best lineup would have added" }] : []),
          ...(bench && byPerfect[0] ? [{ key: "perfect", kicker: "Most perfect weeks", title: name(byPerfect[0][0]), value: `${byPerfect[0][1].perfect} of ${byPerfect[0][1].weeks}`, sub: "weeks nothing on the bench scored more" }] : []),
          ...(hasProj && byProj[0] ? [{ key: "proj", kicker: "Beat projections most", title: name(byProj[0][0]), value: signedPts(byProj[0][1].projActual - byProj[0][1].proj), sub: "starters' points over ESPN's projections" }] : []),
        ]}
      />
      <div className="cols c2">
      {bench && (
        <Sec title="Lineup efficiency" note="Starters' points as a share of the best legal lineup from the roster each week. The bar starts at the lowest team's number, so gaps are easy to see.">
          <RankList
            label={`${s.year} lineup efficiency`}
            me={me}
            min={Math.max(0, minEff - 0.02)}
            max={1}
            rows={byEff.map(([c, p]) => ({
              key: String(c),
              who: <TeamWho L={L} season={s.year} clubId={c} size={28} />,
              value: effOf(p),
              text: pctTxt(effOf(p)),
              facts: <><Fact k="Bench lost">{pts(p.optimal - p.actual)}</Fact><Fact k="Perfect">{`${p.perfect} of ${p.weeks}`}</Fact></>,
            }))}
          />
        </Sec>
      )}
      {hasProj && withProj.length > 0 && (
        <Sec title="Against projections" note="How far each team's starters beat (green) or missed (red) ESPN's projections, over the season. As underdog: record in games where your starters were projected to score less.">
          <RankList
            label={`${s.year} starters against projections`}
            me={me}
            diverge
            rows={byProj.map(([c, p]) => {
              const d = p.projActual - p.proj;
              return {
                key: String(c),
                who: <TeamWho L={L} season={s.year} clubId={c} size={28} />,
                value: d,
                text: signedPts(d),
                tone: d > 0 ? ("w" as const) : d < 0 ? ("l" as const) : undefined,
                facts: <Fact k="As underdog">{p.underdogG ? record(p.underdogW, p.underdogG - p.underdogW) : "—"}</Fact>,
              };
            })}
          />
        </Sec>
      )}
      </div>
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
  const top3 = top.slice(0, 3);
  return (
    <>
      {top3.length > 0 ? (
        <LeaderCards
          cards={top3.map((e, i) => ({
            key: `${e.club}-${e.name}`,
            kicker: i === 0 ? (f ? `${f.name}: best pickup` : "Best pickup") : `No. ${i + 1}`,
            title: <>{e.name} <span className="muted">{e.pos}</span></>,
            value: pts(e.pts),
            sub: `${L.team(s.year, e.club)?.name} · added week ${e.week} · ${e.starts} starts`,
            hi: i === 0,
          }))}
        />
      ) : (
        <EmptyState title="No pickups started yet" />
      )}
      <div className="cols c21">
        {top.length > 3 && (
          <Sec title={f ? "More of their pickups" : "The rest of the top 15"} note="Started points for the team that added them.">
            <RankList
              label={`${s.year} best pickups by started points`}
              rows={top.slice(3).map((e) => ({
                key: `${e.club}-${e.name}`,
                who: <span className="rl-name"><b>{e.name}</b> <span className="muted">{e.pos} · {L.team(s.year, e.club)?.name}</span></span>,
                value: e.pts,
                text: pts(e.pts),
                sub: `wk ${e.week} · ${e.starts} starts`,
              }))}
              max={top[0]?.pts}
            />
          </Sec>
        )}
        <Sec title="Pickup points by team" note="Every started point from adds, per team.">
          <RankList
            label={`${s.year} pickup points by team`}
            numbered={false}
            me={f ? String(f.clubId) : undefined}
            rows={[...byTeam.entries()].sort((x, y) => y[1] - x[1]).map(([c, v]) => ({ key: String(c), who: <TeamWho L={L} season={s.year} clubId={c} size={24} />, value: v, text: pts(v) }))}
          />
        </Sec>
      </div>
      <p className="tnote">Players added from waivers or free agency (not trades), counting only regular-season weeks they started for the team that added them.</p>
    </>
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
      <Sec title="Season by season" note={`Bars: the average weekly score${mineAvg ? `, with ${ownerName}'s in blue` : ""}. Under each: the average margin of a game (±) and the number of 150-point scores. Tap a year for that season.`}>
        {(() => {
          const ok = yrs.map((y, i) => ({ y, i })).filter((x) => avg[x.i] !== null);
          const top = [...ok].sort((p, q) => avg[q.i]! - avg[p.i]!)[0];
          const tight = [...ok].filter((x) => margin[x.i] !== null).sort((p, q) => margin[p.i]! - margin[q.i]!)[0];
          const boom = [...ok].sort((p, q) => big[q.i]! - big[p.i]!)[0];
          return (
            <LeaderCards
              cards={[
                ...(top ? [{ key: "top", kicker: "Highest-scoring season", title: String(top.y.year), value: avg[top.i]!.toFixed(2), sub: "average weekly score", hi: true }] : []),
                ...(tight ? [{ key: "tight", kicker: "Closest games", title: String(tight.y.year), value: margin[tight.i]!.toFixed(2), sub: "average margin of a game" }] : []),
                ...(boom && big[boom.i]! > 0 ? [{ key: "boom", kicker: "Most 150-point scores", title: String(boom.y.year), value: String(big[boom.i]), sub: "team scores of 150 or more" }] : []),
              ]}
            />
          );
        })()}
        <SeasonStrip
          label="Average weekly score by season"
          items={yrs.map((y, i) => ({
            key: String(y.year),
            year: <Link href={`/seasons/${y.year}`}>{y.year}</Link>,
            value: avg[i] ?? null,
            text: avg[i] === null ? "—" : avg[i]!.toFixed(2),
            me: mineAvg ? mineAvg[i] : undefined,
            meText: mineAvg ? (mineAvg[i] == null ? "—" : mineAvg[i]!.toFixed(2)) : undefined,
            on: !y.complete,
            lines: [`±${margin[i] === null ? "—" : margin[i]!.toFixed(2)}`, `${big[i]} × 150+`, `${y.teamCount} teams`],
          }))}
        />
      </Sec>
    </>
  );
}
