/**
 * Career awards: follow the owner across seasons and club names. Each milestone step is its own grant, given in the
 * week (or season) it was reached. Career grants are only ever added, never taken away.
 */
import type { Ctx, Draft, Rule, Step } from "./types";
import { gameball } from "./weekly";
import { grant, madePlayoffs, ownerOf, p, regularGames, sides } from "./util";

const STEPS: Step[] = ["bronze", "silver", "gold"];

/** Walk every owner's regular-season games in order, adding up `value`; grant each step the first time it's reached. */
function ladder(ctx: Ctx, awardId: string, targets: [number, number, number] | undefined, value: (x: ReturnType<typeof sides>[number]) => number, describe: (target: number) => string): Draft[] {
  if (!targets) return [];
  const total = new Map<number, number>();
  const out: Draft[] = [];
  for (const s of ctx.seasons) {
    for (const g of [...regularGames(s)].sort((a, b) => a.matchupPeriod - b.matchupPeriod)) {
      for (const x of sides(g)) {
        const o = ownerOf(s, x.club);
        if (o == null) continue;
        const before = total.get(o) ?? 0;
        const after = before + value(x);
        total.set(o, after);
        targets.forEach((t, i) => {
          if (before < t && after >= t) out.push(grant(s, awardId, x.club, describe(t), { step: STEPS[i]!, week: g.matchupPeriod }));
        });
      }
    }
  }
  return out;
}

export const careerWins: Rule = (ctx) => ladder(ctx, "career-wins", ctx.stepTargets["career-wins"], (x) => (x.won ? 1 : 0), (t) => `Reached ${t} career regular-season wins`);

export const careerPoints: Rule = (ctx) => ladder(ctx, "career-points", ctx.thresholds.careerPoints, (x) => x.for, (t) => `Reached ${p(t)} career regular-season points`);

export const playoffRegular: Rule = (ctx) => {
  const targets = ctx.stepTargets["playoff-regular"];
  if (!targets) return [];
  const n = new Map<number, number>();
  const out: Draft[] = [];
  for (const s of ctx.seasons.filter((x) => x.complete)) {
    for (const t of s.teams) {
      if (t.ownerId == null || !madePlayoffs(s, t.clubId)) continue;
      const c = (n.get(t.ownerId) ?? 0) + 1;
      n.set(t.ownerId, c);
      targets.forEach((target, i) => {
        if (c === target) out.push(grant(s, "playoff-regular", t.clubId, `Made the playoffs for the ${target}th time`, { step: STEPS[i]! }));
      });
    }
  }
  return out;
};

export const gameballCollector: Rule = (ctx) => {
  const targets = ctx.stepTargets["gameball-collector"];
  if (!targets) return [];
  const balls = gameball(ctx).sort((a, b) => a.season - b.season || (a.week ?? 0) - (b.week ?? 0));
  const n = new Map<number, number>();
  const out: Draft[] = [];
  for (const b of balls) {
    if (b.ownerId == null) continue;
    const c = (n.get(b.ownerId) ?? 0) + 1;
    n.set(b.ownerId, c);
    targets.forEach((target, i) => {
      if (c === target) out.push({ ...b, awardId: "gameball-collector", step: STEPS[i]!, reason: `Won a ${target}th career Gameball` });
    });
  }
  return out;
};

export const dynasty: Rule = (ctx) => {
  const titles = new Map<number, number[]>();
  const out: Draft[] = [];
  for (const s of ctx.seasons.filter((x) => x.complete && x.championClubId != null)) {
    const o = ownerOf(s, s.championClubId!);
    if (o == null) continue;
    const mine = [...(titles.get(o) ?? []), s.year];
    titles.set(o, mine);
    const inFive = mine.filter((y) => y > s.year - 5);
    const already = out.some((d) => d.ownerId === o && d.season > s.year - 5);
    if (inFive.length >= 3 && !already) out.push(grant(s, "dynasty", s.championClubId!, `Third title in five seasons: ${inFive.slice(-3).join(", ")}`));
  }
  return out;
};

/** Ten career wins over the same owner, playoffs included. One per rival, given in the game it happened. */
export const landlord: Rule = (ctx) => {
  const wins = new Map<string, number>();
  const out: Draft[] = [];
  for (const s of ctx.seasons) {
    for (const g of [...s.games].sort((a, b) => a.matchupPeriod - b.matchupPeriod)) {
      for (const x of sides(g)) {
        if (!x.won) continue;
        const me = ownerOf(s, x.club), them = ownerOf(s, x.opp);
        if (me == null || them == null || me === them) continue;
        const k = `${me}:${them}`;
        const n = (wins.get(k) ?? 0) + 1;
        wins.set(k, n);
        if (n === 10) out.push(grant(s, "landlord", x.club, `Tenth career win over the same owner`, { week: g.matchupPeriod, rivalOwnerId: them }));
      }
    }
  }
  return out;
};

/** Founder tier, no points: owned a team in the founding season and still owns one in the newest season. */
export const original: Rule = (ctx) => {
  const s = ctx.seasons.find((x) => x.year === ctx.firstSeason);
  const now = ctx.seasons[ctx.seasons.length - 1];
  if (!s || !now) return [];
  const playing = new Set(now.teams.map((t) => t.ownerId).filter((o) => o != null));
  return s.teams
    .filter((t) => t.ownerId != null && playing.has(t.ownerId))
    .map((t) => grant(s, "original", t.clubId, `Founding member: played in ${s.year} and still playing in ${now.year}`));
};

/** The founders' banner: the same owners as Original. */
export const founderBanner: Rule = (ctx) => original(ctx).map((d) => ({ ...d, awardId: "founder-banner" }));

export const ironMan: Rule = (ctx) => {
  const run = new Map<number, { last: number; n: number }>();
  const out: Draft[] = [];
  for (const s of ctx.seasons) {
    for (const t of s.teams) {
      if (t.ownerId == null) continue;
      const r = run.get(t.ownerId);
      const n = r && r.last === s.year - 1 ? r.n + 1 : 1;
      run.set(t.ownerId, { last: s.year, n });
      if (n === 10) out.push(grant(s, "iron-man", t.clubId, `Tenth season in a row (${s.year - 9} to ${s.year})`));
    }
  }
  return out;
};

export const CAREER_RULES: Record<string, Rule> = {
  "career-wins": careerWins,
  "career-points": careerPoints,
  "playoff-regular": playoffRegular,
  "gameball-collector": gameballCollector,
  dynasty,
  landlord,
  original,
  "founder-banner": founderBanner,
  "iron-man": ironMan,
};

