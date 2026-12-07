/** PGlite backups: a compressed copy of the whole database folder, restorable into a new folder or into memory. */
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { sql } from "drizzle-orm";
import type { OpenDb } from "@/db/client";
import { openDb } from "@/db/client";
import { allFingerprints, compareFingerprints } from "./fingerprint";

export async function writeBackup(open: OpenDb, dir = path.join("data", "backups")): Promise<string> {
  if (!open.pglite) throw new Error("Backups here are for the embedded database. On Postgres, use pg_dump.");
  const blob = await open.pglite.dumpDataDir("gzip");
  await mkdir(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const file = path.join(dir, `league-${stamp}.tar.gz`);
  await writeFile(file, Buffer.from(await blob.arrayBuffer()));
  return file;
}

export async function readBackup(file: string): Promise<Blob> {
  return new Blob([await readFile(file)]);
}

const TABLES = [
  "owners", "clubs", "seasons", "divisions", "season_teams", "matchups", "players", "lineup_entries", "draft_picks",
  "transactions", "raw_imports", "articles", "article_schedules", "jobs", "awards", "award_grants", "admin_users", "audit_log", "manual_lineup_fills", "admin_sessions",
];

async function rowCounts(open: OpenDb): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  for (const t of TABLES) {
    const r = (await open.db.execute(sql.raw(`select count(*)::int as n from "${t}"`))) as unknown as { rows: { n: number }[] };
    out[t] = r.rows[0]?.n ?? 0;
  }
  return out;
}

/** Backs up `open`, restores the copy into memory, and compares every season's fingerprint and every table's row count. */
/** Tables that can change while a backup is checked on a running site; skipped with `live: true`. */
const VOLATILE = new Set(["jobs", "audit_log", "admin_sessions"]);

export async function verifyBackup(open: OpenDb, file: string, opts: { live?: boolean } = {}) {
  const copy = await openDb({ url: "", dir: "", restoreFrom: await readBackup(file) });
  try {
    const seasons = compareFingerprints(await allFingerprints(open.db), await allFingerprints(copy.db));
    const a = await rowCounts(open);
    const b = await rowCounts(copy);
    const tables = TABLES.filter((t) => !(opts.live && VOLATILE.has(t))).map((t) => ({ table: t, original: a[t]!, restored: b[t]!, same: a[t] === b[t] }));
    return { ok: seasons.every((s) => s.same) && tables.every((t) => t.same), seasons, tables };
  } finally {
    await copy.close();
  }
}
