/**
 * Keeps the slow numbers ready so no visitor waits for them: the league model and trophy holdings (shared between
 * visits, src/lib/data/shared.ts), the playoff simulation (20,000 seasons), the back-test of past seasons on Playoff
 * Chances (~2.5s), the clinched/eliminated check (~0.5s), the season honours and the players data. Each is kept per
 * database version; this computes them in the web server's own process right after it starts, then checks every
 * 30 seconds (one tiny query) and works them out again soon after anything in the database changes, such as a refresh.
 */
import { getDb } from "@/db/client";
import { dataVersion, shared } from "@/lib/data/shared";
import { loadHoldings } from "@/lib/hardware/holdings";
import { getSeasonHonours } from "@/lib/hardware/honours-data";
import { buildLeague } from "./model";
import { seasonOdds } from "./odds";
import { siteBacktest } from "./backtest";
import { seasonClinch } from "./clinch";
import { getPlayers } from "./players";

const EVERY_MS = 30_000;
let running = false;
let warmed: string | null = null;

export async function warmCaches(): Promise<number> {
  if (running) return 0;
  running = true;
  const t = performance.now();
  try {
    const db = await getDb();
    const v = await dataVersion(db);
    if (v === warmed) return 0;
    const L = await shared(db, "league", () => buildLeague(db), v);
    await shared(db, "loadHoldings", () => loadHoldings(db), v);
    seasonOdds(L);
    siteBacktest(L);
    seasonClinch(L);
    await getPlayers(L);
    await getSeasonHonours(db);
    // Warming can itself write (the honours are saved once worked out); that write moves the version, so
    // the next check warms once more and then settles.
    warmed = v;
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
