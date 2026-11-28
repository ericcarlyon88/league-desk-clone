/**
 * Database access. Uses Postgres when DATABASE_URL is set, otherwise PGlite (embedded Postgres) stored in
 * DATABASE_DIR, or in memory when that is empty too. Both run the same schema and the same migrations.
 */
import { mkdirSync } from "node:fs";
import path from "node:path";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

const MIGRATIONS = path.join(process.cwd(), "drizzle");

export async function openDb(opts: { url?: string; dir?: string } = {}): Promise<{ db: Db; close: () => Promise<void> }> {
  const url = opts.url ?? process.env.DATABASE_URL;
  if (url) {
    const { Pool } = await import("pg");
    const { drizzle } = await import("drizzle-orm/node-postgres");
    const { migrate } = await import("drizzle-orm/node-postgres/migrator");
    const pool = new Pool({ connectionString: url });
    const db = drizzle(pool, { schema });
    await migrate(db, { migrationsFolder: MIGRATIONS });
    return { db: db as unknown as Db, close: () => pool.end() };
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const dir = opts.dir ?? process.env.DATABASE_DIR;
  // PGlite creates only the last folder of the path; make the parents (e.g. data/ in data/pg) too.
  if (dir) mkdirSync(dir, { recursive: true });
  const client = dir ? new PGlite(dir) : new PGlite();
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: MIGRATIONS });
  return { db: db as unknown as Db, close: () => client.close() };
}

let shared: Promise<Db> | undefined;

/** The app's shared connection, opened and migrated once per server process. */
export function getDb(): Promise<Db> {
  shared ??= openDb().then(async (r) => {
    const { seedDefaults } = await import("./seed-defaults");
    await seedDefaults(r.db);
    return r.db;
  });
  return shared;
}
