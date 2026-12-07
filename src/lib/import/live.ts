/** Live ESPN sources: every response is saved under data/espn-raw/ so it can be replayed offline later. */
import { createHash } from "node:crypto";
import { fetchEspn, type EspnAuth } from "@/lib/espn/client";
import { espnAuth } from "@/lib/league-setup";
import { loadRaw, saveRaw } from "@/lib/espn/raw-store";
import { TRANSACTION_VIEWS, TRANSACTIONS_BY_ID, transactionIdHeader } from "@/lib/espn/transactions";
import { PLAYER_INFO_QUERY, playerFilterHeader, type AthleteLookup, type PlayerLookup } from "./player-names";
import { PERIOD_VIEWS, SEASON_VIEWS, type SeasonSource } from "./season";

const pad = (p: number) => String(p).padStart(2, "0");

/** The ESPN cookies to send: saved in Admin › League setup, else ESPN_S2 / ESPN_SWID from the environment. */
export function espnAuthFromEnv(): EspnAuth {
  return espnAuth();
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
    transactionsById: async (y, ids) => {
      try {
        const r = await fetchEspn(leagueId, y, TRANSACTIONS_BY_ID, auth, fetch, transactionIdHeader(ids));
        return { json: r.json, saved: await saveRaw(y, "transactions-by-id", r.text) };
      } catch {
        return null;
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

/**
 * ESPN's public NFL athlete record, for players no longer in the fantasy pool. Saved under data/espn-raw/0/athlete-<id>.json
 * so an offline import replays it.
 */
export function athleteLookup(offline: boolean, fetchImpl: typeof fetch = fetch): AthleteLookup {
  return async (id) => {
    const name = `athlete-${id}`;
    try {
      if (offline) return await loadRaw(0, name);
      const res = await fetchImpl(`https://site.web.api.espn.com/apis/common/v3/sports/football/nfl/athletes/${id}`, {
        headers: { Accept: "application/json", "User-Agent": "league-desk-importer" },
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) return null;
      const text = await res.text();
      await saveRaw(0, name, text);
      return JSON.parse(text);
    } catch {
      return null;
    }
  };
}
