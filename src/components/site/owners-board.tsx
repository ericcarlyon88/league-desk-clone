/**
 * Records › Owners: everyone who has run a team. A card per owner (the essentials, room to breathe), each owner's
 * finish by season, and the full all-time table for anyone who wants every column.
 */
import Link from "next/link";
import { TeamLogo, latestTeamName } from "@/components/site/TeamLogo";
import type { League } from "@/lib/site/model";
import type { OwnerSummary } from "@/lib/site/owners";
import type { RankingRow } from "@/lib/hardware/holdings";
import { milli, pts, record, winPct } from "@/lib/site/format";
import { SortTable } from "@/components/site/client";
import { Chip, LineChart, OwnerWho, Sec } from "@/components/site/ui";

const span = (ys: number[]) => (ys.length ? (ys[0] === ys[ys.length - 1] ? String(ys[0]) : `${ys[0]}–${ys[ys.length - 1]}`) : "");

function OwnerCard({ L, s, trophies }: { L: League; s: OwnerSummary; trophies: number }) {
  const o = L.owner(s.ownerId)!;
  return (
    <Link className={o.current ? "ocard" : "ocard former"} href={`/owners/${s.ownerId}`} style={{ "--oc": L.ownerColor(s.ownerId) } as React.CSSProperties}>
      <span className="ocard-head">
        {latestTeamName(L, s.ownerId) ? <TeamLogo L={L} name={latestTeamName(L, s.ownerId)!} size={48} /> : <Chip L={L} ownerId={s.ownerId} size={44} />}
        <span>
          <b>{o.name}</b>
          <small>{span(s.seasons)} · {s.seasons.length} {s.seasons.length === 1 ? "season" : "seasons"}{o.current ? "" : " · former"}</small>
        </span>
      </span>
      <span className="ocard-stats">
        <span><b>{s.titles.length || "—"}</b><small>{s.titles.length === 1 ? "Title" : "Titles"}</small></span>
        <span><b>{record(s.reg.w, s.reg.l, s.reg.t)}</b><small>{winPct(s.reg.w, s.reg.l, s.reg.t)} win %</small></span>
        <span><b>{s.playoffs}/{s.finished}</b><small>Playoffs</small></span>
        <span><b>{trophies}</b><small>Trophies</small></span>
      </span>
      {s.titles.length > 0 && <span className="ocard-foot">Champion {s.titles.join(", ")}</span>}
    </Link>
  );
}

export function OwnersBoard({ L, sums, rank, showPts }: { L: League; sums: OwnerSummary[]; rank: Map<number, RankingRow>; showPts: boolean }) {
  const order = [...sums].sort((a, b) => b.titles.length - a.titles.length || b.finals - a.finals || b.reg.w - a.reg.w);
  const current = order.filter((s) => L.owner(s.ownerId)?.current);
  const former = order.filter((s) => !L.owner(s.ownerId)?.current);
  const finished = L.seasons.filter((x) => x.complete).map((x) => x.year).sort((a, b) => a - b);
  const arcs = [...L.owners]
    .filter((o) => o.seasons.some((y) => finished.includes(y)))
    .sort((a, b) => Number(b.current) - Number(a.current) || a.name.localeCompare(b.name))
    .map((o) => ({ name: o.name, color: L.ownerColor(o.id), values: finished.map((y) => L.teamsOf(y).find((t) => t.ownerId === o.id)?.finalRank ?? null) }));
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
  return (
    <>
      <Sec title="Current owners" more={{ href: "/owners/compare", label: "Compare two owners" }} note="Tap an owner for their career page: every season, rivals and hardware.">
        <div className="ocards">{current.map((s) => <OwnerCard key={s.ownerId} L={L} s={s} trophies={rank.get(s.ownerId)?.count ?? 0} />)}</div>
      </Sec>
      {former.length > 0 && (
        <Sec title="Former owners">
          <div className="ocards">{former.map((s) => <OwnerCard key={s.ownerId} L={L} s={s} trophies={rank.get(s.ownerId)?.count ?? 0} />)}</div>
        </Sec>
      )}
      <Sec id="arc" title="Career arcs" note="Where each owner finished every season (1st is the champion). The three owners with the most titles start picked; tap names under the chart to add or remove them.">
        <div className="panel">
          <LineChart
            label="Final finish by season for each owner"
            xLabels={finished.map((y) => String(y))}
            yFormat="rank"
            invert
            multi
            height={360}
            series={arcs}
            focus={order.slice(0, 3).map((x) => L.owner(x.ownerId)?.name ?? "")}
          />
        </div>
      </Sec>
      <details className="more-table">
        <summary>Full all-time table (14 columns)</summary>
        <SortTable
          caption="Owners, all-time"
          cols={cols}
          initial="ti"
          views={[
            { id: "results", label: "Results", keys: ["o", "s", "ti", "fi", "po", "wl", "pct", "pw", "sk"] },
            { id: "scoring", label: "Scoring", keys: ["o", "pf", "ppg", "ap", "lk", "hw"] },
          ]}
          rows={order.map((s) => {
            const o = L.owner(s.ownerId)!;
            const h = rank.get(s.ownerId);
            const apPct = s.allPlay.w + s.allPlay.l + s.allPlay.t ? (s.allPlay.w + s.allPlay.t / 2) / (s.allPlay.w + s.allPlay.l + s.allPlay.t) : 0;
            return {
              key: String(s.ownerId),
              values: [o.name, s.seasons.length, s.titles.length, s.finals, s.playoffs, s.reg.w + s.reg.t / 2, s.reg.games ? (s.reg.w + s.reg.t / 2) / s.reg.games : 0, s.post.w, s.reg.pf, s.reg.games ? s.reg.pf / s.reg.games : 0, apPct, s.luckMilli, s.sackos.length, showPts ? (h?.score ?? 0) : (h?.count ?? 0)],
              cells: [
                <OwnerWho key="o" L={L} ownerId={s.ownerId} sub={`${span(s.seasons)}${o.current ? "" : " · former"}`} />,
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
      </details>
    </>
  );
}
