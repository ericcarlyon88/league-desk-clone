/**
 * The job worker, for a server running Postgres (set JOBS=off on the web server there). With the embedded database
 * the web server runs jobs itself (src/instrumentation.ts); stop the site before using this, as with the import.
 *
 *   npm run worker                      runs until stopped: every minute queues due recurring jobs and works the queue
 *   npm run worker -- --once            works every job that is due now, then exits
 *   npm run worker -- add <kind> [json] queues a job now, e.g. add test-job '{"fail":true}'
 *   npm run worker -- status            the last 20 jobs
 */
import { desc } from "drizzle-orm";
import { league } from "../src/config/league";
import { openDb } from "../src/db/client";
import { loadLeagueSetup } from "../src/lib/league-setup";
import { jobs } from "../src/db/schema";
import { HANDLERS, RECURRING, queueStartupJobs } from "../src/lib/jobs/handlers";
import { enqueue, queueRecurring, runOne } from "../src/lib/jobs/runner";

try {
  process.loadEnvFile(".env");
} catch {
  // no .env
}
const args = process.argv.slice(2);
const open = await openDb();
await loadLeagueSetup(open.db);
const tz = league().timezone;

async function drain() {
  await loadLeagueSetup(open.db); // pick up anything saved in Admin › League setup since the last round
  for (;;) {
    const r = await runOne(open, HANDLERS);
    if (!r) return;
    console.log(`${new Date().toISOString()}  ${r.kind}#${r.id}  ${r.outcome}${r.error ? `: ${r.error}` : ""}`);
  }
}

if (args[0] === "add" && args[1]) {
  if (!HANDLERS[args[1]]) throw new Error(`Unknown job kind ${args[1]}. Known: ${Object.keys(HANDLERS).join(", ")}`);
  const job = await enqueue(open.db, args[1], { payload: args[2] ? JSON.parse(args[2]) : null });
  console.log(`Queued ${args[1]} as job ${job?.id}.`);
  await open.close();
} else if (args[0] === "status") {
  for (const j of await open.db.select().from(jobs).orderBy(desc(jobs.id)).limit(20)) {
    console.log(`#${j.id} ${j.kind.padEnd(16)} ${j.status.padEnd(7)} tries ${j.attempts}/${j.maxAttempts}  due ${j.runAt.toISOString()}${j.lastError ? `  last error: ${j.lastError}` : ""}`);
  }
  await open.close();
} else if (args.includes("--once")) {
  await queueRecurring(open.db, RECURRING, tz);
  await drain();
  await open.close();
} else {
  console.log(`Worker started (${tz}). Ctrl+C to stop.`);
  await queueStartupJobs(open.db);
  let stopping = false;
  const stop = () => {
    stopping = true;
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
  while (!stopping) {
    try {
      for (const key of await queueRecurring(open.db, RECURRING, tz)) console.log(`${new Date().toISOString()}  queued ${key}`);
      await drain();
    } catch (err) {
      console.error(`${new Date().toISOString()}  worker error: ${err instanceof Error ? err.message : String(err)}`);
    }
    for (let i = 0; i < 60 && !stopping; i++) await new Promise((r) => setTimeout(r, 1000));
  }
  await open.close();
}
