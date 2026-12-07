import Link from "next/link";
import { PageTabs } from "@/components/site/page-tabs";
import { getLeague, type League } from "@/lib/site/model";
import { getDb } from "@/db/client";
import { namedLineupsOf, picksOf } from "@/lib/data/cached";
import { CareerManagers } from "@/components/site/history";
import { gameRecords, streaks, type Side } from "@/lib/analytics/records";
import { standings } from "@/lib/site/derive";
import { milli, plural, pts, record, winPct } from "@/lib/site/format";
import { SubTabs, Tab } from "@/components/site/client";
import { SeasonsTable } from "@/components/site/seasons-table";
import { OwnersBoard } from "@/components/site/owners-board";
import { ownerSummaries } from "@/lib/site/owners";
import { rankings } from "@/lib/hardware/holdings";
import { loadHoldings } from "@/lib/data/cached";
import { getShowHardwarePoints } from "@/lib/settings";
import { finalHonours, getSeasonHonours } from "@/lib/hardware/honours-data";
import { honoursView } from "@/lib/hardware/honours-view";
import { CloseGames, RivalryGrid, type PairGame, type Person } from "@/components/site/insights";
import { initials } from "@/lib/site/model";
import { EmptyState, OwnerWho, PageHead, Sec, TeamWho, Tile, Tiles } from "@/components/site/ui";
import { hasBench, hasPlayerData } from "@/lib/data/lineup-status";

export const dynamic = "force-dynamic";
export const metadata = { title: "Records" };

export default async function Records({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const L = await getLeague();
  if (!L.games.length) return <PageHead title="Records"><EmptyState title="No games yet">Records appear once a season is verified.</EmptyState></PageHead>;
  const ownerOf = (s: number, c: number) => L.team(s, c)?.ownerId;
  const r = gameRecords(L.games, 10);
  const st = streaks(L.games, ownerOf, (y) => L.season(y)?.standingsThrough ?? 0);
  const winStreaks = st.filter((x) => x.kind === "W").slice(0, 10);
  const lossStreaks = st.filter((x) => x.kind === "L").slice(0, 10);

  // Season records, finished and in-progress seasons alike, per game where lengths differ.
  const seasonRows = L.seasons.flatMap((s) => standings(L, s.year).map((x) => ({ s, x, games: x.stats.wins + x.stats.losses + x.stats.ties })));
  const valid = seasonRows.filter((r2) => r2.games >= 6);
  const byPct = [...valid].sort((a, b) => (b.x.stats.wins + b.x.stats.ties / 2) / b.games - (a.x.stats.wins + a.x.stats.ties / 2) / a.games);
  const byPpg = [...valid].sort((a, b) => b.x.stats.pointsForCenti / b.games - a.x.stats.pointsForCenti / a.games);
  const byLuck = [...valid].sort((a, b) => b.x.stats.luckMilli - a.x.stats.luckMilli);
  const byAllPlay = [...valid].sort((a, b) => apPct(b.x.stats) - apPct(a.x.stats));

  // Every game between two owners, regular season and championship bracket (consolation games left out).
  const pairGames: PairGame[] = L.games.flatMap((g) => {
    if (g.awayClubId === null || (g.isPlayoff && g.playoffTier !== null && g.playoffTier !== "WINNERS_BRACKET")) return [];
    const a = ownerOf(g.season, g.homeClubId), b = ownerOf(g.season, g.awayClubId);
    return a == null || b == null ? [] : [{ a, b, season: g.season, week: g.matchupPeriod, playoff: g.isPlayoff, as: g.homePointsCenti, bs: g.awayPointsCenti }];
  });
  const people: Person[] = [...L.owners].sort((x, y) => x.name.localeCompare(y.name)).map((o) => ({ id: o.id, name: o.name, short: initials(o.name), color: L.ownerColor(o.id), current: o.current }));
  const high = r.highScores[0]!;
  // Autodrafted picks per owner, every season with a draft on file.
  const db = await getDb();
  const [held, showPts, honoursAll] = await Promise.all([loadHoldings(db), getShowHardwarePoints(db), getSeasonHonours(db)]);
  const sums = ownerSummaries(L);
  const ownerRank = new Map(rankings(held.holdings).map((x) => [x.ownerId, x]));
  const honours = honoursView(L, finalHonours(honoursAll));
  // Games level on points that ESPN broke on bench points: the bench totals behind each, where ESPN kept the bench.
  const bench = new Map<string, number>();
  for (const yr of [...new Set(r.closest.filter((x) => x.forCenti === x.againstCenti).map((x) => x.season))]) {
    if (!hasBench(L.season(yr))) continue;
    for (const l of await namedLineupsOf(db, yr)) if (!l.started && l.slot === "BE") bench.set(`${yr}:${l.scoringPeriod}:${l.clubId}`, (bench.get(`${yr}:${l.scoringPeriod}:${l.clubId}`) ?? 0) + l.pointsCenti);
  }
  const tieDetail = (x: Side) => {
    if (x.forCenti !== x.againstCenti) return undefined;
    const a = bench.get(`${x.season}:${x.week}:${x.clubId}`), b = bench.get(`${x.season}:${x.week}:${x.oppId}`);
    return a != null && b != null ? `Tied ${pts(x.forCenti)}–${pts(x.againstCenti)}; won on bench points, ${pts(a)} to ${pts(b)}` : `Tied ${pts(x.forCenti)}–${pts(x.againstCenti)}; won on ESPN's bench-points tiebreaker (ESPN's history has no bench for ${x.season})`;
  };
  const autos = new Map<number, number>();
  for (const s of L.seasons.filter(hasPlayerData)) {
    for (const p of await picksOf(db, s.year)) if (p.autoDrafted) { const o = L.team(s.year, p.clubId)?.ownerId; if (o != null) autos.set(o, (autos.get(o) ?? 0) + 1); }
  }

  return (
    <>
      <PageHead kicker={`${plural(L.games.length, "game")} · ${L.seasons.length} seasons`} title="Record book" lede="The best, worst and strangest of every verified game. Team scores are exact for every season, including weeks where ESPN's history is missing a player, so every game counts here." />
      <Tiles>
        <Tile hi label="Highest score" variant="m" value={pts(high.forCenti)} sub={`${L.team(high.season, high.clubId)?.name} · ${high.season} wk ${high.week}`} />
        {winStreaks[0] && <Tile label="Longest win streak" value={winStreaks[0].length} sub={`${L.owner(winStreaks[0].ownerId)?.name}${winStreaks[0].active ? " · active" : ""}`} />}
        {r.blowouts[0] && <Tile label="Biggest blowout" variant="m" value={pts(r.blowouts[0].forCenti - r.blowouts[0].againstCenti)} sub={`${L.team(r.blowouts[0].season, r.blowouts[0].clubId)?.name} · ${r.blowouts[0].season}`} />}
        {r.closest[0] && <Tile label="Closest game" variant="m" value={pts(r.closest[0].forCenti - r.closest[0].againstCenti)} sub={`${L.team(r.closest[0].season, r.closest[0].clubId)?.name} · ${r.closest[0].season}`} />}
      </Tiles>

      <PageTabs label="Record book" tab={tab}>
        <Tab id="seasons" intro="Every season of the league: champion, runner-up, top seed, points leader and Sacko. Tap a year for that season&rsquo;s standings, games and playoffs." title="Seasons">
          <SeasonsTable L={L} />
        </Tab>
        <Tab id="champions" intro="Every finished season&rsquo;s champion, Season MVP and Manager of the Year, newest first." title="Champions & honours">
          <Sec title="Every season" more={{ href: "/trophy-case", label: "The Trophy case" }} note="The champion, the Season MVP and the Manager of the Year for every finished season.">
            <ol className="roll">
              {L.seasons.filter((s) => s.complete).map((s) => {
                const row = standings(L, s.year).find((x) => x.team.clubId === s.championClubId);
                const h = honours.find((x) => x.year === s.year);
                return (
                  <li key={s.year} className="roll-row">
                    <Link className="roll-yr" href={`/seasons/${s.year}`}>{s.year}</Link>
                    <div className="roll-cell">
                      <small>Champion</small>
                      <TeamWho L={L} season={s.year} clubId={s.championClubId} />
                      <span className="muted">{row ? `${record(row.stats.wins, row.stats.losses, row.stats.ties)} · seed ${L.team(s.year, s.championClubId)?.playoffSeed ?? "—"}` : ""}</span>
                    </div>
                    <div className="roll-cell">
                      <small>Season MVP</small>
                      {h?.mvp ? <><Link href={`/players/${h.mvp.playerId}`}><b>{h.mvp.name}</b></Link><span className="muted">{h.mvp.pos} · {h.mvp.owner}</span></> : <span className="muted">—</span>}
                    </div>
                    <div className="roll-cell">
                      <small>Manager of the Year</small>
                      {h?.moty ? <>{h.moty.ownerId != null ? <Link href={`/owners/${h.moty.ownerId}`}><b>{h.moty.owner}</b></Link> : <b>{h.moty.owner}</b>}<span className="muted">{h.moty.rec}</span></> : <span className="muted">—</span>}
                    </div>
                  </li>
                );
              })}
            </ol>
          </Sec>
        </Tab>
        <Tab id="owners" intro="Everyone who has run a team. Each card shows titles, record, playoff seasons and trophies; tap one for the owner&rsquo;s page." title="Owners">
          <OwnersBoard L={L} sums={sums} rank={ownerRank} showPts={showPts} />
        </Tab>
        <Tab id="games" sub={["high", "low", "blowouts", "closest-wins", "shootouts", "duds", "high-loss", "low-win"]} intro="Pick a record below: the top 10 single games in league history for each." title="Single game">
          <SubTabs
            label="Single-game records"
            views={[
              { id: "high", title: "Highest scores", children: <GameList L={L} list={r.highScores} value={(x) => pts(x.forCenti)} /> },
              { id: "low", title: "Lowest scores", children: <GameList L={L} list={r.lowScores} value={(x) => pts(x.forCenti)} /> },
              { id: "blowouts", title: "Biggest blowouts", children: <GameList L={L} list={r.blowouts} value={(x) => pts(x.forCenti - x.againstCenti)} vs /> },
              { id: "closest-wins", title: "Closest wins", note: "A margin of 0.00 means the scores were level and ESPN's tiebreaker (bench points) decided it.", children: <GameList L={L} list={r.closest} value={(x) => pts(x.forCenti - x.againstCenti)} vs detail={tieDetail} /> },
              { id: "shootouts", title: "Shootouts", note: "Both teams' points added together.", children: <GameList L={L} list={r.highCombined} value={(x) => pts(x.forCenti + x.againstCenti)} vs /> },
              { id: "duds", title: "Duds", note: "Both teams' points added together.", children: <GameList L={L} list={r.lowCombined} value={(x) => pts(x.forCenti + x.againstCenti)} vs /> },
              { id: "high-loss", title: "Most points in a loss", children: <GameList L={L} list={r.highInLoss} value={(x) => pts(x.forCenti)} vs /> },
              { id: "low-win", title: "Fewest points in a win", children: <GameList L={L} list={r.lowInWin} value={(x) => pts(x.forCenti)} vs /> },
            ]}
          />
          <p className="tnote">Regular season, playoffs and placement games. Byes, and games where neither team set a lineup (0.00 to 0.00), don&rsquo;t count.</p>
        </Tab>
        <Tab id="season-records" sub={["best-records", "worst-records", "most-ppg", "fewest-ppg", "luckiest", "unluckiest", "best-allplay"]} intro="Pick a record below: the 10 best or worst full seasons for each." title="Season records">
          <SubTabs
            label="Season records"
            views={[
              { id: "best-records", title: "Best records", children: <SeasonList L={L} rows={byPct.slice(0, 10)} value={(x) => `${record(x.stats.wins, x.stats.losses, x.stats.ties)} (${winPct(x.stats.wins, x.stats.losses, x.stats.ties)})`} /> },
              { id: "worst-records", title: "Worst records", children: <SeasonList L={L} rows={byPct.slice(-10).reverse()} value={(x) => `${record(x.stats.wins, x.stats.losses, x.stats.ties)} (${winPct(x.stats.wins, x.stats.losses, x.stats.ties)})`} /> },
              { id: "most-ppg", title: "Most points a game", children: <SeasonList L={L} rows={byPpg.slice(0, 10)} value={(x, g) => pts(Math.round(x.stats.pointsForCenti / g))} /> },
              { id: "fewest-ppg", title: "Fewest points a game", children: <SeasonList L={L} rows={byPpg.slice(-10).reverse()} value={(x, g) => pts(Math.round(x.stats.pointsForCenti / g))} /> },
              { id: "luckiest", title: "Luckiest", note: "Luck: wins minus the wins an average schedule gives.", children: <SeasonList L={L} rows={byLuck.slice(0, 10)} value={(x) => `${milli(x.stats.luckMilli, true)} wins`} /> },
              { id: "unluckiest", title: "Unluckiest", note: "Luck: wins minus the wins an average schedule gives.", children: <SeasonList L={L} rows={byLuck.slice(-10).reverse()} value={(x) => `${milli(x.stats.luckMilli, true)} wins`} /> },
              { id: "best-allplay", title: "Best all-play", note: "All-play: your record if you'd played every team every week.", children: <SeasonList L={L} rows={byAllPlay.slice(0, 10)} value={(x) => `${(apPct(x.stats) * 100).toFixed(1)}%`} /> },
            ]}
          />
          <p className="tnote">Regular season only. Per-game numbers, since seasons were 13 or 14 weeks. Luck: wins minus the wins an average schedule gives.</p>
        </Tab>
        <Tab id="streaks" intro="The longest winning and losing runs by an owner, across seasons." title="Streaks">
          <div className="cols c2">
            <StreakList L={L} title="Longest winning streaks" list={winStreaks} />
            <StreakList L={L} title="Longest losing streaks" list={lossStreaks} />
          </div>
          <p className="tnote">Regular-season games in a row, carried across seasons for the same owner. A tie ends a streak.</p>
        </Tab>
        <Tab id="advanced" intro="Deeper records: every owner against every other, the closest games, and how each manager runs their team." title="Advanced" sub={["close", "rivalries", "managers"]}>
          <SubTabs
            label="Advanced records"
            views={[
              { id: "rivalries", title: "Rivalries", note: "Every owner's record against every other owner. Tap a square for the games.", children: <RivalryGrid owners={people} games={pairGames} /> },
              { id: "close", title: "Close games", children: <><CloseGames owners={people} games={pairGames} /></> },
              { id: "managers", title: "Manager habits", children: <CareerManagers L={L} autos={autos} /> },
            ]}
          />
        </Tab>
      </PageTabs>
    </>
  );
}

const apPct = (s: { allPlayWins: number; allPlayLosses: number; allPlayTies: number }) => {
  const g = s.allPlayWins + s.allPlayLosses + s.allPlayTies;
  return g ? (s.allPlayWins + s.allPlayTies / 2) / g : 0;
};

function GameList({ L, list, value, vs, detail }: { L: League; list: Side[]; value: (s: Side) => string; vs?: boolean; detail?: (s: Side) => string | undefined }) {
  return (
    <div>
      <ol className="stack" style={{ listStyle: "none", padding: 0, margin: 0, gap: 8 }}>
        {list.map((s, i) => (
          <li key={`${s.season}-${s.week}-${s.clubId}`} style={{ display: "grid", gridTemplateColumns: "28px minmax(0,1fr) auto", gap: 10, alignItems: "center" }}>
            <span className="muted mono" style={{ fontSize: 13 }}>{i + 1}</span>
            <TeamWho L={L} season={s.season} clubId={s.clubId} size={28} sub={`${s.season} wk ${s.week}${s.isPlayoff ? " · playoffs" : ""}${vs ? ` · vs ${L.team(s.season, s.oppId)?.name}` : ""}`} />
            <span className="num" style={{ fontSize: 15 }}>{value(s)}</span>
            {detail?.(s) && <span className="tie-note" style={{ gridColumn: "2 / -1" }}>{detail(s)}</span>}
          </li>
        ))}
      </ol>
    </div>
  );
}

type SRow = { s: { year: number }; x: ReturnType<typeof standings>[number]; games: number };
function SeasonList({ L, rows, value }: { L: League; rows: SRow[]; value: (x: SRow["x"], games: number) => string }) {
  return (
    <div>
      <ol className="stack" style={{ listStyle: "none", padding: 0, margin: 0, gap: 8 }}>
        {rows.map((r, i) => (
          <li key={`${r.s.year}-${r.x.team.clubId}`} style={{ display: "grid", gridTemplateColumns: "28px minmax(0,1fr) auto", gap: 10, alignItems: "center" }}>
            <span className="muted mono" style={{ fontSize: 13 }}>{i + 1}</span>
            <TeamWho L={L} season={r.s.year} clubId={r.x.team.clubId} size={28} sub={`${r.s.year} · ${r.x.team.ownerName ?? ""}`} />
            <span className="num" style={{ fontSize: 14 }}>{value(r.x, r.games)}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function StreakList({ L, title, list }: { L: League; title: string; list: ReturnType<typeof streaks> }) {
  return (
    <div>
      <h3 className="subhead">{title}</h3>
      <ol className="stack" style={{ listStyle: "none", padding: 0, margin: 0, gap: 8 }}>
        {list.map((s, i) => (
          <li key={`${s.ownerId}-${s.from.season}-${s.from.week}`} style={{ display: "grid", gridTemplateColumns: "28px minmax(0,1fr) auto", gap: 10, alignItems: "center" }}>
            <span className="muted mono" style={{ fontSize: 13 }}>{i + 1}</span>
            <OwnerWho L={L} ownerId={s.ownerId} size={28} sub={`${s.from.season} wk ${s.from.week} to ${s.to.season} wk ${s.to.week}${s.active ? " · still going" : ""}`} />
            <span className="num" style={{ fontSize: 15 }}>{s.length}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
