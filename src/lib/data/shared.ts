/**
 * Database reads shared between visits, so each page doesn't read and rebuild the whole league on every view.
 *
 * Correctness first: a shared copy is used only while the database is exactly as it was when the copy was read.
 * The check is Postgres's own transaction snapshot (`pg_current_snapshot()`): it moves whenever any write is
 * committed or starts, from any process (imports, refreshes, the job worker, admin edits). So a refresh, an award
 * change or an admin edit is seen on the very next view, exactly as before; only views with nothing new in between
 * reuse the copy. The check itself is one tiny query per page view.
 *
 * Shared copies are frozen: a page that tried to sort or change one in place would fail loudly instead of changing
 * what the next visitor sees.
 */
import { cache } from "react";
import { sql } from "drizzle-orm";
import type { Db } from "@/db/client";

type Entry = { version: string; value: Promise<unknown> };
// On globalThis: the start-up warm-up (src/instrumentation.ts) and the pages are bundled apart and must share it.
const holder = globalThis as { __ldShared?: { version: string; entries: Map<string, Entry> } };

/** The database's write snapshot: changes whenever any write starts or is committed. */
export async function dataVersion(db: Db): Promise<string> {
  const r = (await db.execute(sql`select pg_current_snapshot()::text as v`)) as unknown as { rows: { v: string }[] };
  return r.rows[0]!.v;
}

/** One version check per page view (React's per-request cache); outside a request it checks every time. */
const requestVersion = cache((db: Db) => dataVersion(db));

/** Freezes plain objects and arrays all the way down (Dates, Maps and functions are left as they are). */
export function deepFreeze<T>(v: T, seen = new Set<unknown>()): T {
  if (v === null || typeof v !== "object" || seen.has(v) || Object.isFrozen(v)) return v;
  if (!Array.isArray(v) && Object.getPrototypeOf(v) !== Object.prototype) return v;
  seen.add(v);
  for (const k of Object.keys(v)) deepFreeze((v as Record<string, unknown>)[k], seen);
  return Object.freeze(v);
}

/**
 * `read(db)` once per database version, shared by every page view and the warm-up. `key` names the read and its
 * arguments. A failed read is never kept.
 */
export async function shared<T>(db: Db, key: string, read: () => Promise<T>, version?: string): Promise<T> {
  const v = version ?? (await requestVersion(db));
  let store = holder.__ldShared;
  if (!store || store.version !== v) store = holder.__ldShared = { version: v, entries: new Map() };
  const hit = store.entries.get(key);
  if (hit) return hit.value as Promise<T>;
  const value = read().then((x) => deepFreeze(x));
  const entries = store.entries;
  entries.set(key, { version: v, value });
  value.catch(() => {
    if (entries.get(key)?.value === value) entries.delete(key);
  });
  return value;
}

/** For tests: forget every shared copy. */
export function clearShared() {
  holder.__ldShared = undefined;
}
