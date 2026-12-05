import Link from "next/link";
import { asc } from "drizzle-orm";
import { getDb } from "@/db/client";
import { articleSchedules } from "@/db/schema";
import { league } from "@/config/league";
import { articleHref, publishedArticles, TYPE_LABEL } from "@/lib/site/articles";
import { dateLabel } from "@/lib/site/format";
import { EmptyState, PageHead, Sec } from "@/components/site/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Articles" };

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const ONCE = new Set(["playoff-preview", "championship"]);

function time12(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number) as [number, number];
  return `${((h + 11) % 12) + 1}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "a.m." : "p.m."}`;
}

export default async function Articles({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const db = await getDb();
  const { type } = await searchParams;
  const pick = type && TYPE_LABEL[type] ? type : undefined;
  const [list, slots] = await Promise.all([publishedArticles(db, { type: pick }), db.select().from(articleSchedules).orderBy(asc(articleSchedules.publishDay), asc(articleSchedules.publishTime))]);
  const tz = league().timezone;
  const groups = new Map<string, typeof list>();
  for (const a of list) {
    const k = a.season ? `${a.season} · ${a.week ? `Week ${a.week}` : "After the season"}` : "Features";
    groups.set(k, [...(groups.get(k) ?? []), a]);
  }
  return (
    <>
      <PageHead kicker="Written from the league's verified data" title="Articles" lede="Recaps, power rankings, waiver notes and previews. Each one is fact-checked by code against the database before it publishes: every score and name has to match." />
      <section className="sched" aria-label="Publishing schedule">
        <p className="kicker">Each week · Central time</p>
        <div className="sched-days">
          {[...new Set(slots.filter((s) => s.enabled).map((s) => s.publishDay))].sort((a, b) => ((a + 5) % 7) - ((b + 5) % 7)).map((d) => (
            <div key={d} className="sched-day">
              <b>{DAYS[d]}</b>
              <ul>
                {slots.filter((s) => s.enabled && s.publishDay === d).map((s) => (
                  <li key={s.type}>
                    <span className="t">{time12(s.publishTime)}</span> {s.label}
                    {ONCE.has(s.type) ? <i> · once</i> : s.firstWeek > 1 ? <i> · from wk {s.firstWeek}</i> : s.lastWeek ? <i> · to wk {s.lastWeek}</i> : null}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
      <Sec title="All articles">
        <nav className="chips" aria-label="Filter by type">
          <Link href="/articles" aria-current={!pick ? "page" : undefined}>All</Link>
          {Object.entries(TYPE_LABEL).map(([k, v]) => <Link key={k} href={`/articles?type=${k}`} aria-current={pick === k ? "page" : undefined}>{v}</Link>)}
        </nav>
        <div style={{ marginTop: 18 }}>
          {list.length === 0 ? (
            <EmptyState title={pick ? `No ${TYPE_LABEL[pick]} articles yet` : "No articles yet"}>Articles publish on the schedule above once the writer is switched on. Until then this page stays empty rather than show anything unchecked.</EmptyState>
          ) : (
            [...groups.entries()].map(([k, items]) => (
              <div key={k}>
                <h3 className="subhead">{k}</h3>
                <div className="grid" style={{ "--min": "280px" } as React.CSSProperties}>
                  {items.map((a) => (
                    <Link key={a.id} className="panel card story" href={articleHref(a)}>
                      <p className="kicker">{TYPE_LABEL[a.type] ?? a.type}</p>
                      <h3>{a.title}</h3>
                      {a.dek && <p>{a.dek}</p>}
                      <p className="byline">{dateLabel(a.date, tz)} <span className="tag ok">Fact-checked</span></p>
                    </Link>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      </Sec>
    </>
  );
}
