/**
 * Four more hardware looks (drafts, Nov 30, 2026), drawn from the same glyphs, tiers, metals and states as the
 * Chrome cards and Halo rings in hardware-art.ts:
 *
 *  - banners: Rafter Banners, stitched felt championship banners hung from a pole, swallowtail end.
 *  - medals:  struck metal medals on a tier-striped ribbon, name lettered around the rim.
 *  - pins:    hard-enamel trading pins, a different die-cut shape per tier.
 *  - plaques: walnut trophy plaques with an enamel medallion and an engraved brass nameplate.
 *
 * Same rules as the other looks: tier sets the colours, milestone steps re-strike the metal in bronze, silver or
 * gold, an empty points label hides the points, states use the shared overlays, and only earned marks move (one
 * motion each, off when animate is false).
 */
import {
  FALLBACK_GLYPH,
  FONT,
  GLYPHS,
  METAL,
  TIER_LABEL,
  TIER_ORDER,
  CARD_VIEWBOX,
  RING_VIEWBOX,
  cleanUid,
  esc,
  metalStops,
  n,
  renderCard,
  renderRing,
  spark,
  stateOverlay,
  svgOpen,
  type HardwareStyle,
  type MarkOptions,
  type MetalKey,
  type TierKey,
} from "./hardware-art";
import { founderOverlay } from "./founder";

type Palette = { base: string; deep: string; light: string; trim: MetalKey; text: string };

/** Enamel and felt colours per tier (the site's tier colours, deepened for fabric and enamel). */
const PAL: Record<TierKey, Palette> = {
  founder: { base: "#1e3a8a", deep: "#0a1433", light: "#fef3c7", trim: "gold", text: "#fef3c7" },
  dynasty: { base: "#1c1406", deep: "#070401", light: "#fbbf24", trim: "gold", text: "#fde68a" },
  allpro: { base: "#15803d", deep: "#052e16", light: "#bbf7d0", trim: "gold", text: "#f0fdf4" },
  legendary: { base: "#b91c1c", deep: "#450a0a", light: "#fecaca", trim: "silver", text: "#fff1f2" },
  contender: { base: "#a21caf", deep: "#3b0764", light: "#f5d0fe", trim: "silver", text: "#fdf4ff" },
  starter: { base: "#0369a1", deep: "#082f49", light: "#bae6fd", trim: "silver", text: "#f0f9ff" },
  rookie: { base: "#b45309", deep: "#431407", light: "#fde68a", trim: "brass", text: "#fffbeb" },
  bench: { base: "#475569", deep: "#0f172a", light: "#e2e8f0", trim: "silver", text: "#f8fafc" },
  practicesquad: { base: "#c2410c", deep: "#431407", light: "#fed7aa", trim: "bronze", text: "#fff7ed" },
  waiverwire: { base: "#27272a", deep: "#09090b", light: "#fca5a5", trim: "black", text: "#e4e4e7" },
};

const metalOf = (opts: MarkOptions): MetalKey => opts.step ?? PAL[opts.tier].trim;
const glyphAt = (cx: number, cy: number, s: number) =>
  `translate(${n(cx - 12 * s)} ${n(cy - 12 * s)}) scale(${n(s)})`;
const glyphOf = (opts: MarkOptions) => GLYPHS[opts.awardId] ?? FALLBACK_GLYPH;
/** Font size that fits `text` (upper case, condensed) in `width`. */
const fit = (text: string, width: number, max: number) => Math.min(max, width / Math.max(1, text.length * 0.52));
const label = (opts: MarkOptions) => `${opts.name} (${TIER_LABEL[opts.tier]}${opts.step ? `, ${opts.step}` : ""})`;
const tierWord = (opts: MarkOptions) => `${TIER_LABEL[opts.tier].toUpperCase()}${opts.step ? ` · ${opts.step.toUpperCase()}` : ""}`;
/** Text on a metal badge: dark on bright metal, light on the iron of a penalty. */
const badgeInk = (opts: MarkOptions) => (metalOf(opts) === "black" ? "#f4f4f5" : "#111318");
const motionOf = (opts: MarkOptions) => (opts.animate ?? true) && (opts.state ?? "earned") === "earned";

function hazard(id: string) {
  return `<pattern id="${id}-hz" patternUnits="userSpaceOnUse" width="6" height="6" patternTransform="rotate(45)"><rect width="6" height="6" fill="#1a0505"/><rect width="3" height="6" fill="#b91c1c"/></pattern>`;
}
function sparkles(points: readonly (readonly [number, number, number])[], motion: boolean) {
  return (
    `<g fill="#fff8d6">` +
    points
      .map(([x, y, r], i) =>
        motion
          ? `<path d="${spark(x, y, r)}" opacity="0"><animate attributeName="opacity" values="0;1;0" dur="${2.2 + i * 0.4}s" begin="${i * 0.6}s" repeatCount="indefinite"/></path>`
          : `<path d="${spark(x, y, r)}" opacity="0.85"/>`,
      )
      .join("") +
    `</g>`
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Rafter Banner (content 100 x 150)
// ---------------------------------------------------------------------------------------------------------------

export const BANNER_VIEWBOX: [number, number, number, number] = [-5, -4, 110, 158];

export function renderBanner(opts: MarkOptions): string {
  const p = PAL[opts.tier];
  const id = `hb${cleanUid(opts.uid)}`;
  const state = opts.state ?? "earned";
  const motion = motionOf(opts);
  const m = METAL[metalOf(opts)];
  const name = opts.name.toUpperCase();
  const isDyn = opts.tier === "dynasty" && !opts.step;
  const bad = opts.tier === "waiverwire";
  const shape = "M12 12 H88 V134 L50 116 L12 134 Z";
  const inner = "M17 17 H83 V126 L50 110.5 L17 126 Z";
  const fs = fit(name, 62, 9.5);
  let fringe = "";
  if (isDyn || opts.step === "gold") for (let x = 13; x <= 87; x += 3) fringe += `M${x} ${n(134 - ((x < 50 ? x - 12 : 88 - x) * 18) / 38)} l0 5 `;
  const defs =
    `<defs><linearGradient id="${id}-m" x1="0" y1="0" x2="1" y2="1">${metalStops(m)}</linearGradient>` +
    `<linearGradient id="${id}-felt" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${p.deep}"/><stop offset="0.18" stop-color="${p.base}"/><stop offset="0.82" stop-color="${p.base}"/><stop offset="1" stop-color="${p.deep}"/></linearGradient>` +
    `<pattern id="${id}-nap" patternUnits="userSpaceOnUse" width="2" height="2"><rect width="1" height="1" fill="#fff" opacity="0.05"/></pattern>` +
    (bad ? hazard(id) : "") +
    `<filter id="${id}-ds" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="3" stdDeviation="2.4" flood-color="#000" flood-opacity="0.55"/></filter></defs>`;
  const sway = motion ? `<animateTransform attributeName="transform" type="rotate" values="-1.6 50 6;1.6 50 6;-1.6 50 6" dur="6s" repeatCount="indefinite"/>` : "";
  const body =
    `<g>${sway}` +
    `<path d="M30 6 L30 13 M70 6 L70 13" stroke="#3f3f46" stroke-width="1.4"/>` +
    `<g filter="url(#${id}-ds)"><path d="${shape}" fill="url(#${id}-felt)"/><path d="${shape}" fill="url(#${id}-nap)"/></g>` +
    `<rect x="12" y="12" width="76" height="9" fill="url(#${id}-m)"/>` +
    (bad ? `<rect x="12" y="21" width="76" height="6" fill="url(#${id}-hz)"/>` : "") +
    `<path d="${inner}" fill="none" stroke="url(#${id}-m)" stroke-width="1" stroke-dasharray="2.2 1.6"/>` +
    `<text x="50" y="${bad ? 36 : 33}" text-anchor="middle" font-size="5.6" font-weight="700" letter-spacing="1.4" fill="${p.text}" font-family="${FONT}" opacity="0.85">${esc(tierWord(opts))}</text>` +
    `<circle cx="50" cy="60" r="20" fill="${p.deep}" stroke="url(#${id}-m)" stroke-width="2.4"/>` +
    `<g transform="${glyphAt(50, 60, 1.35)}"><path d="${glyphOf(opts)}" fill="none" stroke="${p.light}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></g>` +
    `<text x="50" y="${n(94 + fs * 0.35)}" text-anchor="middle" font-size="${n(fs)}" font-weight="800" letter-spacing="0.4" fill="${p.text}" font-family="${FONT}">${esc(name)}</text>` +
    (opts.pts ? `<rect x="38" y="100.5" width="24" height="8" rx="4" fill="url(#${id}-m)"/><text x="50" y="106.6" text-anchor="middle" font-size="6" font-weight="800" fill="${badgeInk(opts)}" font-family="${FONT}">${esc(opts.pts)}</text>` : "") +
    (fringe ? `<path d="${fringe}" stroke="url(#${id}-m)" stroke-width="1.2"/>` : "") +
    `</g>` +
    `<rect x="4" y="3" width="92" height="5" rx="2.5" fill="url(#${id}-m)" stroke="rgba(0,0,0,0.45)" stroke-width="0.5"/>` +
    `<circle cx="4" cy="5.5" r="3.2" fill="url(#${id}-m)"/><circle cx="96" cy="5.5" r="3.2" fill="url(#${id}-m)"/>` +
    (isDyn ? sparkles([[24, 44, 2.6], [77, 76, 2.2], [70, 30, 2]], motion) : "");
  return svgOpen(BANNER_VIEWBOX, opts, label(opts)) + defs + body + stateOverlay(state, 50, 60, 76) + `</svg>`;
}

// ---------------------------------------------------------------------------------------------------------------
// Medal on a ribbon (content 100 x 150)
// ---------------------------------------------------------------------------------------------------------------

export const MEDAL_VIEWBOX: [number, number, number, number] = [-5, -4, 110, 158];

/** Disc metal: gold for the top two tiers, silver for the middle, bronze below, iron for penalties. */
const MEDAL_METAL: Record<TierKey, MetalKey> = {
  founder: "gold", dynasty: "gold", allpro: "gold", legendary: "silver", contender: "silver", starter: "silver",
  rookie: "bronze", bench: "bronze", practicesquad: "bronze", waiverwire: "black",
};

export function renderMedal(opts: MarkOptions): string {
  const p = PAL[opts.tier];
  const id = `hm${cleanUid(opts.uid)}`;
  const state = opts.state ?? "earned";
  const motion = motionOf(opts);
  const metal = METAL[opts.step ?? MEDAL_METAL[opts.tier]];
  const trim = METAL[metalOf(opts)];
  const name = opts.name.toUpperCase();
  const bad = opts.tier === "waiverwire";
  const cx = 50, cy = 106, r = 34;
  const fs = Math.min(7.2, 118 / Math.max(1, name.length * 0.62));
  const ribbon = "M30 0 H70 L60 66 H40 Z";
  const defs =
    `<defs><linearGradient id="${id}-d" x1="0" y1="0" x2="1" y2="1">${metalStops(metal)}</linearGradient>` +
    `<linearGradient id="${id}-t" x1="0" y1="0" x2="1" y2="1">${metalStops(trim)}</linearGradient>` +
    `<radialGradient id="${id}-face" cx="0.38" cy="0.32" r="0.8"><stop offset="0" stop-color="${metal[0]}"/><stop offset="0.55" stop-color="${metal[1]}"/><stop offset="1" stop-color="${metal[2]}"/></radialGradient>` +
    `<clipPath id="${id}-rib"><path d="${ribbon}"/></clipPath>` +
    `<path id="${id}-arc" d="M${cx - 27} ${cy} A27 27 0 0 0 ${cx + 27} ${cy}"/>` +
    `<path id="${id}-top" d="M${cx - 27} ${cy} A27 27 0 0 1 ${cx + 27} ${cy}"/>` +
    `<linearGradient id="${id}-glint" x1="0" y1="0" x2="1" y2="1">` +
    (motion ? `<animateTransform attributeName="gradientTransform" type="translate" values="-1.2 -1.2;-1.2 -1.2;1.2 1.2" keyTimes="0;0.6;1" dur="5s" repeatCount="indefinite"/>` : "") +
    `<stop offset="0.38" stop-color="#fff" stop-opacity="0"/><stop offset="0.5" stop-color="#fff" stop-opacity="0.45"/><stop offset="0.62" stop-color="#fff" stop-opacity="0"/></linearGradient>` +
    `<filter id="${id}-ds" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="3" stdDeviation="2.4" flood-color="#000" flood-opacity="0.55"/></filter></defs>`;
  // Ribbon: tier colour with a centre stripe (the trim metal's light shade); penalties get black and red.
  const stripes = bad
    ? `<rect x="30" width="40" height="70" fill="#111"/><rect x="46" width="8" height="70" fill="#b91c1c"/>`
    : `<rect x="30" width="40" height="70" fill="${p.base}"/><rect x="34" width="3" height="70" fill="${p.deep}"/><rect x="63" width="3" height="70" fill="${p.deep}"/><rect x="46" width="8" height="70" fill="${trim[1]}"/>`;
  const swing = motion ? `<animateTransform attributeName="transform" type="rotate" values="-2.4 50 0;2.4 50 0;-2.4 50 0" dur="4.8s" repeatCount="indefinite"/>` : "";
  const body =
    `<g>${swing}` +
    `<g clip-path="url(#${id}-rib)">${stripes}<path d="M30 0 L40 66 M70 0 L60 66" stroke="rgba(0,0,0,0.35)" stroke-width="1.2"/></g>` +
    `<rect x="38" y="63" width="24" height="6" rx="1.5" fill="url(#${id}-t)"/>` +
    `<circle cx="50" cy="71" r="4" fill="none" stroke="url(#${id}-t)" stroke-width="2"/>` +
    `<g filter="url(#${id}-ds)"><circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${id}-d)"/></g>` +
    `<circle cx="${cx}" cy="${cy}" r="${r - 3}" fill="url(#${id}-face)" stroke="rgba(0,0,0,0.25)" stroke-width="0.8"/>` +
    `<circle cx="${cx}" cy="${cy}" r="${r - 12}" fill="none" stroke="${bad ? "#7f1d1d" : p.base}" stroke-width="1.6" opacity="0.9"/>` +
    `<g transform="${glyphAt(cx, cy, 1.25)}"><path d="${glyphOf(opts)}" fill="none" stroke="rgba(255,255,255,0.55)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" transform="translate(0.25 0.25)"/>` +
    `<path d="${glyphOf(opts)}" fill="none" stroke="${metal[4]}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></g>` +
    `<text font-size="${n(fs)}" font-weight="800" letter-spacing="0.6" fill="${metal[4]}" font-family="${FONT}"><textPath href="#${id}-arc" startOffset="50%" text-anchor="middle" dominant-baseline="hanging">${esc(name)}</textPath></text>` +
    `<text font-size="4.6" font-weight="700" letter-spacing="1.2" fill="${metal[4]}" font-family="${FONT}" opacity="0.85"><textPath href="#${id}-top" startOffset="50%" text-anchor="middle">${esc(tierWord(opts))}</textPath></text>` +
    (bad ? `<path d="M${cx - 18} ${cy - 22} l8 10 -5 6 9 9 -3 7 8 9" fill="none" stroke="#18181b" stroke-width="1.3" stroke-linejoin="round" opacity="0.8"/>` : "") +
    (motion ? `<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${id}-glint)" style="mix-blend-mode:screen"/>` : "") +
    (opts.pts ? `<rect x="38" y="44" width="24" height="9" rx="2" fill="${p.deep}" stroke="url(#${id}-t)" stroke-width="0.8"/><text x="50" y="50.8" text-anchor="middle" font-size="6" font-weight="800" fill="${p.text}" font-family="${FONT}">${esc(opts.pts)}</text>` : "") +
    (opts.tier === "dynasty" && !opts.step ? sparkles([[26, 86, 2.6], [76, 120, 2.2], [72, 90, 1.8]], motion) : "") +
    `</g>`;
  return svgOpen(MEDAL_VIEWBOX, opts, label(opts)) + defs + body + stateOverlay(state, cx, cy, 68) + `</svg>`;
}

// ---------------------------------------------------------------------------------------------------------------
// Enamel pin (content 100 x 100)
// ---------------------------------------------------------------------------------------------------------------

export const PIN_VIEWBOX: [number, number, number, number] = [-5, -4, 110, 110];

function star(points: number, ro: number, ri: number, cx = 50, cy = 46) {
  let d = "";
  for (let i = 0; i < points * 2; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / points;
    const r = i % 2 ? ri : ro;
    d += `${i ? "L" : "M"}${n(cx + Math.cos(a) * r)} ${n(cy + Math.sin(a) * r)} `;
  }
  return d + "Z";
}
function poly(count: number, r: number, start = -Math.PI / 2, cx = 50, cy = 46) {
  let d = "";
  for (let i = 0; i < count; i++) {
    const a = start + (i / count) * Math.PI * 2;
    d += `${i ? "L" : "M"}${n(cx + Math.cos(a) * r)} ${n(cy + Math.sin(a) * r)} `;
  }
  return d + "Z";
}
/** One die-cut outline per tier, so a pin's tier reads from its shape alone. */
const PIN_SHAPE: Record<TierKey, string> = {
  founder: star(18, 44, 40),
  dynasty: star(8, 44, 33),
  allpro: "M50 4 L86 14 V44 C86 66 70 80 50 90 C30 80 14 66 14 44 V14 Z",
  legendary: poly(6, 42),
  contender: "M50 4 L92 46 L50 88 L8 46 Z",
  starter: "M50 6 A40 40 0 1 1 49.9 6 Z",
  rookie: "M18 8 H82 A10 10 0 0 1 92 18 V74 A10 10 0 0 1 82 84 H18 A10 10 0 0 1 8 74 V18 A10 10 0 0 1 18 8 Z",
  bench: poly(8, 42, -Math.PI / 2 + Math.PI / 8),
  practicesquad: "M14 8 H86 V60 L50 88 L14 60 Z",
  waiverwire: "M50 6 A40 40 0 1 1 49.9 6 Z",
};

export function renderPin(opts: MarkOptions): string {
  const p = PAL[opts.tier];
  const id = `hp${cleanUid(opts.uid)}`;
  const state = opts.state ?? "earned";
  const motion = motionOf(opts);
  const m = METAL[metalOf(opts)];
  const name = opts.name.toUpperCase();
  const shape = PIN_SHAPE[opts.tier];
  const bad = opts.tier === "waiverwire";
  const fs = fit(name, 64, 7.6);
  const defs =
    `<defs><linearGradient id="${id}-m" x1="0" y1="0" x2="1" y2="1">${metalStops(m)}</linearGradient>` +
    `<radialGradient id="${id}-e" cx="0.4" cy="0.35" r="0.8"><stop offset="0" stop-color="${p.base}"/><stop offset="1" stop-color="${p.deep}"/></radialGradient>` +
    `<clipPath id="${id}-c"><path d="${shape}"/></clipPath>` +
    (bad ? hazard(id) : "") +
    `<linearGradient id="${id}-shine" x1="0" y1="0" x2="1" y2="1">` +
    (motion ? `<animateTransform attributeName="gradientTransform" type="translate" values="-1.3 -1.3;-1.3 -1.3;1.3 1.3" keyTimes="0;0.55;1" dur="4.6s" repeatCount="indefinite"/>` : "") +
    `<stop offset="0.4" stop-color="#fff" stop-opacity="0"/><stop offset="0.5" stop-color="#fff" stop-opacity="0.5"/><stop offset="0.6" stop-color="#fff" stop-opacity="0"/></linearGradient>` +
    `<filter id="${id}-ds" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="2.6" stdDeviation="2" flood-color="#000" flood-opacity="0.6"/></filter></defs>`;
  const body =
    `<g filter="url(#${id}-ds)"><path d="${shape}" fill="url(#${id}-m)"/></g>` +
    `<g clip-path="url(#${id}-c)">` +
    `<path d="${shape}" fill="url(#${id}-e)" transform="translate(50 46) scale(0.88) translate(-50 -46)"/>` +
    (bad ? `<rect x="0" y="66" width="100" height="40" fill="url(#${id}-hz)" opacity="0.9"/>` : "") +
    `<ellipse cx="36" cy="22" rx="26" ry="12" fill="#fff" opacity="0.14" transform="rotate(-24 36 22)"/>` +
    `</g>` +
    `<path d="${shape}" fill="none" stroke="url(#${id}-m)" stroke-width="1" transform="translate(50 46) scale(0.88) translate(-50 -46)"/>` +
    `<g transform="${glyphAt(50, 40, 1.55)}"><path d="${glyphOf(opts)}" fill="none" stroke="rgba(0,0,0,0.5)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" transform="translate(0.2 0.35)"/>` +
    `<path d="${glyphOf(opts)}" fill="none" stroke="url(#${id}-m)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></g>` +
    (bad ? `<path d="M50 6 l-4 14 7 8 -6 12 5 10" fill="none" stroke="#09090b" stroke-width="1.6" stroke-linejoin="round"/>` : "") +
    // Name ribbon across the bottom, folded ends behind.
    `<path d="M6 70 L14 66 L14 82 L6 86 L10 78 Z M94 70 L86 66 L86 82 L94 86 L90 78 Z" fill="${p.deep}" stroke="url(#${id}-m)" stroke-width="0.8"/>` +
    `<rect x="14" y="64" width="72" height="16" rx="1.5" fill="${bad ? "#18181b" : p.deep}" stroke="url(#${id}-m)" stroke-width="1.4"/>` +
    `<text x="50" y="${n(72 + fs * 0.36)}" text-anchor="middle" font-size="${n(fs)}" font-weight="800" letter-spacing="0.4" fill="${p.text}" font-family="${FONT}">${esc(name)}</text>` +
    (opts.pts ? `<circle cx="84" cy="14" r="9" fill="url(#${id}-m)" stroke="rgba(0,0,0,0.5)" stroke-width="0.6"/><text x="84" y="16.4" text-anchor="middle" font-size="${opts.pts.length > 3 ? 5.2 : 6.2}" font-weight="800" fill="${badgeInk(opts)}" font-family="${FONT}">${esc(opts.pts)}</text>` : "") +
    (motion ? `<path d="${shape}" fill="url(#${id}-shine)" style="mix-blend-mode:screen"/>` : "") +
    (opts.tier === "dynasty" && !opts.step ? sparkles([[22, 30, 2.4], [80, 52, 2], [64, 18, 1.8]], motion) : "");
  return svgOpen(PIN_VIEWBOX, opts, label(opts)) + defs + body + stateOverlay(state, 50, 42, 84) + `</svg>`;
}

// ---------------------------------------------------------------------------------------------------------------
// Plaque (content 100 x 130)
// ---------------------------------------------------------------------------------------------------------------

export const PLAQUE_VIEWBOX: [number, number, number, number] = [-5, -4, 110, 138];

export function renderPlaque(opts: MarkOptions): string {
  const p = PAL[opts.tier];
  const id = `hq${cleanUid(opts.uid)}`;
  const state = opts.state ?? "earned";
  const motion = motionOf(opts);
  const m = METAL[metalOf(opts)];
  const name = opts.name.toUpperCase();
  const bad = opts.tier === "waiverwire";
  const wood = bad ? ["#2b2522", "#120e0c"] : ["#7a4a24", "#3a1f0c"];
  const fs = fit(name, 62, 9);
  // Engraving: dark on bright metal, light on the iron plate of a penalty.
  const ink = metalOf(opts) === "black" ? "#f4f4f5" : "#1c1917";
  let grain = "";
  for (let i = 0; i < 9; i++) {
    const y = 10 + i * 13;
    grain += `M4 ${y} C30 ${y - 4} 60 ${y + 5} 96 ${y - 1} `;
  }
  const defs =
    `<defs><linearGradient id="${id}-m" x1="0" y1="0" x2="1" y2="1">${metalStops(m)}</linearGradient>` +
    `<linearGradient id="${id}-w" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${wood[0]}"/><stop offset="1" stop-color="${wood[1]}"/></linearGradient>` +
    `<radialGradient id="${id}-e" cx="0.4" cy="0.35" r="0.8"><stop offset="0" stop-color="${p.base}"/><stop offset="1" stop-color="${p.deep}"/></radialGradient>` +
    (bad ? hazard(id) : "") +
    `<linearGradient id="${id}-sheen" x1="0" y1="0" x2="1" y2="0">` +
    (motion ? `<animateTransform attributeName="gradientTransform" type="translate" values="-1.2 0;-1.2 0;1.2 0" keyTimes="0;0.6;1" dur="5.4s" repeatCount="indefinite"/>` : "") +
    `<stop offset="0.35" stop-color="#fff" stop-opacity="0"/><stop offset="0.5" stop-color="#fff" stop-opacity="0.5"/><stop offset="0.65" stop-color="#fff" stop-opacity="0"/></linearGradient>` +
    `<filter id="${id}-ds" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="3" stdDeviation="2.4" flood-color="#000" flood-opacity="0.6"/></filter></defs>`;
  const screw = (x: number, y: number) => `<circle cx="${x}" cy="${y}" r="1.6" fill="url(#${id}-m)" stroke="rgba(0,0,0,0.5)" stroke-width="0.4"/><path d="M${x - 1} ${y}h2" stroke="rgba(0,0,0,0.55)" stroke-width="0.5"/>`;
  const body =
    `<g filter="url(#${id}-ds)"><rect x="0" y="0" width="100" height="130" rx="7" fill="url(#${id}-w)"/></g>` +
    `<path d="${grain}" fill="none" stroke="#000" stroke-width="0.6" opacity="0.18"/>` +
    `<rect x="4.5" y="4.5" width="91" height="121" rx="4.5" fill="none" stroke="rgba(255,255,255,0.16)" stroke-width="1.2"/>` +
    `<rect x="6" y="6" width="88" height="118" rx="4" fill="none" stroke="rgba(0,0,0,0.35)" stroke-width="0.8"/>` +
    (bad ? `<rect x="6" y="8" width="88" height="7" fill="url(#${id}-hz)"/>` : "") +
    `<circle cx="50" cy="46" r="28" fill="url(#${id}-m)"/>` +
    `<circle cx="50" cy="46" r="24" fill="url(#${id}-e)" stroke="rgba(0,0,0,0.3)" stroke-width="0.8"/>` +
    `<circle cx="50" cy="46" r="24" fill="none" stroke="url(#${id}-m)" stroke-width="0.8" stroke-dasharray="0.8 1.6"/>` +
    `<g transform="${glyphAt(50, 46, 1.4)}"><path d="${glyphOf(opts)}" fill="none" stroke="${p.light}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></g>` +
    `<rect x="12" y="84" width="76" height="32" rx="2.5" fill="url(#${id}-m)" stroke="rgba(0,0,0,0.5)" stroke-width="0.6"/>` +
    `<rect x="14.5" y="86.5" width="71" height="27" rx="1.5" fill="none" stroke="rgba(0,0,0,0.3)" stroke-width="0.5"/>` +
    screw(16.5, 88.5) + screw(83.5, 88.5) + screw(16.5, 111.5) + screw(83.5, 111.5) +
    `<text x="50" y="${n(98 + fs * 0.35)}" text-anchor="middle" font-size="${n(fs)}" font-weight="800" letter-spacing="0.5" fill="${ink}" fill-opacity="0.92" font-family="${FONT}">${esc(name)}</text>` +
    `<text x="50" y="109.4" text-anchor="middle" font-size="4.4" font-weight="700" letter-spacing="1" fill="${ink}" fill-opacity="0.75" font-family="${FONT}">${esc(`${tierWord(opts)}${opts.pts ? ` · ${opts.pts}` : ""}`)}</text>` +
    (motion ? `<rect x="12" y="84" width="76" height="32" rx="2.5" fill="url(#${id}-sheen)" style="mix-blend-mode:screen"/>` : "") +
    (opts.tier === "dynasty" && !opts.step ? sparkles([[24, 24, 2.4], [78, 30, 2], [74, 66, 1.8]], motion) : "");
  return svgOpen(PLAQUE_VIEWBOX, opts, label(opts)) + defs + body + stateOverlay(state, 50, 46, 88) + `</svg>`;
}

// ---------------------------------------------------------------------------------------------------------------
// Every look
// ---------------------------------------------------------------------------------------------------------------

export type StyleInfo = { key: HardwareStyle; label: string; help: string; draft: boolean; viewBox: [number, number, number, number] };

export const STYLES: readonly StyleInfo[] = [
  { key: "cards", label: "Chrome cards", help: "Trading cards. Best on trophy shelves and award pages. Default.", draft: false, viewBox: CARD_VIEWBOX },
  { key: "rings", label: "Halo rings", help: "Ring tops. Stay readable small, in tables and lists.", draft: false, viewBox: RING_VIEWBOX },
  { key: "banners", label: "Rafter banners", help: "Felt championship banners hung from a pole, swallowtail end. Sway gently.", draft: true, viewBox: BANNER_VIEWBOX },
  { key: "medals", label: "Medals", help: "Struck metal medals on a tier-striped ribbon, name lettered around the rim.", draft: true, viewBox: MEDAL_VIEWBOX },
  { key: "pins", label: "Enamel pins", help: "Hard-enamel trading pins. Each tier has its own die-cut shape.", draft: true, viewBox: PIN_VIEWBOX },
  { key: "plaques", label: "Plaques", help: "Walnut plaques with an enamel medallion and an engraved brass nameplate.", draft: true, viewBox: PLAQUE_VIEWBOX },
];

export const isHardwareStyle = (s: unknown): s is HardwareStyle => STYLES.some((x) => x.key === s);
export const viewBoxOf = (style: HardwareStyle) => STYLES.find((s) => s.key === style)?.viewBox ?? CARD_VIEWBOX;
/** Square-ish looks (rings, pins) read best a little smaller than tall ones at the same slot width. */
export const isCompact = (style: HardwareStyle) => style === "rings" || style === "pins";

export function renderStyled(style: HardwareStyle, opts: MarkOptions): string {
  const svg = renderBase(style, opts);
  // The Founder award gets its own laurel and season stars on top of any style, when earned.
  if (opts.tier !== "founder" || (opts.state ?? "earned") !== "earned") return svg;
  const at = svg.lastIndexOf("</svg>");
  return svg.slice(0, at) + founderOverlay(style, opts, cleanUid(opts.uid), opts.animate ?? true) + svg.slice(at);
}

function renderBase(style: HardwareStyle, opts: MarkOptions): string {
  switch (style) {
    case "rings":
      return renderRing(opts);
    case "banners":
      return renderBanner(opts);
    case "medals":
      return renderMedal(opts);
    case "pins":
      return renderPin(opts);
    case "plaques":
      return renderPlaque(opts);
    default:
      return renderCard(opts);
  }
}
