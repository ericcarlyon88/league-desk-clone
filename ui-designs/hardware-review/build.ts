/**
 * Builds ui-designs/hardware-review/index.html: a standalone page to review and edit every award and banner.
 *
 *   npx tsx ui-designs/hardware-review/build.ts
 *
 * Award names, tiers, points, steps, cadence and rules come from hardware-design/awards-spec.json (what the site
 * seeds from). data.json adds what only the running site knows, copied from the test site: the catalog order and
 * status of every award, how often each was won, and every banner hung. The build checks the two agree (same 66
 * awards, same names, banner counts match times won) and writes nothing if they don't. The site's own art code
 * (hardware-art, hardware-styles, division-banner) is bundled into the page so the art redraws as awards are edited.
 * The page changes nothing on the site: edits stay in the browser until they are copied out.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..", "..");
const spec = JSON.parse(readFileSync(join(root, "hardware-design", "awards-spec.json"), "utf8"));
const data = JSON.parse(readFileSync(join(here, "data.json"), "utf8"));

type SpecAward = { id: string; name: string; tier: string; pts: number; cadence: string; desc: string; data?: string[]; note?: string; isNew?: boolean; steps?: { label: string; pts: number }[] };
const awards: SpecAward[] = spec.awards;
const byName = new Map(awards.map((a) => [a.name, a]));
const problems: string[] = [];

// The site's catalog order (admin page), by name, must cover every spec award exactly once.
const order: string[] = data.order;
if (new Set(order).size !== order.length) problems.push("order: a name appears twice");
for (const n of order) if (!byName.has(n)) problems.push(`order: "${n}" is not an award in awards-spec.json`);
for (const a of awards) if (!order.includes(a.name)) problems.push(`order: ${a.id} (${a.name}) missing from the site's list`);
for (const a of awards) if (!data.won[a.id]) problems.push(`won: no count for ${a.id}`);
for (const id of Object.keys(data.won)) if (!awards.some((a) => a.id === id)) problems.push(`won: ${id} is not an award`);
for (const [id, list] of Object.entries(data.banners as Record<string, unknown[]>)) {
  if (data.won[id]?.[0] !== list.length) problems.push(`banners: ${list.length} ${id} copied, site says won ${data.won[id]?.[0]}×`);
}
if (problems.length) {
  console.error("Data check FAILED, nothing written:\n  " + problems.join("\n  "));
  process.exit(1);
}

const list = order.map((n, i) => {
  const a = byName.get(n)!;
  return {
    id: a.id,
    name: a.name,
    tier: a.tier,
    points: a.pts,
    steps: a.steps?.map((s) => ({ label: s.label, points: s.pts })) ?? null,
    cadence: a.cadence,
    rule: a.desc,
    status: data.status[a.id] ?? data.status["*"],
    data: a.data ?? [],
    note: a.note ?? "",
    won: data.won[a.id],
    order: i,
  };
});

// The site's renderers, bundled for the browser.
const art = await build({
  stdin: {
    contents: `export { renderStyled } from "./src/components/hardware/hardware-styles";
export { renderBanner, BANNER_AWARDS, championTier } from "./src/components/hardware/division-banner";
export { TIER_ORDER, TIER_LABEL } from "./src/components/hardware/hardware-art";`,
    resolveDir: root,
    loader: "ts",
  },
  bundle: true,
  format: "iife",
  globalName: "HW",
  minify: true,
  write: false,
  target: "es2020",
});
const js = art.outputFiles[0]!.text;

const payload = {
  snapshot: data.snapshot,
  source: data.source,
  liveStyle: data.liveStyle,
  league: data.league,
  firstSeason: data.firstSeason,
  seasons: data.seasons,
  tiers: {
    ...Object.fromEntries(Object.entries(spec.tiers as Record<string, { label: string; rank: number; accent: string }>).map(([k, t]) => [k, { label: t.label, rank: t.rank, accent: t.accent }])),
    // Proposed by Eric (Dec 5, 2026) for the career ladders; not in the site's hardware_tier enum yet. Drawn with Rookie art.
    milestone: { label: "Milestone", rank: 5.5, accent: "#2dd4bf", art: "rookie", proposed: true },
  },
  awards: list,
  banners: data.banners,
};
const safe = (s: string) => s.replace(/</g, "\\u003c");
const html = readFileSync(join(here, "template.html"), "utf8")
  .replace("/*__DATA__*/null", () => safe(JSON.stringify(payload)))
  .replace("/*__ART__*/", () => js.replace(/<\/script/gi, "<\\/script"));
writeFileSync(join(here, "index.html"), html);
console.log(`Data check passed: ${list.length} awards match awards-spec.json; ${Object.values(data.banners as Record<string, unknown[]>).reduce((s, l) => s + l.length, 0)} banners match times won. Wrote index.html (${Math.round(html.length / 1024)} KB).`);
