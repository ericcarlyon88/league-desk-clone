/**
 * Lists every team-week whose player lines don't add up to the score (pre-2018 ESPN history gaps), as CSV.
 *   npm run gaps > lineup-gaps.csv
 * Columns: season, week, club_id, team, espn_score, players_total, missing_points, players_listed
 */
import { and, eq, or } from "drizzle-orm";
import { openDb } from "../src/db/client";
import { lineupEntries, matchups, players, seasonTeams } from "../src/db/schema";
import { formatCenti } from "../src/lib/points";

try {
  process.loadEnvFile(".env");
} catch {
  // no .env
}
const { db, close } = await openDb();
const gaps = await db
  .select()
  .from(matchups)
  .where(or(eq(matchups.homeLineupComplete, false), eq(matchups.awayLineupComplete, false)));
const csv = (v: string | number) => `"${String(v).replaceAll('"', '""')}"`;
console.log("season,week,club_id,team,espn_score,players_total,missing_points,players_listed");
for (const m of gaps.sort((a, b) => a.season - b.season || a.matchupPeriod - b.matchupPeriod)) {
  for (const [clubId, score, complete] of [
    [m.homeClubId, m.homePointsCenti, m.homeLineupComplete],
    [m.awayClubId, m.awayPointsCenti, m.awayLineupComplete],
  ] as const) {
    if (complete !== false || clubId === null) continue;
    const lines = await db
      .select({ name: players.fullName, pts: lineupEntries.pointsCenti })
      .from(lineupEntries)
      .innerJoin(players, eq(players.id, lineupEntries.playerId))
      .where(and(eq(lineupEntries.season, m.season), eq(lineupEntries.scoringPeriod, m.matchupPeriod), eq(lineupEntries.clubId, clubId), eq(lineupEntries.started, true)));
    const [team] = await db.select({ name: seasonTeams.name }).from(seasonTeams).where(and(eq(seasonTeams.season, m.season), eq(seasonTeams.clubId, clubId)));
    const total = lines.reduce((a, l) => a + l.pts, 0);
    console.log(
      [m.season, m.matchupPeriod, clubId, csv(team?.name ?? ""), formatCenti(score), formatCenti(total), formatCenti(score - total),
        csv(lines.map((l) => `${l.name} ${formatCenti(l.pts)}`).join("; "))].join(","),
    );
  }
}
await close();
