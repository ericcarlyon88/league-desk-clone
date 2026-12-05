import Link from "next/link";
import { getLeague } from "@/lib/site/model";
import { standings } from "@/lib/site/derive";
import { pct, plural, pts, record } from "@/lib/site/format";
import { ODDS_FROM_WEEK, seasonOdds } from "@/lib/site/odds";
import { byeCount } from "@/lib/analytics/playoff-odds";
import { SortTable } from "@/components/site/client";
import { EmptyState, LineChart, PageHead, Sec, Spark, TeamWho, Tile, Tiles } from "@/components/site/ui";
import { KeyGameCard } from "@/components/site/key-game";
import { OddsAccuracy } from "@/components/site/accuracy";
import { ClinchTag } from "@/components/site/ui";
import { clinchLabel, seasonClinch } from "@/lib/site/clinch";
import { KEY_ANY_MIN, KEY_TOP_MIN, WATCH_MIN } from "@/lib/analytics/key-games";
import type { League } from "@/lib/site/model";
import type { SeasonOdds } from "@/lib/site/odds";
import { Status, Tide } from "@/components/site/moments";
import { PickCards } from "@/components/site/moments-client";
import { TeamLogo } from "@/components/site/TeamLogo";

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
          {s && <p style={{ marginTop: 16 }}><Link className="btn" href={`/seasons/${s.year}?tab=playoffs`}>{s.year} bracket and standings</Link></p>}
        </div>
        <OddsAccuracy L={L} />
      </>
    );
  }
  const rows = standings(L, s.year);
  const clinch = seasonClinch(L);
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

      <Sec id="chances" title="Every team" note={`Each team's chance of making the top ${s.playoffTeams}, by current seed. The dashed line is the playoff cut.`}>
        <ol className="odds-list">
          {rows.map((r, i) => {
            const o = by.get(r.team.clubId)!;
            return (
              <li key={r.team.clubId} className={i === s.playoffTeams - 1 ? "cut" : undefined}>
                <span className="odds-seed">{r.rank}</span>
                <span className="odds-team">
                  <TeamWho L={L} season={s.year} clubId={r.team.clubId} size={28} sub={`${record(r.stats.wins, r.stats.losses, r.stats.ties)}${clinchLabel(clinch.get(r.team.clubId)) ? ` · ${clinchLabel(clinch.get(r.team.clubId))!.text}` : ""}`} />
                </span>
                <span className="pctcell tidecell"><Tide p={o.playoffs} text={pct(o.playoffs, o.inEveryRun || o.outEveryRun)} label="Playoff chance" /></span>
              </li>
            );
          })}
        </ol>
      </Sec>

      <Sec id="bubble-watch" title="Bubble watch" note={`The teams either side of the cut. Pick one to see its chances of a playoff spot${byes ? ", a bye" : ""} and the title.`}>
        <PickCards
          label="Team"
          cards={bubble.map((c) => {
            const r = rows.find((x) => x.team.clubId === c)!;
            const cl = clinchLabel(clinch.get(c));
            return {
              key: String(c),
              head: (
                <span className="who">
                  <TeamLogo L={L} name={r.team.name} size={30} />
                  <span><b>{r.team.name}</b><small>Seed {r.rank} · {record(r.stats.wins, r.stats.losses, r.stats.ties)}{cl ? ` · ${cl.text}` : ""}</small></span>
                </span>
              ),
            };
          })}
          panels={Object.fromEntries(bubble.map((c) => {
            const o = by.get(c)!;
            const r = rows.find((x) => x.team.clubId === c)!;
            const t = odds.trend.get(c) ?? [];
            const delta = t.length > 1 ? Math.round((t[t.length - 1]! - t[t.length - 2]!) * 100) : null;
            const cl = clinchLabel(clinch.get(c));
            return [String(c), (
              <>
                <div className="tides">
                  <div><Tide big p={o.playoffs} text={pct(o.playoffs, o.inEveryRun || o.outEveryRun)} label="Make the playoffs" /><span className="lbl">Make the playoffs</span></div>
                  {byes > 0 && <div><Tide big p={o.bye} text={pct(o.bye)} label={`Top-${byes} bye`} /><span className="lbl">Top-{byes} bye</span></div>}
                  <div><Tide big p={o.title} text={pct(o.title)} label="Win the title" /><span className="lbl">Win the title</span></div>
                </div>
                <p className="tnote">
                  {cl ? <Status kind={cl.tone === "ok" ? "pos" : "neg"}>{cl.text}</Status> : <Status kind={r.rank <= s.playoffTeams ? "pos" : "warn"}>{r.rank <= s.playoffTeams ? "In a playoff spot today" : "Outside the spots today"}</Status>}
                  {delta !== null && <> · {delta === 0 ? "No change" : `${delta > 0 ? "+" : "−"}${Math.abs(delta)} points`} since last week</>}
                </p>
              </>
            )];
          }))}
        />
      </Sec>

      <KeyGames L={L} odds={odds} compact />

      <details className="more-table" id="advanced">
      <summary>Advanced details: what each key game means, bye and title chances, trends, the bubble, how it works</summary>
      <KeyGames L={L} odds={odds} />
      <Sec title="Every team, in detail" note={`Sorted by current seed. Tap a column to sort. Trend: playoff chance after each week from week ${ODDS_FROM_WEEK - 1}.`}>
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
                  <ClinchTag label={clinchLabel(clinch.get(r.team.clubId))} />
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

      <Sec title="The bubble" note="Playoff chance after each week for every team. The teams closest to the line start picked; tap names under the chart to add or remove teams.">
        <div className="panel">
          <LineChart
            label="Playoff chance by week for teams near the playoff line"
            xLabels={xLabels}
            yFormat="pct"
            yDomain={[0, 1]}
            height={300}
            multi
            focus={bubble.map((c) => L.team(s.year, c)?.name ?? String(c))}
            series={rows.map((r) => r.team.clubId).map((c) => ({ name: L.team(s.year, c)?.name ?? String(c), color: L.ownerColor(L.team(s.year, c)?.ownerId), values: odds.trend.get(c) ?? [] }))}
          />
        </div>
      </Sec>

      <Sec title="How it works">
        <ul className="rules">
          <li><span><b>Played-out seasons.</b> Each remaining game is played 20,000 times. A team&rsquo;s weekly score is drawn from its own average and spread this season, pulled toward the league average by four weeks of average games, so a hot start doesn&rsquo;t make anyone a lock.</span></li>
          <li><span><b>League rules, as ESPN seeds them.</b> Each division winner is seeded first; everyone else follows by record, then total points (checked against every past season). {s.playoffTeams} teams make it{byes ? `, seeds 1 to ${byes} get a bye` : ""}, and the bracket is fixed.</span></li>
          <li><span><b>Clinched and Eliminated are proven, not estimated.</b> They hold for every possible result of the remaining games, ties included, with any tie on record going against the team. Checked against the last six weeks of every past season: never wrong.</span></li>
          <li><span><b>&ldquo;In every run&rdquo; is not &ldquo;clinched&rdquo;.</b> It means no simulated run left the team out. A clinch is a promise about every possible result; this is an estimate.</span></li>
          <li><span><b>Verified results only.</b> Chances move only when a week&rsquo;s scores are checked against ESPN, usually Tuesday.</span></li>
          <li><span><b>Tested on every past season.</b> See how often past chances came true, below.</span></li>
        </ul>
      </Sec>

      <OddsAccuracy L={L} />
      </details>
    </>
  );
}

/** The games that move the race most, this coming week only. */
function KeyGames({ L, odds, compact }: { L: League; odds: SeasonOdds; compact?: boolean }) {
  const year = odds.season.year;
  const weeks = [...new Set(odds.keys.map((k) => k.week))].sort((a, b) => a - b);
  const next = weeks[0];
  const flagged = odds.keys.filter((k) => k.level);
  const name = (c: number) => L.team(year, c)?.name ?? "A team";
  return (
    <Sec
      id={compact ? "key-games" : "key-games-detail"}
      title={compact ? "This week's key games" : "Key games, in detail"}
      note={compact ? "The games this week that move the playoff race most. Advanced details below say what each result means." : `The games that move the playoff race most. Swing: how many percentage points of playoff chances change between the two results, added up across the league. ★★★ Key Playoff Game: the week's biggest swing, if at least ${Math.round(KEY_TOP_MIN * 100)}, or any game of ${Math.round(KEY_ANY_MIN * 100)} or more. ★★ Game to Watch: the week's second-biggest swing, if also ${Math.round(WATCH_MIN * 100)} or more.`}
    >
      {!odds.keys.some((k) => k.week === next) ? (
        <EmptyState title="No game left moves the race much">The playoff field is close to settled: no remaining game swings {Math.round(WATCH_MIN * 100)} or more points of playoff chances.</EmptyState>
      ) : (
        weeks.map((w) => {
          const wk = odds.keys.filter((k) => k.week === w);
          const marked = wk.filter((k) => k.level);
          const rest = wk.filter((k) => !k.level);
          if (w !== next) return null;
          return (
            <div key={w}>
              <h3 className="subhead">Week {w}{w === next ? " · next up" : ""}</h3>
              {marked.length ? (
                <div className="grid" style={{ "--min": "min(100%, 440px)" } as React.CSSProperties}>
                  {marked.map((k) => <KeyGameCard key={`${k.homeClubId}-${k.awayClubId}`} L={L} season={year} k={k} compact={compact} />)}
                </div>
              ) : (
                <p className="muted">No game this week moves the race much.</p>
              )}
              {w === next && rest.length > 0 && (
                <p className="tnote">Also in week {w}: {rest.map((k) => `${name(k.homeClubId)} vs ${name(k.awayClubId)} (swing ${Math.round(k.swing * 100)})`).join("; ")}.</p>
              )}
            </div>
          );
        })
      )}
    </Sec>
  );
}
