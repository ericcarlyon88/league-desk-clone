/** Draft and manager history: draft boards, report cards, ESPN's activity counts, home/away/division splits. */
import Link from "next/link";
import { draftValue } from "@/lib/analytics/draft";
import { splits } from "@/lib/analytics/splits";
import type { League, SeasonInfo } from "@/lib/site/model";
import { finishLabel } from "@/lib/site/derive";
import { ordinal, pts, record } from "@/lib/site/format";
import { SortTable } from "./client";
import { EmptyState, OwnerWho, Sec, TeamWho } from "./ui";

export type Pick = { overallPick: number; round: number; clubId: number; playerId: number; playerName: string; position: string | null; autoDrafted: boolean };
export type Line = { scoringPeriod: number; clubId: number; playerId: number; started: boolean; pointsCenti: number };

/** Clubs with any incomplete lineup in the regular season: their player totals can't be compared. */
function incompleteClubs(L: League, s: SeasonInfo) {
  const out = new Set<number>();
  for (const g of L.gamesOf(s.year)) {
    if (g.isPlayoff || g.matchupPeriod > s.standingsThrough) continue;
    if (g.homeLineupComplete === false) out.add(g.homeClubId);
    if (g.awayLineupComplete === false && g.awayClubId !== null) out.add(g.awayClubId);
  }
  return out;
}

export function DraftTab({ L, s, picks, lines, only }: { L: League; s: SeasonInfo; picks: Pick[]; lines: Line[]; /** One team picked: its row and its draft column only. */ only?: number }) {
  if (!picks.length) return <EmptyState title={`No draft on file for ${s.year}`}>ESPN&rsquo;s history has no draft for this season.</EmptyState>;
  const bad = incompleteClubs(L, s);
  const values = new Map(draftValue(picks, lines, s.standingsThrough, bad).map((v) => [v.overallPick, v]));
  const rounds = [...new Set(picks.map((p) => p.round))].sort((a, b) => a - b);
  const order = picks.filter((p) => p.round === 1).sort((a, b) => a.overallPick - b.overallPick).map((p) => p.clubId).filter((c) => only === undefined || c === only);
  const autos = picks.filter((p) => p.autoDrafted).length;
  // Report card: drafted players' started points per team, and ESPN's draft-day projection vs where the team stands.
  const teams = L.teamsOf(s.year);
  const tot = new Map<number, number | null>(teams.map((t) => [t.clubId, bad.has(t.clubId) ? null : 0]));
  for (const p of picks) {
    const v = values.get(p.overallPick)?.startedPointsCenti;
    if (v != null && tot.get(p.clubId) !== null) tot.set(p.clubId, (tot.get(p.clubId) ?? 0) + v);
  }
  const ranked = [...tot.entries()].filter(([, v]) => v !== null).sort((a, b) => b[1]! - a[1]!).map(([c]) => c);
  const anyProj = teams.some((t) => t.espnExtras?.draftProjectedRank);
  return (
    <>
      <h3 className="subhead" style={{ marginTop: 0 }}>Report card</h3>
      <SortTable
        caption={`${s.year} draft report card`}
        only={only === undefined ? undefined : String(only)}
        initial="pts"
        minWidth={anyProj ? 820 : 640}
        cols={[
          { key: "t", label: "Team", type: "text" },
          { key: "pts", label: "Drafted pts started", num: true, title: "Regular-season points drafted players scored while starting for this team" },
          { key: "rk", label: "Rank", num: true, firstAsc: true },
          { key: "auto", label: "Autodrafted", num: true, firstAsc: true },
          ...(anyProj ? [{ key: "proj", label: "ESPN draft-day rank", num: true, firstAsc: true }, { key: "fin", label: s.complete ? "Finish" : "Now", num: true, firstAsc: true }, { key: "vs", label: "Vs projection", num: true, title: "Places better (+) or worse (−) than ESPN projected on draft day" }] : []),
        ]}
        rows={[...teams].sort((a, b) => (tot.get(b.clubId) ?? -1) - (tot.get(a.clubId) ?? -1)).map((t) => {
          const v = tot.get(t.clubId) ?? null;
          const rk = v === null ? null : ranked.indexOf(t.clubId) + 1;
          const a = picks.filter((p) => p.clubId === t.clubId && p.autoDrafted).length;
          const proj = t.espnExtras?.draftProjectedRank ?? null;
          const now = s.complete ? t.finalRank : t.playoffSeed;
          const vs = proj && now ? proj - now : null;
          return {
            key: String(t.clubId),
            values: [t.name, v, rk, a, ...(anyProj ? [proj, now, vs] : [])],
            cells: [
              <TeamWho key="t" L={L} season={s.year} clubId={t.clubId} />,
              v === null ? <span key="p" className="inc">Lineup incomplete</span> : pts(v),
              rk ?? "—",
              a || "—",
              ...(anyProj ? [proj ? ordinal(proj) : "—", now ? ordinal(now) : "—", vs === null ? "—" : <span key="vs" className={vs > 0 ? "w" : vs < 0 ? "l" : ""}>{vs > 0 ? `+${vs}` : vs < 0 ? `−${-vs}` : "0"}</span>] : []),
            ],
          };
        })}
      />
      <p className="tnote">
        Drafted pts started: regular-season points scored by a team&rsquo;s draft picks in weeks they started for that team{s.complete ? "" : `, through week ${s.standingsThrough}`}. Teams with an incomplete lineup in any week are left out.
        {anyProj ? ` ESPN draft-day rank is ESPN's own projection on draft day; ${s.complete ? "finish is ESPN's final rank" : "now is the current seed"}.` : ""}
        {autos ? ` ${autos} picks were made by ESPN's autodraft.` : ""}
      </p>

      <h3 className="subhead">Draft board</h3>
      <div className="tbl" tabIndex={0} role="region" aria-label={`${s.year} draft board`}>
        <table style={{ "--tmin": `${only === undefined ? 110 + order.length * 130 : 320}px` } as React.CSSProperties}>
          <thead>
            <tr>
              <th className="num">Rd</th>
              {order.map((c) => <th key={c} style={{ whiteSpace: "normal" }}>{L.team(s.year, c)?.name}</th>)}
            </tr>
          </thead>
          <tbody>
            {rounds.map((r) => (
              <tr key={r}>
                <td className="rk">{r}</td>
                {order.map((c) => {
                  const p = picks.find((x) => x.round === r && x.clubId === c);
                  const v = p ? values.get(p.overallPick) : undefined;
                  return (
                    <td key={c} style={{ fontSize: 13, verticalAlign: "top" }}>
                      {p ? (
                        <>
                          <b style={{ display: "block" }}>{p.playerName}</b>
                          <span className="muted mono" style={{ fontSize: 12 }}>
                            {p.position} · #{p.overallPick}{v?.startedPointsCenti != null ? ` · ${pts(v.startedPointsCenti)}` : ""}
                          </span>
                          {p.autoDrafted && <span className="tag" title="Picked by ESPN's autodraft" style={{ marginLeft: 4 }}>A</span>}
                        </>
                      ) : <span className="muted">—</span>}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="tnote">Columns in first-round order. Under each player: position, overall pick and points scored while starting for the drafting team. &ldquo;A&rdquo;: autodrafted.</p>
    </>
  );
}

export function ManagersTab({ L, s, only }: { L: League; s: SeasonInfo; only?: number }) {
  const onlyKey = only === undefined ? undefined : String(only);
  const teams = L.teamsOf(s.year);
  const sp = new Map(splits(L.gamesOf(s.year), s.standingsThrough, (c) => L.team(s.year, c)?.divisionId).map((x) => [x.clubId, x]));
  const hasCounters = teams.some((t) => t.espnExtras?.counters);
  const r = (x?: { w: number; l: number; t: number }) => (x ? record(x.w, x.l, x.t) : "—");
  const pctOf = (x?: { w: number; l: number; t: number }) => (x && x.w + x.l + x.t ? (x.w + x.t / 2) / (x.w + x.l + x.t) : -1);
  return (
    <>
      {hasCounters ? (
        <>
          <h3 className="subhead" style={{ marginTop: 0 }}>Activity</h3>
          <SortTable
            caption={`${s.year} manager activity`}
            only={onlyKey}
            initial="lm"
            minWidth={800}
            cols={[
              { key: "t", label: "Team", type: "text" },
              { key: "lm", label: "Lineup moves", num: true },
              { key: "ad", label: "Adds", num: true },
              { key: "dr", label: "Drops", num: true },
              { key: "tr", label: "Trades", num: true },
              { key: "ir", label: "IR moves", num: true },
              { key: "fin", label: s.complete ? "Finish" : "Seed", num: true, firstAsc: true },
            ]}
            rows={[...teams].sort((a, b) => (b.espnExtras?.counters?.lineupMoves ?? -1) - (a.espnExtras?.counters?.lineupMoves ?? -1)).map((t) => {
              const c = t.espnExtras?.counters;
              const fin = s.complete ? t.finalRank : t.playoffSeed;
              return {
                key: String(t.clubId),
                values: [t.name, c?.lineupMoves ?? null, c?.acquisitions ?? null, c?.drops ?? null, c?.trades ?? null, c?.irMoves ?? null, fin ?? 99],
                cells: [<TeamWho key="t" L={L} season={s.year} clubId={t.clubId} />, c?.lineupMoves ?? "—", c?.acquisitions ?? "—", c?.drops ?? "—", c?.trades ?? "—", c?.irMoves ?? "—", s.complete ? finishLabel(t, s) : (fin ?? "—")],
              };
            })}
          />
          <p className="tnote">ESPN&rsquo;s own counts for the season. Lineup moves: players moved into the starting lineup. Adds include waiver claims and free agents.</p>
        </>
      ) : (
        <EmptyState title="No activity counts for this season">ESPN&rsquo;s history doesn&rsquo;t include them here.</EmptyState>
      )}
      <h3 className="subhead">Home, away and division</h3>
      <SortTable
        caption={`${s.year} splits`}
        only={onlyKey}
        initial="h"
        minWidth={640}
        cols={[
          { key: "t", label: "Team", type: "text" },
          { key: "h", label: "Home", num: true },
          { key: "a", label: "Away", num: true },
          { key: "d", label: "In division", num: true },
          { key: "o", label: "Outside", num: true },
        ]}
        rows={[...teams].sort((a, b) => pctOf(sp.get(b.clubId)?.home) - pctOf(sp.get(a.clubId)?.home)).map((t) => {
          const x = sp.get(t.clubId);
          return { key: String(t.clubId), values: [t.name, pctOf(x?.home), pctOf(x?.away), pctOf(x?.division), pctOf(x?.outside)], cells: [<TeamWho key="t" L={L} season={s.year} clubId={t.clubId} />, r(x?.home), r(x?.away), r(x?.division), r(x?.outside)] };
        })}
      />
      <p className="tnote">Regular season, from verified games{s.complete ? "" : ` through week ${s.standingsThrough}`}. Home is ESPN&rsquo;s home side; the league has no home bonus.</p>
    </>
  );
}

/** All-time manager history per owner: ESPN's activity counts summed, autodraft picks, career splits. */
export function CareerManagers({ L, autos }: { L: League; autos: Map<number, number> }) {
  const rows = L.owners.map((o) => {
    let lm = 0, ad = 0, tr = 0, seasonsCounted = 0;
    const tot = { home: { w: 0, l: 0, t: 0 }, away: { w: 0, l: 0, t: 0 }, division: { w: 0, l: 0, t: 0 } };
    for (const t of L.teams.filter((x) => x.ownerId === o.id)) {
      const c = t.espnExtras?.counters;
      if (c) { lm += c.lineupMoves; ad += c.acquisitions; tr += c.trades; seasonsCounted++; }
      const s = L.season(t.season)!;
      const x = splits(L.gamesOf(t.season), s.standingsThrough, (cl) => L.team(t.season, cl)?.divisionId).find((y) => y.clubId === t.clubId);
      if (x) for (const k of ["home", "away", "division"] as const) { tot[k].w += x[k].w; tot[k].l += x[k].l; tot[k].t += x[k].t; }
    }
    return { o, lm, ad, tr, seasonsCounted, tot, auto: autos.get(o.id) ?? 0 };
  });
  const pctOf = (x: { w: number; l: number; t: number }) => (x.w + x.l + x.t ? (x.w + x.t / 2) / (x.w + x.l + x.t) : -1);
  return (
    <Sec title="Managers" note="ESPN's own activity counts added up over every season, autodrafted picks, and career home/away/division records from verified games.">
      <SortTable
        caption="Managers, all-time"
        initial="lm"
        minWidth={980}
        cols={[
          { key: "o", label: "Owner", type: "text" },
          { key: "lm", label: "Lineup moves / season", num: true },
          { key: "ad", label: "Adds / season", num: true },
          { key: "tr", label: "Trades", num: true },
          { key: "au", label: "Autodrafted picks", num: true, firstAsc: true },
          { key: "h", label: "Home", num: true },
          { key: "a", label: "Away", num: true },
          { key: "d", label: "In division", num: true },
        ]}
        rows={[...rows].sort((a, b) => (b.seasonsCounted ? b.lm / b.seasonsCounted : -1) - (a.seasonsCounted ? a.lm / a.seasonsCounted : -1)).map((x) => ({
          key: String(x.o.id),
          values: [x.o.name, x.seasonsCounted ? x.lm / x.seasonsCounted : null, x.seasonsCounted ? x.ad / x.seasonsCounted : null, x.tr, x.auto, pctOf(x.tot.home), pctOf(x.tot.away), pctOf(x.tot.division)],
          cells: [
            <OwnerWho key="o" L={L} ownerId={x.o.id} sub={`${x.o.seasons.length} seasons`} />,
            x.seasonsCounted ? (x.lm / x.seasonsCounted).toFixed(1) : "—",
            x.seasonsCounted ? (x.ad / x.seasonsCounted).toFixed(1) : "—",
            x.tr || "—",
            x.auto || "—",
            record(x.tot.home.w, x.tot.home.l, x.tot.home.t),
            record(x.tot.away.w, x.tot.away.l, x.tot.away.t),
            record(x.tot.division.w, x.tot.division.l, x.tot.division.t),
          ],
        }))}
      />
      <p className="tnote">Per-season averages cover the seasons ESPN has counts for. See each season&rsquo;s numbers on <Link href="/stats#managers">Stats › Managers</Link>.</p>
    </Sec>
  );
}
