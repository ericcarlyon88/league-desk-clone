/**
 * Champion banners, hung like a conference champions banner in the rafters: one per division winner per season
 * (East in candy apple red with gold trim, West in electric blue with chrome trim) and one per league champion (black
 * with gold). Every banner is its own: the year, that season's team name, the owner, the record and seed, one star for
 * each title of its kind the owner had won by then, and for division winners a gold tag when the team also won the
 * league. A "generic" banner (no season) stands in for the award in catalogs. Original art: no league or team marks.
 */
import { cleanUid, esc, FONT, n } from "./hardware-art";

export type BannerData = {
  kind: "division" | "champion";
  /** Division name (East, West) for a division banner. */
  division?: string;
  league: string;
  /** Absent for the generic catalog banner. */
  year?: number;
  team?: string;
  owner?: string;
  record?: string;
  seed?: number | null;
  /** This owner's titles of this kind up to and including this one (1 = first). */
  titleNo?: number;
  /** Division banner: the team also won the league that season. */
  champion?: boolean;
  /** Champion banner: the final's score, e.g. "132.40–118.20". */
  final?: string;
};
/** Kept for the design preview script. */
export type DivisionBannerData = Omit<BannerData, "kind"> & { division: string; year: number; team: string; owner: string; record: string; titleNo: number };

type Palette = { top: string; mid: string; deep: string; trim: [string, string, string]; glow: string; ribbonText: string; year: string };

const PALETTES: Record<string, Palette> = {
  // Candy apple red: a deep, glossy red with a lit top edge.
  east: { top: "#ff2a3d", mid: "#d0021b", deep: "#7a0010", trim: ["#fff3c4", "#f2c14e", "#9a6b12"], glow: "#ff5a68", ribbonText: "#a5001a", year: "#ffffff" },
  // Electric blue: saturated, bright, with a cold glow.
  west: { top: "#36b6ff", mid: "#0a6cff", deep: "#05246e", trim: ["#ffffff", "#c9d6e8", "#6b7c94"], glow: "#5ad1ff", ribbonText: "#0a4fd6", year: "#ffffff" },
  // League champions: black felt, gold everything.
  champion: { top: "#34302a", mid: "#15130f", deep: "#000000", trim: ["#fff3c4", "#f2c14e", "#9a6b12"], glow: "#f2c14e", ribbonText: "#3d2a00", year: "#f5c542" },
  other: { top: "#fcd34d", mid: "#d97706", deep: "#5c2c03", trim: ["#fff7e0", "#e5e7eb", "#6b7280"], glow: "#fde68a", ribbonText: "#92400e", year: "#ffffff" },
};

export const paletteFor = (b: Pick<BannerData, "kind" | "division">): Palette =>
  b.kind === "champion" ? PALETTES.champion! : (PALETTES[(b.division ?? "").trim().toLowerCase()] ?? PALETTES.other!);

/** Text without emoji and joiners, for lettering on felt. */
const plain = (s: string) => s.replace(/[\p{Extended_Pictographic}‍️]/gu, "").replace(/\s+/g, " ").trim();
/** Font size that fits upper-case condensed `text` in `width`, capped at `max`. */
const fit = (text: string, width: number, max: number) => Math.min(max, width / Math.max(1, text.length * 0.5));
const ordinal = (k: number) => {
  const s = ["th", "st", "nd", "rd"], v = k % 100;
  return `${k}${s[(v - 20) % 10] ?? s[v] ?? s[0]}`;
};

function star(cx: number, cy: number, r: number) {
  let d = "";
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.42 : r;
    d += `${i ? "L" : "M"}${n(cx + rr * Math.cos(a))} ${n(cy + rr * Math.sin(a))}`;
  }
  return `${d}Z`;
}

const CUP = "M-7 -8h14v4a7 7 0 0 1-14 0z M-7 -6h-4a4 4 0 0 0 5 5 M7 -6h4a4 4 0 0 1-5 5 M0 3v4 M-5 9h10";

export const BANNER_VIEWBOX: [number, number, number, number] = [0, 0, 200, 350];
export const DIVISION_BANNER_VIEWBOX = BANNER_VIEWBOX;

export function renderBanner(b: BannerData, opts: { uid?: string; motion?: boolean; width?: number } = {}): string {
  const p = paletteFor(b);
  const id = `bn${cleanUid(opts.uid ?? `${b.kind}${b.division ?? ""}${b.year ?? ""}`)}`;
  const motion = opts.motion ?? true;
  const generic = b.year === undefined;
  const team = plain(b.team ?? "").toUpperCase();
  const owner = plain(b.owner ?? "").toUpperCase();
  const word = b.kind === "champion" ? "CHAMPIONS" : plain(b.division ?? "").toUpperCase();
  const ribbon = b.kind === "champion" ? "LEAGUE CHAMPIONS" : "DIVISION CHAMPIONS";
  const league = plain(b.league).toUpperCase();
  const titleNo = Math.max(1, b.titleNo ?? 1);
  const body = "M22 22H178V286L100 334L22 286Z";
  const inner = "M30 30H170V281L100 323L30 281Z";
  const stars = Math.min(12, titleNo);
  const starRow = Array.from({ length: stars }, (_, i) => {
    const row = Math.floor(i / 6);
    const inRow = row === 0 ? Math.min(stars, 6) : stars - 6;
    const k = i - row * 6;
    return `<path d="${star(100 + (k - (inRow - 1) / 2) * 15, 222 + row * 14, 5.2)}"/>`;
  }).join("");
  const size = opts.width ? ` width="${opts.width}" height="${Math.round((opts.width * 350) / 200)}"` : "";
  const what = b.kind === "champion" ? "League Champions" : `${b.division} Division Champions`;
  const label = generic ? `${what} banner` : `${b.year} ${what}: ${plain(b.team ?? "")} (${plain(b.owner ?? "")}), ${b.record ?? ""}`;
  const t = (x: number, y: number, fs: number, text: string, extra = "") =>
    `<text x="${x}" y="${y}" text-anchor="middle" font-family="${FONT}" font-size="${n(fs)}" ${extra}>${esc(text)}</text>`;

  // The middle of the banner: a season's details, or a stand-in for the catalog.
  const middle = generic
    ? t(100, 196, 13, "ONE BANNER", `font-weight="800" letter-spacing="2" fill="#fff"`) +
      t(100, 212, 13, "FOR EVERY WINNER", `font-weight="800" letter-spacing="2" fill="#fff"`) +
      `<g fill="${p.trim[1]}" stroke="${p.trim[2]}" stroke-width="0.5"><path d="${star(85, 236, 5.2)}"/><path d="${star(100, 236, 5.2)}"/><path d="${star(115, 236, 5.2)}"/></g>`
    : t(100, 191, fit(team, 128, 17), team, `font-weight="800" letter-spacing="0.6" fill="#fff"`) +
      t(100, 205, fit(owner, 120, 10), owner, `font-weight="600" letter-spacing="1.4" fill="${p.trim[0]}" opacity="0.9"`) +
      `<g fill="${p.trim[1]}" stroke="${p.trim[2]}" stroke-width="0.5">${starRow}</g>` +
      t(100, stars > 6 ? 252 : 240, 7.5, `${ordinal(titleNo).toUpperCase()} ${b.kind === "champion" ? "LEAGUE" : "DIVISION"} TITLE`, `font-weight="600" letter-spacing="1.2" fill="#fff" opacity="0.85"`) +
      t(100, stars > 6 ? 268 : 258, 11, `${b.record ?? ""}${b.seed ? ` · #${b.seed} SEED` : ""}`, `font-weight="700" letter-spacing="1.6" fill="#fff"`) +
      (b.kind === "champion" && b.final ? t(100, stars > 6 ? 282 : 274, 9, `FINAL ${b.final}`, `font-weight="700" letter-spacing="1.2" fill="${p.trim[1]}"`) : "");

  // The foot: a trophy for champions, the gold tag for a division winner who also won the league, else a star.
  const foot =
    b.kind === "champion"
      ? `<g transform="translate(100 300)"><path d="${CUP}" fill="none" stroke="${p.trim[1]}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></g>`
      : b.champion
        ? `<g transform="translate(100 296)"><path d="M-44 -9h88l-6 9 6 9h-88l6-9z" fill="#f5c542" stroke="#7a5200" stroke-width="0.8"/>${t(0, 3, 8, "LEAGUE CHAMPION", `font-weight="800" letter-spacing="0.6" fill="#3d2a00"`)}</g>`
        : `<path d="${star(100, 298, 6)}" fill="${p.trim[1]}" opacity="0.9"/>`;

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 350"${size} role="img" aria-label="${esc(label)}">` +
    `<defs>` +
    `<linearGradient id="${id}-felt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.top}"/><stop offset="0.35" stop-color="${p.mid}"/><stop offset="1" stop-color="${p.deep}"/></linearGradient>` +
    `<linearGradient id="${id}-trim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${p.trim[0]}"/><stop offset="0.45" stop-color="${p.trim[1]}"/><stop offset="1" stop-color="${p.trim[2]}"/></linearGradient>` +
    `<linearGradient id="${id}-rod" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f4f6fa"/><stop offset="0.5" stop-color="#8b94a3"/><stop offset="1" stop-color="#2b3038"/></linearGradient>` +
    `<linearGradient id="${id}-sheen" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="0.5" stop-color="#fff" stop-opacity="0.22"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>` +
    `<pattern id="${id}-weave" width="4" height="4" patternUnits="userSpaceOnUse"><path d="M0 4L4 0" stroke="#000" stroke-opacity="0.12" stroke-width="0.6"/></pattern>` +
    `<clipPath id="${id}-clip"><path d="${body}"/></clipPath>` +
    `<radialGradient id="${id}-glow" cx="0.5" cy="0.35" r="0.65"><stop offset="0" stop-color="${p.glow}" stop-opacity="${b.kind === "champion" ? 0.28 : 0.55}"/><stop offset="1" stop-color="${p.glow}" stop-opacity="0"/></radialGradient>` +
    `</defs>` +
    `<rect x="8" y="10" width="184" height="7" rx="3.5" fill="url(#${id}-rod)"/>` +
    `<circle cx="9" cy="13.5" r="5" fill="url(#${id}-trim)"/><circle cx="191" cy="13.5" r="5" fill="url(#${id}-trim)"/>` +
    `<g>` +
    (motion ? `<animateTransform attributeName="transform" type="rotate" values="-1.1 100 14;1.1 100 14;-1.1 100 14" dur="7s" repeatCount="indefinite"/>` : "") +
    [40, 70, 100, 130, 160].map((x) => `<path d="M${x - 5} 14v12M${x + 5} 14v12" stroke="url(#${id}-trim)" stroke-width="2.2"/>`).join("") +
    `<path d="${body}" fill="#000" opacity="0.45" transform="translate(3 4)"/>` +
    `<path d="${body}" fill="url(#${id}-felt)"/>` +
    `<g clip-path="url(#${id}-clip)">` +
    `<rect x="0" y="0" width="200" height="350" fill="url(#${id}-glow)"/>` +
    `<rect x="0" y="0" width="200" height="350" fill="url(#${id}-weave)"/>` +
    `<path d="M22 22h9v270h-9zM169 22h9v270h-9z" fill="${b.kind === "champion" ? p.trim[2] : p.deep}" opacity="${b.kind === "champion" ? 0.35 : 0.45}"/>` +
    (motion ? `<rect x="-120" y="0" width="90" height="350" fill="url(#${id}-sheen)" transform="skewX(-18)"><animate attributeName="x" values="-160;260" dur="6.5s" repeatCount="indefinite"/></rect>` : "") +
    `</g>` +
    `<path d="${body}" fill="none" stroke="url(#${id}-trim)" stroke-width="3.2" stroke-linejoin="round"/>` +
    `<path d="${inner}" fill="none" stroke="${p.trim[0]}" stroke-opacity="0.75" stroke-width="0.9" stroke-dasharray="2.2 1.6"/>` +
    t(100, 47, fit(league, 118, 9.5), league, `font-weight="700" letter-spacing="1.6" fill="${p.trim[0]}" opacity="0.92"`) +
    `<path d="M48 54h104" stroke="${p.trim[1]}" stroke-width="0.8" opacity="0.8"/>` +
    (generic
      ? `<g fill="${p.trim[1]}"><path d="${star(76, 84, 9)}"/><path d="${star(100, 80, 11)}"/><path d="${star(124, 84, 9)}"/></g>`
      : t(100, 98, 46, String(b.year), `font-weight="800" letter-spacing="1" fill="${p.year}" stroke="${p.deep}" stroke-width="1.2" paint-order="stroke"`)) +
    t(100, 136, word.length > 6 ? fit(word, 108, 28) : fit(word, 132, 36), word, `font-weight="800" letter-spacing="${word.length > 6 ? 1 : 3}" fill="none" stroke="${b.kind === "champion" ? p.trim[1] : "#fff"}" stroke-width="1.3"`) +
    `<path d="M26 146h148v20H26z" fill="url(#${id}-trim)"/><path d="M26 146l-8 10 8 10zM174 146l8 10-8 10z" fill="${p.trim[2]}"/>` +
    t(100, 160.5, 11, ribbon, `font-weight="800" letter-spacing="2.2" fill="${p.ribbonText}"`) +
    middle +
    foot +
    `<path d="M100 334v6" stroke="url(#${id}-trim)" stroke-width="1.4"/><path d="M96 340h8l-1 9h-6z" fill="url(#${id}-trim)"/>` +
    `</g></svg>`
  );
}

/** Division banner (kept for the design preview script). */
export const renderDivisionBanner = (b: DivisionBannerData, opts: { uid?: string; motion?: boolean; width?: number } = {}) => renderBanner({ ...b, kind: "division" }, opts);

/** The award ids drawn as banners, and which kind and division each is. */
export const BANNER_AWARDS: Record<string, { kind: BannerData["kind"]; division?: string }> = {
  "champion-banner": { kind: "champion" },
  "division-banner-east": { kind: "division", division: "East" },
  "division-banner-west": { kind: "division", division: "West" },
};
export const isBannerAward = (id: string) => id in BANNER_AWARDS;
