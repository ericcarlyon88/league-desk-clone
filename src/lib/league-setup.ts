/**
 * League setup: what an admin sets in Admin › League setup, kept in site_settings so it lives with the league's own
 * database (and its backups) and survives every deploy.
 *
 *  - "league_setup": names, look, ESPN league id, divisions and owners, laid over leagues/<slug>.json (see
 *    LeagueOverrides in src/config/league.ts).
 *  - "espn_cookies": the espn_s2 and SWID cookies a private league needs. Read only on the server, never sent back
 *    to a page (the page shows whether they're saved, not what they are). ESPN_S2 / ESPN_SWID in the environment
 *    are used when none are saved here.
 *
 * Each process loads them when it opens the database (getOpenDb, the scripts, every worker tick), so a save in the
 * browser reaches the importer and the jobs without a restart.
 */
import { asc, desc, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { owners, seasonTeams, siteSettings } from "@/db/schema";
import { LeagueOverrides, leagueOverrides, setLeagueOverrides } from "@/config/league";
import type { EspnAuth } from "@/lib/espn/client";
import type { LeagueProbe } from "@/lib/espn/probe";
import { isTheme, type Theme } from "@/lib/theme";

const KEY = "league_setup";
const COOKIES = "espn_cookies";

const cookieStore = globalThis as unknown as { __leagueDeskCookies?: EspnAuth | null };
const THEME = "site_theme";
const themeStore = globalThis as unknown as { __leagueDeskTheme?: Theme | null };

const TEAM_LOGOS = "team_logos";
const logoStore = globalThis as unknown as { __leagueDeskTeamLogos?: Record<string, string> };
const isLogoMap = (v: unknown): v is Record<string, string> => !!v && typeof v === "object" && !Array.isArray(v) && Object.values(v).every((x) => typeof x === "string");

/** Team logos uploaded in Admin › Team logos, by logo key (team name in lower-case letters and digits). */
export function uploadedTeamLogos(): Record<string, string> {
  return logoStore.__leagueDeskTeamLogos ?? {};
}

/** Saves (or, with null, removes) uploaded team logos by key, in one write. The SVGs must already be checked. */
export async function saveTeamLogos(db: Db, changes: Record<string, string | null>, actor: string) {
  const next = { ...uploadedTeamLogos() };
  for (const [k, v] of Object.entries(changes)) {
    if (v) next[k] = v;
    else delete next[k];
  }
  await write(db, TEAM_LOGOS, next, actor);
  logoStore.__leagueDeskTeamLogos = next;
}

/** The colour theme saved in Admin › Colours, or null for the built-in look. */
export function savedTheme(): Theme | null {
  return themeStore.__leagueDeskTheme ?? null;
}

/** Saves a colour theme (null goes back to the built-in look) and puts it in force. */
export async function saveTheme(db: Db, theme: Theme | null, actor: string) {
  if (theme) await write(db, THEME, theme, actor);
  else await db.delete(siteSettings).where(eq(siteSettings.key, THEME));
  themeStore.__leagueDeskTheme = theme;
}

async function read(db: Db, key: string): Promise<unknown> {
  const [row] = await db.select().from(siteSettings).where(eq(siteSettings.key, key));
  return row?.value;
}

async function write(db: Db, key: string, value: unknown, actor: string) {
  await db
    .insert(siteSettings)
    .values({ key, value, updatedBy: actor })
    .onConflictDoUpdate({ target: siteSettings.key, set: { value, updatedBy: actor, updatedAt: new Date() } });
}

/** Reads League setup's saved values and cookies and puts them in force for this process. */
export async function loadLeagueSetup(db: Db): Promise<LeagueOverrides> {
  const raw = await read(db, KEY);
  const parsed = LeagueOverrides.safeParse(raw ?? {});
  setLeagueOverrides(parsed.success ? parsed.data : {});
  const c = await read(db, COOKIES);
  cookieStore.__leagueDeskCookies = isCookies(c) ? c : null;
  const t = await read(db, THEME);
  themeStore.__leagueDeskTheme = isTheme(t) ? t : null;
  const logos = await read(db, TEAM_LOGOS);
  logoStore.__leagueDeskTeamLogos = isLogoMap(logos) ? logos : {};
  return leagueOverrides();
}

/** Saves some of League setup's values (the rest are kept) and puts them in force. */
export async function saveLeagueSetup(db: Db, patch: LeagueOverrides, actor: string): Promise<LeagueOverrides> {
  const current = LeagueOverrides.safeParse((await read(db, KEY)) ?? {});
  const next = LeagueOverrides.parse({ ...(current.success ? current.data : {}), ...patch });
  await write(db, KEY, next, actor);
  setLeagueOverrides(next);
  return next;
}

function isCookies(v: unknown): v is { espnS2: string; swid: string } {
  const o = v as { espnS2?: unknown; swid?: unknown } | null;
  return !!o && typeof o.espnS2 === "string" && typeof o.swid === "string" && !!o.espnS2 && !!o.swid;
}

/** Cleans what people paste: quotes, "espn_s2=" prefixes, spaces. SWID gets its curly braces. */
export function cleanCookies(espnS2: string, swid: string): { espnS2: string; swid: string } {
  const strip = (s: string, name: string) => s.trim().replace(new RegExp(`^${name}\\s*[=:]\\s*`, "i"), "").replace(/^["']|["']$/g, "").replace(/;$/, "").trim();
  const s2 = strip(espnS2, "espn_s2");
  let id = strip(swid, "swid").toUpperCase();
  if (id && !id.startsWith("{")) id = `{${id}}`;
  if (!s2 || /\s/.test(s2)) throw new Error("The espn_s2 value looks wrong: copy the whole value, with no spaces.");
  if (!/^\{[0-9A-F-]{36}\}$/.test(id)) throw new Error("The SWID looks wrong: it's 36 letters, numbers and dashes inside curly braces, like {ABCD1234-...}.");
  return { espnS2: s2, swid: id };
}

export async function saveEspnCookies(db: Db, cookies: { espnS2: string; swid: string }, actor: string) {
  await write(db, COOKIES, cookies, actor);
  cookieStore.__leagueDeskCookies = cookies;
}

/** The cookies the importer sends: the ones saved in League setup, else ESPN_S2 / ESPN_SWID from the environment. */
export function espnAuth(): EspnAuth {
  const saved = cookieStore.__leagueDeskCookies;
  if (saved) return saved;
  return { espnS2: process.env.ESPN_S2, swid: process.env.ESPN_SWID };
}

/** Where the cookies in use come from, for the setup page (never the values). */
export function cookieSource(): "saved" | "environment" | "none" {
  if (cookieStore.__leagueDeskCookies) return "saved";
  return process.env.ESPN_S2 && process.env.ESPN_SWID ? "environment" : "none";
}

// ---- What the last connection check found (shown on the setup page; nothing secret) ----

const PROBE = "league_setup_probe";

export async function saveProbe(db: Db, probe: LeagueProbe, actor: string) {
  await write(db, PROBE, probe, actor);
}

export async function lastProbe(db: Db): Promise<LeagueProbe | null> {
  const v = (await read(db, PROBE)) as LeagueProbe | undefined;
  return v && typeof v === "object" && Array.isArray(v.seasons) ? v : null;
}

/** Whether League setup has saved this league's own values yet (a fresh copy hasn't). */
export async function hasSetup(db: Db): Promise<boolean> {
  return (await read(db, KEY)) !== undefined;
}

export type SetupOwner = { id: number; espnMemberId: string | null; displayName: string; seasons: number[]; latestTeam: string | null };

/** Every owner with the seasons they played and their newest team name, for the owners step. */
export async function leagueOwners(db: Db): Promise<SetupOwner[]> {
  const rows = await db.select().from(owners).orderBy(asc(owners.displayName));
  const teams = await db.select({ ownerId: seasonTeams.ownerId, season: seasonTeams.season, name: seasonTeams.name }).from(seasonTeams).orderBy(desc(seasonTeams.season));
  return rows.map((o) => {
    const mine = teams.filter((t) => t.ownerId === o.id);
    return { id: o.id, espnMemberId: o.espnMemberId, displayName: o.displayName, seasons: [...new Set(mine.map((t) => t.season))].sort((a, b) => a - b), latestTeam: mine[0]?.name ?? null };
  });
}
