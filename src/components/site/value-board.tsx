/**
 * Draft picks and pickups ranked by Wins Added: how many more games a player won for the team that picked him up
 * than a typical starter at his position would have (regular season, complete lineups; the same measure as the
 * Season MVP). Never started = 0.
 */
import Link from "next/link";
import type { League } from "@/lib/site/model";
import type { PlayerValue } from "@/lib/hardware/honours";
import { pts } from "@/lib/site/format";
import { TeamWho } from "@/components/site/ui";

type Row = { key: string; playerId: number; name: string; pos: string | null; clubId: number; wa: number; pts: number; weeks: number; tag: string };

const lookup = (values: PlayerValue[]) => {
  const m = new Map(values.map((v) => [`${v.clubId}:${v.playerId}`, v]));
  return (clubId: number, playerId: number) => m.get(`${clubId}:${playerId}`);
};

function Table({ L, year, rows, caption }: { L: League; year: number; rows: Row[]; caption: string }) {
  return (
    <div className="tbl">
      <table style={{ "--tmin": "520px" } as React.CSSProperties}>
        <caption className="sr">{caption}</caption>
        <thead><tr><th>Player</th><th>Team</th><th className="num">Wins added</th><th className="num">Started pts</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key}>
              <td><Link href={`/players/${r.playerId}`}><b>{r.name}</b></Link> <span className="muted">{r.pos ?? ""} · {r.tag}</span></td>
              <td><TeamWho L={L} season={year} clubId={r.clubId} size={28} /></td>
              <td className={`num ${r.wa > 0 ? "w" : r.wa < 0 ? "l" : ""}`}>{r.wa > 0 ? "+" : ""}{r.wa.toFixed(2)}</td>
              <td className="num">{r.weeks ? `${pts(r.pts)} (${r.weeks})` : "never started"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function DraftValue({ L, year, picks, values, only }: { L: League; year: number; picks: { overallPick: number; round: number; clubId: number; playerId: number; playerName: string; position: string | null }[]; values: PlayerValue[] | null; only?: number }) {
  if (!values || !picks.length) return null;
  const get = lookup(values);
  const rows: (Row & { round: number })[] = picks
    .filter((p) => only === undefined || p.clubId === only)
    .map((p) => {
      const v = get(p.clubId, p.playerId);
      return { key: String(p.overallPick), playerId: p.playerId, name: p.playerName, pos: p.position, clubId: p.clubId, wa: v?.wa ?? 0, pts: v?.pts ?? 0, weeks: v?.weeks ?? 0, tag: `round ${p.round}, pick ${p.overallPick}`, round: p.round };
    });
  const best = [...rows].sort((a, b) => b.wa - a.wa).slice(0, 10);
  const steals = rows.filter((r) => r.round >= 8 && r.wa > 0).sort((a, b) => b.wa - a.wa).slice(0, 5);
  const misses = rows.filter((r) => r.round <= 3).sort((a, b) => a.wa - b.wa).slice(0, 5);
  return (
    <>
      <h3 className="subhead" style={{ marginTop: 0 }}>Best picks, by wins added</h3>
      <p className="tnote" style={{ marginTop: 0 }}>Wins added: how many more games the player won for the team that drafted him than a typical starter at his position would have (regular season). The same measure as the Season MVP.</p>
      <Table L={L} year={year} rows={best} caption={`${year} best draft picks by wins added`} />
      <>
        {steals.length > 0 && (
          <div>
            <h3 className="subhead">Late-round steals (round 8 on)</h3>
            <Table L={L} year={year} rows={steals} caption={`${year} late-round steals`} />
          </div>
        )}
        {misses.length > 0 && (
          <div>
            <h3 className="subhead">Early-round misses (rounds 1 to 3)</h3>
            <Table L={L} year={year} rows={misses} caption={`${year} early-round misses`} />
          </div>
        )}
      </>
    </>
  );
}

export function PickupValue({ L, year, adds, values, only }: { L: League; year: number; adds: { clubId: number; playerId: number; name: string; pos: string | null; week: number }[]; values: PlayerValue[] | null; only?: number }) {
  if (!values || !adds.length) return null;
  const get = lookup(values);
  const rows: Row[] = adds
    .filter((a) => only === undefined || a.clubId === only)
    .map((a) => {
      const v = get(a.clubId, a.playerId);
      return { key: `${a.clubId}:${a.playerId}`, playerId: a.playerId, name: a.name, pos: a.pos, clubId: a.clubId, wa: v?.wa ?? 0, pts: v?.pts ?? 0, weeks: v?.weeks ?? 0, tag: `added week ${a.week}` };
    })
    .filter((r) => r.weeks > 0)
    .sort((a, b) => b.wa - a.wa)
    .slice(0, 10);
  if (!rows.length) return null;
  return (
    <>
      <h3 className="subhead">Best pickups, by wins added</h3>
      <p className="tnote" style={{ marginTop: 0 }}>Waiver and free-agent adds, ranked by the wins they added for the team that picked them up.</p>
      <Table L={L} year={year} rows={rows} caption={`${year} best pickups by wins added`} />
    </>
  );
}
