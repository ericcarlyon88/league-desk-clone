import Link from "next/link";
import { getLeague } from "@/lib/site/model";
import { getPlayers } from "@/lib/site/players";
import { search } from "@/lib/site/search";
import { EmptyState, PageHead, Sec } from "@/components/site/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Search" };

const KIND = { player: "Players", owner: "Owners", team: "Teams", season: "Seasons" } as const;

/** Full search results (the header box shows the first 8). */
export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = ((await searchParams).q ?? "").slice(0, 60);
  const L = await getLeague();
  const hits = q.trim().length >= 2 ? search(L, await getPlayers(L), q, 60) : [];
  return (
    <>
      <PageHead title="Search" lede="Players, owners, team names and seasons.">
        <form className="form-row" role="search" action="/search" style={{ marginTop: 16 }}>
          <label className="field" style={{ minWidth: "min(100%, 360px)" }}>
            <span>Search</span>
            <input type="search" name="q" defaultValue={q} placeholder="Player, owner, team or season" />
          </label>
          <button className="btn" type="submit">Search</button>
        </form>
      </PageHead>
      {q.trim().length < 2 ? null : hits.length === 0 ? (
        <div className="sec"><EmptyState title={`Nothing found for "${q}"`}>Try part of a name: &ldquo;jef&rdquo; finds Justin Jefferson.</EmptyState></div>
      ) : (
        (Object.keys(KIND) as (keyof typeof KIND)[]).map((k) => {
          const list = hits.filter((h) => h.kind === k);
          if (!list.length) return null;
          return (
            <Sec key={k} title={KIND[k]}>
              <ul className="search-list">
                {list.map((h) => (
                  <li key={h.href + h.label}>
                    <Link href={h.href}><b>{h.label}</b></Link> <span className="muted">{h.sub}</span>
                  </li>
                ))}
              </ul>
            </Sec>
          );
        })
      )}
    </>
  );
}
