import Link from "next/link";
import { asc, desc, inArray } from "drizzle-orm";
import { getDb } from "@/db/client";
import { articles, articleSchedules } from "@/db/schema";
import { requireAdmin } from "@/lib/auth/web";
import { TYPE_LABEL, articleHref } from "@/lib/site/articles";
import { dateTimeLabel } from "@/lib/site/format";
import { EmptyState, PageHead, Sec } from "@/components/site/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Articles" };

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default async function AdminArticles() {
  await requireAdmin();
  const db = await getDb();
  const [slots, queue, recent] = await Promise.all([
    db.select().from(articleSchedules).orderBy(asc(articleSchedules.publishDay), asc(articleSchedules.publishTime)),
    db.select().from(articles).where(inArray(articles.status, ["held", "scheduled", "draft", "failed"])).orderBy(asc(articles.scheduledFor), desc(articles.id)),
    db.select().from(articles).where(inArray(articles.status, ["published"])).orderBy(desc(articles.publishedAt)).limit(10),
  ]);
  const held = queue.filter((a) => a.status === "held" || a.status === "failed");
  const scheduled = queue.filter((a) => a.status === "scheduled" || a.status === "draft");
  return (
    <>
      <PageHead kicker="Admin" title="Articles" lede="When each article type is drafted and published, and anything waiting on you. An article publishes only after the code fact check passes." />
      <Sec title={`Held (${held.length})`} note="Held by an admin or because the fact check failed. Nothing here is public.">
        {held.length ? <ArticleTable rows={held} /> : <EmptyState title="Nothing held">Articles stop here when the fact check finds a number or name that doesn&rsquo;t match the data.</EmptyState>}
      </Sec>
      <Sec title={`Scheduled and drafts (${scheduled.length})`}>
        {scheduled.length ? <ArticleTable rows={scheduled} /> : <EmptyState title="Nothing scheduled">The article writer isn&rsquo;t switched on yet (rollout phase 5). Drafts will appear here on the schedule below.</EmptyState>}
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
      <table style={{ "--tmin": "720px" } as React.CSSProperties}>
        <thead><tr><th>Article</th><th>Type</th><th>Week</th><th>Status</th><th>When</th><th>Why</th></tr></thead>
        <tbody>
          {rows.map((a) => (
            <tr key={a.id}>
              <td><b>{a.title}</b></td>
              <td>{TYPE_LABEL[a.type] ?? a.type}</td>
              <td>{a.season ? `${a.season}${a.week ? ` wk ${a.week}` : ""}` : "—"}</td>
              <td><span className={`tag ${a.status === "held" || a.status === "failed" ? "bad" : "warn"}`}>{a.status}</span></td>
              <td className="nowrap">{dateTimeLabel(a.scheduledFor)}</td>
              <td>{a.holdReason ?? (a.factCheckPassed ? "Fact check passed" : "Not checked yet")}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
