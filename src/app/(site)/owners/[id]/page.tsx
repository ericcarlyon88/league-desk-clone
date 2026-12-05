import Link from "next/link";
import { LazyDetails } from "@/components/site/client";
import { TeamLogo, latestTeamName } from "@/components/site/TeamLogo";
import { notFound } from "next/navigation";
import { getDb } from "@/db/client";
import { getLeague } from "@/lib/site/model";
import { ownerSummaries } from "@/lib/site/owners";
import { finishLabel, madePlayoffs, oppOf, resultFor, scoreFor, standings } from "@/lib/site/derive";
import { ordinal, plural, pts, record, winPct } from "@/lib/site/format";
import { loadHoldings, rankings, type Holding } from "@/lib/hardware/holdings";
import { shelfOf, SHELVES } from "@/lib/hardware/shelf";
import { asTier, heldState, pointsLabel, publicDescription, type AwardRow } from "@/lib/hardware";
import { getHardwareStyle, getShowHardwarePoints } from "@/lib/settings";
import { FlipMark } from "@/components/hardware/FlipMark";
import { shortRule } from "@/lib/hardware/short-rules";
import { BannerRafters } from "@/components/hardware/BannerRafters";
import { bannerFor, isBannerAward } from "@/lib/hardware/banners";
import { SortTable } from "@/components/site/client";
import { finalHonours, getSeasonHonours } from "@/lib/hardware/honours-data";
import { Chip, EmptyState, Matchup, OwnerWho, PageHead, Sec, Tile, Tiles } from "@/components/site/ui";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const L = await getLeague();
  return { title: L.owner(Number((await params).id))?.name ?? "Owner" };
}

export default async function OwnerPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const L = await getLeague();
  const owner = L.owner(id);
  if (!owner) notFound();
  const db = await getDb();
  const [held, style, showPts, honoursAll] = await Promise.all([loadHoldings(db), getHardwareStyle(db), getShowHardwarePoints(db), getSeasonHonours(db)]);
  // Honours credited to this owner: Manager of the Year, Season MVPs they started, All-League picks.
  const mine2 = (year: number, club: number | undefined) => club != null && L.team(year, club)?.ownerId === id;
  const hon = finalHonours(honoursAll);
  const motyYears = hon.filter((h) => mine2(h.year, h.moty[0]?.clubId)).map((h) => h.year).sort((a, b) => a - b);
  const mvps = hon.flatMap((h) => (h.players?.mvp[0] && mine2(h.year, h.players.mvp[0].mvpClubId) ? [{ year: h.year, p: h.players.mvp[0] }] : []));
  const picksMine = hon.flatMap((h) => (h.players?.picks ?? []).filter((x) => mine2(h.year, x.player.clubId)).map((x) => ({ year: h.year, ...x })));
  const me = ownerSummaries(L).find((s) => s.ownerId === id)!;
  const mine = held.holdings.filter((h) => h.ownerId === id);
  const rank = rankings(held.holdings).find((r) => r.ownerId === id);

  const myTeams = L.teams.filter((t) => t.ownerId === id);
  const clubIn = new Map(myTeams.map((t) => [t.season, t.clubId]));
  const myGames = L.games
    .filter((g) => g.awayClubId !== null && clubIn.get(g.season) !== undefined && (g.homeClubId === clubIn.get(g.season) || g.awayClubId === clubIn.get(g.season)))
    .sort((a, b) => b.season - a.season || b.matchupPeriod - a.matchupPeriod);
  const recent = myGames.slice(0, 6);

  // Head-to-head, with playoff meetings and the last meeting.
  const vs = L.h2h.filter((h) => h.ownerId === id);
  const meetings = (opp: number) =>
    myGames.filter((g) => {
      const c = clubIn.get(g.season)!;
      return L.team(g.season, oppOf(g, c))?.ownerId === opp;
    });

  const grouped = new Map<string, { award: AwardRow; list: Holding[] }>();
  // Champion and division banners hang in their own section, not on the cabinet shelves.
  const myBanners = mine
    .filter((h) => isBannerAward(h.awardId))
    .sort((a, b) => b.season - a.season || a.awardId.localeCompare(b.awardId))
    .flatMap((h) => {
      const b = bannerFor(L, h, held.holdings);
      return b ? [{ key: `${h.awardId}-${h.season}`, banner: b }] : [];
    });
  for (const h of mine) {
    if (isBannerAward(h.awardId)) continue;
    const k = `${h.awardId}:${h.step ?? ""}`;
    const e = grouped.get(k) ?? { award: h.award, list: [] };
    e.list.push(h);
    grouped.set(k, e);
  }
  const earnedIds = new Set(mine.map((h) => h.awardId));
  const notYet = held.awards.filter((a) => a.status === "enabled" && !earnedIds.has(a.id));
  const since = me.seasons[0];
  type Entry = { award: AwardRow; list: Holding[] };
  const fig = ({ award, list }: Entry) => {
                    const step = list[0]!.step as "bronze" | "silver" | "gold" | null;
                    const total = list.reduce((a, h) => a + h.points, 0);
                    const when = list.map((h) => (h.week ? `${h.season} wk ${h.week}` : String(h.season)));
                    return (
                      <figure key={award.id + (step ?? "")} className="hw">
                        {list.length > 1 && <span className="ct">×{list.length}</span>}
                        <FlipMark style={style} award={{ id: award.id, name: award.name, tier: asTier(award.tier), pts: showPts ? pointsLabel(list[0]!.points) : "" }} step={step} state={heldState(award.status)} width={110} back={{ title: `${award.name}${step ? ` · ${step}` : ""}`, rule: shortRule(award) }} />
                        <figcaption>
                          <b>{award.name}{step ? ` · ${step}` : ""}</b>
                          <span title={list.map((h) => h.reason).join("\n")}>{list.length > 3 ? `${list.length} times, ${list[list.length - 1]!.season}–${list[0]!.season}` : when.join(", ")}</span>
                          {award.status !== "enabled" && <span className="tag">{award.status === "archived" ? "Retired" : "Paused"}</span>}
                          {showPts && <span className={total < 0 ? "pts neg" : "pts"}>{pointsLabel(total)}</span>}
                        </figcaption>
                      </figure>
                    );
  };
  // Highlights: the 8 best pieces, highest tier first, then the rarest league-wide (like the Locker Room).
  const TIER_RANK: Record<string, number> = { dynasty: 0, allpro: 1, founder: 2, legendary: 3, contender: 4, starter: 5, rookie: 6, bench: 7, practicesquad: 8, waiverwire: 9 };
  const times = new Map<string, number>();
  for (const h of held.holdings) times.set(h.awardId, (times.get(h.awardId) ?? 0) + 1);
  const highlights = [...grouped.values()]
    .filter((e) => e.list[0]!.points > 0)
    .sort((a, b) => (TIER_RANK[a.award.tier] ?? 99) - (TIER_RANK[b.award.tier] ?? 99) || (times.get(a.award.id) ?? 0) - (times.get(b.award.id) ?? 0) || b.list[0]!.points - a.list[0]!.points)
    .slice(0, 8);

  return (
    <>
      <PageHead
        crumbs={[{ href: "/records?tab=owners", label: "Owners" }, { href: `/owners/${id}`, label: owner.name }]}
        kicker={`Owner since ${since} · ${plural(me.seasons.length, "season")}${owner.current ? "" : " · former owner"}`}
        title={
          <span style={{ display: "inline-flex", alignItems: "center", gap: 16 }}>
            {latestTeamName(L, id) ? <TeamLogo L={L} name={latestTeamName(L, id)!} size={64} /> : <Chip L={L} ownerId={id} size={56} />}
            {owner.name}
          </span>
        }
        lede={<>Team names: {me.teamNames.map((n, i) => <span key={i} className="tname">{i > 0 && ", "}<TeamLogo L={L} name={n.name} size={22} /><b>{n.name}</b> ({n.from === n.to ? n.from : `${n.from} to ${n.to}`})</span>)}.</>}      >
        <div className="yearnav">
          <Link className="btn" href={`/owners/compare?a=${id}`}>Compare with another owner</Link>
          <Link className="btn" href={`/hardware`}>Locker Room</Link>
        </div>
      </PageHead>
      <Tiles>
        <Tile hi label="Regular season" value={record(me.reg.w, me.reg.l, me.reg.t)} sub={`${winPct(me.reg.w, me.reg.l, me.reg.t)} win %`} />
        <Tile label="Titles" value={me.titles.length} sub={me.titles.length ? <>{me.titles.map((y, i) => <span key={y}>{i > 0 && ", "}<Link href={`/trophy-case?set=league&year=${y}`}>{y}</Link></span>)}</> : me.bestFinish ? `Best finish ${ordinal(me.bestFinish)}` : "—"} />
        <Tile label="Playoffs" value={me.playoffs} sub={`of ${plural(me.finished, "finished season")} · playoff record ${record(me.post.w, me.post.l, me.post.t)}`} />
        <Tile label="Points for" variant="m" value={pts(me.reg.pf)} sub={me.reg.games ? `${pts(Math.round(me.reg.pf / me.reg.games))} a game` : ""} />
        <Tile label="Trophies" value={mine.length} sub={showPts && rank ? `Hardware Score ${rank.score} · rank ${rank.rank}` : "awards held, all seasons"} />
      </Tiles>

      {myBanners.length > 0 && (
        <Sec id="banners" title="Banners" note="One for every title, newest first: League Champions in black and gold, East Division in red, West Division in blue. Each shows that season's team, record and seed, with a star for every title of its kind up to then.">
          <BannerRafters banners={myBanners} width={150} />
        </Sec>
      )}

      {(motyYears.length > 0 || mvps.length > 0 || picksMine.length > 0) && (
        <Sec id="honours" title="Season honours" more={{ href: "/hardware?tab=honours", label: "Every season" }} note="Manager of the Year seasons, and the NFL players this owner started who were named Season MVP or All-League (each credited to the owner who started him most).">
          <div className="owner-hon">
            {motyYears.length > 0 && (
              <div className="race">
                <h3>Manager of the Year ×{motyYears.length}</h3>
                <p className="race-lead">{motyYears.map((y, i) => <span key={y}>{i > 0 && ", "}<Link href={`/hardware?year=${y}&tab=honours`}>{y}</Link></span>)}</p>
              </div>
            )}
            {mvps.length > 0 && (
              <div className="race">
                <h3>Season MVPs started ×{mvps.length}</h3>
                <ol>{mvps.map((m) => <li key={m.year}><span className="muted">{m.year}</span> <Link href={`/players/${m.p.playerId}`}><b>{m.p.name}</b></Link> <span className="muted">{m.p.position}</span></li>)}</ol>
              </div>
            )}
          </div>
          {picksMine.length > 0 && (
            <>
              <h3 className="subhead">All-League players started ({picksMine.length})</h3>
              <div className="tbl">
                <table style={{ "--tmin": "420px" } as React.CSSProperties}>
                  <thead><tr><th>Season</th><th>Player</th><th>Team</th><th>Spot</th></tr></thead>
                  <tbody>
                    {[...picksMine].sort((a, b) => b.year - a.year || a.team - b.team).map((x) => (
                      <tr key={`${x.year}-${x.player.playerId}`}>
                        <td><Link href={`/hardware?year=${x.year}&tab=honours`}>{x.year}</Link></td>
                        <td><Link href={`/players/${x.player.playerId}`}><b>{x.player.name}</b></Link></td>
                        <td>{x.team === 1 ? "First" : "Second"}</td>
                        <td>{x.slot}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </Sec>
      )}

      <Sec id="cabinet" title="Trophy cabinet" more={{ href: "/hardware", label: "How each is won" }} note="Every award follows the owner. Earned trophies are permanent; a paused award shows as paused, a retired one as retired.">
        {grouped.size === 0 ? (
          <EmptyState title="The cabinet is empty for now">Trophies appear here when the award rules run on verified seasons.</EmptyState>
        ) : (
          <>
          <h3 className="subhead">Highlights</h3>
          <div className="shelf" style={{ "--w": "110px" } as React.CSSProperties}>{highlights.map(fig)}</div>
          <LazyDetails className="lk-more" summary={<summary>Show everything ({mine.length} pieces)</summary>}>
          {SHELVES.map((shelf) => {
            const items = [...grouped.values()].filter((e) => shelfOf(e.award) === shelf).sort((a, b) => a.award.sortOrder - b.award.sortOrder);
            if (!items.length) return null;
            return (
              <div key={shelf}>
                <h3 className="subhead">{shelf}</h3>
                <div className="shelf" style={{ "--w": "110px" } as React.CSSProperties}>
                  {items.map(fig)}
                </div>
              </div>
            );
          })}
          </LazyDetails>
          </>
        )}
        {notYet.length > 0 && grouped.size > 0 && (
          <details style={{ marginTop: 18 }}>
            <summary className="btn sm">Show awards not yet earned ({notYet.length})</summary>
            <ul className="tags" style={{ marginTop: 12, listStyle: "none", padding: 0 }}>
              {notYet.map((a) => <li key={a.id}><Link className="tag" href={`/hardware/${a.id}`}>{a.name}</Link></li>)}
            </ul>
          </details>
        )}
      </Sec>

      <Sec id="recent" title="Recent games">
        {recent.length ? (
          <div className="grid" style={{ "--min": "300px" } as React.CSSProperties}>
            {recent.map((g) => {
              const c = clubIn.get(g.season)!;
              const r = resultFor(g, c);
              return (
                <Matchup key={`${g.season}-${g.matchupPeriod}-${g.homeClubId}`} L={L} g={g} first={c} compact
                  foot={<><span>{g.season} · week {g.matchupPeriod}{g.isPlayoff ? " · playoffs" : ""}</span><span className={r === "W" ? "w" : r === "L" ? "l" : ""}>{g.homePointsCenti === g.awayPointsCenti ? (g.decidedByTiebreak ? `Tied, ${r === "W" ? "won" : "lost"} on tiebreak` : "Tied") : `${r === "W" ? "Won" : r === "L" ? "Lost" : "Tied"} by ${pts(Math.abs(g.homePointsCenti - g.awayPointsCenti))}`}</span></>} />
              );
            })}
          </div>
        ) : <EmptyState title="No games yet" />}
      </Sec>

      <Sec id="seasons" title="Season by season">
        <SortTable
          caption={`${owner.name}, season by season`}
          cols={[
            { key: "y", label: "Season", num: true },
            { key: "t", label: "Team", type: "text" },
            { key: "wl", label: "W-L", num: true },
            { key: "pf", label: "PF", num: true },
            { key: "seed", label: "Seed", num: true, firstAsc: true },
            { key: "fin", label: "Finish", firstAsc: true },
          ]}
          initial="y"
          minWidth={620}
          rows={myTeams.sort((a, b) => b.season - a.season).map((t) => {
            const s = L.season(t.season)!;
            const st = standings(L, t.season).find((r) => r.team.clubId === t.clubId);
            const label = finishLabel(t, s);
            const inc = L.gamesOf(t.season).filter((g) => (g.homeClubId === t.clubId && g.homeLineupComplete === false) || (g.awayClubId === t.clubId && g.awayLineupComplete === false)).length;
            return {
              key: String(t.season),
              values: [t.season, t.name, st ? st.stats.wins + st.stats.ties / 2 : 0, st?.stats.pointsForCenti ?? 0, t.playoffSeed ?? 99, s.complete ? (t.finalRank ?? 99) : 0],
              cells: [
                <Link key="y" href={`/seasons/${t.season}`}>{t.season}</Link>,
                <span key="t">{t.name}{inc > 0 && <><br /><span className="inc">{plural(inc, "week")} with an incomplete lineup</span></>}</span>,
                st ? record(st.stats.wins, st.stats.losses, st.stats.ties) : "—",
                st ? pts(st.stats.pointsForCenti) : "—",
                <span key="sd">{t.playoffSeed ?? "—"}{madePlayoffs(t, s) ? "" : ""}</span>,
                label === "Champion" ? <span key="f" className="tag gold">Champion</span> : label === "Sacko" ? <span key="f" className="tag bad">Sacko</span> : label === "In progress" ? <span key="f" className="tag live">In progress</span> : label,
              ],
            };
          })}
        />
        <p className="tnote">Finish is ESPN&rsquo;s final rank (playoffs and placement games included). Seed is ESPN&rsquo;s playoff seed after the regular season.</p>
      </Sec>

      <Sec id="h2h" title="Head-to-head" note="Every game, regular season and playoffs, against each owner. Former owners included.">
        <SortTable
          caption={`${owner.name}, head-to-head`}
          cols={[
            { key: "o", label: "Opponent", type: "text" },
            { key: "wl", label: "W-L", num: true },
            { key: "pf", label: "Points", num: true },
            { key: "pm", label: "Playoff meetings", sortable: false },
            { key: "last", label: "Last meeting", sortable: false },
          ]}
          initial="wl"
          minWidth={760}
          rows={vs.map((h) => {
            const w = h.regular.wins + h.playoffs.wins, l = h.regular.losses + h.playoffs.losses, t = h.regular.ties + h.playoffs.ties;
            const ms = meetings(h.opponentId);
            const post = ms.filter((g) => g.isPlayoff && g.playoffTier === "WINNERS_BRACKET").reverse();
            const last = ms[0];
            const c = last ? clubIn.get(last.season)! : 0;
            return {
              key: String(h.opponentId),
              values: [L.owner(h.opponentId)?.name ?? "", w - l, h.regular.pointsForCenti + h.playoffs.pointsForCenti, null, null],
              cells: [
                <OwnerWho key="o" L={L} ownerId={h.opponentId} sub={L.owner(h.opponentId)?.current ? undefined : "former owner"} />,
                <span key="wl" className={w > l ? "w" : w < l ? "l" : ""}>{record(w, l, t)}</span>,
                `${pts(h.regular.pointsForCenti + h.playoffs.pointsForCenti)} – ${pts(h.regular.pointsAgainstCenti + h.playoffs.pointsAgainstCenti)}`,
                post.length ? <span key="pm">{post.map((g, i) => { const r = resultFor(g, clubIn.get(g.season)!); return <span key={i} className={`wl ${r}`} title={`${g.season} week ${g.matchupPeriod}`}>{r}</span>; })}</span> : <span key="pm" className="muted">—</span>,
                last ? <span key="lm" className="mono" style={{ fontSize: 13 }}>{last.season} wk {last.matchupPeriod} · <span className={resultFor(last, c) === "W" ? "w" : "l"}>{resultFor(last, c)}</span> {pts(scoreFor(last, c))}–{pts(scoreFor(last, oppOf(last, c)!))}</span> : "—",
              ],
            };
          })}
        />
      </Sec>
    </>
  );
}
