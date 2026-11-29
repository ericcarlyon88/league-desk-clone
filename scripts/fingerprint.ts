/**
 * Prints each season's fingerprint (a hash of every row pages and articles read), or compares two databases.
 *
 *   npm run fingerprint                         this database (DATABASE_URL, or PGlite in DATABASE_DIR)
 *   npm run fingerprint -- --compare <url>      this database against another Postgres database; exit 1 if any differ
 *
 * Run it on the PC and on the server: the same hashes prove the server holds exactly the verified data.
 */
import { openDb } from "../src/db/client";
import { allFingerprints, compareFingerprints } from "../src/lib/integrity/fingerprint";

try {
  process.loadEnvFile(".env");
} catch {
  // no .env
}
const args = process.argv.slice(2);
const mine = await openDb();
const a = await allFingerprints(mine.db);
await mine.close();

if (args[0] === "--compare" && args[1]) {
  const other = await openDb({ url: args[1] });
  const b = await allFingerprints(other.db);
  await other.close();
  const rows = compareFingerprints(a, b);
  for (const r of rows) console.log(`${r.year}  ${r.same ? "same" : "DIFFERENT"}`);
  // Two empty databases (a fresh server before its data is loaded) are identical too.
  const ok = rows.every((r) => r.same);
  console.log(ok ? `PASS: ${rows.length} season(s) identical.` : "FAIL: see the seasons marked DIFFERENT.");
  process.exit(ok ? 0 : 1);
}
for (const [year, hash] of a) console.log(`${year}  ${hash.slice(0, 16)}`);
console.log(`${a.size} seasons. Compare these lines with the same command on the other machine.`);
