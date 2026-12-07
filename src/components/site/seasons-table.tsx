import Link from "next/link";
import { incompleteYearsText } from "@/lib/data/lineup-status";
import type { League } from "@/lib/site/model";
import { standings } from "@/lib/site/derive";
import { pts, record } from "@/lib/site/format";
import { TeamWho } from "@/components/site/ui";
import { anyIncomplete } from "@/lib/data/lineup-status";

/** Every season with its champion, runner-up, top seed, points leader and last place (Records › Seasons). */
export function SeasonsTable({ L }: { L: League }) {
  const champs = L.seasons.filter((s) => s.complete).length;
  const gapYears = incompleteYearsText(L.games);
  return (
    <div className="sec">
      <ol className="season-list" aria-label="Every season with its champion, runner-up, top seed, points leader and last place">
        {L.seasons.map((s) => {
          const rows = standings(L, s.year);
          const seed1 = rows.find((r) => r.team.playoffSeed === 1) ?? rows[0];
          const pf = [...rows].sort((a, b) => b.stats.pointsForCenti - a.stats.pointsForCenti)[0];
          const by = (rank: number) => L.teamsOf(s.year).find((t) => t.finalRank === rank);
          const incomplete = L.gamesOf(s.year).filter((g) => anyIncomplete([g])).length;
          const slots: [string, React.ReactNode][] = [
            ["Champion", s.complete ? <TeamWho L={L} season={s.year} clubId={s.championClubId} /> : <span className="tag live">In progress · wk {s.standingsThrough}</span>],
            ["Runner-up", s.complete ? <TeamWho L={L} season={s.year} clubId={by(2)?.clubId} /> : <span className="muted">—</span>],
            ["#1 seed", seed1 ? <TeamWho L={L} season={s.year} clubId={seed1.team.clubId} sub={record(seed1.stats.wins, seed1.stats.losses, seed1.stats.ties)} /> : <span className="muted">—</span>],
            ["Most points", pf ? <TeamWho L={L} season={s.year} clubId={pf.team.clubId} sub={pts(pf.stats.pointsForCenti)} /> : <span className="muted">—</span>],
            ["Sacko", s.complete ? <TeamWho L={L} season={s.year} clubId={by(s.teamCount)?.clubId} /> : <span className="muted">—</span>],
          ];
          return (
            <li key={s.year} className="season-card">
              <div className="season-hd">
                <Link href={`/seasons/${s.year}`} className="yr">{s.year}</Link>
                <span className="muted">{s.teamCount} teams</span>
                <div className="tags">
                  <span className="tag ok">Matches ESPN</span>
                  {incomplete > 0 && <span className="inc">{incomplete} games with an incomplete lineup</span>}
                </div>
              </div>
              <dl className="season-slots">
                {slots.map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            </li>
          );
        })}
      </ol>
      <p className="tnote">
        {champs} finished seasons.{gapYears && <> ESPN&rsquo;s history for {gapYears} is missing some players who later left a team, so a few of those weeks have an incomplete lineup: their scores and records are exact, but player points are not shown for them.</>}
      </p>
    </div>
  );
}
