/**
 * Player award emblems for the trophy-shelf pills: one 20-unit icon per award, filled in currentColor so the coin's
 * metal shows through (Eric picked these Dec 5: starred jersey for MVP, title ring for Finals MVP, numbered shields for
 * All-League, a calendar page with a bolt for Player of the Week). Original art.
 */
const E: Record<string, React.ReactNode> = {
  mvp: (
    <>
      <path d="M6.2 2.5 2.2 5l1.9 4 2.1-1V18h7.6V8l2.1 1 1.9-4-4-2.5c-.6 1.4-2 2.3-3.8 2.3S6.8 3.9 6.2 2.5z" fill="currentColor" />
      <path d="M10 8.2l.9 1.9 2 .3-1.5 1.4.4 2-1.8-1-1.8 1 .4-2-1.5-1.4 2-.3z" fill="#fff" fillOpacity=".85" />
    </>
  ),
  opoy: (
    <g transform="rotate(-38 10 10)">
      <ellipse cx="10" cy="10" rx="8.2" ry="4.9" fill="currentColor" />
      <path d="M6.6 10h6.8M8.2 8.6v2.8M10 8.6v2.8M11.8 8.6v2.8" stroke="#fff" strokeOpacity=".75" strokeWidth="1.1" strokeLinecap="round" />
    </g>
  ),
  cpoy: <path d="M3.5 16.5c0-5.6 3.2-8.8 8.4-8.8h1.4V4.2l5.2 5.1-5.2 5.1v-3.6h-1.5c-3.6 0-5.9 2-7 5.7z" fill="currentColor" />,
  fmvp: (
    <>
      <circle cx="10" cy="12.2" r="5.6" fill="none" stroke="currentColor" strokeWidth="2.6" />
      <path d="M6.6 2.6h6.8l2.2 2.8L10 10.2 4.4 5.4z" fill="currentColor" />
      <path d="M6.6 2.6 10 5.4l3.4-2.8M4.4 5.4h11.2" fill="none" stroke="#fff" strokeOpacity=".7" strokeWidth=".9" />
    </>
  ),
  al1: (
    <>
      <path d="M10 1.8l6.6 2.5v5.1c0 4.3-2.8 7.2-6.6 8.8-3.8-1.6-6.6-4.5-6.6-8.8V4.3z" fill="currentColor" />
      <path d="M8.6 7.4 10.6 6v7.6M8.6 13.6h4" fill="none" stroke="#fff" strokeOpacity=".85" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  al2: (
    <>
      <path d="M10 1.8l6.6 2.5v5.1c0 4.3-2.8 7.2-6.6 8.8-3.8-1.6-6.6-4.5-6.6-8.8V4.3z" fill="currentColor" />
      <path d="M8 8.2a2 2 0 1 1 3.4 1.5L8 13.4h4.2" fill="none" stroke="#fff" strokeOpacity=".85" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  potw: (
    <>
      <path d="M3 4.5h14v13.2H3z" fill="currentColor" />
      <path d="M3 4.5h14v3H3z" fill="#000" fillOpacity=".3" />
      <path d="M6.5 2.6v3.2M13.5 2.6v3.2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M10.8 8.4 7.4 12.6h2.4l-.6 3.4 3.6-4.6h-2.5z" fill="#fff" fillOpacity=".9" />
    </>
  ),
  monster: (
    <>
      <path d="M10 18.4c-3.4 0-5.8-2.4-5.8-5.5 0-3.1 2.3-4.8 3.4-7.4 1 1.6 1.3 2.8 1.1 4.2 1.8-.9 3-3.1 2.7-6.8 2.9 2.1 4.7 5.4 4.7 9 0 3.8-2.5 6.5-6.1 6.5z" fill="currentColor" />
      <path d="M10 17c-1.4 0-2.4-1-2.4-2.3 0-1.4 1-2 1.6-3.3.9 1 2.9 1.9 2.9 3.4 0 1.3-.9 2.2-2.1 2.2z" fill="#fff" fillOpacity=".55" />
    </>
  ),
};

/** The award's emblem on a struck coin; `metal` is the pill's metal (foil, cream, bronze, silver, gold, dynasty). */
export function Medallion({ emblem, metal, size }: { emblem: string; metal: string; size?: "sm" }) {
  return (
    <span className={`ld-coin ld-coin--${metal}${size ? ` ld-coin--${size}` : ""}`} aria-hidden="true">
      <svg viewBox="0 0 20 20">{E[emblem] ?? E.mvp}</svg>
    </span>
  );
}

/** The inside of one pill, in the site's pill look (see ./pill-looks). Shared by the shelf and the admin preview. */
export function PillFace({ look, emblem, metal, short, year, count, retired }: { look: "tag" | "medallion" | "laurel" | "plaque"; emblem: string; metal: string; short: string; year: number | null; count: number | null; retired?: boolean }) {
  const first = look === "medallion" || look === "laurel";
  return (
    <>
      <Medallion emblem={emblem} metal={metal} />
      <span className="ld-name">{first && year != null ? `${year} ` : ""}{short}</span>
      {!first && year != null && <span className="ld-year">{year}</span>}
      {count != null && <span className="ld-count">×{count}</span>}
      {retired && <small className="ld-retired">Retired</small>}
    </>
  );
}
