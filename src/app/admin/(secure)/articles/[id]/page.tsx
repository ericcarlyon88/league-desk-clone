import Link from "next/link";
import { ArticleBody } from "@/components/site/ArticleBody";
import { getLeague } from "@/lib/site/model";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { articles } from "@/db/schema";
import { requireAdmin } from "@/lib/auth/web";
import { TYPE_LABEL } from "@/lib/site/articles";
import { dateTimeLabel } from "@/lib/site/format";
import { PageHead, Sec } from "@/components/site/ui";
import { discardAction, editAction, holdAction, publishNowAction, rewriteAction } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Article draft" };

type Check = { passed?: boolean; checked?: number; names?: number; badNumbers?: string[]; badNames?: string[]; facts?: unknown; fixes?: string[] };

/** One draft as it would read, with the fact check behind it and the facts it was written from. */
export default async function AdminArticle({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const id = Number((await params).id);
  const [a] = await (await getDb()).select().from(articles).where(eq(articles.id, id));
  if (!a) notFound();
  const L = await getLeague();
  const fc = (a.factCheck ?? {}) as Check;
  const blocks = a.body.split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);
  return (
    <>
      <PageHead
        crumbs={[{ href: "/admin/articles", label: "Articles" }, { href: `/admin/articles/${id}`, label: `#${id}` }]}
        kicker={`${TYPE_LABEL[a.type] ?? a.type} · ${a.season ?? ""}${a.week ? ` week ${a.week}` : ""} · ${a.status}`}
        title={a.title}
        lede={a.dek ?? undefined}
      >
        <div className="yearnav" style={{ marginTop: 12 }}>
          {a.factCheckPassed && a.status !== "published" && <form action={publishNowAction}><input type="hidden" name="id" value={a.id} /><button className="btn primary" type="submit">Publish now</button></form>}
          {a.status === "scheduled" && <form action={holdAction}><input type="hidden" name="id" value={a.id} /><button className="btn" type="submit">Hold</button></form>}
          {a.status !== "published" && <form action={rewriteAction}><input type="hidden" name="id" value={a.id} /><button className="btn" type="submit">Rewrite</button></form>}
          {a.status !== "published" && <form action={discardAction}><input type="hidden" name="id" value={a.id} /><button className="btn" type="submit">Discard</button></form>}
          <Link className="btn" href="/admin/articles">Back</Link>
        </div>
      </PageHead>
      <div className="cols c21 sec">
        <ArticleBody body={a.body} facts={(a.factCheck as { facts?: unknown } | null)?.facts} activeTeams={L.current ? L.teamsOf(L.current.year).map((t) => t.name) : undefined} />
        <aside>
          <div className="factbox">
            <p className="kicker" style={{ color: a.factCheckPassed ? "var(--win)" : "var(--loss)" }}>{a.factCheckPassed ? "Fact check passed" : "Fact check failed"}</p>
            <p style={{ marginTop: 8, fontSize: 15 }}>{fc.checked ?? 0} numbers and {fc.names ?? 0} names checked against this week&rsquo;s data.</p>
            {!!fc.badNumbers?.length && <p style={{ marginTop: 8 }}><b>Numbers not in the data:</b> {fc.badNumbers.join(", ")}</p>}
            {!!fc.badNames?.length && <p style={{ marginTop: 8 }}><b>Names not in this week&rsquo;s data:</b> {fc.badNames.join(", ")}</p>}
            {!!fc.fixes?.length && <p style={{ marginTop: 8 }}><b>Fixed automatically:</b> {fc.fixes.join(" · ")}</p>}
            {a.scheduledFor && a.status === "scheduled" && <p style={{ marginTop: 8 }}>Publishes {dateTimeLabel(a.scheduledFor)}.</p>}
          </div>
        </aside>
      </div>
      {a.status !== "published" && (
        <Sec id="edit" title="Edit" note="Fix a wrong number or name, or any wording, then save. The fact check runs again on save; if it passes, Publish now appears. Numbers and names must still match the facts below.">
          <form action={editAction} className="stack" style={{ gap: 12 }}>
            <input type="hidden" name="id" value={a.id} />
            <label className="field"><span>Title</span><input type="text" name="title" defaultValue={a.title} required /></label>
            <label className="field"><span>Subheadline</span><input type="text" name="dek" defaultValue={a.dek ?? ""} /></label>
            <label className="field"><span>Article</span><textarea name="body" defaultValue={a.body} rows={24} required style={{ font: "15px/1.5 var(--serif)", width: "100%" }} /><small>Blank lines between paragraphs. &ldquo;## &rdquo; starts a heading, &ldquo;- &rdquo; a list line, and a line with only [[standings]] prints the table.</small></label>
            <div><button className="btn primary" type="submit">Save and re-check</button></div>
          </form>
        </Sec>
      )}
      {fc.facts != null && (
        <Sec title="The facts it was written from">
          <details>
            <summary className="btn sm">Show the facts (JSON)</summary>
            <pre style={{ whiteSpace: "pre-wrap", fontSize: 12, marginTop: 12 }}>{JSON.stringify(fc.facts, null, 2)}</pre>
          </details>
        </Sec>
      )}
    </>
  );
}
