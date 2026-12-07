/**
 * Champion banners, hung like a conference champions banner in the rafters: one per division winner per season
 * (East in candy apple red with gold trim, West in electric blue with chrome trim) and one per league champion (black
 * with gold). Every banner is its own: the year, that season's team name, the owner, the record and seed, one star for
 * each title of its kind the owner had won by then, and for division winners a gold tag when the team also won the
 * league. A "generic" banner (no season) stands in for the award in catalogs. Original art: no league or team marks.
 */
import { cleanUid, esc, FONT, n } from "./hardware-art";
import { divisionPalette, type BannerColors, type Palette } from "./banner-colors";

export type BannerData = {
  kind: "division" | "champion" | "founder";
  /** Division slot (East, West) for a division banner: picks its colours. */
  division?: string;
  /** The division's name as the league calls it, written on the banner (the slot name when absent). */
  divisionLabel?: string;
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
  /** Division banner colours picked by an admin (East, West, top tier); the default set when absent. */
  colors?: BannerColors;
  /** Division banner: this owner's earlier titles in this division, oldest first (shown along the foot). */
  priorYears?: number[];
  /** Champion banner: the final's score, e.g. "132.40–118.20". */
  final?: string;
  /** Founder banner: the league's first season, and the seasons this owner has played. */
  since?: number;
  seasons?: number;
};

/**
 * League Champions and division banners step up with the owner's title count (division banners count titles in that
 * division only). Titles 1 and 2 are standard; titles 3 and 4 add a laurel round the year, a solid double border and
 * fringe; title 5 and on add a crown. Division colours, including the 5+ look, come from banner-colors.ts.
 */
export const championTier = (titleNo: number): 1 | 2 | 3 => (titleNo >= 5 ? 3 : titleNo >= 3 ? 2 : 1);
/** Kept for the design preview script. */
export type DivisionBannerData = Omit<BannerData, "kind"> & { division: string; year: number; team: string; owner: string; record: string; titleNo: number };


const PALETTES: Record<string, Palette> = {
  // League champions: black felt, gold everything.
  champion: { top: "#34302a", mid: "#15130f", deep: "#000000", trim: ["#fff3c4", "#f2c14e", "#9a6b12"], glow: "#f2c14e", ribbonText: "#3d2a00", year: "#f5c542", accent: "#f2c14e", glowOpacity: 0.28 },
  // Five titles and on: gold felt, black lettering.
  legend: { top: "#ffe48f", mid: "#e6b031", deep: "#8a5a00", trim: ["#fff8dc", "#1b1200", "#000000"], glow: "#fff3c4", ribbonText: "#f5c542", year: "#1b1200", ink: "#1b1200", soft: "#3d2a00", ribbonFill: "#1b1200", word: "#1b1200", accent: "#1b1200", fringe: "#8a5a00", yearStroke: "#fff3c4", starFill: "#1b1200", starStroke: "#fff3c4", glowOpacity: 0.28 },
  // Founding members: the Original card's navy, with gold.
  founder: { top: "#2d4fb0", mid: "#1d3a8a", deep: "#040a1f", trim: ["#fff3c4", "#f2c14e", "#9a6b12"], glow: "#a5b4fc", ribbonText: "#1d3a8a", year: "#f5c542", word: "#f2c14e" },
  other: { top: "#fcd34d", mid: "#d97706", deep: "#5c2c03", trim: ["#fff7e0", "#e5e7eb", "#6b7280"], glow: "#fde68a", ribbonText: "#92400e", year: "#ffffff" },
};

export const paletteFor = (b: Pick<BannerData, "kind" | "division" | "titleNo" | "year" | "colors">): Palette =>
  b.kind === "division"
    ? (divisionPalette(b.division ?? "", b.year !== undefined && championTier(b.titleNo ?? 1) === 3, b.colors) ?? PALETTES.other!)
    : b.kind === "founder"
    ? PALETTES.founder!
    : b.kind === "champion"
      ? b.year !== undefined && championTier(b.titleNo ?? 1) === 3 ? PALETTES.legend! : PALETTES.champion!
      : (PALETTES[`${(b.division ?? "").trim().toLowerCase()}${b.year !== undefined && championTier(b.titleNo ?? 1) === 3 ? "-legend" : ""}`] ??
          PALETTES[(b.division ?? "").trim().toLowerCase()] ??
          PALETTES.other!);

/** Text without emoji and joiners, for lettering on felt. */
const plain = (s: string) => s.replace(/[\p{Extended_Pictographic}‍️]/gu, "").replace(/\s+/g, " ").trim();
/** Font size that fits upper-case condensed `text` in `width`, capped at `max`. */
const fit = (text: string, width: number, max: number) => Math.min(max, width / Math.max(1, text.length * 0.6));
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
const CROWN = "M-15 6L-17 -7L-8 0L0 -10L8 0L17 -7L15 6Z";
/** The founders' oak (as on the Original card), in a 24-unit box. */
const OAK = "M12 3.5a4.5 4.5 0 0 1 4.3 3.1A3.6 3.6 0 0 1 17.6 13.6H6.4A3.6 3.6 0 0 1 7.7 6.6A4.5 4.5 0 0 1 12 3.5z M12 13.6V20.5 M12 16.6l-2.6-2.2 M12 15.6l2.4-1.9 M8.5 20.5h7";

/** Laurel sprays either side of (cx, cy): leaves along an arc of radius r from `from`° to `to`° (SVG angles). */
function laurel(cx: number, cy: number, r: number, color: string, from = 156, to = 210) {
  let out = "";
  for (const side of [1, -1]) {
    const count = 8;
    for (let i = 0; i <= count; i++) {
      const deg = from + ((to - from) * i) / count;
      const a = (deg * Math.PI) / 180;
      const x = cx + side * r * Math.cos(a);
      const y = cy + r * Math.sin(a);
      const len = 4.6 * (1 - i / (count * 2.6));
      const tilt = side === 1 ? deg + 125 : 180 - deg - 125;
      out += `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(len)}" ry="${n(len * 0.38)}" transform="rotate(${n(tilt)} ${n(x)} ${n(y)})"/>`;
    }
  }
  return `<g fill="${color}" opacity="0.95">${out}</g>`;
}

/** Gold fringe along the two edges of the banner's point. */
function fringe(color: string) {
  let d = "";
  for (let i = 0; i <= 18; i++) {
    const t = i / 18;
    const lx = 22 + 78 * t, ly = 286 + 48 * t;
    const rx = 178 - 78 * t;
    d += `M${n(lx)} ${n(ly)}l-1.6 6.5M${n(rx)} ${n(ly)}l1.6 6.5`;
  }
  return `<path d="${d}" stroke="${color}" stroke-width="1.2" stroke-linecap="round"/>`;
}

export const BANNER_VIEWBOX: [number, number, number, number] = [0, 0, 200, 350];
export const DIVISION_BANNER_VIEWBOX = BANNER_VIEWBOX;

export function renderBanner(b: BannerData, opts: { uid?: string; motion?: boolean; width?: number } = {}): string {
  const p = paletteFor(b);
  const id = `bn${cleanUid(opts.uid ?? `${b.kind}${b.division ?? ""}${b.year ?? ""}`)}`;
  const motion = opts.motion ?? true;
  const generic = b.year === undefined;
  const team = plain(b.team ?? "").toUpperCase();
  const owner = plain(b.owner ?? "").toUpperCase();
  const word = b.kind === "champion" ? "CHAMPION" : b.kind === "founder" ? "ORIGINAL" : plain(b.divisionLabel ?? b.division ?? "").toUpperCase();
  const ribbon = b.kind === "champion" ? "LEAGUE CHAMPION" : b.kind === "founder" ? "FOUNDING MEMBER" : "DIVISION CHAMPION";
  const tier = (b.kind === "champion" || b.kind === "division") && !generic ? championTier(b.titleNo ?? 1) : 1;
  const accent = p.accent ?? "#f2c14e";
  const ink = p.ink ?? "#fff";
  const soft = p.soft ?? p.trim[0];
  const league = plain(b.league).toUpperCase();
  const titleNo = Math.max(1, b.titleNo ?? 1);
  // A division banner's earlier titles, four to a line along the foot (up to three lines; older years drop off first).
  const prior = b.kind === "division" && !generic ? (b.priorYears ?? []).filter((y) => y !== b.year) : [];
  const priorLines: number[][] = [];
  const shown = prior.slice(-12);
  for (let i = 0; i < shown.length; i += 4) priorLines.push(shown.slice(i, i + 4));
  const lift = priorLines.length ? 4 : 0;
  const body = "M22 22H178V286L100 334L22 286Z";
  const inner = "M30 30H170V281L100 323L30 281Z";
  // Stars: titles of this kind so far, or a founder's seasons (smaller, seven to a row).
  const count = b.kind === "founder" ? Math.min(21, Math.max(1, b.seasons ?? 1)) : Math.min(12, titleNo);
  const perRow = b.kind === "founder" ? 7 : 6;
  const gap = b.kind === "founder" ? 13 : 15;
  const sr = b.kind === "founder" ? 4.4 : 5.2;
  const rows = Math.ceil(count / perRow);
  const stars = count;
  const starRow = Array.from({ length: count }, (_, i) => {
    const row = Math.floor(i / perRow);
    const inRow = row < rows - 1 ? perRow : count - row * perRow;
    const k = i - row * perRow;
    return `<path d="${star(100 + (k - (inRow - 1) / 2) * gap, 222 + row * 12, sr)}"/>`;
  }).join("");
  const below = 222 + (rows - 1) * 12;
  const size = opts.width ? ` width="${opts.width}" height="${Math.round((opts.width * 350) / 200)}"` : "";
  const what = b.kind === "champion" ? "League Champion" : b.kind === "founder" ? "Founding member" : `${b.divisionLabel ?? b.division} Division Champion`;
  const label = generic
    ? `${what} banner`
    : b.kind === "founder"
      ? `Founding member since ${b.since ?? b.year}: ${plain(b.owner ?? "")}, ${b.seasons ?? ""} seasons`
      : `${b.year} ${what}${tier > 1 ? ` (title ${titleNo})` : ""}: ${plain(b.team ?? "")} (${plain(b.owner ?? "")}), ${b.record ?? ""}${prior.length ? `; also ${prior.join(", ")}` : ""}`;
  const t = (x: number, y: number, fs: number, text: string, extra = "") =>
    `<text x="${x}" y="${y}" text-anchor="middle" font-family="${FONT}" font-size="${n(fs)}" ${extra}>${esc(text)}</text>`;

  // The middle of the banner: a season's details, or a stand-in for the catalog.
  const middle = generic
    ? t(100, 196, 13, "ONE BANNER", `font-weight="800" letter-spacing="2" fill="#fff"`) +
      t(100, 212, 13, "FOR EVERY WINNER", `font-weight="800" letter-spacing="2" fill="#fff"`) +
      `<g fill="${p.trim[1]}" stroke="${p.trim[2]}" stroke-width="0.5"><path d="${star(85, 236, 5.2)}"/><path d="${star(100, 236, 5.2)}"/><path d="${star(115, 236, 5.2)}"/></g>`
    : b.kind === "founder"
      ? t(100, 191, fit(owner, 128, 17), owner, `font-weight="800" letter-spacing="0.6" fill="${ink}"`) +
        t(100, 205, fit(`FIRST TEAM ${team}`, 120, 9), `FIRST TEAM: ${team}`, `font-weight="600" letter-spacing="1.2" fill="${soft}" opacity="0.9"`) +
        `<g fill="${p.trim[1]}" stroke="${p.trim[2]}" stroke-width="0.5">${starRow}</g>` +
        t(100, below + 18, 9.5, `${b.seasons ?? count} SEASONS · STILL HERE`, `font-weight="700" letter-spacing="1.4" fill="${ink}"`)
      : t(100, 191, fit(team, 128, 17), team, `font-weight="800" letter-spacing="0.6" fill="${ink}"`) +
        t(100, 205, fit(owner, 120, 10), owner, `font-weight="600" letter-spacing="1.4" fill="${soft}" opacity="0.9"`) +
        `<g fill="${p.starFill ?? p.trim[1]}" stroke="${p.starStroke ?? p.trim[2]}" stroke-width="0.5">${starRow}</g>` +
        t(100, (stars > 6 ? 252 : 240) - lift, 7.5, `${ordinal(titleNo).toUpperCase()} ${b.kind === "champion" ? "LEAGUE" : "DIVISION"} TITLE`, `font-weight="600" letter-spacing="1.2" fill="${ink}" opacity="0.85"`) +
        t(100, (stars > 6 ? 268 : 258) - lift * 2, 11, `${b.record ?? ""}${b.seed ? ` · #${b.seed} SEED` : ""}`, `font-weight="700" letter-spacing="1.6" fill="${ink}"`) +
        (b.kind === "champion" && b.final ? t(100, stars > 6 ? 282 : 274, 9, `FINAL ${b.final}`, `font-weight="700" letter-spacing="1.2" fill="${p.starFill ?? p.trim[1]}"`) : "");

  // The foot: a trophy for champions, the gold tag for a division winner who also won the league, else a star.
  const foot =
    b.kind === "founder"
      ? `<g transform="translate(86 286) scale(1.15)"><path d="${OAK}" fill="none" stroke="${p.trim[1]}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></g>`
      : b.kind === "champion"
      ? `<g transform="translate(100 300)"><path d="${CUP}" fill="none" stroke="${p.starFill ?? p.trim[1]}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></g>`
      : priorLines.length
        ? priorLines.map((line, i) => t(100, 274 + i * 9, 7.5, line.join(" · "), `font-weight="700" letter-spacing="0.8" fill="${p.starFill ?? p.trim[1]}"`)).join("") +
          (b.champion
            ? `<g transform="translate(100 ${n(287 + priorLines.length * 9)}) scale(0.8)"><path d="M-44 -9h88l-6 9 6 9h-88l6-9z" fill="#f5c542" stroke="#7a5200" stroke-width="0.8"/>${t(0, 2.6, 7, "LEAGUE CHAMPION", `font-weight="800" letter-spacing="0.4" fill="#3d2a00"`)}</g>`
            : `<path d="${star(100, 287 + priorLines.length * 9, 4.5)}" fill="${p.trim[1]}" opacity="0.9"/>`)
      : b.champion
        ? `<g transform="translate(100 296)"><path d="M-44 -9h88l-6 9 6 9h-88l6-9z" fill="#f5c542" stroke="#7a5200" stroke-width="0.8"/>${t(0, 2.6, 7, "LEAGUE CHAMPION", `font-weight="800" letter-spacing="0.4" fill="#3d2a00"`)}</g>`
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
    `<radialGradient id="${id}-glow" cx="0.5" cy="0.35" r="0.65"><stop offset="0" stop-color="${p.glow}" stop-opacity="${p.glowOpacity ?? 0.55}"/><stop offset="1" stop-color="${p.glow}" stop-opacity="0"/></radialGradient>` +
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
    (tier >= 2 ? fringe(p.fringe ?? accent) : "") +
    `<path d="${body}" fill="none" stroke="url(#${id}-trim)" stroke-width="3.2" stroke-linejoin="round"/>` +
    (tier >= 2
      ? `<path d="${inner}" fill="none" stroke="${accent}" stroke-width="1.8" stroke-linejoin="round"/>`
      : `<path d="${inner}" fill="none" stroke="${p.trim[0]}" stroke-opacity="0.75" stroke-width="0.9" stroke-dasharray="2.2 1.6"/>`) +
    (tier === 3
      ? t(100, 41, fit(league, 118, 9.5), league, `font-weight="700" letter-spacing="1.6" fill="${ink}" opacity="0.92"`) +
        `<g transform="translate(100 57)"><path d="${CROWN}" fill="${accent}"/><circle cx="-17" cy="-7" r="1.8" fill="${accent}"/><circle cx="0" cy="-10" r="1.8" fill="${accent}"/><circle cx="17" cy="-7" r="1.8" fill="${accent}"/></g>`
      : t(100, 47, fit(league, 118, 9.5), league, `font-weight="700" letter-spacing="1.6" fill="${soft}" opacity="0.92"`) +
        `<path d="M48 54h104" stroke="${p.trim[1]}" stroke-width="0.8" opacity="0.8"/>`) +
    // Laurel sprays either side of the year, clear of the digits.
    (tier >= 2 ? laurel(100, tier === 3 ? 88 : 84, 56, accent) : b.kind === "founder" && !generic ? laurel(100, 88, 50, "#f2c14e") : "") +
    (generic
      ? `<g fill="${p.trim[1]}"><path d="${star(76, 84, 9)}"/><path d="${star(100, 80, 11)}"/><path d="${star(124, 84, 9)}"/></g>`
      : b.kind === "founder"
        ? t(100, 76, 12, "EST.", `font-weight="700" letter-spacing="3" fill="${soft}"`) + t(100, 103, 30, String(b.since ?? b.year), `font-weight="800" letter-spacing="1" fill="${p.year}" stroke="${p.deep}" stroke-width="1.2" paint-order="stroke"`)
        : t(100, tier === 3 ? 102 : tier === 2 ? 97 : 98, tier >= 2 ? 38 : 46, String(b.year), `font-weight="800" letter-spacing="1" fill="${p.year}" stroke="${p.yearStroke ?? p.deep}" stroke-width="1.2" paint-order="stroke"`)) +
    t(100, 136, word.length > 6 ? fit(word, 108, 28) : fit(word, 132, 36), word, `font-weight="800" letter-spacing="${word.length > 6 ? 1 : 3}" fill="none" stroke="${p.word ?? (b.kind === "champion" ? p.trim[1] : "#fff")}" stroke-width="1.3"`) +
    `<path d="M26 146h148v20H26z" fill="${p.ribbonFill ?? `url(#${id}-trim)`}"/><path d="M26 146l-8 10 8 10zM174 146l8 10-8 10z" fill="${p.trim[2]}"/>` +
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
  "founder-banner": { kind: "founder" },
  "division-banner-east": { kind: "division", division: "East" },
  "division-banner-west": { kind: "division", division: "West" },
};
export const isBannerAward = (id: string) => id in BANNER_AWARDS;
