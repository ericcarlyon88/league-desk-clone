/** One team's season for the drawer (TeamFiles): the record, its playoff chances and every game. Verified data only. */
import Link from "next/link";
import type { League } from "@/lib/site/model";
import type { StandingRow } from "@/lib/site/derive";
import type { TeamOdds } from "@/lib/analytics/playoff-odds";
import { pct, pts, record } from "@/lib/site/format";
import { TeamLogo } from "./TeamLogo";
import { Tide } from "./moments";

export function teamFile(L: League, year: number, row: StandingRow, odds?: TeamOdds, place?: string) {
  const t = row.team;
  const s = L.season(year)!;
  const games = L.gamesOf(year)
    .filter((g) => !g.isPlayoff && g.awayClubId !== null && g.winner !== "undecided" && g.matchupPeriod <= s.standingsThrough && (g.homeClubId === t.clubId || g.awayClubId === t.clubId))
    .sort((a, b) => a.matchupPeriod - b.matchupPeriod);
  const certain = odds ? odds.inEveryRun || odds.outEveryRun : false;
  const played = row.stats.wins + row.stats.losses + row.stats.ties;
  return {
    title: t.name,
    body: (
      <>
        <div className="who" style={{ alignItems: "center" }}>
          <TeamLogo L={L} name={t.name} size={56} />
          <span>
            <b>{L.owner(t.ownerId)?.name ?? t.ownerName}</b>
            <small>{place ?? `Seed ${row.rank}`}</small>
          </span>
        </div>
        <div className="tf-kv">
          <div><span>Record</span><b>{record(row.stats.wins, row.stats.losses, row.stats.ties)}</b></div>
          <div><span>Streak</span><b>{row.streak || "—"}</b></div>
          <div><span>Games</span><b>{played}</b></div>
          <div><span>Points for</span><b>{pts(row.stats.pointsForCenti)}</b></div>
          <div><span>Against</span><b>{pts(row.stats.pointsAgainstCenti)}</b></div>
          <div><span>Seed</span><b>{row.rank}</b></div>
        </div>
        {odds && (
          <div className="panel tides" style={{ margin: 0 }}>
            <div><Tide p={odds.playoffs} text={pct(odds.playoffs, certain)} label="Playoffs" /><span className="lbl">Playoffs</span></div>
            <div><Tide p={odds.bye} text={pct(odds.bye)} label="Bye" /><span className="lbl">Bye</span></div>
            <div><Tide p={odds.title} text={pct(odds.title)} label="Title" /><span className="lbl">Title</span></div>
          </div>
        )}
        <p className="tf-sub">Every game</p>
        <ul className="tf-games">
          {games.map((g) => {
            const home = g.homeClubId === t.clubId;
            const me = home ? g.homePointsCenti : g.awayPointsCenti;
            const them = home ? g.awayPointsCenti : g.homePointsCenti;
            const opp = L.team(year, home ? g.awayClubId : g.homeClubId);
            const res = g.winner === "tie" ? "T" : (g.winner === "home") === home ? "W" : "L";
            return (
              <li key={g.matchupPeriod}>
                <Link className="num muted" href={`/seasons/${year}?week=${g.matchupPeriod}&tab=results`}>Wk {g.matchupPeriod}</Link>
                <span className={`wl ${res === "W" ? "w" : res === "L" ? "l" : ""}`}>{res}</span>
                <span>vs {opp?.name ?? "—"}{g.decidedByTiebreak && <small className="muted"> (tiebreak)</small>}</span>
                <span className="sc">{pts(me)} – {pts(them)}</span>
              </li>
            );
          })}
        </ul>
        <p className="tnote" style={{ marginTop: 12 }}>
          {t.ownerId != null && <Link href={`/owners/${t.ownerId}`}>Owner page</Link>} · <Link href={`/seasons/${year}`}>{year} season</Link>
        </p>
      </>
    ),
  };
}
