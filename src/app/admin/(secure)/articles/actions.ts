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
import { catchUpItems, catchUpPlan, unverifiedArticles } from "@/lib/articles/catchup";
import { recheckArticle } from "@/lib/articles/write";
import { problemsOf } from "@/lib/articles/factcheck";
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
    // One job per article per catch-up run (the writer skips anything already written).
    const key = `catchup:${item.type}:${item.year}:${item.week ?? 0}:${new Date(start).toISOString().slice(0, 16)}`;
    if (await enqueue(db, "write-article", { runAt: new Date(start + i * 60_000), payload: { ...item, actor: me.username }, dedupeKey: key, maxAttempts: 2 })) queued++;
  }
  await audit(db, me.username, "article-catchup-queued", null, { queued });
  done(queued ? `Catch-up started: ${queued} articles, about one a minute, oldest first. They publish as they pass the fact check.` : "Nothing to catch up: every article is already written or queued.");
}

/**
 * Saves an admin's edit and re-runs the fact check against the facts the article was written from. A passing
 * article can then be published; a failing one stays held with the new reasons.
 */
export async function editAction(form: FormData) {
  const me = await requireAdmin("edit-content");
  const id = Number(form.get("id"));
  const title = String(form.get("title") ?? "").trim();
  const dek = String(form.get("dek") ?? "").trim();
  const body = String(form.get("body") ?? "").replace(/\r\n/g, "\n").trim();
  if (!title || !body) throw new Error("An article needs a title and a body.");
  const db = await getDb();
  const [a] = await db.select().from(articles).where(eq(articles.id, id));
  if (!a) throw new Error("No such article.");
  if (a.status === "published") throw new Error("Published articles can't be edited here.");
  const facts = (a.factCheck as { facts?: unknown } | null)?.facts;
  const check = await recheckArticle(db, await buildLeague(db), { title, dek, body, facts });
  const reasons = problemsOf(check);
  await db
    .update(articles)
    .set({
      title, dek, body,
      factCheck: { ...check, facts },
      factCheckPassed: check.passed,
      status: check.passed ? (a.status === "held" && a.holdReason?.startsWith("Held by") ? "held" : "scheduled") : "held",
      holdReason: check.passed ? (a.holdReason?.startsWith("Held by") ? a.holdReason : null) : `Fact check: ${reasons.slice(0, 5).join("; ")}`,
      updatedAt: new Date(),
    })
    .where(eq(articles.id, id));
  await audit(db, me.username, "article-edited", String(id), { passed: check.passed });
  done(check.passed ? "Saved. The fact check passed, so you can publish it now." : `Saved, but the fact check still fails: ${reasons.slice(0, 3).join("; ")}.`, `/admin/articles/${id}`);
}

/** Throws this draft away and has the writer try again for the same article (same type, season and week). */
export async function rewriteAction(form: FormData) {
  const me = await requireAdmin("edit-content");
  const id = Number(form.get("id"));
  const db = await getDb();
  const [a] = await db.select().from(articles).where(eq(articles.id, id));
  if (!a) throw new Error("No such article.");
  if (a.status === "published") throw new Error("Published articles stay.");
  await db.delete(articles).where(eq(articles.id, id));
  await enqueue(db, "write-article", { payload: { type: a.type, year: a.season, week: a.week ?? undefined, actor: me.username }, maxAttempts: 1 });
  await audit(db, me.username, "article-rewrite-requested", String(id), { type: a.type, season: a.season, week: a.week });
  done("Rewrite requested. The new draft appears in a minute or two; it publishes as soon as it passes the fact check.");
}

/** Removes published articles that can't be fully verified (seasons with incomplete lineups, live-data types). */
export async function removeUnverifiedAction() {
  const me = await requireAdmin("edit-content");
  const db = await getDb();
  const gone = await unverifiedArticles(db, await buildLeague(db));
  for (const a of gone) await db.delete(articles).where(eq(articles.id, a.id));
  await audit(db, me.username, "articles-unverified-removed", null, { removed: gone.map((a) => ({ id: a.id, title: a.title })) });
  done(`Removed ${gone.length} article${gone.length === 1 ? "" : "s"} built on data that can't be fully verified.`);
}

/** Rewrites every Season in Review from REVIEW_FROM on with the current writer (old versions are removed first). */
export async function rewriteReviewsAction() {
  const me = await requireAdmin("edit-content");
  const db = await getDb();
  const L = await buildLeague(db);
  const items = catchUpItems(L).filter((x) => x.type === "season-review");
  const old = (await db.select({ id: articles.id, type: articles.type, season: articles.season }).from(articles)).filter((a) => a.type === "season-review" && items.some((x) => x.year === a.season));
  for (const a of old) await db.delete(articles).where(eq(articles.id, a.id));
  const start = Date.now();
  for (const [i, item] of items.entries()) {
    await enqueue(db, "write-article", { runAt: new Date(start + i * 60_000), payload: { ...item, actor: me.username }, dedupeKey: `review-rewrite:${item.year}:${new Date(start).toISOString().slice(0, 16)}`, maxAttempts: 2 });
  }
  await audit(db, me.username, "season-reviews-rewrite", null, { removed: old.length, queued: items.length });
  done(`Rewriting ${items.length} Season in Review articles (${items.map((x) => x.year).join(", ")}), one a minute. Each publishes as soon as it passes the fact check.`);
}

/**
 * Checks every published article again with the current fact check and style rules, against the data as it is now.
 * Failing ones go back to the writer (when it's on); anything still failing the fact check is held, off the site.
 */
export async function recheckAllAction() {
  const me = await requireAdmin("edit-content");
  const db = await getDb();
  await enqueue(db, "recheck-articles", { payload: { rewrite: true, actor: me.username }, maxAttempts: 1 });
  await audit(db, me.username, "articles-recheck-requested");
  done("Re-check started. It takes a minute or two (longer while the writer rewrites). Anything that fails shows under Held.");
}

/**
 * Saves the order of the public Articles page: Top stories (pinned, in order) and the order inside each week.
 * Form field "order" is JSON: { top: number[], sections: { [key]: number[] } }. Only published articles are touched,
 * and an article can only be ordered inside its own week.
 */
export async function saveOrderAction(form: FormData) {
  const me = await requireAdmin("edit-content");
  let plan: { top?: unknown; sections?: unknown };
  try {
    plan = JSON.parse(String(form.get("order") ?? "{}"));
  } catch {
    throw new Error("The order couldn't be read. Reload the page and try again.");
  }
  const ids = (x: unknown) => (Array.isArray(x) ? x.map(Number).filter((n) => Number.isInteger(n) && n > 0) : []);
  const top = ids(plan.top);
  const sections = Object.entries((plan.sections && typeof plan.sections === "object" ? plan.sections : {}) as Record<string, unknown>).map(([k, v]) => [k, ids(v)] as const);
  const db = await getDb();
  const live = await db.select({ id: articles.id, season: articles.season, week: articles.week }).from(articles).where(eq(articles.status, "published"));
  const byId = new Map(live.map((a) => [a.id, a]));
  const { sectionKey, publishedArticles } = await import("@/lib/site/articles");
  const pin = new Map(top.filter((id) => byId.has(id)).map((id, i) => [id, i + 1]));
  // The automatic order (newest first) of each week, so a week left as it is stays automatic: an article published
  // later then lands at the top of its week, as usual, instead of after the hand-placed ones.
  const auto = new Map<string, number[]>();
  for (const a of await publishedArticles(db)) if (!pin.has(a.id)) auto.set(sectionKey(a), [...(auto.get(sectionKey(a)) ?? []), a.id]);
  const list = new Map<number, number>();
  for (const [key, order] of sections) {
    const mine = order.filter((id) => byId.has(id) && sectionKey(byId.get(id)!) === key && !pin.has(id));
    if (mine.join() === (auto.get(key) ?? []).join()) continue;
    mine.forEach((id, i) => list.set(id, i + 1));
  }
  for (const a of live) await db.update(articles).set({ pinOrder: pin.get(a.id) ?? null, listOrder: list.get(a.id) ?? null }).where(eq(articles.id, a.id));
  await audit(db, me.username, "articles-order-saved", null, { top: [...pin.keys()], ordered: list.size });
  done(`Order saved: ${pin.size} in Top stories, ${list.size} placed by hand.`, "/admin/articles/order");
}

/** Back to automatic: no Top stories, newest first inside every week. */
export async function resetOrderAction() {
  const me = await requireAdmin("edit-content");
  const db = await getDb();
  await db.update(articles).set({ pinOrder: null, listOrder: null });
  await audit(db, me.username, "articles-order-reset");
  done("Order reset: newest first, no Top stories.", "/admin/articles/order");
}
