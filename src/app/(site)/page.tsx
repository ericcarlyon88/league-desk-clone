import Link from "next/link";
import { TeamLogo, latestTeamName } from "@/components/site/TeamLogo";
import { getDb } from "@/db/client";
import { league as leagueCfg } from "@/config/league";
import { getLeague } from "@/lib/site/model";
import { standings, weekScores, finishLabel, playoffRounds } from "@/lib/site/derive";
import { pts, record, pct, dateLabel, plural } from "@/lib/site/format";
import { seasonOdds } from "@/lib/site/odds";
import { publishedArticles, articleHref, TYPE_LABEL } from "@/lib/site/articles";
import { loadHoldings } from "@/lib/hardware/holdings";
import { getHardwareStyle, getShowHardwarePoints } from "@/lib/settings";
import { FlipMark } from "@/components/hardware/FlipMark";
import { shortRule } from "@/lib/hardware/short-rules";
import { BannerMark } from "@/components/hardware/BannerMark";
import { bannerFor } from "@/lib/hardware/banners";
import { asTier, heldState, pointsLabel, publicDescription } from "@/lib/hardware";
import { Chip, EmptyState, Matchup, Notice, PageHead, Sec, TeamWho, Tile, Tiles } from "@/components/site/ui";
import { KeyGameCard } from "@/components/site/key-game";
import { ClinchTag } from "@/components/site/ui";
import { clinchLabel, seasonClinch } from "@/lib/site/clinch";
import { divisionLabel, hasDivisions } from "@/components/site/divisions";
import { LiveScores } from "@/components/site/live-scores";
import { liveScores } from "@/lib/site/live";

import { AwardRaces, NewlyEngraved } from "@/components/site/home-honours";
import { PhoneFold } from "@/components/site/client";
import { getSeasonHonours } from "@/lib/hardware/honours-data";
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
        <EmptyState title="Nothing to show yet">Run the import from the admin pages, then check Data health.</EmptyState>
      </PageHead>
    );
  }
  const [arts, held, style, showPts, ls, honoursAll] = await Promise.all([publishedArticles(db, { limit: 4 }), loadHoldings(db), getHardwareStyle(db), getShowHardwarePoints(db), liveScores(db, L), getSeasonHonours(db)]);
  const race = honoursView(L, honoursAll.filter((x) => x.year === s.year))[0];

  const week = s.complete ? null : s.standingsThrough;
  const inRegular = !s.complete && s.decidedThrough < s.regularWeeks;
  const lastWeek = s.complete ? s.decidedThrough : s.decidedThrough;
  const games = L.gamesOf(s.year).filter((g) => g.matchupPeriod === lastWeek && g.awayClubId !== null);
  const scores = weekScores(games, lastWeek);
  const high = scores[0];
  const table = standings(L, s.year);
  const odds = seasonOdds(L);
  const clinch = seasonClinch(L);
  const deadline = s.tradeDeadline && s.tradeDeadline.getTime() > Date.now() ? s.tradeDeadline : null;
  const watchWeek = odds?.keys.length ? Math.min(...odds.keys.map((k) => k.week)) : 0;
  const watchList = odds ? odds.keys.filter((k) => k.week === watchWeek && k.level) : [];
  const nextWeek = s.decidedThrough + 1;
  const upcoming = L.schedule.filter((g) => g.season === s.year && g.matchupPeriod === nextWeek);
  const leaderPF = [...table].sort((a, b) => b.stats.pointsForCenti - a.stats.pointsForCenti)[0];
  const prev = L.seasons.find((x) => x.complete);
  const prevChamp = prev ? L.team(prev.year, prev.championClubId) : undefined;
  const newest = held.holdings.slice(0, 8);
  const today = new Date();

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
        {!s.complete && upcoming.length > 0 && (
          <Notice label="Week">
            Week {nextWeek} is being played. {ls ? "Live scores below update after each set of NFL games; they" : "Its scores"} count in the standings once ESPN finalises the week and the site checks it.
          </Notice>
        )}
      </PageHead>

      <div className="home-tiles">
      <Tiles>
        {high && (
          <Tile label={`Week ${lastWeek} high`} variant="m" value={pts(high.centi)} sub={L.team(s.year, high.clubId)?.name} />
        )}
        {deadline && <Tile label="Trade deadline" variant="s" value={deadline.toLocaleDateString("en-US", { timeZone: cfg.timezone, weekday: "short", month: "short", day: "numeric" })} sub={`${Math.ceil((deadline.getTime() - Date.now()) / 86_400_000)} days left`} />}
        {inRegular && <Tile label="Playoff spots" value={s.playoffTeams} sub={`${plural(s.regularWeeks - s.decidedThrough, "week")} to play`} />}
        {leaderPF && <Tile label="Points leader" variant="s" value={leaderPF.team.name} sub={`${pts(leaderPF.stats.pointsForCenti)} points for`} />}
        {prevChamp && prev && <Tile hi label={`${prev.year} champion`} variant="s" value={prevChamp.name} sub={prevChamp.ownerName ?? ""} href={`/seasons/${prev.year}`} />}
      </Tiles>
      </div>


      {ls && <div id="live"><PhoneFold summary={`Week ${ls.week} live scores`}><LiveScores L={L} live={ls} /></PhoneFold></div>}

      {/* On phones the standings come first (CSS order), then last week's results. */}
      <div className="home-flow">
      <div className="home-results">
      <PhoneFold summary={`Week ${lastWeek} results`}>
      <Sec id="scores" title={`Week ${lastWeek} results`} more={{ href: `/seasons/${s.year}?tab=results`, label: "Every week" }}>
        {games.length ? (
          <div className="grid" style={{ "--min": "300px" } as React.CSSProperties}>
            {games.map((g) => (
              <Matchup key={`${g.homeClubId}-${g.awayClubId}`} L={L} g={g} compact foot={<><span>{g.isPlayoff ? "Playoffs" : `Week ${g.matchupPeriod}`}</span><span>by {pts(Math.abs(g.homePointsCenti - g.awayPointsCenti))}</span></>} />
            ))}
          </div>
        ) : (
          <EmptyState title="No results yet">The first week's scores appear once they're checked.</EmptyState>
        )}
      </Sec>
      </PhoneFold>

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
      <div className="cols c21 home-standings">
        <Sec id="standings" className="home-stand" title="Standings" more={{ href: `/seasons/${s.year}`, label: "Full table" }} note={`Through week ${s.standingsThrough}. Top ${s.playoffTeams} make the playoffs (dashed line).${hasDivisions(s) ? " Division winners are seeded first." : ""}`}>
          <div className="tbl">
            <table style={{ "--tmin": hasDivisions(s) ? "370px" : "340px" } as React.CSSProperties}>
              <thead>
                <tr><th scope="col">#</th><th scope="col">Team</th>{hasDivisions(s) && <th scope="col" title="Division">Div</th>}<th scope="col" className="num">W-L</th><th scope="col" className="num">PF</th></tr>
              </thead>
              <tbody>
                {table.map((r, i) => (
                  <tr key={r.team.clubId} className={i === s.playoffTeams - 1 && !s.complete ? "cut" : undefined}>
                    <td className="rk">{r.rank}</td>
                    <td><TeamWho L={L} season={s.year} clubId={r.team.clubId} /><ClinchTag label={clinchLabel(clinch.get(r.team.clubId))} /></td>
                    {hasDivisions(s) && <td title={divisionLabel(s, r.team.divisionId)}>{divisionLabel(s, r.team.divisionId, true)}</td>}
                    <td className="num">{record(r.stats.wins, r.stats.losses, r.stats.ties)}</td>
                    <td className="num">{pts(r.stats.pointsForCenti)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {/* Phones: one compact row per team, standings and playoff chance together. */}
          <ol className="mstand" aria-label={`Standings and playoff chances through week ${s.standingsThrough}`}>
            {table.map((r, i) => {
              const o = odds?.odds.find((x) => x.clubId === r.team.clubId);
              const c = clinchLabel(clinch.get(r.team.clubId));
              return (
                <li key={r.team.clubId} className={i === s.playoffTeams - 1 && !s.complete ? "cut" : undefined}>
                  <span className="ms-rk">{r.rank}</span>
                  <Link className="ms-team" href={`/owners/${r.team.ownerId ?? ""}`}>
                    <TeamLogo L={L} name={r.team.name} size={32} />
                    <span>
                      <b>{r.team.name}</b>
                      <small>{L.owner(r.team.ownerId)?.name ?? r.team.ownerName}{hasDivisions(s) ? ` · ${divisionLabel(s, r.team.divisionId, true)}` : ""}</small>
                    </span>
                  </Link>
                  <span className="ms-rec">{record(r.stats.wins, r.stats.losses, r.stats.ties)}<small>{pts(r.stats.pointsForCenti)}</small></span>
                  {o && (
                    <span className="ms-odds" title="Playoff chance">
                      <span>{pct(o.playoffs, o.inEveryRun || o.outEveryRun)}</span>
                      <i className="bar"><i style={{ width: `${o.playoffs * 100}%` }} /></i>
                    </span>
                  )}
                  {c && <span className={`ms-tag ${c.tone}`}>{c.text}</span>}
                </li>
              );
            })}
          </ol>
          {odds && <p className="tnote mstand-note">Right-hand column: chance of making the playoffs, from 20,000 simulated finishes. <Link href="/playoff-chances">Every team&rsquo;s chances</Link></p>}
        </Sec>

        {odds ? (
          <Sec id="odds" className="home-odds" title="Playoff chances" more={{ href: "/playoff-chances", label: "Every team" }} note={`After week ${odds.afterWeek}. A simulation, not a promise.`}>
            <div className="stack" style={{ gap: 10 }}>
              {[...odds.odds].sort((a, b) => b.playoffs - a.playoffs).map((o) => (
                <div key={o.clubId} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 120px", gap: 10, alignItems: "center" }}>
                  <TeamWho L={L} season={s.year} clubId={o.clubId} size={28} />
                  <div className="pctcell"><span className="num" style={{ textAlign: "right", fontSize: 14 }}>{pct(o.playoffs, o.inEveryRun || o.outEveryRun)}</span><div className="bar"><i style={{ width: `${o.playoffs * 100}%` }} /></div></div>
                </div>
              ))}
            </div>
          </Sec>
        ) : (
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
              return (
                <figure key={h.id} className="hw">
                  {bannerFor(L, h, held.holdings) ? (
                    <BannerMark banner={bannerFor(L, h, held.holdings)!} width={86} />
                  ) : (
                    <FlipMark style={style} award={{ id: h.award.id, name: h.award.name, tier: asTier(h.award.tier), pts: showPts ? pointsLabel(h.points) : "" }} step={(h.step as "bronze" | "silver" | "gold" | null) ?? null} state={heldState(h.award.status)} width={110} back={{ title: h.award.name, rule: shortRule(h.award) }} />
                  )}
                  <figcaption>
                    <b>{h.award.name}</b>
                    <span>{t?.name ?? L.owner(h.ownerId)?.name} · {h.week ? `${h.season} wk ${h.week}` : h.season}</span>
                    {showPts && <span className={h.points < 0 ? "pts neg" : "pts"}>{pointsLabel(h.points)}</span>}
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
