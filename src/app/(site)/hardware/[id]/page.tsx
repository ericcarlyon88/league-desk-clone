import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@/db/client";
import { asTier, pointsLabel, publicDescription } from "@/lib/hardware";
import { BannerRafters } from "@/components/hardware/BannerRafters";
import { bannerFor, isBannerAward } from "@/lib/hardware/banners";
import { loadHoldings } from "@/lib/hardware/holdings";
import { shelfOf } from "@/lib/hardware/shelf";
import { getHardwareStyle, getShowHardwarePoints } from "@/lib/settings";
import { getLeague } from "@/lib/site/model";
import { TIER_LABEL } from "@/components/hardware/hardware-art";
import { isCompact } from "@/components/hardware/hardware-styles";
import { HardwareMark } from "@/components/hardware/HardwareMark";
import { SortTable } from "@/components/site/client";
import { EmptyState, OwnerWho, PageHead, Sec, TeamWho, Tile, Tiles } from "@/components/site/ui";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, { awards }] = await Promise.all([params, loadHoldings(await getDb())]);
  return { title: awards.find((a) => a.id === id)?.name ?? "Award" };
}

export default async function AwardPage({ params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  const db = await getDb();
  const L = await getLeague();
  const [style, showPts, { awards, holdings }] = await Promise.all([getHardwareStyle(db), getShowHardwarePoints(db), loadHoldings(db)]);
  const a = awards.find((x) => x.id === id);
  if (!a || a.status === "archived") notFound();
  const tier = asTier(a.tier);
  const hs = holdings.filter((h) => h.awardId === id).sort((x, y) => y.season - x.season || (y.week ?? 0) - (x.week ?? 0));
  const per = new Map<number, typeof hs>();
  for (const h of hs) if (h.ownerId != null) per.set(h.ownerId, [...(per.get(h.ownerId) ?? []), h]);
  const board = [...per.entries()].sort((x, y) => y[1].length - x[1].length || Math.min(...x[1].map((h) => h.season)) - Math.min(...y[1].map((h) => h.season)));
  const visible = awards.filter((x) => x.status !== "archived");
  const i = visible.findIndex((x) => x.id === id);
  const prev = visible[i - 1], next = visible[i + 1];
  const ladder = a.steps?.length ? a.steps : null;
  const big = isCompact(style) ? 170 : 180;
  const desc = publicDescription(a.description);

  return (
    <>
      <PageHead crumbs={[{ href: "/hardware", label: "Hardware" }, { href: `/hardware/${id}`, label: a.name }]} kicker={`${TIER_LABEL[tier]} · ${shelfOf(a)} · ${a.cadence}`} title={a.name} />
      <div className="cols c12 sec" style={{ marginTop: 24, alignItems: "start" }}>
        <figure className={`panel edge tc-${tier}`} style={{ margin: 0, display: "grid", justifyItems: "center", gap: 12, padding: 22 }}>
          <HardwareMark style={style} award={{ id, name: a.name, tier, pts: showPts ? pointsLabel(a.points) : "" }} step={ladder ? "gold" : null} state={a.status === "disabled" ? "paused" : hs.length ? "earned" : "locked"} width={big} banner={isBannerAward(id) && hs[0] ? bannerFor(L, hs[0], holdings) : null} />
          <figcaption className="tags" style={{ justifyContent: "center" }}>
            <span className="tag" style={{ borderColor: `var(--t-${tier})`, color: `var(--t-${tier})` }}>{TIER_LABEL[tier]}</span>
            {a.status === "disabled" && <span className="tag">Paused: no new grants</span>}
            {!hs.length && <span className="tag">Not won yet</span>}
          </figcaption>
        </figure>
        <div>
          <p style={{ fontSize: 19, lineHeight: 1.55, maxWidth: "60ch" }}>{desc}</p>
          {showPts && (
            <p className="mono" style={{ marginTop: 12 }}>
              {ladder ? ladder.map((s) => `${s.label} ${pointsLabel(s.points)}`).join(" · ") : a.points ? `${pointsLabel(a.points)}${id === "landlord" ? " per rival" : ""}` : "No points: an honour only"}
            </p>
          )}
          <Tiles>
            <Tile label="Times won" value={hs.length} />
            <Tile label="Owners" value={per.size} />
            <Tile label="First" value={hs.length ? Math.min(...hs.map((h) => h.season)) : "—"} />
            <Tile label="Latest" value={hs.length ? Math.max(...hs.map((h) => h.season)) : "—"} />
          </Tiles>
          {ladder && (
            <div className="shelf" style={{ "--w": "104px", marginTop: 22 } as React.CSSProperties}>
              {ladder.map((s) => {
                const n = hs.filter((h) => h.step === s.step).length;
                return (
                  <figure key={s.step} className="hw">
                    <HardwareMark style={style} award={{ id, name: a.name, tier, pts: showPts ? pointsLabel(s.points) : "" }} step={s.step} state={n ? "earned" : "locked"} width={isCompact(style) ? 90 : 96} animate={false} />
                    <figcaption><b>{s.label}</b><span>{n ? `${n} reached it` : "Nobody yet"}</span></figcaption>
                  </figure>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {isBannerAward(id) && hs.length > 0 && (
        <Sec id="rafters" title={`Every banner (${hs.length})`} note="Newest first. Each one carries that season's team, record and seed, and a star for every title of its kind the owner had won by then.">
          <BannerRafters banners={hs.flatMap((h) => { const b = bannerFor(L, h, holdings); return b ? [{ key: `${h.season}-${h.clubId}`, banner: b }] : []; })} width={150} />
        </Sec>
      )}

      <Sec title="Who holds it">
        {board.length ? (
          <div className="tbl">
            <table style={{ "--tmin": "520px" } as React.CSSProperties}>
              <thead><tr><th className="num">#</th><th>Owner</th><th className="num">Times</th><th>Seasons</th></tr></thead>
              <tbody>
                {board.map(([o, list], k) => (
                  <tr key={o}>
                    <td className="rk">{k + 1}</td>
                    <td><OwnerWho L={L} ownerId={o} sub={L.owner(o)?.current ? undefined : "former owner"} /></td>
                    <td className="num">{list.length}</td>
                    <td className="mono" style={{ fontSize: 13 }}>{[...new Set(list.map((h) => h.season))].sort().join(", ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState title="Nobody has won this yet">{a.status === "disabled" ? "This award is paused, so it can't be won right now." : "It will appear here the first time the rule is met in a verified week."}</EmptyState>
        )}
      </Sec>

      {hs.length > 0 && (
        <Sec title={`Every time (${hs.length})`} note="Newest first. Tap a column to sort.">
          <SortTable
            caption={`Every ${a.name}`}
            initial="when"
            long={hs.length > 20}
            minWidth={760}
            cols={[
              { key: "when", label: "When", num: true },
              { key: "who", label: "Team", type: "text" },
              { key: "why", label: "Why", sortable: false },
            ]}
            rows={hs.map((h) => ({
              key: String(h.id),
              values: [h.season * 100 + (h.week ?? 0), L.team(h.season, h.clubId)?.name ?? "", null],
              cells: [
                <Link key="w" href={`/seasons/${h.season}${h.week ? `?week=${h.week}#results` : ""}`} className="nowrap">{h.season}{h.week ? ` wk ${h.week}` : ""}</Link>,
                <TeamWho key="t" L={L} season={h.season} clubId={h.clubId} />,
                <span key="r">{h.step ? <span className="tag" style={{ marginRight: 6 }}>{h.step}</span> : null}{h.reason}</span>,
              ],
            }))}
          />
        </Sec>
      )}

      <nav className="yearnav" aria-label="Other awards" style={{ marginTop: 32 }}>
        {prev && <Link className="btn" href={`/hardware/${prev.id}`}>← {prev.name}</Link>}
        <Link className="btn" href="/hardware">All hardware</Link>
        {next && <Link className="btn" href={`/hardware/${next.id}`}>{next.name} →</Link>}
      </nav>
    </>
  );
}
