/**
 * The code fact check. An article publishes only if:
 *  - every number in it (scores, records like 7-5, percentages, ranks, weeks) appears in its fact pack, and
 *  - every team, owner and player it names from the league's history appears in its fact pack.
 * Anything else holds the article for an admin, with the reasons.
 */

export type FactCheck = {
  passed: boolean;
  checked: number;
  names: number;
  /** Numbers in the article that are not in the facts. */
  badNumbers: string[];
  /** Known league names in the article that are not in the facts. */
  badNames: string[];
};

/** Numbers as they're written: 178.50, 7-5, 7-5-1, 98%, >99%, 2026, 3rd. */
const NUM = /(?<![\w.])\d+(?:[.,]\d+)*(?:-\d+){0,2}%?/g;

export function numbersIn(text: string): string[] {
  return [...text.matchAll(NUM)].map((m) => m[0].replace(/,/g, ""));
}

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();

/**
 * @param text the article (title, dek and body together)
 * @param facts the fact pack the article was written from
 * @param known every team, owner and player name in the league's history
 */
export function factCheck(text: string, facts: unknown, known: string[]): FactCheck {
  const factText = JSON.stringify(facts);
  const allowed = new Set(numbersIn(factText));
  // Ordinals and plain ranks come from integer fields: allow every integer that appears in the facts.
  const nums = numbersIn(text.replace(/(\d+)(st|nd|rd|th)\b/g, "$1"));
  const badNumbers = [...new Set(nums.filter((n) => !allowed.has(n) && !allowed.has(n.replace(/%$/, ""))))];

  const hay = ` ${norm(text)} `;
  const factHay = ` ${norm(factText)} `;
  const mentioned = [...new Set(known.map(norm).filter((n) => n.length >= 4 && hay.includes(` ${n} `)))];
  const badNames = mentioned.filter((n) => !factHay.includes(` ${n} `));

  return { passed: badNumbers.length === 0 && badNames.length === 0, checked: nums.length, names: mentioned.length, badNumbers, badNames };
}

/**
 * The style check: phrasing the writer is told never to use, because it claims things the facts don't show (other
 * seasons, causes, judgments of how a team looked). Each hit is sent back for revision; style alone never holds an
 * article (a sentence that keeps it is trimmed instead).
 */
export const STYLE_RULES: { re: RegExp; why: string }[] = [
  { re: /\b(next|last|previous|following|coming) (season|year|fall)\b/i, why: "mentions another season" },
  { re: /\bhopefully\b|\bcan (keep|carry) (this|that|it)\b|\bnext time\b|\bnext fall\b/i, why: "predicts or hopes about the future" },
  { re: /\b(goes some way to|which explains|explains why|that's why|thanks to|because of)\b/i, why: "claims a cause the facts don't show" },
  { re: /\b(surpris\w*|cinderella|dominan\w*|domina(ted|ting)|juggernaut|rarely looked|looked out of place|underdog story)\b/i, why: "judges how a team looked or played" },
  { re: /\b(fans|the crowd|felt|feeling|frustrat\w*|thrilled|devastat\w*)\b/i, why: "guesses at feelings" },
];

export function styleProblems(text: string): { phrase: string; why: string }[] {
  const out: { phrase: string; why: string }[] = [];
  for (const r of STYLE_RULES) {
    const m = text.match(new RegExp(r.re.source, "gi"));
    for (const phrase of new Set(m ?? [])) out.push({ phrase, why: r.why });
  }
  return out;
}
