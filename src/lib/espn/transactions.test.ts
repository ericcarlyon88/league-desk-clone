import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openDb, type Db } from "@/db/client";
import { players, seasons, transactions } from "@/db/schema";
import { importSeason, type SeasonSource } from "@/lib/import/season";
import { fakePeriod, fakeSeason } from "@/lib/import/fixture.test-helper";
import { checkTransactions, mergeTrades, missingTradeIds, parseTransactionCounters, parseTransactions } from "./transactions";

const waiver = { id: "w1", type: "WAIVER", status: "EXECUTED", teamId: 1, scoringPeriodId: 1, processDate: 1700000000000, bidAmount: 12,
  items: [{ type: "ADD", playerId: 501, fromTeamId: 0, toTeamId: 1 }, { type: "DROP", playerId: 502, fromTeamId: 1, toTeamId: 0 }] };
const trade = { id: "t1", type: "TRADE_ACCEPT", status: "EXECUTED", teamId: 2, scoringPeriodId: 2, processDate: 1700500000000,
  items: [{ type: "TRADE", playerId: 601, fromTeamId: 2, toTeamId: 3 }, { type: "TRADE", playerId: 602, fromTeamId: 3, toTeamId: 2 }] };
const failedClaim = { ...waiver, id: "w2", status: "FAILED_INVALIDPLAYERSOURCE" };
const lineupMove = { id: "r1", type: "ROSTER", status: "EXECUTED", items: [{ type: "LINEUP", playerId: 1 }] };
// ESPN 2020: a drop with no add is a ROSTER move, sometimes many at once (a team being cleared).
const plainDrops = { id: "r2", type: "ROSTER", status: "EXECUTED", teamId: 1, scoringPeriodId: 3,
  items: [{ type: "DROP", playerId: 701, fromTeamId: 1, toTeamId: 0 }, { type: "DROP", playerId: 702, fromTeamId: 1, toTeamId: 0 }, { type: "LINEUP", playerId: 703, fromTeamId: 1, toTeamId: 1 }] };

describe("transactions", () => {
  it("keeps executed adds, drops and trades only", () => {
    const rows = parseTransactions({ transactions: [waiver, trade, failedClaim, lineupMove] });
    expect(rows.map((r) => [r.id, r.type, r.items.length])).toEqual([["w1", "waiver", 2], ["t1", "trade", 2]]);
    expect(rows[0]!.items[0]).toEqual({ playerId: 501, action: "add", fromClubId: null, toClubId: 1 });
    expect(rows[0]!.bidAmount).toBe(12);
  });

  it("counts drops filed as ROSTER moves, and ignores their lineup moves", () => {
    const rows = parseTransactions({ transactions: [plainDrops, lineupMove] });
    expect(rows.map((r) => [r.id, r.type, r.items.map((i) => i.action)])).toEqual([["r2", "drop", ["drop", "drop"]]]);
    const check = checkTransactions(rows, [{ clubId: 1, acquisitions: 0, drops: 2, trades: 0 }]);
    expect(check.status).toBe("matches");
  });

  it("matches ESPN's per-team counters, and says when they differ", () => {
    const rows = parseTransactions({ transactions: [waiver, trade] });
    const counters = [
      { clubId: 1, acquisitions: 1, drops: 1, trades: 0 },
      { clubId: 2, acquisitions: 0, drops: 0, trades: 1 },
      { clubId: 3, acquisitions: 0, drops: 0, trades: 1 },
    ];
    expect(checkTransactions(rows, counters)).toEqual({ status: "matches", count: 2, differences: [] });
    const off = checkTransactions(rows, [{ ...counters[0]!, acquisitions: 2 }, counters[1]!, counters[2]!]);
    expect(off.status).toBe("differs");
    expect(off.differences).toEqual(["club 1: ESPN counts 2 acquisitions, imported 1"]);
    expect(checkTransactions([], counters).status).toBe("none");
    expect(parseTransactionCounters({ teams: [{ id: 4, transactionCounter: { acquisitions: 3, drops: 2, trades: 0 } }, { id: 5 }] })).toEqual([
      { clubId: 4, acquisitions: 3, drops: 2, trades: 0 },
    ]);
  });
});

describe("ESPN's counting rules", () => {
  const add = (id: string, period: number, club = 1) => ({ id, type: "FREEAGENT", status: "EXECUTED", teamId: club, scoringPeriodId: period,
    items: [{ type: "ADD", playerId: 800 + period, fromTeamId: 0, toTeamId: club }] });
  const week = (p: number) => p; // one scoring period per matchup

  it("leaves out adds before the season (matchup 1), and nowhere else", () => {
    const rows = parseTransactions({ transactions: [add("a1", 1), add("a2", 1), add("a3", 2)] });
    // ESPN 2024: its total is the sum of matchupAcquisitionTotals, which skips preseason adds.
    const counters = parseTransactionCounters({ teams: [{ id: 1, transactionCounter: { acquisitions: 1, drops: 0, trades: 0, matchupAcquisitionTotals: { "2": 1 } } }] });
    const ok = checkTransactions(rows, counters, week);
    expect(ok.status).toBe("matches");
    expect(ok.notes).toEqual(["club 1: 2 add(s) before the season, which ESPN doesn't count"]);

    // An extra add in any later week is still a difference.
    const later = checkTransactions(parseTransactions({ transactions: [add("a3", 2), add("a4", 2)] }), counters, week);
    expect(later.differences).toEqual(["club 1: ESPN counts 1 acquisitions in matchup 2, imported 2"]);
    // ESPN counting more in week 1 than was imported is a missing move.
    const short = checkTransactions(rows, [{ clubId: 1, acquisitions: 4, drops: 0, trades: 0, byMatchup: { "1": 3, "2": 1 } }], week);
    expect(short.differences).toEqual(["club 1: ESPN counts 3 acquisitions in matchup 1, imported 2"]);
    // Equal totals match even when ESPN's weekly list is short (2018: total 13, weekly list adds up to 11).
    const twoAdds = parseTransactions({ transactions: [add("a3", 2), add("a4", 3)] });
    expect(checkTransactions(twoAdds, [{ clubId: 1, acquisitions: 2, drops: 0, trades: 0, byMatchup: { "2": 1 } }], week).status).toBe("matches");
    // Unequal totals with a short weekly list can't be explained, so they differ.
    expect(checkTransactions(rows, [{ clubId: 1, acquisitions: 2, drops: 0, trades: 0, byMatchup: { "2": 1 } }], week).differences).toEqual([
      "club 1: ESPN counts 2 acquisitions, imported 3",
    ]);
    // Without a period map the plain total is compared.
    expect(checkTransactions(rows, counters).differences).toEqual(["club 1: ESPN counts 1 acquisitions, imported 3"]);
  });

  it("counts a trade once when ESPN files a proposal, an accept and an uphold", () => {
    const proposal = { id: "p1", type: "TRADE_PROPOSAL", status: "EXECUTED", teamId: 2, scoringPeriodId: 5,
      items: [{ type: "TRADE", playerId: 601, fromTeamId: 2, toTeamId: 3 }, { type: "TRADE", playerId: 602, fromTeamId: 3, toTeamId: 2 }] };
    const accept = { ...proposal, id: "x1", type: "TRADE_ACCEPT", relatedTransactionId: "p1" };
    const uphold = { id: "u1", type: "TRADE_UPHOLD", status: "EXECUTED", teamId: 3, relatedTransactionId: "p1", items: [] };
    const pending = { ...proposal, id: "p2", status: "PENDING" };
    const rows = mergeTrades(parseTransactions({ transactions: [accept, proposal, uphold, pending] }));
    expect(rows.map((r) => r.id)).toEqual(["x1"]);
    expect("relatedId" in rows[0]!).toBe(false);
    expect(checkTransactions(rows, [{ clubId: 2, acquisitions: 0, drops: 0, trades: 1 }, { clubId: 3, acquisitions: 0, drops: 0, trades: 1 }]).status).toBe("matches");
  });

  it("finds the proposals that item-less trades point to and no file holds", () => {
    const files = [
      { transactions: [{ id: "u1", type: "TRADE_UPHOLD", status: "EXECUTED", relatedTransactionId: "p9", items: [] }, { id: "a1", type: "TRADE_ACCEPT", relatedTransactionId: "p8" }] },
      { transactions: [{ id: "p8", type: "TRADE_PROPOSAL", status: "EXECUTED", items: [{ type: "TRADE" }] }] },
    ];
    expect(missingTradeIds(files)).toEqual(["p9"]);
  });
});

describe("importing transactions", () => {
  let db: Db;
  let close: () => Promise<void>;
  beforeEach(async () => ({ db, close } = await openDb({ url: "", dir: "" })));
  afterEach(async () => close());

  const withCounters = (counts: Record<number, [number, number, number]>) => {
    const s = fakeSeason(2025) as unknown as { teams: { id: number; transactionCounter?: unknown }[] };
    for (const t of s.teams) {
      const [acquisitions, drops, trades] = counts[t.id] ?? [0, 0, 0];
      t.transactionCounter = { acquisitions, drops, trades };
    }
    return s;
  };
  const source = (counts: Record<number, [number, number, number]>): SeasonSource => ({
    season: async () => ({ json: withCounters(counts) }),
    period: async (_y, p) => ({ json: fakePeriod(p) }),
    // The same move is sent for two periods; it is stored once.
    transactions: async (_y, p) => (p <= 2 ? { json: { transactions: p === 1 ? [waiver] : [waiver, trade] } } : null),
  });

  it("stores each move once, names its players later, and records the check on the season", async () => {
    const r = await importSeason(db, source({ 1: [1, 1, 0], 2: [0, 0, 1], 3: [0, 0, 1] }), 2025);
    expect(r.verified).toBe(true);
    // The test league's rosters change every week with no moves, so the roster proof must say "differs";
    // ESPN's counters still agree, which is kept as a note-free counter check.
    expect(r.transactions.status).toBe("differs");
    expect((r.transactions as { rosters?: { checked: number } }).rosters?.checked).toBeGreaterThan(0);
    expect(r.transactions.differences.some((d) => d.includes("on ESPN's roster with no move"))).toBe(true);
    expect((await db.select().from(transactions)).map((t) => t.id).sort()).toEqual(["t1", "w1"]);
    expect((await db.select().from(players)).filter((p) => [501, 502, 601, 602].includes(p.id))).toHaveLength(4);
    const [s] = await db.select().from(seasons);
    expect((s!.verification as { transactions: { status: string } }).transactions.status).toBe("differs");

    await importSeason(db, source({ 1: [1, 1, 0], 2: [0, 0, 1], 3: [0, 0, 1] }), 2025);
    expect(await db.select().from(transactions)).toHaveLength(2);
  });

  it("asks for missing trade proposals by id and imports their players", async () => {
    const uphold = { id: "u1", type: "TRADE_UPHOLD", status: "EXECUTED", teamId: 2, scoringPeriodId: 2, relatedTransactionId: "t1", items: [] };
    let asked: string[] = [];
    const src: SeasonSource = {
      ...source({ 1: [1, 1, 0], 2: [0, 0, 1], 3: [0, 0, 1] }),
      transactions: async (_y, p) => (p === 1 ? { json: { transactions: [waiver, uphold] } } : null),
      transactionsById: async (_y, ids) => ((asked = ids), { json: { transactions: [{ ...trade, type: "TRADE_PROPOSAL" }] } }),
    };
    const r = await importSeason(db, src, 2025);
    expect(asked).toEqual(["t1"]);
    expect(r.transactions.notes ?? []).not.toContainEqual(expect.stringContaining("trades"));
    expect((await db.select().from(transactions)).map((t) => t.id).sort()).toEqual(["t1", "w1"]);
  });

  it("a count mismatch is recorded without failing the season's scores", async () => {
    const r = await importSeason(db, source({ 1: [5, 1, 0] }), 2025);
    expect(r.verified).toBe(true);
    expect(r.transactions.status).toBe("differs");
  });
});
