import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openDb, type Db } from "@/db/client";
import { players, seasons, transactions } from "@/db/schema";
import { importSeason, type SeasonSource } from "@/lib/import/season";
import { fakePeriod, fakeSeason } from "@/lib/import/fixture.test-helper";
import { checkTransactions, parseTransactionCounters, parseTransactions } from "./transactions";

const waiver = { id: "w1", type: "WAIVER", status: "EXECUTED", teamId: 1, scoringPeriodId: 1, processDate: 1700000000000, bidAmount: 12,
  items: [{ type: "ADD", playerId: 501, fromTeamId: 0, toTeamId: 1 }, { type: "DROP", playerId: 502, fromTeamId: 1, toTeamId: 0 }] };
const trade = { id: "t1", type: "TRADE_ACCEPT", status: "EXECUTED", teamId: 2, scoringPeriodId: 2, processDate: 1700500000000,
  items: [{ type: "TRADE", playerId: 601, fromTeamId: 2, toTeamId: 3 }, { type: "TRADE", playerId: 602, fromTeamId: 3, toTeamId: 2 }] };
const failedClaim = { ...waiver, id: "w2", status: "FAILED_INVALIDPLAYERSOURCE" };
const lineupMove = { id: "r1", type: "ROSTER", status: "EXECUTED", items: [{ type: "LINEUP", playerId: 1 }] };

describe("transactions", () => {
  it("keeps executed adds, drops and trades only", () => {
    const rows = parseTransactions({ transactions: [waiver, trade, failedClaim, lineupMove] });
    expect(rows.map((r) => [r.id, r.type, r.items.length])).toEqual([["w1", "waiver", 2], ["t1", "trade", 2]]);
    expect(rows[0]!.items[0]).toEqual({ playerId: 501, action: "add", fromClubId: null, toClubId: 1 });
    expect(rows[0]!.bidAmount).toBe(12);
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
    expect(r.transactions.status).toBe("matches");
    expect((await db.select().from(transactions)).map((t) => t.id).sort()).toEqual(["t1", "w1"]);
    expect((await db.select().from(players)).filter((p) => [501, 502, 601, 602].includes(p.id))).toHaveLength(4);
    const [s] = await db.select().from(seasons);
    expect((s!.verification as { transactions: { status: string } }).transactions.status).toBe("matches");

    await importSeason(db, source({ 1: [1, 1, 0], 2: [0, 0, 1], 3: [0, 0, 1] }), 2025);
    expect(await db.select().from(transactions)).toHaveLength(2);
  });

  it("a count mismatch is recorded without failing the season's scores", async () => {
    const r = await importSeason(db, source({ 1: [5, 1, 0] }), 2025);
    expect(r.verified).toBe(true);
    expect(r.transactions.status).toBe("differs");
  });
});
