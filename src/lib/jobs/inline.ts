/** The worker loop run inside the web server: every minute, queue due recurring jobs and work the queue. */
import { league } from "@/config/league";
import { getOpenDb } from "@/db/client";
import { loadLeagueSetup } from "@/lib/league-setup";
import { HANDLERS, RECURRING, queueStartupJobs } from "./handlers";
import { queueRecurring, runOne } from "./runner";

const flag = globalThis as unknown as { __leagueDeskWorker?: boolean };

export function startInlineWorker(everyMs = 60_000) {
  if (flag.__leagueDeskWorker) return;
  flag.__leagueDeskWorker = true;
  let busy = false;
  let started = false;
  const tick = async () => {
    if (busy) return;
    busy = true;
    try {
      const open = await getOpenDb();
      await loadLeagueSetup(open.db);
      if (!started) {
        started = true;
        await queueStartupJobs(open.db);
      }
      await queueRecurring(open.db, RECURRING, league().timezone);
      for (let r = await runOne(open, HANDLERS); r; r = await runOne(open, HANDLERS)) {
        console.log(`[jobs] ${r.kind}#${r.id} ${r.outcome}${r.error ? `: ${r.error}` : ""}`);
      }
    } catch (err) {
      console.error(`[jobs] worker error: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      busy = false;
    }
  };
  setTimeout(tick, 5_000);
  setInterval(tick, everyMs).unref();
}
