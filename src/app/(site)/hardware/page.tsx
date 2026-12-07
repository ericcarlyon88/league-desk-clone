import Link from "next/link";
import { trophyPlural } from "@/lib/hardware/league-names";
import { PageTabs } from "@/components/site/page-tabs";
import { isActiveTeamName, latestTeamName, logoSrc } from "@/components/site/TeamLogo";
import { getDb } from "@/db/client";
import { rankings, type Holding, type RankingRow } from "@/lib/hardware/holdings";
import { loadHoldings } from "@/lib/data/cached";
import { CATALOG_SHELVES, SHELVES, shelfOf } from "@/lib/hardware/shelf";
import { explorerItems } from "@/lib/hardware/explorer";
import { getHardwareLook } from "@/lib/hardware/display";
import { getLeague, type League } from "@/lib/site/model";
import { TIER_LABEL, TIER_ORDER } from "@/components/hardware/hardware-art";
import { HardwareExplorer } from "@/components/hardware/HardwareExplorer";
import { LockerRoom } from "@/components/hardware/LockerRoom";
import { SeasonHonours } from "@/components/hardware/SeasonHonours";
import { buildLockers } from "@/lib/hardware/lockers";
import { powerRankings } from "@/lib/site/power";
import { PowerExplainer, PowerTable } from "@/components/site/power-table";
import { allPlayerAwards, getSeasonHonours } from "@/lib/hardware/honours-data";
import { honoursView } from "@/lib/hardware/honours-view";
import { Tab } from "@/components/site/client";
import { EmptyState, OwnerWho, PageHead, Sec, Tile, Tiles } from "@/components/site/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Hardware" };

/** The public catalog: explore every award, see who holds what, and the rankings. */
export default async function Hardware({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const db = await getDb();
  const L = await getLeague();
  const [look, { awards, holdings }, honours] = await Promise.all([getHardwareLook(db), loadHoldings(db), getSeasonHonours(db)]);
  const { style, showPoints } = look;
  const built = buildLockers(L, holdings, showPoints, look.bannerColors);
  // Each locker's plate carries the owner's latest team logo (INACTIVE for former owners' old names).
  // Only the first (open) locker comes complete; the others' rafters and full lists load when opened
  // (/api/lockers/<id>). Award art is sent for what shows without opening anything.
  const lockers = built.lockers.map((o, i) => {
    const team = latestTeamName(L, o.id);
    const x = i === 0 ? o : { ...o, banners: [], groups: [], full: false };
    return team ? { ...x, team, logo: logoSrc(team, { inactive: !isActiveTeamName(L, team) }) } : x;
  });
  const shown = new Set(lockers.flatMap((o) => [...o.cups.map((c) => c.id), ...o.highlights.map((h) => h.id), ...o.groups.flatMap((g) => g.items.map((x) => x.id))]));
  const icons = Object.fromEntries(Object.entries(built.icons).filter(([id]) => shown.has(id)));
  const power = L.current ? powerRankings(L.gamesOf(L.current.year), L.current.standingsThrough) : [];
  const items = explorerItems(awards, holdings, L, showPoints, allPlayerAwards(honours));
  const current = L.current?.year;
  // Owner trophies only: player hardware isn't in the grants count.
  const ownerItems = items.filter((i) => i.holderKind === "owner");
  const won = ownerItems.filter((i) => i.times > 0);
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
          <Link className="btn" href="/league#rules">Ground rules</Link>
        </div>
      </PageHead>
      <Tiles>
        <Tile label="Trophies awarded" value={holdings.length.toLocaleString("en-US")} sub={holdings.length ? `${won.length} of ${ownerItems.length} owner awards won at least once` : "Not awarded yet"} href="/hardware/ledger" />
        {most && <Tile hi label="Most decorated" variant="s" value={L.owner(most.ownerId)?.name ?? "—"} sub={`${most.count} trophies`} href={`/owners/${most.ownerId}#cabinet`} />}
        {rarest && <Tile label="Rarest won" variant="s" value={rarest.name} sub={`Won ${rarest.times}×`} href={`/hardware/${rarest.id}`} />}
        {current && <Tile label={`${current} so far`} value={holdings.filter((h) => h.season === current).length} sub="trophies this season" href={`/hardware/ledger?season=${current}`} />}
      </Tiles>

      <PageTabs label="Hardware views" tab={tab}>
        <Tab id="lockers" intro="One locker per owner. Banners hang at the top, title trophies sit on the shelf, and the door counts everything else. Tap a locker to open it: its 8 best pieces show first." title="Lockers">
          {lockers.length ? <LockerRoom lockers={lockers} icons={icons} /> : <EmptyState title="The lockers are empty">Trophies appear when the award rules run on verified seasons.</EmptyState>}
        </Tab>
        <Tab id="honours" intro="Each season&rsquo;s best: the Season MVP, Manager of the Year and the All-League First and Second Teams. Pick a season; the current one shows the races so far." title="Season honours">
          <p className="tnote" style={{ marginTop: 0 }}>Each season&rsquo;s best performers. NFL players are credited to the owner who started them (regular season, complete lineups only). How they&rsquo;re picked is on <Link href="/league#honours">League info</Link>.</p>
          {honours.length ? <SeasonHonours years={honoursView(L, honours)} /> : <EmptyState title="No season honours yet">They appear once a regular season is verified.</EmptyState>}
        </Tab>
        <Tab id="catalog" intro="Every award the league gives, with the rule that earns it and who has won it. Tap an award for its page." title="Catalog">
          <HardwareExplorer
            items={items}
            shelves={CATALOG_SHELVES}
            tiers={TIER_ORDER.filter((t) => items.some((i) => i.tier === t)).map((t) => ({ key: t, label: TIER_LABEL[t] }))}
            owners={ownersWithHw.map((o) => ({ id: o.id, name: o.name }))}
            style={style}
          />
        </Tab>
        <Tab id="rankings" intro="Power Rankings: how strong each team is right now, from a formula explained below. Trophy rankings and the by-shelf count are folded underneath." title="Rankings">
          {power.length > 0 && L.current && (
            <Sec id="power" title={`${L.current.year} Power Rankings`} note={`Through week ${L.current.standingsThrough}.`}>
              <PowerExplainer />
              <PowerTable L={L} year={L.current.year} rows={power} through={L.current.standingsThrough} />
            </Sec>
          )}
          <details className="more-table">
            <summary>Trophy rankings, all-time</summary>
            <Rankings L={L} rows={all} title="Trophy rankings, all-time" showPoints={showPoints} />
          </details>
          <details className="more-table">
            <summary>Trophies by shelf</summary>
            <p className="tnote">How many trophies each owner holds on each shelf of the cabinet. The darker the cell, the closer that owner is to the most on that shelf.</p>
            <TrophyRoom L={L} holdings={holdings} />
          </details>
        </Tab>
      </PageTabs>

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
            <thead><tr><th className="num">#</th><th>Owner</th><th className="num">Trophies</th><th className="num">{trophyPlural()}</th>{showPoints && <th className="num">Hardware Score</th>}</tr></thead>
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
      <p className="tnote">{showPoints ? "Ranked by Hardware Score" : "Ranked by trophies held"}. Ties break by more {trophyPlural()}, then more Runner-up finishes, then fewer Sackos; still level means a shared rank.</p>
    </Sec>
  );
}
