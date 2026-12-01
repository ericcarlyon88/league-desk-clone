import { getDb } from "@/db/client";
import { getLeague } from "@/lib/site/model";
import { ownerSummaries } from "@/lib/site/owners";
import { milli, pts, record, winPct } from "@/lib/site/format";
import { loadHoldings, rankings } from "@/lib/hardware/holdings";
import { getShowHardwarePoints } from "@/lib/settings";
import { SortTable } from "@/components/site/client";
import { EmptyState, LineChart, OwnerWho, PageHead, Sec, Tile, Tiles } from "@/components/site/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Owners" };

export default async function Owners() {
  const db = await getDb();
  const L = await getLeague();
  const [held, showPts] = await Promise.all([loadHoldings(db), getShowHardwarePoints(db)]);
  const sums = ownerSummaries(L);
  if (!sums.length) return <PageHead title="Owners"><EmptyState title="No owners yet">Owners appear once a season is verified.</EmptyState></PageHead>;
  const rank = new Map(rankings(held.holdings).map((r) => [r.ownerId, r]));
  const current = sums.filter((s) => L.owner(s.ownerId)?.current);
  const most = [...sums].sort((a, b) => b.titles.length - a.titles.length)[0]!;
  const bestPct = [...sums].filter((s) => s.reg.games >= 39).sort((a, b) => (b.reg.w + b.reg.t / 2) / b.reg.games - (a.reg.w + a.reg.t / 2) / a.reg.games)[0];
  const cols = [
    { key: "o", label: "Owner", type: "text" as const },
    { key: "s", label: "Seasons", num: true },
    { key: "ti", label: "Titles", num: true },
    { key: "fi", label: "Finals", num: true },
    { key: "po", label: "Playoffs", num: true },
    { key: "wl", label: "W-L", num: true },
    { key: "pct", label: "Win %", num: true },
    { key: "pw", label: "Playoff W-L", num: true },
    { key: "pf", label: "Points for", num: true },
    { key: "ppg", label: "Per game", num: true },
    { key: "ap", label: "All-play %", num: true },
    { key: "lk", label: "Luck", num: true, title: "Career wins minus all-play expected wins" },
    { key: "sk", label: "Sackos", num: true, firstAsc: true },
    { key: "hw", label: showPts ? "Hardware score" : "Trophies", num: true },
  ];
  // Career arcs: each owner's final rank in every finished season.
  const finished = L.seasons.filter((x) => x.complete).map((x) => x.year).sort((a, b) => a - b);
  const arcs = [...L.owners]
    .filter((o) => o.seasons.some((y) => finished.includes(y)))
    .sort((a, b) => Number(b.current) - Number(a.current) || a.name.localeCompare(b.name))
    .map((o) => ({ name: o.name, color: L.ownerColor(o.id), values: finished.map((y) => L.teamsOf(y).find((t) => t.ownerId === o.id)?.finalRank ?? null) }));
  return (
    <>
      <PageHead kicker={`${sums.length} owners since ${L.seasons[L.seasons.length - 1]?.year}`} title="Owners" lede="Everyone who has run a team, followed across team names. Regular season and playoffs are counted apart; consolation games don't count as playoff games." />
      <Tiles>
        <Tile label="Current owners" value={current.length} sub={`${sums.length - current.length} former`} />
        <Tile hi label="Most titles" variant="s" value={L.owner(most.ownerId)?.name ?? "—"} sub={`${most.titles.length} · ${most.titles.join(", ")}`} href={`/owners/${most.ownerId}`} />
        {bestPct && <Tile label="Best win %" variant="s" value={L.owner(bestPct.ownerId)?.name ?? "—"} sub={`${winPct(bestPct.reg.w, bestPct.reg.l, bestPct.reg.t)} · at least 3 seasons`} href={`/owners/${bestPct.ownerId}`} />}
      </Tiles>
      <Sec title="All-time table" note="Tap a column to sort. Seasons in progress count for records and points, not for titles or playoffs.">
        <SortTable
          caption="Owners, all-time"
          cols={cols}
          initial="ti"
          minWidth={1280}
          rows={[...sums]
            .sort((a, b) => b.titles.length - a.titles.length || b.finals - a.finals || (b.reg.w - a.reg.w))
            .map((s) => {
              const o = L.owner(s.ownerId)!;
              const h = rank.get(s.ownerId);
              const apPct = s.allPlay.w + s.allPlay.l + s.allPlay.t ? (s.allPlay.w + s.allPlay.t / 2) / (s.allPlay.w + s.allPlay.l + s.allPlay.t) : 0;
              return {
                key: String(s.ownerId),
                values: [o.name, s.seasons.length, s.titles.length, s.finals, s.playoffs, s.reg.w + s.reg.t / 2, s.reg.games ? (s.reg.w + s.reg.t / 2) / s.reg.games : 0, s.post.w, s.reg.pf, s.reg.games ? s.reg.pf / s.reg.games : 0, apPct, s.luckMilli, s.sackos.length, showPts ? (h?.score ?? 0) : (h?.count ?? 0)],
                cells: [
                  <OwnerWho key="o" L={L} ownerId={s.ownerId} sub={`${s.seasons[0]}–${s.seasons[s.seasons.length - 1]}${o.current ? "" : " · former"}`} />,
                  s.seasons.length,
                  s.titles.length || "—",
                  s.finals || "—",
                  `${s.playoffs}/${s.finished}`,
                  record(s.reg.w, s.reg.l, s.reg.t),
                  winPct(s.reg.w, s.reg.l, s.reg.t),
                  record(s.post.w, s.post.l, s.post.t),
                  pts(s.reg.pf),
                  s.reg.games ? pts(Math.round(s.reg.pf / s.reg.games)) : "—",
                  `${(apPct * 100).toFixed(1)}%`,
                  <span key="l" className={s.luckMilli > 0 ? "w" : s.luckMilli < 0 ? "l" : ""}>{milli(s.luckMilli, true)}</span>,
                  s.sackos.length || "—",
                  showPts ? (h ? h.score : 0) : (h?.count ?? 0),
                ],
              };
            })}
        />
        <p className="tnote">Playoffs: seasons with a playoff spot out of finished seasons. All-play %: your record if you&rsquo;d played every team every week. Luck: regular-season wins minus the wins an average schedule gives (positive = lucky).</p>
      </Sec>

      <Sec id="arc" title="Career arcs" note="Where each owner finished every season (ESPN's final rank; 1st is the champion). The three owners with the most titles are picked to start; tap owners below the chart to add or remove them.">
        <div className="panel">
          <LineChart
            label="Final finish by season for each owner"
            xLabels={finished.map((y) => String(y))}
            yFormat="rank"
            invert
            multi
            height={360}
            series={arcs}
            focus={[...sums].sort((x, y) => y.titles.length - x.titles.length).slice(0, 3).map((x) => L.owner(x.ownerId)?.name ?? "")}
          />
        </div>
        <p className="tnote">A gap means the owner didn&rsquo;t have a team that season. League size changed over the years, so last place is a lower number in smaller seasons.</p>
      </Sec>
    </>
  );
}
