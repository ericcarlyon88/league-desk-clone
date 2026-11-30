import Link from "next/link";
import { HardwareMark } from "@/components/hardware/HardwareMark";
import { getDb } from "@/db/client";
import { asTier, pointsLabel, type AwardRow } from "@/lib/hardware";
import { loadHoldings, rankings, type Holding, type RankingRow } from "@/lib/hardware/holdings";
import { getHardwareStyle, getShowHardwarePoints } from "@/lib/settings";
import { getLeague, type League } from "@/lib/site/model";
import { Tab, Tabs } from "@/components/site/client";
import { EmptyState, OwnerWho, PageHead, Sec } from "@/components/site/ui";
import type { HardwareStyle } from "@/components/hardware/hardware-art";

export const dynamic = "force-dynamic";
export const metadata = { title: "Hardware" };

const TIER_NAME: Record<string, string> = { dynasty: "Dynasty", allpro: "All-Pro", legendary: "Legendary", contender: "Contender", starter: "Starter", rookie: "Rookie", bench: "Bench", practicesquad: "Practice Squad", waiverwire: "Waiver Wire" };

/** The public catalog: every award that isn't archived, in the admin's chosen look, with who holds it. */
export default async function Hardware() {
  const db = await getDb();
  const L = await getLeague();
  const [style, showPoints, { awards, holdings }] = await Promise.all([getHardwareStyle(db), getShowHardwarePoints(db), loadHoldings(db)]);
  const list = awards.filter((a) => a.status !== "archived");
  const holdersOf = (id: string) => [...new Set(holdings.filter((h) => h.awardId === id && h.ownerId != null).map((h) => h.ownerId!))];
  const won = list.filter((a) => holdersOf(a.id).length > 0);
  const notWon = list.filter((a) => holdersOf(a.id).length === 0);
  const current = L.current?.year;

  return (
    <>
      <PageHead
        kicker={`${list.length} awards · computed from verified ESPN data`}
        title="Hardware"
        lede="Every trophy, honour, gameball and penalty in the league. Each has one exact rule, worked out by code from verified results, and recalculated from the full history whenever new scores arrive. Its tier sets its order and the colour on its left edge."
      />
      <Tabs label="Hardware views">
        <Tab id="catalog" title="All hardware">
          {won.length > 0 && (
            <>
              <h3 className="subhead">Won in this league ({won.length})</h3>
              <AwardGrid awards={won} holdings={holdings} L={L} style={style} showPoints={showPoints} />
            </>
          )}
          {won.length === 0 && <EmptyState title="Nothing awarded yet">The award rules haven&rsquo;t run on the verified seasons yet. Every award below is ready to be won.</EmptyState>}
          {notWon.length > 0 && (
            <details style={{ marginTop: 24 }} open={won.length === 0}>
              <summary className="btn">Not won yet ({notWon.length})</summary>
              <div style={{ marginTop: 16 }}>
                <AwardGrid awards={notWon} holdings={holdings} L={L} style={style} showPoints={showPoints} />
              </div>
            </details>
          )}
        </Tab>
        <Tab id="rankings" title="Player Rankings">
          <Rankings L={L} rows={rankings(holdings, current)} title={`This season (${current ?? "—"})`} showPoints={showPoints} />
          <Rankings L={L} rows={rankings(holdings)} title="All-time" showPoints={showPoints} />
        </Tab>
      </Tabs>

      <Sec id="rules" title="Ground rules">
        <ul className="rules">
          <li><span><b>Verified seasons only.</b> A season&rsquo;s awards appear only after its scores add up to ESPN&rsquo;s own totals. Lineup awards also need that week&rsquo;s lineups to add up to every game score.</span></li>
          <li><span><b>Computed, never typed.</b> One rule per award, run over the whole history. If a rule can&rsquo;t be worked out exactly from the data (for example, projections before 2018), it gives nothing.</span></li>
          <li><span><b>Incomplete lineups are skipped.</b> Some 2013 to 2016 weeks are missing players in ESPN&rsquo;s history. Lineup awards skip those team-weeks; nothing totals player points for them.</span></li>
          <li><span><b>Trophies follow the owner, and they are permanent.</b> A paused award keeps every trophy already won; so does a retired one.</span></li>
          <li><span><b>Ties share.</b> Exact ties to the hundredth give the award to everyone tied.</span></li>
          {showPoints && <li><span><b>Hardware Score</b> adds up the points of every award held; each milestone step adds its own points and Waiver Wire awards subtract. Ties break by more Champs Cups, then more Runner-up finishes, then fewer Sackos.</span></li>}
        </ul>
      </Sec>
    </>
  );
}

function AwardGrid({ awards, holdings, L, style, showPoints }: { awards: AwardRow[]; holdings: Holding[]; L: League; style: HardwareStyle; showPoints: boolean }) {
  return (
    <div className="grid" style={{ "--min": "320px" } as React.CSSProperties}>
      {awards.map((a) => {
        const hs = holdings.filter((h) => h.awardId === a.id);
        const owners = new Map<number, number>();
        for (const h of hs) if (h.ownerId != null) owners.set(h.ownerId, (owners.get(h.ownerId) ?? 0) + 1);
        const top = [...owners.entries()].sort((x, y) => y[1] - x[1]).slice(0, 3);
        return (
          <article key={a.id} id={a.id} className={`panel edge award tc-${a.tier}`}>
            <HardwareMark style={style} award={{ id: a.id, name: a.name, tier: asTier(a.tier), pts: showPoints ? pointsLabel(a.points) : "" }} step={a.steps?.length ? "gold" : null} state={a.status === "disabled" ? "paused" : "earned"} width={style === "cards" ? 76 : 70} animate={false} />
            <div style={{ minWidth: 0 }}>
              <h3>{a.name}</h3>
              <p className="cad">{TIER_NAME[a.tier]} · {a.cadence}</p>
              <p>{a.description.replace(/\s*\((proposed|formerly)[^)]*\)/gi, "")}</p>
              {showPoints && <p className="mono" style={{ fontSize: 13, marginTop: 6 }}>{a.steps?.length ? a.steps.map((s) => `${s.label} ${pointsLabel(s.points)}`).join(" · ") : `${pointsLabel(a.points)}${a.id === "landlord" ? " per rival" : ""}`}</p>}
              <div className="tags">
                {a.status === "disabled" && <span className="tag">Paused</span>}
                {owners.size ? (
                  <span className="tag">{owners.size === 1 ? "1 owner holds it" : `${owners.size} owners hold it`} · {hs.length}×</span>
                ) : (
                  <span className="tag">Not won yet</span>
                )}
                {top.map(([o, n]) => <Link key={o} className="tag" href={`/owners/${o}`}>{L.owner(o)?.name}{n > 1 ? ` ×${n}` : ""}</Link>)}
              </div>
            </div>
          </article>
        );
      })}
    </div>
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
      <p className="tnote">{showPoints ? "Ranked by Hardware Score" : "Ranked by the league's Hardware Score, which the league keeps private"}. Ties break by more Champs Cups, then more Runner-up finishes, then fewer Sackos; still level means a shared rank.</p>
    </Sec>
  );
}
