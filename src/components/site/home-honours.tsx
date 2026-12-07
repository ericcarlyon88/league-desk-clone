/**
 * Home page pieces for the honours: the MVP and Manager of the Year races while a season is being played, and the
 * latest names engraved on the Trophy case.
 */
import { relabelDivisions } from "@/lib/hardware/league-names";
import { league } from "@/config/league";
import Link from "next/link";
import { TeamLogo, latestTeamName } from "@/components/site/TeamLogo";
import type { League } from "@/lib/site/model";
import type { HonoursYearView } from "@/lib/hardware/honours-view";
import type { Holding } from "@/lib/hardware/holdings";
import { Chip, Sec } from "@/components/site/ui";

export function AwardRaces({ L, h }: { L: League; h: HonoursYearView | undefined }) {
  if (!h || h.final || !h.mvp) return null;
  const mvps = [{ ...h.mvp, owner: h.mvp.owner }, ...h.runners];
  return (
    <Sec id="races" title={`${h.year} award races`} more={{ href: "/hardware?tab=honours", label: "Every race" }} note={`Through week ${h.through}. The awards are given when the regular season is verified.`}>
      <div className="races">
        <div className="race">
          <h3>Season MVP</h3>
          <ol>
            {mvps.map((m) => (
              <li key={m.playerId}>
                <Link href={`/players/${m.playerId}`}><b>{m.name}</b></Link>
                <span className="muted"> {m.pos} · {m.owner}</span>
                <span className="num">+{m.wa.toFixed(2)}</span>
              </li>
            ))}
          </ol>
          <p className="tnote">Wins added: how many more games his teams won with him than with a typical starter.</p>
        </div>
        {h.moty && (
          <div className="race">
            <h3>Manager of the Year</h3>
            <p className="race-lead">
              {h.moty.team ? <TeamLogo L={L} name={h.moty.team} size={40} /> : null}
              <span>
                {h.moty.ownerId != null ? <Link href={`/owners/${h.moty.ownerId}`}><b>{h.moty.owner}</b></Link> : <b>{h.moty.owner}</b>}
                <span className="muted"> · {h.moty.team} · {h.moty.rec}</span>
              </span>
            </p>
            <p className="tnote">Leading on record, points and all-play together: #{h.moty.ranks[0]}, #{h.moty.ranks[1]} and #{h.moty.ranks[2]}.</p>
          </div>
        )}
      </div>
    </Sec>
  );
}

const SETS = () => [
  { id: "champion-banner", key: "league", label: league().trophyName },
  { id: "division-banner-east", key: "east", label: relabelDivisions("East Division") },
  { id: "division-banner-west", key: "west", label: relabelDivisions("West Division") },
];

/** The newest finished season's champions, as engraved on the Trophy case. */
export function NewlyEngraved({ L, holdings }: { L: League; holdings: Holding[] }) {
  const year = Math.max(0, ...holdings.filter((x) => x.awardId === "champion-banner").map((x) => x.season));
  if (!year) return null;
  const plates = SETS().flatMap((s) => {
    const g = holdings.find((x) => x.awardId === s.id && x.season === year);
    return g ? [{ ...s, ownerId: g.ownerId, team: L.team(year, g.clubId)?.name ?? "" }] : [];
  });
  return (
    <Sec id="engraved" title={`Engraved for ${year}`} more={{ href: "/trophy-case", label: "The Trophy case" }}>
      <div className="plates">
        {plates.map((p) => (
          <Link key={p.key} className={`plate-card ${p.key}`} href={`/trophy-case?set=${p.key}&year=${year}`}>
            <small>{p.label}</small>
            <b>{L.owner(p.ownerId)?.name ?? "—"}</b>
            <span>{p.team}</span>
          </Link>
        ))}
      </div>
    </Sec>
  );
}

/** The week's most valuable player (Wins Added that week), with the earlier weeks of the season below. */
export function PlayerOfTheWeek({ L, year, stars }: { L: League; year: number; stars: { week: number; playerId: number; name: string; position: string; clubId: number; pts: number; wa: number; swing: boolean }[] }) {
  const last = stars[stars.length - 1];
  if (!last) return null;
  const owner = (club: number) => L.owner(L.team(year, club)?.ownerId)?.name ?? L.team(year, club)?.name ?? "";
  return (
    <Sec id="potw" title={`Week ${last.week} player of the week`} note="The quarterback, back, receiver or tight end who added the most to his team's chance of winning that week, against every score in the league.">
      <div className="potw">
        <div className="potw-main">
          <Link href={`/players/${last.playerId}`}><b>{last.name}</b></Link>
          <span className="muted">{last.position} · {owner(last.clubId)}</span>
          <span>{(last.pts / 100).toFixed(2)} pts · +{last.wa.toFixed(2)} wins added{last.swing ? " · turned a loss into a win" : ""}</span>
        </div>
        {stars.length > 1 && (
          <ol className="potw-past" reversed>
            {[...stars].reverse().slice(1, 6).map((x) => (
              <li key={x.week}>
                <span className="muted">Wk {x.week}</span> <Link href={`/players/${x.playerId}`}>{x.name}</Link> <span className="muted">{owner(x.clubId)}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </Sec>
  );
}
