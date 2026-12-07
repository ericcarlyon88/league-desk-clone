/**
 * An article body: plain text from the writer, rendered safely (never raw HTML).
 *  - Blank lines separate blocks. "## " starts a heading. A block whose lines all start with "- " is a list.
 *  - A line "[[standings]]" becomes a standings table drawn from the article's own fact pack (verified numbers),
 *    so the standings are a table, not a paragraph of records. Articles written before the token existed get the
 *    table after the first paragraph under a heading that mentions the standings.
 */
import { logoSrc } from "./logo-src";

type Row = Record<string, unknown>;

const ordinal = (n: number) => `${n}${n % 10 === 1 && n % 100 !== 11 ? "st" : n % 10 === 2 && n % 100 !== 12 ? "nd" : n % 10 === 3 && n % 100 !== 13 ? "rd" : "th"}`;

/** The standings-like list in a fact pack, whichever article type wrote it. */
function standingsOf(facts: unknown): Row[] | null {
  const f = (facts ?? {}) as Record<string, unknown>;
  for (const k of ["standingsAfterThisWeek", "standingsAfter", "teams", "rankings", "finalPlaces"]) {
    const v = f[k];
    if (Array.isArray(v) && v.length && typeof v[0] === "object") return v as Row[];
  }
  return null;
}

const COLS: [string, string][] = [
  ["finish", "Finish"], ["place", "#"], ["rank", "#"], ["seed", "Seed"],
  ["team", "Team"],
  ["record", "W-L"], ["regularSeasonRecord", "W-L"],
  ["pointsFor", "PF"],
  ["powerScore", "Power"], ["movement", "Move"],
  ["playoffChance", "Playoffs"],
];
/** The column the rows are ordered by comes first; a seed stays as its own column beside a final finish. */
const POS = ["finish", "place", "rank", "seed"];

function Standings({ rows, active }: { rows: Row[]; active?: Set<string> }) {
  const keys = COLS.filter(([k]) => rows.some((r) => r[k] != null && r[k] !== ""));
  const lead = keys.find(([k]) => POS.includes(k))?.[0];
  const cols = keys.filter(([k]) => !POS.includes(k) || k === lead || (k === "seed" && lead === "finish"));
  return (
    <div className="tbl article-table">
      <table style={{ "--tmin": "320px" } as React.CSSProperties}>
        <thead><tr>{cols.map(([k, l]) => <th key={k} className={k === "team" ? undefined : "num"}>{l}</th>)}</tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {cols.map(([k]) =>
                k === "team" ? (
                  <td key={k} className="at-team">{r.team ? <img className="tlogo" src={logoSrc(String(r.team), { inactive: active ? !active.has(String(r.team)) : false })} width={26} height={26} alt="" loading="lazy" /> : null}<span><b>{String(r.team ?? "")}</b>{r.owner ? <><br /><small className="muted">{String(r.owner)}</small></> : null}</span></td>
                ) : (
                  <td key={k} className="num">{r[k] == null ? "—" : k === "finish" ? ordinal(Number(r[k])) : String(r[k])}</td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ArticleBody({ body, facts, activeTeams }: { body: string; facts?: unknown; /** Current-season team names (others show as inactive). */ activeTeams?: string[] }) {
  const active = activeTeams ? new Set(activeTeams) : undefined;
  const blocks = body.split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);
  const rows = standingsOf(facts);
  const hasToken = blocks.some((b) => b === "[[standings]]");
  // Older articles: after the first paragraph under a "standings" heading.
  let insertAfter = -1;
  if (rows && !hasToken) {
    const h = blocks.findIndex((b) => b.startsWith("## ") && /standing/i.test(b));
    if (h >= 0 && blocks[h + 1] && !blocks[h + 1]!.startsWith("## ")) insertAfter = h + 1;
  }
  return (
    <article className="prose">
      {blocks.map((b, i) => {
        let el: React.ReactNode;
        if (b === "[[standings]]") el = rows ? <Standings rows={rows} active={active} /> : null;
        else if (b.startsWith("## ")) el = <h2>{b.slice(3)}</h2>;
        else if (b.split("\n").every((l) => l.trim().startsWith("- "))) el = <ul>{b.split("\n").map((l, j) => <li key={j}>{l.trim().slice(2)}</li>)}</ul>;
        else el = <p>{b}</p>;
        return (
          <div key={i} style={{ display: "contents" }}>
            {el}
            {i === insertAfter && rows && <Standings rows={rows} active={active} />}
          </div>
        );
      })}
    </article>
  );
}
