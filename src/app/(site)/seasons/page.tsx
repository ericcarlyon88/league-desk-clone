import Link from "next/link";
import { getLeague } from "@/lib/site/model";
import { standings } from "@/lib/site/derive";
import { pts, record } from "@/lib/site/format";
import { EmptyState, PageHead, TeamWho } from "@/components/site/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Seasons" };

export default async function Seasons() {
  const L = await getLeague();
  if (!L.seasons.length) return <PageHead title="Seasons"><EmptyState title="No verified seasons yet">Seasons appear once the import has checked them against ESPN.</EmptyState></PageHead>;
  const first = L.seasons[L.seasons.length - 1]!.year;
  const champs = L.seasons.filter((s) => s.complete).length;
  return (
    <>
      <PageHead
        kicker={`${L.seasons.length} seasons · ${first} to ${L.seasons[0]!.year}`}
        title="Seasons"
        lede="Every season of the league, re-imported from ESPN and checked game by game. Champion, runner-up and Sacko are ESPN's own final ranks."
      />
      <div className="sec">
        <div className="tbl">
          <table style={{ "--tmin": "980px" } as React.CSSProperties}>
            <caption className="sr">Every season with its champion, runner-up, top seed, points leader and last place</caption>
            <thead>
              <tr>
                <th scope="col">Season</th>
                <th scope="col">Champion</th>
                <th scope="col">Runner-up</th>
                <th scope="col">#1 seed</th>
                <th scope="col">Most points</th>
                <th scope="col">Sacko</th>
                <th scope="col">Checked</th>
              </tr>
            </thead>
            <tbody>
              {L.seasons.map((s) => {
                const rows = standings(L, s.year);
                const seed1 = rows.find((r) => r.team.playoffSeed === 1) ?? rows[0];
                const pf = [...rows].sort((a, b) => b.stats.pointsForCenti - a.stats.pointsForCenti)[0];
                const by = (rank: number) => L.teamsOf(s.year).find((t) => t.finalRank === rank);
                const incomplete = L.gamesOf(s.year).filter((g) => g.homeLineupComplete === false || g.awayLineupComplete === false).length;
                return (
                  <tr key={s.year}>
                    <td>
                      <Link href={`/seasons/${s.year}`} style={{ font: "800 26px/1 var(--display)" }}>{s.year}</Link>
                      <div className="muted" style={{ fontSize: 13 }}>{s.teamCount} teams</div>
                    </td>
                    <td>{s.complete ? <TeamWho L={L} season={s.year} clubId={s.championClubId} /> : <span className="tag live">In progress · wk {s.standingsThrough}</span>}</td>
                    <td>{s.complete ? <TeamWho L={L} season={s.year} clubId={by(2)?.clubId} /> : <span className="muted">—</span>}</td>
                    <td>{seed1 ? <TeamWho L={L} season={s.year} clubId={seed1.team.clubId} sub={record(seed1.stats.wins, seed1.stats.losses, seed1.stats.ties)} /> : "—"}</td>
                    <td>{pf ? <TeamWho L={L} season={s.year} clubId={pf.team.clubId} sub={pts(pf.stats.pointsForCenti)} /> : "—"}</td>
                    <td>{s.complete ? <TeamWho L={L} season={s.year} clubId={by(s.teamCount)?.clubId} /> : <span className="muted">—</span>}</td>
                    <td>
                      <div className="tags">
                        <span className="tag ok">Matches ESPN</span>
                        {incomplete > 0 && <span className="inc">{incomplete} games with an incomplete lineup</span>}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="tnote">
          {champs} finished seasons. ESPN&rsquo;s history for 2013 to 2016 is missing some players who later left a team, so a few of those weeks have an incomplete lineup: their scores and records are exact, but player points are not shown for them.
        </p>
      </div>
    </>
  );
}
