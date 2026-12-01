/**
 * The Founder ("Original") award's own treatment, on top of whichever art style is chosen: it celebrates the members
 * who were there in the first season and are still here.
 *
 *   - a gold laurel wreath around the award's oak
 *   - one star per season since the league began, arced over it; they light up one season at a time, then glow
 *     together, and the laurel slowly brightens and dims
 *
 * The number of stars comes from the league (MarkOptions.founder), never from this file. Without it only the laurel
 * is drawn. Only an earned mark moves; reduced-motion visitors get still art (HardwareMark turns motion off).
 */
import { n, type HardwareStyle, type MarkOptions } from "./hardware-art";

/** Where each style draws its central icon, and how big the decorations around it can be. */
/** `row`: the stars run in a straight line at that height instead of an arc (banners, where the label sits above). */
const LAYOUT: Record<HardwareStyle, { cx: number; cy: number; laurel: number; arc: number; star: number; row?: { y: number; x0: number; x1: number } }> = {
  cards: { cx: 50, cy: 54, laurel: 31, arc: 40, star: 2.4 },
  rings: { cx: 50, cy: 50, laurel: 19, arc: 25, star: 1.5 },
  banners: { cx: 50, cy: 60, laurel: 21, arc: 28, star: 1.9, row: { y: 106, x0: 24, x1: 76 } },
  medals: { cx: 50, cy: 106, laurel: 19, arc: 21.5, star: 1.25 },
  pins: { cx: 50, cy: 40, laurel: 21, arc: 26, star: 1.7 },
  plaques: { cx: 50, cy: 46, laurel: 22, arc: 30, star: 1.8 },
};

const GOLD = "#fcd34d";
const GOLD_DEEP = "#b45309";
const STAR = "#fef3c7";

/** A five-point star centred on (x, y). */
function starPath(x: number, y: number, r: number) {
  let d = "";
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.45 : r;
    d += `${i ? "L" : "M"}${n(x + rr * Math.cos(a))} ${n(y + rr * Math.sin(a))}`;
  }
  return `${d}Z`;
}

/** One side of the wreath (side 1 = left, -1 = right): a stem from just off the bottom of the icon up its side, leaves along it. */
function laurelSide(cx: number, cy: number, r: number, side: 1 | -1) {
  const stem: string[] = [];
  const leaves: string[] = [];
  const count = 9;
  for (let i = 0; i <= count; i++) {
    // SVG angles: 90° is straight down, 180° is the left side; the right side mirrors x.
    const deg = 100 + (i * 105) / count;
    const a = (deg * Math.PI) / 180;
    const x = cx + side * r * Math.cos(a);
    const y = cy + r * Math.sin(a);
    stem.push(`${i ? "L" : "M"}${n(x)} ${n(y)}`);
    if (i === 0) continue;
    const len = r * 0.15 * (1 - i / (count * 2.5));
    // Along the stem, turned 35° outward.
    const along = deg + 90;
    const tilt = side === 1 ? along + 35 : 180 - along - 35;
    leaves.push(`<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(len)}" ry="${n(len * 0.36)}" transform="rotate(${n(tilt)} ${n(x)} ${n(y)})"/>`);
  }
  return { stem: stem.join(" "), leaves: leaves.join("") };
}

export function founderOverlay(style: HardwareStyle, opts: MarkOptions, uid: string, motion: boolean): string {
  const L = LAYOUT[style];
  const id = `fo${uid}`;
  const left = laurelSide(L.cx, L.cy, L.laurel, 1);
  const right = laurelSide(L.cx, L.cy, L.laurel, -1);
  const wreath = (stroke: string, fill: string, w: number) =>
    `<path d="${left.stem} ${right.stem}" fill="none" stroke="${stroke}" stroke-width="${n(w)}" stroke-linecap="round"/>` +
    `<g fill="${fill}" stroke="${stroke}" stroke-width="${n(w * 0.5)}">${left.leaves}${right.leaves}</g>`;
  // The glow: a wide soft copy behind the wreath whose opacity breathes; then the crisp wreath on top.
  const glow = wreath("rgba(252,211,77,0.5)", "rgba(252,211,77,0.35)", 2.2);
  let out =
    (motion
      ? `<g opacity="0.3">${glow}<animate attributeName="opacity" values="0.15;0.75;0.15" dur="4.8s" repeatCount="indefinite"/></g>`
      : `<g opacity="0.35">${glow}</g>`) + wreath(GOLD_DEEP, GOLD, 0.7);

  const seasons = Math.max(0, Math.min(40, Math.round(opts.founder?.seasons ?? 0)));
  if (seasons > 0) {
    const from = 200, to = 340;
    const cycle = 9;
    const step = Math.min(0.45, (cycle * 0.55) / seasons);
    let stars = "";
    for (let i = 0; i < seasons; i++) {
      const t = seasons === 1 ? 0.5 : i / (seasons - 1);
      const a = ((from + (to - from) * t) * Math.PI) / 180;
      const x = L.row ? L.row.x0 + (L.row.x1 - L.row.x0) * t : L.cx + Math.cos(a) * L.arc;
      const y = L.row ? L.row.y : L.cy + Math.sin(a) * L.arc;
      const d = starPath(x, y, L.star);
      stars += motion
        ? `<path d="${d}" fill="${STAR}" stroke="${GOLD_DEEP}" stroke-width="0.3" opacity="0.2"><animate attributeName="opacity" values="0.2;1;1;0.2" keyTimes="0;0.06;0.8;1" dur="${cycle}s" begin="${n(i * step)}s" repeatCount="indefinite"/></path>`
        : `<path d="${d}" fill="${STAR}" stroke="${GOLD_DEEP}" stroke-width="0.3"/>`;
    }
    out += `<g id="${id}-stars">${stars}</g>`;
  }
  return `<g class="founder" aria-hidden="true">${out}</g>`;
}
