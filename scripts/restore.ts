/**
 * npm run restore -- <backup.tar.gz> <new-folder>
 * Restores a backup into a NEW folder (never over the current database). Point DATABASE_DIR at it to use it.
 */
import { existsSync, readdirSync } from "node:fs";
import { openDb } from "../src/db/client";
import { readBackup } from "../src/lib/integrity/backup";
import { allFingerprints } from "../src/lib/integrity/fingerprint";

const [file, target] = process.argv.slice(2);
if (!file || !target) {
  console.error("Usage: npm run restore -- <backup.tar.gz> <new-folder>");
  process.exit(2);
}
if (existsSync(target) && readdirSync(target).length) {
  console.error(`${target} is not empty. Restore into a new folder.`);
  process.exit(2);
}
const open = await openDb({ url: "", dir: target, restoreFrom: await readBackup(file) });
const seasons = await allFingerprints(open.db);
await open.close();
console.log(`Restored ${seasons.size} seasons into ${target}. Set DATABASE_DIR=${target} to use it.`);
