import Link from "next/link";
import { asc, desc, inArray } from "drizzle-orm";
import { getDb } from "@/db/client";
import { articles, articleSchedules } from "@/db/schema";
import { requireAdmin } from "@/lib/auth/web";
import { TYPE_LABEL, articleHref } from "@/lib/site/articles";
import { dateTimeLabel } from "@/lib/site/format";
import { EmptyState, PageHead, Sec } from "@/components/site/ui";
import { catchUpAction, discardAction, draftNowAction, holdAction, publishNowAction } from "./actions";
import { catchUpPlan } from "@/lib/articles/catchup";
import { buildLeague } from "@/lib/site/model";
import { writerKey } from "@/lib/articles/write";

export const dynamic = "force-dynamic";
export const metadata = { title: "Articles" };

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default async function AdminArticles({ searchParams }: { searchParams: Promise<{ ok?: string }> }) {
  await requireAdmin();
  const db = await getDb();
  const [slots, queue, recent] = await Promise.all([
    db.select().from(articleSchedules).orderBy(asc(articleSchedules.publishDay), asc(articleSchedules.publishTime)),
    db.select().from(articles).where(inArray(articles.status, ["held", "scheduled", "draft", "failed"])).orderBy(asc(articles.scheduledFor), desc(articles.id)),
    db.select().from(articles).where(inArray(articles.status, ["published"])).orderBy(desc(articles.publishedAt)).limit(10),
  ]);
  const { ok } = await searchParams;
  const hasKey = !!writerKey();
  const plan = await catchUpPlan(db, await buildLeague(db));
  const held = queue.filter((a) => a.status === "held" || a.status === "failed");
  const scheduled = queue.filter((a) => a.status === "scheduled" || a.status === "draft");
  return (
    <>
      <PageHead kicker="Admin" title="Articles" lede="Claude writes each article from the league's verified data on the schedule below. An article publishes only after the code fact check finds every number and name in the data." />
      {ok && <p className="flash ok" role="status" style={{ marginTop: 16 }}>{ok}</p>}
      {!hasKey && <p className="flash bad" role="alert" style={{ marginTop: 16 }}>The writer is off: set ANTHROPIC_API_KEY in /etc/league-desk/env on the server (or .env on a PC) and restart the site and worker. Until then nothing is drafted.</p>}
      <Sec title="Write a draft now" note="Writes a fresh draft for the current week right away (the worker picks it up within a minute or two), then runs the fact check. A passing draft waits for its publish time; you can also publish it straight away.">
        <form action={draftNowAction} className="form-row">
          <label className="field"><span>Article</span>
            <select name="type" defaultValue="recap">
              {slots.map((s) => <option key={s.type} value={s.type}>{s.label}</option>)}
            </select>
          </label>
          <button className="btn primary" type="submit" disabled={!hasKey}>Write a draft</button>
        </form>
      </Sec>
      <Sec title="Catch up" note="Writes the articles from before the writer was switched on: a Season in Review for every finished season, and a Weekly Recap for every verified week of this season, each with the standings as they stood that week. One article a minute; each publishes as soon as it passes the fact check, and anything that fails is held below.">
        <p>{plan.missing.length ? <>{plan.missing.length} of {plan.all.length} articles still to write ({plan.missing.filter((x) => x.type === "season-review").length} season reviews, {plan.missing.filter((x) => x.type === "recap").length} weekly recaps), about {Math.round(plan.missing.length * 4)} cents in all.</> : <>All {plan.all.length} catch-up articles are written.</>}</p>
        {plan.missing.length > 0 && (
          <form action={catchUpAction} style={{ marginTop: 12 }}>
            <button className="btn primary" type="submit" disabled={!hasKey}>Write the {plan.missing.length} catch-up articles</button>
          </form>
        )}
      </Sec>
      <Sec title={`Held (${held.length})`} note="Held by an admin or because the fact check failed. Nothing here is public.">
        {held.length ? <ArticleTable rows={held} /> : <EmptyState title="Nothing held">Articles stop here when the fact check finds a number or name that doesn&rsquo;t match the data.</EmptyState>}
      </Sec>
      <Sec title={`Scheduled and drafts (${scheduled.length})`}>
        {scheduled.length ? <ArticleTable rows={scheduled} /> : <EmptyState title="Nothing scheduled">Drafts appear here on the schedule below, or when you write one now.</EmptyState>}
      </Sec>
      <Sec title="Publishing schedule" note="Times are Central. The writer drafts each type at its draft time and publishes it at its publish time.">
        <div className="tbl">
          <table style={{ "--tmin": "720px" } as React.CSSProperties}>
            <thead><tr><th>Article</th><th>Drafted</th><th>Publishes</th><th>Weeks</th><th>Mode</th><th>Status</th></tr></thead>
            <tbody>
              {slots.map((s) => (
                <tr key={s.type}>
                  <td><b>{s.label}</b></td>
                  <td className="nowrap">{DAYS[s.draftDay]} {s.draftTime}</td>
                  <td className="nowrap">{DAYS[s.publishDay]} {s.publishTime}</td>
                  <td>{s.firstWeek} to {s.lastWeek ?? "final"}</td>
                  <td>{s.autoPublish ? "Auto, unless held or the fact check fails" : "Needs approval"}</td>
                  <td>{s.enabled ? <span className="tag ok">On</span> : <span className="tag">Off</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Sec>
      <Sec title="Recently published">
        {recent.length ? (
          <ul className="rules">
            {recent.map((a) => <li key={a.id}><span><Link href={articleHref(a)}>{a.title}</Link> <span className="muted">· {TYPE_LABEL[a.type] ?? a.type} · {dateTimeLabel(a.publishedAt)}</span></span></li>)}
          </ul>
        ) : (
          <p className="muted">None yet.</p>
        )}
      </Sec>
    </>
  );
}

function ArticleTable({ rows }: { rows: (typeof articles.$inferSelect)[] }) {
  return (
    <div className="tbl">
      <table style={{ "--tmin": "900px" } as React.CSSProperties}>
        <thead><tr><th>Article</th><th>Type</th><th>Week</th><th>Status</th><th>When</th><th>Why</th><th>Actions</th></tr></thead>
        <tbody>
          {rows.map((a) => (
            <tr key={a.id}>
              <td><b>{a.title}</b></td>
              <td>{TYPE_LABEL[a.type] ?? a.type}</td>
              <td>{a.season ? `${a.season}${a.week ? ` wk ${a.week}` : ""}` : "—"}</td>
              <td><span className={`tag ${a.status === "held" || a.status === "failed" ? "bad" : "warn"}`}>{a.status}</span></td>
              <td className="nowrap">{dateTimeLabel(a.scheduledFor)}</td>
              <td>{a.holdReason ?? (a.factCheckPassed ? "Fact check passed" : "Not checked yet")}</td>
              <td>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  <Link className="btn sm" href={`/admin/articles/${a.id}`}>Read</Link>
                  {a.factCheckPassed && <form action={publishNowAction}><input type="hidden" name="id" value={a.id} /><button className="btn sm" type="submit">Publish now</button></form>}
                  {a.status === "scheduled" && <form action={holdAction}><input type="hidden" name="id" value={a.id} /><button className="btn sm" type="submit">Hold</button></form>}
                  <form action={discardAction}><input type="hidden" name="id" value={a.id} /><button className="btn sm" type="submit">Discard</button></form>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
