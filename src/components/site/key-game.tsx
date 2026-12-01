/** A remaining game with its playoff stakes: Key Playoff Game (★★★) or Game to Watch (★★), red-bordered. */
import Link from "next/link";
import type { KeyGame } from "@/lib/analytics/key-games";
import type { League } from "@/lib/site/model";
import { pct, record } from "@/lib/site/format";
import { ClinchTag, TeamWho } from "./ui";
import { clinchLabel, seasonClinch } from "@/lib/site/clinch";

export const LEVEL_LABEL = { key: "Key Playoff Game", watch: "Game to Watch" } as const;

function Stars({ level }: { level: "key" | "watch" }) {
  return <span className="kg-stars" aria-hidden>{level === "key" ? "★★★" : "★★"}</span>;
}

export function KeyGameBadge({ level }: { level: "key" | "watch" }) {
  return (
    <span className={`kg-badge ${level}`}>
      <Stars level={level} /> {LEVEL_LABEL[level]}
    </span>
  );
}

export function KeyGameCard({ L, season, k, compact }: { L: League; season: number; k: KeyGame; compact?: boolean }) {
  const level = k.level ?? "watch";
  const [h, a] = k.sides;
  const name = (c: number) => L.team(season, c)?.name ?? "A team";
  const seed = (c: number) => L.team(season, c)?.playoffSeed;
  const ho = L.team(season, h.clubId)?.ownerId, ao = L.team(season, a.clubId)?.ownerId;
  const h2h = ho != null && ao != null ? L.h2h.find((x) => x.ownerId === ho && x.opponentId === ao) : undefined;
  const rows = [
    { c: h.clubId, now: h.now, ifH: h.ifWin.playoffs, ifA: h.ifLose.playoffs, side: true },
    { c: a.clubId, now: a.now, ifH: a.ifLose.playoffs, ifA: a.ifWin.playoffs, side: true },
    ...k.affected.slice(0, compact ? 3 : 8).map((x) => ({ c: x.clubId, now: x.now, ifH: x.ifHomeWins, ifA: x.ifAwayWins, side: false })),
  ];
  const cell = (v: number, other: number) => <td className={`num ${v > other + 0.005 ? "w" : v < other - 0.005 ? "l" : ""}`}>{pct(v, v === 0 || v === 1)}</td>;
  return (
    <article className={`keygame ${level}`} aria-label={`${LEVEL_LABEL[level]}, week ${k.week}: ${name(h.clubId)} vs ${name(a.clubId)}`}>
      <header className="kg-head">
        <KeyGameBadge level={level} />
        <span className="kg-meta">Week {k.week} · swing {Math.round(k.swing * 100)} pts</span>
      </header>
      <div className="kg-teams">
        {[h, a].map((s) => (
          <div key={s.clubId} className="kg-team">
            <div>
              <TeamWho L={L} season={season} clubId={s.clubId} sub={`${record(s.wins, s.losses, s.ties)}${seed(s.clubId) ? ` · ${seed(s.clubId)} seed` : ""}`} />
              <ClinchTag label={clinchLabel(seasonClinch(L).get(s.clubId))} />
            </div>
            <div className="kg-odds">
              <span className="num">{pct(s.winProb)}</span>
              <small>to win</small>
            </div>
          </div>
        ))}
        <div className="bar kg-bar" role="img" aria-label={`Model: ${name(h.clubId)} ${pct(h.winProb)}, ${name(a.clubId)} ${pct(a.winProb)}`}><i style={{ width: `${h.winProb * 100}%` }} /></div>
      </div>

      <div className="tbl kg-table" style={{ marginTop: 12 }}>
        <table style={{ "--tmin": "0px" } as React.CSSProperties}>
          <caption className="sr">Playoff chances depending on who wins</caption>
          <thead>
            <tr>
              <th scope="col">Playoff chance</th>
              <th scope="col" className="num">Now</th>
              <th scope="col" className="num">If {abbr(name(h.clubId))} wins</th>
              <th scope="col" className="num">If {abbr(name(a.clubId))} wins</th>
              <th scope="col" className="kg-roots">Roots for</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.c} className={r.side ? "kg-side" : undefined}>
                <th scope="row" style={{ fontWeight: r.side ? 700 : 400 }}>{name(r.c)}</th>
                <td className="num">{pct(r.now, r.now === 0 || r.now === 1)}</td>
                {cell(r.ifH, r.ifA)}
                {cell(r.ifA, r.ifH)}
                <td className="kg-roots">{r.side ? <span className="muted">Playing</span> : Math.abs(r.ifH - r.ifA) < 0.005 ? "—" : abbr(name(r.ifH > r.ifA ? h.clubId : a.clubId))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {k.byeSwing >= 0.1 && (
        <p className="tnote">Bye chances: {name(h.clubId)} {pct(h.ifWin.bye)} with a win, {pct(h.ifLose.bye)} with a loss; {name(a.clubId)} {pct(a.ifWin.bye)} with a win, {pct(a.ifLose.bye)} with a loss.</p>
      )}
      {!compact && (
        <ul className="rules kg-why">
          {k.reasons.map((r) => <li key={r}><span>{r}</span></li>)}
          {h2h && <li><span>All-time, {L.owner(ho)?.name} is {record(h2h.regular.wins + h2h.playoffs.wins, h2h.regular.losses + h2h.playoffs.losses, h2h.regular.ties + h2h.playoffs.ties)} against {L.owner(ao)?.name}.</span></li>}
        </ul>
      )}
      {compact && (
        <p className="tnote" style={{ marginTop: 8 }}>{k.reasons[1]} <Link href="/playoff-chances#key-games">Why it matters</Link></p>
      )}
    </article>
  );
}

/** Short team label for table headers: the first word or two, at most 14 characters. */
function abbr(name: string) {
  const s = name.replace(/[^\p{L}\p{N}' .&-]/gu, "").trim();
  return s.length <= 14 ? s : `${s.slice(0, 13)}…`;
}
