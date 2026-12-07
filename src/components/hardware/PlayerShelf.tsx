"use client";
/**
 * The player trophy shelf: three rows of pills (marquee awards, yearly selections, counters), each with the award's
 * emblem on a metal coin, drawn in the look an admin picked (./pill-looks; Metal tag by default). Each pill opens a
 * drawer under its row listing what it counts: season, week, team and points, newest first. Esc or the pill closes
 * it and focus goes back to the pill. The pills are worked out on the server (lib/hardware/player-shelf).
 */
import Link from "next/link";
import { useRef, useState } from "react";
import type { PillIcon, PillStyle, ShelfRow } from "@/lib/hardware/player-shelf";
import { PillFace } from "./emblems";
import type { PillLook } from "./pill-looks";

export type ShelfViewEntry = { key: string; season: number; week: number | null; team: string; pts: string; note: string; href: string };
export type ShelfViewPill = { key: string; name: string; label: string; short: string; year: number | null; emblem: string; style: PillStyle; icon: PillIcon; count: number; grouped: boolean; retired: boolean; awardHref: string; entries: ShelfViewEntry[] };
export type ShelfViewRow = { row: ShelfRow; title: string; pills: ShelfViewPill[] };

/** Pill metal: marquee gold foil, yearly cream, counters bronze to dynasty. */
export const metalOf = (s: PillStyle) => (s === "gold-foil" ? "foil" : s === "cream-outline" ? "cream" : s);

export function PlayerShelf({ rows, look }: { rows: ShelfViewRow[]; look: PillLook }) {
  const [open, setOpen] = useState<string | null>(null);
  const pills = useRef(new Map<string, HTMLButtonElement>());
  if (!rows.length) return null;
  const close = (key: string) => {
    setOpen(null);
    pills.current.get(key)?.focus();
  };
  return (
    <div className="ld-trophy-shelf" data-look={look} aria-label="Player hardware">
      {rows.map((r) => {
        const cur = r.pills.find((p) => p.key === open);
        const drawerId = `ld-drawer-${r.row}`;
        return (
          <div key={r.row} className={`ld-shelf-row ld-shelf-row--${r.row}`}>
            <h3 className="ld-shelf-title">{r.title}</h3>
            <div className="ld-pills">
              {r.pills.map((p) => (
                <button
                  key={p.key}
                  ref={(el) => {
                    if (el) pills.current.set(p.key, el);
                    else pills.current.delete(p.key);
                  }}
                  type="button"
                  className={`ld-pill ld-pill--${metalOf(p.style)}${p.retired ? " ld-pill--retired" : ""}`}
                  aria-expanded={open === p.key}
                  aria-controls={drawerId}
                  aria-label={`${p.name}${p.grouped ? `, ${p.count} times` : ""}${p.retired ? ", retired award" : ""}`}
                  onClick={() => setOpen(open === p.key ? null : p.key)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape" && open === p.key) close(p.key);
                  }}
                >
                  <PillFace look={look} emblem={p.emblem} metal={metalOf(p.style)} short={p.short} year={p.year} count={p.grouped ? p.count : null} retired={p.retired} />
                </button>
              ))}
            </div>
            <div
              id={drawerId}
              className="ld-pill-drawer"
              hidden={!cur}
              onKeyDown={(e) => {
                if (e.key === "Escape" && cur) close(cur.key);
              }}
            >
              {cur && (
                <>
                  <div className="ld-drawer-head">
                    <b>{cur.name}</b>
                    <span>{cur.entries.length === 1 ? "1 time" : `${cur.entries.length} times`}</span>
                    <Link href={cur.awardHref}>About this award</Link>
                  </div>
                  <ul className="ld-drawer-list">
                    {cur.entries.map((e) => (
                      <li key={e.key}>
                        <Link className="s" href={e.href}>{e.season}{e.week != null ? ` · Wk ${e.week}` : ""}</Link>
                        <span className="t">{e.team}{e.note && <small>{e.note}</small>}</span>
                        <span className="p">{e.pts} pts</span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
