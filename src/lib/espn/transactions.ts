/**
 * Adds, drops and trades from ESPN (view=mTransactions2 with scoringPeriodId). Pure functions, no I/O.
 *
 * Only executed moves are kept. ESPN's own per-team counters (mTeam transactionCounter) are compared with what was
 * imported; a season's transactions are shown only when they agree, the same rule as scores and lineups.
 */
export const TRANSACTION_VIEWS = (p: number) => `view=mTransactions2&scoringPeriodId=${p}`;

type Obj = Record<string, unknown>;
const asObj = (v: unknown): Obj | undefined => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : undefined);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

export type TxKind = "waiver" | "free-agent" | "trade";
export type TxItem = { playerId: number; action: "add" | "drop" | "trade"; fromClubId: number | null; toClubId: number | null };
export type TxRow = {
  id: string;
  scoringPeriod: number | null;
  type: TxKind;
  clubId: number | null;
  processedAt: Date | null;
  bidAmount: number | null;
  items: TxItem[];
};

const KIND: Record<string, TxKind> = { WAIVER: "waiver", FREEAGENT: "free-agent", TRADE_ACCEPT: "trade", TRADE_UPHOLD: "trade" };
const ITEM: Record<string, TxItem["action"]> = { ADD: "add", DROP: "drop", TRADE: "trade" };

/** ESPN uses -1 or 0 for "no team" (free agency / waivers). */
const club = (v: unknown) => {
  const n = num(v);
  return n !== null && n > 0 ? n : null;
};

export function parseTransactions(raw: unknown): TxRow[] {
  const list = asObj(raw)?.transactions;
  if (!Array.isArray(list)) return [];
  return list.flatMap((t) => {
    const o = asObj(t) ?? {};
    const type = KIND[String(o.type)];
    if (!type || o.status !== "EXECUTED" || o.id === undefined || o.id === null) return [];
    const items = (Array.isArray(o.items) ? o.items : []).flatMap((x) => {
      const it = asObj(x) ?? {};
      const action = ITEM[String(it.type)];
      const playerId = num(it.playerId);
      return action && playerId !== null ? [{ playerId, action, fromClubId: club(it.fromTeamId), toClubId: club(it.toTeamId) }] : [];
    });
    if (!items.length) return [];
    const when = num(o.processDate) ?? num(o.proposedDate);
    return [{
      id: String(o.id),
      scoringPeriod: num(o.scoringPeriodId),
      type,
      clubId: club(o.teamId),
      processedAt: when === null ? null : new Date(when),
      bidAmount: num(o.bidAmount),
      items,
    }];
  });
}

/** ESPN's running totals per team (mTeam). */
export type TxCounter = { clubId: number; acquisitions: number | null; drops: number | null; trades: number | null };

export function parseTransactionCounters(seasonRaw: unknown): TxCounter[] {
  const teams = asObj(seasonRaw)?.teams;
  if (!Array.isArray(teams)) return [];
  return teams.flatMap((t) => {
    const o = asObj(t) ?? {};
    const id = num(o.id);
    const c = asObj(o.transactionCounter);
    if (id === null || !c) return [];
    return [{ clubId: id, acquisitions: num(c.acquisitions), drops: num(c.drops), trades: num(c.trades) }];
  });
}

export type TxCheck = {
  /** matches: every team's adds, drops and trades agree with ESPN's counters. */
  status: "matches" | "differs" | "no-counters" | "none";
  count: number;
  differences: string[];
};

/** Compares imported moves with ESPN's counters. A trade counts once for each club in it. */
export function checkTransactions(rows: TxRow[], counters: TxCounter[]): TxCheck {
  if (!rows.length) return { status: "none", count: 0, differences: [] };
  if (!counters.length) return { status: "no-counters", count: rows.length, differences: [] };
  const tally = new Map<number, { acquisitions: number; drops: number; trades: number }>();
  const of = (id: number) => tally.get(id) ?? tally.set(id, { acquisitions: 0, drops: 0, trades: 0 }).get(id)!;
  for (const t of rows) {
    if (t.type === "trade") {
      const clubs = new Set(t.items.flatMap((i) => [i.fromClubId, i.toClubId]).filter((c): c is number => c !== null));
      for (const c of clubs) of(c).trades++;
      continue;
    }
    for (const i of t.items) {
      if (i.action === "add" && i.toClubId !== null) of(i.toClubId).acquisitions++;
      if (i.action === "drop" && i.fromClubId !== null) of(i.fromClubId).drops++;
    }
  }
  const differences: string[] = [];
  for (const c of counters) {
    const ours = tally.get(c.clubId) ?? { acquisitions: 0, drops: 0, trades: 0 };
    for (const k of ["acquisitions", "drops", "trades"] as const) {
      if (c[k] !== null && c[k] !== ours[k]) differences.push(`club ${c.clubId}: ESPN counts ${c[k]} ${k}, imported ${ours[k]}`);
    }
  }
  return { status: differences.length ? "differs" : "matches", count: rows.length, differences };
}
