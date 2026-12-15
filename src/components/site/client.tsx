"use client";
/** Small interactive pieces: site nav (current page), tabs, sortable tables. */
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Leaf, TeachTip } from "./moments-client";
import { Children, isValidElement, useEffect, useMemo, useRef, useState, useTransition, type KeyboardEvent, type ReactNode } from "react";

export type NavItem = { href: string; label: string; /** Other paths that count as this section (Records covers /seasons and /owners). */ also?: string[] };
/** A labelled column of links inside a wide dropdown (Analytics). */
export type NavSection = { label: string; items: NavItem[] };
/** A top-level nav entry: one link, or a dropdown of links (desktop) / a labelled section (phone menu). */
export type NavGroupEntry = { label: string; items?: NavItem[]; sections?: NavSection[] };
export type NavEntry = NavItem | NavGroupEntry;
const isGroup = (e: NavEntry): e is NavGroupEntry => !("href" in e);
const groupLinks = (g: NavGroupEntry) => [...(g.items ?? []), ...(g.sections ?? []).flatMap((x) => x.items)];

/** A link is current when its path matches and, if it names a tab (?tab=x or #x), that tab is the one open. */
function isCurrent(path: string, href: string, also: string[] = [], tab?: string | null) {
  const [hp, rest = ""] = href.split(/(?=[?#])/);
  const want = rest.startsWith("?") ? new URLSearchParams(rest.slice(1).split("#")[0]).get("tab") : rest.startsWith("#") ? rest.slice(1) : null;
  const under = (h: string) => path === h || path.startsWith(`${h}/`);
  if (hp === "/") return path === "/";
  if (want) return path === hp && tab === want;
  return under(hp!) || also.some(under);
}

/** One dropdown in the main nav. Opens on click (and hover with a mouse); Escape or a click outside closes it. */
function NavGroup({ g, path, tab }: { g: NavGroupEntry; path: string; tab: string | null }) {
  const { label } = g;
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLLIElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const current = groupLinks(g).some((i) => isCurrent(path, i.href, i.also, tab));
  const link = (i: NavItem) => (
    <li key={i.href}>
      <Link href={i.href} aria-current={isCurrent(path, i.href, i.also, tab) ? "page" : undefined} onClick={() => setOpen(false)}>
        {i.label}
      </Link>
    </li>
  );
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        btn.current?.focus();
      }
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  const id = `nav-${label.toLowerCase().replace(/[^a-z]+/g, "-")}`;
  return (
    <li
      ref={box}
      className={open ? "nav-group open" : "nav-group"}
      onPointerEnter={(e) => e.pointerType === "mouse" && setOpen(true)}
      onPointerLeave={(e) => e.pointerType === "mouse" && setOpen(false)}
    >
      <button ref={btn} type="button" aria-expanded={open} aria-controls={id} data-current={current || undefined} onClick={() => setOpen((o) => !o)}>
        {label}
        <svg viewBox="0 0 12 12" aria-hidden>
          <path d="m3 4.5 3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.6" />
        </svg>
      </button>
      {g.sections ? (
        <div id={id} className="nav-pop nav-mega" hidden={!open}>
          {g.sections.map((sec) => (
            <div key={sec.label} className="nav-col">
              <p>{sec.label}</p>
              <ul>{sec.items.map(link)}</ul>
            </div>
          ))}
        </div>
      ) : (
        <ul id={id} className="nav-pop" hidden={!open}>
          {(g.items ?? []).map(link)}
        </ul>
      )}
    </li>
  );
}

export function SiteNav({ items, utility = [] }: { items: NavEntry[]; /** Secondary links shown at the end of the desktop nav and at the foot of the phone menu. */ utility?: NavItem[] }) {
  const path = usePathname() ?? "/";
  const search = useSearchParams();
  // Tabs opened in place (#waivers) don't change the search params; read the hash once mounted.
  const [hash, setHash] = useState("");
  useEffect(() => {
    const read = () => setHash(window.location.hash.slice(1));
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, [path]);
  const tab = search?.get("tab") ?? (hash || null);
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (menu.current) menu.current.open = false;
  }, [path, tab]);
  const link = (i: NavItem) => (
    <li key={i.href}>
      <Link href={i.href} aria-current={isCurrent(path, i.href, i.also, tab) ? "page" : undefined}>
        {i.label}
      </Link>
    </li>
  );
  return (
    <>
      <nav className="nav" aria-label="Main">
        <ul>
          {items.map((e) => (isGroup(e) ? <NavGroup key={e.label} g={e} path={path} tab={tab} /> : link(e)))}
          {utility.length > 0 && <li className="nav-sep" aria-hidden />}
          {utility.map((i) => (
            <li key={i.href} className="nav-util">
              <Link href={i.href} aria-current={isCurrent(path, i.href, i.also, tab) ? "page" : undefined}>
                {i.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <details className="menu" ref={menu}>
        <summary>Menu</summary>
        <div className="menu-sheet">
          <ul>{items.filter((e) => !isGroup(e)).map((e) => link(e as NavItem))}</ul>
          {items.filter(isGroup).map((g) =>
            g.sections ? (
              g.sections.map((sec) => (
                <div key={`${g.label}-${sec.label}`} className="menu-group">
                  <p>{g.label} · {sec.label}</p>
                  <ul>{sec.items.map(link)}</ul>
                </div>
              ))
            ) : (
              <div key={g.label} className="menu-group">
                <p>{g.label}</p>
                <ul>{(g.items ?? []).map(link)}</ul>
              </div>
            ),
          )}
          {utility.length > 0 && <ul className="menu-util">{utility.map(link)}</ul>}
        </div>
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

/**
 * Tabs: <Tabs label="…"><Tab id="standings" title="Standings">…</Tab>…</Tabs>. The URL hash picks the open tab.
 * `sub` lists the ids of <SubTabs> views inside a tab, so a link like #swap opens the tab that holds it.
 *
 * Lazy (from <PageTabs>): the server sends only the open tab's content. Opening another asks the server for it
 * (?tab=id) and keeps what has loaded, so switching back is instant.
 */
export function Tab(_: { id: string; title: string; sub?: string[]; /** One plain line on what this tab shows and how to read it. */ intro?: ReactNode; children: ReactNode }) {
  return null;
}

type TabInfo = { id: string; title: string; sub?: string[]; intro?: ReactNode; children: ReactNode };

export function Tabs({ label, children, sticky = true, active: given, lazy = false }: { label: string; children: ReactNode; sticky?: boolean; active?: string; lazy?: boolean }) {
  const tabs = useMemo(
    () =>
      Children.toArray(children)
        .filter(isValidElement)
        .map((c) => c.props as TabInfo),
    [children],
  );
  const router = useRouter();
  const path = usePathname() ?? "/";
  const [pending, startTransition] = useTransition();
  // Content of every tab loaded so far (lazy tabs arrive one at a time).
  const loaded = useRef(new Map<string, ReactNode>());
  for (const t of tabs) if (t.children != null) loaded.current.set(t.id, t.children);
  const [active, setActive] = useState(given ?? tabs[0]?.id);
  useEffect(() => {
    if (given) setActive(given);
  }, [given]);
  const urlFor = (id: string, hash = "") => {
    const q = new URLSearchParams(window.location.search);
    if (id === tabs[0]?.id) q.delete("tab");
    else q.set("tab", id);
    return `${path}${q.size ? `?${q}` : ""}${hash}`;
  };
  const open = (id: string, hash = "") => {
    setActive(id);
    if (!lazy) {
      history.replaceState(null, "", `#${id}`);
      return;
    }
    if (loaded.current.has(id)) history.replaceState(null, "", urlFor(id, hash));
    else startTransition(() => router.replace(urlFor(id, hash), { scroll: false }));
  };
  useEffect(() => {
    const fromHash = () => {
      const h = window.location.hash.slice(1);
      const t = tabs.find((x) => x.id === h || x.sub?.includes(h));
      if (t && t.id !== active) open(t.id, t.sub?.includes(h) ? `#${h}` : "");
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tabs]);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const select = (id: string, focus = false) => {
    open(id);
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
        <div className="seg has-leaf" role="tablist" aria-label={label} onKeyDown={onKey}>
          <Leaf />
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
          {t.intro && <p className="tab-intro">{t.intro}</p>}
          {loaded.current.get(t.id) ?? (t.id === active && (pending ? <div className="skel tab-loading" aria-busy="true" aria-live="polite"><span className="sr">Loading</span>{[60, 48, 48, 48].map((h, i) => <div key={i} className="sk" style={{ height: h }} />)}</div> : null))}
        </div>
      ))}
    </>
  );
}

/**
 * Views inside one tab (Records › Advanced, Stats › Advanced): a row of buttons, one view shown at a time.
 * The URL hash names the view (#swap), so old links to it still land on it.
 */
export function SubTabs({ label, views }: { label: string; views: { id: string; title: string; note?: string; children: ReactNode }[] }) {
  const [active, setActive] = useState(views[0]?.id);
  useEffect(() => {
    const fromHash = () => {
      const h = window.location.hash.slice(1);
      if (views.some((v) => v.id === h)) setActive(h);
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, [views]);
  const v = views.find((x) => x.id === active) ?? views[0];
  const pick = (id: string) => {
    setActive(id);
    history.replaceState(null, "", `#${id}`);
  };
  return (
    <div className="subtabs">
      {/* Phones: a dropdown, so every choice is one tap away and none hides off-screen. */}
      <label className="field subtabs-pick">
        <span>{label}</span>
        <select value={v?.id} onChange={(e) => pick(e.target.value)}>
          {views.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}
        </select>
      </label>
      <div className="subtabs-bar" role="group" aria-label={label}>
        {views.map((x) => (
          <button
            key={x.id}
            type="button"
            aria-pressed={x.id === v?.id}
            onClick={() => {
              setActive(x.id);
              history.replaceState(null, "", `#${x.id}`);
            }}
          >
            {x.title}
          </button>
        ))}
      </div>
      {v?.note && <p className="tnote" style={{ marginTop: 0 }}>{v.note}</p>}
      <div>{v?.children}</div>
    </div>
  );
}

/** Open on wide screens, folded behind its summary on phones (decided on first paint, then the reader's choice). */
export function PhoneFold({ summary, children }: { summary: string; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (ref.current && window.matchMedia("(min-width: 761px)").matches) ref.current.open = true;
  }, []);
  return (
    <details className="phone-fold" ref={ref}>
      <summary>{summary}</summary>
      {children}
    </details>
  );
}

export type Col = { key: string; label: string; num?: boolean; sortable?: boolean; /** Text columns sort A→Z first; numbers high→low first. */ type?: "text" | "num"; firstAsc?: boolean; title?: string };
export type Row = { key: string; cells: ReactNode[]; values: (string | number | null)[]; className?: string };

/** A sortable table. Rows are rendered on the server; sorting only reorders them. */
export type TableView = { id: string; label: string; /** Column keys shown in this view, in table order. */ keys: string[]; minWidth?: number };

export function SortTable({ cols: allCols, rows: allRows, initial, dir: initialDir, minWidth: baseMin, long, caption, cutAfter, only, search, views }: { cols: Col[]; rows: Row[]; initial?: string; dir?: "asc" | "desc"; minWidth?: number; long?: boolean; caption?: string; /** Draw the playoff line after this many rows while in the initial order. */ cutAfter?: number; /** Show only the row with this key (one team picked). */ only?: string; /** Show a search box over the first column, with this label. */ search?: string; /** Column sets the reader can switch between, so a wide table never has to scroll sideways. */ views?: TableView[] }) {
  const [viewId, setViewId] = useState(views?.[0]?.id);
  const view = views?.find((v) => v.id === viewId);
  const shownIdx = view ? allCols.map((c, i) => (view.keys.includes(c.key) ? i : -1)).filter((i) => i >= 0) : allCols.map((_, i) => i);
  const cols = shownIdx.map((i) => allCols[i]!);
  const minWidth = view?.minWidth ?? baseMin;
  const [q, setQ] = useState("");
  const rows = useMemo(() => {
    const base = only ? allRows.filter((r) => r.key === only) : allRows;
    const needle = q.trim().toLowerCase();
    return needle ? base.filter((r) => String(r.values[0] ?? "").toLowerCase().includes(needle)) : base;
  }, [allRows, only, q]);
  if (q.trim()) cutAfter = undefined;
  if (only) cutAfter = undefined;
  const [sort, setSort] = useState<{ key: string | undefined; dir: "asc" | "desc" }>({ key: initial, dir: initialDir ?? "desc" });
  const idx = allCols.findIndex((c) => c.key === sort.key);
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
  // Too wide for the space it has (a phone, say)? Then each row becomes a card instead of scrolling sideways.
  const wrap = useRef<HTMLDivElement>(null);
  const natural = useRef(0);
  const [stacked, setStacked] = useState(false);
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const check = () => {
      if (!el.clientWidth) return; // a hidden tab: decide once it shows
      if (!el.classList.contains("stack")) natural.current = Math.max(minWidth ?? 0, el.querySelector("table")?.scrollWidth ?? 0);
      setStacked(natural.current > el.clientWidth + 1);
    };
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [minWidth, viewId]);
  const sortable = cols.filter((c) => c.sortable !== false);
  const viewBar = views && views.length > 1 && (
    <div className="seg tviews has-leaf" role="group" aria-label="Columns">
      <Leaf />
      {views.map((v) => (
        <button key={v.id} type="button" aria-pressed={v.id === viewId} onClick={() => setViewId(v.id)}>
          {v.label}
        </button>
      ))}
    </div>
  );
  const click = (c: Col) => {
    const text = c.type === "text";
    if (sort.key === c.key) setSort({ key: c.key, dir: sort.dir === "asc" ? "desc" : "asc" });
    else setSort({ key: c.key, dir: c.firstAsc || text ? "asc" : "desc" });
  };
  const table = (
    <div ref={wrap} data-own="" className={[long ? "tbl long" : "tbl", stacked ? "stack" : ""].filter(Boolean).join(" ")} tabIndex={long ? 0 : undefined} role={long ? "region" : undefined} aria-label={long ? caption : undefined}>
      <table style={minWidth ? ({ "--tmin": `${minWidth}px` } as React.CSSProperties) : undefined}>
        {caption && <caption className="sr">{caption}</caption>}
        <thead>
          <tr>
            {cols.map((c) => (
              <th key={c.key} className={c.num ? "num" : undefined} scope="col" aria-sort={c.sortable === false ? undefined : sort.key === c.key ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}>
                {c.sortable === false ? c.label : <button type="button" onClick={() => click(c)}>{c.label}</button>}
                {c.title && <TeachTip title={c.label}>{c.title}</TeachTip>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map((r, i) => (
            <tr key={r.key} className={[r.className, inInitial && cutAfter && i === cutAfter - 1 ? "cut" : ""].filter(Boolean).join(" ") || undefined}>
              {shownIdx.map((ci, j) => (
                <td key={ci} className={cols[j]?.num ? "num" : undefined} data-l={cols[j]?.label}>
                  {r.cells[ci]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <p className="muted" style={{ padding: 16 }}>No match{q ? ` for “${q}”` : ""}.</p>}
    </div>
  );
  const sortBar = stacked && sortable.length > 1 && (
    <div className="tsort">
      <label>
        <span>Sort by</span>
        <select value={sort.key ?? ""} onChange={(e) => { const c = allCols.find((x) => x.key === e.target.value); if (c) setSort({ key: c.key, dir: c.firstAsc || c.type === "text" ? "asc" : "desc" }); }}>
          {sortable.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
        </select>
      </label>
      <button type="button" className="btn sm" onClick={() => setSort({ key: sort.key, dir: sort.dir === "asc" ? "desc" : "asc" })} aria-label={sort.dir === "asc" ? "Sort high to low" : "Sort low to high"}>
        {sort.dir === "asc" ? "Low first \u25b2" : "High first \u25bc"}
      </button>
    </div>
  );
  if (!search) return sortBar || viewBar ? <>{viewBar}{sortBar}{table}</> : table;
  return (
    <>
      {viewBar}
      {sortBar}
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
/** A dropdown that sets one URL parameter (season, position…) and keeps the rest of the address. */
export function QueryPicker({ label, param, options, value, empty }: { label: string; param: string; options: { value: string; label: string }[]; value?: string; /** Label of the "no choice" option (leaves the parameter out). */ empty?: string }) {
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
        {empty !== undefined && <option value="">{empty}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </label>
  );
}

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

/**
 * Tables written on the server have no sort state, so this does for them what SortTable does for itself: when a
 * table is wider than its space, it gets the "stack" class (each row a card) and every cell gets its column's
 * label. Mounted once by the site layout; it watches for size changes, tab switches and client navigation.
 */
export function FitTables() {
  useEffect(() => {
    const fit = () => {
      document.querySelectorAll<HTMLDivElement>(".tbl:not([data-own]):not(.ins-matrix-wrap):not(.no-stack)").forEach((wrap) => {
        const table = wrap.querySelector(":scope > table") as HTMLTableElement | null;
        if (!table || !wrap.clientWidth) return;
        if (!wrap.classList.contains("stack")) wrap.dataset.nat = String(table.scrollWidth);
        const stack = Number(wrap.dataset.nat ?? 0) > wrap.clientWidth + 1;
        wrap.classList.toggle("stack", stack);
        if (!stack || wrap.dataset.labelled) return;
        const heads = [...(table.tHead?.rows[0]?.cells ?? [])].map((c) => c.textContent?.trim() ?? "");
        for (const body of table.tBodies) for (const row of body.rows) {
          let col = 0;
          for (const cell of row.cells) {
            if (cell.colSpan === 1 && heads[col]) cell.dataset.l = heads[col];
            col += cell.colSpan;
          }
        }
        wrap.dataset.labelled = "1";
      });
    };
    let t: ReturnType<typeof setTimeout> | undefined;
    const soon = () => { clearTimeout(t); t = setTimeout(fit, 120); };
    fit();
    window.addEventListener("resize", soon);
    const mo = new MutationObserver(soon);
    mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] });
    return () => { window.removeEventListener("resize", soon); mo.disconnect(); clearTimeout(t); };
  }, []);
  return null;
}

/** A <details> whose contents are drawn only once it is first opened (keeps big hidden lists out of the page). */
export function LazyDetails({ summary, className, style, children }: { summary: ReactNode; className?: string; style?: React.CSSProperties; children: ReactNode }) {
  const [seen, setSeen] = useState(false);
  return (
    <details className={className} style={style} onToggle={(e) => e.currentTarget.open && setSeen(true)}>
      {summary}
      {seen && children}
    </details>
  );
}
