/**
 * Badges at the top of an NFL player's page: Season MVP years, one All-League badge that steps up with his career
 * selections (1-2, 3-4 with a laurel, 5 or more "All-League Legend" with a crown), and a tag for each selection.
 */
import Link from "next/link";
import { allLeagueTier, type PlayerHonours } from "@/lib/hardware/honours-data";

const STAR = <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1l2.2 4.6 5 .6-3.7 3.4 1 5L8 12.2 3.5 14.6l1-5L.8 6.2l5-.6z" fill="currentColor" /></svg>;
const CROWN = <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 12h12l1-8-4 3-3-5-3 5-4-3z" fill="currentColor" /></svg>;
const LAUREL = (
  <svg viewBox="0 0 16 16" aria-hidden="true">
    <path d="M8 14c-3-1-5-4-5-8M8 14c3-1 5-4 5-8" fill="none" stroke="currentColor" strokeWidth="1.2" />
    <g fill="currentColor">
      <ellipse cx="3.6" cy="6" rx="1.5" ry=".8" transform="rotate(-60 3.6 6)" />
      <ellipse cx="4.6" cy="9" rx="1.5" ry=".8" transform="rotate(-35 4.6 9)" />
      <ellipse cx="12.4" cy="6" rx="1.5" ry=".8" transform="rotate(60 12.4 6)" />
      <ellipse cx="11.4" cy="9" rx="1.5" ry=".8" transform="rotate(35 11.4 9)" />
    </g>
  </svg>
);

export function AllLeagueChip({ n }: { n: number }) {
  const tier = allLeagueTier(n);
  return (
    <span className={`hchip t${tier}`} title={tier === 3 ? "5 or more All-League selections" : tier === 2 ? "3 or 4 All-League selections" : "1 or 2 All-League selections"}>
      {tier === 3 ? CROWN : tier === 2 ? LAUREL : STAR}
      {tier === 3 ? "All-League Legend" : "All-League"}
      {n > 1 ? ` ×${n}` : ""}
    </span>
  );
}

export function HonourBadges({ h }: { h: PlayerHonours }) {
  if (!h.mvp.length && !h.selections.length) return null;
  return (
    <div className="hbadges" aria-label="League honours">
      <div className="hchips">
        {h.mvp.map((y) => (
          <Link key={y} className="hchip mvp" href={`/hardware?year=${y}&tab=honours`}>
            {STAR}
            {y} Season MVP
          </Link>
        ))}
        {h.selections.length > 0 && <AllLeagueChip n={h.selections.length} />}
      </div>
      {h.selections.length > 0 && (
        <div className="hchips">
          {h.selections.map((s) => (
            <Link key={s.year} className={s.team === 1 ? "hchip yr first" : "hchip yr"} href={`/hardware?year=${s.year}&tab=honours`} title={`${s.team === 1 ? "First" : "Second"} Team ${s.slot}`}>
              {s.year} {s.team === 1 ? "1st" : "2nd"}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
