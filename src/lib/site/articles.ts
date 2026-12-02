/** Published articles for the public site. Only status "published" with a passed fact check ever shows. */
import { and, desc, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { articles } from "@/db/schema";
import { slugify } from "./format";

export type Article = typeof articles.$inferSelect;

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

export async function publishedArticles(db: Db, opts: { type?: string; limit?: number } = {}): Promise<Article[]> {
  const where = opts.type
    ? and(eq(articles.status, "published"), eq(articles.factCheckPassed, true), eq(articles.type, opts.type))
    : and(eq(articles.status, "published"), eq(articles.factCheckPassed, true));
  const q = db.select().from(articles).where(where).orderBy(desc(articles.publishedAt), desc(articles.id));
  return opts.limit ? q.limit(opts.limit) : q;
}

export async function articleBySlug(db: Db, slug: string): Promise<Article | undefined> {
  const id = Number(slug.split("-")[0]);
  if (!Number.isInteger(id) || id <= 0) return undefined;
  const [a] = await db.select().from(articles).where(and(eq(articles.id, id), eq(articles.status, "published"), eq(articles.factCheckPassed, true)));
  return a;
}
