/**
 * Colour themes (Admin › Colours). An admin picks a preset or five colours (page, panels, text, muted text, accent);
 * the rest of the palette is worked out from them, including the accent for the light ("paper") look, darkened until
 * it reads on light paper. Pure functions: used by the admin page's live preview and by the root layout.
 *
 * Nothing saved = the site's built-in look, exactly as before (the layout adds nothing).
 */

export type ThemeColors = { page: string; panel: string; text: string; muted: string; accent: string };
export type Theme = ThemeColors & { preset?: string };

export const THEME_KEYS: { key: keyof ThemeColors; label: string; help: string }[] = [
  { key: "accent", label: "Accent", help: "Links, highlights, the main buttons and headings' small labels." },
  { key: "page", label: "Page background", help: "Behind everything." },
  { key: "panel", label: "Panels", help: "Cards, tables and boxes." },
  { key: "text", label: "Text", help: "Headings and body text." },
  { key: "muted", label: "Quiet text", help: "Notes, labels and dates." },
];

/** The built-in look (what the site shows with nothing saved). */
export const DEFAULT_THEME: ThemeColors = { page: "#0b0d12", panel: "#13161d", text: "#f2efe7", muted: "#a19d93", accent: "#fbbf24" };

export const PRESETS: { key: string; label: string; colors: ThemeColors }[] = [
  { key: "gold", label: "Gold (League Desk)", colors: DEFAULT_THEME },
  { key: "ice", label: "Ice blue", colors: { page: "#0a0f16", panel: "#111823", text: "#eef3f8", muted: "#9aa7b5", accent: "#7dd3fc" } },
  { key: "crimson", label: "Crimson", colors: { page: "#110a0c", panel: "#1a1114", text: "#f5eeee", muted: "#b09a9c", accent: "#f87171" } },
  { key: "forest", label: "Forest", colors: { page: "#0a100c", panel: "#111a14", text: "#eef3ee", muted: "#9cab9f", accent: "#4ade80" } },
  { key: "royal", label: "Royal purple", colors: { page: "#0d0b14", panel: "#15121f", text: "#f1eef8", muted: "#a49db5", accent: "#c4b5fd" } },
  { key: "sunset", label: "Sunset orange", colors: { page: "#100c08", panel: "#1a140e", text: "#f6f0e8", muted: "#ad9f8f", accent: "#fb923c" } },
  { key: "teal", label: "Teal", colors: { page: "#081010", panel: "#0f1a1a", text: "#ecf5f4", muted: "#97aba9", accent: "#2dd4bf" } },
  { key: "slate", label: "Slate and silver", colors: { page: "#0c0e11", panel: "#15181d", text: "#f1f3f5", muted: "#9ca3af", accent: "#cbd5e1" } },
];

const HEX = /^#[0-9a-f]{6}$/i;

export function isTheme(v: unknown): v is Theme {
  const o = v as Record<string, unknown> | null;
  return !!o && typeof o === "object" && THEME_KEYS.every(({ key }) => typeof o[key] === "string" && HEX.test(o[key] as string));
}

// ---- Colour arithmetic ----

const rgb = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
const toHex = (c: number[]) => `#${c.map((x) => Math.round(Math.min(255, Math.max(0, x))).toString(16).padStart(2, "0")).join("")}`;

/** a moved t of the way towards b. */
export const mix = (a: string, b: string, t: number) => {
  const x = rgb(a), y = rgb(b);
  return toHex(x.map((v, i) => v + (y[i]! - v) * t));
};

const lum = (hex: string) => {
  const [r, g, b] = rgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};

/** WCAG contrast ratio, 1 to 21. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

/** The colour moved towards black (or white) in small steps until it reaches `ratio` against `bg`. */
function reach(color: string, bg: string, ratio: number, towards = "#000000"): string {
  let c = color;
  for (let i = 0; i < 40 && contrast(c, bg) < ratio; i++) c = mix(c, towards, 0.06);
  return c;
}

// ---- The full palette ----

/** The light ("paper") look's background, fixed (globals.css). */
export const PAPER_PAGE = "#f4f1e8";

export type Palette = Record<string, string>;

/** Every CSS variable a theme sets: the dark look, and the accent for the light look. */
export function palette(t: ThemeColors): { dark: Palette; light: Palette } {
  const raised = mix(t.panel, t.text, 0.05);
  const lightAccent = reach(t.accent, PAPER_PAGE, 4.6);
  return {
    dark: {
      "--color-ink": t.page,
      "--color-paper": t.text,
      "--color-accent": t.accent,
      "--ink-2": t.panel,
      "--ink-3": raised,
      "--line": mix(t.panel, t.text, 0.12),
      "--line-2": mix(t.panel, t.text, 0.2),
      "--ctl": reach(mix(t.page, t.text, 0.38), raised, 3.1, "#ffffff"),
      "--muted": t.muted,
      "--gold-hover": mix(t.accent, "#ffffff", 0.25),
      "--sk-hi": mix(t.panel, t.text, 0.08),
    },
    light: { "--gold": lightAccent, "--gold-hover": mix(lightAccent, "#000000", 0.18) },
  };
}

/** The CSS the root layout adds for a saved theme. :root loses to the light look's own rules, as the built-in look does. */
export function themeCss(t: ThemeColors): string {
  const p = palette(t);
  const decl = (x: Palette) => Object.entries(x).map(([k, v]) => `${k}:${v}`).join(";");
  return `:root{${decl(p.dark)}}html[data-theme="paper"]:root{${decl(p.light)}}`;
}

export type Check = { label: string; ratio: number; need: number };

/** The contrast checks the admin page shows (WCAG AA: 4.5 for text, 3 for large text and outlines). */
export function checks(t: ThemeColors): Check[] {
  const p = palette(t);
  return [
    { label: "Text on the page", ratio: contrast(t.text, t.page), need: 4.5 },
    { label: "Text on panels", ratio: contrast(t.text, t.panel), need: 4.5 },
    { label: "Quiet text on panels", ratio: contrast(t.muted, t.panel), need: 4.5 },
    { label: "Accent on the page", ratio: contrast(t.accent, t.page), need: 4.5 },
    { label: "Button text on the accent", ratio: contrast(t.page, t.accent), need: 4.5 },
    { label: "Accent in the light look", ratio: contrast(p.light["--gold"]!, PAPER_PAGE), need: 4.5 },
  ];
}
