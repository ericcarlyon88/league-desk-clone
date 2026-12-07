import Link from "next/link";
import { getDb } from "@/db/client";
import { league } from "@/config/league";
import { getLeague, type League } from "@/lib/site/model";
import { hurtStarters, liveScores, liveWeek, wouldStartFor, type LiveWeek } from "@/lib/site/live";
import { LiveScores } from "@/components/site/live-scores";
import { seasonOdds } from "@/lib/site/odds";
import { seasonClinch, clinchLabel } from "@/lib/site/clinch";
import { dateTimeLabel, pct, pts, record } from "@/lib/site/format";
import { INJURY_LABEL, isHurt, type FreeAgent } from "@/lib/espn/live-week";
import { KeyGameBadge } from "@/components/site/key-game";
import { Tab, Tabs } from "@/components/site/client";
import { ClinchTag, EmptyState, Notice, PageHead, Sec, TeamWho, Tile, Tiles } from "@/components/site/ui";

import { PlayerOfTheWeek } from "@/components/site/home-honours";
import { getSeasonHonours } from "@/lib/hardware/honours-data";

export const dynamic = "force-dynamic";
export const metadata = { title: "This week" };

const POSITIONS = ["QB", "RB", "WR", "TE", "K", "D/ST"] as const;

export default async function ThisWeek() {
  const db = await getDb();
  const L = await getLeague();
  const [live, ls, honoursAll] = await Promise.all([liveWeek(db, L), liveScores(db, L), getSeasonHonours(db)]);
  const s = L.current;
  const stars = honoursAll.find((h) => h.year === s?.year)?.players?.weekStars ?? [];
  if (!s || !live) {
    return (
      <>
        <PageHead title="This week" lede="Live projections, injuries and the waiver wire for the week being played." />
        <div className="sec">
          <EmptyState title="No live data for the current week yet">
            Live data is fetched from ESPN every morning and again on Sunday before kickoff. {s && s.complete ? `The ${s.year} season is over.` : "Check back soon."}
          </EmptyState>
        </div>
        {s && <PlayerOfTheWeek L={L} year={s.year} stars={stars} />}
      </>
    );
  }
  const hurt = hurtStarters(live.rosters);
  const games = L.schedule.filter((g) => g.season === s.year && g.matchupPeriod === live.week);
  const projOf = new Map(live.rosters.teams.map((t) => [t.clubId, t.projCenti]));
  const sorted = [...live.rosters.teams].sort((a, b) => b.projCenti - a.projCenti);

  return (
    <>
      <PageHead
        kicker={`${s.year} · week ${live.week} · live from ESPN`}
        title={`Week ${live.week}`}
        lede="Live scores, projections, injuries and the waiver wire for the week being played. This is live ESPN data: it changes as games are played and isn't checked like the rest of the site."
      >
        <Notice label="Live">Updated {dateTimeLabel(live.fetchedAt, league().timezone)}. Refreshed an hour before and again after each set of NFL games. Final scores count once ESPN finalises the week and the site checks it.</Notice>
      </PageHead>
      <Tiles>
        <Tile label="Highest projection" variant="s" value={L.team(s.year, sorted[0]?.clubId)?.name ?? "—"} sub={sorted[0] ? `${pts(sorted[0].projCenti)} projected` : ""} />
        <Tile label="Injured starters" value={hurt.length} sub="Questionable, doubtful, out or on IR" />
        {live.freeAgents && <Tile label="Free agents tracked" value={live.freeAgents.players.length} sub="by ESPN ownership" />}
      </Tiles>
      {ls && ls.week === live.week && <LiveScores L={L} live={ls} />}
      <PlayerOfTheWeek L={L} year={s.year} stars={stars} />
      <Tabs label={`Week ${live.week}`}>
        <Tab id="matchups" intro="This week&rsquo;s games with ESPN&rsquo;s live projections and what each result means for the playoff race." title="Matchups">
          <Matchups L={L} live={live} games={games} projOf={projOf} />
        </Tab>
        <Tab id="injuries" intro="Starters who are questionable, doubtful, out or on IR, and who could replace them." title={`Injury report (${hurt.length})`}>
          <Injuries L={L} live={live} hurt={hurt} />
        </Tab>
        <Tab id="waivers" intro="The best available free agents by position, from ESPN." title="Waiver wire">
          <Waivers L={L} live={live} />
        </Tab>
      </Tabs>
    </>
  );
}

function Matchups({ L, live, games, projOf }: { L: League; live: LiveWeek; games: League["schedule"]; projOf: Map<number, number> }) {
  const s = L.current!;
  const odds = seasonOdds(L);
  const clinch = seasonClinch(L);
  const stats = new Map(L.stats(s.year).map((x) => [x.clubId, x]));
  if (!games.length) return <EmptyState title="No games found for this week">The schedule for week {live.week} isn&rsquo;t on file yet.</EmptyState>;
  return (
    <div className="grid" style={{ "--min": "min(100%, 400px)" } as React.CSSProperties}>
      {games.map((g) => {
        const k = odds?.keys.find((x) => x.week === g.matchupPeriod && x.homeClubId === g.homeClubId && x.awayClubId === g.awayClubId);
        const sides = [g.homeClubId, g.awayClubId!];
        return (
          <article key={`${g.homeClubId}-${g.awayClubId}`} className={k?.level ? `mu flag ${k.level}` : "mu"}>
            {k?.level && <div style={{ padding: "8px 14px 0" }}><KeyGameBadge level={k.level} /></div>}
            {sides.map((c, i) => {
              const team = live.rosters.teams.find((t) => t.clubId === c);
              const hurt = team?.players.filter((p) => p.started && isHurt(p.injury)) ?? [];
              const st = stats.get(c);
              const winProb = k ? (i === 0 ? k.sides[0].winProb : k.sides[1].winProb) : null;
              return (
                <div key={c} className="side">
                  <div>
                    <TeamWho L={L} season={s.year} clubId={c} sub={st ? `${record(st.wins, st.losses, st.ties)}${winProb !== null ? ` · ${pct(winProb)} to win (model)` : ""}` : undefined} />
                    <ClinchTag label={clinchLabel(clinch.get(c))} />
                    {hurt.length > 0 && <div className="top wrap-ok"><span className="tag bad">{hurt.length} injured starter{hurt.length === 1 ? "" : "s"}</span> {hurt.map((p) => `${p.name} (${INJURY_LABEL[p.injury!]})`).join(", ")}</div>}
                  </div>
                  <div className="sc" title="ESPN projection for the starting lineup">{pts(projOf.get(c) ?? 0)}<small style={{ display: "block", fontSize: 12, color: "var(--muted)", fontFamily: "var(--mono)" }}>projected</small></div>
                </div>
              );
            })}
            <div className="foot"><span>Week {g.matchupPeriod}</span>{k && <Link href="/playoff-chances#key-games">Playoff stakes: swing {Math.round(k.swing * 100)}</Link>}</div>
          </article>
        );
      })}
    </div>
  );
}

function Injuries({ L, live, hurt }: { L: League; live: LiveWeek; hurt: ReturnType<typeof hurtStarters> }) {
  const s = L.current!;
  if (!hurt.length) return <EmptyState title="Every starter is healthy">No starting lineup has a player listed questionable, doubtful, out or on IR right now.</EmptyState>;
  const order = ["OUT", "INJURY_RESERVE", "SUSPENSION", "DOUBTFUL", "QUESTIONABLE", "DAY_TO_DAY"];
  const rows = [...hurt].sort((a, b) => order.indexOf(a.player.injury!) - order.indexOf(b.player.injury!));
  return (
    <>
      <div className="tbl">
        <table style={{ "--tmin": "620px" } as React.CSSProperties}>
          <thead><tr><th>Team</th><th>Starter</th><th>Slot</th><th>Status</th><th className="num">Projected</th><th>Healthy bench option</th></tr></thead>
          <tbody>
            {rows.map(({ clubId, player }) => {
              const bench = live.rosters.teams.find((t) => t.clubId === clubId)?.players.filter((p) => !p.started && p.slot !== "IR" && p.position === player.position && !isHurt(p.injury)).sort((a, b) => (b.projCenti ?? 0) - (a.projCenti ?? 0))[0];
              return (
                <tr key={`${clubId}-${player.playerId}`}>
                  <td><TeamWho L={L} season={s.year} clubId={clubId} size={28} /></td>
                  <td><b>{player.name}</b> <span className="muted">{player.position}</span></td>
                  <td>{player.slot}</td>
                  <td><span className={`tag ${player.injury === "QUESTIONABLE" ? "warn" : "bad"}`}>{INJURY_LABEL[player.injury!]}</span></td>
                  <td className="num">{player.projCenti === null ? "—" : pts(player.projCenti)}</td>
                  <td>{bench ? `${bench.name} (${bench.projCenti === null ? "—" : pts(bench.projCenti)})` : <span className="muted">None at {player.position}</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="tnote">Starters only, worst status first. &ldquo;Healthy bench option&rdquo; is the team&rsquo;s best healthy bench player at the same position by ESPN&rsquo;s projection.</p>
    </>
  );
}

function Waivers({ L, live }: { L: League; live: LiveWeek }) {
  const s = L.current!;
  const fa = live.freeAgents;
  if (!fa) return <EmptyState title="No free-agent data yet">It&rsquo;s fetched with the live rosters.</EmptyState>;
  return (
    <>
      <p className="lede" style={{ marginTop: 0 }}>The best players nobody has, by ESPN&rsquo;s projection for week {live.week}, and which teams each would start for: he projects higher than that team&rsquo;s weakest starter he could replace.</p>
      {POSITIONS.map((pos) => {
        const list = fa.players.filter((p) => p.position === pos && p.projCenti !== null).sort((a, b) => b.projCenti! - a.projCenti!).slice(0, 5);
        if (!list.length) return null;
        return (
          <div key={pos}>
            <h3 className="subhead">{pos}</h3>
            <div className="tbl">
              <table style={{ "--tmin": "680px" } as React.CSSProperties}>
                <thead><tr><th>Player</th><th className="num">Projected</th><th className="num">Owned</th><th>Status</th><th>Would start for</th></tr></thead>
                <tbody>
                  {list.map((p: FreeAgent) => {
                    const up = wouldStartFor(p, live.rosters);
                    return (
                      <tr key={p.playerId}>
                        <td><b>{p.name}</b>{p.injury && isHurt(p.injury) && <> <span className="tag warn">{INJURY_LABEL[p.injury]}</span></>}</td>
                        <td className="num">{pts(p.projCenti!)}</td>
                        <td className="num">{p.ownedPct === null ? "—" : `${p.ownedPct.toFixed(0)}%`}</td>
                        <td>{p.status === "waivers" ? "On waivers" : "Free agent"}</td>
                        <td style={{ fontSize: 14 }}>{up.length ? up.slice(0, 4).map((u) => `${L.team(s.year, u.clubId)?.name} (+${pts(u.gainCenti)} over ${u.replaces.name})`).join("; ") + (up.length > 4 ? `; +${up.length - 4} more` : "") : <span className="muted">Nobody: every team&rsquo;s starters project higher</span>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        );
      })}
      <p className="tnote">Owned: share of ESPN leagues that roster the player. Injured free agents are never suggested as starters.</p>
    </>
  );
}
