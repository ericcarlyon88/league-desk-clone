"use client";
/**
 * <LockerRoom>: a wall of steel lockers, one per owner. Banners hang at the top of each, title trophies stand on the
 * shelf, the door counts everything else. Open one to see its highlights; "Show everything" lists the lot.
 */
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Locker, LockerGroup, LockerItem } from "@/lib/hardware/lockers";

const Svg = ({ html, className }: { html: string; className?: string }) => <span className={className} aria-hidden dangerouslySetInnerHTML={{ __html: html }} />;

/** "2014–16, 2019" from sorted years. */
function span(ys: number[]): string {
  const out: string[] = [];
  let a: number | null = null, b: number | null = null;
  const push = () => a !== null && out.push(a === b ? String(a) : `${a}–${String(b).slice(2)}`);
  for (const y of ys) {
    if (a === null) a = b = y;
    else if (y === b! + 1) b = y;
    else {
      push();
      a = b = y;
    }
  }
  push();
  return out.join(", ");
}

const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0");

function Icon({ icons, id }: { icons: Record<string, string>; id: string }) {
  return icons[id] ? <Svg className="lk-ic" html={icons[id]} /> : <span className="lk-ic"><i className="lk-disc" /></span>;
}

function Cards({ items, icons, hi }: { items: (LockerItem & { rarity?: number })[]; icons: Record<string, string>; hi?: boolean }) {
  return (
    <div className="lk-grid">
      {items.map((x) => (
        <div key={x.id + x.name} className={hi ? "lk-aw hi" : "lk-aw"} title={x.reasons.slice(0, 12).join("\n")}>
          <Icon icons={icons} id={x.id} />
          <div>
            <b>{x.name}<span className="x">×{x.count}</span></b>
            <div className="yrs">{span(x.years)}</div>
            {x.count === 1 && <div className="yrs">{x.reasons[0]?.replace(/^\d{4}( wk \d+)?: /, "")}</div>}
            {hi && x.rarity != null && <div className="rar">{x.rarity} ever awarded</div>}
          </div>
        </div>
      ))}
    </div>
  );
}

function LockerDoor({ o, icons, open, onOpen }: { o: Locker; icons: Record<string, string>; open: boolean; onOpen: () => void }) {
  const last = o.name.split(" ").slice(-1)[0];
  return (
    <button type="button" className={o.current ? "lk" : "lk former"} aria-pressed={open} aria-label={`Open ${o.name}'s locker`} onClick={onOpen}>
      <span className="lk-rail">
        {o.rail.length ? (
          o.rail.map((b) => (
            <span key={b.name} className="bn" title={`${b.name} ×${b.count}`}>
              <Svg html={b.svg} />
              {b.count > 1 && <>×{b.count}</>}
            </span>
          ))
        ) : (
          <span className="none">No banners yet</span>
        )}
      </span>
      <span className="lk-shelf">
        {o.cups.length ? (
          o.cups.map((c) => (
            <span key={c.id} className="cup" title={c.name}>
              <Icon icons={icons} id={c.id} />×{c.count}
            </span>
          ))
        ) : (
          <span className="none">No titles yet</span>
        )}
      </span>
      <span className="lk-vents" />
      <span className="lk-door">
        {o.door.map(([k, v]) => (
          <span key={k}>
            {v}
            <small>{k}</small>
          </span>
        ))}
      </span>
      <span className="lk-plate" style={{ "--oc": o.color } as React.CSSProperties} title={o.score != null ? "Hardware Score" : undefined}>
        {o.logo && (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="lk-logo" src={o.logo} width={28} height={28} alt="" loading="lazy" />
        )}
        <b>{last}</b>
        {o.score != null && <i>{signed(o.score)}</i>}
      </span>
    </button>
  );
}

type Extra = { banners: string[]; groups: LockerGroup[]; icons: Record<string, string> };

export function LockerRoom({ lockers, icons: given }: { lockers: Locker[]; icons: Record<string, string> }) {
  const [openId, setOpenId] = useState(lockers[0]?.id);
  const [view, setView] = useState<"wall" | "list">("wall");
  const panel = useRef<HTMLElement>(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    panel.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  }, [openId]);
  // Rafters and full lists for lockers other than the first arrive when the locker is opened.
  const [extra, setExtra] = useState<Record<number, Extra>>({});
  const icons = useMemo(() => Object.assign({}, given, ...Object.values(extra).map((e) => e.icons)) as Record<string, string>, [given, extra]);
  const [everything, setEverything] = useState(false);
  useEffect(() => {
    setEverything(false);
    const x = lockers.find((l) => l.id === openId);
    if (!x || x.full || extra[x.id]) return;
    let live = true;
    fetch(`/api/lockers/${x.id}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: Extra | null) => {
        if (live && d?.banners) setExtra((m) => ({ ...m, [x.id]: d }));
      })
      .catch(() => {});
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openId, lockers]);
  const o = lockers.find((x) => x.id === openId);
  const banners = o ? (o.full ? o.banners : (extra[o.id]?.banners ?? [])) : [];
  const groups = o ? (o.full ? o.groups : (extra[o.id]?.groups ?? [])) : [];
  const active = lockers.filter((x) => x.current), former = lockers.filter((x) => !x.current);
  const door = (x: Locker) => <LockerDoor key={x.id} o={x} icons={icons} open={x.id === openId} onOpen={() => setOpenId(x.id)} />;
  const row = (x: Locker) => (
    <button key={x.id} type="button" className={x.current ? "lk-row" : "lk-row former"} aria-pressed={x.id === openId} onClick={() => setOpenId(x.id)}>
      <i style={{ background: x.color }} aria-hidden>{x.initials}</i>
      <b>{x.name}</b>
      <span>{x.cups.map((c) => `${c.count} ${c.id === "the-champs-cup" ? (c.count > 1 ? "titles" : "title") : c.id === "runner-up" ? "runner-up" : "third"}`).join(" · ") || "No titles yet"}</span>
      <span className="n">{x.rail.reduce((a, b) => a + b.count, 0)} banners · {x.total} trophies</span>
    </button>
  );
  const wall = (xs: Locker[]) => (view === "wall" ? <div className="lk-wall">{xs.map(door)}</div> : <div className="lk-list">{xs.map(row)}</div>);
  const allLeague = o?.door[0]?.[1] ?? 0;

  return (
    <div className="lockers">
      <div className="lk-bar">
        <h3 className="subhead">Active owners</h3>
        <div className="seg" role="group" aria-label="Locker view">
          <button type="button" aria-pressed={view === "wall"} onClick={() => setView("wall")}>Lockers</button>
          <button type="button" aria-pressed={view === "list"} onClick={() => setView("list")}>List</button>
        </div>
      </div>
      {wall(active)}
      {o && (
        <section className="lk-open" ref={panel} aria-live="polite" aria-label={`${o.name}'s locker`}>
          <div className="lk-ohead">
            <div>
              <div className="nm">{o.name}</div>
              <div className="sub">
                {o.current ? "Owner since " : "Owned from "}
                {o.since} · {o.seasons} seasons · {o.total} pieces of hardware · <Link href={`/owners/${o.id}#cabinet`}>Owner page</Link>
              </div>
            </div>
            <div className="lk-stats">
              {o.score != null && <div><b>{signed(o.score)}</b><span>Hardware Score</span></div>}
              {o.score != null ? <div><b>{o.rank ? `#${o.rank}` : "—"}</b><span>Rank</span></div> : <div><b>{o.total}</b><span>Trophies</span></div>}
              <div><b>{o.bannerCount}</b><span>Banners</span></div>
              <div><b>{allLeague}</b><span>All-League</span></div>
            </div>
          </div>
          {o.bannerCount > 0 && (
            <div className="lk-sec">
              <h4>Banners</h4>
              <div className="lk-rafters" style={{ minHeight: 216 }}>{banners.map((b, i) => <Svg key={i} html={b} />)}</div>
            </div>
          )}
          {o.highlights.length > 0 ? (
            <div className="lk-sec">
              <h4>Highlights</h4>
              <Cards items={o.highlights} icons={icons} hi />
            </div>
          ) : (
            <p className="muted lk-sec">Nothing here yet.</p>
          )}
          {o.total > 0 && (
            <details className="lk-more" key={o.id} onToggle={(e) => setEverything(e.currentTarget.open)}>
              <summary>Show everything ({o.total} pieces)</summary>
              {everything &&
                groups.map((g) => (
                  <div key={g.title} className="lk-sec">
                    <h4>{g.title}</h4>
                    <Cards items={g.items} icons={icons} />
                  </div>
                ))}
            </details>
          )}
        </section>
      )}
      {former.length > 0 && (
        <>
          <h3 className="subhead" style={{ marginTop: 32 }}>Retired lockers</h3>
          {wall(former)}
        </>
      )}
    </div>
  );
}
