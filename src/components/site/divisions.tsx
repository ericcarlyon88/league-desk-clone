/** Standings split by division: each division's teams in ESPN's seed order, with division record and games back. */
import { splits } from "@/lib/analytics/splits";
import type { League, SeasonInfo } from "@/lib/site/model";
import type { StandingRow } from "@/lib/site/derive";
import { pts, record } from "@/lib/site/format";
import { TeamWho } from "./ui";

/** A division's short label for tight columns: "East" → "E". Falls back to the full name when initials would clash. */
export function divisionLabel(s: SeasonInfo, id: number | null | undefined, short = false): string {
  const d = s.divisions.find((x) => x.id === id);
  if (!d) return "—";
  if (!short) return d.name;
  const initial = d.name.trim()[0]?.toUpperCase() ?? "?";
  return s.divisions.filter((x) => x.name.trim()[0]?.toUpperCase() === initial).length > 1 ? d.name : initial;
}

export const hasDivisions = (s: SeasonInfo) => s.divisions.length > 1;

/** Games back of the leader: half the difference in (wins − losses). */
export function gamesBack(leader: { wins: number; losses: number }, team: { wins: number; losses: number }): number {
  return (leader.wins - team.wins + (team.losses - leader.losses)) / 2;
}

export function DivisionStandings({ L, s, rows }: { L: League; s: SeasonInfo; rows: StandingRow[] }) {
  if (!hasDivisions(s)) return null;
  const sp = new Map(splits(L.gamesOf(s.year), s.standingsThrough, (c) => L.team(s.year, c)?.divisionId).map((x) => [x.clubId, x]));
  return (
    <div className="grid" style={{ "--min": "min(100%, 420px)" } as React.CSSProperties}>
      {s.divisions.map((d) => {
        const mine = rows.filter((r) => r.team.divisionId === d.id);
        if (!mine.length) return null;
        const lead = mine[0]!;
        return (
          <div key={d.id}>
            <h3 className="subhead" style={{ marginTop: 0 }}>{d.name}</h3>
            <div className="tbl">
              <table style={{ "--tmin": "400px" } as React.CSSProperties}>
                <caption className="sr">{`${s.year} ${d.name} division standings`}</caption>
                <thead>
                  <tr>
                    <th scope="col">Team</th>
                    <th scope="col" className="num">W-L</th>
                    <th scope="col" className="num" title="Record against the rest of the division">Div</th>
                    <th scope="col" className="num" title="Games behind the division leader">GB</th>
                    <th scope="col" className="num">PF</th>
                    <th scope="col" className="num" title="ESPN's playoff seed">Seed</th>
                  </tr>
                </thead>
                <tbody>
                  {mine.map((r, i) => {
                    const dv = sp.get(r.team.clubId)?.division;
                    const gb = gamesBack(lead.stats, r.stats);
                    return (
                      <tr key={r.team.clubId}>
                        <td>
                          <TeamWho L={L} season={s.year} clubId={r.team.clubId} />
                          {i === 0 && <span className="tag gold" style={{ marginTop: 4 }}>{s.complete ? "Division winner" : "Leads division"}</span>}
                        </td>
                        <td className="num">{record(r.stats.wins, r.stats.losses, r.stats.ties)}</td>
                        <td className="num">{dv ? record(dv.w, dv.l, dv.t) : "—"}</td>
                        <td className="num">{i === 0 ? "—" : gb.toFixed(gb % 1 ? 1 : 0)}</td>
                        <td className="num">{pts(r.stats.pointsForCenti)}</td>
                        <td className="num">{r.rank}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        );
      })}
    </div>
  );
}
