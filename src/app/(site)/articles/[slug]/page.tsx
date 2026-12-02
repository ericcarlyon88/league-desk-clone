import Link from "next/link";
import { ArticleBody } from "@/components/site/ArticleBody";
import { TeamLogo } from "@/components/site/TeamLogo";
import { getLeague } from "@/lib/site/model";
import { notFound, permanentRedirect } from "next/navigation";
import { getDb } from "@/db/client";
import { league } from "@/config/league";
import { articleBySlug, articleSlug, TYPE_LABEL } from "@/lib/site/articles";
import { dateLabel } from "@/lib/site/format";
import { PageHead } from "@/components/site/ui";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const a = await articleBySlug(await getDb(), (await params).slug);
  return { title: a?.title ?? "Article" };
}

type Check = { checked?: number; names?: number };

/** Article bodies are plain text: paragraphs split on blank lines, "## " lines become headings. Never raw HTML. */
export default async function ArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug;
  const a = await articleBySlug(await getDb(), slug);
  if (!a) notFound();
  const L = await getLeague();
  if (slug !== articleSlug(a)) permanentRedirect(`/articles/${articleSlug(a)}`);
  const blocks = a.body.split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);
  const fc = (a.factCheck ?? {}) as Check;
  return (
    <>
      <PageHead
        crumbs={[{ href: "/articles", label: "Articles" }, { href: `/articles/${slug}`, label: a.title.length > 40 ? `${a.title.slice(0, 40)}…` : a.title }]}
        kicker={`${TYPE_LABEL[a.type] ?? a.type}${a.season ? ` · ${a.season}` : ""}${a.week ? ` · Week ${a.week}` : ""}`}
        title={a.title}
        lede={a.dek ?? undefined}
      >
        <p className="byline" style={{ marginTop: 12 }}>The Desk · {dateLabel(a.date, league().timezone)}{a.archive && a.publishedAt && <span className="muted"> · From the archive, written {dateLabel(a.publishedAt, league().timezone)}</span>}</p>
      </PageHead>
      <div className="cols c21 sec">
        <div>
          {a.type === "championship" && a.season != null && <ChampionPlate L={L} year={a.season} />}
          <ArticleBody body={a.body} facts={(a.factCheck as { facts?: unknown } | null)?.facts} activeTeams={L.current ? L.teamsOf(L.current.year).map((t) => t.name) : undefined} />
        </div>
        <aside>
          <div className="factbox">
            <p className="kicker" style={{ color: "var(--win)" }}>Fact check passed</p>
            <p style={{ marginTop: 8, fontSize: 15 }}>
              {fc.checked ? `${fc.checked} numbers` : "Every number"}
              {fc.names ? ` and ${fc.names} names` : " and name"} in this article matched the league&rsquo;s verified data before it published.
            </p>
          </div>
        </aside>
      </div>
    </>
  );
}

/** Championship articles open with the new nameplate from the trophy case, linked to it. */
function ChampionPlate({ L, year }: { L: Awaited<ReturnType<typeof getLeague>>; year: number }) {
  const t = L.teamsOf(year).find((x) => x.finalRank === 1);
  if (!t) return null;
  return (
    <Link className="plate-card league art-plate" href={`/trophy-case?set=league&year=${year}`}>
      <small>Engraved on The Champs Cup · {year}</small>
      <b>{L.owner(t.ownerId)?.name ?? t.ownerName ?? ""}</b>
      <span className="tc-team"><TeamLogo L={L} name={t.name} size={24} />{t.name}</span>
    </Link>
  );
}
