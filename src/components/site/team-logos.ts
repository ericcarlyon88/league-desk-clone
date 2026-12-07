/**
 * Team logos: an original emblem for every team name in league history, drawn as SVG (no images, no outside marks,
 * no real people's likenesses). Each is a domed badge: a brushed-metal rim with a bevel, a lit field in the team's
 * colours, a glossy highlight, and a shaded symbol taken from the name with a soft shadow.
 *
 * Motion: parts carry tl-* classes (sway, spin, float, blink…). The keyframes live in TEAM_LOGO_CSS, which the site
 * loads once; they run only inside an element with class "tl-live" and never for reduced-motion visitors. Small
 * logos in lists simply don't get "tl-live".
 *
 *   renderTeamLogo("Flint Tropics", { uid: "x" })  →  "<svg …>"
 */

export type Palette = { bg1: string; bg2: string; ring: string; ink: string; accent: string };
export type Ctx = { p: Palette; id: string };
export type Shape = "circle" | "hexagon" | "shield" | "octagon" | "rounded" | "seal";
export type Metal = "silver" | "gold" | "bronze" | "gunmetal" | "copper" | "rose";
export type Fx = "glint" | "sheen" | "sparkle";
export type Design = { palette: Palette; art: (c: Ctx) => string; frame?: { shape: Shape; metal: Metal; fx: Fx } };

const METALS: Record<Metal, [string, string, string, string]> = {
  silver: ["#f1f5f9", "#94a3b8", "#e2e8f0", "#475569"],
  gold: ["#fef3c7", "#d97706", "#fde68a", "#78350f"],
  bronze: ["#fed7aa", "#9a3412", "#fdba74", "#431407"],
  gunmetal: ["#9ca3af", "#1f2937", "#6b7280", "#030712"],
  copper: ["#ffedd5", "#c2410c", "#fb923c", "#7c2d12"],
  rose: ["#ffe4e6", "#be185d", "#fda4af", "#500724"],
};

/** The outline of a frame of radius r around the centre (60, 60). */
function shapePath(shape: Shape, r: number): string {
  const poly = (k: number, rot: number) =>
    "M" + Array.from({ length: k }, (_, i) => {
      const a = rot + (2 * Math.PI * i) / k;
      return `${n(60 + r * Math.cos(a))} ${n(60 + r * Math.sin(a))}`;
    }).join("L") + "Z";
  switch (shape) {
    case "hexagon":
      return poly(6, -Math.PI / 2);
    case "octagon":
      return poly(8, Math.PI / 8);
    case "rounded": {
      const h = r * 0.9, c = r * 0.3;
      return `M${n(60 - h + c)} ${n(60 - h)}H${n(60 + h - c)}Q${n(60 + h)} ${n(60 - h)} ${n(60 + h)} ${n(60 - h + c)}V${n(60 + h - c)}Q${n(60 + h)} ${n(60 + h)} ${n(60 + h - c)} ${n(60 + h)}H${n(60 - h + c)}Q${n(60 - h)} ${n(60 + h)} ${n(60 - h)} ${n(60 + h - c)}V${n(60 - h + c)}Q${n(60 - h)} ${n(60 - h)} ${n(60 - h + c)} ${n(60 - h)}Z`;
    }
    case "shield": {
      const w = r * 0.92, t = 60 - r * 0.9, m = 60 + r * 0.2, b = 60 + r;
      return `M${n(60 - w)} ${n(t)}H${n(60 + w)}V${n(m)}C${n(60 + w)} ${n(m + r * 0.5)} ${n(60 + w * 0.4)} ${n(b - r * 0.12)} 60 ${n(b)}C${n(60 - w * 0.4)} ${n(b - r * 0.12)} ${n(60 - w)} ${n(m + r * 0.5)} ${n(60 - w)} ${n(m)}Z`;
    }
    case "seal": {
      const k = 16, pts: string[] = [];
      for (let i = 0; i < k * 2; i++) {
        const a = -Math.PI / 2 + (Math.PI * i) / k;
        const rr = i % 2 ? r * 0.94 : r;
        pts.push(`${n(60 + rr * Math.cos(a))} ${n(60 + rr * Math.sin(a))}`);
      }
      return "M" + pts.join("L") + "Z";
    }
    default:
      return `M60 ${n(60 - r)}A${r} ${r} 0 1 1 59.99 ${n(60 - r)}Z`;
  }
}

/** A small number from a name, so each logo gets its own pace and starting point. */
function hash(s: string): number {
  let h = 2166136261;
  for (const ch of s) h = Math.imul(h ^ ch.codePointAt(0)!, 16777619);
  return (h >>> 0) / 4294967295;
}

const n = (x: number) => Math.round(x * 100) / 100;

/** A shaded football: leather gradient, seam and laces. */
export const FB = (id: string, cx: number, cy: number, rx: number, ry: number, rot = 0, cls = "") =>
  `<g transform="rotate(${rot} ${cx} ${cy})"${cls ? ` class="${cls}"` : ""}>` +
  `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="url(#${id}-lth)" stroke="#3b1a0c" stroke-width="${n(ry * 0.08)}"/>` +
  `<path d="M${n(cx - rx * 0.55)} ${n(cy - ry * 0.55)}Q${cx} ${n(cy - ry * 0.9)} ${n(cx + rx * 0.55)} ${n(cy - ry * 0.55)}" stroke="#fff" stroke-opacity=".25" stroke-width="${n(ry * 0.14)}" fill="none"/>` +
  `<path d="M${n(cx - rx * 0.42)} ${cy}H${n(cx + rx * 0.42)}" stroke="#f8fafc" stroke-width="${n(ry * 0.14)}" stroke-linecap="round"/>` +
  [-0.27, -0.09, 0.09, 0.27].map((t) => `<path d="M${n(cx + rx * t)} ${n(cy - ry * 0.26)}V${n(cy + ry * 0.26)}" stroke="#f8fafc" stroke-width="${n(ry * 0.11)}" stroke-linecap="round"/>`).join("") +
  `<path d="M${n(cx - rx * 0.92)} ${cy}h${n(rx * 0.16)}M${n(cx + rx * 0.76)} ${cy}h${n(rx * 0.16)}" stroke="#f8fafc" stroke-width="${n(ry * 0.1)}"/>` +
  `</g>`;

/** A five-point star. */
export const STAR = (cx: number, cy: number, r: number, fill: string, cls = "") => {
  const pts = Array.from({ length: 10 }, (_, i) => {
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const rr = i % 2 ? r * 0.45 : r;
    return `${n(cx + rr * Math.cos(a))},${n(cy + rr * Math.sin(a))}`;
  }).join(" ");
  return `<polygon points="${pts}" fill="${fill}"${cls ? ` class="${cls}"` : ""}/>`;
};

export const TXT = (x: number, y: number, size: number, fill: string, t: string, extra = "") =>
  `<text x="${x}" y="${y}" text-anchor="middle" font-family="Barlow Condensed, Arial Narrow, sans-serif" font-weight="800" font-size="${size}" fill="${fill}"${extra}>${t}</text>`;

export const P = (bg1: string, bg2: string, ring: string, ink: string, accent: string): Palette => ({ bg1, bg2, ring, ink, accent });

/** Keyed by logoKey(team name): lower case, letters and digits only. */
const DESIGNS: Record<string, Design> = {
  // ---------------------------------------------------------------- 2026 teams
  flinttropics: {
    palette: P("#ff9a4d", "#b0124f", "#0f3b2e", "#0f3b2e", "#ffd166"),
    frame: { shape: "seal", metal: "bronze", fx: "sparkle" },
    art: ({ p, id }) =>
      `<circle class="tl-sun" style="transform-origin:60px 68px" cx="60" cy="68" r="25" fill="url(#${id}-acc)"/>` +
      `<g class="tl-shimmer"><path d="M35 72h50M37 78h46M41 84h38" stroke="${p.bg2}" stroke-width="3" opacity=".85"/></g>` +
      `<path d="M28 88h64" stroke="${p.ink}" stroke-width="4" stroke-linecap="round"/>` +
      `<g class="tl-sway" style="transform-origin:66px 88px"><path d="M66 88c-2-15 0-29 8-41" stroke="url(#${id}-ink)" stroke-width="5.5" fill="none" stroke-linecap="round"/>` +
      `<path d="M74 47c-10-8-22-6-28 2c8-2 16-1 22 4M74 47c2-10 12-16 22-12c-8 1-14 5-18 12M74 47c10-4 20 0 22 10c-6-6-14-8-20-6M74 47c-8 2-14 10-14 20c4-8 9-13 16-16" fill="url(#${id}-ink)"/>` +
      `<circle cx="72" cy="51" r="2.8" fill="#7c4a1e"/><circle cx="77.5" cy="52" r="2.8" fill="#7c4a1e"/></g>`,
  },
  xtralrgscooter: {
    palette: P("#b5f05a", "#3f6212", "#1a2e05", "#f7fee7", "#1a2e05"),
    frame: { shape: "hexagon", metal: "gunmetal", fx: "sheen" },
    art: ({ p, id }) =>
      `<g class="tl-zip"><path d="M26 52h12M22 60h14M27 68h9" stroke="${p.ink}" stroke-width="3" stroke-linecap="round" opacity=".7"/></g>` +
      `<g class="tl-rumble"><path d="M79 33l-7 41" stroke="url(#${id}-ink)" stroke-width="5.5" stroke-linecap="round"/>` +
      `<path d="M70 33h17" stroke="url(#${id}-ink)" stroke-width="5.5" stroke-linecap="round"/>` +
      `<rect x="40" y="72" width="38" height="9" rx="4.5" fill="url(#${id}-ink)"/></g>` +
      [46, 77].map((x) => `<g class="tl-spin" style="transform-origin:${x}px 85px"><circle cx="${x}" cy="85" r="7.5" fill="#111" stroke="${p.ink}" stroke-width="3"/><path d="M${x - 5} 85h10M${x} 80v10" stroke="#555" stroke-width="1.6"/></g>`).join("") +
      TXT(59, 66, 21, p.ink, "XL"),
  },
  ghostfacekilla: {
    palette: P("#6d28d9", "#1e1b4b", "#f97316", "#f5f3ff", "#f97316"),
    frame: { shape: "circle", metal: "gunmetal", fx: "glint" },
    art: ({ p, id }) =>
      `<g class="tl-float"><path d="M40 88V54c0-14 9-24 20-24s20 10 20 24v34l-5-5-5 5-5-5-5 5-5-5-5 5-5-5z" fill="url(#${id}-ink)"/>` +
      `<g class="tl-blink" style="transform-origin:60px 55px"><ellipse cx="52" cy="55" rx="4.6" ry="6.6" fill="${p.bg2}"/><ellipse cx="68" cy="55" rx="4.6" ry="6.6" fill="${p.bg2}"/></g>` +
      `<path d="M54 70q6 5 12 0" stroke="${p.bg2}" stroke-width="3" fill="none" stroke-linecap="round"/></g>` +
      `<path class="tl-flicker" style="transform-origin:84px 62px" d="M86 49c4 6 2 10-1 13c1-4-2-6-3-8c-1 4-4 5-4 9c-3-4-1-9 3-12c1 2 3 2 5-2z" fill="url(#${id}-acc)"/>`,
  },
  springfieldisotopes: {
    palette: P("#38dff5", "#0e7490", "#083344", "#ecfeff", "#fde047"),
    frame: { shape: "octagon", metal: "silver", fx: "sparkle" },
    art: ({ p, id }) =>
      [0, 60, 120].map((r) => `<ellipse cx="60" cy="60" rx="33" ry="12" transform="rotate(${r} 60 60)" fill="none" stroke="${p.ink}" stroke-width="3.5"/>`).join("") +
      `<g class="tl-spin-slow" style="transform-origin:60px 60px"><circle cx="93" cy="60" r="4.5" fill="url(#${id}-acc)"/><circle cx="43.5" cy="31.4" r="4.5" fill="url(#${id}-acc)"/><circle cx="43.5" cy="88.6" r="4.5" fill="url(#${id}-acc)"/></g>` +
      FB(id, 60, 60, 12, 8, -35, "tl-pulse"),
  },
  "2gurlys1kupp": {
    palette: P("#f78bc4", "#9d174d", "#3b0a20", "#fff1f2", "#fbbf24"),
    frame: { shape: "shield", metal: "gold", fx: "sheen" },
    art: ({ p, id }) =>
      `<path d="M41 33h38v15c0 13-9 21-19 21s-19-8-19-21z" fill="url(#${id}-gold)"/>` +
      `<path d="M41 37h-8c0 10 4 15 10 16M79 37h8c0 10-4 15-10 16" stroke="url(#${id}-gold)" stroke-width="4" fill="none"/>` +
      `<path d="M56 69h8v8h-8zM46 77h28v6H46zM41 83h38v6H41z" fill="url(#${id}-gold)"/>` +
      `<path class="tl-shine" d="M47 36l6 0-8 28h-5z" fill="#fff" opacity=".45"/>` +
      TXT(60, 56, 17, p.bg2, "2G"),
  },
  whosnext: {
    palette: P("#fcd34d", "#a16207", "#1c1917", "#1c1917", "#7c2d12"),
    frame: { shape: "rounded", metal: "gold", fx: "sparkle" },
    art: ({ p, id }) =>
      `<g class="tl-bob"><path d="M45 46c0-10 6-16 16-16s15 6 15 14c0 9-7 12-11 15c-3 2-4 4-4 8v4" stroke="url(#${id}-ink)" stroke-width="9.5" fill="none" stroke-linecap="round"/></g>` +
      FB(id, 61, 86, 10, 6.5, -20, "tl-spin-bounce"),
  },
  personalfoul: {
    palette: P("#f1f5f9", "#64748b", "#0f172a", "#0f172a", "#facc15"),
    frame: { shape: "shield", metal: "silver", fx: "sheen" },
    art: ({ p, id }) =>
      `<g class="tl-wave" style="transform-origin:30px 56px"><path d="M30 40c10-6 20 4 30-2s20 0 26 4c-2 12-4 22-8 30c-8-4-16-6-26 0s-18-2-24-4c2-8 2-18 2-28z" fill="url(#${id}-acc)" stroke="${p.ink}" stroke-width="2.5"/>` +
      `<path d="M38 46c8-3 14 2 20-1" stroke="#fff" stroke-opacity=".5" stroke-width="3" fill="none"/></g>` +
      `<circle cx="34" cy="74" r="6.5" fill="url(#${id}-ink)"/>` +
      `<g class="tl-zip"><path d="M68 84h18M73 90h11" stroke="${p.ink}" stroke-width="3" stroke-linecap="round"/></g>`,
  },
  astrocreepers: {
    palette: P("#5ee98f", "#14532d", "#020617", "#052e16", "#f0fdf4"),
    frame: { shape: "hexagon", metal: "silver", fx: "sparkle" },
    art: ({ p, id }) =>
      `<g class="tl-float"><path d="M60 27c17 0 25 12 25 27c0 18-14 34-25 34s-25-16-25-34c0-15 8-27 25-27z" fill="url(#${id}-acc)"/>` +
      `<g class="tl-blink" style="transform-origin:60px 58px"><path d="M43 56c4-7 13-7 15 2c-6 4-13 4-15-2zM77 56c-4-7-13-7-15 2c6 4 13 4 15-2z" fill="${p.ink}"/>` +
      `<circle cx="49" cy="56" r="1.6" fill="#fff"/><circle cx="71" cy="56" r="1.6" fill="#fff"/></g>` +
      `<path d="M55 76q5 3 10 0" stroke="${p.ink}" stroke-width="2.5" fill="none" stroke-linecap="round"/></g>` +
      STAR(28, 38, 5, p.accent, "tl-twinkle") + STAR(92, 80, 4, p.accent, "tl-twinkle-2"),
  },
  maizerage: {
    palette: P("#fde047", "#ca8a04", "#14532d", "#422006", "#16a34a"),
    frame: { shape: "seal", metal: "gold", fx: "sheen" },
    art: ({ p, id }) =>
      `<g class="tl-shake" style="transform-origin:60px 90px"><path d="M60 25c10 0 16 12 16 31s-6 33-16 33s-16-14-16-33s6-31 16-31z" fill="url(#${id}-corn)" stroke="${p.ink}" stroke-width="2.5"/>` +
      [37, 47, 57, 67, 77].map((y) => `<path d="M45 ${y}h30" stroke="${p.bg2}" stroke-width="1.5" opacity=".8"/>`).join("") +
      `<path d="M53 29v58M60 25v63M67 29v58" stroke="${p.bg2}" stroke-width="1.5" opacity=".8"/>` +
      `<path d="M48 47l10 4M72 47l-10 4" stroke="${p.ink}" stroke-width="3.8" stroke-linecap="round"/>` +
      `<circle cx="54" cy="56" r="3" fill="${p.ink}"/><circle cx="66" cy="56" r="3" fill="${p.ink}"/>` +
      `<path d="M52 68q8-5 16 0" stroke="${p.ink}" stroke-width="3" fill="none" stroke-linecap="round"/></g>` +
      `<g class="tl-sway" style="transform-origin:60px 92px"><path d="M43 93c-9-10-11-27-4-41c2 15 8 27 19 35zM77 93c9-10 11-27 4-41c-2 15-8 27-19 35z" fill="url(#${id}-leaf)"/></g>`,
  },
  raisehail: {
    palette: P("#7cb8ff", "#1e3a8a", "#0b1120", "#f8fafc", "#e0f2fe"),
    frame: { shape: "circle", metal: "copper", fx: "glint" },
    art: ({ p, id }) =>
      `<g class="tl-drift"><path d="M38 64c-8 0-12-6-12-12s6-12 13-11c2-9 10-14 19-13c8 0 14 5 16 12c8-1 16 5 16 13c0 7-6 11-12 11z" fill="url(#${id}-ink)"/>` + TXT(60, 54, 18, p.bg2, "#") + `</g>` +
      `<path class="tl-flash" d="M52 66l-4 10h6l-4 10" stroke="#facc15" stroke-width="3.5" fill="none" stroke-linejoin="round" stroke-linecap="round"/>` +
      [[38, 74, 1], [66, 76, 2], [78, 84, 3], [42, 88, 2], [62, 92, 1]].map(([x, y, k]) => `<circle class="tl-hail-${k}" cx="${x}" cy="${y}" r="4.2" fill="url(#${id}-ice)" stroke="${p.bg2}" stroke-width="1.2"/>`).join(""),
  },

  // ---------------------------------------------------------------- older teams
  eastbumfksmunoz: {
    palette: P("#fb923c", "#9a3412", "#1c0a03", "#fff7ed", "#fde68a"),
    art: ({ p, id }) =>
      `<circle cx="60" cy="60" r="30" fill="none" stroke="${p.ink}" stroke-width="2.5" opacity=".6"/>` +
      `<g class="tl-needle" style="transform-origin:60px 60px"><path d="M60 60L92 54L92 66Z" fill="url(#${id}-acc)"/><path d="M60 60L28 54L28 66Z" fill="${p.ink}" opacity=".8"/>` +
      `<path d="M60 60L54 30L66 30Z" fill="${p.ink}" opacity=".55"/><path d="M60 60L54 90L66 90Z" fill="${p.ink}" opacity=".55"/></g>` +
      `<circle cx="60" cy="60" r="4" fill="${p.ring}"/>` + TXT(98, 46, 15, p.ink, "E"),
  },
  pablosmom: {
    palette: P("#fda4af", "#be123c", "#3f0b18", "#fff1f2", "#fde68a"),
    art: ({ p, id }) =>
      `<path class="tl-beat" style="transform-origin:60px 58px" d="M60 82c-22-14-30-26-30-36c0-9 7-15 15-15c7 0 12 4 15 10c3-6 8-10 15-10c8 0 15 6 15 15c0 10-8 22-30 36z" fill="url(#${id}-heart)"/>` +
      `<path d="M26 60h68l-6 7 6 7H26l6-7z" fill="url(#${id}-acc)" stroke="${p.ring}" stroke-width="1.5"/>` +
      TXT(60, 71.5, 13, p.ring, "MOM"),
  },
  iampablo: {
    palette: P("#c4b5fd", "#5b21b6", "#1e1038", "#faf5ff", "#f8fafc"),
    art: ({ id }) =>
      `<path d="M30 62c0-17 14-30 32-30c17 0 28 11 28 23c0 9-8 11-14 10c-6-1-9 3-7 8c2 6-2 12-10 12c-17 0-29-10-29-23z" fill="url(#${id}-wood)"/>` +
      `<circle cx="72" cy="58" r="5" fill="#1e1038"/>` +
      [[46, 46, "#ef4444"], [60, 41, "#facc15"], [44, 62, "#22c55e"], [55, 74, "#3b82f6"]].map(([x, y, c]) => `<circle class="tl-pop" cx="${x}" cy="${y}" r="5.5" fill="${c}"/>`).join("") +
      `<g class="tl-paint" style="transform-origin:86px 86px"><path d="M86 86L64 54" stroke="#7c4a1e" stroke-width="4" stroke-linecap="round"/><path d="M64 54l-5-8 6 2z" fill="#ef4444"/></g>`,
  },
  lucky12: {
    palette: P("#4ade80", "#166534", "#052e16", "#f0fdf4", "#facc15"),
    art: ({ id }) =>
      `<g class="tl-spin-slow" style="transform-origin:60px 54px">` +
      [0, 90, 180, 270].map((r) => `<path transform="rotate(${r} 60 54)" d="M60 54c-12-4-16-16-10-22c5-4 10-1 10 4c0-5 5-8 10-4c6 6 2 18-10 22z" fill="url(#${id}-leaf)"/>`).join("") +
      `</g><path d="M60 56q4 14-4 30" stroke="#14532d" stroke-width="3.5" fill="none" stroke-linecap="round"/>` +
      `<circle cx="60" cy="54" r="8" fill="url(#${id}-gold)"/>` + TXT(60, 58.5, 11, "#14532d", "12"),
  },
  savannahlrgscooter: {
    palette: P("#fdba74", "#c2410c", "#2a1205", "#fff7ed", "#14532d"),
    art: ({ p, id }) =>
      // A live oak hung with Spanish moss, a scooter rolling past.
      `<path d="M40 92V62c0-6-6-10-10-14M40 70c4-8 12-10 18-16" stroke="#4a2c14" stroke-width="5" fill="none" stroke-linecap="round"/>` +
      `<g class="tl-sway" style="transform-origin:40px 60px">` +
      ([[26, 40, 13], [42, 32, 15], [58, 38, 12], [34, 50, 11], [52, 48, 10]] as [number, number, number][]).map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#${id}-leaf)"/>`).join("") +
      ([[24, 50], [32, 58], [46, 56], [56, 50]] as [number, number][]).map(([x, y]) => `<path d="M${x} ${y}q-2 6 1 12q-3 4 0 8" stroke="#a3b18a" stroke-width="2" fill="none" stroke-linecap="round" opacity=".9"/>`).join("") + `</g>` +
      `<g class="tl-roll-on"><path d="M86 52l-5 30" stroke="url(#${id}-ink)" stroke-width="4.5" stroke-linecap="round"/><path d="M79 52h13" stroke="url(#${id}-ink)" stroke-width="4.5" stroke-linecap="round"/>` +
      `<rect x="58" y="80" width="30" height="7" rx="3.5" fill="url(#${id}-ink)"/>` +
      [63, 84].map((x) => `<g class="tl-spin" style="transform-origin:${x}px 90px"><circle cx="${x}" cy="90" r="6.5" fill="#111" stroke="${p.ink}" stroke-width="2.6"/><path d="M${x - 4} 90h8M${x} 86v8" stroke="#777" stroke-width="1.4"/></g>`).join("") + `</g>`,
  },
  johnny8ball: {
    palette: P("#34d399", "#065f46", "#022c22", "#f8fafc", "#111827"),
    art: ({ id }) =>
      `<ellipse cx="62" cy="90" rx="22" ry="4" fill="#000" opacity=".3"/>` +
      `<g class="tl-roll" style="transform-origin:60px 60px"><circle cx="60" cy="60" r="27" fill="url(#${id}-eight)"/>` +
      `<circle cx="54" cy="53" r="11" fill="#f8fafc"/>` + TXT(54, 59, 16, "#111827", "8") + `</g>` +
      `<ellipse cx="50" cy="43" rx="9" ry="4" fill="#fff" opacity=".35" transform="rotate(-25 50 43)"/>`,
  },
  lilkekee: {
    palette: P("#93c5fd", "#1d4ed8", "#0b1530", "#f8fafc", "#ef4444"),
    art: ({ p, id }) =>
      `<g class="tl-zip">` + [[26, 72, 7], [20, 64, 5], [30, 62, 4]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${p.ink}" opacity=".75"/>`).join("") + `</g>` +
      `<g class="tl-rumble"><path d="M36 76v-8c0-4 3-6 7-7l8-9c2-2 4-3 7-3h14c3 0 5 1 7 4l6 8c5 1 7 3 7 7v8z" fill="url(#${id}-acc)"/>` +
      `<path d="M56 54h10l5 7H52z" fill="#bfdbfe"/>` +
      [48, 80].map((x) => `<circle cx="${x}" cy="78" r="7" fill="#111" stroke="#9ca3af" stroke-width="2.5"/>`).join("") + `</g>`,
  },
  nywhiskeytango: {
    palette: P("#fbbf24", "#92400e", "#1c0f02", "#fffbeb", "#d97706"),
    art: ({ id }) =>
      `<path d="M28 44h8v-8h6v-6h6v14h8v-10h6v10h8v-16h4l2 6v10h6v-6h6v6" stroke="#1c0f02" stroke-width="2" fill="none" opacity=".5"/>` +
      `<path d="M40 50h40l-4 38H44z" fill="#e0f2fe" fill-opacity=".35" stroke="#f8fafc" stroke-width="2.5"/>` +
      `<path class="tl-slosh" d="M42 66h36l-2.4 22H44.4z" fill="url(#${id}-whisky)"/>` +
      `<rect x="50" y="58" width="11" height="11" rx="2" fill="#f0f9ff" opacity=".8" transform="rotate(12 55 63)"/><rect x="61" y="61" width="9" height="9" rx="2" fill="#f0f9ff" opacity=".7" transform="rotate(-10 65 65)"/>`,
  },
  nocluewhatimdoing: {
    palette: P("#a5b4fc", "#3730a3", "#120e3a", "#eef2ff", "#facc15"),
    art: ({ p, id }) =>
      `<path d="M30 36l18-6 24 6 18-6v54l-18 6-24-6-18 6z" fill="url(#${id}-paper)" stroke="#78716c" stroke-width="1.5"/>` +
      `<path d="M48 30v54M72 36v54" stroke="#a8a29e" stroke-width="1.2"/>` +
      `<path class="tl-dash" d="M36 76c6-8 2-16 10-18s12 10 18 2s-4-14 6-18s12 4 14 10" stroke="#dc2626" stroke-width="2.6" fill="none" stroke-dasharray="4 4" stroke-linecap="round"/>` +
      TXT(84, 54, 18, p.bg2, "?", ' class="tl-bob"'),
  },
  takemahomescountryroads: {
    palette: P("#fca5a5", "#9f1239", "#2a0710", "#fff1f2", "#fde047"),
    art: ({ id }) =>
      `<circle class="tl-rise" cx="60" cy="52" r="15" fill="url(#${id}-acc)"/>` +
      `<path d="M14 72l22-24 16 16 14-20 20 22 20-14v40H14z" fill="#3f1d2b"/>` +
      `<path d="M10 78l26-18 18 14 18-16 22 16 16-8v30H10z" fill="#1f3b2a"/>` +
      `<path d="M58 106c4-14-8-18-2-30c3-5 8-6 8-10" stroke="#e7d7c1" stroke-width="7" fill="none" stroke-linecap="round"/>` +
      `<path d="M58 104c3-12-6-16-1-27" stroke="#facc15" stroke-width="1.5" fill="none" stroke-dasharray="3 4"/>`,
  },
  damnabyeweek: {
    palette: P("#fca5a5", "#b91c1c", "#2a0505", "#fef2f2", "#f8fafc"),
    art: ({ p, id }) =>
      `<g class="tl-flip" style="transform-origin:60px 34px"><rect x="32" y="32" width="56" height="54" rx="6" fill="url(#${id}-paper)"/>` +
      `<rect x="32" y="32" width="56" height="16" rx="6" fill="${p.bg2}"/><rect x="32" y="42" width="56" height="6" fill="${p.bg2}"/>` +
      TXT(60, 77, 22, p.bg2, "BYE") + `</g>` +
      [44, 76].map((x) => `<rect x="${x - 2}" y="27" width="4" height="10" rx="2" fill="#475569"/>`).join(""),
  },
  laceup: {
    palette: P("#fdba74", "#c2410c", "#1c0a02", "#fff7ed", "#f8fafc"),
    art: ({ id }) =>
      `<g class="tl-step" style="transform-origin:60px 80px"><path d="M26 78c0-6 4-10 10-10l14-2 10-22c2-4 6-5 10-3l8 4c3 2 4 5 3 8l-4 12c8 2 14 6 16 13v4H26z" fill="url(#${id}-shoe)"/>` +
      `<path d="M26 82h68v5H26z" fill="#1c0a02"/>` +
      [34, 46, 58, 70, 82].map((x) => `<path d="M${x} 87v4" stroke="#1c0a02" stroke-width="3" stroke-linecap="round"/>`).join("") +
      `<path d="M56 50l10 5M53 57l11 5M50 64l11 5" stroke="#f8fafc" stroke-width="2.6" stroke-linecap="round"/></g>`,
  },
  teamprospect: {
    palette: P("#d6b98c", "#78350f", "#1c0f05", "#fffbeb", "#facc15"),
    art: ({ id }) =>
      `<g class="tl-dig" style="transform-origin:66px 78px"><path d="M66 78L40 34" stroke="#7c4a1e" stroke-width="5" stroke-linecap="round"/>` +
      `<path d="M28 42c8-10 22-12 30-6c-10-1-20 2-26 10z" fill="url(#${id}-steel)"/></g>` +
      `<ellipse cx="62" cy="84" rx="26" ry="7" fill="#57534e"/>` +
      ([[52, 80, 6], [66, 78, 8], [76, 82, 5]] as [number, number, number][]).map(([x, y, r]) => `<path class="tl-glint" d="M${x - r} ${y}l${r * 0.6} ${-r}h${r * 0.9}l${r * 0.6} ${r}z" fill="url(#${id}-gold)"/>`).join(""),
  },
  jollyjukers: {
    palette: P("#67e8f9", "#0e7490", "#042f2e", "#ecfeff", "#f97316"),
    art: ({ p, id }) =>
      `<path d="M28 84l14-14-10-10 16-16-8-10" stroke="${p.ink}" stroke-width="3" stroke-dasharray="5 5" fill="none" stroke-linecap="round" opacity=".7"/>` +
      `<path d="M40 34l2-8 6 6" stroke="${p.ink}" stroke-width="3" fill="none" stroke-linecap="round"/>` +
      `<path d="M60 84l18-22-12-12 14-14" stroke="url(#${id}-acc)" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>` +
      FB(id, 82, 34, 9, 6, -40, "tl-juke"),
  },
  dalvinandthechipmunks: {
    palette: P("#fcd34d", "#b45309", "#2a1404", "#fffbeb", "#78350f"),
    art: ({ id }) =>
      `<circle cx="42" cy="38" r="8" fill="url(#${id}-fur)"/><circle cx="78" cy="38" r="8" fill="url(#${id}-fur)"/>` +
      `<circle cx="42" cy="38" r="4" fill="#fbcfe8"/><circle cx="78" cy="38" r="4" fill="#fbcfe8"/>` +
      `<path d="M60 30c17 0 26 13 26 28c0 16-12 28-26 28s-26-12-26-28c0-15 9-28 26-28z" fill="url(#${id}-fur)"/>` +
      `<path d="M60 30v14M54 31v10M66 31v10" stroke="#3b1d08" stroke-width="2.5" stroke-linecap="round"/>` +
      `<ellipse cx="47" cy="68" rx="9" ry="7" fill="#fde7c7"/><ellipse cx="73" cy="68" rx="9" ry="7" fill="#fde7c7"/>` +
      `<g class="tl-blink" style="transform-origin:60px 55px"><circle cx="51" cy="55" r="3.8" fill="#1c0a02"/><circle cx="69" cy="55" r="3.8" fill="#1c0a02"/></g>` +
      `<path d="M57 64h6l-3 3z" fill="#3b1d08"/><rect x="56.5" y="70" width="7" height="6" rx="1" fill="#fff" stroke="#3b1d08" stroke-width="1"/>`,
  },
  dallasdogs: {
    palette: P("#93c5fd", "#1e3a8a", "#0b1226", "#f8fafc", "#e2e8f0"),
    art: ({ id }) =>
      // Bulldog: folded rose ears, wide wrinkled head, heavy jowls, underbite, spiked collar with a star tag.
      `<g class="tl-ears"><path d="M34 40c-8-2-12 6-8 12c4 2 8 0 10-4zM86 40c8-2 12 6 8 12c-4 2-8 0-10-4z" fill="#6b4423"/></g>` +
      `<path d="M60 32c18 0 28 9 28 24c0 8-2 14-6 18c-2 10-12 14-22 14s-20-4-22-14c-4-4-6-10-6-18c0-15 10-24 28-24z" fill="url(#${id}-fur)"/>` +
      `<path d="M48 42q12-6 24 0M50 48q10-4 20 0" stroke="#7c4a1e" stroke-width="1.8" fill="none" stroke-linecap="round" opacity=".7"/>` +
      `<path d="M38 66c6 10 14 14 22 14s16-4 22-14c-4 2-10 2-14-2c-2 4-6 6-8 6s-6-2-8-6c-4 4-10 4-14 2z" fill="#f1dcc0"/>` +
      `<ellipse cx="60" cy="63" rx="7" ry="4.5" fill="#111"/><ellipse cx="58" cy="61.5" rx="2" ry="1" fill="#fff" opacity=".6"/>` +
      `<path d="M50 76q10 5 20 0v-3H50z" fill="#7f1d1d"/><path d="M52 73l2-4 2 4M64 73l2-4 2 4" fill="#fff"/>` +
      `<g class="tl-blink" style="transform-origin:60px 54px"><circle cx="49" cy="54" r="3.6" fill="#111"/><circle cx="71" cy="54" r="3.6" fill="#111"/><circle cx="48" cy="53" r="1" fill="#fff"/><circle cx="70" cy="53" r="1" fill="#fff"/></g>` +
      `<path d="M38 84q22 10 44 0v6q-22 10-44 0z" fill="#1e293b"/>` +
      [44, 52, 60, 68, 76].map((x) => `<path d="M${x} ${x === 60 ? 92 : 89}l2 4 2-4z" fill="#cbd5e1"/>`).join("") +
      `<g class="tl-swing" style="transform-origin:60px 92px">` + STAR(60, 98, 5, `url(#${id}-silver)`) + `</g>`,
  },
  tacospasswordispassword: {
    palette: P("#fcd34d", "#b45309", "#1f1203", "#fffbeb", "#f8fafc"),
    art: ({ id }) =>
      `<path d="M26 74c0-20 15-34 34-34s34 14 34 34z" fill="url(#${id}-shell)"/>` +
      `<path d="M30 70c4-6 8-4 12-8s8 0 12-4 8 0 12-4 8 2 12-2 8 4 10 8" stroke="#16a34a" stroke-width="5" fill="none" stroke-linecap="round"/>` +
      `<path d="M38 68c3-3 6-1 9-3m10-3c3-2 6 0 9-2" stroke="#dc2626" stroke-width="4" stroke-linecap="round"/>` +
      `<g class="tl-lock" style="transform-origin:60px 86px"><path d="M53 80v-6a7 7 0 0 1 14 0v6" stroke="#cbd5e1" stroke-width="3.5" fill="none"/>` +
      `<rect x="49" y="79" width="22" height="16" rx="3" fill="url(#${id}-steel)"/><circle cx="60" cy="86" r="2.5" fill="#1f2937"/><path d="M60 87v4" stroke="#1f2937" stroke-width="2"/></g>`,
  },
  romperstompers: {
    palette: P("#a8a29e", "#44403c", "#0c0a09", "#fafaf9", "#f97316"),
    art: ({ p, id }) =>
      // Combat boot in profile: tall shaft with eyelets and laces, toe cap, chunky lug sole, then the impact.
      `<g class="tl-stomp"><path d="M42 26h22l2 34c10 1 20 5 24 12l2 8H38l2-14c1-8 2-22 2-40z" fill="url(#${id}-boot)"/>` +
      `<path d="M66 60c10 1 20 5 24 12" stroke="#a8a29e" stroke-width="1.5" fill="none" opacity=".6"/>` +
      `<path d="M70 64c8 2 14 5 17 9" stroke="#fff" stroke-opacity=".25" stroke-width="3" fill="none" stroke-linecap="round"/>` +
      `<path d="M44 30v30" stroke="#fff" stroke-opacity=".18" stroke-width="3"/>` +
      [32, 39, 46, 53].map((y) => `<circle cx="62" cy="${y}" r="1.6" fill="#e7e5e4"/><path d="M62 ${y}l-8 3.5" stroke="${p.accent}" stroke-width="2" stroke-linecap="round"/>`).join("") +
      `<path d="M36 80h58v7H36z" fill="#1c1917"/>` +
      [40, 49, 58, 67, 76, 85].map((x) => `<rect x="${x}" y="87" width="6" height="4" rx="1" fill="#1c1917"/>`).join("") + `</g>` +
      `<g class="tl-impact"><path d="M28 92l-8-5M30 84l-10-2M100 92l8-5M98 84l10-2" stroke="${p.accent}" stroke-width="3" stroke-linecap="round"/>` +
      `<circle cx="24" cy="96" r="2.5" fill="#d6d3d1"/><circle cx="102" cy="96" r="2" fill="#d6d3d1"/></g>`,
  },
  woah420boyz: {
    palette: P("#86efac", "#166534", "#03140a", "#f0fdf4", "#22d3ee"),
    art: ({ id }) =>
      `<rect x="26" y="42" width="68" height="36" rx="8" fill="url(#${id}-screen)" stroke="#94a3b8" stroke-width="3"/>` +
      TXT(60, 70, 26, "#4ade80", "4:20", ' class="tl-glow" style="letter-spacing:2px"') +
      `<path d="M30 46h60" stroke="#fff" stroke-opacity=".15" stroke-width="5"/>` + TXT(60, 92, 9, "#dcfce7", "WOAH"),
  },
  teambonter: {
    palette: P("#a5b4fc", "#312e81", "#0b0a26", "#eef2ff", "#fbbf24"),
    art: ({ p, id }) =>
      `<path d="M60 28l26 9v19c0 18-12 30-26 36c-14-6-26-18-26-36V37z" fill="url(#${id}-ink)" stroke="url(#${id}-gold)" stroke-width="3"/>` +
      `<path class="tl-shine" d="M42 40l8 0-6 30h-5z" fill="#fff" opacity=".25"/>` +
      TXT(60, 72, 26, p.bg2, "TB") + `<path d="M48 36l4-8 8 6 8-6 4 8z" fill="url(#${id}-gold)" transform="translate(0 -6)"/>`,
  },
  teammoneyboy: {
    palette: P("#86efac", "#15803d", "#052e16", "#f0fdf4", "#facc15"),
    art: ({ id }) =>
      `<path d="M48 40c-4-8 4-12 12-8c8-4 16 0 12 8" fill="url(#${id}-sack)" stroke="#5b3a1d" stroke-width="2"/>` +
      `<path d="M50 40h20c14 8 22 20 22 32c0 12-12 16-32 16s-32-4-32-16c0-12 8-24 22-32z" fill="url(#${id}-sack)"/>` +
      `<path d="M50 40h20" stroke="#5b3a1d" stroke-width="4" stroke-linecap="round"/>` +
      TXT(60, 78, 28, "#166534", "$") +
      `<g class="tl-coins">` + [[30, 84], [88, 82]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="7" ry="4" fill="url(#${id}-gold)" stroke="#92400e" stroke-width="1"/>`).join("") + `</g>`,
  },
  damnitshighnoon: {
    palette: P("#fde68a", "#d97706", "#2a1403", "#fffbeb", "#f97316"),
    art: ({ id }) =>
      `<g class="tl-spin-slow" style="transform-origin:60px 40px">` + Array.from({ length: 12 }, (_, i) => `<path transform="rotate(${i * 30} 60 40)" d="M60 20v6" stroke="#fff7ed" stroke-width="3" stroke-linecap="round"/>`).join("") + `</g>` +
      `<circle cx="60" cy="40" r="12" fill="url(#${id}-acc)"/>` +
      `<path d="M20 78c14-6 24-2 40-4s26-6 40 0v20H20z" fill="#c2410c"/>` +
      `<path d="M78 92V64M78 74h-6v-6M78 70h6v-8" stroke="#166534" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>` +
      `<path d="M38 92V72M38 80h-5v-5" stroke="#166534" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`,
  },
  jollyjollies: {
    palette: P("#f0abfc", "#a21caf", "#2e0632", "#fdf4ff", "#fde047"),
    art: ({ id }) =>
      `<path d="M60 26L82 82H38z" fill="url(#${id}-hat)"/>` +
      `<path d="M47 60h26M43 70h34M51 50h18" stroke="#fde047" stroke-width="4"/>` +
      `<circle class="tl-bob" cx="60" cy="26" r="6" fill="#fde047"/>` +
      `<g class="tl-confetti">` + [[30, 40, "#22d3ee"], [92, 46, "#f97316"], [28, 70, "#4ade80"], [94, 72, "#fde047"], [84, 30, "#f8fafc"]].map(([x, y, c]) => `<rect x="${x}" y="${y}" width="5" height="8" rx="1" fill="${c}" transform="rotate(25 ${x} ${y})"/>`).join("") + `</g>`,
  },
  aaronitouttt: {
    palette: P("#7dd3fc", "#0369a1", "#05202f", "#f0f9ff", "#f8fafc"),
    art: ({ p, id }) =>
      `<g class="tl-zip"><path d="M24 66c10-4 18-4 26 0M20 56c12-4 22-4 32 0M28 76c8-3 14-3 20 0" stroke="${p.ink}" stroke-width="3" fill="none" stroke-linecap="round" opacity=".75"/></g>` +
      FB(id, 72, 52, 18, 11, -25, "tl-fly"),
  },
  forsettintothatbih: {
    palette: P("#fca5a5", "#991b1b", "#200404", "#fef2f2", "#f8fafc"),
    art: ({ id }) =>
      ([[28, 40], [44, 40], [36, 52], [52, 52], [28, 64], [44, 64], [36, 76], [52, 76]] as [number, number][]).map(([x, y]) => `<rect x="${x - 7}" y="${y - 5}" width="14" height="10" fill="url(#${id}-brick)" stroke="#450a0a" stroke-width="1"/>`).join("") +
      `<g class="tl-burst">` + [[64, 46], [68, 70], [60, 60]].map(([x, y]) => `<path d="M${x} ${y}l5-3 1 5-4 2z" fill="#b91c1c"/>`).join("") + `</g>` +
      FB(id, 78, 58, 16, 10, -10, "tl-fly"),
  },
  dtownballers: {
    palette: P("#c4b5fd", "#4c1d95", "#0f0520", "#f5f3ff", "#fde047"),
    art: ({ id }) =>
      `<path d="M22 90V66h8V56h6v10h6V48h10v42h4V60h8v-8h6v38h4V70h8v-8h6v28z" fill="#1e1038"/>` +
      [[47, 54], [47, 62], [69, 58], [69, 68], [85, 70]].map(([x, y]) => `<rect class="tl-window" x="${x}" y="${y}" width="3" height="3" fill="#fde047"/>`).join("") +
      FB(id, 64, 34, 14, 9, -20, "tl-float"),
  },
  scruffynerfherder: {
    palette: P("#bef264", "#4d7c0f", "#0f1a04", "#f7fee7", "#e7e5e4"),
    art: ({ id }) =>
      `<path d="M78 92V44c0-8 12-8 12 0" stroke="#7c4a1e" stroke-width="5" fill="none" stroke-linecap="round"/>` +
      `<g class="tl-bob">` + [[44, 58, 11], [56, 54, 12], [36, 66, 10], [60, 68, 11], [48, 72, 11]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#${id}-wool)"/>`).join("") +
      `<ellipse cx="30" cy="56" rx="8" ry="10" fill="#44403c"/><circle cx="28" cy="54" r="1.8" fill="#fff"/>` +
      `<path d="M42 82v8M56 82v8" stroke="#44403c" stroke-width="4" stroke-linecap="round"/></g>`,
  },
  giantballz: {
    palette: P("#fdba74", "#9a3412", "#1c0a03", "#fff7ed", "#f8fafc"),
    art: ({ id }) =>
      `<path d="M26 92V72M26 72h12M38 72V62" stroke="#facc15" stroke-width="3" fill="none"/>` +
      `<ellipse cx="62" cy="92" rx="26" ry="4" fill="#000" opacity=".3"/>` +
      FB(id, 62, 58, 28, 19, -15, "tl-pulse"),
  },
  moneymanziellcoolj: {
    palette: P("#fde68a", "#b45309", "#1c1003", "#fffbeb", "#f8fafc"),
    art: ({ id }) =>
      `<g class="tl-sway" style="transform-origin:60px 92px"><path d="M60 64v24M46 92h28" stroke="url(#${id}-steel)" stroke-width="5" stroke-linecap="round"/>` +
      `<rect x="46" y="28" width="28" height="40" rx="14" fill="url(#${id}-gold)"/>` +
      [36, 42, 48, 54, 60].map((y) => `<path d="M48 ${y}h24" stroke="#92400e" stroke-width="1.4" opacity=".6"/>`).join("") + `</g>` +
      TXT(90, 52, 24, "#166534", "$", ' class="tl-pop"') + TXT(30, 52, 18, "#166534", "$", ' class="tl-pop-2"'),
  },
  dontspillmygreentea: {
    palette: P("#a7f3d0", "#047857", "#022c22", "#ecfdf5", "#f8fafc"),
    art: ({ id }) =>
      `<g class="tl-steam">` + [48, 60, 72].map((x) => `<path d="M${x} 44c-4-5 4-8 0-14" stroke="#f8fafc" stroke-width="2.6" fill="none" stroke-linecap="round" opacity=".7"/>`).join("") + `</g>` +
      `<path d="M34 50h52l-4 26c-1 8-8 12-16 12H54c-8 0-15-4-16-12z" fill="url(#${id}-cup)"/>` +
      `<path d="M86 56c8 0 10 10 2 14" stroke="#e5e7eb" stroke-width="4" fill="none"/>` +
      `<ellipse cx="60" cy="51" rx="25" ry="4" fill="#65a30d"/>` +
      `<path d="M52 70c4-8 14-8 18-2c-6 4-12 4-18 2z" fill="#16a34a"/><path d="M52 70c6-2 12-2 18-2" stroke="#14532d" stroke-width="1"/>`,
  },
  texasgr82bme: {
    palette: P("#fca5a5", "#1e3a8a", "#0b1020", "#f8fafc", "#f8fafc"),
    art: ({ id }) =>
      `<path d="M60 22v78" stroke="#b91c1c" stroke-width="0"/>` +
      STAR(60, 50, 22, `url(#${id}-silver)`, "tl-spin-slow") +
      TXT(60, 92, 18, "#f8fafc", "GR8"),
  },
  sixwiditlosers: {
    palette: P("#fecaca", "#b91c1c", "#220606", "#fef2f2", "#f8fafc"),
    art: ({ id }) =>
      `<g class="tl-roll-die" style="transform-origin:60px 60px"><rect x="34" y="34" width="52" height="52" rx="10" fill="url(#${id}-die)"/>` +
      [[46, 46], [46, 60], [46, 74], [74, 46], [74, 60], [74, 74]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5" fill="#b91c1c"/>`).join("") +
      `<path d="M40 38h40" stroke="#fff" stroke-width="3" opacity=".6"/></g>`,
  },
  teamjolly: {
    palette: P("#86efac", "#14532d", "#04150a", "#f0fdf4", "#dc2626"),
    art: ({ id }) =>
      `<path d="M58 60c-6-14-24-14-30-6c8 0 10 6 6 10c6-2 10 4 6 8c8-2 14-6 18-12z" fill="url(#${id}-leaf)"/>` +
      `<path d="M62 60c6-14 24-14 30-6c-8 0-10 6-6 10c-6-2-10 4-6 8c-8-2-14-6-18-12z" fill="url(#${id}-leaf)"/>` +
      [[54, 66], [66, 66], [60, 74]].map(([x, y]) => `<circle class="tl-pulse" cx="${x}" cy="${y}" r="6" fill="url(#${id}-berry)"/>`).join(""),
  },
  kingkekee: {
    palette: P("#fde68a", "#7c2d12", "#1c0a02", "#fffbeb", "#dc2626"),
    art: ({ id }) =>
      `<path d="M28 82L24 42l18 16 18-26 18 26 18-16-4 40z" fill="url(#${id}-gold)" stroke="#92400e" stroke-width="2"/>` +
      `<rect x="28" y="80" width="64" height="9" rx="2" fill="url(#${id}-gold)" stroke="#92400e" stroke-width="2"/>` +
      [[42, 70, "#dc2626"], [60, 66, "#2563eb"], [78, 70, "#16a34a"]].map(([x, y, c]) => `<circle class="tl-glint" cx="${x}" cy="${y}" r="5" fill="${c}" stroke="#fff" stroke-width="1"/>`).join("") +
      `<circle cx="24" cy="40" r="4" fill="#fde68a"/><circle cx="60" cy="30" r="4" fill="#fde68a"/><circle cx="96" cy="40" r="4" fill="#fde68a"/>`,
  },
  teamstaples: {
    palette: P("#cbd5e1", "#334155", "#0b1220", "#f8fafc", "#ef4444"),
    art: ({ id }) =>
      `<g class="tl-press" style="transform-origin:86px 70px"><path d="M30 52h56c4 0 6 3 6 6v4H30c-4 0-6-3-6-6s2-4 6-4z" fill="url(#${id}-acc)"/></g>` +
      `<path d="M28 70h64c3 0 4 2 4 4v8H24v-8c0-2 1-4 4-4z" fill="url(#${id}-steel)"/>` +
      `<path d="M38 92V86h44v6" stroke="#e2e8f0" stroke-width="3" fill="none"/>`,
  },
  liljj: {
    palette: P("#a5f3fc", "#0891b2", "#04232b", "#ecfeff", "#f472b6"),
    art: ({ p, id }) =>
      `<g class="tl-float"><circle cx="60" cy="48" r="16" fill="url(#${id}-acc)"/><circle cx="60" cy="48" r="9" fill="#fff" opacity=".35"/>` +
      `<path d="M38 66h44c0 10-10 16-22 16s-22-6-22-16z" fill="url(#${id}-acc)"/>` +
      `<rect x="54" y="60" width="12" height="8" rx="3" fill="#f8fafc"/></g>` + TXT(60, 98, 14, p.ink, "JJ"),
  },
};

/** A hex colour 30% toward black (for the shaded side of a gradient). */
function darken(hex: string, f = 0.3): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const v = parseInt(m[1]!, 16);
  const c = [(v >> 16) & 255, (v >> 8) & 255, v & 255].map((x) => Math.round(x * (1 - f)));
  return `#${c.map((x) => x.toString(16).padStart(2, "0")).join("")}`;
}

/** Gradients shared by the designs (each logo gets its own ids). */
function defs(id: string, p: Palette, metal: Metal = "silver"): string {
  const mt = METALS[metal];
  const lin = (name: string, a: string, b: string, x2 = "0", y2 = "1") => `<linearGradient id="${id}-${name}" x1="0" y1="0" x2="${x2}" y2="${y2}"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
  const rad = (name: string, a: string, b: string) => `<radialGradient id="${id}-${name}" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></radialGradient>`;
  return (
    rad("field", p.bg1, p.bg2) +
    `<linearGradient id="${id}-rim" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${mt[0]}"/><stop offset=".35" stop-color="${mt[1]}"/><stop offset=".55" stop-color="${mt[2]}"/><stop offset="1" stop-color="${mt[3]}"/></linearGradient>` +
    `<linearGradient id="${id}-gloss" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>` +
    lin("ink", p.ink, darken(p.ink)) +
    lin("acc", p.accent, darken(p.accent)) +
    lin("gold", "#fde68a", "#b45309") + lin("silver", "#f8fafc", "#94a3b8") + lin("steel", "#e2e8f0", "#64748b") +
    rad("lth", "#b45309", "#5b2a0c") + lin("leaf", "#4ade80", "#166534") + lin("corn", "#fef9c3", "#facc15") +
    rad("ice", "#ffffff", "#bae6fd") + rad("heart", "#fb7185", "#9f1239") + lin("wood", "#e7c9a0", "#a16207") +
    rad("eight", "#374151", "#030712") + lin("whisky", "#f59e0b", "#92400e") + lin("paper", "#fffbeb", "#e7e5e4") +
    lin("shoe", "#f97316", "#9a3412") + rad("fur", "#d6a36a", "#7c4a1e") + lin("shell", "#fde68a", "#d97706") +
    lin("boot", "#57534e", "#1c1917") + lin("screen", "#0f172a", "#020617") + rad("sack", "#d6b98c", "#8a6a3c") +
    lin("hat", "#e879f9", "#86198f") + lin("brick", "#dc2626", "#7f1d1d") + rad("wool", "#ffffff", "#d6d3d1") +
    lin("cup", "#f8fafc", "#cbd5e1") + rad("die", "#ffffff", "#e5e7eb") + rad("berry", "#f87171", "#991b1b") +
    `<filter id="${id}-sh" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="1.2" dy="2.2" stdDeviation="1.6" flood-color="#000" flood-opacity=".45"/></filter>` +
    // Fine printed dots on the field, a sweeping sheen, a bevel ring (light above, shade below) and a vignette.
    `<pattern id="${id}-dots" width="4" height="4" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".7" fill="#000"/></pattern>` +
    `<linearGradient id="${id}-sheen" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>` +
    `<linearGradient id="${id}-bevel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".5"/></linearGradient>` +
    `<radialGradient id="${id}-vig" cx="50%" cy="45%" r="55%"><stop offset=".6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".35"/></radialGradient>`
  );
}

export const logoKey = (name: string) => name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]/g, "");
export const hasTeamLogo = (name: string) => logoKey(name) in DESIGNS;

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** Two-letter monogram from a team name (emoji and symbols dropped). */
function monogram(name: string) {
  const words = name.normalize("NFKD").replace(/[^\p{L}\p{N}\s]/gu, " ").trim().split(/\s+/).filter(Boolean);
  return ((words[0]?.[0] ?? "?") + (words[1]?.[0] ?? words[0]?.[1] ?? "")).toUpperCase();
}

/** The INACTIVE band drawn across a past team's badge (120 × 120 drawing). */
const INACTIVE_SASH =
  `<g transform="rotate(-16 60 60)"><rect x="-6" y="49" width="132" height="22" fill="#111827" opacity=".92"/><rect x="-6" y="49" width="132" height="22" fill="none" stroke="#e5e7eb" stroke-width="1.4" stroke-dasharray="0" opacity=".8"/>` +
  TXT(60, 66.5, 16, "#f8fafc", "INACTIVE", ' letter-spacing="3"') + `</g>`;

/**
 * An uploaded logo file (Admin › Team logos) as it's served: the same 120 × 120 box as the drawn logos, and for a
 * past name the same muted colours and INACTIVE band. `svg` must already have passed cleanSvg.
 */
export function framedUploadedLogo(svg: string, name: string, opts: { inactive?: boolean } = {}): string {
  const start = svg.search(/<svg[\s>]/i);
  let body = svg.slice(start < 0 ? 0 : start);
  const open = /^<svg\b[^>]*>/i.exec(body)?.[0] ?? "<svg>";
  const attr = (k: string) => new RegExp(`\\s${k}\\s*=\\s*["']([^"']*)["']`, "i").exec(open)?.[1];
  const w = parseFloat(attr("width") ?? ""), h = parseFloat(attr("height") ?? "");
  const vb = attr("viewBox") ?? (w > 0 && h > 0 ? `0 0 ${w} ${h}` : "0 0 120 120");
  const kept = open.replace(/\s(width|height|x|y|viewBox|preserveAspectRatio)\s*=\s*("[^"]*"|'[^']*')/gi, "").replace(/\/?>$/, "");
  body = kept + ` x="0" y="0" width="120" height="120" viewBox="${esc(vb)}" preserveAspectRatio="xMidYMid meet">` + (open.endsWith("/>") ? "</svg>" : body.slice(open.length));
  const label = `${esc(name)} logo${opts.inactive ? " (inactive)" : ""}`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" class="tl${opts.inactive ? " tl-inactive" : ""}" role="img" aria-label="${label}">` +
    `<defs><clipPath id="tlu-oclip"><circle cx="60" cy="60" r="58"/></clipPath></defs>` +
    `<g${opts.inactive ? ' style="filter:saturate(.35) brightness(.85)"' : ""}>${body}</g>` +
    (opts.inactive ? `<g clip-path="url(#tlu-oclip)">${INACTIVE_SASH}</g>` : "") +
    `</svg>`
  );
}

/**
 * The logo as an SVG string.
 * - `inactive`: a past team name. An INACTIVE sash goes across the badge and the colours are muted.
 * - `fallbackColor` colours the monogram badge for a name without a designed logo.
 * - `uid` keeps gradient ids unique when several logos share a page.
 * - `design` draws a design that isn't in this file (used to make logo files for another league to upload).
 * Each logo moves at its own pace and starts at its own point in its loops (from its name), so logos side by side
 * never move in step.
 */
export function renderTeamLogo(name: string, opts: { uid?: string; fallbackColor?: string; size?: number; inactive?: boolean; design?: Design } = {}): string {
  const id = `tl${(opts.uid ?? logoKey(name)).replace(/[^a-z0-9]/gi, "")}`;
  const d = opts.design ?? DESIGNS[logoKey(name)];
  const p: Palette = d?.palette ?? P(opts.fallbackColor ?? "#64748b", "#1f2937", "#0b0d12", "#f8fafc", "#f8fafc");
  const frame = d?.frame ?? { shape: "circle" as Shape, metal: "silver" as Metal, fx: (["glint", "sheen", "sparkle"] as Fx[])[Math.floor(hash(name) * 3) % 3]! };
  const h = hash(logoKey(name) || name);
  const pace = `--tl-s:${n(0.8 + h * 0.5)};--tl-d:-${n(h * 7)}s`;
  const size = opts.size ? ` width="${opts.size}" height="${opts.size}"` : "";
  const art = d ? d.art({ p, id }) : TXT(60, 73, 40, p.ink, esc(monogram(name)));
  const sh = (r: number) => shapePath(frame.shape, r);
  const fx =
    frame.fx === "sparkle"
      ? `<g fill="${p.accent}"><circle class="tl-twinkle" cx="24" cy="42" r="1.5"/><circle class="tl-twinkle-2" cx="96" cy="36" r="1.3"/><circle class="tl-twinkle-3" cx="90" cy="92" r="1.1"/><circle class="tl-twinkle-2" cx="30" cy="86" r="1"/></g>`
      : frame.fx === "sheen"
        ? `<rect class="tl-sheen" x="-60" y="0" width="40" height="120" fill="url(#${id}-sheen)" transform="skewX(-20)"/>`
        : "";
  const glint = frame.fx === "glint" && frame.shape === "circle" ? `<g class="tl-rim" style="transform-origin:60px 60px"><path d="M34 6.6A54 54 0 0 1 86 6.6" stroke="#fff" stroke-width="2.6" fill="none" stroke-linecap="round" opacity=".8"/></g>` : "";
  const sash = opts.inactive ? INACTIVE_SASH : "";
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"${size} class="tl${opts.inactive ? " tl-inactive" : ""}" style="${pace}" role="img" aria-label="${esc(name)} logo${opts.inactive ? " (inactive)" : ""}">` +
    `<defs>${defs(id, p, frame.metal)}<clipPath id="${id}-clip"><path d="${sh(50)}"/></clipPath><clipPath id="${id}-oclip"><path d="${sh(58)}"/></clipPath></defs>` +
    `<g${opts.inactive ? ' style="filter:saturate(.35) brightness(.85)"' : ""}>` +
    // Metal frame: ridged edge, the coloured ring and its bevel.
    `<path d="${sh(58)}" fill="url(#${id}-rim)"/>` +
    `<path d="${sh(56.6)}" fill="none" stroke="#000" stroke-opacity=".28" stroke-width="2.4" stroke-dasharray="1.1 1.4"/>` +
    glint +
    `<path d="${sh(54.5)}" fill="${p.ring}"/>` +
    `<path d="${sh(53.6)}" fill="none" stroke="url(#${id}-bevel)" stroke-width="1.6"/>` +
    // Domed field: light, fine texture, vignette, the symbol on a contact shadow, then this team's finishing effect.
    `<path d="${sh(51.5)}" fill="url(#${id}-field)"/>` +
    `<g clip-path="url(#${id}-clip)">` +
    `<rect width="120" height="120" fill="url(#${id}-dots)" opacity=".07"/>` +
    `<path d="${sh(51.5)}" fill="url(#${id}-vig)"/>` +
    `<ellipse cx="60" cy="96" rx="28" ry="4" fill="#000" opacity=".22"/>` +
    `<g filter="url(#${id}-sh)">${art}</g>` +
    fx +
    `</g>` +
    `<path d="${sh(51)}" fill="none" stroke="#000" stroke-opacity=".35" stroke-width="2.5" transform="translate(.8 1.2)"/>` +
    `<path d="M18 52c4-22 22-38 42-38s38 16 42 38c-12-8-26-12-42-12s-30 4-42 12z" fill="url(#${id}-gloss)" opacity=".55" clip-path="url(#${id}-clip)"/>` +
    `</g>` +
    `<g clip-path="url(#${id}-oclip)">${sash}</g>` +
    `</svg>`
  );
}

/** Keyframes for the logo motions; runs only inside .tl-live and never for reduced-motion visitors. */
export const TEAM_LOGO_CSS = `
.tl *{transform-box:view-box}
@media (prefers-reduced-motion: no-preference){
.tl-live .tl-sway{animation:tl-sway calc(4s * var(--tl-s,1)) ease-in-out calc(var(--tl-d,0s) - 0s) infinite}
.tl-live .tl-spin{animation:tl-spin calc(1.2s * var(--tl-s,1)) linear calc(var(--tl-d,0s) - 0s) infinite}
.tl-live .tl-spin-slow{animation:tl-spin calc(14s * var(--tl-s,1)) linear calc(var(--tl-d,0s) - 0s) infinite}
.tl-live .tl-float{animation:tl-float calc(3s * var(--tl-s,1)) ease-in-out calc(var(--tl-d,0s) - 0s) infinite}
.tl-live .tl-bob{animation:tl-float calc(2.4s * var(--tl-s,1)) ease-in-out calc(var(--tl-d,0s) - 0s) infinite}
.tl-live .tl-blink{animation:tl-blink calc(5s * var(--tl-s,1)) infinite calc(var(--tl-d,0s) - 0s) infinite}
.tl-live .tl-wave{animation:tl-wave calc(1.6s * var(--tl-s,1)) ease-in-out calc(var(--tl-d,0s) - 0s) infinite}
.tl-live .tl-zip{animation:tl-zip calc(1.2s * var(--tl-s,1)) ease-in-out calc(var(--tl-d,0s) - 0s) infinite}
.tl-live .tl-flicker{animation:tl-flicker calc(.9s * var(--tl-s,1)) ease-in-out calc(var(--tl-d,0s) - 0s) infinite}
.tl-live .tl-twinkle,.tl-live .tl-glint,.tl-live .tl-window{animation:tl-twinkle calc(2.6s * var(--tl-s,1)) ease-in-out calc(var(--tl-d,0s) - 0s) infinite}
.tl-live .tl-twinkle-2,.tl-live .tl-pop-2{animation:tl-twinkle calc(2.6s * var(--tl-s,1)) ease-in-out calc(var(--tl-d,0s) - 1.3s) infinite}
.tl-live .tl-shine{animation:tl-shine calc(3.5s * var(--tl-s,1)) ease-in-out calc(var(--tl-d,0s) - 0s) infinite}
.tl-live .tl-shake{animation:tl-shake calc(2.8s * var(--tl-s,1)) ease-in-out calc(var(--tl-d,0s) - 0s) infinite}
.tl-live .tl-flash{animation:tl-flash calc(3s * var(--tl-s,1)) infinite calc(var(--tl-d,0s) - 0s) infinite}
.tl-live .tl-hail-1{animation:tl-fall calc(1.6s * var(--tl-s,1)) linear calc(var(--tl-d,0s) - 0s) infinite}
.tl-live .tl-hail-2{animation:tl-fall calc(1.6s * var(--tl-s,1)) linear calc(var(--tl-d,0s) - .5s) infinite}
.tl-live .tl-hail-3{animation:tl-fall calc(1.6s * var(--tl-s,1)) linear calc(var(--tl-d,0s) - 1s) infinite}
.tl-live .tl-beat,.tl-live .tl-pulse{animation:tl-beat calc(1.8s * var(--tl-s,1)) ease-in-out calc(var(--tl-d,0s) - 0s) infinite}
.tl-live .tl-pop{animation:tl-twinkle calc(2.2s * var(--tl-s,1)) ease-in-out calc(var(--tl-d,0s) - 0s) infinite}
.tl-live .tl-paint,.tl-live .tl-dig,.tl-live .tl-press{animation:tl-tap calc(2.4s * var(--tl-s,1)) ease-in-out calc(var(--tl-d,0s) - 0s) infinite}
.tl-live .tl-needle{animation:tl-needle calc(5s * var(--tl-s,1)) ease-in-out calc(var(--tl-d,0s) - 0s) infinite}
.tl-live .tl-roll,.tl-live .tl-roll-die{animation:tl-rock calc(3s * var(--tl-s,1)) ease-in-out calc(var(--tl-d,0s) - 0s) infinite}
.tl-live .tl-rumble{animation:tl-rumble calc(.25s * var(--tl-s,1)) linear calc(var(--tl-d,0s) - 0s) infinite}
.tl-live .tl-slosh{animation:tl-rock calc(3.2s * var(--tl-s,1)) ease-in-out calc(var(--tl-d,0s) - 0s) infinite}
.tl-live .tl-dash{animation:tl-dash calc(3s * var(--tl-s,1)) linear calc(var(--tl-d,0s) - 0s) infinite}
.tl-live .tl-rise{animation:tl-float calc(5s * var(--tl-s,1)) ease-in-out calc(var(--tl-d,0s) - 0s) infinite}
.tl-live .tl-flip{animation:tl-tap calc(3s * var(--tl-s,1)) ease-in-out calc(var(--tl-d,0s) - 0s) infinite}
.tl-live .tl-step,.tl-live .tl-stomp{animation:tl-stomp calc(1.8s * var(--tl-s,1)) ease-in-out calc(var(--tl-d,0s) - 0s) infinite}
.tl-live .tl-impact{animation:tl-flash calc(1.8s * var(--tl-s,1)) infinite calc(var(--tl-d,0s) - 0s) infinite}
.tl-live .tl-juke{animation:tl-juke calc(2.4s * var(--tl-s,1)) ease-in-out calc(var(--tl-d,0s) - 0s) infinite}
.tl-live .tl-lock{animation:tl-rock calc(2.6s * var(--tl-s,1)) ease-in-out calc(var(--tl-d,0s) - 0s) infinite}
.tl-live .tl-glow{animation:tl-twinkle calc(1.6s * var(--tl-s,1)) ease-in-out calc(var(--tl-d,0s) - 0s) infinite}
.tl-live .tl-coins{animation:tl-float calc(2s * var(--tl-s,1)) ease-in-out calc(var(--tl-d,0s) - 0s) infinite}
.tl-live .tl-confetti{animation:tl-float calc(2.2s * var(--tl-s,1)) ease-in-out calc(var(--tl-d,0s) - 0s) infinite}
.tl-live .tl-fly{animation:tl-fly calc(2.6s * var(--tl-s,1)) ease-in-out calc(var(--tl-d,0s) - 0s) infinite}
.tl-live .tl-burst{animation:tl-flash calc(2.6s * var(--tl-s,1)) infinite calc(var(--tl-d,0s) - 0s) infinite}
.tl-live .tl-steam{animation:tl-steam calc(2.4s * var(--tl-s,1)) ease-in-out calc(var(--tl-d,0s) - 0s) infinite}
.tl-live .tl-spin-bounce{animation:tl-float calc(1.8s * var(--tl-s,1)) ease-in-out calc(var(--tl-d,0s) - 0s) infinite}
.tl-live .tl-idle{animation:tl-idle calc(4.5s * var(--tl-s,1)) ease-in-out calc(var(--tl-d,0s) - 0s) infinite}
.tl-live .tl-rim{animation:tl-spin calc(7s * var(--tl-s,1)) linear calc(var(--tl-d,0s) - 0s) infinite}
.tl-live .tl-sheen{animation:tl-sheen calc(6s * var(--tl-s,1)) ease-in-out calc(var(--tl-d,0s) - 0s) infinite}
.tl-live .tl-twinkle-3{animation:tl-twinkle calc(2.6s * var(--tl-s,1)) ease-in-out calc(var(--tl-d,0s) - .8s) infinite}
.tl-live .tl-ears{animation:tl-tap calc(3.4s * var(--tl-s,1)) ease-in-out calc(var(--tl-d,0s) - 0s) infinite;transform-origin:60px 44px}
.tl-live .tl-swing{animation:tl-rock calc(1.8s * var(--tl-s,1)) ease-in-out calc(var(--tl-d,0s) - 0s) infinite}
.tl-live .tl-roll-on{animation:tl-juke calc(3s * var(--tl-s,1)) ease-in-out calc(var(--tl-d,0s) - 0s) infinite}
.tl-live .tl-sun{animation:tl-beat calc(4s * var(--tl-s,1)) ease-in-out calc(var(--tl-d,0s) - 0s) infinite}
.tl-live .tl-shimmer{animation:tl-zip calc(2.4s * var(--tl-s,1)) ease-in-out calc(var(--tl-d,0s) - 0s) infinite}
.tl-live .tl-drift{animation:tl-juke calc(5s * var(--tl-s,1)) ease-in-out calc(var(--tl-d,0s) - 0s) infinite}
}
@keyframes tl-sway{0%,100%{transform:rotate(-3deg)}50%{transform:rotate(3deg)}}
@keyframes tl-spin{to{transform:rotate(360deg)}}
@keyframes tl-float{0%,100%{transform:translateY(0)}50%{transform:translateY(-3px)}}
@keyframes tl-blink{0%,92%,100%{transform:scaleY(1)}95%{transform:scaleY(.1)}}
@keyframes tl-wave{0%,100%{transform:skewY(0)}50%{transform:skewY(-6deg)}}
@keyframes tl-zip{0%,100%{transform:translateX(0);opacity:.8}50%{transform:translateX(-4px);opacity:.4}}
@keyframes tl-flicker{0%,100%{transform:scale(1)}50%{transform:scale(1.15,.9)}}
@keyframes tl-twinkle{0%,100%{opacity:1}50%{opacity:.35}}
@keyframes tl-shine{0%,60%,100%{opacity:0}75%{opacity:.6}}
@keyframes tl-shake{0%,86%,100%{transform:rotate(0)}89%{transform:rotate(-4deg)}92%{transform:rotate(4deg)}95%{transform:rotate(-3deg)}}
@keyframes tl-flash{0%,80%,100%{opacity:1}85%{opacity:.2}90%{opacity:1}93%{opacity:.3}}
@keyframes tl-fall{0%{transform:translateY(-8px);opacity:0}20%{opacity:1}100%{transform:translateY(10px);opacity:0}}
@keyframes tl-beat{0%,100%{transform:scale(1)}15%{transform:scale(1.07)}30%{transform:scale(1)}45%{transform:scale(1.05)}}
@keyframes tl-tap{0%,100%{transform:rotate(0)}50%{transform:rotate(-8deg)}}
@keyframes tl-needle{0%,100%{transform:rotate(-6deg)}50%{transform:rotate(6deg)}}
@keyframes tl-rock{0%,100%{transform:rotate(-5deg)}50%{transform:rotate(5deg)}}
@keyframes tl-rumble{0%,100%{transform:translateY(0)}50%{transform:translateY(-.6px)}}
@keyframes tl-dash{to{stroke-dashoffset:-16}}
@keyframes tl-stomp{0%,100%{transform:translateY(0)}40%{transform:translateY(-4px)}55%{transform:translateY(1px)}}
@keyframes tl-juke{0%,100%{transform:translate(0,0)}25%{transform:translate(-3px,1px)}75%{transform:translate(3px,-1px)}}
@keyframes tl-fly{0%,100%{transform:translate(0,0)}50%{transform:translate(3px,-3px)}}
@keyframes tl-idle{0%,100%{transform:scale(1)}50%{transform:scale(1.025)}}
@keyframes tl-sheen{0%,55%{transform:skewX(-20deg) translateX(0)}85%,100%{transform:skewX(-20deg) translateX(200px)}}
@keyframes tl-steam{0%{transform:translateY(2px);opacity:0}50%{opacity:.8}100%{transform:translateY(-5px);opacity:0}}
`;
