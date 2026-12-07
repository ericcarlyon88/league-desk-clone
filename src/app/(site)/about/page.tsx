import { league } from "@/config/league";
import { incompleteYearsText, statCorrections } from "@/lib/data/lineup-status";
import { signedPts } from "@/lib/site/format";
import { getLeague } from "@/lib/site/model";
import { PageHead, Sec } from "@/components/site/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "About the numbers" };

export default async function About() {
  const cfg = league();
  const L = await getLeague();
  const gapYears = incompleteYearsText(L.games);
  const corrections = statCorrections(L.games);
  const first = L.seasons[L.seasons.length - 1]?.year ?? cfg.firstSeason;
  return (
    <>
      <PageHead title="About the numbers" lede={`Where every number on ${cfg.siteName} comes from, and what it won't show.`} />
      <Sec title="Checked against ESPN">
        <ul className="rules">
          <li><span>Every season from {first} on is re-imported from ESPN league {cfg.espnLeagueId}. A season appears only after every game adds up to ESPN&rsquo;s own team records and totals.</span></li>
          <li><span>Points are stored to the hundredth and added exactly, never rounded along the way.</span></li>
          <li><span>The current season updates when the Tuesday refresh checks the week. Games still being played stay on ESPN until then.</span></li>
          <li><span>Champion, runner-up, final places and the Sacko are ESPN&rsquo;s own final ranks.</span></li>
          <li>
            <span>
              <b>Stat corrections.</b> ESPN sometimes changes a player&rsquo;s stats after a game has been scored, but keeps the game&rsquo;s score. The score stays the official result, and players&rsquo; points are ESPN&rsquo;s current ones. The difference is shown on that game as &ldquo;ESPN stat correction after the game&rdquo;, and only when ESPN&rsquo;s own stat tally for the team that week explains it to the hundredth; any other difference keeps the season off the site.
              {corrections.length > 0 && <> So far: {corrections.map((c) => `${c.season} week ${c.week}, ${L.team(c.season, c.clubId)?.name ?? `club ${c.clubId}`} ${signedPts(c.correctionCenti)}`).join("; ")}.</>}
            </span>
          </li>
        </ul>
      </Sec>
      <Sec title="What isn't shown">
        <ul className="rules">
          {gapYears && <li><span><b>Incomplete lineups.</b> ESPN&rsquo;s history for {gapYears} is missing some players who later left a team. Those team-weeks are marked &ldquo;lineup incomplete&rdquo;: their scores and records are exact, but player points aren&rsquo;t shown or totalled.</span></li>}
          <li><span><b>Bench and projections</b> exist from 2018 on, so lineup efficiency and projection-based stats start there.</span></li>
          <li><span><b>Moves</b> (adds, drops, trades) are shown only for seasons where ESPN&rsquo;s transaction history matches its own per-team counts: 2018 on.</span></li>
        </ul>
      </Sec>
      <Sec title="Terms">
        <dl className="facts">
          <dt>All-play</dt><dd>Your record if you&rsquo;d played every team every week.</dd>
          <dt>Expected wins</dt><dd>Each week, the share of other teams you outscored. Added up, it&rsquo;s the wins an average schedule gives.</dd>
          <dt>Luck</dt><dd>Actual wins minus expected wins. Positive means the schedule helped.</dd>
          <dt>Swing</dt><dd>How much a team&rsquo;s weekly scores vary (standard deviation).</dd>
          <dt>Lineup efficiency</dt><dd>Points your starters scored as a share of the best legal lineup from your roster.</dd>
          <dt>Playoff chances</dt><dd>A simulation of the rest of the season, not a promise. The playoff chances page explains the method.</dd>
        </dl>
      </Sec>
    </>
  );
}
