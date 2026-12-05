/**
 * Re-checks published articles against the data as it stands now.
 *
 * Each article's fact pack is built again from the verified data (same type, season and week), and the article is
 * checked against it with the current fact check and style rules. So a later ESPN stat correction, an owner rename,
 * or a stricter check all reach articles that are already up.
 *  - Fact check fails, or the pack can't be built from verified data any more: the article is held (taken off the
 *    site) with the reasons, unless a rewrite fixes it (when asked and the writer is on).
 *  - Style only: rewritten when asked; otherwise left up and listed. Style alone never holds an article.
 */
import { eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { articles } from "@/db/schema";
import { audit } from "@/lib/auth/accounts";
import type { League } from "@/lib/site/model";
import { factsFor, type ArticleType } from "./facts";
import { factCheck, problemsOf, styleProblems } from "./factcheck";
import { knownNames, reviseDraft, writerKey } from "./write";

export type RecheckResult = {
  checked: number;
  passed: number;
  /** Taken off the site: id, title and why. */
  held: { id: number; title: string; reasons: string[] }[];
  /** Rewritten in place (fact or style problems fixed by the writer, then passed every check). */
  rewritten: { id: number; title: string; fixed: string[] }[];
  /** Still up, with style problems only (no rewrite asked, or the rewrite didn't clear them). */
  styleOnly: { id: number; title: string; phrases: string[] }[];
};

export async function recheckPublished(db: Db, L: League, opts: { rewrite?: boolean; actor?: string; ids?: number[] } = {}): Promise<RecheckResult> {
  const actor = opts.actor ?? "recheck";
  const rows = (await db.select().from(articles).where(eq(articles.status, "published"))).filter((a) => !opts.ids || opts.ids.includes(a.id));
  const names = await knownNames(db, L);
  const canWrite = !!opts.rewrite && !!writerKey();
  const out: RecheckResult = { checked: 0, passed: 0, held: [], rewritten: [], styleOnly: [] };

  for (const a of rows) {
    out.checked++;
    const stored = (a.factCheck as { facts?: Record<string, unknown> } | null)?.facts;
    const built = a.season ? await factsFor(db, L, a.type as ArticleType, a.season, a.week ?? 0) : null;
    let draft = { title: a.title, dek: a.dek ?? "", body: a.body };
    const text = (d: typeof draft) => `${d.title}\n${d.dek}\n${d.body}`;
    const style = (d: typeof draft) => styleProblems(text(d));
    // Playoff chances can only be simulated while their season is current, so a pack that can't be rebuilt, or a
    // failure that is only about chances, is checked against the facts the article was written from instead.
    // Scores, records, places and names are always checked against the data as it is now.
    let facts: unknown = built?.facts;
    let c = built ? factCheck(text(draft), built.facts, names) : null;
    if (stored && (!c || (!c.passed && problemsOf(c).every((p) => p.includes("%"))))) {
      const c0 = factCheck(text(draft), stored, names);
      if (c0.passed || !c) {
        c = c0;
        facts = stored;
      }
    }
    if (!c) {
      const reasons = ["its facts can't be rebuilt from fully verified data, and none were stored"];
      await hold(db, a.id, reasons, actor);
      out.held.push({ id: a.id, title: a.title, reasons });
      continue;
    }
    const check = (d: typeof draft) => factCheck(text(d), facts, names);
    const pack = { ...(built ?? { type: a.type as ArticleType, season: a.season ?? 0, week: a.week ?? 0, brief: `The ${a.type} article for ${a.season ?? ""}${a.week ? ` week ${a.week}` : ""}, as first written.` }), facts: facts as Record<string, unknown> };
    let st = style(draft);
    if (c.passed && !st.length) {
      out.passed++;
      // Keep the stored facts in step with the data the article now matches.
      await db.update(articles).set({ factCheck: { ...c, facts }, factCheckPassed: true }).where(eq(articles.id, a.id));
      continue;
    }

    const fixed: string[] = [];
    for (let round = 1; canWrite && round <= 2 && (!c.passed || st.length > 0); round++) {
      const problems = [...problemsOf(c), ...st.map((x) => `"${x.phrase}" (${x.why}): rewrite or remove that sentence`)];
      try {
        const next = await reviseDraft(pack, draft, problems);
        const c2 = check(next);
        // A rewrite is only kept if it passes the fact check.
        if (c2.passed) {
          fixed.push(...problems);
          draft = next;
          c = c2;
          st = style(next);
        }
      } catch {
        break;
      }
    }

    if (!c.passed) {
      const reasons = problemsOf(c);
      await hold(db, a.id, reasons, actor, { factCheck: { ...c, facts } });
      out.held.push({ id: a.id, title: a.title, reasons });
      continue;
    }
    if (fixed.length) {
      await db
        .update(articles)
        .set({ title: draft.title, dek: draft.dek || null, body: draft.body, factCheck: { ...c, facts, fixes: [`rewritten after re-check: ${fixed.join("; ")}`] }, factCheckPassed: true, updatedAt: new Date() })
        .where(eq(articles.id, a.id));
      await audit(db, actor, "article-rewritten-recheck", String(a.id), { title: a.title, newTitle: draft.title, fixed });
      out.rewritten.push({ id: a.id, title: draft.title, fixed });
    } else {
      out.passed++;
    }
    if (st.length) out.styleOnly.push({ id: a.id, title: draft.title, phrases: st.map((x) => x.phrase) });
  }
  return out;
}

async function hold(db: Db, id: number, reasons: string[], actor: string, extra: Partial<typeof articles.$inferInsert> = {}) {
  const why = `Re-check: ${reasons.slice(0, 5).join("; ")}${reasons.length > 5 ? ` (+${reasons.length - 5} more)` : ""}`;
  await db.update(articles).set({ ...extra, status: "held", factCheckPassed: false, holdReason: why, updatedAt: new Date() }).where(eq(articles.id, id));
  await audit(db, actor, "article-held-recheck", String(id), { reasons });
}
