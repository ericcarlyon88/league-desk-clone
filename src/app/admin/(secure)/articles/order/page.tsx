import Link from "next/link";
import { getDb } from "@/db/client";
import { league } from "@/config/league";
import { requireAdmin } from "@/lib/auth/web";
import { arrangeArticles, articleHref, publishedArticles, TYPE_LABEL } from "@/lib/site/articles";
import { dateLabel } from "@/lib/site/format";
import { EmptyState, PageHead } from "@/components/site/ui";
import { OrderEditor, type OrderItem } from "./OrderEditor";
import { resetOrderAction, saveOrderAction } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Order articles" };

/** Arrange the public Articles page: pick Top stories and set the order inside each week. */
export default async function OrderArticles({ searchParams }: { searchParams: Promise<{ ok?: string }> }) {
  await requireAdmin();
  const db = await getDb();
  const { ok } = await searchParams;
  const tz = league().timezone;
  const { top, sections } = arrangeArticles(await publishedArticles(db));
  const item = (a: (typeof top)[number]): OrderItem => ({
    id: a.id,
    title: a.title,
    type: a.type,
    typeLabel: TYPE_LABEL[a.type] ?? a.type,
    date: dateLabel(a.date, tz),
    href: articleHref(a),
    home: `${a.season ? `${a.season}:${a.week ?? 0}` : "features"}`,
    homeLabel: a.season ? `${a.season} · ${a.week ? `Week ${a.week}` : "After the season"}` : "Features",
  });
  // Every week, including one whose only articles are in Top stories right now (so they can go back to it).
  const homes = new Map<string, string>();
  for (const a of [...top, ...sections.flatMap((s) => s.items)]) homes.set(item(a).home, item(a).homeLabel);
  const order = [...new Set([...sections.map((s) => s.key), ...top.map((a) => item(a).home)])];
  return (
    <>
      <PageHead
        kicker="Admin · Articles"
        title="Order the Articles page"
        lede="Drag articles, or use the arrows, to set their order. Put any article in Top stories to show it first on the Articles page and on the home page. Inside a week, the order you set is the order readers see; an article always stays in its own week."
        crumbs={[{ href: "/admin/articles", label: "Articles" }]}
      />
      {ok && <p className="flash ok" role="status" style={{ marginTop: 16 }}>{ok}</p>}
      {top.length + sections.length === 0 ? (
        <EmptyState title="Nothing published yet">Published articles appear here to be ordered.</EmptyState>
      ) : (
        <OrderEditor
          action={saveOrderAction}
          top={top.map(item)}
          sections={order.map((key) => ({ key, label: homes.get(key) ?? key, items: (sections.find((s) => s.key === key)?.items ?? []).map(item) }))}
        />
      )}
      <form action={resetOrderAction} className="ord-reset">
        <button className="btn" type="submit">Reset to automatic (newest first, no Top stories)</button>
        <Link className="btn" href="/articles">See the Articles page</Link>
      </form>
    </>
  );
}
