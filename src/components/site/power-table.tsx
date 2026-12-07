/** Power Rankings: rank, movement, power score, record and one line on why. The formula is spelled out above it. */
import Link from "next/link";
import type { League } from "@/lib/site/model";
import { POWER_WEIGHTS, type PowerRow } from "@/lib/site/power";
import { record } from "@/lib/site/format";
import { TeamWho } from "@/components/site/ui";

const ord = (n: number) => `${n}${n % 10 === 1 && n % 100 !== 11 ? "st" : n % 10 === 2 && n % 100 !== 12 ? "nd" : n % 10 === 3 && n % 100 !== 13 ? "rd" : "th"}`;

export function PowerExplainer() {
  return (
    <div className="explain">
      <p><b>What this is:</b> how strong each team is right now, not just its record. Each team gets a power score from 0 to 100, made of:</p>
      <ul className="weights">
        {POWER_WEIGHTS.map((w) => (
          <li key={w.key}><b>{Math.round(w.weight * 100)}%</b> {w.label}: {w.help}</li>
        ))}
      </ul>
      <p className="tnote">Each part is scaled so the league&rsquo;s best team scores full marks and the worst scores none. All-play counts most because it removes schedule luck: a team that would beat most of the league most weeks is strong even if it lost close games. The arrow shows places gained or lost since last week. <Link href="/league#power">More on the formula</Link></p>
    </div>
  );
}

export function PowerTable({ L, year, rows, through }: { L: League; year: number; rows: PowerRow[]; through: number }) {
  return (
    <ol className="power" aria-label={`${year} power rankings through week ${through}`}>
      {rows.map((r) => (
        <li key={r.clubId} className="power-row">
          <span className="power-rk">{r.rank}</span>
          <span className={`power-mv ${r.move && r.move > 0 ? "up" : r.move && r.move < 0 ? "down" : ""}`} aria-label={r.move ? `${r.move > 0 ? "up" : "down"} ${Math.abs(r.move)} since last week` : "no change since last week"}>
            {r.move === null ? "" : r.move > 0 ? `▲${r.move}` : r.move < 0 ? `▼${-r.move}` : "–"}
          </span>
          <span className="power-team">
            <TeamWho L={L} season={year} clubId={r.clubId} size={32} />
          </span>
          <span className="power-score">
            <b>{r.score.toFixed(1)}</b>
            <i style={{ width: `${r.score}%` }} aria-hidden />
          </span>
          <span className="power-why">
            <span className="muted">{record(r.wins, r.losses, r.ties)} · </span>
            {r.why}
            <small>{POWER_WEIGHTS.map((w) => `${w.label} ${ord(r.ranks[w.key])}`).join(" · ")}</small>
          </span>
        </li>
      ))}
    </ol>
  );
}
