import Link from "next/link";
import { getDb } from "@/db/client";
import { asTier, pointsLabel } from "@/lib/hardware";
import { loadHoldings } from "@/lib/hardware/holdings";
import { SHELVES, shelfOf } from "@/lib/hardware/shelf";
import { getHardwareStyle, getShowHardwarePoints } from "@/lib/settings";
import { isCompact } from "@/components/hardware/hardware-styles";
import { getLeague } from "@/lib/site/model";
import { HardwareMark } from "@/components/hardware/HardwareMark";
import { EmptyState, PageHead, Sec, TeamWho } from "@/components/site/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Every trophy" };

const PER_PAGE = 100;

type Q = { season?: string; owner?: string; award?: string; shelf?: string; page?: string };

export default async function Ledger({ searchParams }: { searchParams: Promise<Q> }) {
  const q = await searchParams;
  const db = await getDb();
  const L = await getLeague();
  const [showPts, { awards, holdings }, style] = await Promise.all([getShowHardwarePoints(db), loadHoldings(db), getHardwareStyle(db)]);
  const season = Number(q.season) || undefined;
  const owner = Number(q.owner) || undefined;
  const award = awards.some((a) => a.id === q.award) ? q.award : undefined;
  const shelf = (SHELVES as readonly string[]).includes(q.shelf ?? "") ? q.shelf : undefined;
  const list = holdings
    .filter((h) => (!season || h.season === season) && (!owner || h.ownerId === owner) && (!award || h.awardId === award) && (!shelf || shelfOf(h.award) === shelf))
    .sort((a, b) => b.season - a.season || (b.week ?? 0) - (a.week ?? 0) || a.award.sortOrder - b.award.sortOrder);
  const pages = Math.max(1, Math.ceil(list.length / PER_PAGE));
  const page = Math.min(pages, Math.max(1, Number(q.page) || 1));
  const rows = list.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const href = (p: number) => {
    const s = new URLSearchParams();
    if (season) s.set("season", String(season));
    if (owner) s.set("owner", String(owner));
    if (award) s.set("award", award);
    if (shelf) s.set("shelf", shelf);
    if (p > 1) s.set("page", String(p));
    const qs = s.toString();
    return `/hardware/ledger${qs ? `?${qs}` : ""}`;
  };
  const owners = L.owners.filter((o) => holdings.some((h) => h.ownerId === o.id)).sort((a, b) => a.name.localeCompare(b.name));
  const filtered = season || owner || award || shelf;
  const total = list.reduce((a, h) => a + h.points, 0);

  return (
    <>
      <PageHead
        crumbs={[{ href: "/hardware", label: "Hardware" }, { href: "/hardware/ledger", label: "Every trophy" }]}
        kicker={`${holdings.length.toLocaleString("en-US")} trophies awarded`}
        title="Every trophy"
        lede="The full ledger: every trophy the rules have given, with the fact behind it. Filter by season, owner, award or shelf."
      />
      <Sec title="Filter">
        <form className="form-row" method="get">
          <label className="field"><span>Season</span>
            <select name="season" defaultValue={season ?? ""}>
              <option value="">Every season</option>
              {L.seasons.map((s) => <option key={s.year} value={s.year}>{s.year}</option>)}
            </select>
          </label>
          <label className="field"><span>Owner</span>
            <select name="owner" defaultValue={owner ?? ""}>
              <option value="">Everyone</option>
              {owners.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
          </label>
          <label className="field"><span>Award</span>
            <select name="award" defaultValue={award ?? ""}>
              <option value="">Every award</option>
              {awards.filter((a) => holdings.some((h) => h.awardId === a.id)).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </label>
          <label className="field"><span>Shelf</span>
            <select name="shelf" defaultValue={shelf ?? ""}>
              <option value="">Every shelf</option>
              {SHELVES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>
          <button className="btn primary" type="submit">Show</button>
          {filtered && <Link className="btn" href="/hardware/ledger">Clear</Link>}
        </form>
      </Sec>
      <Sec title={`${list.length.toLocaleString("en-US")} trophies${filtered ? " match" : ""}`} note={showPts && list.length ? `Worth ${total >= 0 ? "+" : "−"}${Math.abs(total).toLocaleString("en-US")} Hardware Score points in all.` : undefined}>
        {rows.length ? (
          <>
            <div className="tbl">
              <table style={{ "--tmin": "820px" } as React.CSSProperties}>
                <thead><tr><th>When</th><th>Award</th><th>Team</th><th>Why</th>{showPts && <th className="num">Points</th>}</tr></thead>
                <tbody>
                  {rows.map((h) => (
                    <tr key={h.id}>
                      <td className="nowrap"><Link href={`/seasons/${h.season}${h.week ? `?week=${h.week}#results` : ""}`}>{h.season}{h.week ? ` wk ${h.week}` : ""}</Link></td>
                      <td>
                        <Link href={`/hardware/${h.awardId}`} className="who">
                          <HardwareMark style={style} award={{ id: h.awardId, name: h.award.name, tier: asTier(h.award.tier), pts: "" }} step={(h.step as "bronze" | "silver" | "gold" | null) ?? null} width={isCompact(style) ? 36 : 30} animate={false} />
                          <span><b>{h.award.name}</b>{h.step && <small>{h.step}</small>}</span>
                        </Link>
                      </td>
                      <td><TeamWho L={L} season={h.season} clubId={h.clubId} size={28} /></td>
                      <td style={{ fontSize: 14 }}>{h.reason}</td>
                      {showPts && <td className={`num ${h.points < 0 ? "l" : ""}`}>{pointsLabel(h.points) || "—"}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {pages > 1 && (
              <nav className="yearnav" aria-label="Pages">
                {page > 1 && <Link className="btn" href={href(page - 1)}>← Newer</Link>}
                <span className="muted mono" style={{ fontSize: 13 }}>Page {page} of {pages}</span>
                {page < pages && <Link className="btn" href={href(page + 1)}>Older →</Link>}
              </nav>
            )}
          </>
        ) : (
          <EmptyState title={holdings.length ? "No trophies match" : "No trophies awarded yet"}>{holdings.length ? "Try another season or owner, or clear the filters." : "Trophies appear when the award rules run on verified seasons."}</EmptyState>
        )}
      </Sec>
    </>
  );
}
