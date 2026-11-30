/** Career summaries per owner, across every verified season, from the league model. */
import type { League } from "./model";
import { madePlayoffs } from "./derive";

export type OwnerSummary = {
  ownerId: number;
  seasons: number[];
  finished: number;
  titles: number[];
  finals: number;
  runnerUps: number;
  sackos: number[];
  playoffs: number;
  bestFinish: number | null;
  reg: { w: number; l: number; t: number; pf: number; pa: number; games: number };
  post: { w: number; l: number; t: number };
  allPlay: { w: number; l: number; t: number };
  expectedMilli: number;
  luckMilli: number;
  highCenti: number;
  teamNames: { name: string; from: number; to: number }[];
};

export function ownerSummaries(L: League): OwnerSummary[] {
  const car = new Map(L.careers.map((c) => [c.ownerId, c]));
  return L.owners.map((o) => {
    const c = car.get(o.id);
    const mine = L.teams.filter((t) => t.ownerId === o.id).sort((a, b) => a.season - b.season);
    let finished = 0, finals = 0, runnerUps = 0, playoffs = 0;
    const sackos: number[] = [];
    const titles: number[] = [];
    let best: number | null = null;
    const ap = { w: 0, l: 0, t: 0 };
    let exp = 0, luck = 0, high = 0;
    for (const t of mine) {
      const s = L.season(t.season)!;
      const st = L.stats(t.season).find((x) => x.clubId === t.clubId);
      if (st) {
        ap.w += st.allPlayWins; ap.l += st.allPlayLosses; ap.t += st.allPlayTies;
        exp += st.expectedWinsMilli; luck += st.luckMilli; high = Math.max(high, st.highCenti);
      }
      if (!s.complete) continue;
      finished++;
      if (t.finalRank === 1) titles.push(t.season);
      if (t.finalRank === 1 || t.finalRank === 2) finals++;
      if (t.finalRank === 2) runnerUps++;
      if (t.finalRank === s.teamCount) sackos.push(t.season);
      if (madePlayoffs(t, s)) playoffs++;
      if (t.finalRank != null) best = best === null ? t.finalRank : Math.min(best, t.finalRank);
    }
    const names: OwnerSummary["teamNames"] = [];
    for (const t of mine) {
      const last = names[names.length - 1];
      if (last && last.name === t.name) last.to = t.season;
      else names.push({ name: t.name, from: t.season, to: t.season });
    }
    const r = c?.regular;
    const p = c?.playoffs;
    return {
      ownerId: o.id,
      seasons: o.seasons,
      finished,
      titles,
      finals,
      runnerUps,
      sackos,
      playoffs,
      bestFinish: best,
      reg: { w: r?.wins ?? 0, l: r?.losses ?? 0, t: r?.ties ?? 0, pf: r?.pointsForCenti ?? 0, pa: r?.pointsAgainstCenti ?? 0, games: (r?.wins ?? 0) + (r?.losses ?? 0) + (r?.ties ?? 0) },
      post: { w: p?.wins ?? 0, l: p?.losses ?? 0, t: p?.ties ?? 0 },
      allPlay: ap,
      expectedMilli: exp,
      luckMilli: luck,
      highCenti: high,
      teamNames: names,
    };
  });
}
