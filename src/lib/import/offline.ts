/** Replays the ESPN responses saved under data/espn-raw/ (no network). */
import { existsSync } from "node:fs";
import { loadRaw, rawPath, RAW_DIR } from "@/lib/espn/raw-store";
import type { SeasonSource } from "./season";

const pad = (p: number) => String(p).padStart(2, "0");

export function offlineSource(root = RAW_DIR): SeasonSource {
  return {
    season: async (y) => ({ json: await loadRaw(y, "season", root) }),
    period: async (y, p) => ({ json: await loadRaw(y, `period-${pad(p)}`, root) }),
    transactions: async (y, p) => (existsSync(rawPath(y, `transactions-${pad(p)}`, root)) ? { json: await loadRaw(y, `transactions-${pad(p)}`, root) } : null),
    transactionsById: async (y) => (existsSync(rawPath(y, "transactions-by-id", root)) ? { json: await loadRaw(y, "transactions-by-id", root) } : null),
  };
}
