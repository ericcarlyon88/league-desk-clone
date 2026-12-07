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

export type OpenDb = {
  db: Db;
  close: () => Promise<void>;
  /** The embedded database, when PGlite is in use (for backups). */
  pglite?: import("@electric-sql/pglite").PGlite;
};

export async function openDb(opts: { url?: string; dir?: string; restoreFrom?: Blob } = {}): Promise<OpenDb> {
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
  const client = opts.restoreFrom
    ? new PGlite({ dataDir: dir || undefined, loadDataDir: opts.restoreFrom })
    : dir
      ? new PGlite(dir)
      : new PGlite();
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: MIGRATIONS });
  return { db: db as unknown as Db, close: () => client.close(), pglite: client };
}

/**
 * The app's shared connection (with its PGlite handle, for backups), opened and migrated once per server process.
 * Kept on globalThis because Next.js can load this module more than once (instrumentation, pages, actions), and two
 * PGlite instances on one folder would not see each other's writes.
 */
const holder = globalThis as unknown as { __leagueDeskDb?: Promise<OpenDb> };

export function getOpenDb(): Promise<OpenDb> {
  holder.__leagueDeskDb ??= openDb().then(async (r) => {
    // League setup's saved values go in force before anything reads the league's settings.
    const { loadLeagueSetup } = await import("@/lib/league-setup");
    await loadLeagueSetup(r.db);
    const { seedDefaults } = await import("./seed-defaults");
    await seedDefaults(r.db);
    return r;
  });
  return holder.__leagueDeskDb;
}

export async function getDb(): Promise<Db> {
  return (await getOpenDb()).db;
}
