"use client";
/**
 * Header search: a Search button opens a box; results (players, owners, teams, seasons) appear as you type.
 * Enter with nothing picked goes to the /search page. Escape closes it. Works without scripts through that page.
 */
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import type { Hit } from "@/lib/site/search";

const KIND: Record<Hit["kind"], string> = { player: "Player", owner: "Owner", team: "Team", season: "Season" };

export function SiteSearch() {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [sel, setSel] = useState(-1);
  const input = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const path = usePathname();
  const id = useId();

  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);
  useEffect(() => {
    if (q.trim().length < 2) {
      setHits([]);
      return;
    }
    const ctl = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(q)}`, { signal: ctl.signal })
        .then((r) => r.json())
        .then((d: { hits: Hit[] }) => {
          setHits(d.hits);
          setSel(-1);
        })
        .catch(() => {});
    }, 150);
    return () => {
      clearTimeout(t);
      ctl.abort();
    };
  }, [q]);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, [open]);

  return (
    <div className="ssearch" ref={box}>
      <button type="button" className="ssearch-btn" aria-expanded={open} aria-controls={`${id}-panel`} onClick={() => setOpen((x) => !x)}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" strokeWidth="2.2" /><path d="M15.5 15.5 21 21" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg>
        <span>Search</span>
        <kbd className="ssearch-kbd" aria-hidden>/</kbd>
      </button>
      {open && (
        <div className="ssearch-panel" id={`${id}-panel`}>
          <form
            role="search"
            action="/search"
            onSubmit={(e) => {
              e.preventDefault();
              const h = hits[sel];
              router.push(h ? h.href : `/search?q=${encodeURIComponent(q)}`);
            }}
          >
            <label className="sr" htmlFor={`${id}-q`}>Search players, owners, teams and seasons</label>
            <input
              ref={input}
              id={`${id}-q`}
              name="q"
              type="search"
              autoComplete="off"
              placeholder="Player, owner, team or season"
              value={q}
              role="combobox"
              aria-expanded={hits.length > 0}
              aria-controls={`${id}-list`}
              aria-activedescendant={sel >= 0 ? `${id}-o${sel}` : undefined}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") setOpen(false);
                else if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setSel((i) => Math.min(hits.length - 1, i + 1));
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setSel((i) => Math.max(-1, i - 1));
                }
              }}
            />
          </form>
          <ul id={`${id}-list`} role="listbox" aria-label="Results">
            {hits.map((h, i) => (
              <li key={h.href + h.label} id={`${id}-o${i}`} role="option" aria-selected={i === sel}>
                <Link href={h.href} onClick={() => setOpen(false)}>
                  <b><Hl text={h.label} q={q} /></b>
                  <small>
                    <span className="ssearch-kind">{KIND[h.kind]}</span> {h.sub}
                  </small>
                </Link>
              </li>
            ))}
          </ul>
          {q.trim().length >= 2 && hits.length === 0 && <p className="tnote">Nothing found for &ldquo;{q}&rdquo;.</p>}
        </div>
      )}
    </div>
  );
}

/** The typed text, marked inside a result's name. */
function Hl({ text, q }: { text: string; q: string }) {
  const n = q.trim().toLowerCase();
  const i = n ? text.toLowerCase().indexOf(n) : -1;
  if (i < 0) return <>{text}</>;
  return <>{text.slice(0, i)}<mark>{text.slice(i, i + n.length)}</mark>{text.slice(i + n.length)}</>;
}
