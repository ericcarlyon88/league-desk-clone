/**
 * Division banner colourways (Eric, Dec 6, 2026): thirteen sets of an East and a West colour, picked from the design
 * page. An admin picks the East and West colourway separately (mix and match) and how the top tier (5+ titles) looks:
 * "tinted" is the League Champions banner (black felt, gold trim, gold year and crown) lit by the division's colour;
 * "yellow" is that banner with yellow lettering and glow (from set F). Default: set M, ice East and orchid West.
 */
export type Palette = {
  top: string; mid: string; deep: string; trim: [string, string, string]; glow: string; ribbonText: string; year: string;
  ink?: string; soft?: string; ribbonFill?: string; word?: string;
  /** From title 3: laurel, inner border, fringe and crown colour. */
  accent?: string; fringe?: string; yearStroke?: string; starFill?: string; starStroke?: string; glowOpacity?: number;
};

const GOLD: [string, string, string] = ["#fff3c4", "#f2c14e", "#9a6b12"];
const CHROME: [string, string, string] = ["#ffffff", "#c9d6e8", "#6b7c94"];
const std = (top: string, mid: string, deep: string, glow: string, ribbonText: string, trim = GOLD, accent = trim[1]): Palette => ({ top, mid, deep, trim, glow, ribbonText, year: "#ffffff", accent });
const scale = (hex: string, t: number) => "#" + [16, 8, 0].map((s) => Math.round(((parseInt(hex.slice(1), 16) >> s) & 255) * t).toString(16).padStart(2, "0")).join("");
const lift = (hex: string, t: number) => "#" + [16, 8, 0].map((s) => { const v = (parseInt(hex.slice(1), 16) >> s) & 255; return Math.round(v + (255 - v) * t).toString(16).padStart(2, "0"); }).join("");
/** Neon: near-black felt tinted with the colour, glowing trim, stars and lettering. */
const neon = (c: string): Palette => ({ top: scale(c, 0.2), mid: scale(c, 0.09), deep: scale(c, 0.02), trim: [lift(c, 0.8), c, scale(c, 0.55)], glow: c, glowOpacity: 0.72, ribbonText: scale(c, 0.14), year: lift(c, 0.82), yearStroke: c, word: lift(c, 0.15), accent: c, starFill: lift(c, 0.3), starStroke: c, soft: lift(c, 0.6) });
/** The League Champions banner's black felt and gold, lit by `glow` with the division word in `word`. */
export const championStyle = (word: string, glow: string): Palette => ({ top: "#34302a", mid: "#15130f", deep: "#000000", trim: GOLD, glow, glowOpacity: 0.5, ribbonText: "#3d2a00", year: "#f5c542", accent: "#f2c14e", word });

export type Colorway = { key: string; label: string; set: string; normal: Palette; top: Palette };
const cw = (key: string, set: string, label: string, normal: Palette, word: string, glow: string): Colorway => ({ key, set, label, normal, top: championStyle(word, glow) });
const n = (key: string, set: string, label: string, c: string) => cw(key, set, label, neon(c), lift(c, 0.15), c);

export const COLORWAYS: Colorway[] = [
  cw("a-red", "A", "Candy apple red", std("#ff2a3d", "#d0021b", "#7a0010", "#ff5a68", "#a5001a"), "#ff3b4e", "#ff2a3d"),
  cw("a-blue", "A", "Electric blue", std("#36b6ff", "#0a6cff", "#05246e", "#5ad1ff", "#0a4fd6", CHROME, "#e6eef8"), "#36b6ff", "#0a6cff"),
  cw("b-crimson", "B", "Crimson", std("#d81f3c", "#9b0f26", "#4a0410", "#ff4d63", "#7a0b1d"), "#e23b52", "#c8102e"),
  cw("b-navy", "B", "Navy", std("#3b5bdb", "#1e3a8a", "#0b1640", "#6d8cff", "#1e3a8a"), "#5b7cfa", "#2846c4"),
  cw("c-burgundy", "C", "Burgundy", std("#a3243b", "#6e0f22", "#2c030b", "#d94360", "#5c0b1c"), "#c23a55", "#8f1430"),
  cw("c-royal", "C", "Royal blue", std("#4f7dff", "#1d4ed8", "#0a1f66", "#7aa2ff", "#1740b8", CHROME, "#e6eef8"), "#6a93ff", "#1d4ed8"),
  cw("d-orange", "D", "Burnt orange", std("#ff8a3d", "#d9540b", "#6b2200", "#ffa766", "#a63e00"), "#ff8a3d", "#ea580c"),
  cw("d-teal", "D", "Teal", std("#2dd4bf", "#0f8f86", "#033d3a", "#5eead4", "#0b6b64", CHROME, "#e6eef8"), "#2dd4bf", "#0d9488"),
  cw("e-emerald", "E", "Emerald", std("#22c08a", "#047857", "#022c22", "#4ee0a8", "#035c43"), "#34d399", "#059669"),
  cw("e-purple", "E", "Purple", std("#a37bff", "#6d28d9", "#2a0b5c", "#c4a5ff", "#5b21b6"), "#b794ff", "#7c3aed"),
  cw("f-maize", "F", "Maize and navy",
    { top: "#ffe680", mid: "#f5b700", deep: "#8a5a00", trim: ["#dbe6ff", "#1e3a8a", "#0b1640"], glow: "#fff3b0", glowOpacity: 0.5, ribbonText: "#ffe066", year: "#0b1d4a", yearStroke: "#fff3b0", ink: "#0b1d4a", soft: "#1e3a8a", word: "#0b1d4a", accent: "#1e3a8a", starFill: "#1e3a8a", starStroke: "#dbe6ff", fringe: "#1e3a8a" },
    "#ffd23f", "#f5b700"),
  cw("f-blue", "F", "Royal blue and yellow",
    { top: "#3b82f6", mid: "#1d4ed8", deep: "#0a1f66", trim: GOLD, glow: "#7aa2ff", ribbonText: "#0a2a8a", year: "#ffd23f", word: "#ffd23f", accent: "#ffd23f", starFill: "#ffd23f", starStroke: "#9a6b12" },
    "#4f8bff", "#1d4ed8"),
  cw("g-pink", "G", "Neon hot pink",
    { top: "#2a0a2e", mid: "#14051a", deep: "#050008", trim: ["#ffe0fb", "#ff2bd6", "#9b0d80"], glow: "#ff2bd6", glowOpacity: 0.75, ribbonText: "#2a0024", year: "#ffd9f7", yearStroke: "#ff2bd6", word: "#ff4fe0", accent: "#ff2bd6", starFill: "#ff6be6", starStroke: "#ff2bd6", soft: "#ffb3f2" },
    "#ff4fe0", "#ff2bd6"),
  cw("g-cyan", "G", "Neon electric cyan",
    { top: "#04262e", mid: "#03141a", deep: "#000608", trim: ["#e0ffff", "#22f3ff", "#0a7c88"], glow: "#22f3ff", glowOpacity: 0.7, ribbonText: "#00262b", year: "#dcffff", yearStroke: "#22f3ff", word: "#3ff6ff", accent: "#22f3ff", starFill: "#6ff8ff", starStroke: "#22f3ff", soft: "#a8fbff" },
    "#3ff6ff", "#22f3ff"),
  cw("h-lime", "H", "Neon lime",
    { top: "#16260a", mid: "#0a1405", deep: "#020600", trim: ["#f4ffd6", "#a3ff12", "#4f8a00"], glow: "#a3ff12", glowOpacity: 0.65, ribbonText: "#142400", year: "#f1ffd6", yearStroke: "#a3ff12", word: "#b8ff3d", accent: "#a3ff12", starFill: "#c6ff5e", starStroke: "#7acc00", soft: "#dcffa3" },
    "#b8ff3d", "#a3ff12"),
  cw("h-violet", "H", "Neon violet",
    { top: "#1c0a3a", mid: "#0e0520", deep: "#03000a", trim: ["#efe0ff", "#a855f7", "#5b1aa8"], glow: "#a855f7", glowOpacity: 0.75, ribbonText: "#1c0038", year: "#f0e2ff", yearStroke: "#a855f7", word: "#c084fc", accent: "#a855f7", starFill: "#c99bff", starStroke: "#a855f7", soft: "#dcc2ff" },
    "#c084fc", "#a855f7"),
  n("i-orange", "I", "Neon orange", "#ff7a00"),
  n("i-blue", "I", "Neon electric blue", "#2e7dff"),
  n("j-red", "J", "Neon red", "#ff2e4d"),
  n("j-aqua", "J", "Neon aqua", "#00ffd5"),
  n("k-yellow", "K", "Neon yellow", "#fff200"),
  n("k-magenta", "K", "Neon magenta", "#ff00a8"),
  n("l-coral", "L", "Neon coral", "#ff5e7e"),
  n("l-mint", "L", "Neon mint", "#3dffb0"),
  n("m-ice", "M", "Neon ice", "#7df9ff"),
  n("m-orchid", "M", "Neon orchid", "#d946ef"),
];
const BY_KEY = new Map(COLORWAYS.map((c) => [c.key, c]));

export const TOP_STYLES = [
  { key: "tinted", label: "Champion, tinted", help: "Black felt and gold like the League Champions banner, lit by the division's colour." },
  { key: "yellow", label: "Champion, yellow", help: "The same champion banner with yellow lettering and glow (set F)." },
] as const;
export type TopStyle = (typeof TOP_STYLES)[number]["key"];
const YELLOW = championStyle("#ffd23f", "#f5b700");

export type BannerColors = { east: string; west: string; top: TopStyle };
export const DEFAULT_BANNER_COLORS: BannerColors = { east: "m-ice", west: "m-orchid", top: "tinted" };

export function isBannerColors(v: unknown): v is BannerColors {
  const o = v as BannerColors | null;
  return !!o && typeof o === "object" && BY_KEY.has(o.east) && BY_KEY.has(o.west) && TOP_STYLES.some((t) => t.key === o.top);
}
export const colorway = (key: string) => BY_KEY.get(key);

/** The palette for a division banner: the division's colourway, or the top-tier look from five titles on. */
export function divisionPalette(division: string, top: boolean, colors: BannerColors = DEFAULT_BANNER_COLORS): Palette | undefined {
  const d = division.trim().toLowerCase();
  const key = d === "east" ? colors.east : d === "west" ? colors.west : null;
  const c = key ? BY_KEY.get(key) : undefined;
  if (!c) return undefined;
  return top ? (colors.top === "yellow" ? YELLOW : c.top) : c.normal;
}
