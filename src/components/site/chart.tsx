"use client";
/**
 * Line chart for a few series over integer x (weeks or seasons).
 *
 * - Each series can carry its own colour (owner colours); with no colour it uses the site's gold.
 * - End labels are spread apart so they never sit on top of each other.
 * - With more than one coloured series, a legend lets the reader focus one line (the others fade and lose their
 *   labels). `focus` sets the starting focus, e.g. the team picked on the Stats page.
 */
import { useState } from "react";

export type Series = { name: string; values: (number | null)[]; color?: string };
export type YFormat = "pct" | "int" | "dec1" | "rank";

const ordinal = (k: number) => { const s = ["th", "st", "nd", "rd"], v = k % 100; return `${k}${s[(v - 20) % 10] ?? s[v] ?? s[0]}`; };

const fmt = (kind: YFormat, v: number) => (kind === "pct" ? `${Math.round(v * 100)}%` : kind === "dec1" ? v.toFixed(1) : kind === "rank" ? ordinal(Math.round(v)) : v.toFixed(0));

/** Spread label positions so neighbours are at least `gap` apart, staying inside [lo, hi]. Keeps the input order. */
export function spreadLabels(ys: number[], gap: number, lo: number, hi: number): number[] {
  const order = ys.map((y, i) => ({ y, i })).sort((a, b) => a.y - b.y || a.i - b.i);
  const pos = order.map((o) => o.y);
  for (let k = 1; k < pos.length; k++) pos[k] = Math.max(pos[k]!, pos[k - 1]! + gap);
  const over = (pos[pos.length - 1] ?? lo) - hi;
  if (over > 0) for (let k = 0; k < pos.length; k++) pos[k]! -= over;
  for (let k = 0; k < pos.length; k++) pos[k] = Math.max(pos[k]!, lo + k * gap);
  const out = Array<number>(ys.length);
  order.forEach((o, k) => (out[o.i] = pos[k]!));
  return out;
}

export function LineChart({
  series,
  xLabels,
  yFormat,
  height = 240,
  label,
  highlight,
  focus: initialFocus,
  yDomain,
  legend,
  multi,
  invert,
}: {
  series: Series[];
  xLabels: string[];
  yFormat: YFormat;
  height?: number;
  label: string;
  /** Draw only this series strongly (the rest stay quiet, unlabelled). */
  highlight?: string;
  /** Series focused at first (one, or several with `multi`); the reader can change it with the legend. */
  focus?: string | string[];
  /** Fixed y range, e.g. [0, 1] for chances. */
  yDomain?: [number, number];
  /** Show the legend (default: when there are two or more coloured series). */
  legend?: boolean;
  /** Let the reader pick several lines to compare, not just one. */
  multi?: boolean;
  /** Smaller is better and drawn at the top (ranks). */
  invert?: boolean;
}) {
  const [sel, setSel] = useState<string[]>(Array.isArray(initialFocus) ? initialFocus : initialFocus ? [initialFocus] : []);
  const focus = sel[0];
  const W = 720, H = height, L = 56, R = 150, T = 12, B = 28, GAP = 15;
  const all = series.flatMap((s) => s.values.filter((v): v is number => v !== null));
  if (!all.length) return null;
  let min: number, max: number;
  if (yDomain) [min, max] = yDomain;
  else {
    min = Math.min(...all);
    max = Math.max(...all);
    if (min === max) { min -= 1; max += 1; }
    const span = max - min;
    min -= span * 0.08;
    max += span * 0.08;
  }
  const n = xLabels.length;
  const x = (i: number) => L + (n <= 1 ? 0 : (i * (W - L - R)) / (n - 1));
  if (yFormat === "rank") { min = Math.min(...all); max = Math.max(...all); if (min === max) max = min + 1; }
  const y = (v: number) => T + (invert ? (v - min) / (max - min) : 1 - (v - min) / (max - min)) * (H - T - B);
  const ticks = yFormat === "rank" ? Array.from({ length: max - min + 1 }, (_, i) => min + i).filter((v, i, a) => a.length <= 8 || i % Math.ceil(a.length / 8) === 0 || v === max) : Array.from({ length: 5 }, (_, i) => min + ((max - min) * i) / 4);
  const every = Math.ceil(n / 10);
  const isQuiet = (s: Series) => (sel.length ? !sel.includes(s.name) : highlight !== undefined && s.name !== highlight);
  const pick = (name: string) => setSel((cur) => (cur.includes(name) ? cur.filter((x) => x !== name) : multi ? [...cur, name] : [name]));

  const drawn = series.map((s) => {
    const p = s.values.map((v, i) => (v === null ? null : ([x(i), y(v)] as const)));
    let d = "";
    p.forEach((q, i) => {
      if (q) d += `${d && p[i - 1] ? "L" : "M"}${q[0].toFixed(1)} ${q[1].toFixed(1)} `;
    });
    const lastI = p.map((q, i) => (q ? i : -1)).filter((i) => i >= 0).pop();
    return { s, d, end: lastI === undefined ? null : p[lastI]! };
  });
  const labelled = drawn.filter((g) => g.end && !isQuiet(g.s));
  const labelY = spreadLabels(labelled.map((g) => g.end![1] + 4), GAP, T + 8, H - B);
  const showLegend = legend ?? series.filter((s) => s.color).length > 1;
  const cut = (t: string) => (t.length > 18 ? `${t.slice(0, 17)}…` : t);

  return (
    <figure className="chartfig">
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} preserveAspectRatio="xMidYMid meet">
        {ticks.map((t) => (
          <g key={t}>
            <line className="grid-line" x1={L} x2={W - R} y1={y(t)} y2={y(t)} />
            <text x={L - 8} y={y(t) + 4} textAnchor="end">{fmt(yFormat, t)}</text>
          </g>
        ))}
        {xLabels.map((lab, i) => (i % every === 0 || i === n - 1 ? <text key={lab} x={x(i)} y={H - 8} textAnchor="middle">{lab}</text> : null))}
        {/* Quiet lines first so the strong ones sit on top. */}
        {[...drawn].sort((a, b) => Number(!isQuiet(a.s)) - Number(!isQuiet(b.s))).map((g) => (
          <path key={g.s.name} className={isQuiet(g.s) ? "series quiet" : "series"} d={g.d} style={g.s.color && !isQuiet(g.s) ? { stroke: g.s.color } : undefined} />
        ))}
        {labelled.map((g, k) => {
          const [ex, ey] = g.end!;
          const ly = labelY[k]!;
          return (
            <g key={g.s.name}>
              <circle className="dot" cx={ex} cy={ey} r="3.5" style={g.s.color ? { fill: g.s.color } : undefined} />
              {Math.abs(ly - 4 - ey) > 2 && <line x1={ex + 4} y1={ey} x2={ex + 14} y2={ly - 4} stroke={g.s.color ?? "var(--gold)"} strokeWidth="1" opacity="0.6" />}
              <text x={ex + 16} y={ly} style={{ fill: g.s.color ?? "var(--paper)" }}>{cut(g.s.name)}</text>
            </g>
          );
        })}
      </svg>
      {showLegend && (
        <figcaption className="legend" aria-label={multi ? "Pick lines to compare" : "Focus one line"}>
          {series.map((s) => (
            <button
              key={s.name}
              type="button"
              aria-pressed={sel.includes(s.name)}
              className={sel.length && !sel.includes(s.name) ? "dim" : undefined}
              onClick={() => pick(s.name)}
            >
              <i style={{ background: s.color ?? "var(--gold)" }} />
              {s.name}
            </button>
          ))}
          {focus && (
            <button type="button" className="clear" onClick={() => setSel([])}>
              Show all
            </button>
          )}
        </figcaption>
      )}
    </figure>
  );
}
