"use client";
/**
 * Interactive pieces from the UI Moments round (template: ui-designs/ui-moments/). Every piece renders its final
 * text on the server first, so the numbers are right with no script, and all motion stops for reduced motion.
 *
 * - Leaf: the sliding block behind the picked button of a segmented control.
 * - MomentsRuntime (mounted once in the site layout): tap ripples,
 *   the scroll read meter, the toast host and the "/" search shortcut.
 * - Odo: digits that roll into place once, when first seen.
 * - CopyButton, toast(): copy a line, confirm with a toast.
 * - TeamFiles: a drawer (bottom sheet on phones, side panel on wide screens) with one team's season.
 * - WeekStepper: a rolling week number with − / + and a notched slider.
 * - TeachTip: a "?" that explains a column in place.
 * - PickCards: radio cards that show one team's panel at a time.
 * - HeatModes: Points / Result switch for the heat grid.
 */
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";

const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- toast ---------- */
export function toast(msg: string) {
  window.dispatchEvent(new CustomEvent("ld-toast", { detail: msg }));
}

function ToastHost() {
  const [items, setItems] = useState<{ id: number; msg: string; out?: boolean }[]>([]);
  useEffect(() => {
    let n = 0;
    const on = (e: Event) => {
      const id = ++n;
      setItems((x) => [...x.slice(-2), { id, msg: String((e as CustomEvent).detail) }]);
      setTimeout(() => setItems((x) => x.map((t) => (t.id === id ? { ...t, out: true } : t))), 2200);
      setTimeout(() => setItems((x) => x.filter((t) => t.id !== id)), 2550);
    };
    window.addEventListener("ld-toast", on);
    return () => window.removeEventListener("ld-toast", on);
  }, []);
  return (
    <div className="toasts" role="status" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} className={t.out ? "toast out" : "toast"}>
          <i aria-hidden />
          <span>{t.msg}</span>
        </div>
      ))}
    </div>
  );
}

/* ---------- runtime: leaf, ripple, read meter, shortcut ---------- */
/** The sliding block a segmented control renders as its first child (React owns it; the runtime only moves it). */
export function Leaf() {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const leaf = ref.current;
    const seg = leaf?.parentElement;
    if (!leaf || !seg) return;
    let t: ReturnType<typeof setTimeout> | undefined;
    const soon = () => {
      clearTimeout(t);
      t = setTimeout(() => placeLeaf(leaf), 20);
    };
    placeLeaf(leaf);
    document.fonts?.ready.then(() => placeLeaf(leaf));
    const mo = new MutationObserver(soon);
    mo.observe(seg, { subtree: true, attributes: true, attributeFilter: ["aria-selected", "aria-pressed", "aria-current"] });
    const ro = new ResizeObserver(soon);
    ro.observe(seg);
    return () => {
      mo.disconnect();
      ro.disconnect();
      clearTimeout(t);
    };
  }, []);
  return <span ref={ref} className="leaf" aria-hidden="true" />;
}

function placeLeaf(leaf: HTMLElement) {
  const seg = leaf.parentElement;
  if (!seg) return;
  const sel = seg.querySelector<HTMLElement>(':scope > [aria-selected="true"], :scope > [aria-pressed="true"], :scope > [aria-current="page"]');
  if (!sel || !sel.offsetWidth) {
    leaf.style.opacity = "0";
    return;
  }
  leaf.style.opacity = "1";
  leaf.style.width = `${sel.offsetWidth}px`;
  leaf.style.height = `${sel.offsetHeight}px`;
  leaf.style.transform = `translate(${sel.offsetLeft}px, ${sel.offsetTop}px)`;
  // Keep the picked one in view when the row scrolls sideways (phones).
  if (seg.scrollWidth > seg.clientWidth + 1) {
    const left = sel.offsetLeft - (seg.clientWidth - sel.offsetWidth) / 2;
    seg.scrollTo({ left, behavior: reduced() ? "auto" : "smooth" });
  }
}

export function MomentsRuntime() {
  const meter = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const down = (e: PointerEvent) => {
      const b = (e.target as Element).closest<HTMLElement>(".btn, .seg > button, .seg > a, .ssearch-btn, .copyb, .wstep button, .tf-open");
      if (!b || reduced()) return;
      const r = b.getBoundingClientRect();
      const s = Math.max(r.width, r.height) * 2;
      const sp = document.createElement("span");
      sp.className = "rip";
      sp.style.cssText = `width:${s}px;height:${s}px;left:${e.clientX - r.left - s / 2}px;top:${e.clientY - r.top - s / 2}px`;
      if (getComputedStyle(b).position === "static") b.style.position = "relative";
      b.classList.add("rp");
      b.append(sp);
      setTimeout(() => sp.remove(), 600);
    };
    const scroll = () => {
      const h = document.documentElement;
      meter.current?.style.setProperty("--p", String(h.scrollTop / Math.max(1, h.scrollHeight - h.clientHeight)));
    };
    const key = (e: KeyboardEvent) => {
      const el = document.activeElement as HTMLElement | null;
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey || (el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable))) return;
      const b = document.querySelector<HTMLButtonElement>(".ssearch-btn");
      if (b && b.getAttribute("aria-expanded") !== "true") {
        e.preventDefault();
        b.click();
      }
    };
    document.addEventListener("pointerdown", down);
    window.addEventListener("scroll", scroll, { passive: true });
    window.addEventListener("keydown", key);
    scroll();
    return () => {
      document.removeEventListener("pointerdown", down);
      window.removeEventListener("scroll", scroll);
      window.removeEventListener("keydown", key);
    };
  }, []);
  return (
    <>
      <div className="readmeter" ref={meter} aria-hidden />
      <ToastHost />
    </>
  );
}

/* ---------- odometer ---------- */
const DIGITS = "0123456789".split("");

/** Text whose digits roll into place the first time it scrolls into view. The text itself never changes. */
export function Odo({ text, className }: { text: string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [roll, setRoll] = useState<"off" | "zero" | "go">("off");
  const shown = useRef("");
  useEffect(() => {
    if (reduced() || shown.current === text) return;
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver((es) => {
      if (!es.some((e) => e.isIntersecting)) return;
      io.disconnect();
      shown.current = text;
      setRoll("zero");
      requestAnimationFrame(() => requestAnimationFrame(() => setRoll("go")));
    });
    io.observe(el);
    return () => io.disconnect();
  }, [text]);
  if (roll === "off") return <span ref={ref} className={className}>{text}</span>;
  return (
    <span ref={ref} className={`odo ${className ?? ""}`}>
      <span className="sr">{text}</span>
      {[...text].map((ch, i) =>
        /\d/.test(ch) ? (
          <span key={i} className="odo-d" aria-hidden style={{ transform: `translateY(-${roll === "go" ? Number(ch) * 10 : 0}%)`, transitionDelay: `${i * 30}ms` }}>
            {DIGITS.map((d) => <span key={d}>{d}</span>)}
          </span>
        ) : (
          <span key={i} className="odo-c" aria-hidden>{ch}</span>
        ),
      )}
    </span>
  );
}

/* ---------- copy ---------- */
export function CopyButton({ text, label = "Copy", done = "Score copied" }: { text: string; label?: string; done?: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button
      type="button"
      className={ok ? "copyb ok" : "copyb"}
      aria-label={`${label}: ${text}`}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setOk(true);
          toast(done);
          setTimeout(() => setOk(false), 1600);
        } catch {
          toast("Copying isn't allowed here");
        }
      }}
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V5a2 2 0 0 1 2-2h10" /></svg>
      <span>{ok ? "Copied" : label}</span>
    </button>
  );
}

/* ---------- team files (drawer) ---------- */
/**
 * One drawer for a set of team files. Any element with data-file="<key>" inside `children` opens that file when
 * clicked (a click on a link inside it still follows the link). Keyboard users get a real button per row.
 */
export function TeamFiles({ files, children }: { files: Record<string, { title: string; body: ReactNode }>; children: ReactNode }) {
  const [open, setOpen] = useState<string | null>(null);
  const [shown, setShown] = useState(false);
  const back = useRef<HTMLElement | null>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const close = () => {
    setShown(false);
    setTimeout(() => setOpen(null), reduced() ? 0 : 400);
    back.current?.focus();
  };
  useEffect(() => {
    if (!open) return;
    requestAnimationFrame(() => setShown(true));
    document.body.style.overflow = "hidden";
    const key = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", key);
    setTimeout(() => sheet.current?.querySelector<HTMLElement>(".tf-close")?.focus(), 60);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", key);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  // Swipe the sheet down to close it (phones).
  useEffect(() => {
    const d = sheet.current;
    if (!d || !open) return;
    let y0: number | null = null;
    const start = (e: TouchEvent) => { if (d.scrollTop <= 0) y0 = e.touches[0]!.clientY; };
    const move = (e: TouchEvent) => { if (y0 !== null) { const dy = e.touches[0]!.clientY - y0; if (dy > 0) d.style.transform = `translateY(${dy}px)`; } };
    const end = (e: TouchEvent) => { if (y0 === null) return; const dy = e.changedTouches[0]!.clientY - y0; d.style.transform = ""; y0 = null; if (dy > 110) close(); };
    d.addEventListener("touchstart", start, { passive: true });
    d.addEventListener("touchmove", move, { passive: true });
    d.addEventListener("touchend", end);
    return () => { d.removeEventListener("touchstart", start); d.removeEventListener("touchmove", move); d.removeEventListener("touchend", end); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const f = open ? files[open] : null;
  return (
    <div
      onClick={(e) => {
        const t = e.target as HTMLElement;
        if (t.closest("a")) return;
        const el = t.closest<HTMLElement>("[data-file]");
        if (el?.dataset.file && files[el.dataset.file]) {
          back.current = el.querySelector<HTMLElement>(".tf-open") ?? el;
          setOpen(el.dataset.file);
        }
      }}
    >
      {children}
      {f && (
        <>
          <div className={shown ? "tf-scrim on" : "tf-scrim"} onClick={close} />
          <div ref={sheet} className={shown ? "tf-sheet on" : "tf-sheet"} role="dialog" aria-modal="true" aria-labelledby={titleId}>
            <div className="tf-grab" aria-hidden />
            <div className="tf-head">
              <h2 id={titleId}>{f.title}</h2>
              <button type="button" className="btn tf-close" onClick={close} aria-label="Close">✕</button>
            </div>
            <div className="tf-body">{f.body}</div>
          </div>
        </>
      )}
    </div>
  );
}

/** The button inside a row that opens its team file (rows open on a tap too). */
export function TeamFileButton({ name }: { name: string }) {
  return (
    <button type="button" className="tf-open" aria-label={`Open ${name}'s season`}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden><path d="m9 6 6 6-6 6" /></svg>
    </button>
  );
}

/* ---------- week stepper ---------- */
export function WeekStepper({ weeks, week, labelOf, param = "week", keep }: { weeks: number[]; week: number; labelOf?: Record<number, string>; param?: string; keep?: Record<string, string> }) {
  const router = useRouter();
  const path = usePathname() ?? "/";
  const [w, setW] = useState(week);
  useEffect(() => setW(week), [week]);
  const i = Math.max(0, weeks.indexOf(w));
  const go = (n: number) => {
    const next = weeks[Math.max(0, Math.min(weeks.length - 1, n))]!;
    setW(next);
    const q = new URLSearchParams(window.location.search);
    q.set(param, String(next));
    for (const [k, v] of Object.entries(keep ?? {})) q.set(k, v);
    router.replace(`${path}?${q}`, { scroll: false });
  };
  const label = labelOf?.[w] ?? String(w).padStart(2, "0");
  return (
    <div className="wpick">
      <div className="wstep" role="group" aria-label="Week">
        <button type="button" onClick={() => go(i - 1)} disabled={i === 0} aria-label="Previous week">−</button>
        <div className="wstep-n">
          <small>Week</small>
          <Odo key={label} text={label} />
        </div>
        <button type="button" onClick={() => go(i + 1)} disabled={i === weeks.length - 1} aria-label="Next week">+</button>
      </div>
      <label className="wslide">
        <span className="sr">Week</span>
        <input type="range" min={0} max={weeks.length - 1} step={1} value={i} onChange={(e) => go(Number(e.target.value))} aria-valuetext={`Week ${weeks[i]}`} />
        <span className="wticks" aria-hidden>
          {weeks.map((x) => <span key={x}>{labelOf?.[x] ?? x}</span>)}
        </span>
      </label>
    </div>
  );
}

/* ---------- teaching popover ---------- */
export function TeachTip({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const id = useId();
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  useEffect(() => {
    if (!open) return;
    const place = () => {
      const r = btn.current!.getBoundingClientRect();
      const w = pop.current?.offsetWidth ?? 280;
      setPos({ left: Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2)), top: r.bottom + 8 });
    };
    place();
    const away = (e: Event) => {
      const t = e.target as Node;
      if (!pop.current?.contains(t) && !btn.current?.contains(t)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        btn.current?.focus();
      }
    };
    document.addEventListener("pointerdown", away);
    window.addEventListener("keydown", key);
    window.addEventListener("scroll", place, { passive: true, capture: true });
    window.addEventListener("resize", place);
    return () => {
      document.removeEventListener("pointerdown", away);
      window.removeEventListener("keydown", key);
      window.removeEventListener("scroll", place, { capture: true });
      window.removeEventListener("resize", place);
    };
  }, [open]);
  return (
    <>
      <button ref={btn} type="button" className="qtip" aria-expanded={open} aria-controls={id} aria-label={`What is ${title}?`} onClick={(e) => { e.stopPropagation(); setOpen((x) => !x); }}>?</button>
      {open && (
        <div ref={pop} id={id} role="dialog" aria-label={title} className="qpop" style={pos ? { left: pos.left, top: pos.top } : { visibility: "hidden" }}>
          <b>{title}</b>
          <span>{children}</span>
        </div>
      )}
    </>
  );
}

/* ---------- radio cards ---------- */
export function PickCards({ label, cards, panels }: { label: string; cards: { key: string; head: ReactNode }[]; panels: Record<string, ReactNode> }) {
  const [on, setOn] = useState(cards[0]?.key);
  const name = useId();
  return (
    <>
      <div className="pcards" role="radiogroup" aria-label={label}>
        {cards.map((c) => (
          <label key={c.key} className="pcard">
            <input type="radio" name={name} value={c.key} checked={on === c.key} onChange={() => setOn(c.key)} />
            <span className="pdot" aria-hidden />
            {c.head}
          </label>
        ))}
      </div>
      {on && <div className="ppanel" key={on}>{panels[on]}</div>}
    </>
  );
}

/* ---------- heat grid modes ---------- */
export function HeatModes({ low, high, children }: { low: string; high: string; children: ReactNode }) {
  const [mode, setMode] = useState<"pts" | "res">("pts");
  return (
    <div className={`heatwrap ${mode}`}>
      <div className="seg has-leaf" role="group" aria-label="Colour cells by">
        <Leaf />
        <button type="button" aria-pressed={mode === "pts"} onClick={() => setMode("pts")}>Points</button>
        <button type="button" aria-pressed={mode === "res"} onClick={() => setMode("res")}>Result</button>
      </div>
      {children}
      <p className="heat-key">
        {mode === "pts" ? (
          <><span>{low}</span><i aria-hidden /><span>{high}</span><span>Darker is lower. Tap a score for that week&rsquo;s results.</span></>
        ) : (
          <><span className="w">■ Won</span><span className="l">■ Lost</span><span>Tap a score for that week&rsquo;s results.</span></>
        )}
      </p>
    </div>
  );
}
