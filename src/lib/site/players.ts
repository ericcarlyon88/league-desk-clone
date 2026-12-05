/**
 * The Players pages' data: every verified lineup line, draft pick and move, loaded once per server process and kept
 * until a season's verification changes. Only weeks the verifier confirmed are used, and only sides with a complete
 * lineup (see src/lib/analytics/players.ts).
 */
import { cache } from "react";
import { getDb } from "@/db/client";
import { allPicks, allPlayerLines, playerDirectory, transactionsOf } from "@/lib/data/league";
import { playerSeasons, positionRanks, totals, type GameKind, type PlayerLine, type PlayerSeason, type PlayerTotal, type SideKind } from "@/lib/analytics/players";
import type { DropIn, TradeIn } from "@/lib/analytics/insights";
import type { League } from "./model";

export const POSITIONS = ["QB", "RB", "WR", "TE", "D/ST", "K"] as const;

export type PlayerInfo = { id: number; name: string; position: string | null };
export type DraftPick = { season: number; overallPick: number; round: number; roundPick: number; clubId: number; autoDrafted: boolean; keeper: boolean };
export type Move = { season: number; week: number | null; at: Date | null; type: string; action: string; clubId: number | null; fromClubId: number | null; toClubId: number | null };

export type PlayersData = {
  info: Map<number, PlayerInfo>;
  lines: PlayerLine[];
  kindOf: SideKind;
  /** Seasons where ESPN kept the bench, so bench points can be counted. */
  benchSeasons: Set<number>;
  picks: Map<number, DraftPick[]>;
  moves: Map<number, Move[]>;
  /** Seasons whose moves match ESPN's own counts (others aren't shown). */
  moveSeasons: number[];
  /** Sides left out because their lineup is incomplete. */
  incompleteSides: number;
  /** Trades and drops, from the seasons whose moves match ESPN's counts. */
  trades: TradeIn[];
  drops: DropIn[];
};

// On globalThis so the start-up warm-up and the pages share it (they are bundled separately).
const holder = globalThis as { __ldPlayersMemo?: { key: string; data: PlayersData } | null };

async function build(L: League): Promise<PlayersData> {
  const db = await getDb();
  const [raw, dir, picks] = await Promise.all([allPlayerLines(db), playerDirectory(db), allPicks(db)]);
  const decided = new Map(L.seasons.map((s) => [s.year, s.decidedThrough]));
  const lines = raw.filter((l) => l.week <= (decided.get(l.season) ?? 0));

  // Countable sides: a verified game with two teams, lineup complete.
  const kinds = new Map<string, GameKind | null>();
  let incompleteSides = 0;
  for (const g of L.games) {
    if (g.awayClubId === null) continue;
    const kind: GameKind = g.isPlayoff ? "postseason" : "regular";
    kinds.set(`${g.season}:${g.matchupPeriod}:${g.homeClubId}`, g.homeLineupComplete === false ? null : kind);
    kinds.set(`${g.season}:${g.matchupPeriod}:${g.awayClubId}`, g.awayLineupComplete === false ? null : kind);
    if (g.homeLineupComplete === false) incompleteSides++;
    if (g.awayLineupComplete === false) incompleteSides++;
  }
  const kindOf: SideKind = (season, week, clubId) => kinds.get(`${season}:${week}:${clubId}`) ?? null;

  const pickMap = new Map<number, DraftPick[]>();
  for (const p of picks) pickMap.set(p.playerId, [...(pickMap.get(p.playerId) ?? []), p]);

  const moves = new Map<number, Move[]>();
  const moveSeasons: number[] = [];
  const trades: TradeIn[] = [];
  const drops: DropIn[] = [];
  for (const s of L.seasons) {
    const ts = await transactionsOf(db, s.year);
    if (!ts) continue;
    moveSeasons.push(s.year);
    for (const t of ts) {
      const traded = t.items.filter((i) => i.action === "trade");
      if (traded.length) trades.push({ id: t.id, season: s.year, week: t.scoringPeriod, items: traded.map((i) => ({ playerId: i.playerId, fromClubId: i.fromClubId, toClubId: i.toClubId })) });
      for (const i of t.items) {
        const from = i.fromClubId ?? t.clubId;
        if (i.action === "drop" && from != null) drops.push({ season: s.year, week: t.scoringPeriod, playerId: i.playerId, fromClubId: from });
      }
    }
    for (const t of ts)
      for (const i of t.items)
        moves.set(i.playerId, [
          ...(moves.get(i.playerId) ?? []),
          { season: s.year, week: t.scoringPeriod, at: t.processedAt, type: t.type, action: i.action, clubId: t.clubId, fromClubId: i.fromClubId, toClubId: i.toClubId },
        ]);
  }

  return {
    info: new Map(dir.map((p) => [p.id, { id: p.id, name: p.name.replace(/\s+/g, " ").trim(), position: p.position }])),
    lines,
    kindOf,
    benchSeasons: new Set(L.seasons.filter((s) => s.lineupCoverage === "full").map((s) => s.year)),
    picks: pickMap,
    moves,
    moveSeasons: moveSeasons.sort((a, b) => a - b),
    incompleteSides,
    trades,
    drops,
  };
}

/** The players data, kept while every season's verified weeks stay the same. */
export const getPlayers = cache(async (L: League): Promise<PlayersData> => {
  const key = L.seasons.map((s) => `${s.year}:${s.decidedThrough}:${s.verifiedAt?.getTime() ?? 0}`).join(",");
  if (holder.__ldPlayersMemo?.key !== key) holder.__ldPlayersMemo = { key, data: await build(L) };
  return holder.__ldPlayersMemo.data;
});

export type WeeksFilter = GameKind | "all";
export type PlayerFilter = { season?: number; position?: string; ownerId?: number; weeks: WeeksFilter };

export type PlayerRow = PlayerTotal & {
  info: PlayerInfo;
  owners: number[];
  rank: { rank: number; of: number } | null;
  drafted: DraftPick[];
  adds: number;
};

/** One row per player for the filter: totals, position rank (within the filter), picks and adds in range. */
export function playerRows(L: League, D: PlayersData, f: PlayerFilter): PlayerRow[] {
  const ownerOf = (season: number, clubId: number) => L.team(season, clubId)?.ownerId ?? null;
  const ps = playerSeasons(D.lines, D.kindOf, { benchSeasons: D.benchSeasons, include: f.weeks }).filter(
    (r) => (f.season === undefined || r.season === f.season) && (f.ownerId === undefined || ownerOf(r.season, r.clubId) === f.ownerId),
  );
  const tot = totals(ps)
    .map((t) => ({ t, info: D.info.get(t.playerId) ?? { id: t.playerId, name: `Player ${t.playerId}`, position: null } }))
    .filter((x) => !f.position || x.info.position === f.position);
  const ranks = positionRanks(tot.map((x) => ({ playerId: x.t.playerId, position: x.info.position, startedCenti: x.t.startedCenti, starts: x.t.starts })));
  const inRange = (season: number, clubId: number | null) => (f.season === undefined || season === f.season) && (f.ownerId === undefined || (clubId != null && ownerOf(season, clubId) === f.ownerId));
  return tot.map(({ t, info }) => ({
    ...t,
    info,
    owners: [...new Set(t.clubs.map((c) => ownerOf(c.season, c.clubId)).filter((o): o is number => o != null))],
    rank: ranks.get(t.playerId) ?? null,
    drafted: (D.picks.get(t.playerId) ?? []).filter((p) => inRange(p.season, p.clubId)),
    adds: (D.moves.get(t.playerId) ?? []).filter((m) => m.action === "add" && inRange(m.season, m.toClubId)).length,
  }));
}

/** Everything about one player, all games, plus a regular-season split for ranks. */
export function playerDetail(L: League, D: PlayersData, playerId: number) {
  const info = D.info.get(playerId);
  if (!info) return null;
  const mine = D.lines.filter((l) => l.playerId === playerId);
  if (!mine.length && !D.picks.has(playerId)) return null;
  const all = playerSeasons(mine, D.kindOf, { benchSeasons: D.benchSeasons, include: "all" });
  const regular = playerSeasons(mine, D.kindOf, { benchSeasons: D.benchSeasons, include: "regular" });
  const post = playerSeasons(mine, D.kindOf, { benchSeasons: D.benchSeasons, include: "postseason" });
  // Regular-season position rank each season, among every player at the position.
  const seasonRank = new Map<number, { rank: number; of: number }>();
  for (const year of new Set(all.map((r) => r.season))) {
    const rows = playerRows(L, D, { season: year, weeks: "regular", position: info.position ?? undefined });
    const r = rows.find((x) => x.playerId === playerId)?.rank;
    if (r) seasonRank.set(year, r);
  }
  const games = mine
    .map((l) => ({ ...l, kind: D.kindOf(l.season, l.week, l.clubId) }))
    .sort((a, b) => b.season - a.season || b.week - a.week);
  return {
    info,
    all,
    regular,
    post,
    total: totals(all)[0] ?? null,
    seasonRank,
    games,
    picks: D.picks.get(playerId) ?? [],
    moves: (D.moves.get(playerId) ?? []).sort((a, b) => a.season - b.season || (a.at?.getTime() ?? 0) - (b.at?.getTime() ?? 0)),
  };
}

export type PlayerDetail = NonNullable<ReturnType<typeof playerDetail>>;
export type { PlayerSeason };
