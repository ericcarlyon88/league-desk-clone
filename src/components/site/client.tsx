"use client";
/** Small interactive pieces: site nav (current page), tabs, sortable tables. */
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Children, isValidElement, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

export type NavItem = { href: string; label: string };

function isCurrent(path: string, href: string) {
  return href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`);
}

export function SiteNav({ items }: { items: NavItem[] }) {
  const path = usePathname() ?? "/";
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (menu.current) menu.current.open = false;
  }, [path]);
  return (
    <>
      <nav className="nav" aria-label="Main">
        <ul>
          {items.map((i) => (
            <li key={i.href}>
              <Link href={i.href} aria-current={isCurrent(path, i.href) ? "page" : undefined}>
                {i.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <details className="menu" ref={menu}>
        <summary>Menu</summary>
        <ul>
          {items.map((i) => (
            <li key={i.href}>
              <Link href={i.href} aria-current={isCurrent(path, i.href) ? "page" : undefined}>
                {i.label}
              </Link>
            </li>
          ))}
        </ul>
      </details>
    </>
  );
}

export function AdminNav({ items }: { items: NavItem[] }) {
  const path = usePathname() ?? "/admin";
  return (
    <>
      {items.map((i) => (
        <Link key={i.href} href={i.href} aria-current={(i.href === "/admin" ? path === "/admin" : path.startsWith(i.href)) ? "page" : undefined}>
          {i.label}
        </Link>
      ))}
    </>
  );
}

/** Tabs: <Tabs label="…"><Tab id="standings" title="Standings">…</Tab>…</Tabs>. The URL hash picks the open tab. */
export function Tab(_: { id: string; title: string; children: ReactNode }) {
  return null;
}

export function Tabs({ label, children, sticky = true }: { label: string; children: ReactNode; sticky?: boolean }) {
  const tabs = useMemo(
    () =>
      Children.toArray(children)
        .filter(isValidElement)
        .map((c) => c.props as { id: string; title: string; children: ReactNode }),
    [children],
  );
  const [active, setActive] = useState(tabs[0]?.id);
  useEffect(() => {
    const fromHash = () => {
      const h = window.location.hash.slice(1);
      if (tabs.some((t) => t.id === h)) setActive(h);
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, [tabs]);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const select = (id: string, focus = false) => {
    setActive(id);
    history.replaceState(null, "", `#${id}`);
    if (focus) refs.current[tabs.findIndex((t) => t.id === id)]?.focus();
  };
  const onKey = (e: KeyboardEvent) => {
    const i = tabs.findIndex((t) => t.id === active);
    let j = -1;
    if (e.key === "ArrowRight") j = (i + 1) % tabs.length;
    else if (e.key === "ArrowLeft") j = (i - 1 + tabs.length) % tabs.length;
    else if (e.key === "Home") j = 0;
    else if (e.key === "End") j = tabs.length - 1;
    if (j >= 0) {
      e.preventDefault();
      select(tabs[j]!.id, true);
    }
  };
  return (
    <>
      <div className={sticky ? "toolbar" : ""} style={sticky ? undefined : { marginTop: 20 }}>
        <div className="seg" role="tablist" aria-label={label} onKeyDown={onKey}>
          {tabs.map((t, i) => (
            <button
              key={t.id}
              ref={(el) => {
                refs.current[i] = el;
              }}
              type="button"
              role="tab"
              id={`tab-${t.id}`}
              aria-controls={`panel-${t.id}`}
              aria-selected={t.id === active}
              tabIndex={t.id === active ? 0 : -1}
              onClick={() => select(t.id)}
            >
              {t.title}
            </button>
          ))}
        </div>
      </div>
      {tabs.map((t) => (
        <div key={t.id} className="tabpanel" role="tabpanel" id={`panel-${t.id}`} aria-labelledby={`tab-${t.id}`} hidden={t.id !== active}>
          {t.children}
        </div>
      ))}
    </>
  );
}

export type Col = { key: string; label: string; num?: boolean; sortable?: boolean; /** Text columns sort A→Z first; numbers high→low first. */ type?: "text" | "num"; firstAsc?: boolean; title?: string };
export type Row = { key: string; cells: ReactNode[]; values: (string | number | null)[]; className?: string };

/** A sortable table. Rows are rendered on the server; sorting only reorders them. */
export function SortTable({ cols, rows: allRows, initial, dir: initialDir, minWidth, long, caption, cutAfter, only, search }: { cols: Col[]; rows: Row[]; initial?: string; dir?: "asc" | "desc"; minWidth?: number; long?: boolean; caption?: string; /** Draw the playoff line after this many rows while in the initial order. */ cutAfter?: number; /** Show only the row with this key (one team picked). */ only?: string; /** Show a search box over the first column, with this label. */ search?: string }) {
  const [q, setQ] = useState("");
  const rows = useMemo(() => {
    const base = only ? allRows.filter((r) => r.key === only) : allRows;
    const needle = q.trim().toLowerCase();
    return needle ? base.filter((r) => String(r.values[0] ?? "").toLowerCase().includes(needle)) : base;
  }, [allRows, only, q]);
  if (q.trim()) cutAfter = undefined;
  if (only) cutAfter = undefined;
  const [sort, setSort] = useState<{ key: string | undefined; dir: "asc" | "desc" }>({ key: initial, dir: initialDir ?? "desc" });
  const idx = cols.findIndex((c) => c.key === sort.key);
  const sorted = useMemo(() => {
    if (idx < 0 || sort.key === initial && sort.dir === (initialDir ?? "desc")) return rows;
    const m = sort.dir === "asc" ? 1 : -1;
    return [...rows].sort((a, b) => {
      const x = a.values[idx], y = b.values[idx];
      if (x === null || x === undefined) return 1;
      if (y === null || y === undefined) return -1;
      return (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y))) * m;
    });
  }, [rows, idx, sort, initial, initialDir]);
  const inInitial = sort.key === initial && sort.dir === (initialDir ?? "desc");
  const click = (c: Col) => {
    const text = c.type === "text";
    if (sort.key === c.key) setSort({ key: c.key, dir: sort.dir === "asc" ? "desc" : "asc" });
    else setSort({ key: c.key, dir: c.firstAsc || text ? "asc" : "desc" });
  };
  const table = (
    <div className={long ? "tbl long" : "tbl"} tabIndex={long ? 0 : undefined} role={long ? "region" : undefined} aria-label={long ? caption : undefined}>
      <table style={minWidth ? ({ "--tmin": `${minWidth}px` } as React.CSSProperties) : undefined}>
        {caption && <caption className="sr">{caption}</caption>}
        <thead>
          <tr>
            {cols.map((c) => (
              <th key={c.key} className={c.num ? "num" : undefined} scope="col" title={c.title} aria-sort={c.sortable === false ? undefined : sort.key === c.key ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}>
                {c.sortable === false ? c.label : <button type="button" onClick={() => click(c)}>{c.label}</button>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map((r, i) => (
            <tr key={r.key} className={[r.className, inInitial && cutAfter && i === cutAfter - 1 ? "cut" : ""].filter(Boolean).join(" ") || undefined}>
              {r.cells.map((c, j) => (
                <td key={j} className={cols[j]?.num ? "num" : undefined}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <p className="muted" style={{ padding: 16 }}>No match{q ? ` for “${q}”` : ""}.</p>}
    </div>
  );
  if (!search) return table;
  return (
    <>
      <label className="tsearch">
        <span>{search}</span>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Type a name" autoComplete="off" />
        <small className="muted" aria-live="polite">{rows.length} shown</small>
      </label>
      {table}
    </>
  );
}

/** Pick one team to narrow a page to (sets ?owner=, keeps the season and the open tab). */
export function TeamPicker({ teams, value, param = "owner", label = "Show one team" }: { teams: { id: number; name: string; sub?: string }[]; value?: number; param?: string; label?: string }) {
  const router = useRouter();
  const path = usePathname() ?? "/";
  return (
    <label className="teampick">
      <span>{label}</span>
      <select
        value={value ?? ""}
        onChange={(e) => {
          const q = new URLSearchParams(window.location.search);
          if (e.target.value) q.set(param, e.target.value);
          else q.delete(param);
          router.push(`${path}${q.size ? `?${q}` : ""}${window.location.hash}`, { scroll: false });
        }}
      >
        <option value="">All teams</option>
        {teams.map((t) => (
          <option key={t.id} value={t.id}>
            {t.name}{t.sub ? ` (${t.sub})` : ""}
          </option>
        ))}
      </select>
    </label>
  );
}
