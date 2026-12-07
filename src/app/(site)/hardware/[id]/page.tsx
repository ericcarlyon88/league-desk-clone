import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@/db/client";
import { asTier, pointsLabel, publicDescription } from "@/lib/hardware";
import { BannerRafters } from "@/components/hardware/BannerRafters";
import { bannerFor, hangingBanners, isBannerAward } from "@/lib/hardware/banners";
import { BANNER_AWARDS } from "@/components/hardware/division-banner";
import { loadHoldings } from "@/lib/data/cached";
import { shelfOf } from "@/lib/hardware/shelf";
import { allPlayerAwards, getSeasonHonours } from "@/lib/hardware/honours-data";
import { recipientOf } from "@/lib/hardware/player-shelf";
import type { PlayerAward } from "@/lib/hardware/player-awards";
import type { League } from "@/lib/site/model";
import { pts } from "@/lib/site/format";
import { bannersOf, getHardwareLook, shownPoints } from "@/lib/hardware/display";
import { getLeague } from "@/lib/site/model";
import { TIER_LABEL } from "@/components/hardware/hardware-art";
import { isCompact } from "@/components/hardware/hardware-styles";
import { HardwareMark } from "@/components/hardware/HardwareMark";
import { SortTable } from "@/components/site/client";
import { EmptyState, OwnerWho, PageHead, Sec, TeamWho, Tile, Tiles } from "@/components/site/ui";

const BANNER_NOTE = {
  division: "One per owner, newest title first: the banner shows that season's team, record and seed, with the owner's earlier titles in this division along the foot and a star for each. Five or more and it moves to its top look.",
  champion: "Newest first. Each one carries that season's team, record and seed, and a star for every title of its kind the owner had won by then.",
  founder: "Newest first. Each one carries that season's team, record and seed, and a star for every title of its kind the owner had won by then.",
};

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, { awards }] = await Promise.all([params, loadHoldings(await getDb())]);
  return { title: awards.find((a) => a.id === id)?.name ?? "Award" };
}

/** "Every time" lists show the newest this many; ?all=1 shows the lot (some awards have been won hundreds of times). */
const NEWEST = 50;

/** The note over an "Every time" list, with a link to the full list when it was cut. */
function everyNote(id: string, total: number, all: boolean) {
  if (all || total <= NEWEST) return "Newest first. Tap a column to sort.";
  return <>Newest {NEWEST} of {total}, newest first. Tap a column to sort these. <Link href={`/hardware/${id}?all=1#every`}>Show all {total}</Link></>;
}

export default async function AwardPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ all?: string }> }) {
  const id = (await params).id;
  const all = (await searchParams).all === "1";
  const db = await getDb();
  const L = await getLeague();
  const [look, { awards, holdings }] = await Promise.all([getHardwareLook(db), loadHoldings(db)]);
  const { style, showPoints: showPts } = look;
  const a = awards.find((x) => x.id === id);
  if (!a || a.status === "archived") notFound();
  const tier = asTier(a.tier);
  // Player-only awards (Finals MVP, Player of the Week, ...) are held by NFL players, worked out with the honours.
  const pw = recipientOf(id) === "player" ? allPlayerAwards(await getSeasonHonours(db)).filter((w) => w.awardId === id).reverse() : null;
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
          <HardwareMark style={style} award={{ id, name: a.name, tier, pts: shownPoints(look, a.points) }} step={ladder ? "gold" : null} state={a.status === "disabled" ? "paused" : (pw ?? hs).length ? "earned" : "locked"} width={big} banner={isBannerAward(id) && hs[0] ? bannerFor(L, hs[0], holdings, look.bannerColors) : null} />
          <figcaption className="tags" style={{ justifyContent: "center" }}>
            <span className="tag" style={{ borderColor: `var(--t-${tier})`, color: `var(--t-${tier})` }}>{TIER_LABEL[tier]}</span>
            {a.status === "disabled" && <span className="tag">Paused: no new grants</span>}
            {pw && <span className="tag">Player award</span>}
            {!(pw ?? hs).length && <span className="tag">Not won yet</span>}
          </figcaption>
        </figure>
        <div>
          <p style={{ fontSize: 19, lineHeight: 1.55, maxWidth: "60ch" }}>{desc}</p>
          {showPts && !pw && (
            <p className="mono" style={{ marginTop: 12 }}>
              {ladder ? ladder.map((s) => `${s.label} ${pointsLabel(s.points)}`).join(" · ") : a.points ? `${pointsLabel(a.points)}${id === "landlord" ? " per rival" : ""}` : "No points: an honour only"}
            </p>
          )}
          {pw ? (
            <Tiles>
              <Tile label="Times won" value={pw.length} />
              <Tile label="Players" value={new Set(pw.map((w) => w.playerId)).size} />
              <Tile label="First" value={pw.length ? Math.min(...pw.map((w) => w.season)) : "—"} />
              <Tile label="Latest" value={pw.length ? Math.max(...pw.map((w) => w.season)) : "—"} />
            </Tiles>
          ) : (
          <Tiles>
            <Tile label="Times won" value={hs.length} />
            <Tile label="Owners" value={per.size} />
            <Tile label="First" value={hs.length ? Math.min(...hs.map((h) => h.season)) : "—"} />
            <Tile label="Latest" value={hs.length ? Math.max(...hs.map((h) => h.season)) : "—"} />
          </Tiles>
          )}
          {ladder && (
            <div className="shelf" style={{ "--w": "104px", marginTop: 22 } as React.CSSProperties}>
              {ladder.map((s) => {
                const n = hs.filter((h) => h.step === s.step).length;
                return (
                  <figure key={s.step} className="hw">
                    <HardwareMark style={style} award={{ id, name: a.name, tier, pts: shownPoints(look, s.points) }} step={s.step} state={n ? "earned" : "locked"} width={isCompact(style) ? 90 : 96} animate={false} />
                    <figcaption><b>{s.label}</b><span>{n ? `${n} reached it` : "Nobody yet"}</span></figcaption>
                  </figure>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {isBannerAward(id) && hs.length > 0 && (
        <Sec id="rafters" title={`Every banner (${hangingBanners(hs).length})`} note={BANNER_NOTE[BANNER_AWARDS[id]?.kind ?? "champion"]}>
          <BannerRafters banners={bannersOf(L, look, hangingBanners(hs), holdings, (h) => `${h.season}-${h.clubId}`)} width={150} />
        </Sec>
      )}

      {pw ? <PlayerHolders L={L} id={id} list={pw} name={a.name} paused={a.status === "disabled"} all={all} /> : <>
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
        <Sec id="every" title={`Every time (${hs.length})`} note={everyNote(id, hs.length, all)}>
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
            rows={(all ? hs : hs.slice(0, NEWEST)).map((h) => ({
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

      </>}

      <nav className="yearnav" aria-label="Other awards" style={{ marginTop: 32 }}>
        {prev && <Link className="btn" href={`/hardware/${prev.id}`}>← {prev.name}</Link>}
        <Link className="btn" href="/hardware">All hardware</Link>
        {next && <Link className="btn" href={`/hardware/${next.id}`}>{next.name} →</Link>}
      </nav>
    </>
  );
}

/** Who holds a player-only award, and every time it was won (newest first). */
function PlayerHolders({ L, id, list, name, paused, all }: { L: League; id: string; list: PlayerAward[]; name: string; paused: boolean; all: boolean }) {
  const per = new Map<number, PlayerAward[]>();
  for (const w of list) per.set(w.playerId, [...(per.get(w.playerId) ?? []), w]);
  const board = [...per.values()].sort((x, y) => y.length - x.length || Math.min(...x.map((w) => w.season)) - Math.min(...y.map((w) => w.season)));
  return (
    <>
      <Sec title="Who holds it" note="A player award: it goes to the NFL player, not to the owner. The team is the one he won it for.">
        {board.length ? (
          <div className="tbl">
            <table style={{ "--tmin": "520px" } as React.CSSProperties}>
              <thead><tr><th className="num">#</th><th>Player</th><th className="num">Times</th><th>Seasons</th></tr></thead>
              <tbody>
                {board.slice(0, 50).map((ws, k) => (
                  <tr key={ws[0]!.playerId}>
                    <td className="rk">{k + 1}</td>
                    <td><Link href={`/players/${ws[0]!.playerId}`}><b>{ws[0]!.name}</b></Link> <span className="muted">{ws[0]!.position}</span></td>
                    <td className="num">{ws.length}</td>
                    <td className="mono" style={{ fontSize: 13 }}>{[...new Set(ws.map((w) => w.season))].sort().join(", ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState title="Nobody has won this yet">{paused ? "This award is paused." : "It will appear here the first time the rule is met in a verified week."}</EmptyState>
        )}
      </Sec>
      {list.length > 0 && (
        <Sec id="every" title={`Every time (${list.length})`} note={everyNote(id, list.length, all)}>
          <SortTable
            caption={`Every ${name}`}
            initial="when"
            long={list.length > 20}
            minWidth={760}
            cols={[
              { key: "when", label: "When", num: true },
              { key: "who", label: "Player", type: "text" },
              { key: "team", label: "Team", type: "text" },
              { key: "pts", label: "Points", num: true },
            ]}
            rows={(all ? list : list.slice(0, NEWEST)).map((w) => ({
              key: `${w.season}-${w.week ?? ""}-${w.playerId}-${w.clubId}`,
              values: [w.season * 100 + (w.week ?? 0), w.name, L.team(w.season, w.clubId)?.name ?? "", w.pts],
              cells: [
                <Link key="w" href={`/seasons/${w.season}${w.week ? `?week=${w.week}#results` : ""}`} className="nowrap">{w.season}{w.week ? ` wk ${w.week}` : ""}</Link>,
                <span key="p"><Link href={`/players/${w.playerId}`}>{w.name}</Link> <span className="muted">{w.position}</span>{w.note && <small style={{ display: "block" }} className="muted">{w.note}</small>}</span>,
                <TeamWho key="t" L={L} season={w.season} clubId={w.clubId} />,
                <span key="n" className="mono">{pts(w.pts)}</span>,
              ],
            }))}
          />
        </Sec>
      )}
    </>
  );
}
