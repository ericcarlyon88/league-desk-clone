/**
 * Imports one ESPN season into the database, then verifies it. A season is marked verified only when every
 * check passes; otherwise the problems are stored and the site treats the season as unverified.
 */
import { eq, inArray, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import {
  clubs,
  divisions,
  draftPicks,
  lineupEntries,
  manualLineupFills,
  matchups,
  owners,
  players,
  rawImports,
  seasons,
  seasonTeams,
  transactions,
} from "@/db/schema";
import { parseLineups, parseSeason, type LineupRow, type PlayerRow, type RosterSeen } from "@/lib/espn/normalize";
import { checkSide } from "@/lib/import/manual-lineups";
import { explainGap, scoringItemsOf, type SideTally, type StatChange } from "@/lib/import/stat-corrections";
import { checkTransactions, mergeTrades, missingTradeIds, parseTransactionCounters, parseTransactions, tradeMarkers, type TxCheck, type TxRow } from "@/lib/espn/transactions";
import { PLACEHOLDER_SQL } from "@/lib/import/player-names";
import { verifyLineups } from "@/lib/verify/lineups";
import { inferTrades, replayRosters, rosterCheck, type RosterSnapshot } from "@/lib/verify/roster-moves";
import { verifySeason, type Problem } from "@/lib/verify/season";
import { league } from "@/config/league";
import { canonicalMember, ownerIdFor, type OwnerMerge } from "@/lib/import/owner-merges";

/** Where raw ESPN data comes from: live (fetch + save) or a replay of saved files. */
export type SeasonSource = {
  season(year: number): Promise<{ json: unknown; saved?: { path: string; sha256: string } }>;
  period(year: number, scoringPeriod: number): Promise<{ json: unknown; saved?: { path: string; sha256: string } }>;
  /** Adds, drops and trades for one scoring period; null when ESPN (or the saved files) has none. */
  transactions?(year: number, scoringPeriod: number): Promise<{ json: unknown; saved?: { path: string; sha256: string } } | null>;
  /** Transactions by id: the trade proposals that item-less accepted trades point to. null when unavailable. */
  transactionsById?(year: number, ids: string[]): Promise<{ json: unknown; saved?: { path: string; sha256: string } } | null>;
};

export const SEASON_VIEWS = "view=mTeam&view=mSettings&view=mStandings&view=mMatchupScore&view=mDraftDetail&view=mStatus";
export const PERIOD_VIEWS = (p: number) => `view=mMatchup&view=mMatchupScore&scoringPeriodId=${p}`;

export type ImportResult = {
  season: number;
  verified: boolean;
  /** Set when keepVerified left the last verified import in place (its time); nothing was written. */
  kept?: Date;
  status: "in_progress" | "complete";
  lineupCoverage: "full" | "starters" | "partial" | "none";
  /** Known ESPN gaps that don't block verification (pre-2018 sides missing a player). */
  notes: Problem[];
  /** Stat corrections ESPN made after a game, proven against its game-day stat tally (stored on the matchup rows). */
  statCorrections: StatCorrection[];
  counts: { teams: number; matchups: number; lineups: number; picks: number; manualLineups: number; transactions: number };
  /** Imported moves against ESPN's per-team counters; the site shows a season's moves only when they match. */
  transactions: TxCheck;
  problems: Problem[];
};

/** matchupPeriods from ESPN settings: {"1":[1], …, "15":[15,16]}. Falls back to one week per period. */
export function periodMap(settings: unknown): (mp: number) => number[] {
  const map = (settings as { scheduleSettings?: { matchupPeriods?: Record<string, number[]> } })?.scheduleSettings?.matchupPeriods;
  return (mp) => map?.[String(mp)] ?? [mp];
}

function chunks<T>(rows: T[], size = 500): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < rows.length; i += size) out.push(rows.slice(i, i + size));
  return out;
}

export type StatCorrection = { matchupPeriod: number; clubId: number; correctionCenti: number; changes: StatChange[] };

export type ImportOptions = {
  /** Refreshes: if the new data fails verification, keep the season's last verified rows instead of replacing them. */
  keepVerified?: boolean;
  /** People with more than one ESPN account (default: the league file). */
  ownerMerges?: OwnerMerge[];
  /** Display names by ESPN member id (default: the league file). */
  ownerNames?: Record<string, string>;
};

export async function importSeason(db: Db, source: SeasonSource, year: number, opts: ImportOptions = {}): Promise<ImportResult> {
  const seasonRaw = await source.season(year);
  const parsed = parseSeason(seasonRaw.json);
  if (parsed.seasonId !== null && parsed.seasonId !== year) {
    throw new Error(`Asked ESPN for ${year} but got ${parsed.seasonId}`);
  }
  const periodsOf = periodMap(parsed.settings);
  const regWeeks = parsed.shape.regularSeasonWeeks;
  if (!regWeeks) throw new Error(`${year}: ESPN settings have no regular-season length`);

  // Scoring periods to pull box scores for: every week up to the last one ESPN has scored.
  const maxMatchupPeriod = Math.max(0, ...parsed.matchups.map((m) => m.matchupPeriod));
  const allPeriods = [...new Set(Array.from({ length: maxMatchupPeriod }, (_, i) => periodsOf(i + 1)).flat())];
  const lastScored = parsed.shape.lastScoredWeek ?? parsed.shape.finalScoringPeriod ?? 0;
  const wanted = allPeriods.filter((p) => p <= lastScored).sort((a, b) => a - b);

  const lineups: (LineupRow & { manual?: boolean })[] = [];
  const rosters: RosterSeen[] = [];
  const tallies = new Map<string, SideTally>();
  const playerMap = new Map<number, PlayerRow>();
  const saved = seasonRaw.saved ? [{ view: "season", scoringPeriod: null as number | null, ...seasonRaw.saved }] : [];
  for (const p of wanted) {
    const res = await source.period(year, p);
    if (res.saved) saved.push({ view: "period", scoringPeriod: p, ...res.saved });
    const box = parseLineups(res.json, p, periodsOf);
    lineups.push(...box.lineups);
    rosters.push(...box.rosters);
    for (const t of box.tallies) tallies.set(`${t.scoringPeriod}:${t.clubId}`, t);
    for (const pl of box.players) playerMap.set(pl.id, pl);
  }
  const txById = new Map<string, TxRow>();
  const txRaws: unknown[] = [];
  if (source.transactions) {
    for (const p of wanted) {
      const res = await source.transactions(year, p);
      if (!res) continue;
      if (res.saved) saved.push({ view: "transactions", scoringPeriod: p, ...res.saved });
      txRaws.push(res.json);
    }
    // Trades whose players are only on a proposal no period file holds (2023): ask for those proposals by id.
    const missing = missingTradeIds(txRaws);
    if (missing.length && source.transactionsById) {
      const res = await source.transactionsById(year, missing);
      if (res) {
        if (res.saved) saved.push({ view: "transactions-by-id", scoringPeriod: null, ...res.saved });
        txRaws.push(res.json);
      }
    }
    for (const raw of txRaws) for (const t of parseTransactions(raw)) txById.set(t.id, t);
  }
  const matchupOfPeriod = new Map<number, number>();
  for (let m = 1; m <= maxMatchupPeriod; m++) for (const p of periodsOf(m)) matchupOfPeriod.set(p, m);
  const byTime = (a: TxRow, b: TxRow) => (a.processedAt?.getTime() ?? 0) - (b.processedAt?.getTime() ?? 0) || a.id.localeCompare(b.id);
  let txRows = mergeTrades([...txById.values()]).sort(byTime);
  // The proof: replaying every move from the draft must give ESPN's roster for every week (2018 on, full rosters).
  const onRoster = new Map<string, number[]>();
  for (const l of lineups) onRoster.set(`${l.clubId}:${l.scoringPeriod}`, [...(onRoster.get(`${l.clubId}:${l.scoringPeriod}`) ?? []), l.playerId]);
  const snaps: RosterSnapshot[] = rosters
    .filter((r) => r.source === "week")
    .map((r) => ({ clubId: r.clubId, scoringPeriod: r.scoringPeriod, players: onRoster.get(`${r.clubId}:${r.scoringPeriod}`) ?? [] }));
  let replay = txRows.length && snaps.length ? replayRosters(parsed.draft, snaps, txRows, 0) : null;
  let inferred: TxRow[] = [];
  if (replay?.mismatches.length) {
    inferred = inferTrades(replay, tradeMarkers(txRaws), year);
    if (inferred.length) {
      txRows = [...txRows, ...inferred].sort(byTime);
      replay = replayRosters(parsed.draft, snaps, txRows, 0);
    }
  }
  const counterCheck = checkTransactions(txRows, parseTransactionCounters(seasonRaw.json), (p) => matchupOfPeriod.get(p) ?? null);
  const txCheck = replay ? rosterCheck(counterCheck, replay, inferred) : counterCheck;
  for (const t of txRows) for (const i of t.items) {
    if (!playerMap.has(i.playerId)) playerMap.set(i.playerId, { id: i.playerId, fullName: `Player ${i.playerId}`, position: i.playerId <= -16000 ? "D/ST" : null });
  }
  for (const pick of parsed.draft) {
    if (!playerMap.has(pick.playerId)) playerMap.set(pick.playerId, { id: pick.playerId, fullName: `Player ${pick.playerId}`, position: null });
  }

  // The regular season is "verifiable" up to the last period where every game is decided.
  let decidedThrough = 0;
  for (let p = 1; p <= regWeeks; p++) {
    const games = parsed.matchups.filter((m) => m.matchupPeriod === p && m.awayClubId !== null);
    if (!games.length || games.some((g) => g.winner === "undecided")) break;
    decidedThrough = p;
  }
  // ESPN has no player data at all for some old seasons; then only the scores can be checked, and the site says so.
  let lineupCoverage: ImportResult["lineupCoverage"] = rosters.length === 0 ? "none" : lineups.some((l) => !l.started) ? "full" : "starters";

  const champion = parsed.matchups
    .filter((m) => m.playoffTier === "WINNERS_BRACKET" && m.winner !== "undecided")
    .sort((a, b) => b.matchupPeriod - a.matchupPeriod)[0];
  const finalPlayed =
    champion && champion.matchupPeriod === maxMatchupPeriod &&
    parsed.matchups
      .filter((m) => m.matchupPeriod === maxMatchupPeriod && m.awayClubId !== null)
      .every((m) => m.winner !== "undecided");
  const status: "complete" | "in_progress" = finalPlayed ? "complete" : "in_progress";

  const seasonCheck = verifySeason({
    season: year,
    regularSeasonWeeks: decidedThrough,
    teams: parsed.teams,
    matchups: parsed.matchups.filter((m) => m.matchupPeriod <= decidedThrough || m.isPlayoff),
  });
  // Hand-checked starters (manual_lineup_fills) for history that drops players. A side's fills are used only if
  // they close its gap exactly; otherwise the side stays incomplete and a note says why.
  const historicalSource = rosters.some((r) => r.source === "matchup");
  const fillNotes: Problem[] = [];
  let manualRows = 0;
  if (historicalSource) {
    const fills = (await db.select().from(manualLineupFills).where(eq(manualLineupFills.season, year))).filter(
      (f) => f.playerId !== null && f.playerName !== null && f.pointsCenti !== null,
    );
    const bySide = new Map<string, typeof fills>();
    for (const f of fills) bySide.set(`${f.scoringPeriod}:${f.clubId}`, [...(bySide.get(`${f.scoringPeriod}:${f.clubId}`) ?? []), f]);
    for (const [key, sideFills] of bySide) {
      const { scoringPeriod, clubId } = sideFills[0]!;
      const game = parsed.matchups.find(
        (m) => periodsOf(m.matchupPeriod).length === 1 && periodsOf(m.matchupPeriod)[0] === scoringPeriod && (m.homeClubId === clubId || m.awayClubId === clubId),
      );
      const espnLines = lineups.filter((l) => `${l.scoringPeriod}:${l.clubId}` === key);
      const clash = sideFills.find((f) => espnLines.some((l) => l.playerId === f.playerId));
      const check = !game
        ? { ok: false as const, reason: "no single-week game for this team that week" }
        : clash
          ? { ok: false as const, reason: `${clash.playerName} is already in ESPN's lineup` }
          : checkSide(
              game.homeClubId === clubId ? game.homePointsCenti : game.awayPointsCenti,
              espnLines.filter((l) => l.started).reduce((a, l) => a + l.pointsCenti, 0),
              sideFills.map((f) => ({ playerName: f.playerName!, pointsCenti: f.pointsCenti! })),
            );
      if (!check.ok) {
        fillNotes.push({ code: "manual-fill-rejected", clubId, matchupPeriod: game?.matchupPeriod ?? scoringPeriod, message: `Club ${clubId}, week ${scoringPeriod}: hand-filled lineup not used (${check.reason})` });
        continue;
      }
      for (const f of sideFills) {
        lineups.push({ scoringPeriod, clubId, playerId: f.playerId!, slot: "STARTER", started: true, pointsCenti: f.pointsCenti!, projectedCenti: null, manual: true });
        manualRows++;
      }
    }
  }
  // Stat corrections ESPN made after a game: a side whose starters no longer add up to its score is accepted only when
  // ESPN's game-day stat tally, scored with this season's rules, explains the difference to the hundredth.
  const scoring = scoringItemsOf(parsed.settings);
  const statCorrections: StatCorrection[] = [];
  const unexplained = new Map<string, string>();
  for (const m of parsed.matchups) {
    const weeks = periodsOf(m.matchupPeriod);
    if (m.winner === "undecided" || m.awayClubId === null || weeks.length !== 1 || weeks[0]! > lastScored) continue;
    for (const [clubId, score] of [[m.homeClubId, m.homePointsCenti], [m.awayClubId, m.awayPointsCenti]] as const) {
      const tally = tallies.get(`${weeks[0]}:${clubId}`);
      if (!tally) continue;
      const starters = lineups.filter((l) => l.scoringPeriod === weeks[0] && l.clubId === clubId && l.started).reduce((a, l) => a + l.pointsCenti, 0);
      if (starters === score) continue;
      const check = explainGap(score - starters, tally, scoring);
      if (check.ok) statCorrections.push({ matchupPeriod: m.matchupPeriod, clubId, correctionCenti: check.correctionCenti, changes: check.changes });
      else unexplained.set(`${m.matchupPeriod}:${clubId}`, check.reason);
    }
  }
  const correctionOf = new Map(statCorrections.map((c) => [`${c.matchupPeriod}:${c.clubId}`, c.correctionCenti]));
  const lineupProblems = (
    lineupCoverage === "none"
      ? []
      : verifyLineups(
          parsed.matchups.filter((m) => periodsOf(m.matchupPeriod).every((p) => p <= lastScored)),
          lineups,
          periodsOf,
          rosters,
          correctionOf,
        )
  ).map((p) => {
    const why = p.code === "lineup-sum" ? unexplained.get(`${p.matchupPeriod}:${p.clubId}`) : undefined;
    return why ? { ...p, message: `${p.message} (not an ESPN stat correction: ${why})` } : p;
  });
  // Pre-2018 history (matchup rosters) drops players who later left a team, so some sides come up short. Scores and
  // records are still checked; those sides are marked incomplete instead of failing the season. 2018 on, any
  // mismatch fails.
  const historical = historicalSource;
  const notes = historical ? [...lineupProblems, ...fillNotes] : [];
  const problems = [...seasonCheck.problems, ...(historical ? [] : lineupProblems)];
  if (historical && lineupProblems.length && lineupCoverage === "starters") lineupCoverage = "partial";
  const incomplete = new Set(lineupProblems.map((n) => `${n.matchupPeriod}:${n.clubId}`));
  const hasPlayers = lineupCoverage !== "none";
  const sideComplete = (period: number, clubId: number | null) =>
    !hasPlayers || clubId === null ? null : !incomplete.has(`${period}:${clubId}`);
  if (status === "complete" && decidedThrough !== regWeeks) {
    problems.push({ code: "regular-season-incomplete", message: `Season is over but only weeks 1-${decidedThrough} of ${regWeeks} are decided` });
  }
  const verified = problems.length === 0;
  const counts = {
    teams: parsed.teams.length,
    matchups: parsed.matchups.length,
    lineups: lineups.length,
    picks: parsed.draft.length,
    manualLineups: manualRows,
    transactions: txRows.length,
  };
  if (!verified && opts.keepVerified) {
    const [before] = await db.select({ verifiedAt: seasons.verifiedAt }).from(seasons).where(eq(seasons.year, year));
    if (before?.verifiedAt) {
      return { season: year, verified, kept: before.verifiedAt, status, lineupCoverage, notes, statCorrections, counts, problems, transactions: txCheck };
    }
  }
  const championClubId = finalPlayed && champion ? (champion.winner === "home" ? champion.homeClubId : champion.awayClubId) : null;

  await db.transaction(async (tx) => {
    // Owners by ESPN member id (stable across seasons and club names).
    for (const m of parsed.members) {
      await tx
        .insert(owners)
        .values({ espnMemberId: m.espnMemberId, displayName: m.displayName })
        .onConflictDoUpdate({ target: owners.espnMemberId, set: { displayName: m.displayName } });
    }
    const memberIds = parsed.members.map((m) => m.espnMemberId);
    const ownerRows = memberIds.length
      ? await tx.select({ id: owners.id, member: owners.espnMemberId }).from(owners).where(inArray(owners.espnMemberId, memberIds))
      : [];
    const ownerOf = new Map(ownerRows.map((o) => [o.member, o.id]));
    // One person, several ESPN accounts: file the team under the merged owner (leagues/<slug>.json ownerMerges).
    const merges = opts.ownerMerges ?? league().ownerMerges;
    for (const m of parsed.members) {
      const into = canonicalMember(m.espnMemberId, merges);
      const rule = merges.find((x) => x.into === into);
      if (into !== m.espnMemberId) ownerOf.set(m.espnMemberId, await ownerIdFor(tx, into, rule?.name ?? m.displayName));
      if (rule?.name) await tx.update(owners).set({ displayName: rule.name }).where(eq(owners.espnMemberId, into));
    }
    // Names fixed in the league file (ownerNames) win over ESPN's.
    for (const [member, name] of Object.entries(opts.ownerNames ?? league().ownerNames)) {
      await tx.update(owners).set({ displayName: name }).where(eq(owners.espnMemberId, member));
    }

    const clubIds = [...new Set([...parsed.teams.map((t) => t.clubId), ...parsed.matchups.flatMap((m) => [m.homeClubId, m.awayClubId ?? m.homeClubId])])];
    if (clubIds.length) await tx.insert(clubs).values(clubIds.map((id) => ({ id }))).onConflictDoNothing();

    for (const batch of chunks([...playerMap.values()])) {
      await tx
        .insert(players)
        .values(batch.map((p) => ({ ...p, lastSeason: year })))
        .onConflictDoUpdate({ target: players.id, set: {
            // A placeholder from ESPN's history ("Player 9588") never replaces a real name looked up earlier, and an
            // older season never replaces what a newer one set (a re-import of 2023 must not undo 2026's names).
            fullName: sql`case when excluded.full_name ~ ${PLACEHOLDER_SQL} then ${players.fullName}
              when ${players.fullName} !~ ${PLACEHOLDER_SQL} and coalesce(${players.lastSeason}, 0) > excluded.last_season then ${players.fullName}
              else excluded.full_name end`,
            position: sql`case when coalesce(${players.lastSeason}, 0) > excluded.last_season then coalesce(${players.position}, excluded.position)
              else coalesce(excluded.position, ${players.position}) end`,
            lastSeason: sql`greatest(coalesce(${players.lastSeason}, 0), excluded.last_season)`,
          } });
    }

    const seasonValues = {
      year,
      status,
      teamCount: parsed.shape.teamCount,
      regularSeasonWeeks: regWeeks,
      playoffTeams: parsed.shape.playoffTeams,
      lastScoredWeek: lastScored || null,
      lineupCoverage,
      championClubId,
      settings: parsed.settings,
      importedAt: new Date(),
      verifiedAt: verified ? new Date() : null,
      verification: { problems, notes, statCorrections, decidedThrough, transactions: txCheck, checkedAt: new Date().toISOString() },
    };
    await tx.insert(seasons).values(seasonValues).onConflictDoUpdate({ target: seasons.year, set: seasonValues });

    // Replace the season's rows wholesale so a re-import never leaves stale data behind.
    await tx.delete(lineupEntries).where(eq(lineupEntries.season, year));
    await tx.delete(matchups).where(eq(matchups.season, year));
    await tx.delete(draftPicks).where(eq(draftPicks.season, year));
    await tx.delete(transactions).where(eq(transactions.season, year));
    await tx.delete(seasonTeams).where(eq(seasonTeams.season, year));
    await tx.delete(divisions).where(eq(divisions.season, year));

    if (parsed.divisions.length) await tx.insert(divisions).values(parsed.divisions.map((d) => ({ season: year, ...d })));
    if (parsed.teams.length) {
      await tx.insert(seasonTeams).values(
        parsed.teams.map(({ ownerMemberId, ...t }) => ({
          season: year,
          ...t,
          ownerId: ownerMemberId ? (ownerOf.get(ownerMemberId) ?? null) : null,
        })),
      );
    }
    for (const batch of chunks(parsed.matchups)) {
      await tx.insert(matchups).values(
        batch.map((m) => ({
          season: year,
          ...m,
          homeLineupComplete: sideComplete(m.matchupPeriod, m.homeClubId),
          awayLineupComplete: sideComplete(m.matchupPeriod, m.awayClubId),
          homeStatCorrectionCenti: correctionOf.get(`${m.matchupPeriod}:${m.homeClubId}`) ?? null,
          awayStatCorrectionCenti: m.awayClubId === null ? null : (correctionOf.get(`${m.matchupPeriod}:${m.awayClubId}`) ?? null),
        })),
      );
    }
    const knownClubs = new Set(clubIds);
    for (const batch of chunks(txRows)) {
      await tx.insert(transactions).values(batch.map((t) => ({ season: year, ...t, clubId: t.clubId !== null && knownClubs.has(t.clubId) ? t.clubId : null })));
    }
    for (const batch of chunks(parsed.draft)) await tx.insert(draftPicks).values(batch.map((d) => ({ season: year, ...d })));
    for (const batch of chunks(lineups)) await tx.insert(lineupEntries).values(batch.map((l) => ({ season: year, ...l })));
    for (const s of saved) await tx.insert(rawImports).values({ season: year, view: s.view, scoringPeriod: s.scoringPeriod, sha256: s.sha256, path: s.path });
  });

  return {
    season: year,
    verified,
    status,
    lineupCoverage,
    notes,
    statCorrections,
    counts,
    transactions: txCheck,
    problems,
  };
}
