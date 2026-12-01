/**
 * Clinched and eliminated: proven, never estimated. A flag is shown only when it holds for every possible result of
 * the remaining regular-season games (wins, losses, and ties, which this league can have).
 *
 * Seeding follows ESPN (checked against every finished season): division winners are seeded first, then everyone
 * else by record, then points for. Future points are unknown, so a tie on record always goes against the team being
 * proven: "clinched" assumes it loses every tiebreak, "eliminated" assumes it wins every one.
 *
 * Method: with up to 12 games left, every combination of results (3^12 = 531,441 at most) is checked: exact. With
 * more, a cautious bound is used that treats each team's best and worst finish independently. It can miss a clinch
 * that head-to-head games would prove, but it can never show a wrong one.
 */

export type ClinchInput = {
  clubs: number[];
  /** Wins so far, ties counting half. */
  wins: Map<number, number>;
  divisionOf: Map<number, number | null>;
  remaining: { homeClubId: number; awayClubId: number }[];
  playoffTeams: number;
  /** Seeds that get a first-round bye. */
  byes: number;
};

export type Clinch = { clubId: number; playoffs: "clinched" | "eliminated" | null; bye: boolean; division: boolean };

const EXACT_MAX_GAMES = 12;

/** One finished table: who's in for sure, in the worst case for `t`, and who could be, in the best case. */
function judge(t: number, w: Map<number, number>, inp: ClinchInput) {
  const tw = w.get(t)!;
  const myDiv = inp.divisionOf.get(t) ?? null;
  const others = inp.clubs.filter((c) => c !== t);
  const divs = [...new Set(inp.clubs.map((c) => inp.divisionOf.get(c) ?? null))].filter((d) => d !== null);
  const D = divs.length;
  // Worst case for t: every tie on record goes against it.
  const strictDivLeader = myDiv === null ? false : others.every((c) => inp.divisionOf.get(c) !== myDiv || w.get(c)! < tw);
  const atOrAbove = others.filter((c) => w.get(c)! >= tw);
  const divsWithOneAtOrAbove = new Set(atOrAbove.map((c) => inp.divisionOf.get(c) ?? null).filter((d) => d !== null)).size;
  let worstIn: boolean;
  let worstSeed: number;
  if (D === 0) {
    worstSeed = atOrAbove.length + 1;
    worstIn = worstSeed <= inp.playoffTeams;
  } else if (strictDivLeader) {
    // Seeded among the division winners: other divisions' winners at or above t go first.
    const otherWinnersAbove = divs.filter((d) => d !== myDiv && others.some((c) => inp.divisionOf.get(c) === d && w.get(c)! >= tw)).length;
    worstSeed = otherWinnersAbove + 1;
    worstIn = true;
  } else {
    // D winners take spots; every non-winner at or above t goes ahead of it too.
    const ahead = D + atOrAbove.length - divsWithOneAtOrAbove;
    worstSeed = ahead + 1;
    worstIn = ahead < inp.playoffTeams;
  }
  // Best case for t: every tie on record goes its way.
  const bestDivLeader = myDiv === null ? false : others.every((c) => inp.divisionOf.get(c) !== myDiv || w.get(c)! <= tw);
  let bestIn: boolean;
  if (D === 0) bestIn = others.filter((c) => w.get(c)! > tw).length < inp.playoffTeams;
  else if (bestDivLeader) bestIn = true;
  else {
    const above = others.filter((c) => w.get(c)! > tw);
    const divsWithOneAbove = new Set(above.map((c) => inp.divisionOf.get(c) ?? null).filter((d) => d !== null)).size;
    bestIn = D + above.length - divsWithOneAbove < inp.playoffTeams;
  }
  return { worstIn, bestIn, worstBye: worstSeed <= inp.byes, strictDivLeader };
}

export function clinchStatus(inp: ClinchInput): Clinch[] {
  const g = inp.remaining.length;
  const out = new Map(inp.clubs.map((c) => [c, { always: true, never: true, alwaysBye: true, alwaysDiv: true }]));
  const apply = (w: Map<number, number>, only?: number) => {
    for (const t of only === undefined ? inp.clubs : [only]) {
      const j = judge(t, w, inp);
      const o = out.get(t)!;
      if (!j.worstIn) o.always = false;
      if (j.bestIn) o.never = false;
      if (!j.worstBye) o.alwaysBye = false;
      if (!j.strictDivLeader) o.alwaysDiv = false;
    }
  };

  if (g <= EXACT_MAX_GAMES) {
    // Every combination: 0 = home wins, 1 = away wins, 2 = tie.
    const w = new Map(inp.wins);
    const walk = (i: number) => {
      if (i === g) return apply(w);
      const { homeClubId: h, awayClubId: a } = inp.remaining[i]!;
      for (const r of [0, 1, 2]) {
        const dh = r === 0 ? 1 : r === 2 ? 0.5 : 0;
        const da = r === 1 ? 1 : r === 2 ? 0.5 : 0;
        w.set(h, w.get(h)! + dh);
        w.set(a, w.get(a)! + da);
        walk(i + 1);
        w.set(h, w.get(h)! - dh);
        w.set(a, w.get(a)! - da);
      }
    };
    walk(0);
  } else {
    // Cautious bound: each team's best and worst finish taken independently (gives rivals more than is possible).
    const left = new Map(inp.clubs.map((c) => [c, 0]));
    for (const r of inp.remaining) {
      left.set(r.homeClubId, left.get(r.homeClubId)! + 1);
      left.set(r.awayClubId, left.get(r.awayClubId)! + 1);
    }
    for (const t of inp.clubs) {
      // Worst for t: t loses out, every rival wins out.
      apply(new Map(inp.clubs.map((c) => [c, inp.wins.get(c)! + (c === t ? 0 : left.get(c)!)])), t);
      // Best for t: t wins out, every rival loses out.
      apply(new Map(inp.clubs.map((c) => [c, inp.wins.get(c)! + (c === t ? left.get(c)! : 0)])), t);
    }
  }

  return inp.clubs.map((c) => {
    const o = out.get(c)!;
    return { clubId: c, playoffs: o.always ? "clinched" : o.never ? "eliminated" : null, bye: o.alwaysBye, division: o.alwaysDiv };
  });
}
