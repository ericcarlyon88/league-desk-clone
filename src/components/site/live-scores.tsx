/** The week being played: ESPN's live (unofficial) scores, refreshed after each set of NFL games. */
import { league } from "@/config/league";
import type { League } from "@/lib/site/model";
import type { LiveScores as Scores } from "@/lib/espn/live-week";
import { pts } from "@/lib/site/format";
import { Sec, TeamWho } from "./ui";

const when = (d: Date, tz: string) => d.toLocaleString("en-US", { timeZone: tz, weekday: "short", hour: "numeric", minute: "2-digit" });

export function LiveScores({ L, live, id = "live" }: { L: League; live: { fetchedAt: Date; week: number; scores: Scores; next: Date | null }; id?: string }) {
  const tz = league().timezone;
  const season = live.scores.season;
  return (
    <Sec
      id={id}
      title={`Week ${live.week} live scores`}
      note={`Live from ESPN, unofficial: updated ${when(live.fetchedAt, tz)}${live.next ? `, next update ${when(live.next, tz)}` : ""}. Scores refresh after each set of NFL games and count in the standings once the week is final and checked.`}
    >
      <div className="grid" style={{ "--min": "300px" } as React.CSSProperties}>
        {live.scores.games.map((g) => {
          const lead = g.homeCenti === g.awayCenti ? null : g.homeCenti > g.awayCenti ? g.homeClubId : g.awayClubId;
          const sides: [number, number, number | null][] = [
            [g.homeClubId, g.homeCenti, g.homeProjCenti],
            [g.awayClubId, g.awayCenti, g.awayProjCenti],
          ];
          return (
            <article key={`${g.homeClubId}-${g.awayClubId}`} className="mu compact live">
              {sides.map(([club, score, proj]) => (
                <div key={club} className={`side ${lead === null ? "" : lead === club ? "won" : "lost"}`}>
                  <div>
                    <TeamWho L={L} season={season} clubId={club} size={28} />
                    {proj !== null && proj !== score && <div className="top">Projected {pts(proj)}</div>}
                  </div>
                  <div className="sc">{pts(score)}</div>
                </div>
              ))}
              <div className="foot">
                <span className="tag live">Live · unofficial</span>
                <span>{lead === null ? "Tied" : `${L.team(season, lead)?.name ?? "Leader"} by ${pts(Math.abs(g.homeCenti - g.awayCenti))}`}</span>
              </div>
            </article>
          );
        })}
      </div>
    </Sec>
  );
}
