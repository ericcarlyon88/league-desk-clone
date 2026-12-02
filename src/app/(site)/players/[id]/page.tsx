import Link from "next/link";
import { notFound } from "next/navigation";
import { getLeague, type League } from "@/lib/site/model";
import { getPlayers, playerDetail, type Move, type PlayerDetail } from "@/lib/site/players";
import { ordinal, plural, pts, signedPts } from "@/lib/site/format";
import { getDb } from "@/db/client";
import { getSeasonHonours, honoursOf } from "@/lib/hardware/honours-data";
import { HonourBadges } from "@/components/hardware/HonourBadges";
import { Bars, EmptyState, OwnerWho, PageHead, Sec, TeamWho, Tile, Tiles } from "@/components/site/ui";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const L = await getLeague();
  const D = await getPlayers(L);
  return { title: D.info.get(Number((await params).id))?.name ?? "Player" };
}

export default async function PlayerPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ season?: string }> }) {
  const id = Number((await params).id);
  const L = await getLeague();
  const D = await getPlayers(L);
  const p = Number.isInteger(id) ? playerDetail(L, D, id) : null;
  if (!p) notFound();
  const honours = honoursOf(await getSeasonHonours(await getDb()), id);
  const t = p.total;
  const owners = new Map<number, number>();
  for (const r of p.all) {
    const o = L.team(r.season, r.clubId)?.ownerId;
    if (o != null) owners.set(o, (owners.get(o) ?? 0) + r.startedCenti);
  }
  const seasons = [...new Set([...p.all.map((r) => r.season), ...p.picks.map((x) => x.season)])].sort((a, b) => b - a);
  const span = seasons.length ? (seasons.length === 1 ? String(seasons[0]) : `${seasons[seasons.length - 1]}–${seasons[0]}`) : "";
  const best = t?.best ? L.team(t.best.season, t.best.clubId) : undefined;
  const logYear = seasons.includes(Number((await searchParams).season)) ? Number((await searchParams).season) : seasons[0];

  return (
    <>
      <PageHead
        crumbs={[{ href: "/players", label: "Players" }, { href: `/players/${id}`, label: p.info.name }]}
        kicker={[p.info.position, span, owners.size ? plural(owners.size, "owner") : null].filter(Boolean).join(" · ")}
        title={p.info.name}
      >
        <HonourBadges h={honours} />
      </PageHead>
      {t && t.starts > 0 ? (
        <Tiles>
          <Tile hi label="Started pts" variant="m" value={pts(t.startedCenti)} sub="All verified games, for league teams" />
          <Tile label="Starts" value={t.starts} sub={plural(t.seasons.length, "season")} />
          <Tile label="Per start" variant="m" value={pts(Math.round(t.startedCenti / t.starts))} />
          {t.bestCenti !== null && t.best && <Tile label="Best game" variant="m" value={pts(t.bestCenti)} sub={`${best?.name ?? ""} · ${t.best.season} week ${t.best.week}`} />}
          {t.benchCenti !== null && <Tile label="Left on the bench" variant="m" value={pts(t.benchCenti)} sub={`${plural(t.benchWeeks ?? 0, "week")}, 2018 on`} />}
          <Tile label="Drafted" value={p.picks.length ? `${p.picks.length}×` : "Never"} sub={p.picks.length ? `Earliest: round ${Math.min(...p.picks.map((x) => x.round))}` : "Added or traded for"} />
        </Tiles>
      ) : (
        <div className="sec"><EmptyState title="Never started in a counted week">This player was drafted or rostered but never started for a league team in a verified, complete week.</EmptyState></div>
      )}

      <SeasonTable L={L} p={p} />

      {owners.size > 0 && (
        <Sec title="By owner" note="Started points for each owner's team, all games.">
          <Bars rows={[...owners.entries()].sort((a, b) => b[1] - a[1]).map(([o, v]) => ({ key: String(o), label: <OwnerWho L={L} ownerId={o} size={28} />, value: v }))} format={pts} />
        </Sec>
      )}

      <div className="cols c2">
        <Sec title="Draft history">
          {p.picks.length ? (
            <div className="tbl">
              <table style={{ "--tmin": "420px" } as React.CSSProperties}>
                <thead><tr><th>Season</th><th>Team</th><th className="num">Pick</th><th className="num">Overall</th></tr></thead>
                <tbody>
                  {[...p.picks].sort((a, b) => b.season - a.season).map((d) => (
                    <tr key={d.season}>
                      <td><Link href={`/seasons/${d.season}?tab=draft`}>{d.season}</Link></td>
                      <td><TeamWho L={L} season={d.season} clubId={d.clubId} size={28} />{d.autoDrafted && <span className="tag" style={{ marginTop: 4 }}>Autodrafted</span>}{d.keeper && <span className="tag gold" style={{ marginTop: 4 }}>Keeper</span>}</td>
                      <td className="num">{d.round}.{String(d.roundPick).padStart(2, "0")}</td>
                      <td className="num">{ordinal(d.overallPick)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState title="Never drafted">Every team got this player from waivers, free agency or a trade.</EmptyState>
          )}
        </Sec>
        <Sec title="Moves" note={D.moveSeasons.length ? `Adds, drops and trades, ${D.moveSeasons[0]} on (earlier seasons' moves don't match ESPN's counts, so they aren't shown).` : undefined}>
          {p.moves.length ? (
            <ul className="rules">
              {p.moves.map((m, i) => <li key={i}><span>{moveText(L, m)}</span></li>)}
            </ul>
          ) : (
            <EmptyState title="No moves on file" />
          )}
        </Sec>
      </div>

      <BestGames L={L} p={p} />
      {logYear && <GameLog L={L} p={p} year={logYear} seasons={seasons.filter((y) => p.games.some((g) => g.season === y))} id={id} />}
    </>
  );
}

function SeasonTable({ L, p }: { L: League; p: PlayerDetail }) {
  if (!p.all.length) return null;
  const post = new Map(p.post.map((r) => [`${r.season}:${r.clubId}`, r]));
  const anyBench = p.all.some((r) => r.benchCenti !== null);
  const rows = [...p.all].sort((a, b) => b.season - a.season || b.startedCenti - a.startedCenti);
  return (
    <Sec title="Season by season" note="One row per team per season. Rank: regular-season started points among every player at the position that season.">
      <div className="tbl">
        <table style={{ "--tmin": anyBench ? "860px" : "760px" } as React.CSSProperties}>
          <thead>
            <tr>
              <th>Season</th><th>Team</th><th className="num">Starts</th><th className="num">Started pts</th><th className="num">Per start</th><th className="num">Rank</th><th className="num">Postseason</th>{anyBench && <th className="num">Bench pts</th>}<th className="num">Vs proj.</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const rk = p.seasonRank.get(r.season);
              const po = post.get(`${r.season}:${r.clubId}`);
              const vp = r.projectedStarts ? r.actualWhenProjectedCenti - r.projectedCenti : null;
              const onlyThisClub = p.all.filter((x) => x.season === r.season).length === 1;
              return (
                <tr key={`${r.season}-${r.clubId}`}>
                  <td><Link href={`/seasons/${r.season}`}>{r.season}</Link></td>
                  <td><TeamWho L={L} season={r.season} clubId={r.clubId} size={28} /></td>
                  <td className="num">{r.starts || "—"}</td>
                  <td className="num">{r.starts ? pts(r.startedCenti) : "—"}</td>
                  <td className="num">{r.starts ? pts(Math.round(r.startedCenti / r.starts)) : "—"}</td>
                  <td className="num">{rk ? `${p.info.position ?? ""}${rk.rank} of ${rk.of}${onlyThisClub ? "" : "*"}` : "—"}</td>
                  <td className="num">{po?.starts ? pts(po.startedCenti) : "—"}</td>
                  {anyBench && <td className="num">{r.benchCenti === null ? "—" : pts(r.benchCenti)}</td>}
                  <td className="num">{vp === null ? "—" : <span className={vp >= 0 ? "w" : "l"}>{signedPts(vp)}</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {rows.some((r) => p.all.filter((x) => x.season === r.season).length > 1) && <p className="tnote">* Played for more than one team that season; the rank counts the whole season.</p>}
    </Sec>
  );
}

function BestGames({ L, p }: { L: League; p: PlayerDetail }) {
  const top = p.games.filter((g) => g.started && g.kind).sort((a, b) => b.pointsCenti - a.pointsCenti).slice(0, 10);
  if (!top.length) return null;
  return (
    <Sec title="Best games" note="Top ten started weeks for league teams.">
      <div className="tbl">
        <table style={{ "--tmin": "520px" } as React.CSSProperties}>
          <thead><tr><th className="num">#</th><th>When</th><th>Team</th><th className="num">Points</th><th className="num">Projected</th></tr></thead>
          <tbody>
            {top.map((g, i) => (
              <tr key={`${g.season}-${g.week}-${g.clubId}`}>
                <td className="rk">{i + 1}</td>
                <td><Link href={`/seasons/${g.season}?week=${g.week}&tab=results`}>{g.season} · week {g.week}</Link>{g.kind === "postseason" && <span className="tag gold" style={{ marginLeft: 6 }}>Postseason</span>}</td>
                <td><TeamWho L={L} season={g.season} clubId={g.clubId} size={28} /></td>
                <td className="num">{pts(g.pointsCenti)}</td>
                <td className="num">{g.projectedCenti === null ? "—" : pts(g.projectedCenti)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Sec>
  );
}

function GameLog({ L, p, year, seasons, id }: { L: League; p: PlayerDetail; year: number; seasons: number[]; id: number }) {
  const games = p.games.filter((g) => g.season === year).sort((a, b) => a.week - b.week);
  const side = (week: number, clubId: number) => L.gamesOf(year).find((g) => g.matchupPeriod === week && (g.homeClubId === clubId || g.awayClubId === clubId));
  return (
    <Sec id="log" title={`${year} game log`} note="Every verified week this player was on a league roster.">
      {seasons.length > 1 && (
        <nav className="chips" aria-label="Pick a season" style={{ marginBottom: 12 }}>
          {seasons.map((y) => <Link key={y} href={`/players/${id}?season=${y}#log`} aria-current={y === year ? "page" : undefined} scroll={false}>{y}</Link>)}
        </nav>
      )}
      <div className="tbl">
        <table style={{ "--tmin": "560px" } as React.CSSProperties}>
          <thead><tr><th className="num">Week</th><th>Team</th><th>Slot</th><th className="num">Points</th><th className="num">Projected</th></tr></thead>
          <tbody>
            {games.map((g) => {
              const game = side(g.week, g.clubId);
              const home = game?.homeClubId === g.clubId;
              const incomplete = game && (home ? game.homeLineupComplete : game.awayLineupComplete) === false;
              const noGame = !game || game.awayClubId === null;
              return (
                <tr key={`${g.week}-${g.clubId}`}>
                  <td className="num">{g.week}{g.kind === "postseason" ? " P" : ""}</td>
                  <td><TeamWho L={L} season={year} clubId={g.clubId} size={28} /></td>
                  <td>{g.started ? g.slot : <span className="muted">{g.slot === "IR" ? "IR" : "Bench"}</span>}</td>
                  <td className="num">{incomplete ? <span className="inc">Lineup incomplete</span> : noGame ? <span className="muted">No game</span> : <span className={g.started ? undefined : "muted"}>{pts(g.pointsCenti)}</span>}</td>
                  <td className="num">{incomplete || g.projectedCenti === null ? "—" : pts(g.projectedCenti)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="tnote">P: postseason week. Bench points are grey and count only toward &ldquo;left on the bench&rdquo;. &ldquo;No game&rdquo;: the team had a bye or no game that week, so the week isn&rsquo;t counted.</p>
    </Sec>
  );
}

function moveText(L: League, m: Move) {
  const team = (c: number | null) => (c == null ? "a team" : (L.team(m.season, c)?.name ?? "a team"));
  const when = `${m.season}${m.week ? `, week ${m.week}` : ""}`;
  if (m.action === "add") return <><b>{when}:</b> added by {team(m.toClubId ?? m.clubId)}{m.type === "waiver" ? " off waivers" : m.type === "free-agent" ? " in free agency" : ""}.</>;
  if (m.action === "drop") return <><b>{when}:</b> dropped by {team(m.fromClubId ?? m.clubId)}.</>;
  if (m.action === "trade") return <><b>{when}:</b> traded from {team(m.fromClubId)} to {team(m.toClubId)}.</>;
  return <><b>{when}:</b> {m.action}.</>;
}
