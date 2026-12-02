import Link from "next/link";
import { getLeague, type League } from "@/lib/site/model";
import { getPlayers, playerRows, POSITIONS, type PlayerFilter, type PlayerRow, type WeeksFilter } from "@/lib/site/players";
import { plural, pts, signedPts } from "@/lib/site/format";
import { SortTable, Tab, Tabs, TeamPicker } from "@/components/site/client";
import { GotAwayTab, LoyalTab, TradesTab } from "@/components/site/player-insights";
import { EmptyState, PageHead, Sec, Tile, Tiles } from "@/components/site/ui";

import { getDb } from "@/db/client";
import { getSeasonHonours, honourCounts } from "@/lib/hardware/honours-data";

export const dynamic = "force-dynamic";
export const metadata = { title: "Players" };

const WEEKS: { id: WeeksFilter; label: string }[] = [
  { id: "regular", label: "Regular season" },
  { id: "postseason", label: "Postseason" },
  { id: "all", label: "All games" },
];

type Search = { season?: string; pos?: string; owner?: string; weeks?: string; all?: string };

/** Rows sent by default: the table stays quick; "Show all" sends the rest. */
const TOP = 250;

export default async function Players({ searchParams }: { searchParams: Promise<Search> }) {
  const L = await getLeague();
  if (!L.current) return <PageHead title="Players"><EmptyState title="No seasons yet" /></PageHead>;
  const sp = await searchParams;
  const season = L.season(Number(sp.season))?.year;
  const position = (POSITIONS as readonly string[]).includes(sp.pos ?? "") ? sp.pos : undefined;
  const owner = L.owner(Number(sp.owner));
  const weeks: WeeksFilter = WEEKS.some((w) => w.id === sp.weeks) ? (sp.weeks as WeeksFilter) : "regular";
  const f: PlayerFilter = { season, position, ownerId: owner?.id, weeks };
  const D = await getPlayers(L);
  const honours = honourCounts(await getSeasonHonours(await getDb()));
  const rows = playerRows(L, D, f).filter((r) => r.starts > 0 || (r.benchWeeks ?? 0) > 0);

  const showAll = sp.all === "1";
  const href = (change: Partial<Search>) => {
    const q = new URLSearchParams();
    const next: Search = { season: season ? String(season) : undefined, pos: position, owner: owner ? String(owner.id) : undefined, weeks: weeks === "regular" ? undefined : weeks, ...change };
    for (const [k, v] of Object.entries(next)) if (v) q.set(k, v);
    return `/players${q.size ? `?${q}` : ""}`;
  };
  const anyBench = rows.some((r) => r.benchCenti !== null);
  const anyProj = rows.some((r) => r.projectedStarts > 0);
  const scope = `${season ?? "All-time"}${position ? ` ${position}` : ""}${owner ? `, for ${owner.name}` : ""}`;
  const weeksLabel = WEEKS.find((w) => w.id === weeks)!.label.toLowerCase();
  const ownersInScope = season ? L.teamsOf(season).flatMap((t) => (t.ownerId != null ? [{ id: t.ownerId, name: t.ownerName ?? t.name, sub: t.name }] : [])) : L.owners.map((o) => ({ id: o.id, name: o.name, sub: plural(o.seasons.length, "season") }));

  return (
    <>
      <PageHead
        title="Players"
        kicker={`${plural(new Set(D.lines.map((l) => l.playerId)).size, "player")} on league rosters since ${L.seasons[L.seasons.length - 1]?.year}`}
        lede="Every player who has been on a league roster: what they scored for the league's teams, who drafted, added and started them, and their best games. Pick a season, a position or an owner to narrow it down, or see every trade graded, the drops that got away and the most loyal players."
      />

      <Tabs label="Players">
        <Tab id="all" intro="Every NFL player who has been on a league roster, with the points he scored while in a starting lineup. Pick a season, position or owner to narrow it; tap a player for his page." title="Players">
        <div className="stack" style={{ gap: 10, marginBottom: 24 }}>
          <nav className="chips" aria-label="Pick a season">
            <Link href={href({ season: undefined })} aria-current={!season ? "page" : undefined}>All-time</Link>
            {L.seasons.map((s) => <Link key={s.year} href={href({ season: String(s.year) })} aria-current={season === s.year ? "page" : undefined}>{s.year}</Link>)}
          </nav>
          <nav className="chips" aria-label="Pick a position">
            <Link href={href({ pos: undefined })} aria-current={!position ? "page" : undefined}>All positions</Link>
            {POSITIONS.map((p) => <Link key={p} href={href({ pos: p })} aria-current={position === p ? "page" : undefined}>{p}</Link>)}
          </nav>
          <nav className="chips" aria-label="Which games">
            {WEEKS.map((w) => <Link key={w.id} href={href({ weeks: w.id === "regular" ? undefined : w.id })} aria-current={weeks === w.id ? "page" : undefined}>{w.label}</Link>)}
          </nav>
          <TeamPicker label="Played for" teams={[...ownersInScope].sort((a, b) => a.name.localeCompare(b.name))} value={owner?.id} />
        </div>
      {!rows.length ? (
        <div className="sec"><EmptyState title="No players for this choice">Try another season, position or owner.</EmptyState></div>
      ) : (
        <>
          <Leaders L={L} rows={rows} position={position} />
          <Sec title={`${scope} · ${weeksLabel}`} note="Tap a column to sort, or type a name. Tap a player for their full history.">
            <SortTable
              caption={`Players, ${scope}, ${weeksLabel}`}
              search="Find a player"
              long
              initial="pts"
              views={[
                { id: "scoring", label: "Scoring", keys: ["p", "rk", "st", "pts", "avg", "best", "al"] },
                { id: "roster", label: "Rosters", keys: ["p", "own", "dr", "ad", ...(anyBench ? ["bn"] : []), ...(anyProj ? ["vp"] : [])] },
              ]}
              cols={[
                { key: "p", label: "Player", type: "text" },
                { key: "rk", label: "Rank", num: true, firstAsc: true, title: "Rank at their position by started points, for this choice" },
                { key: "st", label: "Starts", num: true },
                { key: "pts", label: "Started pts", num: true, title: "Points scored while in a league team's starting lineup" },
                { key: "avg", label: "Per start", num: true },
                { key: "best", label: "Best game", num: true },
                ...(anyBench ? [{ key: "bn", label: "Bench pts", num: true, title: "Points left on a league bench (2018 on)" }] : []),
                ...(anyProj ? [{ key: "vp", label: "Vs proj.", num: true, title: "Started points minus ESPN's projections for those weeks" }] : []),
                { key: "own", label: "Owners", num: true },
                { key: "dr", label: "Drafted", num: true, title: "Times drafted" },
                { key: "ad", label: "Adds", num: true, title: "Times added from waivers or free agency (2018 on)" },
                { key: "al", label: "All-League", num: true, title: "Career All-League selections (First and Second Team); a star for each Season MVP" },
              ]}
              rows={rows.sort((a, b) => b.startedCenti - a.startedCenti).slice(0, showAll ? undefined : TOP).map((r) => playerRow(L, r, anyBench, anyProj, honours.get(r.playerId)))}
            />
            {rows.length > TOP && (
              <p className="tnote">
                {showAll ? <>All {rows.length.toLocaleString("en-US")} players. <Link href={href({ all: undefined })}>Show the top {TOP}</Link></> : <>The top {TOP} of {rows.length.toLocaleString("en-US")} by started points. <Link href={href({ all: "1" })}>Show all {rows.length.toLocaleString("en-US")}</Link> (slower), or use Search at the top of the page.</>}
              </p>
            )}
          </Sec>
          <Sec title="About these numbers">
            <ul className="rules">
              <li><span><b>Points for the league, not the NFL.</b> Started points are what a player scored in weeks they were in a league team&rsquo;s starting lineup. A great player who sat on benches, or wasn&rsquo;t on a roster, scores less here.</span></li>
              <li><span><b>Verified weeks only.</b> Weeks count once their scores are checked against ESPN. {D.incompleteSides ? `${plural(D.incompleteSides, "team-week")} from 2013 to 2016 are left out because ESPN's history is missing a player from that lineup, so no total includes a number ESPN can't back up.` : ""}</span></li>
              <li><span><b>Bench points start in 2018.</b> Before then ESPN&rsquo;s history kept starters only. Moves (adds, drops, trades) are shown for the seasons where they match ESPN&rsquo;s own counts{D.moveSeasons.length ? ` (${D.moveSeasons[0]} on)` : ""}.</span></li>
              <li><span><b>Postseason</b> means every game after the regular season, consolation games included.</span></li>
            </ul>
          </Sec>
        </>
      )}
        </Tab>
        <Tab id="trades" intro="Every trade, with what each side&rsquo;s players scored for their new team afterwards and who came out ahead." title="Trades"><TradesTab L={L} D={D} /></Tab>
        <Tab id="got-away" intro="Dropped players who went on to score for other league teams the rest of that season." title="Got away"><GotAwayTab L={L} D={D} /></Tab>
        <Tab id="loyal" intro="Players who stayed three or more seasons with the same owner, and what they scored for them." title="Loyal"><LoyalTab L={L} D={D} /></Tab>
      </Tabs>
    </>
  );
}

function playerRow(L: League, r: PlayerRow, anyBench: boolean, anyProj: boolean, h?: { allLeague: number; first: number; mvp: number }) {
  const ownerNames = r.owners.map((o) => L.owner(o)?.name ?? "").filter(Boolean);
  const earliest = r.drafted.length ? Math.min(...r.drafted.map((d) => d.round)) : null;
  const vp = r.projectedStarts ? r.actualWhenProjectedCenti - r.projectedCenti : null;
  return {
    key: String(r.playerId),
    values: [r.info.name, r.rank?.rank ?? null, r.starts, r.startedCenti, r.starts ? r.startedCenti / r.starts : null, r.bestCenti, ...(anyBench ? [r.benchCenti] : []), ...(anyProj ? [vp] : []), r.owners.length, r.drafted.length, r.adds, h ? h.allLeague + h.mvp * 0.5 : 0],
    cells: [
      <span key="p" className="pname">
        <Link href={`/players/${r.playerId}`}><b>{r.info.name}</b></Link>
        <small className="muted">{ownerNames.length > 2 ? `${ownerNames.slice(0, 2).join(", ")} +${ownerNames.length - 2}` : ownerNames.join(", ")}</small>
      </span>,
      r.rank ? `${r.info.position ?? ""}${r.rank.rank}` : "—",
      r.starts || "—",
      r.starts ? pts(r.startedCenti) : "—",
      r.starts ? pts(Math.round(r.startedCenti / r.starts)) : "—",
      r.bestCenti === null ? "—" : pts(r.bestCenti),
      ...(anyBench ? [r.benchCenti === null ? "—" : pts(r.benchCenti)] : []),
      ...(anyProj ? [vp === null ? "—" : <span key="vp" className={vp >= 0 ? "w" : "l"}>{signedPts(vp)}</span>] : []),
      r.owners.length,
      r.drafted.length ? <span key="dr" title={`Earliest: round ${earliest}`}>{r.drafted.length}×</span> : "—",
      r.adds || "—",
      h && (h.allLeague || h.mvp) ? <span key="al" title={`${h.allLeague} All-League (${h.first} First Team)${h.mvp ? `, ${h.mvp} Season MVP` : ""}`}>{h.allLeague ? `${h.allLeague}×` : ""}{h.mvp ? ` ${"★".repeat(h.mvp)}` : ""}</span> : "—",
    ],
  };
}

/** The top scorer at each position (or the top five at the chosen one). */
function Leaders({ L, rows, position }: { L: League; rows: PlayerRow[]; position?: string }) {
  const best = (pos: string, n: number) => rows.filter((r) => r.info.position === pos && r.starts > 0).sort((a, b) => b.startedCenti - a.startedCenti).slice(0, n);
  const tiles = position ? best(position, 5).map((r, i) => ({ label: `${position} #${i + 1}`, r })) : POSITIONS.flatMap((p) => best(p, 1).map((r) => ({ label: `Top ${p}`, r })));
  if (!tiles.length) return null;
  return (
    <Tiles>
      {tiles.map(({ label, r }, i) => (
        <Tile
          key={r.playerId}
          hi={i === 0}
          variant="s"
          label={label}
          value={r.info.name}
          sub={`${pts(r.startedCenti)} started pts · ${plural(r.starts, "start")}${r.owners.length === 1 ? ` · ${L.owner(r.owners[0])?.name ?? ""}` : ""}`}
          href={`/players/${r.playerId}`}
        />
      ))}
    </Tiles>
  );
}
