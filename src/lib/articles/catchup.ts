/**
 * Catch-up: the articles the league should have but doesn't, from fully verified data only.
 *  - This season: every week so far, in every type that can be checked: a Preview (before the week), a Recap,
 *    Power Rankings (regular season) and, from week 8, the Playoff Picture. Each is written from the numbers as they
 *    stood that week. The Waiver Wire isn't caught up: it's built on ESPN's live data, which can't be verified.
 *  - Finished seasons from REVIEW_FROM on: a Season in Review, only where every lineup of the season is complete.
 */
import type { Db } from "@/db/client";
import { articles } from "@/db/schema";
import type { League } from "@/lib/site/model";
import { seasonFullyVerified, UNVERIFIED_TYPES, type ArticleType } from "./facts";

export const REVIEW_FROM = 2020;
/** The Playoff Picture starts once eight weeks are verified (the schedule's first week for it). */
const PICTURE_FROM = 8;

export type CatchUpItem = { type: ArticleType; year: number; week?: number };

export function catchUpItems(L: League): CatchUpItem[] {
  const out: CatchUpItem[] = [];
  for (const s of [...L.seasons].sort((a, b) => a.year - b.year)) {
    if (s.complete && s.year >= REVIEW_FROM && seasonFullyVerified(L, s.year)) out.push({ type: "season-review", year: s.year });
  }
  const c = L.current;
  if (c && !c.complete) {
    for (let w = 1; w <= c.decidedThrough; w++) {
      if (w >= 2) out.push({ type: "preview", year: c.year, week: w });
      out.push({ type: "recap", year: c.year, week: w });
      if (w <= c.regularWeeks) out.push({ type: "power-rankings", year: c.year, week: w });
      if (w >= PICTURE_FROM && w < c.regularWeeks) out.push({ type: "playoff-picture", year: c.year, week: w });
    }
  }
  return out;
}

export async function catchUpPlan(db: Db, L: League): Promise<{ all: CatchUpItem[]; missing: CatchUpItem[] }> {
  const all = catchUpItems(L);
  const have = new Set((await db.select({ type: articles.type, season: articles.season, week: articles.week }).from(articles)).map((a) => `${a.type}:${a.season}:${a.week ?? 0}`));
  return { all, missing: all.filter((x) => !have.has(`${x.type}:${x.year}:${x.week ?? 0}`)) };
}

/**
 * Articles already written that break the rule: a Season in Review for a season before REVIEW_FROM or not fully
 * verified, and any article of a type built on live data.
 */
export async function unverifiedArticles(db: Db, L: League): Promise<{ id: number; type: string; season: number | null; title: string }[]> {
  const list = await db.select({ id: articles.id, type: articles.type, season: articles.season, title: articles.title }).from(articles);
  return list.filter(
    (a) =>
      UNVERIFIED_TYPES.has(a.type as ArticleType) ||
      (a.type === "season-review" && (a.season == null || a.season < REVIEW_FROM || !seasonFullyVerified(L, a.season))),
  );
}
