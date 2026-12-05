/**
 * The article writer: Claude writes from a fact pack; the code fact check decides whether it may publish.
 *
 * Needs ANTHROPIC_API_KEY on the server. Model: Claude Opus 5.5 at medium effort, with ESPN-style structure kept
 * plain (paragraphs, "## " headings). Server-side refusal fallbacks are on, so a rare policy decline is retried on
 * the fallback model inside the same call.
 */
import Anthropic from "@anthropic-ai/sdk";
import { and, eq, isNull } from "drizzle-orm";
import type { Db } from "@/db/client";
import { articles, articleSchedules } from "@/db/schema";
import { league } from "@/config/league";
import { playerDirectory } from "@/lib/data/league";
import type { League } from "@/lib/site/model";
import { buildFacts, factsFor, type ArticleType, type FactPack } from "./facts";
import { factCheck, numbersIn, problemsOf, styleProblems } from "./factcheck";

const MODEL = "claude-opus-5-5";

const SYSTEM = `You write for League Desk, the website of a ten-team PPR fantasy football league among friends.
Voice: a sharp, warm sports columnist. Specific, a little playful, never mean. Lead with the most interesting fact, not
a summary. Vary how sentences start; don't open sentence after sentence with an owner's or a team's name.

Facts only. These rules are absolute:
- Use only the facts you are given. Never add a number, score, record, stat, name, year, date or event that is not in
  them. Never mention any other season, past or future, and never predict what comes next.
- No claims the facts don't show: no causes ("which explains the title", "gave them an edge"), no judgments of how a
  team looked or played ("rarely looked out of place", "dominant", "surprise", "Cinderella") unless a fact states it
  outright, and no guesses about anyone's feelings or plans.
- You may compare facts that are given (a 5 seed reaching the final, the points leader finishing third), and say so
  plainly.
- Copy numbers exactly as written in the facts (178.50, 7-5, 98%, <1%). Do not round, convert, add, subtract or count
  them into new numbers: no streaks, no "three teams at", no "fourteen weeks" unless that count is in the facts.
- Put each score, record, chance and place right after the full name of the team, owner or player it belongs to
  ("Flint Tropics scored 124.25", "Who's Next? sits sixth at 6-6"). For a game, name the winner first and give the
  winner's score first ("Flint Tropics beat Who's Next? 124.25 to 108.25"). The code checks each number against the
  name next to it.
- Name teams, owners and players exactly as written in the facts. Use full player names.
- Ties broken by bench points are wins, not ties.

Format:
- Plain text paragraphs separated by blank lines, two or three sentences each. Three or four section headings that
  start with "## ". A short list is allowed as lines that each start with "- ". No other markdown, no bold, no tables.
- Standings or final places: one or two sentences on the story, then a line containing only [[standings]]; the site
  prints the full table there. Use [[standings]] at most once, and don't repeat every team's record in prose after it.
- Mention each team by name no more than a few times; use "the champions", "the 5 seed" and the like in between.
- Length: 350 to 550 words.`;

const OUTPUT_SCHEMA = {
  type: "object",
  properties: {
    title: { type: "string", description: "Headline, under 70 characters." },
    dek: { type: "string", description: "One-sentence subheadline, under 140 characters." },
    body: { type: "string", description: "The article: paragraphs separated by blank lines; optional '## ' headings." },
  },
  required: ["title", "dek", "body"],
  additionalProperties: false,
} as const;

type Draft = { title: string; dek: string; body: string };

/** The writer's key: ANTHROPIC_API_KEY, or CLAUDE_API_KEY (the name an older .env used). */
export const writerKey = () => process.env.ANTHROPIC_API_KEY || process.env.CLAUDE_API_KEY || "";

export async function writeDraft(pack: FactPack, client = new Anthropic({ apiKey: writerKey() })): Promise<Draft> {
  return ask(client, `${pack.brief}\n\nFacts (JSON):\n${JSON.stringify(pack.facts, null, 1)}`);
}

/**
 * The fixer: sends a failing draft back with exactly what the fact check found, and asks for the same article with
 * those things removed or replaced by facts. A fresh request each time (the draft is quoted, not replayed).
 */
export async function reviseDraft(pack: FactPack, draft: Draft, problems: string[], client = new Anthropic({ apiKey: writerKey() })): Promise<Draft> {
  return ask(
    client,
    `${pack.brief}\n\nFacts (JSON):\n${JSON.stringify(pack.facts, null, 1)}\n\n` +
      `Here is a draft of this article. The fact check found things that are not in the facts:\n` +
      problems.map((x) => `- ${x}`).join("\n") +
      `\n\nReturn the same article with each of those removed, or replaced only by what the facts say. A year that is not in ` +
      `the facts means a sentence about another season: remove that sentence. Keep everything else as written.\n\n` +
      `Draft (JSON):\n${JSON.stringify(draft)}`,
  );
}

/**
 * Last resort: drop each body sentence that contains a flagged number or name. Returns null if a flagged item is in
 * the title or subheadline, or if the trim would gut the article.
 */
export function trimDraft(draft: Draft, badNumbers: string[], badNames: string[], phrases: string[] = []): Draft | null {
  const norm = (x: string) => x.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
  const hit = (text: string) => {
    const t = ` ${norm(text)} `;
    return badNumbers.some((n) => numbersIn(text).includes(n)) || badNames.some((n) => t.includes(` ${n} `)) || phrases.some((ph) => text.toLowerCase().includes(ph.toLowerCase()));
  };
  if (hit(draft.title) || hit(draft.dek)) return null;
  const before = draft.body.length;
  let removed = 0;
  const blocks = draft.body.split(/\n{2,}/).map((b) => {
    if (b.startsWith("## ") || b.trim() === "[[standings]]") return b;
    const sentences = b.match(/[^.!?]+[.!?]+["')\]]*\s*|[^.!?]+$/g) ?? [b];
    const keep = sentences.filter((x) => !hit(x));
    removed += sentences.length - keep.length;
    return keep.join("").trim();
  });
  const body = blocks.filter((b) => b.length > 0).join("\n\n");
  // A light touch only: at most three sentences, and most of the article left.
  if (removed > 3 || body.length < before * 0.5) return null;
  return { ...draft, body };
}

async function ask(client: Anthropic, content: string): Promise<Draft> {
  const response = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "medium", format: { type: "json_schema", schema: OUTPUT_SCHEMA } },
    system: SYSTEM,
    messages: [{ role: "user", content }],
  });
  if (response.stop_reason === "refusal") throw new Error(`The writer declined (${response.stop_details?.category ?? "no category"}).`);
  if (response.stop_reason === "max_tokens") throw new Error("The writer ran out of room before finishing.");
  const text = response.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  const d = JSON.parse(text) as Draft;
  if (!d.title?.trim() || !d.body?.trim()) throw new Error("The writer returned an empty article.");
  return { title: d.title.trim(), dek: d.dek?.trim() ?? "", body: d.body.trim() };
}

/** Every team, owner and player name in the league's history (what the name check looks for). */
export async function knownNames(db: Db, L: League): Promise<string[]> {
  const players = (await playerDirectory(db)).map((p) => p.name);
  return [...new Set([...L.teams.map((t) => t.name), ...L.owners.map((o) => o.name), ...players])];
}

/** When this type publishes for the current week: its schedule's publish day and time, this week, league time. */
function publishTime(slot: { publishDay: number; publishTime: string }, now = new Date()): Date {
  const tz = league().timezone;
  const local = new Date(now.toLocaleString("en-US", { timeZone: tz }));
  const offset = now.getTime() - local.getTime();
  const [h, m] = slot.publishTime.split(":").map(Number);
  const target = new Date(local);
  target.setDate(local.getDate() + ((slot.publishDay - local.getDay() + 7) % 7));
  target.setHours(h!, m!, 0, 0);
  return new Date(target.getTime() + offset);
}

export type DraftResult = { status: "skipped"; reason: string } | { status: "scheduled" | "held" | "published"; id: number; title: string; reasons?: string[] };

/**
 * Drafts one article of this type for the current week, unless one exists already. Passing the fact check →
 * "scheduled" (publishes at its publish time when the schedule auto-publishes); failing → "held" with reasons.
 */
export async function draftArticle(db: Db, L: League, type: ArticleType, opts: { force?: boolean; actor?: string; /** Catch-up: a past week (recap) or season (season-review). Published as soon as it passes. */ target?: { year: number; week?: number } } = {}): Promise<DraftResult> {
  const t = opts.target;
  const pack = t ? await factsFor(db, L, type, t.year, t.week ?? 0) : await buildFacts(db, L, type);
  if (!pack) return { status: "skipped", reason: "can't be written from fully verified data, or nothing to write about" };
  const [slot] = t ? [] : await db.select().from(articleSchedules).where(eq(articleSchedules.type, type));
  if (slot && !opts.force) {
    if (!slot.enabled) return { status: "skipped", reason: "this article type is switched off" };
    if (pack.week < slot.firstWeek || (slot.lastWeek != null && pack.week > slot.lastWeek)) return { status: "skipped", reason: `week ${pack.week} is outside weeks ${slot.firstWeek} to ${slot.lastWeek ?? "final"}` };
  }
  const week = pack.week || null;
  const existing = await db.select({ id: articles.id }).from(articles).where(and(eq(articles.type, type), eq(articles.season, pack.season), week == null ? isNull(articles.week) : eq(articles.week, week)));
  if (existing.length && (!opts.force || t)) return { status: "skipped", reason: `${pack.season}${week ? ` week ${week}` : ""} is already written` };

  // Write, check, and fix: up to two rounds of revision, then a trim of the flagged sentences, before holding.
  const names = await knownNames(db, L);
  const checkOf = (d: Draft) => factCheck(`${d.title}\n${d.dek}\n${d.body}`, pack.facts, names);
  const styleOf = (d: Draft) => styleProblems(`${d.title}\n${d.dek}\n${d.body}`);
  let draft = await writeDraft(pack);
  let check = checkOf(draft);
  let style = styleOf(draft);
  const fixes: string[] = [];
  for (let round = 1; round <= 2 && (!check.passed || style.length > 0); round++) {
    const problems = [...problemsOf(check), ...style.map((x) => `"${x.phrase}" (${x.why}): rewrite or remove that sentence`)];
    draft = await reviseDraft(pack, draft, problems);
    check = checkOf(draft);
    style = styleOf(draft);
    fixes.push(`revised (round ${round}): ${problems.join("; ")}`);
  }
  if (!check.passed) {
    const trimmed = trimDraft(draft, check.badNumbers, check.badNames);
    if (trimmed) {
      const c2 = checkOf(trimmed);
      if (c2.passed) {
        fixes.push(`trimmed sentences with: ${problemsOf(check).join("; ")}`);
        draft = trimmed;
        check = c2;
      }
    }
  }
  // Style that survived the rewrites: trim those sentences if that's a light touch; never hold for style alone.
  if (check.passed && style.length) {
    const trimmed = trimDraft(draft, [], [], style.map((x) => x.phrase));
    if (trimmed && checkOf(trimmed).passed) {
      fixes.push(`trimmed sentences with: ${style.map((x) => `"${x.phrase}"`).join(", ")}`);
      draft = trimmed;
    }
  }
  const reasons = problemsOf(check);
  const held = !check.passed;
  const [row] = await db
    .insert(articles)
    .values({
      type,
      season: pack.season,
      week,
      title: draft.title,
      dek: draft.dek,
      body: draft.body,
      status: held ? "held" : t ? "published" : "scheduled",
      scheduledFor: slot ? publishTime(slot) : new Date(),
      publishedAt: !held && t ? new Date() : null,
      factCheck: { ...check, facts: pack.facts, fixes },
      factCheckPassed: check.passed,
      holdReason: held ? `Fact check: ${reasons.slice(0, 5).join("; ")}${reasons.length > 5 ? ` (+${reasons.length - 5} more)` : ""}` : null,
      createdBy: opts.actor ? `ai (asked by ${opts.actor})` : "ai",
    })
    .returning({ id: articles.id });
  return { status: held ? "held" : t ? "published" : "scheduled", id: row!.id, title: draft.title, reasons: held ? reasons : undefined };
}

/** Publishes scheduled articles whose time has come, if they passed the fact check and their type auto-publishes. */
export async function publishDue(db: Db, now = new Date()): Promise<number[]> {
  const due = await db.select().from(articles).where(eq(articles.status, "scheduled"));
  const slots = new Map((await db.select().from(articleSchedules)).map((s) => [s.type, s]));
  const out: number[] = [];
  for (const a of due) {
    if (!a.factCheckPassed || !a.scheduledFor || a.scheduledFor > now) continue;
    if (slots.get(a.type)?.autoPublish === false) continue;
    await db.update(articles).set({ status: "published", publishedAt: now, updatedAt: now }).where(eq(articles.id, a.id));
    out.push(a.id);
  }
  return out;
}

/** Re-runs the fact check on an article after an admin edits it, against the same facts it was written from. */
export async function recheckArticle(db: Db, L: League, a: { body: string; title: string; dek: string | null; facts: unknown }) {
  return factCheck(`${a.title}\n${a.dek ?? ""}\n${a.body}`, a.facts, await knownNames(db, L));
}
