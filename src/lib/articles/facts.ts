/**
 * Fact packs: everything an article may say, built from verified data only. A week or season that can't be fully
 * verified (incomplete lineups, live data) gets no article. The writer may use these facts and nothing else; the fact check compares the article against the
 * same pack. Points are written exactly as the site shows them ("178.50"), so a correct number matches character
 * for character.
 */
import type { Db } from "@/db/client";
import { namedLineupsOf } from "@/lib/data/league";
import { getSeasonHonours } from "@/lib/hardware/honours-data";
import type { League } from "@/lib/site/model";
import { standings } from "@/lib/site/derive";
import { oddsAt } from "@/lib/site/odds";
import { seasonClinch, clinchLabel } from "@/lib/site/clinch";
import { powerRankings } from "@/lib/site/power";
import { pts, record } from "@/lib/site/format";
import { seasonStats } from "@/lib/analytics/season";

export const ARTICLE_TYPES = ["recap", "power-rankings", "waiver-wire", "playoff-picture", "preview", "playoff-preview", "championship", "season-review"] as const;
export type ArticleType = (typeof ARTICLE_TYPES)[number];

export type FactPack = {
  type: ArticleType;
  season: number;
  week: number;
  /** One line on what the article is for, given to the writer. */
  brief: string;
  facts: Record<string, unknown>;
};

const pct = (p: number) => (p >= 0.995 && p < 1 ? ">99%" : p > 0 && p < 0.005 ? "<1%" : `${Math.round(p * 100)}%`);

function team(L: League, season: number, clubId: number | null | undefined) {
  const t = L.team(season, clubId ?? -1);
  return { team: t?.name ?? "", owner: L.owner(t?.ownerId)?.name ?? t?.ownerName ?? "" };
}

function standingsFacts(L: League, season: number) {
  return standings(L, season).map((r) => ({ rank: r.rank, ...team(L, season, r.team.clubId), record: record(r.stats.wins, r.stats.losses, r.stats.ties), pointsFor: pts(r.stats.pointsForCenti) }));
}

/** Which week an article of this type is about right now, or null when there's nothing to write. */
export function weekFor(L: League, type: ArticleType): number | null {
  const s = L.current;
  if (!s) return null;
  switch (type) {
    case "recap":
      return s.decidedThrough >= 1 ? s.decidedThrough : null;
    case "power-rankings":
    case "playoff-picture":
      return s.standingsThrough >= 1 && s.standingsThrough <= s.regularWeeks ? s.standingsThrough : null;
    case "preview":
    case "waiver-wire":
      return s.complete ? null : s.decidedThrough + 1;
    case "playoff-preview":
      // Once, between the last regular-season week and the first playoff week.
      return !s.complete && s.decidedThrough === s.regularWeeks ? s.regularWeeks + 1 : null;
    case "championship":
      return s.complete ? finalWeek(L, s.year) : null;
    case "season-review":
      return null;
  }
}

/** The week of a season's championship game (the last week with a championship-bracket game), or null. */
function finalWeek(L: League, year: number): number | null {
  const ws = L.gamesOf(year).filter((g) => g.isPlayoff && (g.playoffTier === "WINNERS_BRACKET" || g.playoffTier === null) && g.awayClubId !== null).map((g) => g.matchupPeriod);
  return ws.length ? Math.max(...ws) : null;
}

const ORDINAL = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"];

/** Standings as they stood after `week` (regular season only): record, then points for. */
function standingsAsOf(L: League, year: number, week: number) {
  const st = seasonStats(L.gamesOf(year), Math.min(week, L.season(year)?.regularWeeks ?? week));
  return [...st]
    .sort((a, b) => b.wins + b.ties / 2 - (a.wins + a.ties / 2) || b.pointsForCenti - a.pointsForCenti)
    .map((x, i) => ({ place: i + 1, ...team(L, year, x.clubId), record: record(x.wins, x.losses, x.ties), pointsFor: pts(x.pointsForCenti) }));
}

/** A weekly recap for any verified week of any season, with the standings as they stood after that week. */
export async function recapFacts(db: Db, L: League, year: number, week: number): Promise<FactPack | null> {
  const s = L.season(year);
  if (!s) return null;
  const games = L.gamesOf(year).filter((g) => g.matchupPeriod === week && g.awayClubId !== null && !(g.homePointsCenti === 0 && g.awayPointsCenti === 0));
  if (!games.length) return null;
  const lines = s.lineupCoverage === "none" ? [] : await namedLineupsOf(db, year, week);
  const top = (club: number) => {
    const b = lines.filter((l) => l.clubId === club && l.started).sort((a, z) => z.pointsCenti - a.pointsCenti)[0];
    return b ? { player: b.name, position: b.position, points: pts(b.pointsCenti) } : null;
  };
  const honours = await getSeasonHonours(db);
  const star = honours.find((h) => h.year === year)?.players?.weekStars.find((x) => x.week === week);
  const scores = games.flatMap((g) => [{ club: g.homeClubId, p: g.homePointsCenti }, { club: g.awayClubId!, p: g.awayPointsCenti }]).sort((a, b) => b.p - a.p);
  const playoff = games[0]!.isPlayoff;
  return {
    type: "recap", season: year, week,
    brief: `A recap of week ${week} of the ${year} season: every game, the stars, and what it did to the ${playoff ? "playoff bracket" : "standings"}.`,
    facts: {
      season: year,
      week,
      playoffs: playoff,
      games: games.map((g) => {
        const home = { ...team(L, year, g.homeClubId), points: pts(g.homePointsCenti), topScorer: top(g.homeClubId) };
        const away = { ...team(L, year, g.awayClubId), points: pts(g.awayPointsCenti), topScorer: top(g.awayClubId!) };
        const homeWon = g.winner === "home";
        return { winner: homeWon ? home : away, loser: homeWon ? away : home, margin: pts(Math.abs(g.homePointsCenti - g.awayPointsCenti)), tiedOnPointsWonOnTiebreak: g.homePointsCenti === g.awayPointsCenti, playoffGame: g.isPlayoff, bracket: g.isPlayoff ? (g.playoffTier === "WINNERS_BRACKET" || g.playoffTier === null ? "championship bracket" : "consolation") : null };
      }),
      weekHigh: scores[0] ? { ...team(L, year, scores[0].club), points: pts(scores[0].p) } : null,
      weekLow: scores.length ? { ...team(L, year, scores[scores.length - 1]!.club), points: pts(scores[scores.length - 1]!.p) } : null,
      playerOfTheWeek: star ? { player: star.name, position: star.position, points: pts(star.pts), winsAdded: `+${star.wa.toFixed(2)}`, ...team(L, year, star.clubId) } : null,
      standingsAfterThisWeek: playoff ? null : standingsAsOf(L, year, week),
      playoffSpots: s.playoffTeams,
    },
  };
}

/** A look back at one finished season: champion, final, final places, the year's honours and its best game. */
export async function seasonReviewFacts(db: Db, L: League, year: number): Promise<FactPack | null> {
  const s = L.season(year);
  if (!s?.complete) return null;
  const teams = L.teamsOf(year);
  const stats = new Map(L.stats(year).map((x) => [x.clubId, x]));
  const champ = teams.find((t) => t.finalRank === 1);
  const final = L.gamesOf(year)
    .filter((g) => g.isPlayoff && (g.playoffTier === "WINNERS_BRACKET" || g.playoffTier === null) && g.awayClubId !== null && champ && (g.homeClubId === champ.clubId || g.awayClubId === champ.clubId))
    .sort((a, b) => b.matchupPeriod - a.matchupPeriod)[0];
  const honours = (await getSeasonHonours(db)).find((h) => h.year === year && h.final);
  const mvp = honours?.players?.mvp[0];
  const moty = honours?.moty[0];
  const high = L.gamesOf(year).filter((g) => g.awayClubId !== null).flatMap((g) => [{ club: g.homeClubId, p: g.homePointsCenti, w: g.matchupPeriod }, { club: g.awayClubId!, p: g.awayPointsCenti, w: g.matchupPeriod }]).sort((a, b) => b.p - a.p)[0];
  return {
    type: "season-review", season: year, week: 0,
    brief: `A look back at the ${year} season of the league: how the title was won, the season's story, its honours and its best moments. Past tense.`,
    facts: {
      season: year,
      teams: teams.length,
      champion: champ ? { ...team(L, year, champ.clubId), seed: champ.playoffSeed } : null,
      final: final && champ ? { champion: team(L, year, champ.clubId).team, championPoints: pts(final.homeClubId === champ.clubId ? final.homePointsCenti : final.awayPointsCenti), opponent: team(L, year, final.homeClubId === champ.clubId ? final.awayClubId : final.homeClubId).team, opponentPoints: pts(final.homeClubId === champ.clubId ? final.awayPointsCenti : final.homePointsCenti) } : null,
      finalPlaces: [...teams]
        .filter((t) => t.finalRank != null)
        .sort((a, b) => a.finalRank! - b.finalRank!)
        .map((t) => {
          const x = stats.get(t.clubId);
          return { finish: t.finalRank, ...team(L, year, t.clubId), seed: t.playoffSeed, regularSeasonRecord: x ? record(x.wins, x.losses, x.ties) : null, pointsFor: x ? pts(x.pointsForCenti) : null };
        }),
      lastPlace: "The team that finished last takes the Sacko.",
      seasonMvp: mvp ? { player: mvp.name, position: mvp.position, winsAdded: `+${mvp.wa.toFixed(2)}`, points: pts(mvp.pts), ...team(L, year, mvp.mvpClubId) } : null,
      managerOfTheYear: moty ? { ...team(L, year, moty.clubId), record: record(moty.wins, moty.losses, moty.ties) } : null,
      allLeagueFirstTeam: (honours?.players?.picks ?? []).filter((p) => p.team === 1).map((p) => ({ spot: p.slot, player: p.player.name, owner: team(L, year, p.player.clubId).owner })),
      highestScore: high ? { ...team(L, year, high.club), points: pts(high.p), week: high.w } : null,
    },
  };
}

export async function buildFacts(db: Db, L: League, type: ArticleType): Promise<FactPack | null> {
  const s = L.current;
  const week = weekFor(L, type);
  if (!s || week == null) return null;
  const year = s.year;

  // Every type, the recap included, goes through factsFor so a week with an incomplete lineup gets no article.
  return factsFor(db, L, type, year, week);
}

/** Article types that can't be checked: the waiver wire is built on ESPN's live free agents and projections. */
export const UNVERIFIED_TYPES = new Set<ArticleType>(["waiver-wire"]);

/** Seasons whose every game has complete lineups (bench included): the only ones a Season in Review may cover. */
export function seasonFullyVerified(L: League, year: number): boolean {
  const s = L.season(year);
  if (!s || s.lineupCoverage !== "full") return false;
  return L.gamesOf(year).every((g) => g.awayClubId === null || (g.homeLineupComplete !== false && g.awayLineupComplete !== false));
}

/** A week whose games all have complete lineups. */
function weekVerified(L: League, year: number, week: number): boolean {
  const s = L.season(year);
  if (!s || s.lineupCoverage === "none" || week > s.decidedThrough) return false;
  return L.gamesOf(year).filter((g) => g.matchupPeriod === week && g.awayClubId !== null).every((g) => g.homeLineupComplete !== false && g.awayLineupComplete !== false);
}

/**
 * The fact pack for one article of the current season about `week`, built from the data as it stood then.
 * Returns null when the article can't be written from fully verified data.
 */
export async function factsFor(db: Db, L: League, type: ArticleType, year: number, week: number): Promise<FactPack | null> {
  const s = L.season(year);
  if (!s || UNVERIFIED_TYPES.has(type)) return null;
  if (type === "season-review") return seasonFullyVerified(L, year) ? seasonReviewFacts(db, L, year) : null;
  if (type === "recap") return weekVerified(L, year, week) ? recapFacts(db, L, year, week) : null;

  if (type === "power-rankings") {
    if (week > s.regularWeeks || !weekVerified(L, year, week)) return null;
    const rows = powerRankings(L.gamesOf(year), week);
    return {
      type, season: year, week,
      brief: `Power Rankings after week ${week}: rank every team from first to last, with a short paragraph each on why it sits there.`,
      facts: {
        season: year,
        week,
        formula: "Power score out of 100: 40% all-play win %, 25% points a game over the last 3 weeks, 20% points a game all season, 15% record.",
        rankings: rows.map((r) => ({
          rank: r.rank,
          ...team(L, year, r.clubId),
          powerScore: r.score.toFixed(1),
          movement: r.move == null ? "new" : r.move > 0 ? `up ${r.move}` : r.move < 0 ? `down ${-r.move}` : "no change",
          record: record(r.wins, r.losses, r.ties),
          allPlayWinPct: `${(r.values.allPlay * 100).toFixed(1)}%`,
          pointsPerGameLast3: r.values.form.toFixed(2),
          pointsPerGame: r.values.ppg.toFixed(2),
          ranks: { allPlay: r.ranks.allPlay, last3Weeks: r.ranks.form, pointsPerGame: r.ranks.ppg, record: r.ranks.record },
          why: r.why,
        })),
      },
    };
  }

  if (type === "playoff-picture") {
    if (!weekVerified(L, year, week)) return null;
    const at = oddsAt(L, week);
    if (!at) return null;
    const by = new Map(at.odds.map((o) => [o.clubId, o]));
    const next = week + 1;
    // Clinched and eliminated are only known for the latest week.
    const clinch = week === s.standingsThrough ? seasonClinch(L) : null;
    return {
      type, season: year, week,
      brief: `The playoff picture after week ${week}: who is in, who is out, who is on the bubble, and the games that decide it.`,
      facts: {
        season: year,
        week,
        playoffSpots: s.playoffTeams,
        regularSeasonWeeksLeft: s.regularWeeks - week,
        teams: standingsAsOf(L, year, week).map((r) => {
          const club = L.teamsOf(year).find((t) => t.name === r.team)?.clubId ?? -1;
          const o = by.get(club);
          return { ...r, playoffChance: o ? pct(o.playoffs) : null, byeChance: o ? pct(o.bye) : null, titleChance: o ? pct(o.title) : null, status: clinch ? (clinchLabel(clinch.get(club))?.text ?? null) : null };
        }),
        keyGamesNextWeek: at.keys.filter((k) => k.week === next && k.level).map((k) => ({ week: k.week, home: team(L, year, k.homeClubId), away: team(L, year, k.awayClubId), swingPoints: Math.round(k.swing * 100) })),
        note: "Chances come from 20,000 simulated finishes; they are estimates, not promises.",
      },
    };
  }

  if (type === "playoff-preview") return playoffPreviewFacts(L, year);
  if (type === "championship") return championshipFacts(L, year);

  // preview: the matchups of `week`, with everything as it stood after the week before.
  const before = week - 1;
  if (before < 1 || !weekVerified(L, year, before)) return null;
  const games = [...L.gamesOf(year), ...L.schedule.filter((g) => g.season === year)].filter((g) => g.matchupPeriod === week && g.awayClubId !== null && !g.isPlayoff);
  const seen = new Set<string>();
  const uniq = games.filter((g) => {
    const k = `${g.homeClubId}:${g.awayClubId}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  if (!uniq.length) return null;
  const power = new Map(powerRankings(L.gamesOf(year), before).map((r) => [r.clubId, r.rank]));
  const at = oddsAt(L, before);
  const by = new Map((at?.odds ?? []).map((o) => [o.clubId, o]));
  const keys = new Map((at?.keys ?? []).filter((k) => k.week === week).map((k) => [`${k.homeClubId}:${k.awayClubId}`, k]));
  const rows = new Map(standingsAsOf(L, year, before).map((r) => [r.team, r]));
  const side = (club: number) => {
    const t = team(L, year, club);
    const r = rows.get(t.team);
    return { ...t, record: r?.record ?? "", place: r?.place ?? null, powerRank: power.get(club) ?? null, playoffChance: by.get(club) ? pct(by.get(club)!.playoffs) : null };
  };
  return {
    type, season: year, week,
    brief: `A preview of week ${week}: every matchup, what is at stake, and the game to watch. Written before the games, so never say who won.`,
    facts: {
      season: year,
      week,
      matchups: uniq.map((g) => {
        const k = keys.get(`${g.homeClubId}:${g.awayClubId}`);
        return { home: side(g.homeClubId), away: side(g.awayClubId!), keyGame: k?.level ? { label: k.level === "key" ? "Key playoff game" : "Game to watch", swingPoints: Math.round(k.swing * 100) } : null };
      }),
    },
  };
}

/**
 * The playoff preview: the bracket as ESPN set it after the regular season, every seed with its season, the byes, and
 * the first-round games. Only once ESPN has made the playoff games, and only if every regular-season week is verified.
 */
export function playoffPreviewFacts(L: League, year: number): FactPack | null {
  const s = L.season(year);
  if (!s || s.decidedThrough < s.regularWeeks) return null;
  for (let w = 1; w <= s.regularWeeks; w++) if (!weekVerified(L, year, w)) return null;
  const week = s.regularWeeks + 1;
  const isWinners = (g: { isPlayoff: boolean; playoffTier: string | null }) => g.isPlayoff && (g.playoffTier === "WINNERS_BRACKET" || g.playoffTier === null);
  const seen = new Set<string>();
  const games = [...L.gamesOf(year), ...L.schedule.filter((g) => g.season === year)]
    .filter((g) => g.matchupPeriod === week && g.awayClubId !== null && isWinners(g))
    .filter((g) => {
      const k = `${g.homeClubId}:${g.awayClubId}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  if (!games.length) return null;
  const st = new Map(L.stats(year).map((x) => [x.clubId, x]));
  const power = new Map(powerRankings(L.gamesOf(year), s.regularWeeks).map((r) => [r.clubId, r.rank]));
  const seeded = L.teamsOf(year).filter((t) => t.playoffSeed != null && t.playoffSeed <= s.playoffTeams).sort((a, b) => a.playoffSeed! - b.playoffSeed!);
  if (!seeded.length) return null;
  const side = (club: number) => {
    const t = L.teamsOf(year).find((x) => x.clubId === club);
    const x = st.get(club);
    return { ...team(L, year, club), seed: t?.playoffSeed ?? null, record: x ? record(x.wins, x.losses, x.ties) : "", pointsFor: x ? pts(x.pointsForCenti) : "", powerRank: power.get(club) ?? null };
  };
  const playing = new Set(games.flatMap((g) => [g.homeClubId, g.awayClubId!]));
  const at = oddsAt(L, s.regularWeeks);
  const by = new Map((at?.odds ?? []).map((o) => [o.clubId, o]));
  return {
    type: "playoff-preview", season: year, week,
    brief: `A preview of the ${year} playoffs: the bracket, every seed and how it got there, the teams with a bye, and the first-round games. Written before the games, so never say who won.`,
    facts: {
      season: year,
      playoffWeek: week,
      playoffTeams: s.playoffTeams,
      seeds: seeded.map((t) => ({ ...side(t.clubId), firstRound: playing.has(t.clubId) ? "plays" : "bye", titleChance: by.get(t.clubId) ? pct(by.get(t.clubId)!.title) : null })),
      firstRoundGames: games.map((g) => ({ higherSeed: side((L.teamsOf(year).find((t) => t.clubId === g.homeClubId)?.playoffSeed ?? 99) <= (L.teamsOf(year).find((t) => t.clubId === g.awayClubId)?.playoffSeed ?? 99) ? g.homeClubId : g.awayClubId!), lowerSeed: side((L.teamsOf(year).find((t) => t.clubId === g.homeClubId)?.playoffSeed ?? 99) <= (L.teamsOf(year).find((t) => t.clubId === g.awayClubId)?.playoffSeed ?? 99) ? g.awayClubId! : g.homeClubId) })),
      missedThePlayoffs: L.teamsOf(year).filter((t) => !seeded.includes(t)).map((t) => side(t.clubId)).map(({ team: tm, owner, record: r }) => ({ team: tm, owner, record: r })),
      note: "Title chances come from 20,000 simulated finishes; they are estimates, not promises.",
    },
  };
}

/**
 * The championship recap: the final, the champion's road through the bracket, and the name going on the trophy.
 * Only when every championship-bracket game has complete lineups.
 */
export function championshipFacts(L: League, year: number): FactPack | null {
  const s = L.season(year);
  const fw = finalWeek(L, year);
  if (!s?.complete || fw == null) return null;
  const champ = L.teamsOf(year).find((t) => t.finalRank === 1);
  const runner = L.teamsOf(year).find((t) => t.finalRank === 2);
  if (!champ) return null;
  const bracket = L.gamesOf(year).filter((g) => g.isPlayoff && (g.playoffTier === "WINNERS_BRACKET" || g.playoffTier === null) && g.awayClubId !== null);
  if (bracket.some((g) => g.homeLineupComplete === false || g.awayLineupComplete === false)) return null;
  const mine = bracket.filter((g) => g.homeClubId === champ.clubId || g.awayClubId === champ.clubId).sort((a, b) => a.matchupPeriod - b.matchupPeriod);
  const final = mine[mine.length - 1];
  if (!final || final.matchupPeriod !== fw) return null;
  const game = (g: (typeof mine)[number]) => {
    const home = g.homeClubId === champ.clubId;
    return { week: g.matchupPeriod, opponent: team(L, year, home ? g.awayClubId : g.homeClubId), championPoints: pts(home ? g.homePointsCenti : g.awayPointsCenti), opponentPoints: pts(home ? g.awayPointsCenti : g.homePointsCenti), margin: pts(Math.abs(g.homePointsCenti - g.awayPointsCenti)), wonOnBenchTiebreak: g.homePointsCenti === g.awayPointsCenti };
  };
  const x = L.stats(year).find((r) => r.clubId === champ.clubId);
  const titles = L.teams.filter((t) => t.ownerId === champ.ownerId && t.finalRank === 1 && t.season <= year).length;
  const who = team(L, year, champ.clubId);
  return {
    type: "championship", season: year, week: fw,
    brief: `The ${year} championship: the final, the champion's road through the playoffs, and the name engraved on the league trophy. Past tense.`,
    facts: {
      season: year,
      champion: { ...who, seed: champ.playoffSeed, regularSeasonRecord: x ? record(x.wins, x.losses, x.ties) : null, pointsFor: x ? pts(x.pointsForCenti) : null },
      runnerUp: runner ? { ...team(L, year, runner.clubId), seed: runner.playoffSeed } : null,
      final: game(final),
      roadToTheTitle: mine.map(game),
      engraving: `${who.owner} · ${who.team} · ${year}`,
      ownersLeagueTitle: `${ORDINAL[titles - 1] ?? "another"} league title`,
      trophy: "The Champs Cup",
    },
  };
}
