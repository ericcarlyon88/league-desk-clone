"use client";
/**
 * The Articles page order editor: Top stories plus one list per week. Drag a row (mouse or touch) or use its
 * buttons; nothing changes on the site until Save. An article can move into Top stories and back to its own week,
 * never into another week.
 */
import { useMemo, useRef, useState } from "react";

export type OrderItem = { id: number; title: string; type: string; typeLabel: string; date: string; href: string; home: string; homeLabel: string };
type Section = { key: string; label: string; items: OrderItem[] };
const TOP = "top";

export function OrderEditor({ action, top: top0, sections: sections0 }: { action: (form: FormData) => Promise<void>; top: OrderItem[]; sections: Section[] }) {
  const [lists, setLists] = useState<Record<string, OrderItem[]>>(() => ({ [TOP]: top0, ...Object.fromEntries(sections0.map((s) => [s.key, s.items])) }));
  const [drag, setDrag] = useState<{ id: number; from: string } | null>(null);
  const [over, setOver] = useState<{ list: string; index: number } | null>(null);
  const [open, setOpen] = useState<Record<string, boolean>>(() => Object.fromEntries(sections0.map((s, i) => [s.key, i < 3])));
  const start = useRef(JSON.stringify({ [TOP]: top0.map((a) => a.id), ...Object.fromEntries(sections0.map((s) => [s.key, s.items.map((a) => a.id)])) }));
  const ids = useMemo(() => Object.fromEntries(Object.entries(lists).map(([k, v]) => [k, v.map((a) => a.id)])), [lists]);
  const dirty = JSON.stringify(ids) !== start.current;
  const [live, setLive] = useState("");

  /** Moves one article to `list` at `index` (its own week or Top stories only). */
  const move = (id: number, from: string, to: string, index: number) => {
    setLists((cur) => {
      const item = cur[from]?.find((a) => a.id === id);
      if (!item || (to !== TOP && to !== item.home)) return cur;
      const next = { ...cur, [from]: cur[from]!.filter((a) => a.id !== id) };
      const dest = [...(next[to] ?? [])];
      dest.splice(Math.max(0, Math.min(index, dest.length)), 0, item);
      next[to] = dest;
      setLive(`${item.title}: ${to === TOP ? "Top stories" : item.homeLabel}, position ${Math.min(index, dest.length - 1) + 1} of ${dest.length}`);
      return next;
    });
  };
  const step = (list: string, i: number, d: -1 | 1) => {
    const a = lists[list]![i]!;
    move(a.id, list, list, i + d);
  };
  const toTop = (list: string, i: number) => move(lists[list]![i]!.id, list, TOP, lists[TOP]!.length);
  const back = (i: number) => {
    const a = lists[TOP]![i]!;
    move(a.id, TOP, a.home, 0);
    setOpen((o) => ({ ...o, [a.home]: true }));
  };
  const canDrop = (list: string) => !!drag && (list === TOP || lists[drag.from]?.find((a) => a.id === drag.id)?.home === list);

  const onDragOver = (list: string, index: number) => (e: React.DragEvent) => {
    if (!canDrop(list)) return;
    e.preventDefault();
    e.stopPropagation();
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const after = e.clientY > r.top + r.height / 2;
    setOver({ list, index: index + (after ? 1 : 0) });
  };
  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (drag && over) {
      const same = drag.from === over.list;
      const at = lists[drag.from]!.findIndex((a) => a.id === drag.id);
      move(drag.id, drag.from, over.list, same && at < over.index ? over.index - 1 : over.index);
    }
    setDrag(null);
    setOver(null);
  };

  const row = (list: string, a: OrderItem, i: number, n: number) => (
    <li
      key={a.id}
      className={`ord-row t-${a.type}${drag?.id === a.id ? " dragging" : ""}${over?.list === list && over.index === i ? " drop-before" : ""}${over?.list === list && over.index === n && i === n - 1 ? " drop-after" : ""}`}
      draggable
      onDragStart={(e) => {
        setDrag({ id: a.id, from: list });
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", String(a.id));
      }}
      onDragEnd={() => {
        setDrag(null);
        setOver(null);
      }}
      onDragOver={onDragOver(list, i)}
      onDrop={onDrop}
    >
      <span className="grip" aria-hidden title="Drag to move">⋮⋮</span>
      <span className="pos" aria-hidden>{i + 1}</span>
      <span className="what">
        <span className="kicker"><i className={`tdot t-${a.type}`} aria-hidden /> {a.typeLabel}{list === TOP ? <> · {a.homeLabel}</> : null}</span>
        <a href={a.href} target="_blank" rel="noreferrer" className="ttl">{a.title}</a>
        <span className="muted when">{a.date}</span>
      </span>
      <span className="acts">
        <button type="button" className="btn sm" onClick={() => step(list, i, -1)} disabled={i === 0} aria-label={`Move ${a.title} up`}>↑</button>
        <button type="button" className="btn sm" onClick={() => step(list, i, 1)} disabled={i === n - 1} aria-label={`Move ${a.title} down`}>↓</button>
        {list === TOP ? (
          <button type="button" className="btn sm" onClick={() => back(i)}>Back to {a.homeLabel.replace(/^\d+ · /, "")}</button>
        ) : (
          <button type="button" className="btn sm" onClick={() => toTop(list, i)}>★ Top story</button>
        )}
      </span>
    </li>
  );

  const box = (key: string, label: React.ReactNode, note?: string) => {
    const items = lists[key] ?? [];
    return (
      <ol
        className={`ord-list${canDrop(key) ? " can-drop" : ""}`}
        aria-label={typeof label === "string" ? label : "Top stories"}
        onDragOver={(e) => {
          if (!canDrop(key)) return;
          e.preventDefault();
          if (!items.length) setOver({ list: key, index: 0 });
        }}
        onDrop={onDrop}
      >
        {items.length ? items.map((a, i) => row(key, a, i, items.length)) : <li className="ord-empty">{note}</li>}
      </ol>
    );
  };

  return (
    <form action={action} className="ord">
      <input type="hidden" name="order" value={JSON.stringify({ top: ids[TOP], sections: Object.fromEntries(Object.entries(ids).filter(([k]) => k !== TOP)) })} />
      <div className="ord-bar" role="region" aria-label="Save">
        <span className={dirty ? "sstat" : "sstat muted"}><span className={`sdot ${dirty ? "warn" : "pos"}`} aria-hidden /> {dirty ? "Unsaved changes" : "Saved: this is the order readers see"}</span>
        <button className="btn primary" type="submit" disabled={!dirty}>Save order</button>
      </div>
      <p className="sr" aria-live="polite">{live}</p>

      <section className="ord-top">
        <h2 className="subhead">★ Top stories <span className="muted">· shown first, the first one large</span></h2>
        {box(TOP, "Top stories", "No Top stories. Use ★ Top story on any article, or drag one here.")}
      </section>

      {sections0.map((s) => {
        const n = lists[s.key]?.length ?? 0;
        return (
          <details key={s.key} className="ord-sec" open={open[s.key]} onToggle={(e) => setOpen((o) => ({ ...o, [s.key]: (e.target as HTMLDetailsElement).open }))}>
            <summary>
              <span className="t">{s.label}</span>
              <span className="c">{n} {n === 1 ? "article" : "articles"}</span>
            </summary>
            {box(s.key, s.label, "Every article from this week is in Top stories.")}
          </details>
        );
      })}
    </form>
  );
}
