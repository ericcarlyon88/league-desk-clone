/**
 * Starts the job worker inside the web server (Next.js calls register() once per server process).
 * With the embedded database (PGlite) this is the only safe place for it: one process may open the database folder.
 * On the VM with Postgres the worker can run as its own service instead; set JOBS=off for the web server then.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NEXT_PHASE === "phase-production-build") return;
  if (process.env.JOBS !== "off") {
    const { startInlineWorker } = await import("./lib/jobs/inline");
    startInlineWorker();
  }
  // Compute the playoff chances and players data now, not on the first visit (and keep them fresh).
  const { startWarming } = await import("./lib/site/warm");
  startWarming();
  // First run: print the setup code for /admin/setup in this window.
  const [{ getDb }, { needsSetup, setupCode }] = await Promise.all([import("./db/client"), import("./lib/auth/setup")]);
  if (await needsSetup(await getDb())) setupCode();
}
