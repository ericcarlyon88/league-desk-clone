/**
 * Starts the job worker inside the web server (Next.js calls register() once per server process).
 * With the embedded database (PGlite) this is the only safe place for it: one process may open the database folder.
 * On the VM with Postgres the worker can run as its own service instead; set JOBS=off for the web server then.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.JOBS === "off" || process.env.NEXT_PHASE === "phase-production-build") return;
  const { startInlineWorker } = await import("./lib/jobs/inline");
  startInlineWorker();
}
