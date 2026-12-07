import Link from "next/link";
import { getDb } from "@/db/client";
import { league } from "@/config/league";
import { verifiedSeasons } from "@/lib/data/league";
import { incompleteYearsText } from "@/lib/data/lineup-status";
import { getLeague } from "@/lib/site/model";
import { leagueInfo, GROUPS } from "@/lib/site/league-info";
import { POWER_WEIGHTS } from "@/lib/site/power";
import { getShowHardwarePoints } from "@/lib/settings";
import { EmptyState, PageHead, Sec } from "@/components/site/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "League info" };

const pt = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n)}`;

/** The league's settings (from ESPN), and the site's own rules: hardware, honours and Power Rankings. */
export default async function LeagueInfo() {
  const db = await getDb();
  const cfg = league();
  const [list, showPoints, L] = await Promise.all([verifiedSeasons(db), getShowHardwarePoints(db), getLeague()]);
  const gapYears = incompleteYearsText(L.games);
  const s = list[0];
  const info = s ? leagueInfo(s.year, s.settings) : null;

  return (
    <>
      <PageHead
        kicker={`${cfg.leagueName} · since ${cfg.firstSeason}`}
        title="League info"
        lede="How the league is set up on ESPN (scoring, lineups, the season, waivers and trades), and the site's own rules for hardware, honours and Power Rankings."
      >
        <nav className="jump jump-all" aria-label="On this page">
          <a href="#scoring">Scoring</a>
          <a href="#lineup">Lineup</a>
          <a href="#season">Season</a>
          <a href="#moves">Waivers and trades</a>
          <a href="#rules">Ground rules</a>
          <a href="#honours">Honours</a>
          <a href="#power">Power Rankings</a>
        </nav>
      </PageHead>

      {!info ? (
        <div className="sec"><EmptyState title="No settings yet">They appear once a season is imported from ESPN.</EmptyState></div>
      ) : (
        <>
          <Sec id="scoring" title={`Scoring${info.ppr ? ": full PPR" : ""}`} note={`ESPN's scoring for the ${info.year} season. ${info.ppr ? "PPR: every catch is worth a point. " : ""}Head-to-head on points.`}>
            <div className="score-groups">
              {info.scoring.map((g) => {
                const meta = GROUPS.find((x) => x.key === g.group)!;
                return (
                  <div key={g.group} className="score-group">
                    <h3>{meta.title}</h3>
                    <table>
                      <tbody>
                        {g.rows.map((r) => (
                          <tr key={r.label}>
                            <td>{r.label}</td>
                            <td className={`num ${r.points < 0 ? "l" : ""}`}>{pt(r.points)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {meta.note && <p className="tnote">{meta.note}</p>}
                  </div>
                );
              })}
            </div>
          </Sec>

          <Sec id="lineup" title="Lineup" note="Starters each week, plus the bench.">
            <ul className="lineup">
              {info.lineup.map((l) => (
                <li key={l.slot}><b>{l.count}</b> {l.slot}</li>
              ))}
            </ul>
          </Sec>

          <Sec id="season" title="Season format">
            <ul className="rules">
              {info.teams && <li><span><b>{info.teams} teams</b>{info.divisions.length ? ` in ${info.divisions.length} divisions: ${info.divisions.join(" and ")}.` : "."}</span></li>}
              {info.regularWeeks && <li><span><b>{info.regularWeeks}-week regular season</b>, one game a week.</span></li>}
              {info.playoffTeams && <li><span><b>{info.playoffTeams} teams make the playoffs.</b> Division winners are seeded first.</span></li>}
              <li><span><b>Ties:</b> {info.tieRule}</span></li>
            </ul>
          </Sec>

          <Sec id="moves" title="Waivers, trades and the draft">
            <ul className="rules">
              {[...info.waivers, ...info.trades, ...info.draft].map((x) => <li key={x}><span>{x}</span></li>)}
            </ul>
          </Sec>
        </>
      )}

      <Sec id="rules" title="Ground rules" note="How the site turns ESPN's results into records, trophies and honours.">
        <ul className="rules">
          <li><span><b>Verified seasons only.</b> A season&rsquo;s awards appear only after its scores add up to ESPN&rsquo;s own totals. Lineup awards also need that week&rsquo;s lineups to add up to every game score.</span></li>
          <li><span><b>Computed, never typed.</b> One rule per award, run over the whole history. If a rule can&rsquo;t be worked out exactly from the data (for example, projections before 2018), it gives nothing.</span></li>
          {gapYears && <li><span><b>Incomplete lineups are skipped.</b> Some {gapYears} weeks are missing players in ESPN&rsquo;s history. Lineup awards skip those team-weeks.</span></li>}
          <li><span><b>Trophies follow the owner, and they are permanent.</b> A paused award keeps every trophy already won; so does a retired one.</span></li>
          <li><span><b>Ties share.</b> Exact ties to the hundredth give the award to everyone tied.</span></li>
          <li><span><b>Founder</b> sits above every ranked tier: the original members still playing. It carries no points.</span></li>
          {showPoints && <li><span><b>Hardware Score</b> adds up the points of every award held; each milestone step adds its own points and Waiver Wire awards subtract. Ties break by more Champs Cups, then more Runner-up finishes, then fewer Sackos.</span></li>}
          <li><span>Where every number comes from, and what isn&rsquo;t shown: <Link href="/about">About the numbers</Link>.</span></li>
        </ul>
      </Sec>

      <Sec id="honours" title="How the honours are picked">
        <ul className="rules">
          <li><span><b>Season MVP, by Wins Added</b> (quarterbacks, running backs, receivers and tight ends): every week a player started, swap him for a typical starter at his position that week and measure how much his team&rsquo;s all-play win share drops, against every other score that week. Added up over the regular season. Points that decided games count most; points in blowouts count little. He&rsquo;s credited to the owner he added the most wins for. The best defence gets a note, not the award.</span></li>
          <li><span><b>Manager of the Year:</b> the best average rank across record, points scored and all-play record. Ties go to points scored.</span></li>
          <li><span><b>All-League First and Second Teams:</b> by points in weeks started. Each team has 1 QB, 2 RB, 3 WR, 1 TE, 1 FLEX, 1 K and 1 D/ST. FLEX is the most points from the FLEX slot by a back, receiver or tight end not already picked (2018 on, when ESPN records the slot). Each pick is credited to the owner who started him for the most points. On player pages the All-League badge steps up with career selections: 1&ndash;2, 3&ndash;4 with a laurel, 5 or more as an All-League Legend.</span></li>
          <li><span><b>Player of the week:</b> the quarterback, back, receiver or tight end with the most Wins Added that week alone.</span></li>
          <li><span><b>While a season is played</b> the honours show as races &ldquo;so far&rdquo;; they become awards once the regular season is verified.</span></li>
        </ul>
      </Sec>

      <Sec id="power" title="Power Rankings formula" note="On Hardware › Rankings. How strong each team is right now, not just its record.">
        <ul className="rules">
          {POWER_WEIGHTS.map((w) => (
            <li key={w.key}><span><b>{Math.round(w.weight * 100)}% {w.label}:</b> {w.help}.</span></li>
          ))}
          <li><span><b>Scaling:</b> each part is scaled so the league&rsquo;s best team gets full marks and the worst none, then the four are added by weight into a score out of 100.</span></li>
          <li><span><b>Why all-play counts most:</b> it compares your score with every team&rsquo;s every week, so it removes schedule luck. A team that loses close games but outscores most of the league is still strong.</span></li>
          <li><span><b>Movement</b> compares with the same formula a week earlier. Regular season, verified weeks only.</span></li>
        </ul>
      </Sec>
    </>
  );
}
