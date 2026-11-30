/**
 * Weekly and per-game awards, given as each week is verified (so they appear during an open season too).
 * Lineup awards use only sides whose lineup is complete and only seasons with the data they need.
 */
import type { Draft, Rule, SeasonCtx } from "./types";
import { addedWeek } from "./season";
import { best, grant, linesIndex, optimalOf, p, regularGames, sideLines, sides, startingSlots, weekTable, weeksOf, type Side } from "./util";

const perWeek = (fn: (s: SeasonCtx, week: number) => Draft[]): Rule => (ctx) => ctx.seasons.flatMap((s) => weeksOf(s).flatMap((w) => fn(s, w)));
const perSide = (fn: (s: SeasonCtx, x: Side) => Draft[]): Rule => (ctx) => ctx.seasons.flatMap((s) => s.games.flatMap(sides).flatMap((x) => fn(s, x)));
const wk = (x: Side) => x.g.matchupPeriod;

export const gameball = perWeek((s, w) => best(weekTable(s, w), (x) => x.for).map((x) => grant(s, "gameball", x.club, `Top score of week ${w}: ${p(x.for)}`, { week: w })));
export const woodenSpoon = perWeek((s, w) => best(weekTable(s, w), (x) => x.for, "min").map((x) => grant(s, "wooden-spoon", x.club, `Lowest score of week ${w}: ${p(x.for)}`, { week: w })));

export const shootout = perWeek((s, w) => {
  const gs = s.games.filter((g) => g.matchupPeriod === w);
  return best(gs, (g) => g.homePointsCenti + g.awayPointsCenti).flatMap((g) => {
    const win = sides(g).find((x) => x.won);
    return win ? [grant(s, "shootout", win.club, `Won week ${w}'s highest-scoring game, ${p(g.homePointsCenti + g.awayPointsCenti)} combined`, { week: w })] : [];
  });
});

export const uglyWin = perWeek((s, w) => {
  const t = weekTable(s, w);
  if (t.length < 4) return [];
  const third = [...t].sort((a, b) => a.for - b.for)[2]!.for;
  return t.filter((x) => x.won && x.for <= third).map((x) => grant(s, "ugly-win", x.club, `Won week ${w} with ${p(x.for)}, one of the three lowest scores`, { week: w }));
});

export const heartbreaker = perWeek((s, w) => {
  const t = weekTable(s, w);
  if (t.length < 3) return [];
  const top = t[0]!.for;
  const second = t.find((x) => x.for < top)?.for;
  if (second === undefined || t.filter((x) => x.for === top).length > 1) return [];
  return t.filter((x) => x.for === second && x.lost).map((x) => grant(s, "heartbreaker", x.club, `Lost in week ${w} with ${p(x.for)}, the second-highest score`, { week: w }));
});

export const photoFinish = perSide((s, x) => (x.won && x.for - x.against < 100 ? [grant(s, "photo-finish", x.club, `Won by ${p(x.for - x.against)} in week ${wk(x)}`, { week: wk(x) })] : []));
export const badBeat = perSide((s, x) => (x.lost && x.against - x.for < 100 ? [grant(s, "bad-beat", x.club, `Lost by ${p(x.against - x.for)} in week ${wk(x)}`, { week: wk(x) })] : []));

export const bigNumber: Rule = (ctx) =>
  ctx.seasons.flatMap((s) => s.games.flatMap(sides).filter((x) => x.for >= ctx.thresholds.bigNumberCenti).map((x) => grant(s, "big-number", x.club, `Scored ${p(x.for)} in week ${wk(x)} (line: ${p(ctx.thresholds.bigNumberCenti)})`, { week: wk(x) })));

/** Beat the team that began the week alone in first, while your own record was below .500. Regular season only. */
export const giantKiller: Rule = (ctx) =>
  ctx.seasons.flatMap((s) => {
    const reg = regularGames(s);
    const out: Draft[] = [];
    const rec = new Map<number, { w: number; g: number }>();
    for (let w = 1; w <= s.standingsThrough; w++) {
      const games = reg.filter((g) => g.matchupPeriod === w);
      if (w > 1) {
        const top = best([...rec.entries()], ([, r]) => r.w);
        const leader = top.length === 1 ? top[0]![0] : null;
        for (const x of games.flatMap(sides)) {
          const mine = rec.get(x.club);
          // w counts half-games (2 a win, 1 a tie) and g counts 2 per game, so below .500 is 2w < g.
          if (leader !== null && x.opp === leader && x.won && mine && mine.w * 2 < mine.g) out.push(grant(s, "giant-killer", x.club, `Beat the first-place team in week ${w} while below .500`, { week: w }));
        }
      }
      for (const x of games.flatMap(sides)) {
        const r = rec.get(x.club) ?? { w: 0, g: 0 };
        r.w += x.won ? 2 : x.lost ? 0 : 1;
        r.g += 2;
        rec.set(x.club, r);
      }
    }
    return out;
  });

/** Streak awards: one per streak of 5+, given in the week the streak reached five. Regular season, within a season. */
const streakRule = (awardId: string, kind: "won" | "lost"): Rule => (ctx) =>
  ctx.seasons.flatMap((s) => {
    const out: Draft[] = [];
    const run = new Map<number, number>();
    for (let w = 1; w <= s.standingsThrough; w++) {
      for (const x of regularGames(s).filter((g) => g.matchupPeriod === w).flatMap(sides)) {
        const n = x[kind] ? (run.get(x.club) ?? 0) + 1 : 0;
        run.set(x.club, n);
        if (n === 5) out.push(grant(s, awardId, x.club, `${kind === "won" ? "Won" : "Lost"} five in a row, weeks ${w - 4} to ${w}`, { week: w }));
      }
    }
    return out;
  });
export const hotStreak = streakRule("hot-streak", "won");
export const coldStreak = streakRule("cold-streak", "lost");

// ---- Lineup awards ----

const withLines = (fn: (s: SeasonCtx, x: Side, lines: NonNullable<ReturnType<typeof sideLines>>, idx: ReturnType<typeof linesIndex>) => Draft[], needs: (s: SeasonCtx) => boolean): Rule => (ctx) =>
  ctx.seasons.filter(needs).flatMap((s) => {
    const idx = linesIndex(s);
    return s.games.flatMap(sides).flatMap((x) => {
      if (x.complete !== true) return [];
      const ls = idx.get(`${wk(x)}:${x.club}`);
      return ls ? fn(s, x, ls, idx) : [];
    });
  });
const full = (s: SeasonCtx) => s.coverage === "full" && !!s.lines;
const starters = (s: SeasonCtx) => (s.coverage === "full" || s.coverage === "starters" || s.coverage === "partial") && !!s.lines;

export const monsterGame: Rule = (ctx) =>
  withLines((s, x, ls) => {
    const big = ls.filter((l) => l.started && l.pts >= ctx.thresholds.monsterGameCenti).sort((a, b) => b.pts - a.pts)[0];
    return big ? [grant(s, "monster-game", x.club, `${big.name} scored ${p(big.pts)} in week ${wk(x)}`, { week: wk(x) })] : [];
  }, starters)(ctx);

export const gooseEgg = withLines((s, x, ls) => {
  const z = ls.find((l) => l.started && l.pts <= 0);
  return z ? [grant(s, "goose-egg", x.club, `Started ${z.name}, who scored ${p(z.pts)} in week ${wk(x)}`, { week: wk(x) })] : [];
}, starters);

export const emptySeat = withLines((s, x, ls) => {
  const need = startingSlots(s.slotCounts);
  const have = ls.filter((l) => l.started).length;
  return need > 0 && have < need ? [grant(s, "empty-seat", x.club, `Started ${have} of ${need} lineup slots in week ${wk(x)}`, { week: wk(x) })] : [];
}, starters);

export const perfectLineup = withLines((s, x, ls) => {
  const actual = ls.filter((l) => l.started).reduce((a, l) => a + l.pts, 0);
  return actual > 0 && actual === optimalOf(ls, s.slotCounts) ? [grant(s, "perfect-lineup", x.club, `Started the best possible lineup in week ${wk(x)} (${p(actual)})`, { week: wk(x) })] : [];
}, full);

export const benchBlunder = withLines((s, x, ls) => {
  if (!x.lost) return [];
  const opt = optimalOf(ls, s.slotCounts);
  return opt > x.against ? [grant(s, "bench-blunder", x.club, `Lost ${p(x.for)}–${p(x.against)} in week ${wk(x)}; the best lineup scored ${p(opt)}`, { week: wk(x) })] : [];
}, full);

export const benchwarmer = withLines((s, x, ls) => {
  const topStarter = Math.max(0, ...ls.filter((l) => l.started).map((l) => l.pts));
  const b = ls.filter((l) => !l.started && l.slot !== "IR" && l.pts > topStarter).sort((a, c) => c.pts - a.pts)[0];
  return b ? [grant(s, "benchwarmer", x.club, `${b.name} scored ${p(b.pts)} on the bench in week ${wk(x)}, more than any starter`, { week: wk(x) })] : [];
}, full);

export const tinkerStinker = withLines((s, x, ls, idx) => {
  if (!x.lost) return [];
  const margin = x.against - x.for;
  const lastWeek = idx.get(`${wk(x) - 1}:${x.club}`);
  const prevGame = s.games.find((g) => g.matchupPeriod === wk(x) - 1 && (g.homeClubId === x.club || g.awayClubId === x.club));
  const prevComplete = prevGame && (prevGame.homeClubId === x.club ? prevGame.homeLineupComplete : prevGame.awayLineupComplete);
  if (!lastWeek || prevComplete !== true) return [];
  const startedBefore = new Set(lastWeek.filter((l) => l.started).map((l) => l.playerId));
  const b = ls.filter((l) => !l.started && l.slot !== "IR" && startedBefore.has(l.playerId) && l.pts > margin).sort((a, c) => c.pts - a.pts)[0];
  return b ? [grant(s, "tinker-stinker", x.club, `Benched ${b.name} (${p(b.pts)}) in week ${wk(x)} after starting him the week before; lost by ${p(margin)}`, { week: wk(x) })] : [];
}, full);

export const underdog: Rule = (ctx) =>
  ctx.seasons.filter((s) => !!s.lines).flatMap((s) => {
    const idx = linesIndex(s);
    const proj = (week: number, club: number) => {
      const st = (idx.get(`${week}:${club}`) ?? []).filter((l) => l.started);
      return st.length && st.every((l) => l.proj !== null) ? st.reduce((a, l) => a + l.proj!, 0) : null;
    };
    return s.games.flatMap(sides).flatMap((x) => {
      if (!x.won || x.complete !== true) return [];
      const opp = sides(x.g).find((y) => y.club === x.opp)!;
      if (opp.complete !== true) return [];
      const a = proj(wk(x), x.club), b = proj(wk(x), x.opp);
      return a !== null && b !== null && a < b ? [grant(s, "underdog", x.club, `Won week ${wk(x)} projected ${p(a)} to ${p(b)}`, { week: wk(x) })] : [];
    });
  });

export const waiverSteal: Rule = (ctx) =>
  ctx.seasons.filter((s) => !!s.lines && !!s.moves).flatMap((s) => {
    const added = addedWeek(s);
    const complete = new Map<string, boolean | null>();
    for (const x of s.games.flatMap(sides)) complete.set(`${wk(x)}:${x.club}`, x.complete);
    const first = new Map<string, NonNullable<typeof s.lines>[number]>();
    for (const l of [...s.lines!].sort((a, b) => a.week - b.week)) {
      const k = `${l.clubId}:${l.playerId}`;
      const w = added.get(k);
      if (w === undefined || !l.started || l.week < w || first.has(k)) continue;
      first.set(k, l);
    }
    return [...first.values()].filter((l) => l.pts >= 2500 && complete.get(`${l.week}:${l.clubId}`) === true).map((l) => grant(s, "waiver-steal", l.clubId, `${l.name} scored ${p(l.pts)} in his first start after being picked up (week ${l.week})`, { week: l.week }));
  });

export const WEEKLY_RULES: Record<string, Rule> = {
  gameball,
  "wooden-spoon": woodenSpoon,
  shootout,
  "ugly-win": uglyWin,
  heartbreaker,
  "photo-finish": photoFinish,
  "bad-beat": badBeat,
  "big-number": bigNumber,
  "giant-killer": giantKiller,
  "hot-streak": hotStreak,
  "cold-streak": coldStreak,
  "monster-game": monsterGame,
  "goose-egg": gooseEgg,
  "empty-seat": emptySeat,
  "perfect-lineup": perfectLineup,
  "bench-blunder": benchBlunder,
  benchwarmer,
  "tinker-stinker": tinkerStinker,
  underdog,
  "waiver-steal": waiverSteal,
};
