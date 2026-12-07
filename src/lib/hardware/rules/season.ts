/**
 * Season awards. Regular-season awards are given once the whole regular season is verified; awards that need the
 * playoffs wait for the season to be complete. Final places always come from ESPN's final rank.
 */
import { divisionLabel, type DivisionSlot } from "@/lib/hardware/league-names";
import type { Ctx, Draft, Rule, SeasonCtx } from "./types";
import { allComplete, best, finalOf, grant, linesIndex, loserOf, madePlayoffs, optimalOf, ownerOf, p, regularDone, regularGames, sides, statsOf, winnerOf, winnersBracket } from "./util";
import { hasBench } from "@/lib/data/lineup-status";

const each = (ctx: Ctx, when: (s: SeasonCtx) => boolean, fn: (s: SeasonCtx) => Draft[]): Draft[] => ctx.seasons.filter(when).flatMap(fn);
const rec = (w: number, l: number, t: number) => (t ? `${w}-${l}-${t}` : `${w}-${l}`);
const done = regularDone;
const complete = (s: SeasonCtx) => s.complete;

export const champsCup: Rule = (ctx) =>
  each(ctx, complete, (s) => {
    const f = finalOf(s);
    const w = f && winnerOf(f);
    if (!f || w == null || w !== s.championClubId) return [];
    return [grant(s, "the-champs-cup", w, `Won the ${s.year} final, ${p(Math.max(f.homePointsCenti, f.awayPointsCenti))} to ${p(Math.min(f.homePointsCenti, f.awayPointsCenti))}`)];
  });

export const runnerUp: Rule = (ctx) =>
  each(ctx, complete, (s) => {
    const f = finalOf(s);
    const l = f && loserOf(f);
    if (!f || l == null || s.teams.find((t) => t.clubId === l)?.finalRank !== 2) return [];
    return [grant(s, "runner-up", l, `Lost the ${s.year} final`)];
  });

export const thirdPlace: Rule = (ctx) =>
  each(ctx, complete, (s) => {
    const f = finalOf(s);
    if (!f) return [];
    const semis = winnersBracket(s).filter((g) => g.matchupPeriod === f.matchupPeriod - 1 && g.awayClubId !== null);
    const semiLosers = new Set(semis.map(loserOf).filter((x): x is number => x != null));
    const game = s.games.find((g) => g.matchupPeriod === f.matchupPeriod && g !== f && semiLosers.has(g.homeClubId) && semiLosers.has(g.awayClubId!));
    const w = game && winnerOf(game);
    if (w == null || s.teams.find((t) => t.clubId === w)?.finalRank !== 3) return [];
    return [grant(s, "third-place", w, `Won the ${s.year} third-place game`)];
  });

export const regularSeasonCrown: Rule = (ctx) =>
  each(ctx, done, (s) => {
    const st = statsOf(s);
    const top = best(st, (x) => x.wins * 2 + x.ties);
    let winners = top;
    if (top.length > 1) {
      const one = top.find((x) => s.teams.find((t) => t.clubId === x.clubId)?.seed === 1);
      winners = one ? [one] : top;
    }
    return winners.map((x) => grant(s, "regular-season-crown", x.clubId, `Best regular-season record, ${rec(x.wins, x.losses, x.ties)}`));
  });

export const pointsTitle: Rule = (ctx) =>
  each(ctx, done, (s) => best(statsOf(s), (x) => x.pointsForCenti).map((x) => grant(s, "points-title", x.clubId, `Most regular-season points, ${p(x.pointsForCenti)}`)));

/** Each division's winner: best record in the division, ESPN's seeding breaking ties. */
function divisionWinners(s: SeasonCtx) {
  if (!s.teams.length || s.teams.some((t) => t.divisionId == null)) return [];
  const st = statsOf(s);
  const out: { divisionId: number; x: ReturnType<typeof statsOf>[number] }[] = [];
  for (const div of new Set(s.teams.map((t) => t.divisionId!))) {
    const members = st.filter((x) => s.teams.find((t) => t.clubId === x.clubId)?.divisionId === div);
    let top = best(members, (x) => x.wins * 2 + x.ties);
    if (top.length > 1) top = best(top, (x) => -(s.teams.find((t) => t.clubId === x.clubId)?.seed ?? 99));
    out.push(...top.map((x) => ({ divisionId: div, x })));
  }
  return out;
}

export const divisionTitle: Rule = (ctx) =>
  each(ctx, done, (s) => divisionWinners(s).map(({ x }) => grant(s, "division-title", x.clubId, `Best record in the division, ${rec(x.wins, x.losses, x.ties)}`)));

/**
 * The banner for one division slot's winner: award id "division-banner-<slot>". The slot's division is the one ESPN
 * names as the league's divisionNames says ("East" and "West" unless the league names them otherwise).
 */
export const divisionBanner = (slot: DivisionSlot): Rule => (ctx) =>
  each(ctx, done, (s) => {
    const name = divisionLabel(slot).trim().toLowerCase();
    const div = s.divisions.find((d) => d.name.trim().toLowerCase() === name);
    if (!div) return [];
    return divisionWinners(s)
      .filter((w) => w.divisionId === div.id)
      .map(({ x }) => grant(s, `division-banner-${slot}`, x.clubId, `Won the ${div.name} division, ${rec(x.wins, x.losses, x.ties)}`));
  });

/** The league champion's banner: the same winner as The Champs Cup. */
export const championBanner: Rule = (ctx) =>
  each(ctx, complete, (s) => {
    const f = finalOf(s);
    const w = f && winnerOf(f);
    if (!f || w == null || w !== s.championClubId) return [];
    return [grant(s, "champion-banner", w, `${s.year} league champion, ${p(Math.max(f.homePointsCenti, f.awayPointsCenti))} to ${p(Math.min(f.homePointsCenti, f.awayPointsCenti))} in the final`)];
  });

export const consolationCup: Rule = (ctx) =>
  each(ctx, complete, (s) => {
    const target = s.playoffTeams + 1;
    const t = s.teams.find((x) => x.finalRank === target && (x.seed ?? 99) > s.playoffTeams);
    if (!t) return [];
    const last = Math.max(...s.games.map((g) => g.matchupPeriod));
    const won = s.games.some((g) => g.matchupPeriod === last && g.isPlayoff && g.playoffTier !== "WINNERS_BRACKET" && winnerOf(g) === t.clubId);
    return won ? [grant(s, "consolation-cup", t.clubId, `Won the ${s.year} consolation final (finished ${target}th)`)] : [];
  });

export const perfectSeason: Rule = (ctx) =>
  each(ctx, done, (s) => statsOf(s).filter((x) => x.losses === 0 && x.ties === 0 && x.wins > 0).map((x) => grant(s, "perfect-season", x.clubId, `Went ${x.wins}-0 in the regular season`)));

export const allPlayKing: Rule = (ctx) =>
  each(ctx, done, (s) => best(statsOf(s), (x) => x.allPlayWins * 2 + x.allPlayTies).map((x) => grant(s, "all-play-king", x.clubId, `Best all-play record, ${rec(x.allPlayWins, x.allPlayLosses, x.allPlayTies)}`)));

export const horseshoe: Rule = (ctx) =>
  each(ctx, done, (s) => best(statsOf(s), (x) => x.luckMilli).filter((x) => x.luckMilli > 0).map((x) => grant(s, "the-horseshoe", x.clubId, `Won ${(x.luckMilli / 1000).toFixed(2)} more games than all-play expected`)));

export const hardLuck: Rule = (ctx) =>
  each(ctx, done, (s) => best(statsOf(s), (x) => x.luckMilli, "min").filter((x) => x.luckMilli < 0).map((x) => grant(s, "hard-luck-medal", x.clubId, `Won ${(-x.luckMilli / 1000).toFixed(2)} fewer games than all-play expected`)));

export const ironWall: Rule = (ctx) =>
  each(ctx, done, (s) => best(statsOf(s), (x) => x.pointsAgainstCenti, "min").map((x) => grant(s, "iron-wall", x.clubId, `Fewest points against, ${p(x.pointsAgainstCenti)}`)));

export const mrConsistent: Rule = (ctx) =>
  each(ctx, done, (s) => best(statsOf(s), (x) => x.highCenti - x.lowCenti, "min").map((x) => grant(s, "mr-consistent", x.clubId, `Smallest gap between best and worst week, ${p(x.highCenti - x.lowCenti)}`)));

export const seasonHigh: Rule = (ctx) =>
  each(ctx, complete, (s) => best(s.games.flatMap(sides), (x) => x.for).map((x) => grant(s, "season-high", x.club, `Scored ${p(x.for)} in week ${x.g.matchupPeriod}`, { week: x.g.matchupPeriod })));

const beatdowns = (s: SeasonCtx) => best(s.games.flatMap(sides).filter((x) => x.won), (x) => x.for - x.against);
export const biggestBeatdown: Rule = (ctx) =>
  each(ctx, complete, (s) => beatdowns(s).map((x) => grant(s, "biggest-beatdown", x.club, `Won by ${p(x.for - x.against)} in week ${x.g.matchupPeriod}`, { week: x.g.matchupPeriod })));
export const bodyBag: Rule = (ctx) =>
  each(ctx, complete, (s) => beatdowns(s).map((x) => grant(s, "body-bag", x.opp, `Lost by ${p(x.for - x.against)} in week ${x.g.matchupPeriod}`, { week: x.g.matchupPeriod })));

export const mostImproved: Rule = (ctx) =>
  each(ctx, done, (s) => {
    const prev = ctx.seasons.find((x) => x.year === s.year - 1);
    if (!prev || !regularDone(prev)) return [];
    const before = new Map(statsOf(prev).map((x) => [ownerOf(prev, x.clubId), x.wins * 2 + x.ties]));
    const rises = statsOf(s).flatMap((x) => {
      const o = ownerOf(s, x.clubId);
      const b = o == null ? undefined : before.get(o);
      return b === undefined ? [] : [{ x, rise: x.wins * 2 + x.ties - b }];
    });
    return best(rises.filter((r) => r.rise >= 6), (r) => r.rise).map((r) => grant(s, "most-improved", r.x.clubId, `${r.rise / 2} more wins than the season before`));
  });

const firstGames = (s: SeasonCtx, club: number, n: number) => regularGames(s).flatMap(sides).filter((x) => x.club === club).sort((a, b) => a.g.matchupPeriod - b.g.matchupPeriod).slice(0, n);

export const lazarus: Rule = (ctx) =>
  each(ctx, complete, (s) =>
    s.teams.filter((t) => madePlayoffs(s, t.clubId) && firstGames(s, t.clubId, 3).length === 3 && firstGames(s, t.clubId, 3).every((x) => x.lost)).map((t) => grant(s, "lazarus", t.clubId, `Made the playoffs after starting 0-3`)),
  );

export const theCollapse: Rule = (ctx) =>
  each(ctx, complete, (s) =>
    s.teams.filter((t) => !madePlayoffs(s, t.clubId) && firstGames(s, t.clubId, 5).length === 5 && firstGames(s, t.clubId, 5).every((x) => x.won)).map((t) => grant(s, "the-collapse", t.clubId, `Started 5-0 and missed the playoffs`)),
  );

export const wireToWire: Rule = (ctx) =>
  each(ctx, done, (s) => {
    const reg = regularGames(s);
    const wins = new Map<number, number>();
    let leader: number | null | undefined;
    for (let w = 1; w <= s.regularWeeks; w++) {
      for (const x of reg.filter((g) => g.matchupPeriod === w).flatMap(sides)) wins.set(x.club, (wins.get(x.club) ?? 0) + (x.won ? 2 : x.lost ? 0 : 1));
      const top = best([...wins.entries()], (e) => e[1]);
      const sole = top.length === 1 ? top[0]![0] : null;
      if (leader === undefined) leader = sole;
      if (sole === null || sole !== leader) return [];
    }
    return leader != null ? [grant(s, "wire-to-wire", leader, `Alone in first after every week of the ${s.year} regular season`)] : [];
  });

export const cinderella: Rule = (ctx) =>
  each(ctx, complete, (s) => {
    const champ = s.teams.find((t) => t.clubId === s.championClubId);
    const lowest = Math.max(...s.teams.filter((t) => madePlayoffs(s, t.clubId)).map((t) => t.seed!));
    return champ && champ.seed === lowest && lowest > 1 ? [grant(s, "cinderella", champ.clubId, `Won the title as the ${lowest} seed, the lowest in the field`)] : [];
  });

export const theSacko: Rule = (ctx) =>
  each(ctx, complete, (s) => s.teams.filter((t) => t.finalRank === s.teamCount).map((t) => grant(s, "the-sacko", t.clubId, `Finished last (${s.teamCount}th of ${s.teamCount}), ESPN's final rank`)));

export const topSeedFlop: Rule = (ctx) =>
  each(ctx, complete, (s) => {
    const one = s.teams.find((t) => t.seed === 1);
    if (!one) return [];
    const first = winnersBracket(s).filter((g) => g.awayClubId !== null && (g.homeClubId === one.clubId || g.awayClubId === one.clubId)).sort((a, b) => a.matchupPeriod - b.matchupPeriod)[0];
    return first && loserOf(first) === one.clubId ? [grant(s, "top-seed-flop", one.clubId, `Lost its first playoff game as the #1 seed (week ${first.matchupPeriod})`, { week: first.matchupPeriod })] : [];
  });

export const paperTiger: Rule = (ctx) =>
  each(ctx, complete, (s) => best(statsOf(s), (x) => x.pointsForCenti).filter((x) => !madePlayoffs(s, x.clubId)).map((x) => grant(s, "paper-tiger", x.clubId, `Won the Points Title (${p(x.pointsForCenti)}) but missed the playoffs`)));

const champOwner = (s: SeasonCtx | undefined) => (s?.complete && s.championClubId != null ? ownerOf(s, s.championClubId) : null);

export const champHangover: Rule = (ctx) =>
  each(ctx, complete, (s) => {
    const o = champOwner(ctx.seasons.find((x) => x.year === s.year - 1));
    const t = o == null ? undefined : s.teams.find((x) => x.ownerId === o);
    return t && !madePlayoffs(s, t.clubId) ? [grant(s, "champ-hangover", t.clubId, `Won the ${s.year - 1} title, then missed the ${s.year} playoffs`)] : [];
  });

export const backToBack: Rule = (ctx) =>
  each(ctx, complete, (s) => {
    const o = champOwner(s);
    return o != null && o === champOwner(ctx.seasons.find((x) => x.year === s.year - 1)) ? [grant(s, "back-to-back", s.championClubId!, `Won the title in ${s.year - 1} and ${s.year}`)] : [];
  });

export const tradeBaron: Rule = (ctx) =>
  each(ctx, complete, (s) => {
    if (!s.moves) return [];
    const n = new Map<number, Set<string>>();
    for (const m of s.moves) for (const i of m.items) if (i.action === "trade") for (const c of [i.fromClubId, i.toClubId]) if (c != null) n.set(c, (n.get(c) ?? new Set()).add(m.id));
    return best([...n.entries()].filter(([, v]) => v.size > 0), ([, v]) => v.size).map(([c, v]) => grant(s, "trade-baron", c, `Completed ${v.size} trade${v.size === 1 ? "" : "s"}, the most in ${s.year}`));
  });

/** Lineup-based season awards: need bench data and every side complete, or the comparison isn't fair. */
export const sharpestManager: Rule = (ctx) =>
  each(ctx, (s) => regularDone(s) && hasBench(s.coverage) && allComplete(s), (s) => {
    const idx = linesIndex(s);
    const tot = new Map<number, { a: number; o: number }>();
    for (const g of regularGames(s)) for (const x of sides(g)) {
      const ls = idx.get(`${g.matchupPeriod}:${x.club}`);
      if (!ls) return [];
      const t = tot.get(x.club) ?? { a: 0, o: 0 };
      t.a += ls.filter((l) => l.started).reduce((a, l) => a + l.pts, 0);
      t.o += optimalOf(ls, s.slotCounts);
      tot.set(x.club, t);
    }
    // Compare a/o exactly by cross-multiplying, then share ties.
    const list = [...tot.entries()].filter(([, t]) => t.o > 0);
    let top: typeof list = [];
    for (const e of list) {
      if (!top.length) top = [e];
      else {
        const c = e[1].a * top[0]![1].o - top[0]![1].a * e[1].o;
        if (c > 0) top = [e];
        else if (c === 0) top.push(e);
      }
    }
    return top.map(([c, t]) => grant(s, "sharpest-manager", c, `Lineup efficiency ${((t.a / t.o) * 100).toFixed(2)}%: ${p(t.a)} of a possible ${p(t.o)}`));
  });

export const draftDayKing: Rule = (ctx) =>
  each(ctx, (s) => regularDone(s) && !!s.lines && s.picks.length > 0 && allComplete(s), (s) => {
    const drafted = new Set(s.picks.map((x) => `${x.clubId}:${x.playerId}`));
    const tot = new Map<number, number>();
    for (const l of s.lines!) if (l.started && l.week <= s.regularWeeks && drafted.has(`${l.clubId}:${l.playerId}`)) tot.set(l.clubId, (tot.get(l.clubId) ?? 0) + l.pts);
    return best([...tot.entries()], ([, v]) => v).map(([c, v]) => grant(s, "draft-day-king", c, `Drafted players scored ${p(v)} in weeks they started`));
  });

export const waiverHawk: Rule = (ctx) =>
  each(ctx, (s) => regularDone(s) && !!s.lines && !!s.moves && allComplete(s), (s) => {
    const added = addedWeek(s);
    const tot = new Map<number, number>();
    for (const l of s.lines!) {
      const w = added.get(`${l.clubId}:${l.playerId}`);
      if (w !== undefined && l.started && l.week >= w && l.week <= s.regularWeeks) tot.set(l.clubId, (tot.get(l.clubId) ?? 0) + l.pts);
    }
    return best([...tot.entries()].filter(([, v]) => v > 0), ([, v]) => v).map(([c, v]) => grant(s, "waiver-hawk", c, `Waiver and free-agent pickups scored ${p(v)} in weeks they started`));
  });

/** First week each (club, player) was added from waivers or free agency. */
export function addedWeek(s: SeasonCtx): Map<string, number> {
  const m = new Map<string, number>();
  for (const mv of s.moves ?? []) {
    if (mv.week == null) continue;
    for (const i of mv.items) {
      if (i.action !== "add" || i.toClubId == null) continue;
      const k = `${i.toClubId}:${i.playerId}`;
      if (!m.has(k) || m.get(k)! > mv.week) m.set(k, mv.week);
    }
  }
  return m;
}

export const SEASON_RULES: Record<string, Rule> = {
  "the-champs-cup": champsCup,
  "runner-up": runnerUp,
  "third-place": thirdPlace,
  "regular-season-crown": regularSeasonCrown,
  "points-title": pointsTitle,
  "division-title": divisionTitle,
  "division-banner-east": divisionBanner("east"),
  "division-banner-west": divisionBanner("west"),
  "champion-banner": championBanner,
  "consolation-cup": consolationCup,
  "perfect-season": perfectSeason,
  "all-play-king": allPlayKing,
  "the-horseshoe": horseshoe,
  "hard-luck-medal": hardLuck,
  "sharpest-manager": sharpestManager,
  "draft-day-king": draftDayKing,
  "waiver-hawk": waiverHawk,
  "most-improved": mostImproved,
  lazarus,
  "season-high": seasonHigh,
  "biggest-beatdown": biggestBeatdown,
  "wire-to-wire": wireToWire,
  cinderella,
  "iron-wall": ironWall,
  "mr-consistent": mrConsistent,
  "trade-baron": tradeBaron,
  "the-sacko": theSacko,
  "top-seed-flop": topSeedFlop,
  "the-collapse": theCollapse,
  "body-bag": bodyBag,
  "paper-tiger": paperTiger,
  "champ-hangover": champHangover,
  "back-to-back": backToBack,
};
