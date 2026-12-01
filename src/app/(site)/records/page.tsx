import Link from "next/link";
import { getLeague, type League } from "@/lib/site/model";
import { getDb } from "@/db/client";
import { picksOf } from "@/lib/data/league";
import { CareerManagers } from "@/components/site/history";
import { closeGameRecords, gameRecords, streaks, type Side } from "@/lib/analytics/records";
import { standings } from "@/lib/site/derive";
import { milli, plural, pts, record, winPct } from "@/lib/site/format";
import { Tab, Tabs } from "@/components/site/client";
import { EmptyState, OwnerWho, PageHead, Sec, TeamWho, Tile, Tiles } from "@/components/site/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Records" };

export default async function Records() {
  const L = await getLeague();
  if (!L.games.length) return <PageHead title="Records"><EmptyState title="No games yet">Records appear once a season is verified.</EmptyState></PageHead>;
  const ownerOf = (s: number, c: number) => L.team(s, c)?.ownerId;
  const r = gameRecords(L.games, 10);
  const st = streaks(L.games, ownerOf, (y) => L.season(y)?.standingsThrough ?? 0);
  const winStreaks = st.filter((x) => x.kind === "W").slice(0, 10);
  const lossStreaks = st.filter((x) => x.kind === "L").slice(0, 10);
  const close = closeGameRecords(L.games, ownerOf).filter((c) => c.wins + c.losses >= 5).sort((a, b) => b.wins / (b.wins + b.losses) - a.wins / (a.wins + a.losses));

  // Season records, finished and in-progress seasons alike, per game where lengths differ.
  const seasonRows = L.seasons.flatMap((s) => standings(L, s.year).map((x) => ({ s, x, games: x.stats.wins + x.stats.losses + x.stats.ties })));
  const valid = seasonRows.filter((r2) => r2.games >= 6);
  const byPct = [...valid].sort((a, b) => (b.x.stats.wins + b.x.stats.ties / 2) / b.games - (a.x.stats.wins + a.x.stats.ties / 2) / a.games);
  const byPpg = [...valid].sort((a, b) => b.x.stats.pointsForCenti / b.games - a.x.stats.pointsForCenti / a.games);
  const byLuck = [...valid].sort((a, b) => b.x.stats.luckMilli - a.x.stats.luckMilli);
  const byAllPlay = [...valid].sort((a, b) => apPct(b.x.stats) - apPct(a.x.stats));

  // Rivalries: the most-played pairs of owners.
  const pairs = L.h2h.filter((h) => h.ownerId < h.opponentId).map((h) => ({ h, n: h.regular.wins + h.regular.losses + h.regular.ties + h.playoffs.wins + h.playoffs.losses + h.playoffs.ties })).sort((a, b) => b.n - a.n).slice(0, 12);
  const high = r.highScores[0]!;
  // Autodrafted picks per owner, every season with a draft on file.
  const db = await getDb();
  const autos = new Map<number, number>();
  for (const s of L.seasons.filter((x) => x.lineupCoverage !== "none")) {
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

      <Tabs label="Record book">
        <Tab id="games" title="Single game">
          <div className="cols c2">
            <GameList L={L} title="Highest scores" list={r.highScores} value={(s) => pts(s.forCenti)} />
            <GameList L={L} title="Lowest scores" list={r.lowScores} value={(s) => pts(s.forCenti)} />
            <GameList L={L} title="Biggest blowouts" list={r.blowouts} value={(s) => pts(s.forCenti - s.againstCenti)} vs />
            <GameList L={L} title="Closest wins" list={r.closest} value={(s) => pts(s.forCenti - s.againstCenti)} vs />
            <GameList L={L} title="Shootouts (both teams)" list={r.highCombined} value={(s) => pts(s.forCenti + s.againstCenti)} vs />
            <GameList L={L} title="Duds (both teams)" list={r.lowCombined} value={(s) => pts(s.forCenti + s.againstCenti)} vs />
            <GameList L={L} title="Most points in a loss" list={r.highInLoss} value={(s) => pts(s.forCenti)} vs />
            <GameList L={L} title="Fewest points in a win" list={r.lowInWin} value={(s) => pts(s.forCenti)} vs />
          </div>
          <p className="tnote">Regular season, playoffs and placement games. Byes don&rsquo;t count.</p>
        </Tab>
        <Tab id="seasons" title="Season">
          <div className="cols c2">
            <SeasonList L={L} title="Best records" rows={byPct.slice(0, 10)} value={(x) => `${record(x.stats.wins, x.stats.losses, x.stats.ties)} (${winPct(x.stats.wins, x.stats.losses, x.stats.ties)})`} />
            <SeasonList L={L} title="Worst records" rows={byPct.slice(-10).reverse()} value={(x) => `${record(x.stats.wins, x.stats.losses, x.stats.ties)} (${winPct(x.stats.wins, x.stats.losses, x.stats.ties)})`} />
            <SeasonList L={L} title="Most points a game" rows={byPpg.slice(0, 10)} value={(x, g) => pts(Math.round(x.stats.pointsForCenti / g))} />
            <SeasonList L={L} title="Fewest points a game" rows={byPpg.slice(-10).reverse()} value={(x, g) => pts(Math.round(x.stats.pointsForCenti / g))} />
            <SeasonList L={L} title="Luckiest seasons" rows={byLuck.slice(0, 10)} value={(x) => `${milli(x.stats.luckMilli, true)} wins`} />
            <SeasonList L={L} title="Unluckiest seasons" rows={byLuck.slice(-10).reverse()} value={(x) => `${milli(x.stats.luckMilli, true)} wins`} />
            <SeasonList L={L} title="Best all-play records" rows={byAllPlay.slice(0, 10)} value={(x) => `${(apPct(x.stats) * 100).toFixed(1)}%`} />
          </div>
          <p className="tnote">Regular season only. Per-game numbers, since seasons were 13 or 14 weeks. Luck: wins minus the wins an average schedule gives.</p>
        </Tab>
        <Tab id="streaks" title="Streaks">
          <div className="cols c2">
            <StreakList L={L} title="Longest winning streaks" list={winStreaks} />
            <StreakList L={L} title="Longest losing streaks" list={lossStreaks} />
          </div>
          <p className="tnote">Regular-season games in a row, carried across seasons for the same owner. A tie ends a streak.</p>
        </Tab>
        <Tab id="close" title="Close games">
          <div className="tbl">
            <table style={{ "--tmin": "420px" } as React.CSSProperties}>
              <thead><tr><th>Owner</th><th className="num">Record</th><th className="num">Win %</th></tr></thead>
              <tbody>
                {close.map((c) => (
                  <tr key={c.ownerId}><td><OwnerWho L={L} ownerId={c.ownerId} /></td><td className="num">{record(c.wins, c.losses)}</td><td className="num">{winPct(c.wins, c.losses)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="tnote">Games decided by less than 10.00 points, regular season and championship bracket. Owners with at least five such games.</p>
        </Tab>
        <Tab id="champions" title="Champions">
          <div className="tbl">
            <table style={{ "--tmin": "640px" } as React.CSSProperties}>
              <thead><tr><th>Season</th><th>Champion</th><th className="num">Seed</th><th className="num">Regular season</th><th className="num">PF</th></tr></thead>
              <tbody>
                {L.seasons.filter((s) => s.complete).map((s) => {
                  const row = standings(L, s.year).find((x) => x.team.clubId === s.championClubId);
                  return (
                    <tr key={s.year}>
                      <td><Link href={`/seasons/${s.year}`}>{s.year}</Link></td>
                      <td><TeamWho L={L} season={s.year} clubId={s.championClubId} /></td>
                      <td className="num">{L.team(s.year, s.championClubId)?.playoffSeed ?? "—"}</td>
                      <td className="num">{row ? record(row.stats.wins, row.stats.losses, row.stats.ties) : "—"}</td>
                      <td className="num">{row ? pts(row.stats.pointsForCenti) : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Tab>
        <Tab id="managers" title="Managers">
          <CareerManagers L={L} autos={autos} />
        </Tab>
        <Tab id="rivalries" title="Rivalries">
          <div className="tbl">
            <table style={{ "--tmin": "640px" } as React.CSSProperties}>
              <thead><tr><th>Owner</th><th className="num">Series</th><th>Owner</th><th className="num">Games</th><th className="num">Playoff games</th></tr></thead>
              <tbody>
                {pairs.map(({ h, n }) => (
                  <tr key={`${h.ownerId}-${h.opponentId}`}>
                    <td><OwnerWho L={L} ownerId={h.ownerId} /></td>
                    <td className="num">{record(h.regular.wins + h.playoffs.wins, h.regular.losses + h.playoffs.losses, h.regular.ties + h.playoffs.ties)}</td>
                    <td><OwnerWho L={L} ownerId={h.opponentId} /></td>
                    <td className="num">{n}</td>
                    <td className="num">{h.playoffs.wins + h.playoffs.losses + h.playoffs.ties || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="tnote">The most-played pairs. Series counts regular season and championship-bracket games, from the first owner&rsquo;s side.</p>
        </Tab>
      </Tabs>
    </>
  );
}

const apPct = (s: { allPlayWins: number; allPlayLosses: number; allPlayTies: number }) => {
  const g = s.allPlayWins + s.allPlayLosses + s.allPlayTies;
  return g ? (s.allPlayWins + s.allPlayTies / 2) / g : 0;
};

function GameList({ L, title, list, value, vs }: { L: League; title: string; list: Side[]; value: (s: Side) => string; vs?: boolean }) {
  return (
    <div>
      <h3 className="subhead">{title}</h3>
      <ol className="stack" style={{ listStyle: "none", padding: 0, margin: 0, gap: 8 }}>
        {list.map((s, i) => (
          <li key={`${s.season}-${s.week}-${s.clubId}`} style={{ display: "grid", gridTemplateColumns: "28px minmax(0,1fr) auto", gap: 10, alignItems: "center" }}>
            <span className="muted mono" style={{ fontSize: 13 }}>{i + 1}</span>
            <TeamWho L={L} season={s.season} clubId={s.clubId} size={28} sub={`${s.season} wk ${s.week}${s.isPlayoff ? " · playoffs" : ""}${vs ? ` · vs ${L.team(s.season, s.oppId)?.name}` : ""}`} />
            <span className="num" style={{ fontSize: 15 }}>{value(s)}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

type SRow = { s: { year: number }; x: ReturnType<typeof standings>[number]; games: number };
function SeasonList({ L, title, rows, value }: { L: League; title: string; rows: SRow[]; value: (x: SRow["x"], games: number) => string }) {
  return (
    <div>
      <h3 className="subhead">{title}</h3>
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
