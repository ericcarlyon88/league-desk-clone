import Link from "next/link";
import { PageTabs } from "@/components/site/page-tabs";
import { notFound } from "next/navigation";
import { getDb } from "@/db/client";
import { draftValue } from "@/lib/analytics/draft";
import { lineupEfficiency } from "@/lib/analytics/lineup-efficiency";
import { lineupsOf, loadSeason, namedLineupsOf, picksOf, transactionsOf } from "@/lib/data/league";
import { getLeague, type League, type SeasonInfo } from "@/lib/site/model";
import { finishLabel, playoffRounds, standings, weekScores } from "@/lib/site/derive";
import { milli, ordinal, pts, record } from "@/lib/site/format";
import { loadHoldings } from "@/lib/hardware/holdings";
import { asTier, heldState, pointsLabel, publicDescription } from "@/lib/hardware";
import { getHardwareStyle, getShowHardwarePoints } from "@/lib/settings";
import { FlipMark } from "@/components/hardware/FlipMark";
import { shortRule } from "@/lib/hardware/short-rules";
import { BannerRafters } from "@/components/hardware/BannerRafters";
import { bannerFor, isBannerAward } from "@/lib/hardware/banners";
import { SortTable, Tab } from "@/components/site/client";
import { ClinchTag, EmptyState, Matchup, Notice, PageHead, Sec, TeamWho, Tile, Tiles } from "@/components/site/ui";
import { clinchLabel, seasonClinch } from "@/lib/site/clinch";
import { DivisionStandings, divisionLabel, hasDivisions } from "@/components/site/divisions";
import type { Game } from "@/lib/analytics/types";

import { getSeasonHonours } from "@/lib/hardware/honours-data";
import { honoursView } from "@/lib/hardware/honours-view";
import { SeasonHonours } from "@/components/hardware/SeasonHonours";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ year: string }> }) {
  return { title: `${(await params).year} season` };
}

export default async function SeasonPage({ params, searchParams }: { params: Promise<{ year: string }>; searchParams: Promise<{ week?: string; tab?: string }> }) {
  const year = Number((await params).year);
  const L = await getLeague();
  const s = L.season(year);
  if (!Number.isInteger(year) || !s) notFound();
  const db = await getDb();
  const { slotCounts } = await loadSeason(db, year);
  const [held, style, showPts, moves, honoursAll] = await Promise.all([loadHoldings(db), getHardwareStyle(db), getShowHardwarePoints(db), transactionsOf(db, year), getSeasonHonours(db)]);
  const yearHonours = honoursView(L, honoursAll.filter((h) => h.year === year));
  const star = honoursAll.find((h) => h.year === year)?.players?.weekStars;

  const rows = standings(L, year);
  const games = L.gamesOf(year).filter((g) => g.awayClubId !== null);
  const weeks = [...new Set(games.map((g) => g.matchupPeriod))].sort((a, b) => a - b);
  const sq = await searchParams;
  const wq = Number(sq.week);
  const week = weeks.includes(wq) ? wq : (weeks[weeks.length - 1] ?? 1);
  const weekGames = games.filter((g) => g.matchupPeriod === week);
  const weekLines = s.lineupCoverage === "none" ? [] : await namedLineupsOf(db, year, week);
  const incompleteGames = games.filter((g) => g.homeLineupComplete === false || g.awayLineupComplete === false);
  const incompleteWeeks = new Set(incompleteGames.map((g) => g.matchupPeriod));

  // Lineup efficiency (needs bench data) and draft value (needs complete lineups).
  const fullData = s.lineupCoverage === "full";
  const lineups = s.lineupCoverage === "none" ? [] : await lineupsOf(db, year);
  const bench = new Map<number, { loss: number; actual: number; optimal: number; perfect: number }>();
  if (fullData) {
    for (const e of lineupEfficiency(lineups.filter((l) => l.scoringPeriod <= s.standingsThrough), slotCounts)) {
      const b = bench.get(e.clubId) ?? { loss: 0, actual: 0, optimal: 0, perfect: 0 };
      b.loss += e.benchLossCenti;
      b.actual += e.actualCenti;
      b.optimal += e.optimalCenti;
      if (e.benchLossCenti === 0) b.perfect++;
      bench.set(e.clubId, b);
    }
  }
  const incompleteClubs = new Set<number>();
  for (const g of incompleteGames) {
    if (g.homeLineupComplete === false) incompleteClubs.add(g.homeClubId);
    if (g.awayLineupComplete === false && g.awayClubId !== null) incompleteClubs.add(g.awayClubId);
  }
  const picks = s.lineupCoverage === "none" ? [] : await picksOf(db, year);
  const values = draftValue(picks, lineups, s.standingsThrough, incompleteClubs);
  const pickInfo = new Map(picks.map((p) => [p.overallPick, p]));
  const known = values.filter((v) => v.surplus !== null);

  const by = (rank: number) => L.teamsOf(year).find((t) => t.finalRank === rank);
  const seed1 = rows.find((r) => r.team.playoffSeed === 1);
  const pf = [...rows].sort((a, b) => b.stats.pointsForCenti - a.stats.pointsForCenti)[0];
  const allSides = games.flatMap((g) => [{ c: g.homeClubId, v: g.homePointsCenti, w: g.matchupPeriod }, { c: g.awayClubId!, v: g.awayPointsCenti, w: g.matchupPeriod }]);
  const high = allSides.sort((a, b) => b.v - a.v)[0];
  const idx = L.seasons.findIndex((x) => x.year === year);
  const newer = L.seasons[idx - 1]?.year;
  const older = L.seasons[idx + 1]?.year;
  const seasonBanners = held.holdings
    .filter((h) => h.season === year && isBannerAward(h.awardId))
    .sort((a, b) => (a.awardId === "champion-banner" ? -1 : b.awardId === "champion-banner" ? 1 : a.awardId.localeCompare(b.awardId)))
    .flatMap((h) => {
      const b = bannerFor(L, h, held.holdings);
      return b ? [{ key: `${h.awardId}-${h.clubId}`, banner: b }] : [];
    });
  const seasonGrants = held.holdings.filter((h) => h.season === year && !isBannerAward(h.awardId));

  return (
    <>
      <PageHead
        crumbs={[{ href: "/seasons", label: "Seasons" }, { href: `/seasons/${year}`, label: String(year) }]}
        kicker={`Season ${year} · ${s.teamCount} teams · ${s.regularWeeks}-week regular season`}
        title={`The ${year} season`}
      >
        <div className="yearnav">
          {older ? <Link className="btn" href={`/seasons/${older}`}>← {older}</Link> : null}
          {newer ? <Link className="btn" href={`/seasons/${newer}`}>{newer} →</Link> : null}
          <span className="tag ok">Verified · matches ESPN</span>
          {incompleteWeeks.size > 0 && <span className="tag warn">{incompleteWeeks.size} weeks have an incomplete lineup</span>}
          {!s.complete && <span className="tag live">In progress · through week {s.decidedThrough}</span>}
        </div>
      </PageHead>

      <Tiles>
        {s.complete && <Tile hi label="Champion" variant="s" value={L.team(year, s.championClubId)?.name ?? "—"} sub={L.team(year, s.championClubId)?.ownerName ?? ""} />}
        {s.complete && by(2) && <Tile label="Runner-up" variant="s" value={by(2)!.name} sub={by(2)!.ownerName ?? ""} />}
        {seed1 && <Tile label={s.complete ? "#1 seed" : "Leader"} variant="s" value={seed1.team.name} sub={`${record(seed1.stats.wins, seed1.stats.losses, seed1.stats.ties)} regular season`} />}
        {pf && <Tile label={s.complete ? "Points title" : "Most points"} variant="m" value={pts(pf.stats.pointsForCenti)} sub={pf.team.name} />}
        {high && <Tile label="High game" variant="m" value={pts(high.v)} sub={`${L.team(year, high.c)?.name} · week ${high.w}`} />}
        {s.complete && by(s.teamCount) && <Tile label="Sacko" variant="s" value={by(s.teamCount)!.name} sub={by(s.teamCount)!.ownerName ?? ""} />}
      </Tiles>

      <PageTabs label={`${year} season`} tab={sq.tab}>
        <Tab id="standings" intro="The table as it stands (or finished). The dashed line is the playoff cut." title="Standings">
          <StandingsTable L={L} s={s} rows={rows} bench={bench} fullData={fullData} />
          {hasDivisions(s) && (
            <>
              <h2 className="subhead" id="divisions">Division standings</h2>
              <DivisionStandings L={L} s={s} rows={rows} />
              <p className="tnote">Each division in ESPN&rsquo;s seed order. ESPN seeds every division winner ahead of the other playoff teams. Div: record against the rest of the division. GB: games behind the division leader.</p>
            </>
          )}
        </Tab>
        <Tab id="results" intro="Every game, one week at a time. Pick a week; each team&rsquo;s top scorer is shown." title="Results">
          <nav className="chips" aria-label="Pick a week">
            {weeks.map((w) => (
              <Link key={w} href={`/seasons/${year}?week=${w}&tab=results`} aria-current={w === week ? "page" : undefined} scroll={false}>
                {games.find((g) => g.matchupPeriod === w)?.isPlayoff ? `P${w}` : `Wk ${w}`}
              </Link>
            ))}
          </nav>
          <h3 className="subhead">Week {week}{weekGames[0]?.isPlayoff ? " · playoffs" : ""}</h3>
          <div className="grid" style={{ "--min": "300px" } as React.CSSProperties}>
            {weekGames.map((g) => (
              <Matchup
                key={`${g.homeClubId}-${g.awayClubId}`}
                L={L}
                g={g}
                topLine={(club) => <TopScorer lines={weekLines} clubId={club} />}
                foot={<><span>{tierLabel(g)}</span><span>by {pts(Math.abs(g.homePointsCenti - g.awayPointsCenti))}</span></>}
              />
            ))}
          </div>
          {(() => {
            const w = star?.find((x) => x.week === week);
            return w ? (
              <p className="tnote potw-line">
                <b>Player of the week:</b> <Link href={`/players/${w.playerId}`}>{w.name}</Link> ({w.position}, {L.owner(L.team(year, w.clubId)?.ownerId)?.name ?? L.team(year, w.clubId)?.name}), {pts(w.pts)} pts, +{w.wa.toFixed(2)} wins added{w.swing ? ", turned a loss into a win" : ""}.
              </p>
            ) : null;
          })()}
          <WeekNotes L={L} year={year} week={week} games={weekGames} />
        </Tab>
        <Tab id="playoffs" intro="The playoff bracket, round by round." title="Playoffs">
          <Bracket L={L} year={year} />
        </Tab>
        {yearHonours.length > 0 && (
          <Tab id="honours" intro="This season&rsquo;s Season MVP, Manager of the Year and All-League teams." title="Honours">
            <SeasonHonours years={yearHonours} />
          </Tab>
        )}
        <Tab id="awards" intro="Banners and every trophy given out this season." title="Awards">
          {seasonBanners.length > 0 && (
            <div style={{ marginBottom: 28 }}>
              <h3 className="subhead" style={{ marginTop: 0 }}>Banners</h3>
              <BannerRafters banners={seasonBanners} width={150} />
            </div>
          )}
          {seasonGrants.length ? (
            <div className="shelf" style={{ "--w": "120px" } as React.CSSProperties}>
              {groupGrants(seasonGrants).map(({ h, holders }) => (
                <figure key={h.awardId + (h.step ?? "")} className="hw">
                  {holders.length > 1 && <span className="ct">×{holders.length}</span>}
                  <FlipMark style={style} award={{ id: h.award.id, name: h.award.name, tier: asTier(h.award.tier), pts: showPts ? pointsLabel(h.points) : "" }} step={(h.step as "bronze" | "silver" | "gold" | null) ?? null} state={heldState(h.award.status)} width={120} back={{ title: h.award.name, rule: shortRule(h.award) }} />
                  <figcaption>
                    <b>{h.award.name}</b>
                    <span>{holders.slice(0, 4).map((x) => L.team(year, x.clubId)?.name ?? "").join(", ")}{holders.length > 4 ? ` +${holders.length - 4}` : ""}</span>
                    {showPts && <span className={h.points < 0 ? "pts neg" : "pts"}>{pointsLabel(h.points)} each</span>}
                  </figcaption>
                </figure>
              ))}
            </div>
          ) : (
            <EmptyState title="No awards for this season yet">Awards appear when the award rules run on this season&rsquo;s verified results.</EmptyState>
          )}
        </Tab>
        <Tab id="draft" intro="The draft, round by round: who each team took and how each pick scored." title="Draft">
          {known.length ? (
            <div className="cols c2">
              {([["Draft steals", [...known].sort((a, b) => b.surplus! - a.surplus!).slice(0, 8)], ["Early-round busts", [...known].filter((v) => v.round <= 3).sort((a, b) => a.surplus! - b.surplus!).slice(0, 8)]] as const).map(([title, list]) => (
                <div key={title}>
                  <h3 className="subhead">{title}</h3>
                  <div className="tbl">
                    <table style={{ "--tmin": "420px" } as React.CSSProperties}>
                      <thead><tr><th className="num">Pick</th><th>Player</th><th>Team</th><th className="num">Started pts</th></tr></thead>
                      <tbody>
                        {list.map((v) => (
                          <tr key={v.overallPick}>
                            <td className="num">{v.overallPick}</td>
                            <td>{pickInfo.get(v.overallPick)?.playerName} <span className="muted">{pickInfo.get(v.overallPick)?.position}</span></td>
                            <td>{L.team(year, v.clubId)?.name}</td>
                            <td className="num">{pts(v.startedPointsCenti!)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
              <p className="tnote" style={{ gridColumn: "1 / -1" }}>Started pts: regular-season points the player scored in the drafting team&rsquo;s starting lineup. Steals beat their draft slot by the most places; busts are first-to-third-round picks that fell furthest short.{incompleteClubs.size ? " Teams with an incomplete lineup in any week are left out." : ""}</p>
            </div>
          ) : (
            <EmptyState title="No draft data">ESPN has no draft and player data for this season, or every team has a week with an incomplete lineup.</EmptyState>
          )}
        </Tab>
        <Tab id="moves" intro="Every add, drop and trade this season." title="Moves">
          <Moves L={L} year={year} moves={moves} />
        </Tab>
      </PageTabs>
    </>
  );
}

function tierLabel(g: Game) {
  if (!g.isPlayoff) return `Week ${g.matchupPeriod}`;
  if (g.playoffTier === "WINNERS_BRACKET") return "Playoffs";
  if (g.playoffTier === "WINNERS_CONSOLATION_LADDER") return "Placement game";
  return "Consolation";
}

type Line = Awaited<ReturnType<typeof namedLineupsOf>>[number];
function TopScorer({ lines, clubId }: { lines: Line[]; clubId: number }) {
  const best = lines.filter((l) => l.clubId === clubId && l.started).sort((a, b) => b.pointsCenti - a.pointsCenti)[0];
  if (!best) return null;
  return <div className="top">Top scorer: {best.slot} {best.name} · {pts(best.pointsCenti)}</div>;
}

function WeekNotes({ L, year, week, games }: { L: League; year: number; week: number; games: Game[] }) {
  const sc = weekScores(games, week);
  if (!sc.length || games[0]?.isPlayoff) return null;
  const hi = sc[0]!, lo = sc[sc.length - 1]!;
  const close = [...games].sort((a, b) => Math.abs(a.homePointsCenti - a.awayPointsCenti) - Math.abs(b.homePointsCenti - b.awayPointsCenti))[0]!;
  return (
    <ul className="rules">
      <li><span><b>High score:</b> {L.team(year, hi.clubId)?.name}, {pts(hi.centi)}.</span></li>
      <li><span><b>Low score:</b> {L.team(year, lo.clubId)?.name}, {pts(lo.centi)}.</span></li>
      <li><span><b>Closest game:</b> decided by {pts(Math.abs(close.homePointsCenti - close.awayPointsCenti))}.</span></li>
    </ul>
  );
}

function StandingsTable({ L, s, rows, bench, fullData }: { L: League; s: SeasonInfo; rows: ReturnType<typeof standings>; bench: Map<number, { loss: number; actual: number; optimal: number; perfect: number }>; fullData: boolean }) {
  const cols = [
    { key: "rk", label: "#", num: true, firstAsc: true },
    { key: "team", label: "Team", type: "text" as const },
    ...(hasDivisions(s) ? [{ key: "div", label: "Div", type: "text" as const, title: "Division" }] : []),
    { key: "wl", label: "W-L", num: true },
    { key: "pf", label: "PF", num: true },
    { key: "pa", label: "PA", num: true, firstAsc: true },
    { key: "ap", label: "All-play", num: true, title: "Record if you played every team every week" },
    { key: "xw", label: "Exp. W", num: true, title: "Wins an average schedule would give" },
    { key: "luck", label: "Luck", num: true, title: "Wins minus expected wins" },
    { key: "avg", label: "Avg", num: true },
    { key: "hi", label: "High", num: true },
    { key: "lo", label: "Low", num: true },
    { key: "sw", label: "Swing", num: true, firstAsc: true, title: "Standard deviation of weekly scores" },
    ...(fullData ? [{ key: "eff", label: "Lineup eff.", num: true, title: "Starters' points ÷ best possible lineup" }, { key: "bl", label: "Bench pts lost", num: true, firstAsc: true }] : []),
    { key: "fin", label: s.complete ? "Finish" : "Streak", num: !s.complete },
  ];
  return (
    <>
      <SortTable
        caption={`${s.year} standings`}
        cols={cols}
        initial="rk"
        dir="asc"
        minWidth={(fullData ? 1260 : 1080) + (hasDivisions(s) ? 70 : 0)}
        views={[
          { id: "std", label: "Standings", keys: ["rk", "team", "div", "wl", "pf", "pa", "avg", "fin"], minWidth: 780 },
          { id: "adv", label: "Advanced", keys: ["rk", "team", "ap", "xw", "luck", "hi", "lo", "sw", "eff", "bl"], minWidth: fullData ? 1040 : 880 },
        ]}
        cutAfter={s.playoffTeams}
        rows={rows.map((r) => {
          const b = bench.get(r.team.clubId);
          const eff = b && b.optimal ? b.actual / b.optimal : null;
          return {
            key: String(r.team.clubId),
            values: [r.rank, r.team.name, ...(hasDivisions(s) ? [divisionLabel(s, r.team.divisionId)] : []), r.stats.wins + r.stats.ties / 2, r.stats.pointsForCenti, r.stats.pointsAgainstCenti, r.stats.allPlayWins + r.stats.allPlayTies / 2, r.stats.expectedWinsMilli, r.stats.luckMilli, r.stats.meanCenti, r.stats.highCenti, r.stats.lowCenti, r.stats.stdevCenti, ...(fullData ? [eff, b?.loss ?? null] : []), s.complete ? (r.team.finalRank ?? 99) : r.streak],
            cells: [
              <span key="rk" style={{ font: "800 22px/1 var(--display)" }}>{r.rank}</span>,
              <span key="t"><TeamWho L={L} season={s.year} clubId={r.team.clubId} />{!s.complete && <ClinchTag label={clinchLabel(seasonClinch(L).get(r.team.clubId))} />}</span>,
              ...(hasDivisions(s) ? [divisionLabel(s, r.team.divisionId)] : []),
              record(r.stats.wins, r.stats.losses, r.stats.ties),
              pts(r.stats.pointsForCenti),
              pts(r.stats.pointsAgainstCenti),
              record(r.stats.allPlayWins, r.stats.allPlayLosses, r.stats.allPlayTies),
              milli(r.stats.expectedWinsMilli),
              <span key="lk" className={r.stats.luckMilli > 0 ? "w" : r.stats.luckMilli < 0 ? "l" : ""}>{milli(r.stats.luckMilli, true)}</span>,
              pts(r.stats.meanCenti),
              pts(r.stats.highCenti),
              pts(r.stats.lowCenti),
              pts(r.stats.stdevCenti),
              ...(fullData ? [eff === null ? "—" : `${(eff * 100).toFixed(1)}%`, b ? pts(b.loss) : "—"] : []),
              s.complete ? finishLabel(r.team, s) === "Champion" ? <span key="f" className="tag gold">Champion</span> : finishLabel(r.team, s) === "Sacko" ? <span key="f" className="tag bad">Sacko</span> : finishLabel(r.team, s) : <span key="f" className={r.streak.startsWith("W") ? "w" : r.streak.startsWith("L") ? "l" : ""}>{r.streak}</span>,
            ],
          };
        })}
      />
      <p className="tnote">
        Ranked by ESPN&rsquo;s seed. The top {s.playoffTeams} make the playoffs (dashed line).{hasDivisions(s) ? " Division winners are seeded first; everyone else" : " Teams"} rank by record, with ties broken by total points, the league&rsquo;s ESPN setting. All-play: your record if you&rsquo;d played every team every week. Exp. W: the wins an average schedule gives. Luck: actual wins minus expected. Swing: how much weekly scores vary.
        {fullData && " Lineup eff.: your starters' points as a share of the best legal lineup from your roster."}
        {s.lineupCoverage === "partial" && " ESPN's history is missing some players this season, so player-based stats aren't shown."}
      </p>
    </>
  );
}

function Bracket({ L, year }: { L: League; year: number }) {
  const rounds = playoffRounds(L, year);
  const cons = playoffRounds(L, year, "CONSOLATION");
  if (!rounds.length) return <EmptyState title="Playoffs haven't started">The bracket fills in as playoff weeks are verified.</EmptyState>;
  const seed = (c: number | null) => (c == null ? "" : (L.team(year, c)?.playoffSeed ?? ""));
  const box = (g: Game, final: boolean) => {
    const sides: [number | null, number, string][] = [[g.homeClubId, g.homePointsCenti, "home"], [g.awayClubId, g.awayPointsCenti, "away"]];
    return (
      <div key={`${g.matchupPeriod}-${g.homeClubId}`} className={final ? "bk final" : "bk"}>
        {sides.map(([c, sc, side]) =>
          c == null ? (
            <div key={side}><em /><span className="nm muted" style={{ textTransform: "none", fontWeight: 400, fontStyle: "italic" }}>Bye</span><span /></div>
          ) : (
            <div key={side} className={g.awayClubId !== null && g.winner !== side ? "lost" : undefined}>
              <em>{seed(c)}</em>
              <span className="nm">{L.team(year, c)?.name}</span>
              <span className="s">{g.awayClubId === null ? "" : pts(sc)}</span>
            </div>
          ),
        )}
      </div>
    );
  };
  return (
    <>
      <div className="bracket" tabIndex={0} role="region" aria-label={`${year} playoff bracket`}>
        <div className="rounds">
          {rounds.map((r, i) => (
            <div key={r.week} className="col">
              <h4>{r.label} · week {r.week}</h4>
              {r.games.map((g) => box(g, i === rounds.length - 1 && g.awayClubId !== null))}
            </div>
          ))}
        </div>
      </div>
      <p className="tnote">Seeds beside each name. The winners bracket is fixed: no reseeding.</p>
      {cons.length > 0 && (
        <Sec title="Placement and consolation games">
          <div className="grid" style={{ "--min": "280px" } as React.CSSProperties}>
            {cons.flatMap((r) => r.games.filter((g) => g.awayClubId !== null)).map((g) => (
              <Matchup key={`${g.matchupPeriod}-${g.homeClubId}`} L={L} g={g} compact foot={<><span>{tierLabel(g)}</span><span>Week {g.matchupPeriod}</span></>} />
            ))}
          </div>
          <p className="tnote">Final places, including the Sacko, are ESPN&rsquo;s own final ranks: {L.teamsOf(year).filter((t) => t.finalRank).sort((a, b) => a.finalRank! - b.finalRank!).map((t) => `${ordinal(t.finalRank!)} ${t.name}`).join(", ")}.</p>
        </Sec>
      )}
    </>
  );
}

function groupGrants<T extends { awardId: string; step: string | null; clubId: number; award: { sortOrder: number } }>(list: T[]) {
  const m = new Map<string, { h: T; holders: T[] }>();
  for (const g of list) {
    const k = `${g.awardId}:${g.step ?? ""}`;
    const e = m.get(k) ?? { h: g, holders: [] };
    e.holders.push(g);
    m.set(k, e);
  }
  return [...m.values()].sort((a, b) => a.h.award.sortOrder - b.h.award.sortOrder);
}

function Moves({ L, year, moves }: { L: League; year: number; moves: Awaited<ReturnType<typeof transactionsOf>> }) {
  if (!moves) return <EmptyState title="Moves aren't available for this season">ESPN&rsquo;s transaction history for this season doesn&rsquo;t match its own per-team counts, so the site doesn&rsquo;t show a list that might be incomplete. Seasons from 2018 on have it.</EmptyState>;
  const per = new Map<number, { adds: number; drops: number; trades: Set<string>; faab: number }>();
  const get = (c: number) => per.get(c) ?? (per.set(c, { adds: 0, drops: 0, trades: new Set(), faab: 0 }), per.get(c)!);
  for (const t of moves) {
    for (const i of t.items) {
      if (i.action === "add" && i.toClubId != null) get(i.toClubId).adds++;
      if (i.action === "drop" && i.fromClubId != null) get(i.fromClubId).drops++;
      if (i.action === "trade") {
        if (i.fromClubId != null) get(i.fromClubId).trades.add(t.id);
        if (i.toClubId != null) get(i.toClubId).trades.add(t.id);
      }
    }
    if (t.bidAmount && t.clubId != null) get(t.clubId).faab += t.bidAmount;
  }
  const trades = moves.filter((t) => t.items.some((i) => i.action === "trade"));
  return (
    <>
      <div className="tbl">
        <table style={{ "--tmin": "520px" } as React.CSSProperties}>
          <thead><tr><th>Team</th><th className="num">Adds</th><th className="num">Drops</th><th className="num">Trades</th><th className="num">FAAB spent</th></tr></thead>
          <tbody>
            {L.teamsOf(year).sort((a, b) => (get(b.clubId).adds - get(a.clubId).adds)).map((t) => (
              <tr key={t.clubId}>
                <td><TeamWho L={L} season={year} clubId={t.clubId} /></td>
                <td className="num">{get(t.clubId).adds}</td>
                <td className="num">{get(t.clubId).drops}</td>
                <td className="num">{get(t.clubId).trades.size}</td>
                <td className="num">${get(t.clubId).faab}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="tnote">Completed moves only, checked against ESPN&rsquo;s per-team counts. A trade counts once for each team in it.</p>
      {trades.length > 0 && (
        <Sec title={`Trades (${trades.length})`}>
          <div className="grid" style={{ "--min": "300px" } as React.CSSProperties}>
            {trades.map((t) => {
              const clubs = [...new Set(t.items.flatMap((i) => [i.fromClubId, i.toClubId]).filter((x): x is number => x != null))];
              return (
                <div key={t.id} className="panel">
                  <p className="kicker">{t.scoringPeriod ? `Week ${t.scoringPeriod}` : "Trade"}</p>
                  {clubs.map((c) => (
                    <p key={c} style={{ marginTop: 6 }}>
                      <b>{L.team(year, c)?.name}</b> got{" "}
                      {t.items.filter((i) => i.toClubId === c && i.action === "trade").map((i) => i.playerName ?? "a player").join(", ") || "nothing listed"}
                    </p>
                  ))}
                </div>
              );
            })}
          </div>
        </Sec>
      )}
      {trades.length === 0 && <Notice>No trades were completed this season.</Notice>}
    </>
  );
}
