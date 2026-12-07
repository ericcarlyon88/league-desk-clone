/**
 * Fills the ESPN extras added in migration 0011 (team-season espn_extras, draft picks' autodraft flag and bid) for
 * seasons imported before they existed, from the raw ESPN files already saved on disk. No ESPN calls. Runs at start;
 * each season is done once (recorded in site_settings) and a season whose raw file is missing is skipped.
 */
import { and, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { draftPicks, seasonTeams, seasons, siteSettings } from "@/db/schema";
import { parseSeason } from "@/lib/espn/normalize";
import { loadRaw } from "@/lib/espn/raw-store";

const KEY = "espn_extras_backfilled";

export async function backfillEspnExtras(db: Db): Promise<number[]> {
  const [row] = await db.select().from(siteSettings).where(eq(siteSettings.key, KEY));
  const done = new Set<number>((row?.value as number[] | undefined) ?? []);
  const years = (await db.select({ year: seasons.year }).from(seasons)).map((s) => s.year).filter((y) => !done.has(y));
  const filled: number[] = [];
  for (const year of years) {
    let parsed: ReturnType<typeof parseSeason>;
    try {
      parsed = parseSeason(await loadRaw(year, "season"));
    } catch {
      continue; // no raw file here (or an unreadable one): leave the season for a later import
    }
    for (const t of parsed.teams) {
      if (t.espnExtras) await db.update(seasonTeams).set({ espnExtras: t.espnExtras }).where(and(eq(seasonTeams.season, year), eq(seasonTeams.clubId, t.clubId)));
    }
    for (const p of parsed.draft) {
      if (p.autoDrafted || p.bidAmount) await db.update(draftPicks).set({ autoDrafted: p.autoDrafted, bidAmount: p.bidAmount }).where(and(eq(draftPicks.season, year), eq(draftPicks.overallPick, p.overallPick)));
    }
    filled.push(year);
    done.add(year);
  }
  if (filled.length) {
    const value = [...done].sort((a, b) => a - b);
    await db.insert(siteSettings).values({ key: KEY, value, updatedBy: "backfill" }).onConflictDoUpdate({ target: siteSettings.key, set: { value, updatedAt: new Date(), updatedBy: "backfill" } });
  }
  return filled;
}
