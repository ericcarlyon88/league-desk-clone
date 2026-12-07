/**
 * npm run backup            back up the database to data/backups/ and prove the copy restores identically
 * npm run backup -- --no-check   just write the backup
 */
import { openDb } from "../src/db/client";
import { verifyBackup, writeBackup } from "../src/lib/integrity/backup";

try {
  process.loadEnvFile(".env");
} catch {
  // no .env
}
const open = await openDb();
const file = await writeBackup(open);
console.log(`Backup written: ${file}`);
let ok = true;
if (!process.argv.includes("--no-check")) {
  const r = await verifyBackup(open, file);
  for (const s of r.seasons) if (!s.same) console.log(`  season ${s.year}: DIFFERS after restore`);
  for (const t of r.tables) if (!t.same) console.log(`  table ${t.table}: ${t.original} rows, restored ${t.restored}`);
  console.log(r.ok ? `PASS: the backup restores to an identical database (${r.seasons.length} seasons, ${r.tables.length} tables).` : "FAIL: the restored copy differs.");
  ok = r.ok;
}
await open.close();
process.exit(ok ? 0 : 1);
