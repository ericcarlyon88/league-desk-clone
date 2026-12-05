/**
 * Server-drawn blocks from the UI Moments round (Dec 5, 2026; template in ui-designs/ui-moments/):
 * status dots, the season rail, form strips, playoff "tide" orbs, the score heat grid and margin wording.
 * Every number here is formatted from verified data, never recomputed beyond simple sums and comparisons.
 */
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import type { Game } from "@/lib/analytics/types";
import type { League, SeasonInfo } from "@/lib/site/model";
import { pts } from "@/lib/site/format";
import { TeamLogo } from "./TeamLogo";
import { HeatModes } from "./moments-client";

export type DotKind = "pos" | "warn" | "neg" | "info" | "neu";
const DOT_WORD: Record<DotKind, string> = { pos: "Positive", warn: "Warning", neg: "Negative", info: "Info", neu: "Neutral" };

/** One 8px status dot. Always put words beside it: the dot repeats them, it never replaces them. */
export function Dot({ kind, live, label }: { kind: DotKind; live?: boolean; label?: string }) {
  return <span className={`sdot ${kind}${live ? " live" : ""}`} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true} title={label ?? DOT_WORD[kind]} />;
}

/** A dot and its words, as a small pill (pill) or inline text. */
export function Status({ kind, live, children, pill }: { kind: DotKind; live?: boolean; children: ReactNode; pill?: boolean }) {
  return (
    <span className={pill ? "sstat pill" : "sstat"}>
      <Dot kind={kind} live={live} />
      <span>{children}</span>
    </span>
  );
}

/** How a game was decided, in words: "by 18.25", or a tie and who took the tiebreak. */
export function marginText(g: Game): string {
  if (g.winner === "undecided") return "Not played yet";
  const d = Math.abs(g.homePointsCenti - g.awayPointsCenti);
  if (d === 0) return g.decidedByTiebreak ? "Tied, won on tiebreak" : "Tied";
  return `by ${pts(d)}`;
}

/** Footer status for a finished, verified game. */
export function FinalBy({ g }: { g: Game }) {
  return <Status kind={g.winner === "undecided" ? "neu" : "pos"}>{g.winner === "undecided" ? "Not played yet" : `Final · ${marginText(g)}`}</Status>;
}

/**
 * The season as a rail of stops: every regular-season week, then each playoff round (its own colour), marked
 * verified (links to its results), being played, or to come. `on` marks the week being looked at.
 */
export function SeasonRail({ s, on, href, playoffs = [] }: { s: SeasonInfo; on?: number; href: (week: number) => string; playoffs?: PlayoffStop[] }) {
  const live = s.complete ? 0 : s.decidedThrough + 1;
  const vt = `verified ${s.complete ? `all of ${s.year}` : `through week ${s.decidedThrough}`}, matches ESPN`;
  const stops: { week: number; text: string; name: string; round?: number }[] = [
    ...Array.from({ length: s.regularWeeks }, (_, i) => ({ week: i + 1, text: String(i + 1), name: `Week ${i + 1}` })),
    ...playoffs.map((p, i) => ({ week: p.week, text: p.short, name: `Week ${p.week}, ${p.name}`, round: i + 1 })),
  ];
  return (
    <nav className="srail" aria-label={`${s.year} season, week by week, ${vt}`}>
      <ol style={{ "--cols": s.regularWeeks, "--po": playoffs.length } as CSSProperties}>
        {stops.map(({ week: w, text, name, round }) => {
          const done = w <= s.decidedThrough;
          const cls = ["stop", round ? `po po${Math.max(1, round + 3 - playoffs.length)}` : "", done ? "done" : w === live ? "live" : "", w === on ? "on" : ""].filter(Boolean).join(" ");
          return (
            <li key={w} className={cls}>
              {done ? (
                <Link href={href(w)} scroll={false} aria-current={w === on ? "page" : undefined} aria-label={`${name}, verified`} title={round ? name : undefined}>
                  <span>{text}</span>
                </Link>
              ) : (
                <span aria-label={`${name}, ${w === live ? "being played" : "to come"}`} title={round ? name : undefined}>
                  <span>{text}</span>
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export type PlayoffStop = { week: number; name: string; short: string };

/**
 * The playoff rounds of a season as rail stops. Weeks come from the bracket games once ESPN has them; before that,
 * from the playoff size (one week a round, straight after the regular season). Names come from the league settings,
 * counted back from the final, so a smaller bracket keeps "final" on its last round.
 */
export function playoffStops(s: SeasonInfo, bracketWeeks: number[], names: { name: string; short: string }[]): PlayoffStop[] {
  const n = bracketWeeks.length || (s.playoffTeams > 1 ? Math.ceil(Math.log2(s.playoffTeams)) : 0);
  const weeks = bracketWeeks.length ? bracketWeeks : Array.from({ length: n }, (_, i) => s.regularWeeks + 1 + i);
  return weeks.map((week, i) => {
    const nm = names[names.length - n + i];
    return { week, name: nm?.name ?? `Playoff round ${i + 1}`, short: nm?.short ?? `R${i + 1}` };
  });
}

/** Last five regular-season results, oldest first: a green or red bar each, with W/L in the label. */
export function FormStrip({ games, clubId, through }: { games: Game[]; clubId: number; through: number }) {
  const mine = games
    .filter((g) => !g.isPlayoff && g.awayClubId !== null && g.matchupPeriod <= through && g.winner !== "undecided" && (g.homeClubId === clubId || g.awayClubId === clubId))
    .sort((a, b) => a.matchupPeriod - b.matchupPeriod)
    .slice(-5);
  if (!mine.length) return null;
  const res = mine.map((g) => (g.winner === "tie" ? "T" : (g.winner === "home") === (g.homeClubId === clubId) ? "W" : "L"));
  return (
    <span className="form5" role="img" aria-label={`Last ${res.length}: ${res.join(" ")}`} title={`Last ${res.length}, oldest first: ${res.join(" ")}`}>
      {res.map((r, i) => <i key={i} className={r === "W" ? "w" : r === "T" ? "t" : ""} />)}
    </span>
  );
}

/** A playoff chance as a water level in a circle. `text` is the formatted chance (pct()); `p` sets the level. */
export function Tide({ p, text, big, label }: { p: number; text: string; big?: boolean; label?: string }) {
  const lvl = Math.max(0, Math.min(100, p * 100));
  return (
    <span className={`tide${big ? " big" : ""}${lvl < 50 ? " lo" : ""}`} style={{ "--lvl": lvl } as CSSProperties} role="img" aria-label={`${label ? `${label}: ` : ""}${text}`}>
      {lvl > 0 && <i aria-hidden />}
      <b aria-hidden>{text}</b>
    </span>
  );
}

/**
 * Every team's score in every verified regular-season week, as a grid shaded by score (or by result, with the
 * switch). Cells link to that week's results. Teams in table order.
 */
export function HeatGrid({ L, year, clubIds, through }: { L: League; year: number; clubIds: number[]; through: number }) {
  const games = L.gamesOf(year).filter((g) => !g.isPlayoff && g.awayClubId !== null && g.matchupPeriod <= through && g.winner !== "undecided");
  const cell = new Map<string, { c: number; won: boolean | null; opp: number }>();
  for (const g of games) {
    const won = g.winner === "tie" ? null : g.winner === "home";
    cell.set(`${g.homeClubId}:${g.matchupPeriod}`, { c: g.homePointsCenti, won, opp: g.awayClubId! });
    cell.set(`${g.awayClubId}:${g.matchupPeriod}`, { c: g.awayPointsCenti, won: won === null ? null : !won, opp: g.homeClubId });
  }
  const all = [...cell.values()].map((x) => x.c);
  if (!all.length) return null;
  const lo = Math.min(...all), hi = Math.max(...all);
  const weeks = Array.from({ length: through }, (_, i) => i + 1);
  return (
    <HeatModes low={pts(lo)} high={pts(hi)}>
      <div className="heat" role="region" aria-label={`Every ${year} score by week`} tabIndex={0}>
        <div className="heat-g" style={{ "--wk": through } as CSSProperties}>
          <span />
          {weeks.map((w) => <span key={w} className="heat-h">Wk {w}</span>)}
          {clubIds.map((club) => {
            const t = L.team(year, club);
            return [
              <span key={`n${club}`} className="heat-n">{t && <TeamLogo L={L} name={t.name} size={22} />}<span>{t?.name ?? "—"}</span></span>,
              ...weeks.map((w) => {
                const x = cell.get(`${club}:${w}`);
                if (!x) return <span key={`${club}-${w}`} className="heat-x" />;
                const k = hi === lo ? 50 : Math.round(((x.c - lo) / (hi - lo)) * 90 + 5);
                const res = x.won === null ? "tied" : x.won ? "won" : "lost";
                return (
                  <Link key={`${club}-${w}`} href={`/seasons/${year}?week=${w}&tab=results`} className={`heat-c ${x.won === null ? "t" : x.won ? "w" : "l"}${k < 45 ? " dim" : ""}`} style={{ "--k": `${k}%` } as CSSProperties} title={`${t?.name}, week ${w}: ${pts(x.c)}, ${res} against ${L.team(year, x.opp)?.name}`} aria-label={`${t?.name}, week ${w}: ${pts(x.c)}, ${res} against ${L.team(year, x.opp)?.name}`}>
                    {pts(x.c)}
                  </Link>
                );
              }),
            ];
          })}
        </div>
      </div>
    </HeatModes>
  );
}
