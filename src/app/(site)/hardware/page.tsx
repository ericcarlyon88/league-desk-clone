import Link from "next/link";
import { getDb } from "@/db/client";
import { loadHoldings, rankings, type Holding, type RankingRow } from "@/lib/hardware/holdings";
import { SHELVES, shelfOf } from "@/lib/hardware/shelf";
import { explorerItems } from "@/lib/hardware/explorer";
import { getHardwareStyle, getShowHardwarePoints } from "@/lib/settings";
import { getLeague, type League } from "@/lib/site/model";
import { TIER_LABEL, TIER_ORDER } from "@/components/hardware/hardware-art";
import { HardwareExplorer } from "@/components/hardware/HardwareExplorer";
import { LockerRoom } from "@/components/hardware/LockerRoom";
import { SeasonHonours } from "@/components/hardware/SeasonHonours";
import { buildLockers } from "@/lib/hardware/lockers";
import { getSeasonHonours } from "@/lib/hardware/honours-data";
import { honoursView } from "@/lib/hardware/honours-view";
import { Tab, Tabs } from "@/components/site/client";
import { EmptyState, OwnerWho, PageHead, Sec, Tile, Tiles } from "@/components/site/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Hardware" };

/** The public catalog: explore every award, see who holds what, and the rankings. */
export default async function Hardware() {
  const db = await getDb();
  const L = await getLeague();
  const [style, showPoints, { awards, holdings }, honours] = await Promise.all([getHardwareStyle(db), getShowHardwarePoints(db), loadHoldings(db), getSeasonHonours(db)]);
  const { lockers, icons } = buildLockers(L, holdings, showPoints);
  const items = explorerItems(awards, holdings, L, showPoints);
  const current = L.current?.year;
  const won = items.filter((i) => i.times > 0);
  const rarest = [...won].sort((a, b) => a.times - b.times || a.order - b.order)[0];
  const by = showPoints ? "score" : "count";
  const all = rankings(holdings, undefined, by);
  const most = [...all].sort((a, b) => b.count - a.count)[0];
  const ownersWithHw = L.owners.filter((o) => holdings.some((h) => h.ownerId === o.id)).sort((a, b) => a.name.localeCompare(b.name));

  return (
    <>
      <PageHead
        kicker={`${items.length} awards · computed from verified ESPN data`}
        title="The Locker Room"
        lede="Every owner's hardware in one place. Each locker shows their banners at the top, title trophies on the shelf and a count of everything else on the door. Open one to see the best of it."
      >
        <div className="yearnav">
          <Link className="btn" href="/trophy-case">Trophy case</Link>
          <Link className="btn" href="/hardware/ledger">Every trophy awarded</Link>
          <Link className="btn" href="#rules">Ground rules</Link>
        </div>
      </PageHead>
      <Tiles>
        <Tile label="Trophies awarded" value={holdings.length.toLocaleString("en-US")} sub={holdings.length ? `${won.length} of ${items.length} awards won at least once` : "Not awarded yet"} href="/hardware/ledger" />
        {most && <Tile hi label="Most decorated" variant="s" value={L.owner(most.ownerId)?.name ?? "—"} sub={`${most.count} trophies`} href={`/owners/${most.ownerId}#cabinet`} />}
        {rarest && <Tile label="Rarest won" variant="s" value={rarest.name} sub={`Won ${rarest.times}×`} href={`/hardware/${rarest.id}`} />}
        {current && <Tile label={`${current} so far`} value={holdings.filter((h) => h.season === current).length} sub="trophies this season" href={`/hardware/ledger?season=${current}`} />}
      </Tiles>

      <Tabs label="Hardware views">
        <Tab id="lockers" title="Lockers">
          {lockers.length ? <LockerRoom lockers={lockers} icons={icons} /> : <EmptyState title="The lockers are empty">Trophies appear when the award rules run on verified seasons.</EmptyState>}
        </Tab>
        <Tab id="honours" title="Season honours">
          <p className="tnote" style={{ marginTop: 0 }}>Each season&rsquo;s best performers. NFL players are credited to the owner who started them (regular season, complete lineups only). How they&rsquo;re picked is in the <Link href="#rules">ground rules</Link>.</p>
          {honours.length ? <SeasonHonours years={honoursView(L, honours)} /> : <EmptyState title="No season honours yet">They appear once a regular season is verified.</EmptyState>}
        </Tab>
        <Tab id="catalog" title="Catalog">
          <HardwareExplorer
            items={items}
            shelves={[...SHELVES]}
            tiers={TIER_ORDER.filter((t) => items.some((i) => i.tier === t)).map((t) => ({ key: t, label: TIER_LABEL[t] }))}
            owners={ownersWithHw.map((o) => ({ id: o.id, name: o.name }))}
            style={style}
          />
        </Tab>
        <Tab id="room" title="By shelf">
          <TrophyRoom L={L} holdings={holdings} />
        </Tab>
        <Tab id="rankings" title="Player Rankings">
          <Rankings L={L} rows={rankings(holdings, current, by)} title={`This season (${current ?? "—"})`} showPoints={showPoints} />
          <Rankings L={L} rows={all} title="All-time" showPoints={showPoints} />
        </Tab>
      </Tabs>

      <Sec id="rules" title="Ground rules">
        <ul className="rules">
          <li><span><b>Verified seasons only.</b> A season&rsquo;s awards appear only after its scores add up to ESPN&rsquo;s own totals. Lineup awards also need that week&rsquo;s lineups to add up to every game score.</span></li>
          <li><span><b>Computed, never typed.</b> One rule per award, run over the whole history. If a rule can&rsquo;t be worked out exactly from the data (for example, projections before 2018), it gives nothing.</span></li>
          <li><span><b>Incomplete lineups are skipped.</b> Some 2013 to 2016 weeks are missing players in ESPN&rsquo;s history. Lineup awards skip those team-weeks.</span></li>
          <li><span><b>Trophies follow the owner, and they are permanent.</b> A paused award keeps every trophy already won; so does a retired one.</span></li>
          <li><span><b>Ties share.</b> Exact ties to the hundredth give the award to everyone tied.</span></li>
          <li><span><b>Season MVP, by Wins Added</b> (quarterbacks, running backs, receivers and tight ends): every week a player started, swap him for a typical starter at his position that week and measure how much his team&rsquo;s all-play win share drops, against every other score that week. Added up over the regular season. Points that decided games count most; points in blowouts count little. He&rsquo;s credited to the owner he added the most wins for. The best defence gets a note, not the award.</span></li>
          <li><span><b>Manager of the Year:</b> the best average rank across record, points scored and all-play record. Ties go to points scored.</span></li>
          <li><span><b>All-League First and Second Teams:</b> by points in weeks started. Each team has 1 QB, 2 RB, 3 WR, 1 TE, 1 FLEX, 1 K and 1 D/ST. FLEX is the most points from the FLEX slot by a back, receiver or tight end not already picked (2018 on, when ESPN records the slot). Each pick is credited to the owner who started him for the most points. On player pages the All-League badge steps up with career selections: 1&ndash;2, 3&ndash;4 with a laurel, 5 or more as an All-League Legend.</span></li>
          <li><span><b>Founder</b> sits above every ranked tier: the original members still playing. It carries no points.</span></li>
          {showPoints && <li><span><b>Hardware Score</b> adds up the points of every award held; each milestone step adds its own points and Waiver Wire awards subtract. Ties break by more Champs Cups, then more Runner-up finishes, then fewer Sackos.</span></li>}
        </ul>
      </Sec>
    </>
  );
}

/** Owners down the side, shelves across: how many trophies each holds on each shelf. */
function TrophyRoom({ L, holdings }: { L: League; holdings: Holding[] }) {
  const rows = L.owners
    .map((o) => {
      const mine = holdings.filter((h) => h.ownerId === o.id);
      const by = new Map<string, number>();
      for (const h of mine) by.set(shelfOf(h.award), (by.get(shelfOf(h.award)) ?? 0) + 1);
      return { o, total: mine.length, by };
    })
    .filter((r) => r.total > 0)
    .sort((a, b) => (b.by.get("Crowns") ?? 0) - (a.by.get("Crowns") ?? 0) || b.total - a.total);
  if (!rows.length) return <EmptyState title="The trophy room is empty">Trophies appear when the award rules run on verified seasons.</EmptyState>;
  const top = Object.fromEntries(SHELVES.map((s) => [s, Math.max(1, ...rows.map((r) => r.by.get(s) ?? 0))]));
  return (
    <>
      <div className="tbl">
        <table style={{ "--tmin": "780px" } as React.CSSProperties}>
          <caption className="sr">Trophies per owner by shelf</caption>
          <thead><tr><th>Owner</th>{SHELVES.map((s) => <th key={s} className="num">{s}</th>)}<th className="num">Total</th></tr></thead>
          <tbody>
            {rows.map(({ o, total, by }) => (
              <tr key={o.id}>
                <td><OwnerWho L={L} ownerId={o.id} sub={`${o.seasons[0]}–${o.seasons[o.seasons.length - 1]}`} /></td>
                {SHELVES.map((s) => {
                  const v = by.get(s) ?? 0;
                  return (
                    <td key={s} className="num" style={{ background: v ? `color-mix(in srgb, var(--gold) ${Math.round((v / top[s]!) * 22)}%, transparent)` : undefined }}>
                      {v ? <Link href={`/hardware/ledger?owner=${o.id}&shelf=${encodeURIComponent(s)}`}>{v}</Link> : <span className="muted">—</span>}
                    </td>
                  );
                })}
                <td className="num"><Link href={`/owners/${o.id}#cabinet`}><b>{total}</b></Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="tnote">Sorted by Crowns, then total. Shading shows who leads each shelf. Tap a number to see those trophies.</p>
    </>
  );
}

function Rankings({ L, rows, title, showPoints }: { L: League; rows: RankingRow[]; title: string; showPoints: boolean }) {
  return (
    <Sec title={title}>
      {rows.length ? (
        <div className="tbl">
          <table style={{ "--tmin": "460px" } as React.CSSProperties}>
            <thead><tr><th className="num">#</th><th>Owner</th><th className="num">Trophies</th><th className="num">Champs Cups</th>{showPoints && <th className="num">Hardware Score</th>}</tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.ownerId}>
                  <td className="rk">{r.rank}</td>
                  <td><OwnerWho L={L} ownerId={r.ownerId} /></td>
                  <td className="num">{r.count}</td>
                  <td className="num">{r.cups || "—"}</td>
                  {showPoints && <td className="num">{r.score}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState title="No rankings yet">Rankings come from real trophies only, so they start once the award rules have run.</EmptyState>
      )}
      <p className="tnote">{showPoints ? "Ranked by Hardware Score" : "Ranked by trophies held"}. Ties break by more Champs Cups, then more Runner-up finishes, then fewer Sackos; still level means a shared rank.</p>
    </Sec>
  );
}
