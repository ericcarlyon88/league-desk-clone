/**
 * The league's perpetual trophies: one for the league championship and one for each division. Every winner is
 * engraved on a brass nameplate on the trophy's black plinth, oldest first; the plinth keeps spare plates and adds a
 * wider step when they run out. The reigning holder's plate is gold. Every plate carries data-i (its winner's index)
 * so a page can make the plates interactive.
 *
 *   league    a silver football in kicking position on a tall, three-sided tapered stand
 *   division  a silver football lying on a short waisted pedestal with an enamel band in the division's colour
 *             (East candy apple red, West electric blue)
 *
 * In the spirit of pro football's championship trophies, but original: no league's names, logos or exact designs.
 */
import { esc, FONT, n } from "./hardware-art";

/** titleNo: the owner's titles of this kind up to and including this one (division titles count East and West together). */
export type CupChampion = { year: number; owner: string; team: string; titleNo?: number };

/** Nameplates step up like the banners: titles 1-2 standard, 3-4 laurel and a double border, 5+ enamel with a crown. */
export const plateTier = (titleNo = 1): 1 | 2 | 3 => (titleNo >= 5 ? 3 : titleNo >= 3 ? 2 : 1);

/** The 5+ enamel plate: its colours and its lettering. */
type Enamel = { top: string; bottom: string; letter: string; letterLight: string };
const LEGEND_PLATES: Record<string, Enamel> = {
  league: { top: "#2a2a2e", bottom: "#050505", letter: "#f4c542", letterLight: "#fff1b8" },
  east: { top: "#ff1f35", bottom: "#b8001b", letter: "#fff1b8", letterLight: "#ffffff" },
  west: { top: "#0a3fb8", bottom: "#010824", letter: "#e6eef8", letterLight: "#ffffff" },
};
export type TrophyKind = "league" | "division";
/** division: the slot (East, West) that picks the enamel colours; divisionLabel: the name engraved (the division by default). */
export type TrophyOpts = { uid?: string; motion?: boolean; league?: string; title?: string; division?: string; divisionLabel?: string };

const plain = (s: string) => s.replace(/[\p{Extended_Pictographic}‍️]/gu, "").replace(/\s+/g, " ").trim();
const fit = (text: string, width: number, max: number) => Math.min(max, width / Math.max(1, text.length * 0.52));
const surname = (s: string) => {
  const parts = plain(s).split(" ").filter(Boolean);
  return (parts[parts.length - 1] ?? "").toUpperCase();
};
const label = (c: CupChampion) => esc(`${c.year}: ${plain(c.team)}, ${plain(c.owner)}`);
const sorted = (cs: CupChampion[]) => [...cs].sort((a, b) => a.year - b.year);

const ENAMEL: Record<string, [string, string, string]> = {
  east: ["#ff4a5a", "#ff0a26", "#c4001c"],
  west: ["#36b6ff", "#0a6cff", "#05246e"],
};
const enamelFor = (division?: string): [string, string, string] => ENAMEL[(division ?? "").trim().toLowerCase()] ?? ["#fcd34d", "#d97706", "#5c2c03"];

function defs(id: string, enamel: [string, string, string], legend: Enamel = LEGEND_PLATES.league!) {
  return (
    `<linearGradient id="${id}-silver" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#5b6573"/><stop offset="0.22" stop-color="#d4dae3"/><stop offset="0.42" stop-color="#ffffff"/><stop offset="0.62" stop-color="#aab3c0"/><stop offset="1" stop-color="#3f4754"/></linearGradient>` +
    `<linearGradient id="${id}-silverd" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#3a414d"/><stop offset="0.5" stop-color="#9aa3b0"/><stop offset="1" stop-color="#5b6573"/></linearGradient>` +
    `<radialGradient id="${id}-ball" cx="0.38" cy="0.3" r="0.8"><stop offset="0" stop-color="#ffffff"/><stop offset="0.35" stop-color="#dfe4eb"/><stop offset="0.75" stop-color="#8d96a4"/><stop offset="1" stop-color="#4b5462"/></radialGradient>` +
    `<linearGradient id="${id}-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff1b8"/><stop offset="0.3" stop-color="#f4c542"/><stop offset="0.6" stop-color="#c98f12"/><stop offset="1" stop-color="#7a5200"/></linearGradient>` +
    `<linearGradient id="${id}-brass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d9bd78"/><stop offset="0.35" stop-color="#efdba3"/><stop offset="0.55" stop-color="#c7a356"/><stop offset="1" stop-color="#9c7a30"/></linearGradient>` +
    `<linearGradient id="${id}-lacquer" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#050505"/><stop offset="0.35" stop-color="#2a2a2e"/><stop offset="0.55" stop-color="#151517"/><stop offset="1" stop-color="#030303"/></linearGradient>` +
    `<linearGradient id="${id}-trim" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#6b7482"/><stop offset="0.45" stop-color="#ffffff"/><stop offset="1" stop-color="#6b7482"/></linearGradient>` +
    `<linearGradient id="${id}-enamel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${enamel[0]}"/><stop offset="0.5" stop-color="${enamel[1]}"/><stop offset="1" stop-color="${enamel[2]}"/></linearGradient>` +
    `<linearGradient id="${id}-wood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a2c1a"/><stop offset="0.5" stop-color="#2c180d"/><stop offset="1" stop-color="#160b05"/></linearGradient>` +
    `<linearGradient id="${id}-woodtop" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a2214"/><stop offset="1" stop-color="#7a4e33"/></linearGradient>` +
    `<linearGradient id="${id}-edges" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#000" stop-opacity="0.55"/><stop offset="0.12" stop-color="#000" stop-opacity="0"/><stop offset="0.5" stop-color="#fff" stop-opacity="0.05"/><stop offset="0.88" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.6"/></linearGradient>` +
    `<pattern id="${id}-grain" width="220" height="14" patternUnits="userSpaceOnUse"><path d="M0 4 C55 1 110 7 165 3 S220 5 220 5 M0 10 C60 12 120 8 180 11 S220 9 220 9" fill="none" stroke="#0e0703" stroke-opacity="0.6" stroke-width="0.7"/></pattern>` +
    `<radialGradient id="${id}-screw" cx="0.35" cy="0.35" r="0.7"><stop offset="0" stop-color="#fff6d8"/><stop offset="1" stop-color="#8c6a22"/></radialGradient>` +
    `<radialGradient id="${id}-floor" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#000" stop-opacity="0.65"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>` +
    `<linearGradient id="${id}-enamel5" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${legend.top}"/><stop offset="1" stop-color="${legend.bottom}"/></linearGradient>` +
    `<linearGradient id="${id}-sheen" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="0.5" stop-color="#fff" stop-opacity="0.32"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>`
  );
}

/** A silver football centred on (cx, cy), half-length a, half-width b, turned `deg` degrees, laces up. */
function football(id: string, cx: number, cy: number, a: number, b: number, deg: number) {
  const laces = Array.from({ length: 7 }, (_, i) => {
    const x = -a * 0.32 + (i * a * 0.64) / 6;
    return `M${n(x)} ${n(-b * 0.2)}v${n(b * 0.26)}`;
  }).join("");
  return (
    `<g transform="translate(${n(cx)} ${n(cy)}) rotate(${deg})">` +
    `<path d="M${-a} 0 C${n(-a * 0.55)} ${n(-b * 1.33)} ${n(a * 0.55)} ${n(-b * 1.33)} ${a} 0 C${n(a * 0.55)} ${n(b * 1.33)} ${n(-a * 0.55)} ${n(b * 1.33)} ${-a} 0 Z" fill="url(#${id}-ball)" stroke="#4b5462" stroke-width="1.2"/>` +
    `<path d="M${n(-a * 0.92)} ${n(-b * 0.12)} C${n(-a * 0.4)} ${n(-b * 0.62)} ${n(a * 0.4)} ${n(-b * 0.62)} ${n(a * 0.92)} ${n(-b * 0.12)}" fill="none" stroke="#6b7482" stroke-width="1"/>` +
    `<path d="M${n(-a * 0.92)} ${n(b * 0.12)} C${n(-a * 0.4)} ${n(b * 0.62)} ${n(a * 0.4)} ${n(b * 0.62)} ${n(a * 0.92)} ${n(b * 0.12)}" fill="none" stroke="#6b7482" stroke-width="1"/>` +
    `<path d="M${n(-a * 0.36)} ${n(-b * 0.07)}H${n(a * 0.36)}" stroke="#eef1f5" stroke-width="2.6" stroke-linecap="round"/>` +
    `<path d="${laces}" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round"/>` +
    // Stripe bands near the points, kept inside the ball's outline.
    `<path d="M${n(-a * 0.66)} ${n(-b * 0.52)} C${n(-a * 0.61)} ${n(-b * 0.2)} ${n(-a * 0.61)} ${n(b * 0.2)} ${n(-a * 0.66)} ${n(b * 0.52)}" fill="none" stroke="#c2c9d3" stroke-width="2.4"/>` +
    `<path d="M${n(a * 0.66)} ${n(-b * 0.52)} C${n(a * 0.61)} ${n(-b * 0.2)} ${n(a * 0.61)} ${n(b * 0.2)} ${n(a * 0.66)} ${n(b * 0.52)}" fill="none" stroke="#c2c9d3" stroke-width="2.4"/>` +
    `<path d="M${n(-a * 0.55)} ${n(-b * 0.7)} C${n(-a * 0.2)} ${n(-b * 0.98)} ${n(a * 0.2)} ${n(-b * 0.98)} ${n(a * 0.4)} ${n(-b * 0.86)}" fill="none" stroke="#fff" stroke-opacity="0.75" stroke-width="2.4" stroke-linecap="round"/>` +
    `</g>`
  );
}

/**
 * A brass nameplate: bevelled edges, a screw either side, and the year and surname engraved (a dark cut with a light
 * lower lip, the way light catches real engraving).
 */
function plate(id: string, c: CupChampion | undefined, i: number, x: number, y: number, w: number, h: number, reigning: boolean, legend?: Enamel) {
  const tier = c ? plateTier(c.titleNo) : 1;
  const enamel = tier === 3 && legend ? legend : null;
  const bevel =
    `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="1.2" fill="${enamel ? `url(#${id}-enamel5)` : `url(#${id}-${reigning ? "gold" : "brass"})`}"/>` +
    (tier >= 2
      ? `<rect x="${n(x + 3)}" y="${n(y + 3)}" width="${n(w - 6)}" height="${n(h - 6)}" rx="0.8" fill="none" stroke="${enamel ? enamel.letter : "#5c4310"}" stroke-opacity="${enamel ? 0.9 : 0.75}" stroke-width="0.7"/>`
      : "") +
    (reigning && enamel ? `<rect x="${n(x - 1)}" y="${n(y - 1)}" width="${n(w + 2)}" height="${n(h + 2)}" rx="1.6" fill="none" stroke="#f4c542" stroke-width="1.6"/>` : "") +
    `<path d="M${n(x + 0.6)} ${n(y + h - 0.6)}V${n(y + 0.6)}H${n(x + w - 0.6)}" fill="none" stroke="#fff" stroke-opacity="${reigning ? 0.8 : 0.55}" stroke-width="0.9"/>` +
    `<path d="M${n(x + w - 0.6)} ${n(y + 0.6)}V${n(y + h - 0.6)}H${n(x + 0.6)}" fill="none" stroke="#3b2a08" stroke-opacity="0.7" stroke-width="0.9"/>` +
    [x + 5, x + w - 5].map((sx) => `<circle cx="${n(sx)}" cy="${n(y + h / 2)}" r="1.6" fill="url(#${id}-screw)" stroke="#5c4310" stroke-width="0.35"/><path d="M${n(sx - 1)} ${n(y + h / 2)}h2" stroke="#5c4310" stroke-width="0.35"/>`).join("");
  if (!c) return `<g class="plate blank" aria-hidden="true" opacity="0.5">${bevel}</g>`;
  const owner = surname(c.owner);
  // Engraved: a dark cut with a light lower lip on brass; on enamel, raised metal letters.
  const cut = enamel ? enamel.letter : "#3b2a08";
  const lip = enamel ? "#000" : "#fff6d8";
  const engrave = (tx: number, ty: number, size: number, text: string, weight: number, spacing: number) =>
    `<text x="${n(tx)}" y="${n(ty + 0.55)}" text-anchor="middle" font-family="${FONT}" font-weight="${weight}" font-size="${n(size)}" letter-spacing="${spacing}" fill="${lip}" opacity="0.3">${esc(text)}</text>` +
    `<text x="${n(tx)}" y="${n(ty)}" text-anchor="middle" font-family="${FONT}" font-weight="${weight}" font-size="${n(size)}" letter-spacing="${spacing}" fill="${cut}">${esc(text)}</text>`;
  const cx = x + w / 2;
  const yearSize = Math.min(h * (tier === 3 ? 0.33 : tier === 2 ? 0.36 : 0.4), w * (tier >= 2 ? 0.22 : 0.26));
  const yearY = y + h * (tier === 3 ? 0.58 : 0.5);
  // The owner's surname is the big line; the year sits under it. Laurel sprays hug the name.
  const nameSize = fit(owner, w - (tier >= 2 ? 44 : 22), h * (tier === 3 ? 0.36 : 0.42));
  const nameHalf = (owner.length * nameSize * 0.56 + owner.length * 0.6) / 2;
  // Laurel sprays either side of the year (titles 3 and up).
  const spray = (side: 1 | -1) => {
    // Four leaves on a curved stem, rising from below the year and opening outward.
    const bx = cx + side * Math.min(nameHalf + 3, w / 2 - 12), by = yearY + yearSize * 0.1;
    let out = `<path d="M${n(bx)} ${n(by)} q${n(side * yearSize * 0.32)} ${n(-yearSize * 0.45)} 0 ${n(-yearSize * 0.95)}" fill="none" stroke="${cut}" stroke-width="0.5"/>`;
    for (let k = 0; k < 4; k++) {
      const t = k / 3;
      const ly = by - t * yearSize * 0.9;
      const lx = bx + side * Math.sin(t * Math.PI) * yearSize * 0.2;
      const rot = side === 1 ? -35 - t * 25 : 215 + t * 25;
      out += `<ellipse cx="${n(lx + side * yearSize * 0.14)}" cy="${n(ly)}" rx="${n(yearSize * 0.24)}" ry="${n(yearSize * 0.1)}" transform="rotate(${n(rot)} ${n(lx + side * yearSize * 0.14)} ${n(ly)})"/>`;
    }
    return out;
  };
  const laurel = tier >= 2 ? `<g fill="${cut}" opacity="0.9">${spray(1)}${spray(-1)}</g>` : "";
  const crown =
    tier === 3
      ? `<path transform="translate(${n(cx)} ${n(y + h * 0.17)}) scale(${n(h / 120)})" d="M-15 6L-17 -7L-8 0L0 -10L8 0L17 -7L15 6Z" fill="${cut}"/>`
      : "";
  return (
    `<g class="plate${reigning ? " reigning" : ""}${tier > 1 ? ` t${tier}` : ""}" data-i="${i}" tabindex="0" role="button" aria-label="${label(c)}${tier > 1 ? `, title ${c.titleNo}` : ""}">` +
    bevel +
    laurel +
    crown +
    engrave(cx, yearY, nameSize, owner, 800, 0.5) +
    engrave(cx, y + h * 0.86, h * (tier === 3 ? 0.26 : 0.3), String(c.year), 700, 0.8) +
    `</g>`
  );
}

/** Nameplate rows: enough for every winner plus at least one spare, never fewer than two. */
export function plinthRows(count: number, cols = PLATE_COLS): number {
  return Math.max(2, Math.ceil((count + 1) / cols));
}
const PLATE_COLS = 3;

/**
 * The base: one block of polished dark walnut seen slightly from above (its top surface catches the light), a slim
 * silver band at the top and a stepped foot, and a recessed panel holding a nameplate for every winner. It grows a
 * row taller when the plates run out. Returns its markup, the bottom edge and its width.
 */
function plinth(id: string, list: CupChampion[], top: number, cx: number, title: string, legend: Enamel) {
  const PW = 136, PH = 56, G = 8, PADX = 16, PADY = 14;
  const cols = PLATE_COLS;
  const rows = plinthRows(list.length, cols);
  const panelW = cols * PW + (cols - 1) * G + PADX * 2;
  const panelH = rows * PH + (rows - 1) * G + PADY * 2;
  const W = panelW + 44;
  const x = cx - W / 2;
  const topDepth = 16; // how much of the top surface shows
  const faceTop = top + topDepth;
  // An engraved silver title plate sits above the nameplate panel.
  const titleH = 22, titleW = Math.min(panelW - 40, Math.max(180, title.length * 11));
  const faceH = panelH + 40 + titleH + 12;
  const footY = faceTop + faceH;
  const ty = faceTop + 16;
  const px = cx - panelW / 2, py = ty + titleH + 12;
  let plates = "";
  for (let r = 0, i = 0; r < rows; r++)
    for (let c = 0; c < cols; c++, i++)
      plates += plate(id, list[i], i, px + PADX + c * (PW + G), py + PADY + r * (PH + G), PW, PH, i === list.length - 1, legend);
  const svg =
    // Top surface, in perspective: narrower at the back, lit.
    `<path d="M${n(x + 12)} ${n(top)} H${n(x + W - 12)} L${n(x + W)} ${n(faceTop)} H${n(x)} Z" fill="url(#${id}-woodtop)"/>` +
    `<path d="M${n(x)} ${n(faceTop)} H${n(x + W)}" stroke="#fff" stroke-opacity="0.35" stroke-width="1"/>` +
    // Front face: walnut, grain, darker toward the sides and the foot.
    `<rect x="${n(x)}" y="${n(faceTop)}" width="${n(W)}" height="${n(faceH)}" fill="url(#${id}-wood)"/>` +
    `<rect x="${n(x)}" y="${n(faceTop)}" width="${n(W)}" height="${n(faceH)}" fill="url(#${id}-grain)" opacity="0.5"/>` +
    `<rect x="${n(x)}" y="${n(faceTop)}" width="${n(W)}" height="${n(faceH)}" fill="url(#${id}-edges)"/>` +
    // Silver band just under the top edge.
    `<rect x="${n(x)}" y="${n(faceTop + 4)}" width="${n(W)}" height="3" fill="url(#${id}-trim)" opacity="0.85"/>` +
    // Title plate: brushed silver, bevelled, the trophy's name engraved.
    `<rect x="${n(cx - titleW / 2)}" y="${n(ty)}" width="${n(titleW)}" height="${titleH}" rx="1.5" fill="url(#${id}-silver)"/>` +
    `<path d="M${n(cx - titleW / 2 + 0.6)} ${n(ty + titleH - 0.6)}V${n(ty + 0.6)}H${n(cx + titleW / 2 - 0.6)}" fill="none" stroke="#fff" stroke-opacity="0.7" stroke-width="0.9"/>` +
    `<path d="M${n(cx + titleW / 2 - 0.6)} ${n(ty + 0.6)}V${n(ty + titleH - 0.6)}H${n(cx - titleW / 2 + 0.6)}" fill="none" stroke="#2b3038" stroke-opacity="0.7" stroke-width="0.9"/>` +
    `<text x="${cx}" y="${n(ty + titleH * 0.7 + 0.5)}" text-anchor="middle" font-family="${FONT}" font-weight="800" font-size="${n(fit(title, titleW - 24, 14))}" letter-spacing="2.4" fill="#fff" opacity="0.6">${esc(title)}</text>` +
    `<text x="${cx}" y="${n(ty + titleH * 0.7)}" text-anchor="middle" font-family="${FONT}" font-weight="800" font-size="${n(fit(title, titleW - 24, 14))}" letter-spacing="2.4" fill="#2b3038">${esc(title)}</text>` +
    // Recessed panel: shadow on its top and left edges, light on its bottom and right.
    `<rect x="${n(px)}" y="${n(py)}" width="${n(panelW)}" height="${n(panelH)}" fill="#120b06" opacity="0.55"/>` +
    `<path d="M${n(px)} ${n(py + panelH)}V${n(py)}H${n(px + panelW)}" fill="none" stroke="#000" stroke-opacity="0.7" stroke-width="2"/>` +
    `<path d="M${n(px + panelW)} ${n(py)}V${n(py + panelH)}H${n(px)}" fill="none" stroke="#c9a27a" stroke-opacity="0.35" stroke-width="1"/>` +
    plates +
    // Stepped foot: a moulding, then a wider, darker step.
    `<rect x="${n(x - 4)}" y="${n(footY)}" width="${n(W + 8)}" height="6" fill="url(#${id}-trim)" opacity="0.7"/>` +
    `<path d="M${n(x - 4)} ${n(footY + 6)} H${n(x + W + 4)} L${n(x + W + 12)} ${n(footY + 22)} H${n(x - 12)} Z" fill="url(#${id}-wood)"/>` +
    `<path d="M${n(x - 4)} ${n(footY + 6)} H${n(x + W + 4)} L${n(x + W + 12)} ${n(footY + 22)} H${n(x - 12)} Z" fill="url(#${id}-edges)"/>` +
    `<path d="M${n(x - 4)} ${n(footY + 6.5)} H${n(x + W + 4)}" stroke="#fff" stroke-opacity="0.18" stroke-width="1"/>`;
  return { svg, clip: "", bottom: footY + 22, width: W + 24 };
}

/** A slow light sweep, clipped to the trophy's own shapes so it never crosses the background. */
const sheen = (id: string, W: number, H: number, motion: boolean, shapes: string) =>
  motion
    ? `<clipPath id="${id}-shine">${shapes}</clipPath><g clip-path="url(#${id}-shine)" opacity="0.8" pointer-events="none"><rect x="-200" y="0" width="110" height="${H}" fill="url(#${id}-sheen)" transform="skewX(-14)"><animate attributeName="x" values="-260;${W + 120}" dur="7s" repeatCount="indefinite"/></rect></g>`
    : "";

// ---------------------------------------------------------------------------------------------------------------
// League championship: a football in kicking position on a tall three-sided stand
// ---------------------------------------------------------------------------------------------------------------

function leagueTrophy(cs: CupChampion[], o: TrophyOpts): string {
  const id = `lt${(o.uid ?? "x").replace(/[^A-Za-z0-9_-]/g, "")}`;
  const list = sorted(cs);
  const W = 540, cx = W / 2;
  const standTop = 236, standBottom = 470;
  const title = (o.title ?? "THE CHAMPS CUP").toUpperCase();
  const p = plinth(id, list, standBottom + 24, cx, title, LEGEND_PLATES.league!);
  const H = p.bottom + 40;
  const league = plain(o.league ?? "").toUpperCase();
  // Three faces narrowing to a point under the ball: left in shade, front lit, right in shadow.
  const leftFace = `M${cx - 6} ${standTop} L${cx - 60} ${standBottom} L${cx - 16} ${standBottom + 6} Z`;
  const frontFace = `M${cx - 6} ${standTop} L${cx - 16} ${standBottom + 6} L${cx + 42} ${standBottom + 6} L${cx + 6} ${standTop} Z`;
  const rightFace = `M${cx + 6} ${standTop} L${cx + 42} ${standBottom + 6} L${cx + 64} ${standBottom} Z`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${n(H)}" role="img" aria-label="${esc(`${o.title ?? "The Champs Cup"}: a silver football on a tall stand, ${list.length} champions on its plinth`)}">` +
    `<defs>${defs(id, ["#f4c542", "#c98f12", "#7a5200"])}</defs>` +
    `<ellipse cx="${cx}" cy="${n(p.bottom + 18)}" rx="${n(p.width / 2 + 30)}" ry="16" fill="url(#${id}-floor)"/>` +
    p.svg +
    `<path d="${leftFace}" fill="url(#${id}-silverd)"/>` +
    `<path d="${frontFace}" fill="url(#${id}-silver)"/>` +
    `<path d="${rightFace}" fill="#6b7482"/>` +
    `<path d="M${cx - 4} ${standTop + 30} L${cx - 12} ${standBottom - 6}" stroke="#fff" stroke-opacity="0.7" stroke-width="2"/>` +
    `<rect x="${cx - 74}" y="${standBottom + 4}" width="148" height="12" rx="3" fill="url(#${id}-trim)"/>` +
    `<path d="M${cx - 70} ${standBottom + 16} L${cx - 92} ${standBottom + 34} L${cx + 92} ${standBottom + 34} L${cx + 70} ${standBottom + 16} Z" fill="url(#${id}-silver)"/>` +
    (league ? `<text x="${cx}" y="${standBottom + 30}" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="${n(fit(league, 150, 10))}" letter-spacing="1.6" fill="#2b3038">${esc(league)}</text>` : "") +
    // The football stands on its point, tilted back as if teed up for a kickoff.
    football(id, cx + 22, 148, 104, 60, -62) +
    sheen(id, W, H, o.motion ?? true, `<path d="${leftFace}"/><path d="${frontFace}"/><path d="${rightFace}"/><ellipse cx="${cx + 22}" cy="148" rx="104" ry="66" transform="rotate(-62 ${cx + 22} 148)"/>${p.clip}`) +
    `</svg>`
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Division championship: a football lying on a waisted pedestal with an enamel band
// ---------------------------------------------------------------------------------------------------------------

function divisionTrophy(cs: CupChampion[], o: TrophyOpts): string {
  const id = `dt${(o.uid ?? "x").replace(/[^A-Za-z0-9_-]/g, "")}`;
  const list = sorted(cs);
  const enamel = enamelFor(o.division);
  const W = 540, cx = W / 2;
  const top = 200, bottom = 404;
  const div = plain(o.divisionLabel ?? o.division ?? "").toUpperCase();
  const legend = LEGEND_PLATES[(o.division ?? "").trim().toLowerCase()] ?? LEGEND_PLATES.league!;
  const p = plinth(id, list, bottom + 22, cx, (o.title ?? `${div} DIVISION CHAMPION`).toUpperCase(), legend);
  const H = p.bottom + 40;
  const league = plain(o.league ?? "").toUpperCase();
  // A cradle under the ball, a narrow waist, and a flared foot.
  const body = `M${cx - 74} ${top} C${cx - 74} ${top + 40} ${cx - 34} ${top + 70} ${cx - 34} ${top + 110} C${cx - 34} ${top + 150} ${cx - 92} ${bottom - 30} ${cx - 96} ${bottom} L${cx + 96} ${bottom} C${cx + 92} ${bottom - 30} ${cx + 34} ${top + 150} ${cx + 34} ${top + 110} C${cx + 34} ${top + 70} ${cx + 74} ${top + 40} ${cx + 74} ${top} Z`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${n(H)}" role="img" aria-label="${esc(`${o.title ?? `${o.divisionLabel ?? o.division} Division Champion`}: a silver football on a pedestal, ${list.length} winners on its plinth`)}">` +
    `<defs>${defs(id, enamel, legend)}</defs>` +
    `<ellipse cx="${cx}" cy="${n(p.bottom + 18)}" rx="${n(p.width / 2 + 30)}" ry="16" fill="url(#${id}-floor)"/>` +
    p.svg +
    `<path d="${body}" fill="url(#${id}-silver)"/>` +
    `<ellipse cx="${cx}" cy="${top}" rx="74" ry="12" fill="url(#${id}-silverd)"/>` +
    `<path d="M${cx - 40} ${top + 90} H${cx + 40} V${top + 132} H${cx - 40} Z" fill="url(#${id}-enamel)" stroke="url(#${id}-trim)" stroke-width="2.4"/>` +
    `<text x="${cx}" y="${top + 111}" text-anchor="middle" font-family="${FONT}" font-weight="800" font-size="${n(fit(div, 66, 16))}" letter-spacing="1.8" fill="#fff">${esc(div)}</text>` +
    `<text x="${cx}" y="${top + 125}" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="7" letter-spacing="0.6" fill="#fff" opacity="0.92">DIVISION CHAMPION</text>` +
    `<path d="M${cx - 20} ${top + 18} C${cx - 24} ${top + 56} ${cx - 12} ${top + 76} ${cx - 14} ${top + 88}" stroke="#fff" stroke-opacity="0.6" stroke-width="2" fill="none"/>` +
    `<rect x="${cx - 104}" y="${bottom - 2}" width="208" height="12" rx="3" fill="url(#${id}-trim)"/>` +
    `<path d="M${cx - 100} ${bottom + 10} L${cx - 118} ${bottom + 32} L${cx + 118} ${bottom + 32} L${cx + 100} ${bottom + 10} Z" fill="url(#${id}-silver)"/>` +
    (league ? `<text x="${cx}" y="${bottom + 27}" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="${n(fit(league, 180, 10))}" letter-spacing="1.6" fill="#2b3038">${esc(league)}</text>` : "") +
    // The football, lying in the cradle.
    football(id, cx, top - 36, 118, 60, -6) +
    sheen(id, W, H, o.motion ?? true, `<path d="${body}"/><ellipse cx="${cx}" cy="${top - 36}" rx="117" ry="64" transform="rotate(-6 ${cx} ${top - 36})"/>${p.clip}`) +
    `</svg>`
  );
}

export function renderPerpetualTrophy(kind: TrophyKind, winners: CupChampion[], opts: TrophyOpts = {}): string {
  return kind === "division" ? divisionTrophy(winners, opts) : leagueTrophy(winners, opts);
}
