import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@/db/client";
import { draftValue } from "@/lib/analytics/draft";
import { lineupEfficiency } from "@/lib/analytics/lineup-efficiency";
import { seasonStats } from "@/lib/analytics/season";
import { SeasonNotVerified, lineupsOf, loadSeason, picksOf } from "@/lib/data/league";
import { formatCenti, formatMilli, formatRecord } from "@/lib/points";
import { TableWrap, Td, Th } from "@/components/table";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ year: string }> }) {
  return { title: `${(await params).year} season` };
}

export default async function SeasonPage({ params }: { params: Promise<{ year: string }> }) {
  const year = Number((await params).year);
  if (!Number.isInteger(year)) notFound();
  const db = await getDb();
  let data;
  try {
    data = await loadSeason(db, year);
  } catch (e) {
    if (e instanceof SeasonNotVerified) notFound();
    throw e;
  }
  const { season, teams, games, slotCounts } = data;
  const verification = season.verification as { decidedThrough?: number } | null;
  // Only weeks where every game is final count; for a live season that is the last completed week.
  const weeks = Math.min(season.regularSeasonWeeks ?? 0, verification?.decidedThrough ?? season.regularSeasonWeeks ?? 0);
  const stats = new Map(seasonStats(games, weeks).map((s) => [s.clubId, s]));
  const team = new Map(teams.map((t) => [t.clubId, t]));

  const coverage = season.lineupCoverage;
  const fullData = coverage === "full";
  const lineups = coverage === "none" ? [] : await lineupsOf(db, year);
  const benchLoss = new Map<number, { loss: number; actual: number; optimal: number }>();
  if (fullData) {
    for (const e of lineupEfficiency(lineups.filter((l) => l.scoringPeriod <= weeks), slotCounts)) {
      const b = benchLoss.get(e.clubId) ?? { loss: 0, actual: 0, optimal: 0 };
      b.loss += e.benchLossCenti;
      b.actual += e.actualCenti;
      b.optimal += e.optimalCenti;
      benchLoss.set(e.clubId, b);
    }
  }
  const incompleteClubs = new Set<number>();
  for (const g of games) {
    if (g.homeLineupComplete === false) incompleteClubs.add(g.homeClubId);
    if (g.awayLineupComplete === false && g.awayClubId !== null) incompleteClubs.add(g.awayClubId);
  }
  const picks = coverage === "none" ? [] : await picksOf(db, year);
  const values = draftValue(picks, lineups, weeks, incompleteClubs);
  const pickInfo = new Map(picks.map((p) => [p.overallPick, p]));
  const known = values.filter((v) => v.surplus !== null);
  const steals = [...known].sort((a, b) => b.surplus! - a.surplus!).slice(0, 5);
  const busts = [...known].filter((v) => v.round <= 3).sort((a, b) => a.surplus! - b.surplus!).slice(0, 5);

  const order = [...stats.values()].sort((a, b) => {
    const sa = team.get(a.clubId)?.playoffSeed ?? 99;
    const sb = team.get(b.clubId)?.playoffSeed ?? 99;
    return sa - sb || b.wins - a.wins || b.pointsForCenti - a.pointsForCenti;
  });
  const champ = team.get(season.championClubId ?? -1);

  return (
    <section className="space-y-8">
      <div>
        <Link href="/seasons" className="text-sm text-white/60 hover:text-accent">All seasons</Link>
        <h1 className="font-display text-4xl font-bold uppercase">{year} season</h1>
        <p className="mt-1 text-white/70">
          {season.status === "complete"
            ? champ
              ? `Champion: ${champ.name}${champ.ownerName ? ` (${champ.ownerName})` : ""}.`
              : "Complete."
            : `In progress, through week ${weeks}.`}{" "}
          Every number here is checked against ESPN.
        </p>
      </div>

      <div className="space-y-2">
        <h2 className="font-display text-2xl uppercase text-accent">Standings and luck</h2>
        <TableWrap>
          <thead className="text-white/60">
            <tr>
              <Th num>Seed</Th><Th>Team</Th><Th num>Record</Th><Th num>PF</Th><Th num>PA</Th>
              <Th num>All-play</Th><Th num>Exp. wins</Th><Th num>Luck</Th><Th num>Avg</Th><Th num>High</Th><Th num>Low</Th><Th num>Swing</Th>
              {fullData && <Th num>Bench pts lost</Th>}
            </tr>
          </thead>
          <tbody>
            {order.map((s) => {
              const t = team.get(s.clubId);
              const b = benchLoss.get(s.clubId);
              return (
                <tr key={s.clubId} className="border-t border-white/10">
                  <Td num>{t?.playoffSeed ?? ""}</Td>
                  <Td strong>
                    {t?.ownerId ? <Link className="hover:text-accent" href={`/owners/${t.ownerId}`}>{t.name}</Link> : t?.name}
                    {t?.ownerName && <span className="block text-xs font-normal text-white/50">{t.ownerName}</span>}
                  </Td>
                  <Td num>{formatRecord(s.wins, s.losses, s.ties)}</Td>
                  <Td num>{formatCenti(s.pointsForCenti)}</Td>
                  <Td num>{formatCenti(s.pointsAgainstCenti)}</Td>
                  <Td num>{formatRecord(s.allPlayWins, s.allPlayLosses, s.allPlayTies)}</Td>
                  <Td num>{formatMilli(s.expectedWinsMilli)}</Td>
                  <Td num>{formatMilli(s.luckMilli, true)}</Td>
                  <Td num>{formatCenti(s.meanCenti)}</Td>
                  <Td num>{formatCenti(s.highCenti)}</Td>
                  <Td num>{formatCenti(s.lowCenti)}</Td>
                  <Td num>{formatCenti(s.stdevCenti)}</Td>
                  {fullData && <Td num>{b ? formatCenti(b.loss) : ""}</Td>}
                </tr>
              );
            })}
          </tbody>
        </TableWrap>
        <p className="text-xs text-white/50">
          All-play: the record if every team played every other team each week. Exp. wins: wins an average schedule would
          give. Luck: actual wins minus expected. Swing: how much weekly scores vary (standard deviation).
          {fullData && " Bench pts lost: points the best possible lineup would have added."}
          {coverage === "partial" && " ESPN's history is missing some players this season, so player-based stats are only shown where a team's lineups are complete."}
          {coverage === "none" && " ESPN has no player data for this season."}
        </p>
      </div>

      {known.length > 0 && (
        <div className="grid gap-8 md:grid-cols-2">
          {[["Draft steals", steals], ["Early-round busts", busts]].map(([title, list]) => (
            <div key={title as string} className="space-y-2">
              <h2 className="font-display text-2xl uppercase text-accent">{title as string}</h2>
              <TableWrap>
                <thead className="text-white/60"><tr><Th num>Pick</Th><Th>Player</Th><Th>Team</Th><Th num>Started pts</Th></tr></thead>
                <tbody>
                  {(list as typeof known).map((v) => (
                    <tr key={v.overallPick} className="border-t border-white/10">
                      <Td num>{v.overallPick}</Td>
                      <Td>{pickInfo.get(v.overallPick)?.playerName}</Td>
                      <Td>{team.get(v.clubId)?.name}</Td>
                      <Td num>{formatCenti(v.startedPointsCenti!)}</Td>
                    </tr>
                  ))}
                </tbody>
              </TableWrap>
            </div>
          ))}
          <p className="text-xs text-white/50 md:col-span-2">Started pts: regular-season points the player scored in the drafting team's starting lineup.</p>
        </div>
      )}
    </section>
  );
}
