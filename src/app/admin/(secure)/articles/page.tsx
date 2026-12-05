import Link from "next/link";
import { asc, desc, inArray } from "drizzle-orm";
import { getDb } from "@/db/client";
import { articles, articleSchedules } from "@/db/schema";
import { requireAdmin } from "@/lib/auth/web";
import { TYPE_LABEL, articleHref } from "@/lib/site/articles";
import { dateTimeLabel } from "@/lib/site/format";
import { EmptyState, PageHead, Sec } from "@/components/site/ui";
import { catchUpAction, discardAction, draftNowAction, holdAction, publishNowAction, recheckAllAction, removeUnverifiedAction, rewriteReviewsAction } from "./actions";
import { catchUpPlan, REVIEW_FROM, unverifiedArticles } from "@/lib/articles/catchup";
import { UNVERIFIED_TYPES, type ArticleType } from "@/lib/articles/facts";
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
  const L = await buildLeague(db);
  const [plan, unverified] = await Promise.all([catchUpPlan(db, L), unverifiedArticles(db, L)]);
  const held = queue.filter((a) => a.status === "held" || a.status === "failed");
  const scheduled = queue.filter((a) => a.status === "scheduled" || a.status === "draft");
  return (
    <>
      <PageHead kicker="Admin" title="Articles" lede="Claude writes each article from the league's verified data on the schedule below. An article publishes only after the code fact check finds every number and name in the data." />
      {ok && <p className="flash ok" role="status" style={{ marginTop: 16 }}>{ok}</p>}
      {!hasKey && <p className="flash bad" role="alert" style={{ marginTop: 16 }}>The writer is off: set ANTHROPIC_API_KEY in /etc/league-desk/env on the server (or .env on a PC) and restart the site and worker. Until then nothing is drafted.</p>}
      <Sec title="Published articles" note="Set what readers see first, and check everything already up against the data as it is now. A re-check also runs by itself after every data refresh: an article that no longer passes the fact check is held (taken off the site) and you get an alert.">
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Link className="btn primary" href="/admin/articles/order">Order the Articles page</Link>
          <form action={recheckAllAction}>
            <button className="btn" type="submit">Re-check every published article{hasKey ? " (rewrite any that fail)" : ""}</button>
          </form>
        </div>
      </Sec>
      <Sec title="Write a draft now" note="Writes a fresh draft for the current week right away (the worker picks it up within a minute or two), then runs the fact check. A passing draft waits for its publish time; you can also publish it straight away.">
        <form action={draftNowAction} className="form-row">
          <label className="field"><span>Article</span>
            <select name="type" defaultValue="recap">
              {slots.filter((s) => !UNVERIFIED_TYPES.has(s.type as ArticleType)).map((s) => <option key={s.type} value={s.type}>{s.label}</option>)}
            </select>
          </label>
          <button className="btn primary" type="submit" disabled={!hasKey}>Write a draft</button>
        </form>
      </Sec>
      <Sec title="Catch up" note={`Writes what the league should already have, from fully verified data only: for this season, every week so far as a Preview, Recap and Power Rankings, plus the Playoff Picture from week 8, each from the numbers as they stood that week; and a Season in Review for each finished season from ${REVIEW_FROM} on. One article a minute, oldest first; each publishes as soon as it passes the fact check, and anything that fails is held below.`}>
        <p>
          {plan.missing.length ? (
            <>
              {plan.missing.length} of {plan.all.length} articles still to write:{" "}
              {(["preview", "recap", "power-rankings", "playoff-picture", "season-review"] as const)
                .map((t) => [t, plan.missing.filter((x) => x.type === t).length] as const)
                .filter(([, c]) => c > 0)
                .map(([t, c]) => `${c} ${TYPE_LABEL[t] ?? t}`)
                .join(", ")}
              . About {Math.round(plan.missing.length * 4)} cents in all.
            </>
          ) : (
            <>All {plan.all.length} catch-up articles are written.</>
          )}
        </p>
        {plan.missing.length > 0 && (
          <form action={catchUpAction} style={{ marginTop: 12 }}>
            <button className="btn primary" type="submit" disabled={!hasKey}>Write the {plan.missing.length} catch-up articles</button>
          </form>
        )}
        <form action={rewriteReviewsAction} style={{ marginTop: 12 }}>
          <button className="btn" type="submit" disabled={!hasKey}>Rewrite every Season in Review ({REVIEW_FROM} on) with the current writer</button>
        </form>
        {unverified.length > 0 && (
          <div className="flash bad" style={{ marginTop: 16 }}>
            <p style={{ margin: 0 }}>
              {unverified.length} published article{unverified.length === 1 ? " is" : "s are"} built on data that can&rsquo;t be fully verified (seasons before {REVIEW_FROM} or with incomplete lineups, or live data): {unverified.map((a) => a.title).join("; ")}.
            </p>
            <form action={removeUnverifiedAction} style={{ marginTop: 10 }}>
              <button className="btn" type="submit">Remove these {unverified.length}</button>
            </form>
          </div>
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
                  <td>{UNVERIFIED_TYPES.has(s.type as ArticleType) ? <span className="tag" title="Built on ESPN's live free agents and projections, which can't be verified">Off: live data</span> : s.enabled ? <span className="tag ok">On</span> : <span className="tag">Off</span>}</td>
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
