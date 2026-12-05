import Link from "next/link";
import type { CSSProperties } from "react";
import { asc } from "drizzle-orm";
import { getDb } from "@/db/client";
import { articleSchedules } from "@/db/schema";
import { league } from "@/config/league";
import { arrangeArticles, articleHref, publishedArticles, TYPE_LABEL, type Article } from "@/lib/site/articles";
import { UNVERIFIED_TYPES, type ArticleType } from "@/lib/articles/facts";
import { dateLabel } from "@/lib/site/format";
import { EmptyState, PageHead } from "@/components/site/ui";
import { Status } from "@/components/site/moments";
import { Leaf } from "@/components/site/moments-client";

export const dynamic = "force-dynamic";
export const metadata = { title: "Articles" };

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const ONCE = new Set(["playoff-preview", "championship"]);
/** Week sections open on arrival; older ones stay folded until tapped. */
const OPEN_SECTIONS = 2;

function time12(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number) as [number, number];
  return `${((h + 11) % 12) + 1}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "a.m." : "p.m."}`;
}

/** Minutes to read, at 230 words a minute (a reading aid, not a league number). */
const readMinutes = (body: string) => Math.max(1, Math.round(body.split(/\s+/).filter(Boolean).length / 230));

/** Short name for the jump bar: "Wk 12", "2025", "Features". */
const jumpLabel = (s: { season: number | null; key: string }) => {
  const wk = Number(s.key.split(":")[1]);
  return !s.season ? "Features" : wk ? `Wk ${wk}` : `${s.season}`;
};

export default async function Articles({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const db = await getDb();
  const { type } = await searchParams;
  const pick = type && TYPE_LABEL[type] ? type : undefined;
  const [all, slots] = await Promise.all([publishedArticles(db), db.select().from(articleSchedules).orderBy(asc(articleSchedules.publishDay), asc(articleSchedules.publishTime))]);
  const tz = league().timezone;
  const list = pick ? all.filter((a) => a.type === pick) : all;
  const { top, sections } = arrangeArticles(list);
  const counts = new Map<string, number>();
  for (const a of all) counts.set(a.type, (counts.get(a.type) ?? 0) + 1);
  const live = slots.filter((s) => s.enabled && !UNVERIFIED_TYPES.has(s.type as ArticleType));
  const days = [...new Set(live.map((s) => s.publishDay))].sort((a, b) => ((a + 5) % 7) - ((b + 5) % 7));
  const seasons = new Set(all.filter((a) => a.season).map((a) => a.season));

  return (
    <>
      <PageHead kicker="Written from the league's verified data" title="Articles" lede="Recaps, power rankings, previews and season reviews. Before anything publishes, code checks every number and name in it against the league's verified data, and holds the article if one isn't there.">
        <div className="art-pills">
          <Status kind="pos" pill><b>{all.length}</b> articles, all fact-checked</Status>
          {seasons.size > 0 && <Status kind="info" pill><b>{seasons.size}</b> {seasons.size === 1 ? "season" : "seasons"}</Status>}
        </div>
      </PageHead>

      {all.length === 0 ? (
        <EmptyState title="No articles yet">Articles publish on the schedule below once the writer is switched on. Until then this page stays empty rather than show anything unchecked.</EmptyState>
      ) : (
        <>
          <div className="art-bar">
            <nav className="seg has-leaf art-filter" aria-label="Filter by type">
              <Leaf />
              <Link href="/articles" aria-current={!pick ? "page" : undefined}>All <span className="n">{all.length}</span></Link>
              {Object.entries(TYPE_LABEL).filter(([k]) => counts.has(k)).map(([k, v]) => (
                <Link key={k} href={`/articles?type=${k}`} aria-current={pick === k ? "page" : undefined}>
                  <i className={`tdot t-${k}`} aria-hidden /> {v} <span className="n">{counts.get(k)}</span>
                </Link>
              ))}
            </nav>
            {sections.length > 1 && (
              <nav className="art-jump" aria-label="Jump to a week">
                <span className="lbl">Jump to</span>
                {sections.map((s) => <a key={s.key} href={`#s-${s.key.replace(":", "-")}`}>{jumpLabel(s)}</a>)}
              </nav>
            )}
          </div>

          {top.length > 0 && (
            <details className="art-sec art-top" open>
              <summary>
                <span className="t">★ Top stories</span>
                <span className="types" aria-hidden>{top.map((a) => <i key={a.id} className={`tdot t-${a.type}`} />)}</span>
                <span className="c">{top.length} {top.length === 1 ? "article" : "articles"}</span>
              </summary>
              <div className="art-top-grid">
                {top.map((a, i) => <Card key={a.id} a={a} tz={tz} lead={i === 0} />)}
              </div>
            </details>
          )}

          {sections.length === 0 && top.length === 0 && <EmptyState title={`No ${pick ? TYPE_LABEL[pick] : ""} articles yet`} />}
          {sections.map((s, i) => (
            <details key={s.key} id={`s-${s.key.replace(":", "-")}`} className="art-sec" open={i < OPEN_SECTIONS || !!pick}>
              <summary>
                <span className="t">{s.label}</span>
                <span className="types" aria-hidden>{s.items.map((a) => <i key={a.id} className={`tdot t-${a.type}`} />)}</span>
                <span className="c">{s.items.length} {s.items.length === 1 ? "article" : "articles"}</span>
              </summary>
              <div className="art-grid">
                {s.items.map((a) => <Card key={a.id} a={a} tz={tz} />)}
              </div>
            </details>
          ))}
        </>
      )}

      <details className="art-sched">
        <summary><span className="t">Publishing schedule</span><span className="c">Each week · Central time</span></summary>
        <div className="sched-days">
          {days.map((d) => (
            <div key={d} className="sched-day">
              <b>{DAYS[d]}</b>
              <ul>
                {live.filter((s) => s.publishDay === d).map((s) => (
                  <li key={s.type}>
                    <i className={`tdot t-${s.type}`} aria-hidden /> <span className="t">{time12(s.publishTime)}</span> {s.label}
                    {ONCE.has(s.type) ? <i> · once</i> : s.firstWeek > 1 ? <i> · from wk {s.firstWeek}</i> : s.lastWeek ? <i> · to wk {s.lastWeek}</i> : null}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </details>
    </>
  );
}

function Card({ a, tz, lead }: { a: Article; tz: string; lead?: boolean }) {
  return (
    <Link className={`panel acard t-${a.type}${lead ? " lead" : ""}`} href={articleHref(a)} style={{} as CSSProperties}>
      <p className="kicker"><i className={`tdot t-${a.type}`} aria-hidden /> {TYPE_LABEL[a.type] ?? a.type}{a.season ? <span className="when"> · {a.season}{a.week ? ` wk ${a.week}` : ""}</span> : null}</p>
      <h3>{a.title}</h3>
      {a.dek && <p className="dek">{a.dek}</p>}
      <p className="foot">
        <span>{dateLabel(a.date, tz)}</span>
        <span>{readMinutes(a.body)} min read</span>
        <Status kind="pos">Fact-checked</Status>
      </p>
    </Link>
  );
}
