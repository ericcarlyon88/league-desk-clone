/**
 * Team-weeks whose player lines don't add up to the score (pre-2018 ESPN history drops players who later left a team).
 *
 *   npm run gaps                 CSV of every gap
 *   npm run gaps -- --checklist  writes data/manual/lineup-checklist.md (readable, with ESPN links and the likely
 *                                missing slot) and data/manual/lineup-fill.csv (fill-in sheet to return)
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { and, eq, or } from "drizzle-orm";
import { espnLeagueId, league } from "../src/config/league";
import { loadLeagueSetup } from "../src/lib/league-setup";
import { openDb } from "../src/db/client";
import { lineupEntries, matchups, owners, players, seasons, seasonTeams } from "../src/db/schema";
import { formatCenti } from "../src/lib/points";

try {
  process.loadEnvFile(".env");
} catch {
  // no .env
}

const SLOT_NAME: Record<string, string> = { "0": "QB", "2": "RB", "3": "RB/WR", "4": "WR", "5": "WR/TE", "6": "TE", "7": "OP", "16": "D/ST", "17": "K", "23": "FLEX" };
const SLOT_FITS: Record<string, string[]> = { "0": ["QB"], "2": ["RB"], "3": ["RB", "WR"], "4": ["WR"], "5": ["WR", "TE"], "6": ["TE"], "7": ["QB", "RB", "WR", "TE"], "16": ["D/ST"], "17": ["K"], "23": ["RB", "WR", "TE"] };

/** Which starting slots the listed players can't fill: the likely place of the missing player. */
export function unfilledSlots(positions: (string | null)[], slotCounts: Record<string, number>): string[] {
  const left = [...positions];
  const slots = Object.entries(slotCounts)
    .filter(([id, n]) => n > 0 && SLOT_FITS[id])
    .flatMap(([id, n]) => Array.from({ length: n }, () => id))
    .sort((a, b) => SLOT_FITS[a]!.length - SLOT_FITS[b]!.length);
  const open: string[] = [];
  for (const id of slots) {
    const i = left.findIndex((p) => p !== null && SLOT_FITS[id]!.includes(p));
    if (i >= 0) left.splice(i, 1);
    else open.push(SLOT_NAME[id]!);
  }
  return open;
}

const checklist = process.argv.includes("--checklist");
const { db, close } = await openDb();
await loadLeagueSetup(db); // League setup values saved in the browser (names, ESPN league, cookies)
const cfg = league();
const leagueId = espnLeagueId();

type Row = {
  season: number; week: number; clubId: number; team: string; owner: string; opponent: string;
  scoreCenti: number; foundCenti: number; listed: string; slots: string[]; url: string;
};
const rows: Row[] = [];
const gaps = await db.select().from(matchups).where(or(eq(matchups.homeLineupComplete, false), eq(matchups.awayLineupComplete, false)));
const slotCache = new Map<number, Record<string, number>>();
const teamCache = new Map<string, { team: string; owner: string }>();
async function teamOf(season: number, clubId: number) {
  const key = `${season}:${clubId}`;
  if (!teamCache.has(key)) {
    const [t] = await db
      .select({ team: seasonTeams.name, owner: owners.displayName })
      .from(seasonTeams)
      .leftJoin(owners, eq(owners.id, seasonTeams.ownerId))
      .where(and(eq(seasonTeams.season, season), eq(seasonTeams.clubId, clubId)));
    teamCache.set(key, { team: t?.team ?? `Club ${clubId}`, owner: t?.owner ?? "unknown owner" });
  }
  return teamCache.get(key)!;
}

for (const m of gaps.sort((a, b) => a.season - b.season || a.matchupPeriod - b.matchupPeriod)) {
  if (!slotCache.has(m.season)) {
    const [s] = await db.select({ settings: seasons.settings }).from(seasons).where(eq(seasons.year, m.season));
    const counts = (s?.settings as { rosterSettings?: { lineupSlotCounts?: Record<string, number> } })?.rosterSettings?.lineupSlotCounts ?? {};
    slotCache.set(m.season, counts);
  }
  for (const [clubId, otherId, score, complete] of [
    [m.homeClubId, m.awayClubId, m.homePointsCenti, m.homeLineupComplete],
    [m.awayClubId, m.homeClubId, m.awayPointsCenti, m.awayLineupComplete],
  ] as const) {
    if (complete !== false || clubId === null) continue;
    const lines = await db
      .select({ name: players.fullName, pos: players.position, pts: lineupEntries.pointsCenti })
      .from(lineupEntries)
      .innerJoin(players, eq(players.id, lineupEntries.playerId))
      .where(and(eq(lineupEntries.season, m.season), eq(lineupEntries.scoringPeriod, m.matchupPeriod), eq(lineupEntries.clubId, clubId), eq(lineupEntries.started, true)));
    const t = await teamOf(m.season, clubId);
    const o = otherId === null ? { team: "bye" } : await teamOf(m.season, otherId);
    rows.push({
      season: m.season, week: m.matchupPeriod, clubId, team: t.team, owner: t.owner, opponent: o.team,
      scoreCenti: score, foundCenti: lines.reduce((a, l) => a + l.pts, 0),
      listed: lines.map((l) => `${l.name} (${l.pos ?? "?"}) ${formatCenti(l.pts)}`).join(", "),
      slots: unfilledSlots(lines.map((l) => l.pos), slotCache.get(m.season)!),
      url: `https://fantasy.espn.com/football/boxscore?leagueId=${leagueId}&matchupPeriodId=${m.matchupPeriod}&scoringPeriodId=${m.matchupPeriod}&seasonId=${m.season}&teamId=${clubId}`,
    });
  }
}
await close();

const csv = (v: string | number) => `"${String(v).replaceAll('"', '""')}"`;
if (!checklist) {
  console.log("season,week,club_id,team,owner,espn_score,players_total,missing_points,likely_missing_slot,players_listed,espn_box_score");
  for (const r of rows) {
    console.log([r.season, r.week, r.clubId, csv(r.team), csv(r.owner), formatCenti(r.scoreCenti), formatCenti(r.foundCenti),
      formatCenti(r.scoreCenti - r.foundCenti), csv(r.slots.join(" or ")), csv(r.listed), r.url].join(","));
  }
} else {
  mkdirSync("data/manual", { recursive: true });
  const md: string[] = [
    `# Lineups to check by hand (${rows.length} team-weeks)`,
    "",
    "ESPN's history for these weeks is missing one or more starters, so the players listed add up to less than the team's real score. Scores, records and standings are already correct; only the player lines are incomplete.",
    "",
    "For each row:",
    "1. Open the box score link (sign in to ESPN first). If it shows the full lineup, find the starter(s) not listed here.",
    "2. Add one line per missing player to `data/manual/lineup-fill.csv`: player name, position, points.",
    "3. The missing points must add up exactly to the \"Missing\" figure, or the fix is rejected.",
    "4. If ESPN's page shows the same gap, write `not on ESPN` in the notes column and move on.",
    "",
    "\"Likely missing\" is the starting slot that none of the listed players can fill.",
    "",
  ];
  let season = 0;
  for (const r of rows) {
    if (r.season !== season) {
      season = r.season;
      md.push(`## ${season}`, "", "| Week | Team (owner) | Opponent | Score | Found | Missing | Likely missing | Players listed | ESPN |", "|---|---|---|---|---|---|---|---|---|");
    }
    md.push(`| ${r.week} | ${r.team} (${r.owner}) | ${r.opponent} | ${formatCenti(r.scoreCenti)} | ${formatCenti(r.foundCenti)} | **${formatCenti(r.scoreCenti - r.foundCenti)}** | ${r.slots.join(" or ") || "unclear"} | ${r.listed} | [box score](${r.url}) |`);
    if (rows[rows.indexOf(r) + 1]?.season !== season) md.push("");
  }
  writeFileSync("data/manual/lineup-checklist.md", md.join("\n") + "\n");
  const fill = ["season,week,club_id,team,missing_points,player_name,position,points,notes"];
  for (const r of rows) fill.push([r.season, r.week, r.clubId, csv(r.team), formatCenti(r.scoreCenti - r.foundCenti), "", r.slots[0] ?? "", "", ""].join(","));
  writeFileSync("data/manual/lineup-fill.csv", fill.join("\n") + "\n");
  console.log(`Wrote data/manual/lineup-checklist.md and data/manual/lineup-fill.csv (${rows.length} team-weeks).`);
}
