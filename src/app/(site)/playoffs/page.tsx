/**
 * /playoffs: everything about the playoffs in one place. The current picture (race, seeds or bracket), the bracket,
 * links to the chances, every past final, and each owner's playoff record. All from verified seasons and ESPN's
 * own seeds and final ranks.
 */
import Link from "next/link";
import { getLeague } from "@/lib/site/model";
import { finalGame, madePlayoffs, playoffRounds, standings } from "@/lib/site/derive";
import { plural, pts } from "@/lib/site/format";
import { seasonOdds, ODDS_FROM_WEEK } from "@/lib/site/odds";
import { seasonClinch } from "@/lib/site/clinch";
import { EmptyState, PageHead, Sec, TeamWho, Tile, Tiles } from "@/components/site/ui";
import { SortTable } from "@/components/site/client";
import { Bracket } from "@/components/site/bracket";
import { PlayoffPicture } from "@/components/site/home";

export const dynamic = "force-dynamic";
export const metadata = { title: "Playoffs" };

export default async function Playoffs() {
  const L = await getLeague();
  const s = L.current ?? [...L.seasons].sort((a, b) => b.year - a.year)[0];
  if (!s) {
    return (
      <PageHead title="Playoffs" lede="The bracket, the race for the spots and every past final.">
        <EmptyState title="Nothing to show yet">Once a season is verified against ESPN, its playoffs appear here.</EmptyState>
      </PageHead>
    );
  }
  const table = standings(L, s.year);
  const odds = seasonOdds(L);
  const clinch = seasonClinch(L);
  const phase = s.complete ? "Final" : s.standingsThrough >= s.regularWeeks ? "Playoffs under way" : "Race for the spots";
  // Before the first playoff week is verified the picture above already shows the seeds and first round.
  const hasBracket = playoffRounds(L, s.year).length > 0;
  const finished = L.seasons.filter((x) => x.complete).sort((a, b) => b.year - a.year);

  // Each owner's playoff record over finished seasons: trips, finals, titles. Counted from ESPN's seeds and final ranks.
  const per = new Map<number, { trips: number; finals: number; titles: number; seasons: number }>();
  for (const x of finished) {
    for (const t of L.teamsOf(x.year)) {
      if (t.ownerId == null) continue;
      const r = per.get(t.ownerId) ?? { trips: 0, finals: 0, titles: 0, seasons: 0 };
      r.seasons++;
      if (madePlayoffs(t, x)) r.trips++;
      if (t.finalRank === 1 || t.finalRank === 2) r.finals++;
      if (t.finalRank === 1) r.titles++;
      per.set(t.ownerId, r);
    }
  }

  return (
    <>
      <PageHead
        kicker={`${s.year} season · ${phase}`}
        title={`${s.year} playoffs`}
        lede={
          s.complete
            ? `The ${s.year} playoffs are over.`
            : s.standingsThrough >= s.regularWeeks
              ? `The regular season is over and the ${s.playoffTeams}-team field is set. Results are verified through week ${s.decidedThrough}.`
              : `${plural(s.regularWeeks - s.standingsThrough, "regular-season week")} left before the ${s.playoffTeams}-team bracket is set.`
        }
      >
        <Tiles>
          <Tile label="Playoff teams" value={String(s.playoffTeams)} />
          <Tile label="Titles decided" value={String(finished.length)} sub={finished.length ? `since ${finished[finished.length - 1]!.year}` : undefined} />
          {finished[0] && L.team(finished[0].year, finished[0].championClubId) && (
            <Tile hi label={`${finished[0].year} champion`} variant="s" value={L.team(finished[0].year, finished[0].championClubId)!.name} sub={L.team(finished[0].year, finished[0].championClubId)!.ownerName ?? ""} />
          )}
        </Tiles>
      </PageHead>

      <nav className="po-jump" aria-label="On this page">
        <a href="#champs">Picture</a>
        {hasBracket && <a href="#bracket">Bracket</a>}
        <Link href="/playoff-chances">Chances</Link>
        <a href="#history">Past finals</a>
        <a href="#records">Playoff records</a>
      </nav>

      <div className="po-top">
        <PlayoffPicture L={L} s={s} table={table} clinch={clinch} odds={odds} more={hasBracket ? { href: "#bracket", label: "Bracket below" } : { href: `/seasons/${s.year}?tab=standings`, label: "Standings" }} />
        <Sec id="race-links" title="Follow the race">
          <ul className="po-links">
            <li><Link href="/playoff-chances">Every team&rsquo;s chances<small>Playoffs, bye and title, from 20,000 simulated finishes{odds ? "" : ` (from week ${ODDS_FROM_WEEK} to the end of the regular season)`}</small></Link></li>
            <li><Link href="/playoff-chances#bubble-watch">Bubble watch<small>The teams either side of the cut line</small></Link></li>
            <li><Link href="/playoff-chances#key-games">Key games<small>The games that move the race most</small></Link></li>
            <li><Link href={`/seasons/${s.year}?tab=standings`}>Standings<small>The full table with the playoff line</small></Link></li>
          </ul>
        </Sec>
      </div>

      {hasBracket && (
        <Sec id="bracket" title={`${s.year} bracket`} more={{ href: `/seasons/${s.year}?tab=playoffs`, label: "Season page" }}>
          <Bracket L={L} year={s.year} />
        </Sec>
      )}

      <Sec id="history" title="Every final" note="Champion, runner-up and the title game score for every finished season. Places are ESPN's final ranks.">
        {finished.length ? (
          <ol className="po-finals">
            {finished.map((x) => {
              const g = finalGame(L, x.year);
              const champ = L.teamsOf(x.year).find((t) => t.finalRank === 1);
              const runner = L.teamsOf(x.year).find((t) => t.finalRank === 2);
              const score = (club: number | undefined) => (g && club != null ? (g.homeClubId === club ? g.homePointsCenti : g.awayClubId === club ? g.awayPointsCenti : null) : null);
              const cs = score(champ?.clubId), rs = score(runner?.clubId);
              return (
                <li key={x.year}>
                  <Link className="po-yr" href={`/seasons/${x.year}?tab=playoffs`}>{x.year}</Link>
                  <TeamWho L={L} season={x.year} clubId={champ?.clubId} sub={<>Champion{champ?.playoffSeed ? ` · seed ${champ.playoffSeed}` : ""}</>} />
                  <span className="po-score num">{cs != null && rs != null ? `${pts(cs)}–${pts(rs)}` : ""}</span>
                  <TeamWho L={L} season={x.year} clubId={runner?.clubId} sub={<>Runner-up{runner?.playoffSeed ? ` · seed ${runner.playoffSeed}` : ""}</>} />
                </li>
              );
            })}
          </ol>
        ) : (
          <EmptyState title="No finished seasons yet">Finals appear here once a season is complete and verified.</EmptyState>
        )}
      </Sec>

      <Sec id="records" title="Playoff records" note="Every owner over finished seasons: playoff trips, finals reached and titles won. Tap a column to sort.">
        {per.size ? (
          <SortTable
            caption="Playoff records by owner"
            initial="ti"
            cols={[
              { key: "o", label: "Owner", type: "text" },
              { key: "ti", label: "Titles", num: true },
              { key: "fi", label: "Finals", num: true },
              { key: "tr", label: "Playoff trips", num: true },
              { key: "se", label: "Seasons", num: true },
              { key: "rt", label: "Trip rate", num: true, title: "Playoff trips per season" },
            ]}
            rows={[...per.entries()].map(([id, r]) => ({
              key: String(id),
              values: [L.owner(id)?.name ?? "", r.titles * 1000 + r.finals, r.finals, r.trips, r.seasons, r.seasons ? r.trips / r.seasons : 0],
              cells: [
                <Link key="o" href={`/owners/${id}`}>{L.owner(id)?.name ?? "—"}</Link>,
                String(r.titles),
                String(r.finals),
                String(r.trips),
                String(r.seasons),
                r.seasons ? `${Math.round((r.trips / r.seasons) * 100)}%` : "—",
              ],
            }))}
          />
        ) : (
          <EmptyState title="No finished seasons yet">Records start once a season is complete.</EmptyState>
        )}
      </Sec>
    </>
  );
}
