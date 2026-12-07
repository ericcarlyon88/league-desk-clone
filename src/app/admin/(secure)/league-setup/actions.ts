"use server";
import { and, eq, inArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb, type Db } from "@/db/client";
import { awards, jobs } from "@/db/schema";
import { cleanSvg, league } from "@/config/league";
import { audit } from "@/lib/auth/accounts";
import { requireAdmin } from "@/lib/auth/web";
import { currentSeason } from "@/lib/current-season";
import { parseLeagueId, probeLeague } from "@/lib/espn/probe";
import { applyOwnerMerges, applyOwnerNames } from "@/lib/import/owner-merges";
import { enqueue } from "@/lib/jobs/runner";
import { cleanCookies, espnAuth, saveEspnCookies, saveLeagueSetup, saveProbe, leagueOwners } from "@/lib/league-setup";

const PAGE = "/admin/league-setup";

function back(step: string, kind: "ok" | "error", message: string): never {
  redirect(`${PAGE}?${kind}=${encodeURIComponent(message)}#${step}`);
}

const text = (form: FormData, name: string) => String(form.get(name) ?? "").trim();

/** Swaps one name for another, whole words only, in the award rows given (their names and rules). */
async function renameInAwards(db: Db, ids: string[], from: string, to: string) {
  if (!from || from === to) return;
  const re = new RegExp(`\\b${from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "g");
  for (const a of await db.select().from(awards).where(inArray(awards.id, ids))) {
    const name = a.name.replace(re, to), description = a.description.replace(re, to);
    if (name !== a.name || description !== a.description) await db.update(awards).set({ name, description }).where(eq(awards.id, a.id));
  }
}

/** Step 1: the league ID and, for a private league, the cookies. Checked against ESPN before anything is saved. */
export async function connectAction(form: FormData) {
  const me = await requireAdmin("site-look");
  const db = await getDb();
  const id = parseLeagueId(text(form, "leagueId"));
  if (!id) back("connect", "error", "That isn't a league ID. Paste the number after leagueId= in your league's ESPN address.");
  const s2 = text(form, "espnS2"), swid = text(form, "swid");
  let cookies: { espnS2: string; swid: string } | null = null;
  if (s2 || swid) {
    if (!s2 || !swid) back("connect", "error", "Paste both cookies, espn_s2 and SWID (or neither, for a public league).");
    try {
      cookies = cleanCookies(s2, swid);
    } catch (e) {
      back("connect", "error", (e as Error).message);
    }
  }
  let probe;
  try {
    probe = await probeLeague(id, cookies ?? espnAuth(), currentSeason());
  } catch (e) {
    back("connect", "error", (e as Error).message);
  }
  if (cookies) await saveEspnCookies(db, cookies, me.username);
  const before = league();
  const patch: Parameters<typeof saveLeagueSetup>[1] = { espnLeagueId: id, firstSeason: probe.seasons[0] ?? probe.season };
  // ESPN's name and divisions as a starting point, the first time only (step 2 and 3 change them).
  const saved = (await import("@/config/league")).leagueOverrides();
  if (probe.name && !saved.leagueName) patch.leagueName = probe.name;
  if (probe.divisions.length >= 2 && !saved.divisionNames) patch.divisionNames = { east: probe.divisions[0]!.name, west: probe.divisions[1]!.name };
  await saveLeagueSetup(db, patch, me.username);
  if (patch.divisionNames) {
    await renameInAwards(db, ["division-banner-east"], before.divisionNames.east, patch.divisionNames.east);
    await renameInAwards(db, ["division-banner-west"], before.divisionNames.west, patch.divisionNames.west);
  }
  await saveProbe(db, probe, me.username);
  await audit(db, me.username, "league-connected", id, { season: probe.season, seasons: probe.seasons.length, cookies: cookies ? "saved" : "unchanged" });
  revalidatePath("/", "layout");
  back("connect", "ok", `Connected to ${probe.name ?? `league ${id}`}: ${probe.seasons.length} season${probe.seasons.length === 1 ? "" : "s"} on ESPN, ${probe.teams} teams.`);
}

/** Step 2: names, colour, trophy name and logo. */
export async function saveLookAction(form: FormData) {
  const me = await requireAdmin("site-look");
  const db = await getDb();
  const before = league();
  const siteName = text(form, "siteName"), leagueName = text(form, "leagueName"), trophyName = text(form, "trophyName");
  if (!siteName || !leagueName || !trophyName) back("look", "error", "The site name, league name and trophy name can't be empty.");
  const patch: Parameters<typeof saveLeagueSetup>[1] = { siteName, leagueName, tagline: text(form, "tagline"), trophyName };
  const logo = form.get("logo");
  if (logo instanceof File && logo.size > 0) {
    if (logo.size > 200_000) back("look", "error", "That logo is too big. Use an SVG under 200 KB.");
    try {
      patch.headerLogoSvg = cleanSvg(await logo.text());
    } catch {
      back("look", "error", "The logo must be a plain SVG file (no scripts or links to other sites).");
    }
  } else if (form.get("removeLogo")) {
    patch.headerLogoSvg = "";
  }
  await saveLeagueSetup(db, patch, me.username);
  // The trophy's own award (and the awards that mention it) take the new name.
  await renameInAwards(db, (await db.select({ id: awards.id }).from(awards)).map((a) => a.id), before.trophyName, trophyName);
  if (before.trophyName.startsWith("The ") && trophyName.startsWith("The ")) await renameInAwards(db, (await db.select({ id: awards.id }).from(awards)).map((a) => a.id), before.trophyName.slice(4), trophyName.slice(4));
  await audit(db, me.username, "league-look-changed", "league_setup", { siteName, leagueName, trophyName, logo: patch.headerLogoSvg === undefined ? "unchanged" : patch.headerLogoSvg ? "uploaded" : "removed" });
  revalidatePath("/", "layout");
  back("look", "ok", "Saved. The whole site uses the new names now.");
}

/** Step 3: which two ESPN divisions get the banners and division trophies. */
export async function saveDivisionsAction(form: FormData) {
  const me = await requireAdmin("site-look");
  const db = await getDb();
  const east = text(form, "east"), west = text(form, "west");
  if (!east || !west) back("divisions", "error", "Pick both divisions.");
  if (east.toLowerCase() === west.toLowerCase()) back("divisions", "error", "Pick two different divisions.");
  const before = league().divisionNames;
  await saveLeagueSetup(db, { divisionNames: { east, west } }, me.username);
  await renameInAwards(db, ["division-banner-east"], before.east, east);
  await renameInAwards(db, ["division-banner-west"], before.west, west);
  await audit(db, me.username, "league-divisions-changed", "league_setup", { from: before, to: { east, west } });
  // Division banners are given by the award rules: run them again so they follow the new choice.
  await enqueue(db, "award-rules", { maxAttempts: 1 });
  revalidatePath("/", "layout");
  back("divisions", "ok", `Saved: ${east} on the left, ${west} on the right. The award rules will run again in a minute.`);
}

/** Step 4: queues one import per season, then the finishing job (player names, owners, award rules). */
export async function startImportAction(form: FormData) {
  const me = await requireAdmin("run-jobs");
  const db = await getDb();
  const cfg = league();
  if (!cfg.espnLeagueId && !process.env.ESPN_LEAGUE_ID) back("import", "error", "Connect the league first (step 1).");
  const from = Number(text(form, "from")), to = Number(text(form, "to"));
  const last = currentSeason();
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 2000 || to > last || from > to) back("import", "error", `Pick seasons between 2000 and ${last}, first to last.`);
  const [busy] = await db
    .select({ n: sql<number>`count(*)` })
    .from(jobs)
    .where(and(inArray(jobs.kind, ["import-season", "setup-finish"]), inArray(jobs.status, ["queued", "running"])));
  if (Number(busy?.n ?? 0) > 0) back("import", "error", "An import is already running. Wait for it to finish.");
  if (from !== cfg.firstSeason) await saveLeagueSetup(db, { firstSeason: from }, me.username);
  for (let y = from; y <= to; y++) await enqueue(db, "import-season", { payload: { season: y }, maxAttempts: 2 });
  await enqueue(db, "setup-finish", { maxAttempts: 2 });
  await audit(db, me.username, "league-import-started", "league_setup", { from, to });
  back("import", "ok", `Queued ${to - from + 1} season${to === from ? "" : "s"}. They import one at a time; this page updates as they finish.`);
}

/** Step 5: display names, and people who had more than one ESPN account. */
export async function saveOwnersAction(form: FormData) {
  const me = await requireAdmin("site-look");
  const db = await getDb();
  const list = await leagueOwners(db);
  const names: Record<string, string> = { ...(league().ownerNames ?? {}) };
  const same = new Map<string, string>();
  for (const o of list) {
    if (!o.espnMemberId) continue;
    const name = text(form, `name:${o.espnMemberId}`);
    if (name && name !== o.displayName) names[o.espnMemberId] = name;
    const into = text(form, `same:${o.espnMemberId}`);
    if (into && into !== o.espnMemberId && list.some((x) => x.espnMemberId === into)) same.set(o.espnMemberId, into);
  }
  // Follow chains (A is B, B is C → A and B are C); a loop is refused.
  const root = (m: string) => {
    const seen = new Set<string>();
    while (same.has(m)) {
      if (seen.has(m)) back("owners", "error", "Two owners point at each other. Pick one of them as the person to keep.");
      seen.add(m);
      m = same.get(m)!;
    }
    return m;
  };
  const groups = new Map<string, string[]>();
  for (const from of same.keys()) {
    const into = root(from);
    groups.set(into, [...(groups.get(into) ?? []), from]);
  }
  const existing = league().ownerMerges;
  const merges = [...groups].map(([into, from]) => {
    const had = existing.find((m) => m.into === into);
    return { into, from: [...new Set([...(had?.from ?? []), ...from])], ...(names[into] ? { name: names[into] } : {}), note: `League setup, ${new Date().toISOString().slice(0, 10)}` };
  });
  await saveLeagueSetup(db, { ownerNames: names, ownerMerges: [...existing.filter((m) => !groups.has(m.into)), ...merges] }, me.username);
  const moved = await applyOwnerMerges(db, league().ownerMerges, me.username);
  const renamed = await applyOwnerNames(db, league().ownerNames, me.username);
  // A merged owner's trophies are counted again under one name.
  if (moved.length) await enqueue(db, "award-rules", { maxAttempts: 1 });
  revalidatePath("/", "layout");
  back("owners", "ok", `Saved: ${renamed} name${renamed === 1 ? "" : "s"} changed, ${moved.length} merge${moved.length === 1 ? "" : "s"} applied.`);
}

/** Runs the connection check again (e.g. after a new season starts on ESPN), with the saved cookies. */
export async function recheckAction() {
  const me = await requireAdmin("site-look");
  const db = await getDb();
  const id = league().espnLeagueId;
  if (!id) back("connect", "error", "Connect the league first.");
  let probe;
  try {
    probe = await probeLeague(id, espnAuth(), currentSeason());
  } catch (e) {
    back("connect", "error", (e as Error).message);
  }
  await saveProbe(db, probe, me.username);
  back("connect", "ok", `ESPN answered: ${probe.seasons.length} seasons, ${probe.teams} teams.`);
}
