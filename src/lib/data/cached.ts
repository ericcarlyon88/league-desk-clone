/**
 * The public pages' copies of the slower reads, shared between visits while the database is unchanged (./shared).
 * Same functions, same results as src/lib/data/league.ts and src/lib/hardware/holdings.ts; import scripts, the award
 * engine and admin pages keep using those directly.
 */
import type { Db } from "@/db/client";
import * as D from "./league";
import * as H from "@/lib/hardware/holdings";
import { shared } from "./shared";

export const loadSeason = (db: Db, year: number) => shared(db, `loadSeason:${year}`, () => D.loadSeason(db, year));
export const lineupsOf = (db: Db, year: number) => shared(db, `lineupsOf:${year}`, () => D.lineupsOf(db, year));
export const namedLineupsOf = (db: Db, year: number, scoringPeriod?: number) =>
  shared(db, `namedLineupsOf:${year}:${scoringPeriod ?? "all"}`, () => D.namedLineupsOf(db, year, scoringPeriod));
export const picksOf = (db: Db, year: number) => shared(db, `picksOf:${year}`, () => D.picksOf(db, year));
export const transactionsOf = (db: Db, year: number) => shared(db, `transactionsOf:${year}`, () => D.transactionsOf(db, year));
export const loadHoldings = (db: Db) => shared(db, "loadHoldings", () => H.loadHoldings(db));
