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

/** drop: a drop with no add, which ESPN files as a ROSTER move (also how a league manager clears a team). */
export type TxKind = "waiver" | "free-agent" | "trade" | "drop";
export type TxItem = { playerId: number; action: "add" | "drop" | "trade"; fromClubId: number | null; toClubId: number | null };
export type TxRow = {
  id: string;
  scoringPeriod: number | null;
  type: TxKind;
  clubId: number | null;
  processedAt: Date | null;
  bidAmount: number | null;
  items: TxItem[];
  /** ESPN's link from an accepted or upheld trade to its proposal; used to count a trade once, not stored. */
  relatedId?: string | null;
};

const KIND: Record<string, TxKind> = { WAIVER: "waiver", FREEAGENT: "free-agent", TRADE_ACCEPT: "trade", TRADE_UPHOLD: "trade", TRADE_PROPOSAL: "trade", ROSTER: "drop" };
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
      if (type === "drop" && action !== "drop") return []; // ROSTER rows also carry lineup moves; only drops count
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
      relatedId: o.relatedTransactionId == null ? null : String(o.relatedTransactionId),
    }];
  });
}

/**
 * Proposal ids that ESPN's item-less trade rows point to but no saved file holds. In some seasons (2023) the
 * accepted trade is a TRADE_ACCEPT or TRADE_UPHOLD with no players; the players are only on the proposal.
 */
export function missingTradeIds(raws: unknown[]): string[] {
  const have = new Set<string>();
  const want = new Set<string>();
  for (const raw of raws) {
    const list = asObj(raw)?.transactions;
    if (!Array.isArray(list)) continue;
    for (const t of list) {
      const o = asObj(t) ?? {};
      if (o.id != null) have.add(String(o.id));
      const isTrade = o.type === "TRADE_ACCEPT" || o.type === "TRADE_UPHOLD";
      const empty = !Array.isArray(o.items) || o.items.length === 0;
      if (isTrade && empty && o.relatedTransactionId != null) want.add(String(o.relatedTransactionId));
    }
  }
  return [...want].filter((id) => !have.has(id)).sort();
}

/** Clubs ESPN says traded, from its trade rows that have no players (any status but declined or vetoed). */
export function tradeMarkers(raws: unknown[]): { clubId: number; scoringPeriod: number | null; at: number | null }[] {
  const out: { clubId: number; scoringPeriod: number | null; at: number | null }[] = [];
  for (const raw of raws) {
    const list = asObj(raw)?.transactions;
    if (!Array.isArray(list)) continue;
    for (const t of list) {
      const o = asObj(t) ?? {};
      if (o.type !== "TRADE_ACCEPT" && o.type !== "TRADE_UPHOLD") continue;
      if (Array.isArray(o.items) && o.items.length) continue;
      if (typeof o.status === "string" && /DECLINE|VETO|CANCEL|FAIL/.test(o.status)) continue;
      const c = club(o.teamId);
      if (c !== null) out.push({ clubId: c, scoringPeriod: num(o.scoringPeriodId), at: num(o.processDate) ?? num(o.proposedDate) });
    }
  }
  return out;
}

/** Asks ESPN for these transactions by id (mTransactions2 filtered by id). */
export const TRANSACTIONS_BY_ID = "view=mTransactions2";
export const transactionIdHeader = (ids: string[]) => ({
  "X-Fantasy-Filter": JSON.stringify({ transactions: { filterIds: { value: ids } } }),
});

/**
 * One row per trade: ESPN can file the same trade as a proposal, an accept and an uphold, linked by
 * relatedTransactionId. Linked trade rows are merged and the first one with players is kept. Returns rows
 * without relatedId, ready to store.
 */
export function mergeTrades(rows: TxRow[]): TxRow[] {
  const parent = new Map<string, string>();
  const find = (id: string): string => {
    const p = parent.get(id) ?? id;
    if (p === id) return id;
    const root = find(p);
    parent.set(id, root);
    return root;
  };
  const trades = rows.filter((r) => r.type === "trade");
  const ids = new Set(trades.map((t) => t.id));
  for (const t of trades) if (t.relatedId && ids.has(t.relatedId)) parent.set(find(t.id), find(t.relatedId));
  const kept = new Set<string>();
  const out: TxRow[] = [];
  for (const r of rows) {
    const { relatedId: _drop, ...row } = r;
    if (r.type === "trade") {
      const root = find(r.id);
      if (kept.has(root)) continue;
      kept.add(root);
    }
    out.push(row);
  }
  return out;
}

/** ESPN's running totals per team (mTeam). */
export type TxCounter = {
  clubId: number;
  acquisitions: number | null;
  drops: number | null;
  trades: number | null;
  /** ESPN's adds per matchup period ({"2": 3, …}); its acquisitions total is the sum of these. */
  byMatchup?: Record<string, number> | null;
};

export function parseTransactionCounters(seasonRaw: unknown): TxCounter[] {
  const teams = asObj(seasonRaw)?.teams;
  if (!Array.isArray(teams)) return [];
  return teams.flatMap((t) => {
    const o = asObj(t) ?? {};
    const id = num(o.id);
    const c = asObj(o.transactionCounter);
    if (id === null || !c) return [];
    const m = asObj(c.matchupAcquisitionTotals);
    const byMatchup = m ? Object.fromEntries(Object.entries(m).flatMap(([k, v]) => (num(v) === null ? [] : [[k, num(v)!]]))) : null;
    return [{ clubId: id, acquisitions: num(c.acquisitions), drops: num(c.drops), trades: num(c.trades), ...(byMatchup ? { byMatchup } : {}) }];
  });
}

export type TxCheck = {
  /** matches: every team's adds, drops and trades agree with ESPN's counters. */
  status: "matches" | "differs" | "no-counters" | "none";
  count: number;
  differences: string[];
  /** Agreed differences that are ESPN's counting rule, not a missing move (week-1 adds ESPN leaves out). */
  notes?: string[];
};

/**
 * Compares imported moves with ESPN's counters. A trade counts once for each club in it.
 *
 * Adds are compared per matchup period with ESPN's matchupAcquisitionTotals when a period map is given. ESPN leaves
 * out adds made before the season starts, which fall in matchup period 1, so there ESPN may count fewer than were
 * imported (never more). Every other period must match exactly. When the totals already agree nothing more is
 * needed; ESPN's weekly lists for some seasons (2018, 2019) are short of its own total.
 */
export function checkTransactions(rows: TxRow[], counters: TxCounter[], matchupOf?: (scoringPeriod: number) => number | null): TxCheck {
  if (!rows.length) return { status: "none", count: 0, differences: [] };
  if (!counters.length) return { status: "no-counters", count: rows.length, differences: [] };
  type Tally = { acquisitions: number; drops: number; trades: number; adds: Map<number, number> };
  const tally = new Map<number, Tally>();
  const of = (id: number) => tally.get(id) ?? tally.set(id, { acquisitions: 0, drops: 0, trades: 0, adds: new Map() }).get(id)!;
  for (const t of rows) {
    if (t.type === "trade") {
      const clubs = new Set(t.items.flatMap((i) => [i.fromClubId, i.toClubId]).filter((c): c is number => c !== null));
      for (const c of clubs) of(c).trades++;
      continue;
    }
    for (const i of t.items) {
      if (i.action === "add" && i.toClubId !== null) {
        const c = of(i.toClubId);
        c.acquisitions++;
        const m = t.scoringPeriod === null || !matchupOf ? null : matchupOf(t.scoringPeriod);
        if (m !== null) c.adds.set(m, (c.adds.get(m) ?? 0) + 1);
      }
      if (i.action === "drop" && i.fromClubId !== null) of(i.fromClubId).drops++;
    }
  }
  const differences: string[] = [];
  const notes: string[] = [];
  for (const c of counters) {
    const ours = tally.get(c.clubId) ?? { acquisitions: 0, drops: 0, trades: 0, adds: new Map<number, number>() };
    for (const k of ["drops", "trades"] as const) {
      if (c[k] !== null && c[k] !== ours[k]) differences.push(`club ${c.clubId}: ESPN counts ${c[k]} ${k}, imported ${ours[k]}`);
    }
    if (c.acquisitions === null || c.acquisitions === ours.acquisitions) continue;
    const perPeriod = c.byMatchup && matchupOf && ours.adds.size + Object.keys(c.byMatchup).length > 0;
    if (!perPeriod || !c.byMatchup) {
      if (c.acquisitions !== ours.acquisitions) differences.push(`club ${c.clubId}: ESPN counts ${c.acquisitions} acquisitions, imported ${ours.acquisitions}`);
      continue;
    }
    // Totals differ. That is only ESPN's preseason rule when its weekly list is complete (2018-2019 lists are not).
    const espnSum = Object.values(c.byMatchup).reduce((a, b) => a + b, 0);
    if (espnSum !== c.acquisitions) {
      differences.push(`club ${c.clubId}: ESPN counts ${c.acquisitions} acquisitions, imported ${ours.acquisitions}`);
      continue;
    }
    const placed = [...ours.adds.values()].reduce((a, b) => a + b, 0);
    if (placed !== ours.acquisitions) differences.push(`club ${c.clubId}: ${ours.acquisitions - placed} imported adds have no matchup period`);
    const periods = [...new Set([...Object.keys(c.byMatchup).map(Number), ...ours.adds.keys()])].sort((a, b) => a - b);
    for (const m of periods) {
      const espn = c.byMatchup[String(m)] ?? 0;
      const mine = ours.adds.get(m) ?? 0;
      if (m === 1 && mine > espn) notes.push(`club ${c.clubId}: ${mine - espn} add(s) before the season, which ESPN doesn't count`);
      else if (espn !== mine) differences.push(`club ${c.clubId}: ESPN counts ${espn} acquisitions in matchup ${m}, imported ${mine}`);
    }
  }
  return { status: differences.length ? "differs" : "matches", count: rows.length, differences, ...(notes.length ? { notes } : {}) };
}
