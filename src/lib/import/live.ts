/** Live ESPN sources: every response is saved under data/espn-raw/ so it can be replayed offline later. */
import { createHash } from "node:crypto";
import { fetchEspn, type EspnAuth } from "@/lib/espn/client";
import { loadRaw, saveRaw } from "@/lib/espn/raw-store";
import { TRANSACTION_VIEWS } from "@/lib/espn/transactions";
import { PLAYER_INFO_QUERY, playerFilterHeader, type PlayerLookup } from "./player-names";
import { PERIOD_VIEWS, SEASON_VIEWS, type SeasonSource } from "./season";

const pad = (p: number) => String(p).padStart(2, "0");

export function espnAuthFromEnv(): EspnAuth {
  return { espnS2: process.env.ESPN_S2, swid: process.env.ESPN_SWID };
}

export function liveSource(leagueId: string, auth: EspnAuth): SeasonSource {
  return {
    season: async (y) => {
      const r = await fetchEspn(leagueId, y, SEASON_VIEWS, auth);
      return { json: r.json, saved: await saveRaw(y, "season", r.text) };
    },
    period: async (y, p) => {
      const r = await fetchEspn(leagueId, y, PERIOD_VIEWS(p), auth);
      return { json: r.json, saved: await saveRaw(y, `period-${pad(p)}`, r.text) };
    },
    transactions: async (y, p) => {
      try {
        const r = await fetchEspn(leagueId, y, TRANSACTION_VIEWS(p), auth);
        return { json: r.json, saved: await saveRaw(y, `transactions-${pad(p)}`, r.text) };
      } catch {
        return null; // ESPN keeps no moves for some old seasons; the season result says "none"
      }
    },
  };
}

const batchName = (ids: number[]) => `players-${createHash("sha256").update(ids.join(",")).digest("hex").slice(0, 12)}`;

/** Player-name lookups, live (and saved) or replayed from the saved answers. */
export function playerLookup(leagueId: string, auth: EspnAuth, offline: boolean): PlayerLookup {
  return async (season, ids) => {
    try {
      if (offline) return await loadRaw(season, batchName(ids));
      const r = await fetchEspn(leagueId, season, PLAYER_INFO_QUERY, auth, fetch, playerFilterHeader(ids));
      await saveRaw(season, batchName(ids), r.text);
      return r.json;
    } catch {
      return null;
    }
  };
}
