/**
 * Everything specific to one league lives in a JSON file under leagues/, chosen with LEAGUE (its slug).
 * A second league (e.g. a family league) is a new file plus its own database, import and deploy; no code changes.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "HH:MM, 24-hour");
const day = z.number().int().min(0).max(6);

export const LeagueConfig = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/),
  siteName: z.string().min(1),
  leagueName: z.string().min(1),
  tagline: z.string(),
  /** ESPN's league id. Empty in the blank template until the league is connected in Admin › League setup. */
  espnLeagueId: z.string().regex(/^\d*$/),
  firstSeason: z.number().int().min(2000),
  timezone: z.string().min(1),
  colors: z.object({ ink: z.string(), paper: z.string(), accent: z.string() }),
  /**
   * ESPN's names for the two divisions that get trophies and banners (left and right of the league trophy). The keys
   * are fixed slots; the values are matched to ESPN's division names (any case) and shown on the site.
   */
  divisionNames: z.object({ east: z.string().min(1), west: z.string().min(1) }).default({ east: "East", west: "West" }),
  /** The league trophy's name on the Trophy case and Home. */
  trophyName: z.string().min(1).default("The Champs Cup"),
  /**
   * Optional header logo: an SVG file in leagues/ (e.g. "template.logo.svg") shown in the site header in place
   * of the plain name. Paths with class "ld-word" / "ld-sub" are recoloured to fit the theme.
   */
  headerLogo: z.string().regex(/^[a-z0-9-]+(\.[a-z0-9-]+)*\.svg$/, "an .svg file name in leagues/").optional(),
  /**
   * People with more than one ESPN account. Every team owned by a `from` member is shown under the `into` member,
   * on every page and in every import. `name` (optional) fixes the display name.
   */
  ownerMerges: z
    .array(
      z.object({
        into: z.string().regex(/^\{[0-9A-F-]{36}\}$/i, "an ESPN member id like {XXXXXXXX-...}"),
        from: z.array(z.string().regex(/^\{[0-9A-F-]{36}\}$/i)).min(1),
        name: z.string().min(1).optional(),
        note: z.string().optional(),
      }),
    )
    .default([]),
  /** Display names to use instead of ESPN's, by ESPN member id (e.g. fixing capitals). Imports never undo them. */
  ownerNames: z.record(z.string().regex(/^\{[0-9A-F-]{36}\}$/i, "an ESPN member id like {XXXXXXXX-...}"), z.string().min(1)).default({}),
  /**
   * Playoff round names, first round to final. A season with fewer rounds uses the last ones (the final is always
   * the last name). `short` is the label on the week rail.
   */
  playoffRounds: z
    .array(z.object({ name: z.string().min(1), short: z.string().min(1).max(5) }))
    .default([
      { name: "Quarterfinals", short: "QF" },
      { name: "Semifinals", short: "SF" },
      { name: "Final", short: "FINAL" },
    ]),
  schedules: z.array(
    z.object({
      type: z.string().min(1),
      label: z.string().min(1),
      draftDay: day,
      draftTime: time,
      publishDay: day,
      publishTime: time,
      firstWeek: z.number().int().min(1),
      lastWeek: z.number().int().min(1).nullable(),
    }),
  ),
});
export type LeagueConfig = z.infer<typeof LeagueConfig>;

export const DEFAULT_LEAGUE = "template";

/**
 * What an admin set in Admin › League setup (site_settings "league_setup"). It sits over the league file, so a fresh
 * copy of the site starts from leagues/template.json and is set up from the browser. An empty object changes nothing.
 */
export const LeagueOverrides = z
  .object({
    siteName: z.string().min(1),
    leagueName: z.string().min(1),
    tagline: z.string(),
    espnLeagueId: z.string().regex(/^\d+$/),
    firstSeason: z.number().int().min(2000),
    timezone: z.string().min(1),
    /** A logo uploaded in League setup, checked the same way as a logo file in leagues/. */
    headerLogoSvg: z.string(),
    divisionNames: z.object({ east: z.string().min(1), west: z.string().min(1) }),
    trophyName: z.string().min(1),
    ownerNames: z.record(z.string(), z.string().min(1)),
    ownerMerges: z.array(z.object({ into: z.string(), from: z.array(z.string()).min(1), name: z.string().min(1).optional(), note: z.string().optional() })),
  })
  .partial();
export type LeagueOverrides = z.infer<typeof LeagueOverrides>;

/** The overrides this process is using. On globalThis because Next.js can load this module more than once. */
const store = globalThis as unknown as { __leagueDeskOverrides?: { value: LeagueOverrides; version: number } };

/** Puts League setup's saved values in force for this process (see src/lib/league-setup.ts, which reads them). */
export function setLeagueOverrides(value: LeagueOverrides) {
  const prev = store.__leagueDeskOverrides;
  if (prev && JSON.stringify(prev.value) === JSON.stringify(value)) return;
  store.__leagueDeskOverrides = { value, version: (prev?.version ?? 0) + 1 };
}

export function leagueOverrides(): LeagueOverrides {
  return store.__leagueDeskOverrides?.value ?? {};
}

/** The league file with League setup's values on top. */
export function applyOverrides(cfg: LeagueConfig, o: LeagueOverrides): LeagueConfig {
  const { headerLogoSvg: _logo, ...rest } = o;
  const out: LeagueConfig = { ...cfg, ...rest };
  // Merges and names from setup add to the file's (setup wins for the same member).
  if (o.ownerNames) out.ownerNames = { ...cfg.ownerNames, ...o.ownerNames };
  if (o.ownerMerges) out.ownerMerges = [...cfg.ownerMerges.filter((m) => !o.ownerMerges!.some((x) => x.into === m.into)), ...o.ownerMerges];
  return out;
}

/** True once an ESPN league is set (in the league file or League setup). */
export function isConnected(cfg: LeagueConfig = league()): boolean {
  return !!(process.env.ESPN_LEAGUE_ID || cfg.espnLeagueId);
}

/** The ESPN league to read: ESPN_LEAGUE_ID if set, else the league's own id. */
export function espnLeagueId(): string {
  return process.env.ESPN_LEAGUE_ID || league().espnLeagueId;
}

export function loadLeagueConfig(slug = process.env.LEAGUE || DEFAULT_LEAGUE, root = process.cwd()): LeagueConfig {
  if (!/^[a-z0-9-]+$/.test(slug)) throw new Error(`Bad LEAGUE value: ${slug}`);
  const file = path.join(root, "leagues", `${slug}.json`);
  return LeagueConfig.parse(JSON.parse(readFileSync(file, "utf8")));
}

/** The header logo's SVG markup, or undefined when the league has none. Read from leagues/ (a trusted repo file). */
export function loadHeaderLogo(cfg: LeagueConfig, root = process.cwd()): string | undefined {
  if (!cfg.headerLogo) return undefined;
  return cleanSvg(readFileSync(path.join(root, "leagues", cfg.headerLogo), "utf8"), cfg.headerLogo);
}

/** A logo's SVG without comments; throws unless it is a plain SVG (no scripts, event handlers or outside links). */
export function cleanSvg(text: string, what = "The logo"): string {
  const svg = text.replace(/<\?xml[\s\S]*?\?>\s*/g, "").replace(/<!--[\s\S]*?-->\s*/g, "").trim();
  if (!svg.startsWith("<svg") || !svg.endsWith("</svg>") || /<script|<foreignObject|\son\w+\s*=|javascript:|href\s*=\s*["'](?!#)|href\s*=\s*(?!["'#])|url\(\s*["']?[^#"'\s)]|@import/i.test(svg)) throw new Error(`${what} is not a plain SVG`);
  return svg;
}

let cachedLogo: { svg: string | undefined; version: number } | undefined;
export function headerLogo(): string | undefined {
  const version = store.__leagueDeskOverrides?.version ?? 0;
  if (cachedLogo?.version !== version) {
    const up = leagueOverrides().headerLogoSvg;
    cachedLogo = { svg: up ? cleanSvg(up) : loadHeaderLogo(league()), version };
  }
  return cachedLogo.svg;
}

let file: LeagueConfig | undefined;
let cached: { cfg: LeagueConfig; version: number } | undefined;
export function league(): LeagueConfig {
  file ??= loadLeagueConfig();
  const version = store.__leagueDeskOverrides?.version ?? 0;
  if (cached?.version !== version) cached = { cfg: applyOverrides(file, leagueOverrides()), version };
  return cached.cfg;
}
