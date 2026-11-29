/**
 * Proves transactions from ESPN's weekly rosters instead of its counters: start each club from its draft, apply its
 * adds, drops and trades in order, and compare with the roster ESPN shows for each scoring period. A roster change no
 * move explains, or a move no roster shows, is a mismatch. Pure functions, no I/O.
 *
 * `lag` says in which period a move made during scoring period s first shows: s (lag 0) or s + 1 (lag 1). Both are
 * measured on real data before one is chosen.
 */
import type { TxRow } from "@/lib/espn/transactions";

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
