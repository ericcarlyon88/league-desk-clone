import Link from "next/link";
import { getLeague } from "@/lib/site/model";
import { standings } from "@/lib/site/derive";
import { pct, plural, pts, record } from "@/lib/site/format";
import { ODDS_FROM_WEEK, seasonOdds } from "@/lib/site/odds";
import { byeCount } from "@/lib/analytics/playoff-odds";
import { SortTable } from "@/components/site/client";
import { EmptyState, LineChart, PageHead, Sec, Spark, TeamWho, Tile, Tiles } from "@/components/site/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Playoff chances" };

export default async function PlayoffChances() {
  const L = await getLeague();
  const s = L.current;
  const odds = seasonOdds(L);
  if (!s || !odds) {
    const why = !s
      ? "No verified season yet."
      : s.complete || s.standingsThrough >= s.regularWeeks
        ? `The ${s.year} regular season is over, so the playoff field is set. See the bracket on the season page.`
        : `Chances start after week ${ODDS_FROM_WEEK - 1}. Before then there isn't enough scoring to say much. ${s.year} is verified through week ${s.standingsThrough}.`;
    return (
      <>
        <PageHead kicker={s ? `${s.year} season` : undefined} title="Playoff chances" lede="How often each team makes the playoffs when the rest of the season is played out thousands of times." />
        <div className="sec">
          <EmptyState title="No chances to show right now">{why}</EmptyState>
          {s && <p style={{ marginTop: 16 }}><Link className="btn" href={`/seasons/${s.year}#playoffs`}>{s.year} bracket and standings</Link></p>}
        </div>
      </>
    );
  }
  const rows = standings(L, s.year);
  const by = new Map(odds.odds.map((o) => [o.clubId, o]));
  const safe = odds.odds.filter((o) => o.inEveryRun).length;
  const out = odds.odds.filter((o) => o.outEveryRun).length;
  const fav = [...odds.odds].sort((a, b) => b.title - a.title)[0]!;
  const byes = byeCount(s.playoffTeams);
  const xLabels = odds.trendWeeks.map((w) => `Wk ${w}`);
  const bubble = rows.slice(Math.max(0, s.playoffTeams - 3), s.playoffTeams + 3).map((r) => r.team.clubId);

  return (
    <>
      <PageHead
        kicker={`${s.year} · after week ${odds.afterWeek} · ${plural(odds.weeksLeft, "regular-season week")} left`}
        title="Playoff chances"
        lede={`How often each team makes the top ${s.playoffTeams} when the rest of the season is played out 20,000 times. Updated each time a week's scores are verified, from week ${ODDS_FROM_WEEK} to the end of the regular season.`}
      />
      <Tiles>
        <Tile label="Playoff seats" value={s.playoffTeams} sub={byes ? `Seeds 1 to ${byes} get a bye` : "No byes"} />
        <Tile label="In every run" value={safe} sub={safe === 1 ? "team" : "teams"} />
        <Tile label="Out in every run" value={out} sub={out === 1 ? "team" : "teams"} />
        <Tile hi label="Title favourite" variant="s" value={L.team(s.year, fav.clubId)?.name ?? "—"} sub={`${pct(fav.title)} of runs`} />
      </Tiles>

      <Sec title="Every team" note={`Sorted by current seed. Tap a column to sort. Trend: playoff chance after each week from week ${ODDS_FROM_WEEK - 1}.`}>
        <SortTable
          caption={`${s.year} playoff chances`}
          initial="seed"
          dir="asc"
          minWidth={980}
          cutAfter={s.playoffTeams}
          cols={[
            { key: "seed", label: "Seed", num: true, firstAsc: true },
            { key: "team", label: "Team", type: "text" },
            { key: "wl", label: "W-L", num: true },
            { key: "ppg", label: "Model avg", num: true, title: "Weekly score the model expects" },
            { key: "po", label: "Playoffs", num: false },
            ...(byes ? [{ key: "bye", label: `Top-${byes} bye`, num: false }] : []),
            { key: "ti", label: "Title" },
            { key: "tr", label: "Trend", sortable: false },
          ]}
          rows={rows.map((r) => {
            const o = by.get(r.team.clubId)!;
            const t = odds.trend.get(r.team.clubId) ?? [];
            const delta = t.length > 1 ? Math.round((t[t.length - 1]! - t[t.length - 2]!) * 100) : 0;
            const cell = (p: number, certain?: boolean) => (
              <div className="pctcell"><span className="num" style={{ textAlign: "right", fontSize: 14 }}>{pct(p, certain)}</span><div className="bar"><i style={{ width: `${p * 100}%` }} /></div></div>
            );
            return {
              key: String(r.team.clubId),
              values: [r.rank, r.team.name, r.stats.wins + r.stats.ties / 2, o.meanCenti, o.playoffs, ...(byes ? [o.bye] : []), o.title, null],
              cells: [
                <span key="s" style={{ font: "800 22px/1 var(--display)" }}>{r.rank}</span>,
                <div key="t">
                  <TeamWho L={L} season={s.year} clubId={r.team.clubId} />
                  {o.inEveryRun && <span className="tag ok" style={{ marginTop: 6 }}>In every run</span>}
                  {o.outEveryRun && <span className="tag bad" style={{ marginTop: 6 }}>Out in every run</span>}
                </div>,
                record(r.stats.wins, r.stats.losses, r.stats.ties),
                pts(o.meanCenti),
                cell(o.playoffs, o.inEveryRun || o.outEveryRun),
                ...(byes ? [cell(o.bye)] : []),
                cell(o.title),
                <span key="tr" style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                  <Spark values={t} label={`${r.team.name}: playoff chance by week`} />
                  <span className={`mono ${delta > 0 ? "w" : delta < 0 ? "l" : "muted"}`} style={{ fontSize: 12 }}>{delta > 0 ? `+${delta}` : delta < 0 ? `−${-delta}` : "±0"}</span>
                </span>,
              ],
            };
          })}
        />
      </Sec>

      <Sec title="The bubble" note="Playoff chance after each week for the teams closest to the line.">
        <div className="panel">
          <LineChart
            label="Playoff chance by week for teams near the playoff line"
            xLabels={xLabels}
            yFormat={(v) => `${Math.round(v * 100)}%`}
            series={bubble.map((c) => ({ name: L.team(s.year, c)?.name ?? String(c), values: (odds.trend.get(c) ?? []).map((v) => v) }))}
          />
        </div>
      </Sec>

      <Sec title="How it works">
        <ul className="rules">
          <li><span><b>Played-out seasons.</b> Each remaining game is played 20,000 times. A team&rsquo;s weekly score is drawn from its own average and spread this season, pulled toward the league average by four weeks of average games, so a hot start doesn&rsquo;t make anyone a lock.</span></li>
          <li><span><b>League rules.</b> Standings rank by record, then total points (the league&rsquo;s ESPN tiebreak). The top {s.playoffTeams} make it{byes ? `, seeds 1 to ${byes} get a bye` : ""}, and the bracket is fixed.</span></li>
          <li><span><b>&ldquo;In every run&rdquo; is not &ldquo;clinched&rdquo;.</b> It means no simulated run left the team out. A clinch is a promise about every possible result; this is an estimate.</span></li>
          <li><span><b>Verified results only.</b> Chances move only when a week&rsquo;s scores are checked against ESPN, usually Tuesday.</span></li>
        </ul>
      </Sec>
    </>
  );
}
