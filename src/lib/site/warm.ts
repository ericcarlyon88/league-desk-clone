/**
 * Keeps the slow numbers ready so no visitor waits for them: the playoff simulation (20,000 seasons), the
 * back-test of past seasons on Playoff Chances (~2.5s), the clinched/eliminated check (~0.5s) and the players data. Both are memoised per verified week; this computes them in the web server's own process right after
 * it starts and again every few minutes, so a new week is ready soon after the data refresh that brings it.
 */
import { getDb } from "@/db/client";
import { buildLeague } from "./model";
import { seasonOdds } from "./odds";
import { siteBacktest } from "./backtest";
import { seasonClinch } from "./clinch";
import { getPlayers } from "./players";

const EVERY_MS = 3 * 60_000;
let running = false;

export async function warmCaches(): Promise<number> {
  if (running) return 0;
  running = true;
  const t = performance.now();
  try {
    const L = await buildLeague(await getDb());
    seasonOdds(L);
    siteBacktest(L);
    seasonClinch(L);
    await getPlayers(L);
  } catch (e) {
    console.error("warm-up failed:", e instanceof Error ? e.message : e);
  } finally {
    running = false;
  }
  return Math.round(performance.now() - t);
}

export function startWarming() {
  const tick = () => void warmCaches();
  setTimeout(tick, 2_000);
  setInterval(tick, EVERY_MS).unref?.();
}
