/**
 * The code fact check. An article publishes only if:
 *  - every number in it (scores, records like 7-5, percentages, ranks, weeks, and counts written as words) appears
 *    in its fact pack, and a chance written as "1%" isn't really "<1%" in the facts;
 *  - every team, owner and player it names from the league's history appears in its fact pack;
 *  - each score, record and percentage is next to the team or player it belongs to (the nearest name before it,
 *    else the nearest after), so a score given to the wrong team fails;
 *  - two scores written "A to B" are in the same order as the teams named ("X beat Y 120.00 to 98.50");
 *  - a place or rank ("sits fourth", "the 5 seed", "No. 2", "3rd") belongs to the team it is said of.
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
  /** Numbers next to a team or player they don't belong to, and scores in the wrong order. */
  badLinks?: string[];
  /** Places and ranks given to a team that doesn't hold them. */
  badPlaces?: string[];
};

/** Numbers as they're written: 178.50, 7-5, 7-5-1, 98%, >99%, 2026, 3rd. */
const NUM = /(?<![\w.])\d+(?:[.,]\d+)*(?:-\d+){0,2}%?/g;

export function numbersIn(text: string): string[] {
  return [...text.matchAll(NUM)].map((m) => m[0].replace(/,/g, ""));
}

const WORDS: Record<string, number> = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20 };
const ORD: Record<string, number> = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10, eleventh: 11, twelfth: 12 };

/** Counts written as words ("three straight", "four teams"), as digits. "One" is left out: it's mostly not a count. */
export function wordNumbersIn(text: string): string[] {
  return [...text.matchAll(/\b(two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)\b/gi)].map((m) => String(WORDS[m[1]!.toLowerCase()]));
}

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();

/** One problem per line, as the writer and the admin page show them. */
export function problemsOf(c: FactCheck): string[] {
  return [
    ...c.badNumbers.map((n) => `number not in the data: ${n}`),
    ...c.badNames.map((n) => `name not in this week's data: ${n}`),
    ...(c.badLinks ?? []),
    ...(c.badPlaces ?? []),
  ];
}

/**
 * @param text the article (title, dek and body together)
 * @param facts the fact pack the article was written from
 * @param known every team, owner and player name in the league's history
 */
export function factCheck(text: string, facts: unknown, known: string[]): FactCheck {
  const factText = JSON.stringify(facts);
  const allowed = new Set(numbersIn(factText));
  // Ordinals and plain ranks come from integer fields: allow every integer that appears in the facts.
  const nums = [...numbersIn(text.replace(/(\d+)(st|nd|rd|th)\b/g, "$1")), ...wordNumbersIn(text)];
  const badNumbers = [...new Set(nums.filter((n) => !allowed.has(n) && !allowed.has(n.replace(/%$/, ""))))];
  // "1%" where the facts only say "<1%" (or "99%" for ">99%") overstates the number.
  const plainPct = new Set([...factText.matchAll(/(?<![<>\d])(\d+)%/g)].map((m) => m[1]));
  for (const m of text.matchAll(/(^|[^<>\d])(\d+)%/g)) {
    const n = m[2]!;
    // "above 99%" and "under 1%" say what ">99%" and "<1%" say.
    if (/\b(above|over|more than|better than|greater than|under|below|less than)\s*$/i.test(text.slice(Math.max(0, m.index! - 14), m.index! + m[1]!.length))) continue;
    if (!plainPct.has(n) && (factText.includes(`<${n}%`) || factText.includes(`>${n}%`))) badNumbers.push(`${n}% (the data says ${factText.includes(`<${n}%`) ? "<" : ">"}${n}%)`);
  }

  const hay = ` ${norm(text)} `;
  const factHay = ` ${norm(factText)} `;
  const mentioned = [...new Set(known.map(norm).filter((n) => n.length >= 4 && hay.includes(` ${n} `)))];
  const badNames = mentioned.filter((n) => !factHay.includes(` ${n} `));

  const { badLinks, badPlaces } = linkCheck(text, facts);
  const uniq = (xs: string[]) => [...new Set(xs)];
  return {
    passed: badNumbers.length === 0 && badNames.length === 0 && badLinks.length === 0 && badPlaces.length === 0,
    checked: nums.length,
    names: mentioned.length,
    badNumbers: uniq(badNumbers),
    badNames,
    badLinks: uniq(badLinks),
    badPlaces: uniq(badPlaces),
  };
}

/* ---------- who each number belongs to ---------- */

const NAME_KEYS = new Set(["team", "owner", "player", "champion", "opponent", "runnerUp"]);
/** Keys that hold a place or rank. */
const PLACE_KEYS = /^(place|rank|finish|seed|powerRank|allPlay|last3Weeks|pointsPerGame|record|spot)$/;

/** A number in the facts and the people it belongs to. */
type Holder = { names: Set<string> };

type Index = {
  /** Number as written (no commas) -> where it sits. A holder with no names is a league-wide number (a margin). */
  holders: Map<string, Holder[]>;
  /** Every name, with its short forms, longest first. */
  names: { text: string; id: string }[];
  /** Name -> the places and ranks it holds. */
  places: Map<string, Set<number>>;
  /** Name -> every name on the same side (a team, its owner and its players). */
  side: Map<string, Set<string>>;
};

function indexFacts(facts: unknown): Index {
  const holders = new Map<string, Holder[]>();
  const places = new Map<string, Set<number>>();
  const partner = new Map<string, Set<string>>();
  const link = (a: string, b: string) => {
    if (!partner.has(a)) partner.set(a, new Set());
    partner.get(a)!.add(b);
  };
  const subtreeNames = (o: unknown, out = new Set<string>()): Set<string> => {
    if (Array.isArray(o)) o.forEach((x) => subtreeNames(x, out));
    else if (o && typeof o === "object") {
      for (const [k, v] of Object.entries(o)) {
        if (NAME_KEYS.has(k) && typeof v === "string" && v) out.add(v);
        else if (v && typeof v === "object" && !Array.isArray(v)) subtreeNames(v, out);
      }
    }
    return out;
  };
  const side = new Map<string, Set<string>>();
  const join = (names: string[]) => {
    for (const a of names) for (const b of names) (side.get(a) ?? side.set(a, new Set([a])).get(a)!).add(b);
  };
  const walk = (o: unknown, chain: string[]) => {
    if (Array.isArray(o)) return o.forEach((x) => walk(x, chain));
    if (!o || typeof o !== "object") return;
    const rec = o as Record<string, unknown>;
    const own = Object.entries(rec).filter(([k, v]) => NAME_KEYS.has(k) && typeof v === "string" && v).map(([, v]) => v as string);
    // A team and its owner are one side: either name may carry the side's numbers.
    if (typeof rec.team === "string" && typeof rec.owner === "string" && rec.team && rec.owner) {
      link(rec.team, rec.owner);
      link(rec.owner, rec.team);
    }
    // One side: a team with its owner and the players under it (a final's champion and opponent are two sides).
    if (own.length && !("champion" in rec && "opponent" in rec)) join([...own, ...subtreeNames(Object.fromEntries(Object.entries(rec).filter(([, v]) => v && typeof v === "object" && !Array.isArray(v))))]);
    const here = own.length ? [...chain, ...own, ...subtreeNames(Object.fromEntries(Object.entries(rec).filter(([, v]) => v && typeof v === "object" && !Array.isArray(v))))] : chain;
    for (const [k, v] of Object.entries(rec)) {
      if (v && typeof v === "object") {
        walk(v, here);
        continue;
      }
      if (typeof v !== "string" && typeof v !== "number") continue;
      // "championPoints" belongs to "champion", "opponentPoints" to "opponent".
      const side = k.match(/^(champion|opponent)Points$/)?.[1];
      const names = side && typeof rec[side] === "string" ? [rec[side] as string] : here;
      for (const n of numbersIn(String(v))) {
        if (!holders.has(n)) holders.set(n, []);
        holders.get(n)!.push({ names: new Set(names) });
      }
      if (PLACE_KEYS.test(k) && typeof v === "number") for (const n of own) (places.get(n) ?? places.set(n, new Set()).get(n)!).add(v);
    }
    // Ranks kept one level down ({ ranks: { allPlay: 3 } }) belong to the same side.
    for (const v of Object.values(rec)) {
      if (v && typeof v === "object" && !Array.isArray(v) && !Object.keys(v).some((k) => NAME_KEYS.has(k))) {
        for (const x of Object.values(v)) if (typeof x === "number") for (const n of own) (places.get(n) ?? places.set(n, new Set()).get(n)!).add(x);
      }
    }
  };
  walk(facts, []);
  // Spread each side's numbers and places to its partner names (team <-> owner).
  for (const hs of holders.values()) for (const h of hs) for (const n of [...h.names]) for (const p of partner.get(n) ?? []) h.names.add(p);
  for (const [n, ps] of partner) for (const p of ps) for (const v of places.get(n) ?? []) (places.get(p) ?? places.set(p, new Set()).get(p)!).add(v);

  // Short forms: a team's or player's last word ("Isotopes", "Burrow") or a team's first ("Springfield"), when no
  // other name shares it. Matched with capitals as written.
  const all = [...new Set([...holders.values()].flatMap((hs) => hs.flatMap((h) => [...h.names])))];
  const forms = new Map<string, string[]>();
  for (const n of all) {
    const words = n.split(/\s+/);
    const cands = words.length > 1 ? [words[words.length - 1]!, words[0]!] : [];
    for (const c of cands) {
      const w = c.replace(/[^\p{L}\p{N}.'#-]/gu, "");
      if (w.length >= 5 && /^\p{Lu}/u.test(w)) forms.set(w, [...(forms.get(w) ?? []), n]);
    }
  }
  const names = [
    ...all.map((n) => ({ text: n, id: n })),
    ...[...forms].filter(([w, ids]) => ids.length === 1 && !all.includes(w)).map(([w, ids]) => ({ text: w, id: ids[0]! })),
  ].sort((a, b) => b.text.length - a.text.length);
  for (const [a, bs] of partner) for (const b of bs) join([a, b]);
  return { holders, names, places, side };
}

/** Sentences, without splitting inside names ("Who's Next?", "Lrg.Scooter", "C.J.") or after "No.". */
function sentences(text: string, names: string[]): string[] {
  const masked: string[] = [];
  let t = text;
  for (const n of [...names].sort((a, b) => b.length - a.length)) {
    if (!/[.!?]/.test(n) || !t.includes(n)) continue;
    masked.push(n);
    t = t.split(n).join(`\u0000${masked.length - 1}\u0000`);
  }
  const back = (s: string) => s.replace(/\u0000(\d+)\u0000/g, (_, i) => masked[Number(i)]!);
  return t
    .split(/\n+|(?<=(?<!\bNo|\b[A-Z])[.!?]["”')\]]*)\s+(?=[^a-z])/)
    .map((s) => back(s).trim())
    .filter(Boolean);
}

type Hit = { id: string; at: number; end: number };

function findNames(s: string, idx: Index): Hit[] {
  const hits: Hit[] = [];
  const taken = new Array(s.length).fill(false);
  for (const { text, id } of idx.names) {
    let from = 0;
    for (;;) {
      const at = s.indexOf(text, from);
      if (at < 0) break;
      from = at + text.length;
      const before = s[at - 1], after = s[at + text.length];
      if ((before && /[\p{L}\p{N}]/u.test(before)) || (after && /[\p{L}\p{N}]/u.test(after))) continue;
      if (taken.slice(at, at + text.length).some(Boolean)) continue;
      for (let i = at; i < at + text.length; i++) taken[i] = true;
      hits.push({ id, at, end: at + text.length });
    }
  }
  return hits.sort((a, b) => a.at - b.at);
}

/** Words that hand a clause over to another team: what follows isn't said of the name before them. */
const HANDOFF = /\b(while|but|yet|than|against|versus|vs|over|with|face|faces|facing|visit|visits|host|hosts|meet|meets|beat|beats|edged?|edges|topped|tops|past|behind|ahead|after|before|like|unlike|including|both|and|or|nor|who|whose|which|despite|from)\b/i;

/**
 * The name a number at `pos` is said of, only when the sentence makes that plain: the nearest name before it in the
 * same clause, with no other side named in that clause, no other number in between, and no word that hands the
 * clause to someone else ("while", "against", "than" …). Anything less plain is left alone rather than guessed.
 */
function subjectOf(s: string, hits: Hit[], pos: number, idx: Index): Hit | undefined {
  const before = hits.filter((h) => h.end <= pos);
  const who = before[before.length - 1];
  if (!who) return undefined;
  // "the visitors to Maize Rage are ninth": a name after a preposition is the object, not who it is said of.
  if (/\b(to|at|against|vs\.?|versus|over|from|with|of|for|than|by|into|on|beat|beats|edged|host|hosts|visit|visits|face|faces)\s+(?:the\s+)?$/i.test(s.slice(Math.max(0, who.at - 14), who.at))) return undefined;
  const gap = s.slice(who.end, pos);
  if (gap.length > 50 || /[,;:()\u2013\u2014\d]/.test(gap) || HANDOFF.test(gap)) return undefined;
  const clauseStart = Math.max(0, ...[",", ";", ":", " - ", "\u2013", "\u2014"].map((c) => s.lastIndexOf(c, who.at)).map((i) => (i < 0 ? 0 : i)));
  const mine = idx.side.get(who.id) ?? new Set([who.id]);
  if (before.some((h) => h.at >= clauseStart && !mine.has(h.id))) return undefined;
  return who;
}

export function linkCheck(text: string, facts: unknown): { badLinks: string[]; badPlaces: string[] } {
  const idx = indexFacts(facts);
  const badLinks: string[] = [];
  const badPlaces: string[] = [];
  const owner = (n: string) => idx.holders.get(n.replace(/,/g, "")) ?? [];
  for (const s of sentences(text, idx.names.map((n) => n.text))) {
    const hits = findNames(s, idx);
    if (!hits.length) continue;
    const inPair = new Set<number>();

    // Score pairs: "X beat Y 176.00 to 146.50" -> the first side named owns the first score.
    for (const m of s.matchAll(/(\d[\d,]*\.\d\d)\s*(?:to|-|\u2013)\s*(\d[\d,]*\.\d\d)/g)) {
      const [a, b] = [m[1]!, m[2]!];
      inPair.add(m.index!).add(m.index! + m[0].indexOf(b, a.length));
      if (a === b) continue;
      const ha = owner(a).filter((h) => h.names.size), hb = owner(b).filter((h) => h.names.size);
      if (!ha.length || !hb.length) continue;
      const first = hits.filter((h) => h.at < m.index!).find((h) => ha.some((x) => x.names.has(h.id)) !== hb.some((x) => x.names.has(h.id)));
      if (first && !ha.some((x) => x.names.has(first.id))) badLinks.push(`scores in the wrong order: "${m[0]}" after ${first.id}, whose score is ${b}`);
    }

    // Scores, records and percentages said of the wrong side.
    for (const m of s.matchAll(/(?<![\w.])(\d[\d,]*\.\d\d|\d+-\d+(?:-\d+)?|[<>]?\d+%)(?![\w])/g)) {
      if (inPair.has(m.index!)) continue;
      // "a 7-5 club", "two 5-5 teams": a record used to describe teams in general.
      if (/^\d+-\d/.test(m[1]!) && /^\s*(clubs?|teams?|squads?|sides?|records?|crowd|pack|logjam|teams|mark)\b/i.test(s.slice(m.index! + m[0].length))) continue;
      const n = m[1]!.replace(/^[<>]/, "");
      const hs = owner(n);
      if (!hs.length || hs.some((h) => h.names.size === 0)) continue;
      // "33.18 for Andrew Malosh": a name right after "for" is who the number is said of.
      const end = m.index! + m[0].length;
      const forName = hits.find((h) => h.at >= end && /^\s*(?:points?\s+)?for\s+(?:the\s+)?$/.test(s.slice(end, h.at)));
      const who = forName ?? subjectOf(s, hits, m.index!, idx);
      if (who && !hs.some((h) => h.names.has(who.id))) {
        const real = [...new Set(hs.flatMap((h) => [...h.names]))].slice(0, 2).join(" / ");
        badLinks.push(`${m[1]} is given to ${who.id} but belongs to ${real}`);
      }
    }

    // Places and ranks: "sits fourth", "finished 3rd", "the 5 seed", "No. 2", "third place", "the first-place Isotopes".
    const ORDS = "first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth";
    const PLACE = new RegExp(
      `\\b(?:sits?|sitting|finish(?:ed|es)?|rank(?:s|ed)?|is|are|was|were|climbs?|climbed|falls?|fell|drops?|dropped|moves?|moved|slips?|slipped|holds?|held)\\s+(?:the\\s+)?(${ORDS}|\\d{1,2}(?:st|nd|rd|th))\\b(?!\\s+(?:week|game|time|win|loss|round|half|quarter|straight|team|teams|club|squad|one|to|of|and|or|-))|\\b(${ORDS}|\\d{1,2}(?:st|nd|rd|th))[\\s-]+place\\b|\\bNo\\.\\s?(\\d{1,2})\\b|\\b(?:the\\s+|a\\s+)?(\\d{1,2})\\s+seed\\b|\\b(${ORDS}|\\d{1,2}(?:st|nd|rd|th))\\s+seed\\b`,
      "gi",
    );
    for (const m of s.matchAll(PLACE)) {
      // "below sixth place", "outside the 6 seed": a line, not a team's place.
      if (/\b(below|above|outside|inside|behind|ahead of|than|from|down to|up to|between)\s+(?:the\s+)?$/i.test(s.slice(Math.max(0, m.index! - 12), m.index!))) continue;
      const raw = m[1] ?? m[2] ?? m[3] ?? m[4] ?? m[5]!;
      const v = ORD[raw.toLowerCase()] ?? parseInt(raw, 10);
      if (!Number.isFinite(v)) continue;
      // "the first-place Isotopes" is said of the name right after it.
      const end = m.index! + m[0].length;
      const next = hits.find((h) => h.at >= end && /^\s*(?:team\s+|club\s+)?$/.test(s.slice(end, h.at)));
      const who = next ?? subjectOf(s, hits, m.index!, idx);
      if (!who) continue;
      const held = idx.places.get(who.id);
      if (held && held.size && !held.has(v)) badPlaces.push(`"${m[0].trim()}" is said of ${who.id}, whose places in the data are ${[...held].sort((a, b) => a - b).join(", ")}`);
    }
  }
  return { badLinks, badPlaces };
}

/**
 * The style check: phrasing the writer is told never to use, because it claims things the facts don't show (other
 * seasons, causes, judgments of how a team looked). Each hit is sent back for revision; style alone never holds an
 * article (a sentence that keeps it is trimmed instead).
 */
export const STYLE_RULES: { re: RegExp; why: string }[] = [
  { re: /\b(next|last|previous|following|coming) (season|year|fall)\b/i, why: "mentions another season" },
  { re: /\bhopefully\b|\bcan (keep|carry) (this|that|it)\b|\bnext time\b|\bnext fall\b|\binto next\b|\bexpect (it|them|a few|more)\b/i, why: "predicts or hopes about the future" },
  { re: /\b(goes some way to|go(es)? a long way toward|which explains|explains why|that's why|thanks to|because of|was the reason|the reason)\b/i, why: "claims a cause the facts don't show" },
  { re: /\b(surpris\w*|cinderella|dominan\w*|domina(ted|ting)|juggernaut|rarely looked|looked out of place|underdog story|commanding)\b/i, why: "judges how a team looked or played" },
  { re: /\b(wire to wire|from start to finish|from the first week to the last)\b/i, why: "claims a run through the season the facts don't show" },
  { re: /\b(fans|the crowd|felt|feeling|frustrat\w*|thrilled|devastat\w*)\b/i, why: "guesses at feelings" },
  { re: /\bran the table\b/i, why: "says a team won every game; only use it if the record shows no losses" },
];

export function styleProblems(text: string): { phrase: string; why: string }[] {
  const out: { phrase: string; why: string }[] = [];
  for (const r of STYLE_RULES) {
    const m = text.match(new RegExp(r.re.source, "gi"));
    for (const phrase of new Set(m ?? [])) out.push({ phrase, why: r.why });
  }
  return out;
}
