import Link from "next/link";
import { TeamLogo, latestTeamName } from "@/components/site/TeamLogo";
import { getDb } from "@/db/client";
import { isConnected, league as leagueCfg } from "@/config/league";
import { getLeague } from "@/lib/site/model";
import { standings, finishLabel, playoffRounds } from "@/lib/site/derive";
import { pts, record, pct, dateLabel, plural, signedPts } from "@/lib/site/format";
import { seasonOdds } from "@/lib/site/odds";
import { featuredFirst, articleHref, TYPE_LABEL } from "@/lib/site/articles";
import { loadHoldings } from "@/lib/data/cached";
import { asStep, getHardwareLook, heldMark } from "@/lib/hardware/display";
import { HeldPoints } from "@/components/hardware/HeldPoints";
import { FlipMark } from "@/components/hardware/FlipMark";
import { BannerMark } from "@/components/hardware/BannerMark";
import { bannerFor } from "@/lib/hardware/banners";
import { Chip, EmptyState, Matchup, PageHead, Sec, TeamWho, Tile, Tiles } from "@/components/site/ui";
import { KeyGameCard } from "@/components/site/key-game";
import { ClinchTag } from "@/components/site/ui";
import { clinchLabel, seasonClinch } from "@/lib/site/clinch";
import { divisionLabel, hasDivisions } from "@/components/site/divisions";
import { LiveScores } from "@/components/site/live-scores";
import { liveScores } from "@/lib/site/live";

import { AwardRaces, NewlyEngraved } from "@/components/site/home-honours";
import { PhoneFold, SortTable } from "@/components/site/client";
import { getSeasonHonours } from "@/lib/hardware/honours-data";
import { Dot, FinalBy, FormStrip, SeasonRail, Status, Tide, playoffStops } from "@/components/site/moments";
import { TeamFileButton, TeamFiles } from "@/components/site/moments-client";
import { teamFile } from "@/components/site/team-file";
import { weeklyScores } from "@/lib/analytics/types";
import { Spark } from "@/components/site/ui";
import { honoursView } from "@/lib/hardware/honours-view";

export const dynamic = "force-dynamic";

export default async function Home() {
  const db = await getDb();
  const L = await getLeague();
  const cfg = leagueCfg();
  const s = L.current;
  if (!s) {
    return (
      <PageHead title={cfg.leagueName} lede="No verified seasons yet. Once the import checks a season against ESPN, it appears here.">
        <EmptyState title="Nothing to show yet">{isConnected() ? "Run the import from the admin pages, then check Data health." : "This site is new. An admin connects the ESPN league in Admin › League setup."}</EmptyState>
      </PageHead>
    );
  }
  const [arts, held, look, ls, honoursAll] = await Promise.all([featuredFirst(db, 4), loadHoldings(db), getHardwareLook(db), liveScores(db, L), getSeasonHonours(db)]);
  const race = honoursView(L, honoursAll.filter((x) => x.year === s.year))[0];

  const week = s.complete ? null : s.standingsThrough;
  const inRegular = !s.complete && s.decidedThrough < s.regularWeeks;
  const lastWeek = s.complete ? s.decidedThrough : s.decidedThrough;
  const games = L.gamesOf(s.year).filter((g) => g.matchupPeriod === lastWeek && g.awayClubId !== null);
  const table = standings(L, s.year);
  const odds = seasonOdds(L);
  const clinch = seasonClinch(L);
  const deadline = s.tradeDeadline && s.tradeDeadline.getTime() > Date.now() ? s.tradeDeadline : null;
  const watchWeek = odds?.keys.length ? Math.min(...odds.keys.map((k) => k.week)) : 0;
  const watchList = odds ? odds.keys.filter((k) => k.week === watchWeek && k.level) : [];
  const leaderPF = [...table].sort((a, b) => b.stats.pointsForCenti - a.stats.pointsForCenti)[0];
  const prev = L.seasons.find((x) => x.complete);
  const prevChamp = prev ? L.team(prev.year, prev.championClubId) : undefined;
  const newest = held.holdings.slice(0, 8);
  const today = new Date();
  // Weekly scores for the sparklines, scaled to the league's lowest and highest week this season.
  const weekly = weeklyScores(L.gamesOf(s.year), s.regularWeeks);
  const allWeekly = [...weekly.values()].flatMap((m) => [...m.values()]);
  const wLo = Math.min(...allWeekly), wHi = Math.max(...allWeekly);
  const weeksDone = [...weekly.keys()].sort((a, b) => a - b);
  const sparkOf = (club: number) => weeksDone.map((w) => weekly.get(w)?.get(club)).filter((v): v is number => v !== undefined).map((v) => (wHi === wLo ? 0.5 : (v - wLo) / (wHi - wLo)));
  const placeOf = (rank: number, club: number) => {
    const c = clinchLabel(clinch.get(club));
    if (s.complete) return null;
    if (c) return { kind: c.tone === "ok" ? ("pos" as const) : ("neg" as const), text: c.text };
    return rank <= s.playoffTeams ? { kind: "pos" as const, text: "In a playoff spot" } : { kind: "warn" as const, text: "Outside the spots" };
  };
  const files = Object.fromEntries(table.map((r) => {
    const pl = placeOf(r.rank, r.team.clubId);
    return [String(r.team.clubId), teamFile(L, s.year, r, odds?.odds.find((x) => x.clubId === r.team.clubId), pl ? `Seed ${r.rank} · ${pl.text}` : undefined)];
  }));

  return (
    <>
      <PageHead
        kicker={`${cfg.leagueName} · ${dateLabel(today, cfg.timezone)} · ${s.year} season`}
        title={s.complete ? `${s.year} final` : `Week ${week} in the books`}
        lede={
          s.complete
            ? `The ${s.year} season is over. ${prevChamp ? `${prevChamp.name} (${prevChamp.ownerName}) won the title.` : ""}`
            : inRegular
              ? `${plural(s.regularWeeks - s.decidedThrough, "regular-season week")} left, ${s.playoffTeams} playoff spots. Standings and chances below are through week ${s.decidedThrough}.`
              : `The playoffs are under way. Results below are through week ${s.decidedThrough}.`
        }
      >
        <SeasonRail s={s} on={lastWeek} href={(w) => `/seasons/${s.year}?week=${w}&tab=results`} playoffs={playoffStops(s, playoffRounds(L, s.year).map((r) => r.week), cfg.playoffRounds)} />
      </PageHead>

      <div className="home-tiles">
      <Tiles>
        {deadline && <Tile label="Trade deadline" variant="s" value={deadline.toLocaleDateString("en-US", { timeZone: cfg.timezone, weekday: "short", month: "short", day: "numeric" })} sub={`${Math.ceil((deadline.getTime() - Date.now()) / 86_400_000)} days left`} />}
        {leaderPF && <Tile label="Points leader" variant="s" value={leaderPF.team.name} sub={`${pts(leaderPF.stats.pointsForCenti)} points for`} />}
        {prevChamp && prev && <Tile hi label={`${prev.year} champion`} variant="s" value={prevChamp.name} sub={prevChamp.ownerName ?? ""} href={`/seasons/${prev.year}`} />}
      </Tiles>
      </div>


      {ls && <div id="live"><PhoneFold summary={`Week ${ls.week} live scores`}><LiveScores L={L} live={ls} /></PhoneFold></div>}

      {/* On phones the standings come first (CSS order), then last week's results. */}
      <div className="home-flow">
      <div className="home-results">
      <Sec id="scores" title={`Week ${lastWeek} results`} more={{ href: `/seasons/${s.year}?tab=results`, label: "Every week" }}>
        {games.length ? (
          <div className="grid" style={{ "--min": "300px" } as React.CSSProperties}>
            {games.map((g) => (
              <Matchup key={`${g.homeClubId}-${g.awayClubId}`} L={L} g={g} compact copy foot={<FinalBy g={g} />} />
            ))}
          </div>
        ) : (
          <EmptyState title="No results yet">The first week's scores appear once they're checked.</EmptyState>
        )}
      </Sec>

      {odds && watchList.length > 0 && (
        <PhoneFold summary={`Week ${watchWeek}: games to watch`}>
        <Sec id="games-to-watch" title={`Week ${watchWeek}: games to watch`} more={{ href: "/playoff-chances#key-games", label: "Every key game" }} note="The games that move the playoff race most, from the playoff chances simulation.">
          <div className="grid" style={{ "--min": "min(100%, 340px)" } as React.CSSProperties}>
            {watchList.map((k) => <KeyGameCard key={`${k.homeClubId}-${k.awayClubId}`} L={L} season={s.year} k={k} compact />)}
          </div>
        </Sec>
        </PhoneFold>
      )}

      </div>
      <div className={odds ? "home-standings" : "cols c21 home-standings"}>
        <Sec id="standings" className="home-stand" title="Standings" more={{ href: `/seasons/${s.year}`, label: "Full table" }} note={`Through week ${s.standingsThrough}. Top ${s.playoffTeams} make the playoffs (dashed line).${hasDivisions(s) ? " Division winners are seeded first." : ""}`}>
          <TeamFiles files={files}>
          <div className="tbl no-stack stand-x">
            <table style={{ "--tmin": "560px" } as React.CSSProperties}>
              <thead>
                <tr><th scope="col">#</th><th scope="col">Team</th>{hasDivisions(s) && <th scope="col" title="Division">Div</th>}<th scope="col" className="num">W-L</th><th scope="col" className="num">PF</th><th scope="col" title="Last five results, oldest first">Last 5</th><th scope="col" title="Each week's score this season; the gold dot is the latest">Weekly</th>{odds && <th scope="col" className="num" title="Chance of making the playoffs">Playoffs</th>}<th scope="col"><span className="sr">Open</span></th></tr>
              </thead>
              <tbody>
                {table.map((r, i) => {
                  const o = odds?.odds.find((x) => x.clubId === r.team.clubId);
                  const pl = placeOf(r.rank, r.team.clubId);
                  return (
                    <tr key={r.team.clubId} data-file={r.team.clubId} className={i === s.playoffTeams - 1 && !s.complete ? "cut" : undefined}>
                      <td className="rk">{r.rank}</td>
                      <td><TeamWho L={L} season={s.year} clubId={r.team.clubId} />{pl && <div style={{ marginTop: 4 }}><Status kind={pl.kind}>{pl.text}</Status></div>}</td>
                      {hasDivisions(s) && <td title={divisionLabel(s, r.team.divisionId)}>{divisionLabel(s, r.team.divisionId, true)}</td>}
                      <td className="num">{record(r.stats.wins, r.stats.losses, r.stats.ties)}</td>
                      <td className="num">{pts(r.stats.pointsForCenti)}</td>
                      <td className="fx"><FormStrip games={L.gamesOf(s.year)} clubId={r.team.clubId} through={s.standingsThrough} /></td>
                      <td className="fx"><Spark values={sparkOf(r.team.clubId)} label={`${r.team.name}'s weekly scores`} /></td>
                      {odds && <td className="num">{o ? <Tide p={o.playoffs} text={pct(o.playoffs, o.inEveryRun || o.outEveryRun)} label="Playoff chance" /> : "—"}</td>}
                      <td><TeamFileButton name={r.team.name} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {/* Phones: one compact row per team, standings and playoff chance together. */}
          <ol className="mstand" aria-label={`Standings and playoff chances through week ${s.standingsThrough}`}>
            {table.map((r, i) => {
              const o = odds?.odds.find((x) => x.clubId === r.team.clubId);
              const pl = placeOf(r.rank, r.team.clubId);
              return (
                <li key={r.team.clubId} data-file={r.team.clubId} className={i === s.playoffTeams - 1 && !s.complete ? "cut" : undefined}>
                  <span className="ms-rk">{r.rank}</span>
                  <Link className="ms-team" href={`/owners/${r.team.ownerId ?? ""}`}>
                    <TeamLogo L={L} name={r.team.name} size={32} />
                    <span>
                      <b>{r.team.name}</b>
                      <small>{pl && <><Dot kind={pl.kind} label={pl.text} /> </>}{L.owner(r.team.ownerId)?.name ?? r.team.ownerName}{hasDivisions(s) ? ` · ${divisionLabel(s, r.team.divisionId, true)}` : ""}</small>
                    </span>
                  </Link>
                  <span className="ms-rec">{record(r.stats.wins, r.stats.losses, r.stats.ties)}<small>{pts(r.stats.pointsForCenti)}</small></span>
                  {o ? <span className="ms-odds"><Tide p={o.playoffs} text={pct(o.playoffs, o.inEveryRun || o.outEveryRun)} label="Playoff chance" /></span> : <span className="ms-odds" />}
                  <span className="ms-x"><FormStrip games={L.gamesOf(s.year)} clubId={r.team.clubId} through={s.standingsThrough} />{pl && <span className="ms-pl">{pl.text}</span>}<TeamFileButton name={r.team.name} /></span>
                </li>
              );
            })}
          </ol>
          </TeamFiles>
          {odds && <p className="tnote mstand-note">The orb is the chance of making the playoffs, from 20,000 simulated finishes. Tap a team for its season. <Link href="/playoff-chances">Every team&rsquo;s chances</Link></p>}
        </Sec>

        {odds ? null : (
          <Sec id="champs" title={s.complete ? "How it ended" : "Playoff picture"}>
            {s.complete ? (
              <div className="stack">
                {L.teamsOf(s.year).filter((t) => (t.finalRank ?? 99) <= 3).sort((a, b) => a.finalRank! - b.finalRank!).map((t) => (
                  <div key={t.clubId} className="panel"><TeamWho L={L} season={s.year} clubId={t.clubId} sub={finishLabel(t, s)} /></div>
                ))}
              </div>
            ) : playoffRounds(L, s.year).length ? (
              <p className="muted">The bracket is on the <Link href={`/seasons/${s.year}?tab=playoffs`}>season page</Link>.</p>
            ) : (
              <EmptyState title="Chances start at week 8">Before then there isn't enough scoring to say much. The standings tell the story so far.</EmptyState>
            )}
          </Sec>
        )}
      </div>
      </div>

      {table.length > 0 && (
        <PhoneFold summary={`${s.year} points for and against`}>
          <Sec id="points" title={`${s.year} points for and against`} more={{ href: `/seasons/${s.year}`, label: "Full table" }} note={`Regular season through week ${s.standingsThrough}. Tap a column to sort.`}>
            <SortTable
              caption={`${s.year} points for and against`}
              initial="pf"
              minWidth={860}
              cols={[
                { key: "t", label: "Team", type: "text" },
                { key: "wl", label: "W-L", num: true },
                { key: "pf", label: "PF", num: true, title: "Points for" },
                { key: "pa", label: "PA", num: true, firstAsc: true, title: "Points against" },
                { key: "diff", label: "Diff", num: true, title: "Points for minus points against" },
                { key: "avg", label: "Avg", num: true, title: "Points a game" },
                { key: "hi", label: "High", num: true },
                { key: "lo", label: "Low", num: true },
                { key: "st", label: "Streak", type: "text", sortable: false },
              ]}
              rows={[...table].sort((a, b) => b.stats.pointsForCenti - a.stats.pointsForCenti).map((r) => {
                const diff = r.stats.pointsForCenti - r.stats.pointsAgainstCenti;
                return {
                  key: String(r.team.clubId),
                  values: [r.team.name, r.stats.wins + r.stats.ties / 2, r.stats.pointsForCenti, r.stats.pointsAgainstCenti, diff, r.stats.meanCenti, r.stats.highCenti, r.stats.lowCenti, r.streak],
                  cells: [
                    <TeamWho key="t" L={L} season={s.year} clubId={r.team.clubId} />,
                    record(r.stats.wins, r.stats.losses, r.stats.ties),
                    pts(r.stats.pointsForCenti),
                    pts(r.stats.pointsAgainstCenti),
                    <span key="d" className={diff > 0 ? "w" : diff < 0 ? "l" : ""}>{signedPts(diff)}</span>,
                    pts(r.stats.meanCenti),
                    pts(r.stats.highCenti),
                    pts(r.stats.lowCenti),
                    <span key="s" className={r.streak.startsWith("W") ? "w" : r.streak.startsWith("L") ? "l" : ""}>{r.streak}</span>,
                  ],
                };
              })}
            />
          </Sec>
        </PhoneFold>
      )}

      {race && !race.final && <PhoneFold summary={`${race.year} award races`}><AwardRaces L={L} h={race} /></PhoneFold>}
      <PhoneFold summary="Engraved on the Trophy case"><NewlyEngraved L={L} holdings={held.holdings} /></PhoneFold>

      <div id="more">
      <PhoneFold summary="More: latest articles and new hardware">
      <Sec id="articles" title="Latest articles" more={arts.length ? { href: "/articles", label: "All articles" } : undefined}>
        {arts.length ? (
          <div className="grid" style={{ "--min": "260px" } as React.CSSProperties}>
            {arts.map((a) => (
              <Link key={a.id} className="panel card story" href={articleHref(a)}>
                <p className="kicker">{TYPE_LABEL[a.type] ?? a.type}{a.week ? ` · Week ${a.week}` : ""}</p>
                <h3>{a.title}</h3>
                {a.dek && <p>{a.dek}</p>}
                <p className="byline">{dateLabel(a.date, cfg.timezone)} <span className="tag ok">Fact-checked</span></p>
              </Link>
            ))}
          </div>
        ) : (
          <EmptyState title="No articles yet">Weekly recaps, power rankings and previews publish on a schedule once the article writer is switched on. Every one is fact-checked against the data first.</EmptyState>
        )}
      </Sec>

      <Sec id="hardware" title="New hardware" more={{ href: "/hardware", label: "The catalog" }} note="Awarded automatically from verified results. Trophies are permanent.">
        {newest.length ? (
          <div className="shelf" style={{ "--w": "110px" } as React.CSSProperties}>
            {newest.map((h) => {
              const t = L.team(h.season, h.clubId);
              const banner = bannerFor(L, h, held.holdings, look.bannerColors);
              return (
                <figure key={h.id} className="hw">
                  {banner ? <BannerMark banner={banner} width={86} /> : <FlipMark {...heldMark(look, h.award, { points: h.points, step: asStep(h.step), width: 110 })} />}
                  <figcaption>
                    <b>{h.award.name}</b>
                    <span>{t?.name ?? L.owner(h.ownerId)?.name} · {h.week ? `${h.season} wk ${h.week}` : h.season}</span>
                    <HeldPoints look={look} points={h.points} />
                  </figcaption>
                </figure>
              );
            })}
          </div>
        ) : (
          <EmptyState title="No hardware awarded yet">Trophies appear here as soon as the award rules run on verified results.</EmptyState>
        )}
      </Sec>
      </PhoneFold>
      </div>
    </>
  );
}
