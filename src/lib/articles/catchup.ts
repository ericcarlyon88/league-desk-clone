/** Catch-up: the past articles the league doesn't have yet (season reviews and this season's weekly recaps). */
import type { Db } from "@/db/client";
import { articles } from "@/db/schema";
import type { League } from "@/lib/site/model";

export type CatchUpItem = { type: "season-review" | "recap"; year: number; week?: number };

export async function catchUpPlan(db: Db, L: League): Promise<{ all: CatchUpItem[]; missing: CatchUpItem[] }> {
  const all: CatchUpItem[] = [
    ...L.seasons.filter((s) => s.complete).map((s) => ({ type: "season-review" as const, year: s.year })).sort((a, b) => a.year - b.year),
    ...(L.current && !L.current.complete ? Array.from({ length: L.current.decidedThrough }, (_, i) => ({ type: "recap" as const, year: L.current!.year, week: i + 1 })) : []),
  ];
  const have = new Set(
    (await db.select({ type: articles.type, season: articles.season, week: articles.week }).from(articles))
      .map((a) => `${a.type}:${a.season}:${a.week ?? 0}`),
  );
  return { all, missing: all.filter((x) => !have.has(`${x.type}:${x.year}:${x.week ?? 0}`)) };
}
