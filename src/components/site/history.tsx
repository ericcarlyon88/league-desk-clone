/** Draft and manager history: draft boards, report cards, ESPN's activity counts, home/away/division splits. */
import { Fact, RankList } from "@/components/site/stat-viz";
import Link from "next/link";
import { TeamLogo, latestTeamName } from "@/components/site/TeamLogo";
import { draftValue } from "@/lib/analytics/draft";
import { splits } from "@/lib/analytics/splits";
import type { League, SeasonInfo } from "@/lib/site/model";
import { finishLabel } from "@/lib/site/derive";
import { ordinal, pts, record } from "@/lib/site/format";
import { SortTable } from "./client";
import { Chip, EmptyState, OwnerWho, Sec, TeamWho } from "./ui";
import { incompleteClubs } from "@/lib/data/lineup-status";

export type Pick = { overallPick: number; round: number; clubId: number; playerId: number; playerName: string; position: string | null; autoDrafted: boolean };
export type Line = { scoringPeriod: number; clubId: number; playerId: number; started: boolean; pointsCenti: number };

/** Clubs with any incomplete lineup in the regular season: their player totals can't be compared. */
function regularGapClubs(L: League, s: SeasonInfo) {
  return incompleteClubs(L.gamesOf(s.year).filter((g) => !g.isPlayoff && g.matchupPeriod <= s.standingsThrough));
}

export function DraftTab({ L, s, picks, lines, only }: { L: League; s: SeasonInfo; picks: Pick[]; lines: Line[]; /** One team picked: its row and its draft column only. */ only?: number }) {
  if (!picks.length) return <EmptyState title={`No draft on file for ${s.year}`}>ESPN&rsquo;s history has no draft for this season.</EmptyState>;
  const bad = regularGapClubs(L, s);
  const values = new Map(draftValue(picks, lines, s.standingsThrough, bad).map((v) => [v.overallPick, v]));
  const rounds = [...new Set(picks.map((p) => p.round))].sort((a, b) => a - b);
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
      <h3 className="subhead">Report card</h3>
      <RankList
        label={`${s.year} draft report card`}
        me={only === undefined ? undefined : String(only)}
        min={ranked.length ? Math.max(0, (tot.get(ranked[ranked.length - 1]!) ?? 0) * 0.9) : 0}
        rows={ranked.map((c) => {
          const t = L.team(s.year, c)!;
          const v = tot.get(c)!;
          const a = picks.filter((p) => p.clubId === c && p.autoDrafted).length;
          const proj = t.espnExtras?.draftProjectedRank ?? null;
          const now = s.complete ? t.finalRank : t.playoffSeed;
          const vs = proj && now ? proj - now : null;
          return {
            key: String(c),
            who: <TeamWho L={L} season={s.year} clubId={c} size={28} />,
            value: v,
            text: pts(v),
            sub: "drafted pts started",
            facts: (
              <>
                {anyProj && <Fact k="ESPN draft day">{proj ? ordinal(proj) : "—"}</Fact>}
                {anyProj && <Fact k={s.complete ? "Finish" : "Now"}>{now ? ordinal(now) : "—"}</Fact>}
                {anyProj && vs !== null && <Fact k="Vs proj." tone={vs > 0 ? "w" : vs < 0 ? "l" : undefined}>{vs > 0 ? `+${vs}` : vs < 0 ? `−${-vs}` : "0"}</Fact>}
                {a > 0 && <Fact k="Autodrafted">{a}</Fact>}
              </>
            ),
          };
        })}
      />
      {teams.some((t) => tot.get(t.clubId) === null) && (
        <p className="tnote">
          <span className="inc">Lineup incomplete</span>{" "}
          {teams.filter((t) => tot.get(t.clubId) === null).map((t) => t.name).join(", ")}: not ranked, because a week of their lineup is missing from ESPN&rsquo;s history.
        </p>
      )}
      <p className="tnote">
        Drafted pts started: regular-season points scored by a team&rsquo;s draft picks in weeks they started for that team{s.complete ? "" : `, through week ${s.standingsThrough}`}. Teams with an incomplete lineup in any week are left out.
        {anyProj ? ` ESPN draft-day rank is ESPN's own projection on draft day; ${s.complete ? "finish is ESPN's final rank" : "now is the current seed"}.` : ""}
        {autos ? ` ${autos} picks were made by ESPN's autodraft.` : ""}
      </p>

      <h3 className="subhead">Draft board</h3>
      {/* Round by round, the picks wrapping to the width there is: no sideways scrolling at any size. */}
      <div className="draft-rounds">
        {rounds.map((r) => (
          <section key={r} aria-label={`Round ${r}`}>
            <h4>Round {r}</h4>
            <ol className="draft-picks">
              {picks
                .filter((p) => p.round === r && (only === undefined || p.clubId === only))
                .sort((x, y) => x.overallPick - y.overallPick)
                .map((p) => {
                  const v = values.get(p.overallPick);
                  const t = L.team(s.year, p.clubId);
                  return (
                    <li key={p.overallPick}>
                      <span className="pk mono">#{p.overallPick}</span>
                      {t ? <TeamLogo L={L} name={t.name} size={26} /> : <Chip L={L} ownerId={null} size={26} />}
                      <span className="pl">
                        <b>{p.playerName}</b>
                        <small className="muted">{p.position} · {t?.name}{v?.startedPointsCenti != null ? ` · ${pts(v.startedPointsCenti)}` : ""}</small>
                      </span>
                      {p.autoDrafted && <span className="tag" title="Picked by ESPN's autodraft">A</span>}
                    </li>
                  );
                })}
            </ol>
          </section>
        ))}
      </div>
      <p className="tnote">Each round in pick order. Under each player: position, the drafting team and points scored while starting for it. &ldquo;A&rdquo;: autodrafted.</p>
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
          <RankList
            label={`${s.year} manager activity`}
            me={onlyKey}
            rows={[...teams].filter((t) => t.espnExtras?.counters).sort((a, b) => (b.espnExtras!.counters!.lineupMoves ?? 0) - (a.espnExtras!.counters!.lineupMoves ?? 0)).map((t) => {
              const c = t.espnExtras!.counters!;
              const fin = s.complete ? finishLabel(t, s) : t.playoffSeed ? `#${t.playoffSeed} seed` : "—";
              return {
                key: String(t.clubId),
                who: <TeamWho L={L} season={s.year} clubId={t.clubId} size={28} />,
                value: c.lineupMoves ?? 0,
                text: c.lineupMoves ?? "—",
                sub: "lineup moves",
                facts: <><Fact k="Adds">{c.acquisitions ?? "—"}</Fact><Fact k="Drops">{c.drops ?? "—"}</Fact><Fact k="Trades">{c.trades ?? "—"}</Fact><Fact k="IR">{c.irMoves ?? "—"}</Fact><Fact k={s.complete ? "Finish" : "Seed"}>{fin}</Fact></>,
              };
            })}
          />
          <p className="tnote">ESPN&rsquo;s own counts for the season. Lineup moves: players moved into the starting lineup. Adds include waiver claims and free agents.</p>
        </>
      ) : (
        <EmptyState title="No activity counts for this season">ESPN&rsquo;s history doesn&rsquo;t include them here.</EmptyState>
      )}
      <h3 className="subhead">Home, away and division</h3>
      <ul className="split-grid" aria-label={`${s.year} home, away and division records`}>
        {[...teams].sort((a, b) => (a.playoffSeed ?? 99) - (b.playoffSeed ?? 99)).map((t) => {
          const x = sp.get(t.clubId);
          const cell = (k: string, v?: { w: number; l: number; t: number }) => {
            const p = pctOf(v);
            return (
              <span className={`split${p < 0 ? "" : p >= 0.6 ? " good" : p <= 0.4 ? " bad" : ""}`}>
                <small>{k}</small>
                <b>{r(v)}</b>
              </span>
            );
          };
          return (
            <li key={t.clubId} className={onlyKey === String(t.clubId) ? "me" : undefined}>
              <TeamWho L={L} season={s.year} clubId={t.clubId} size={28} />
              <div className="splits">{cell("Home", x?.home)}{cell("Away", x?.away)}{cell("Division", x?.division)}{cell("Outside", x?.outside)}</div>
            </li>
          );
        })}
      </ul>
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
      <p className="tnote">Per-season averages cover the seasons ESPN has counts for. See each season&rsquo;s numbers on <Link href="/stats?tab=advanced#managers">Stats › Managers</Link>.</p>
    </Sec>
  );
}
