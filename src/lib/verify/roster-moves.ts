/**
 * Proves transactions from ESPN's weekly rosters instead of its counters: start each club from its draft, apply its
 * adds, drops and trades in order, and compare with the roster ESPN shows for each scoring period. A roster change no
 * move explains, or a move no roster shows, is a mismatch. Pure functions, no I/O.
 *
 * `lag` says in which period a move made during scoring period s first shows: s (lag 0) or s + 1 (lag 1). Both are
 * measured on real data before one is chosen.
 */
import type { TxCheck, TxRow } from "@/lib/espn/transactions";

export type RosterSnapshot = { clubId: number; scoringPeriod: number; players: number[] };
export type RosterMismatch = {
  clubId: number;
  scoringPeriod: number;
  /** On ESPN's roster, but no move put them there. */
  unexplainedIn: number[];
  /** Gone from ESPN's roster, but no move took them off. */
  unexplainedOut: number[];
  /** The moves applied for this step, for the diagnose output. */
  moves: string[];
};
export type RosterReplay = { checked: number; matched: number; mismatches: RosterMismatch[] };

type Step = { playerId: number; clubId: number; change: "in" | "out"; label: string; at: number; period: number };

function steps(rows: TxRow[]): Step[] {
  const out: Step[] = [];
  for (const t of rows) {
    const at = t.processedAt?.getTime() ?? 0;
    const period = t.scoringPeriod ?? 0;
    for (const i of t.items) {
      const label = `${t.type} ${i.action} ${i.playerId}`;
      if (i.action === "add" && i.toClubId !== null) out.push({ playerId: i.playerId, clubId: i.toClubId, change: "in", label, at, period });
      if (i.action === "drop" && i.fromClubId !== null) out.push({ playerId: i.playerId, clubId: i.fromClubId, change: "out", label, at, period });
      if (i.action === "trade") {
        if (i.fromClubId !== null) out.push({ playerId: i.playerId, clubId: i.fromClubId, change: "out", label: `${label} to ${i.toClubId}`, at, period });
        if (i.toClubId !== null) out.push({ playerId: i.playerId, clubId: i.toClubId, change: "in", label: `${label} from ${i.fromClubId}`, at, period });
      }
    }
  }
  return out.sort((a, b) => a.at - b.at);
}

export function replayRosters(
  draft: { clubId: number; playerId: number }[],
  rosters: RosterSnapshot[],
  rows: TxRow[],
  lag: 0 | 1,
): RosterReplay {
  const all = steps(rows);
  const byClub = new Map<number, RosterSnapshot[]>();
  for (const r of rosters) byClub.set(r.clubId, [...(byClub.get(r.clubId) ?? []), r]);
  let checked = 0;
  let matched = 0;
  const mismatches: RosterMismatch[] = [];
  for (const [clubId, snaps] of [...byClub].sort((a, b) => a[0] - b[0])) {
    snaps.sort((a, b) => a.scoringPeriod - b.scoringPeriod);
    let state = new Set(draft.filter((d) => d.clubId === clubId).map((d) => d.playerId));
    let from = -Infinity;
    for (const snap of snaps) {
      const mine = all.filter((s) => s.clubId === clubId && s.period + lag > from && s.period + lag <= snap.scoringPeriod);
      const next = new Set(state);
      for (const s of mine) (s.change === "in" ? next.add(s.playerId) : next.delete(s.playerId));
      const seen = new Set(snap.players);
      const unexplainedIn = [...seen].filter((p) => !next.has(p)).sort((a, b) => a - b);
      const unexplainedOut = [...next].filter((p) => !seen.has(p)).sort((a, b) => a - b);
      checked++;
      if (!unexplainedIn.length && !unexplainedOut.length) matched++;
      else mismatches.push({ clubId, scoringPeriod: snap.scoringPeriod, unexplainedIn, unexplainedOut, moves: mine.map((s) => `p${s.period} ${s.label}`) });
      // Carry on from what ESPN shows, so one mismatch is reported once, not in every later week.
      state = seen;
      from = snap.scoringPeriod;
    }
  }
  return { checked, matched, mismatches };
}

/** An ESPN trade row with no players (TRADE_ACCEPT / TRADE_UPHOLD): proof a club traded, without saying whom. */
export type TradeMarker = { clubId: number; scoringPeriod: number | null; at: number | null };

/**
 * Trades ESPN's history leaves without players (2021, 2023), read off the rosters: in one scoring period, players
 * that left one club with no move and arrived at another with no move moved between them. A club in such a pair that
 * also lost a player no one gained dropped him that week, recorded as a separate drop. A pair is only used when ESPN has a
 * trade row for one of its clubs within a week of it, so roster noise can't become a trade.
 */
export function inferTrades(replay: RosterReplay, markers: TradeMarker[], year: number): TxRow[] {
  const byPeriod = new Map<number, RosterMismatch[]>();
  for (const m of replay.mismatches) byPeriod.set(m.scoringPeriod, [...(byPeriod.get(m.scoringPeriod) ?? []), m]);
  const out: TxRow[] = [];
  for (const [period, list] of [...byPeriod].sort((a, b) => a[0] - b[0])) {
    const pairs = new Map<string, { a: number; b: number; items: TxRow["items"] }>();
    const used = new Set<string>();
    for (const to of list) {
      for (const playerId of to.unexplainedIn) {
        const from = list.find((m) => m.clubId !== to.clubId && m.unexplainedOut.includes(playerId));
        if (!from) continue;
        const [a, b] = [from.clubId, to.clubId].sort((x, y) => x - y) as [number, number];
        const key = `${a}-${b}`;
        const pair = pairs.get(key) ?? pairs.set(key, { a, b, items: [] }).get(key)!;
        pair.items.push({ playerId, action: "trade", fromClubId: from.clubId, toClubId: to.clubId });
        used.add(`${from.clubId}:${playerId}`);
      }
    }
    for (const pair of pairs.values()) {
      const marker = markers.find((k) => (k.clubId === pair.a || k.clubId === pair.b) && (k.scoringPeriod === null || Math.abs(k.scoringPeriod - period) <= 1));
      if (!marker) continue;
      const inPairs = [...pairs.values()].filter((p) => p.a === pair.a || p.b === pair.a || p.a === pair.b || p.b === pair.b);
      const at = marker.at === null ? null : new Date(marker.at);
      if (inPairs.length === 1) {
        // A player the trading club lost that no one gained was dropped (to make room); a drop of its own, not part of the trade.
        for (const m of list.filter((m) => m.clubId === pair.a || m.clubId === pair.b)) {
          for (const playerId of m.unexplainedOut) {
            if (used.has(`${m.clubId}:${playerId}`)) continue;
            out.push({ id: `roster-drop-${year}-${period}-${m.clubId}-${playerId}`, scoringPeriod: period, type: "drop", clubId: m.clubId, processedAt: at, bidAmount: null, items: [{ playerId, action: "drop", fromClubId: m.clubId, toClubId: null }] });
          }
        }
      }
      out.push({
        id: `roster-trade-${year}-${period}-${pair.a}-${pair.b}`,
        scoringPeriod: period,
        type: "trade",
        clubId: null,
        processedAt: at,
        bidAmount: null,
        items: pair.items.sort((x, y) => x.playerId - y.playerId),
      });
    }
  }
  return out;
}

/**
 * The season's transaction check when weekly rosters exist: it matches only when every club's roster, every week,
 * is exactly what its moves give. ESPN's counters can be wrong (2022 club 20), so where they disagree it is a note.
 */
export function rosterCheck(counters: TxCheck, replay: RosterReplay, inferred: TxRow[]): TxCheck & { rosters: { checked: number; matched: number } } {
  const differences = replay.mismatches.map(
    (m) => `club ${m.clubId}, week ${m.scoringPeriod}: on ESPN's roster with no move [${m.unexplainedIn.join(", ")}]; expected from the moves but not on ESPN's roster [${m.unexplainedOut.join(", ")}]`,
  );
  const notes = [
    ...inferred.map((t) =>
      t.type === "trade"
        ? `week ${t.scoringPeriod}: trade read from the rosters (ESPN's history has no players for it): ${t.items.map((i) => `${i.playerId} ${i.fromClubId}→${i.toClubId}`).join(", ")}`
        : `week ${t.scoringPeriod}: drop read from the rosters (club ${t.clubId} dropped ${t.items[0]?.playerId} alongside that week's trade)`,
    ),
    ...counters.differences.map((d) => `ESPN's counter: ${d}`),
    ...(counters.notes ?? []),
  ];
  return {
    status: differences.length ? "differs" : "matches",
    count: counters.count,
    differences,
    ...(notes.length ? { notes } : {}),
    rosters: { checked: replay.checked, matched: replay.matched },
  };
}
