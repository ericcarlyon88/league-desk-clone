"use client";
/**
 * The hardware catalog explorer: search, filter (shelf, tier, owner, won / not yet), sort and a grid or list view.
 * Filters are kept in the URL (?q=&shelf=&tier=&owner=&show=&sort=&view=) so a view can be shared.
 */
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { HardwareMark } from "./HardwareMark";
import { isCompact } from "./hardware-styles";
import type { HardwareStyle, TierKey } from "./hardware-art";

export type ExplorerItem = {
  id: string;
  name: string;
  tier: TierKey;
  tierLabel: string;
  shelf: string;
  cadence: string;
  desc: string;
  /** Points label, empty when hidden from guests or worth none. */
  pts: string;
  /** "Bronze +10 · Silver +20 · Gold +35", when shown. */
  ptsLine: string;
  ladder: boolean;
  status: "enabled" | "disabled";
  times: number;
  holders: number;
  /** Player-only awards are held by NFL players (top[].ownerId is then the player id). */
  holderKind: "owner" | "player";
  owners: number[];
  top: { ownerId: number; name: string; n: number }[];
  lastSeason: number | null;
  firstSeason: number | null;
  order: number;
};

type Sort = "prestige" | "most" | "rarest" | "newest" | "name";
const SORTS: { key: Sort; label: string }[] = [
  { key: "prestige", label: "Prestige" },
  { key: "most", label: "Most won" },
  { key: "rarest", label: "Rarest won" },
  { key: "newest", label: "Most recent" },
  { key: "name", label: "A to Z" },
];

export function HardwareExplorer({ items, shelves, tiers, owners, style }: { items: ExplorerItem[]; shelves: string[]; tiers: { key: TierKey; label: string }[]; owners: { id: number; name: string }[]; style: HardwareStyle }) {
  const [q, setQ] = useState("");
  const [shelf, setShelf] = useState("");
  const [tier, setTier] = useState("");
  const [owner, setOwner] = useState("");
  const [show, setShow] = useState<"all" | "won" | "notyet">("all");
  const [sort, setSort] = useState<Sort>("prestige");
  const [view, setView] = useState<"grid" | "list">("grid");
  /** Search and filters stay folded until asked for (or a shared link already uses them). */
  const [openF, setOpenF] = useState(false);
  const qRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    setQ(p.get("q") ?? "");
    setShelf(p.get("shelf") ?? "");
    setTier(p.get("tier") ?? "");
    setOwner(p.get("owner") ?? "");
    if (p.get("q") || p.get("shelf") || p.get("tier") || p.get("owner")) setOpenF(true);
    const sh = p.get("show");
    if (sh === "won" || sh === "notyet") setShow(sh);
    const so = p.get("sort") as Sort | null;
    if (so && SORTS.some((s) => s.key === so)) setSort(so);
    if (p.get("view") === "list") setView("list");
  }, []);
  useEffect(() => {
    // Keep the page's other parameters (?tab=catalog); set or clear only the explorer's own.
    const p = new URLSearchParams(window.location.search);
    const put = (k: string, v: string | false) => (v ? p.set(k, v) : p.delete(k));
    put("q", q);
    put("shelf", shelf);
    put("tier", tier);
    put("owner", owner);
    put("show", show !== "all" && show);
    put("sort", sort !== "prestige" && sort);
    put("view", view !== "grid" && view);
    const qs = p.toString();
    window.history.replaceState(null, "", `${window.location.pathname}${qs ? `?${qs}` : ""}${window.location.hash}`);
  }, [q, shelf, tier, owner, show, sort, view]);

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const out = items.filter(
      (a) =>
        (!needle || `${a.name} ${a.desc} ${a.tierLabel} ${a.shelf}`.toLowerCase().includes(needle)) &&
        (!shelf || a.shelf === shelf) &&
        (!tier || a.tier === tier) &&
        (!owner || a.owners.includes(Number(owner))) &&
        (show === "all" || (show === "won" ? a.times > 0 : a.times === 0)),
    );
    const by: Record<Sort, (a: ExplorerItem, b: ExplorerItem) => number> = {
      prestige: (a, b) => a.order - b.order,
      most: (a, b) => b.times - a.times || a.order - b.order,
      rarest: (a, b) => (a.times === 0 ? 1 : 0) - (b.times === 0 ? 1 : 0) || a.times - b.times || a.order - b.order,
      newest: (a, b) => (b.lastSeason ?? 0) - (a.lastSeason ?? 0) || a.order - b.order,
      name: (a, b) => a.name.localeCompare(b.name),
    };
    return out.sort(by[sort]);
  }, [items, q, shelf, tier, owner, show, sort]);

  const won = items.filter((a) => a.times > 0).length;
  const reset = () => {
    setQ(""); setShelf(""); setTier(""); setOwner(""); setShow("all"); setSort("prestige");
  };
  const filtered = q || shelf || tier || owner || show !== "all";
  const w = isCompact(style) ? 72 : 76;

  return (
    <div>
      <div className="xbar">
        <button type="button" className="btn" aria-expanded={openF} aria-controls="catalog-filters" onClick={() => { const next = !openF; setOpenF(next); if (next) setTimeout(() => qRef.current?.focus(), 0); }}>
          <svg viewBox="0 0 24 24" aria-hidden="true" width="16" height="16"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" strokeWidth="2.2" /><path d="M15.5 15.5 21 21" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg>
          {openF ? "Hide search and filters" : "Search and filter"}
        </button>
        <div className="seg" role="group" aria-label="Won or not">
          {([["all", `All ${items.length}`], ["won", `Won ${won}`], ["notyet", `Not yet ${items.length - won}`]] as const).map(([k, l]) => (
            <button key={k} type="button" aria-pressed={show === k} onClick={() => setShow(k)}>{l}</button>
          ))}
        </div>
        <div className="seg" role="group" aria-label="View">
          <button type="button" aria-pressed={view === "grid"} onClick={() => setView("grid")}>Grid</button>
          <button type="button" aria-pressed={view === "list"} onClick={() => setView("list")}>List</button>
        </div>
      </div>
      <div className="panel stack" id="catalog-filters" hidden={!openF} style={{ gap: 12, marginTop: 12 }}>
        <div className="form-row">
          <label className="field" style={{ flex: "2 1 220px" }}>
            <span>Search</span>
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Award, rule or tier" ref={qRef} />
          </label>
          <label className="field" style={{ flex: "1 1 150px" }}>
            <span>Tier</span>
            <select value={tier} onChange={(e) => setTier(e.target.value)} style={{ width: "100%" }}>
              <option value="">Every tier</option>
              {tiers.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
            </select>
          </label>
          <label className="field" style={{ flex: "1 1 170px" }}>
            <span>Held by</span>
            <select value={owner} onChange={(e) => setOwner(e.target.value)} style={{ width: "100%" }}>
              <option value="">Anyone</option>
              {owners.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
          </label>
          <label className="field" style={{ flex: "1 1 140px" }}>
            <span>Sort</span>
            <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} style={{ width: "100%" }}>
              {SORTS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
            </select>
          </label>
        </div>
        <div className="chips" role="group" aria-label="Shelf">
          <button type="button" aria-pressed={!shelf} onClick={() => setShelf("")}>Every shelf</button>
          {shelves.map((s) => <button key={s} type="button" aria-pressed={shelf === s} onClick={() => setShelf(shelf === s ? "" : s)}>{s}</button>)}
        </div>
      </div>

      <p className="tnote" role="status" aria-live="polite" style={{ margin: "14px 0" }}>
        Showing {list.length} of {items.length} awards{filtered && <> · <button type="button" className="btn sm" onClick={reset} style={{ marginLeft: 6 }}>Clear filters</button></>}
      </p>

      {list.length === 0 ? (
        <div className="state"><div className="ico" aria-hidden /><h3>No awards match</h3><p>Try another tier or shelf, or clear the filters.</p></div>
      ) : view === "grid" ? (
        <div className="grid" style={{ "--min": "300px" } as React.CSSProperties}>
          {list.map((a) => (
            <Link key={a.id} href={`/hardware/${a.id}`} className={`panel edge award card tc-${a.tier}`} style={{ textDecoration: "none" }}>
              <HardwareMark style={style} award={{ id: a.id, name: a.name, tier: a.tier, pts: a.pts }} step={a.ladder ? "gold" : null} state={a.status === "disabled" ? "paused" : a.times ? "earned" : "locked"} width={w} animate={false} />
              <div style={{ minWidth: 0 }}>
                <h3>{a.name}</h3>
                <p className="cad">{a.tierLabel} · {a.cadence}</p>
                <p>{a.desc}</p>
                {a.ptsLine && <p className="mono" style={{ fontSize: 13, marginTop: 6 }}>{a.ptsLine}</p>}
                <div className="tags">
                  {a.status === "disabled" && <span className="tag">Paused</span>}
                  {a.times ? <span className="tag ok">Won {a.times}× · {a.holders === 1 ? `1 ${a.holderKind}` : `${a.holders} ${a.holderKind}s`}</span> : <span className="tag">Not won yet</span>}
                  {a.top[0] && <span className="tag">Most: {a.top[0].name}{a.top[0].n > 1 ? ` ×${a.top[0].n}` : ""}</span>}
                </div>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <div className="tbl">
          <table style={{ "--tmin": "720px" } as React.CSSProperties}>
            <thead><tr><th>Award</th><th>Tier</th><th>Shelf</th><th className="num">Won</th><th className="num">Holders</th><th>Most</th><th className="num">Last</th></tr></thead>
            <tbody>
              {list.map((a) => (
                <tr key={a.id}>
                  <td>
                    <Link href={`/hardware/${a.id}`} className="who">
                      <HardwareMark style={style} award={{ id: a.id, name: a.name, tier: a.tier, pts: "" }} step={a.ladder ? "gold" : null} state={a.status === "disabled" ? "paused" : a.times ? "earned" : "locked"} width={isCompact(style) ? 40 : 34} animate={false} />
                      <span><b>{a.name}</b><small>{a.cadence}</small></span>
                    </Link>
                  </td>
                  <td><span className="tag" style={{ borderColor: `var(--t-${a.tier})`, color: `var(--t-${a.tier})` }}>{a.tierLabel}</span></td>
                  <td>{a.shelf}</td>
                  <td className="num">{a.times || "—"}</td>
                  <td className="num">{a.holders || "—"}</td>
                  <td>{a.top[0] ? `${a.top[0].name}${a.top[0].n > 1 ? ` ×${a.top[0].n}` : ""}` : "—"}</td>
                  <td className="num">{a.lastSeason ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
