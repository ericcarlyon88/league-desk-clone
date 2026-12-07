/** Published articles for the public site. Only status "published" with a passed fact check ever shows. */
import { and, eq, max } from "drizzle-orm";
import type { Db } from "@/db/client";
import { articles, articleSchedules, matchups, seasons } from "@/db/schema";
import { league } from "@/config/league";
import { articleDate, type EditionContext } from "./edition";
import { slugify } from "./format";

export type Article = typeof articles.$inferSelect & {
  /** The date to show and sort by: the real publish time, or for an archive article the day it belongs to. */
  date: Date | null;
  /** Written well after its week (from the archive). */
  archive: boolean;
};

export const TYPE_LABEL: Record<string, string> = {
  recap: "Weekly Recap",
  "power-rankings": "Power Rankings",
  "waiver-wire": "Waiver Wire",
  "playoff-picture": "Playoff Picture",
  preview: "Week Preview",
  "playoff-preview": "Playoff Preview",
  championship: "Championship",
  "season-review": "Season in Review",
  custom: "Feature",
};

export const articleSlug = (a: Pick<Article, "id" | "title">) => `${a.id}-${slugify(a.title)}`;
export const articleHref = (a: Pick<Article, "id" | "title">) => `/articles/${articleSlug(a)}`;

/** Everything needed to date articles by the week they cover. One small query each. */
export async function editionContext(db: Db): Promise<EditionContext> {
  const [slots, ss, finals] = await Promise.all([
    db.select({ type: articleSchedules.type, publishDay: articleSchedules.publishDay, publishTime: articleSchedules.publishTime }).from(articleSchedules),
    db.select({ year: seasons.year, settings: seasons.settings }).from(seasons),
    db.select({ season: matchups.season, last: max(matchups.matchupPeriod) }).from(matchups).groupBy(matchups.season),
  ]);
  const periods = new Map<number, Map<number, number[]>>();
  for (const x of ss) {
    const mp = (x.settings as { scheduleSettings?: { matchupPeriods?: Record<string, number[]> } } | null)?.scheduleSettings?.matchupPeriods;
    if (mp) periods.set(x.year, new Map(Object.entries(mp).map(([k, v]) => [Number(k), v])));
  }
  return {
    slots: new Map(slots.map((x) => [x.type, x])),
    periods,
    finalWeek: new Map(finals.filter((f) => f.last != null).map((f) => [f.season, f.last!])),
    tz: league().timezone,
  };
}

const withDate = (rows: (typeof articles.$inferSelect)[], ctx: EditionContext): Article[] => rows.map((a) => ({ ...a, ...articleDate(a, ctx) }));

/** Newest first by the date each article belongs to, so archive articles sit in their own season, not at the top. */
export async function publishedArticles(db: Db, opts: { type?: string; limit?: number } = {}): Promise<Article[]> {
  const where = opts.type
    ? and(eq(articles.status, "published"), eq(articles.factCheckPassed, true), eq(articles.type, opts.type))
    : and(eq(articles.status, "published"), eq(articles.factCheckPassed, true));
  const [rows, ctx] = await Promise.all([db.select().from(articles).where(where), editionContext(db)]);
  const list = withDate(rows, ctx).sort((a, b) => (b.date?.getTime() ?? 0) - (a.date?.getTime() ?? 0) || b.id - a.id);
  return opts.limit ? list.slice(0, opts.limit) : list;
}

export async function articleBySlug(db: Db, slug: string): Promise<Article | undefined> {
  const id = Number(slug.split("-")[0]);
  if (!Number.isInteger(id) || id <= 0) return undefined;
  const [a] = await db.select().from(articles).where(and(eq(articles.id, id), eq(articles.status, "published"), eq(articles.factCheckPassed, true)));
  return a ? withDate([a], await editionContext(db))[0] : undefined;
}

/** One block of the /articles page: a week of a season, a season's wrap-up, or features. */
export type ArticleSection<A> = { key: string; label: string; season: number | null; items: A[] };

type Orderable = { id: number; season: number | null; week: number | null; pinOrder: number | null; listOrder: number | null };

/** The section an article belongs to (its own week, never one an admin picks). */
export function sectionKey(a: Pick<Orderable, "season" | "week">): string {
  return a.season ? `${a.season}:${a.week ?? 0}` : "features";
}

export function sectionLabel(a: Pick<Orderable, "season" | "week">): string {
  return a.season ? `${a.season} · ${a.week ? `Week ${a.week}` : "After the season"}` : "Features";
}

/** Admin order first (1, 2, 3 …), then the rest in the order they came in (newest first). */
const byOrder = <A,>(list: A[], of: (a: A) => number | null) =>
  list.map((a, i) => ({ a, i, o: of(a) })).sort((x, y) => (x.o ?? Infinity) - (y.o ?? Infinity) || x.i - y.i).map((x) => x.a);

/**
 * Lays out the /articles page from a newest-first list: Top stories (the admin's pinned articles, in their order),
 * then a section per week, newest week first, each in the admin's order. A pinned article shows only in Top stories.
 */
export function arrangeArticles<A extends Orderable>(list: A[]): { top: A[]; sections: ArticleSection<A>[] } {
  const top = byOrder(list.filter((a) => a.pinOrder != null), (a) => a.pinOrder);
  const sections = new Map<string, ArticleSection<A>>();
  for (const a of list) {
    if (a.pinOrder != null) continue;
    const k = sectionKey(a);
    if (!sections.has(k)) sections.set(k, { key: k, label: sectionLabel(a), season: a.season, items: [] });
    sections.get(k)!.items.push(a);
  }
  return { top, sections: [...sections.values()].map((s) => ({ ...s, items: byOrder(s.items, (a) => a.listOrder) })) };
}

/** Published articles in the admin's order: Top stories first, then newest first. For "latest articles" lists. */
export async function featuredFirst(db: Db, limit: number): Promise<Article[]> {
  const { top, sections } = arrangeArticles(await publishedArticles(db));
  return [...top, ...sections.flatMap((s) => s.items)].slice(0, limit);
}
