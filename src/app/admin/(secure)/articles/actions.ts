"use server";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { articles } from "@/db/schema";
import { audit } from "@/lib/auth/accounts";
import { requireAdmin } from "@/lib/auth/web";
import { enqueue } from "@/lib/jobs/runner";
import { ARTICLE_TYPES } from "@/lib/articles/facts";
import { catchUpPlan } from "@/lib/articles/catchup";
import { buildLeague } from "@/lib/site/model";

function done(message: string, to = "/admin/articles"): never {
  revalidatePath("/", "layout");
  redirect(`${to}?ok=${encodeURIComponent(message)}`);
}

/** Queues a fresh draft of one article type for the current week (the worker writes it within a minute or two). */
export async function draftNowAction(form: FormData) {
  const me = await requireAdmin("edit-content");
  const type = String(form.get("type"));
  if (!(ARTICLE_TYPES as readonly string[]).includes(type)) throw new Error("Pick an article type.");
  const db = await getDb();
  await enqueue(db, "draft-articles", { payload: { type, force: true, actor: me.username }, maxAttempts: 1 });
  await audit(db, me.username, "article-draft-requested", type);
  done("Draft requested. It appears below in a minute or two, once the writer and the fact check have run.");
}

/** Publishes now. Only an article that passed the fact check can be published. */
export async function publishNowAction(form: FormData) {
  const me = await requireAdmin("edit-content");
  const id = Number(form.get("id"));
  const db = await getDb();
  const [a] = await db.select().from(articles).where(eq(articles.id, id));
  if (!a) throw new Error("No such article.");
  if (!a.factCheckPassed) throw new Error("This article failed the fact check, so it can't be published. Discard it and write a new draft.");
  const now = new Date();
  await db.update(articles).set({ status: "published", publishedAt: now, updatedAt: now, holdReason: null }).where(eq(articles.id, id));
  await audit(db, me.username, "article-published", String(id), { title: a.title });
  done(`Published: ${a.title}`);
}

/** Holds a scheduled article so it doesn't publish. */
export async function holdAction(form: FormData) {
  const me = await requireAdmin("edit-content");
  const id = Number(form.get("id"));
  const db = await getDb();
  await db.update(articles).set({ status: "held", holdReason: `Held by ${me.username}`, updatedAt: new Date() }).where(eq(articles.id, id));
  await audit(db, me.username, "article-held", String(id));
  done("Held. It won't publish until you publish it.");
}

/** Removes a draft or held article (never a published one). */
export async function discardAction(form: FormData) {
  const me = await requireAdmin("edit-content");
  const id = Number(form.get("id"));
  const db = await getDb();
  const [a] = await db.select().from(articles).where(eq(articles.id, id));
  if (!a) throw new Error("No such article.");
  if (a.status === "published") throw new Error("Published articles stay; hold or edit isn't available for them.");
  await db.delete(articles).where(eq(articles.id, id));
  await audit(db, me.username, "article-discarded", String(id), { title: a.title, status: a.status });
  done("Discarded.");
}

/**
 * Catch-up: one job per missing article (season reviews oldest first, then this season's recaps week by week),
 * a minute apart, so they publish in reading order. Articles already written are skipped.
 */
export async function catchUpAction() {
  const me = await requireAdmin("edit-content");
  const db = await getDb();
  const plan = await catchUpPlan(db, await buildLeague(db));
  const start = Date.now();
  let queued = 0;
  for (const [i, item] of plan.missing.entries()) {
    const key = `catchup:${item.type}:${item.year}:${item.week ?? 0}`;
    if (await enqueue(db, "write-article", { runAt: new Date(start + i * 60_000), payload: { ...item, actor: me.username }, dedupeKey: key, maxAttempts: 2 })) queued++;
  }
  await audit(db, me.username, "article-catchup-queued", null, { queued });
  done(queued ? `Catch-up started: ${queued} articles, about one a minute. They publish as they pass the fact check.` : "Nothing to catch up: every article is already written or queued.");
}
