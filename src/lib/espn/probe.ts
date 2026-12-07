/**
 * League setup's connection check: asks ESPN for the league's newest season and reads back what the setup page
 * needs (ESPN's league name, the seasons it has, divisions and members). Read-only; nothing is imported.
 */
import { fetchEspn, type EspnAuth } from "./client";
import { parseSeason } from "./normalize";

export type LeagueProbe = {
  leagueId: string;
  season: number;
  name: string | null;
  /** Every season ESPN lists for the league, oldest first (its previousSeasons plus the one read). */
  seasons: number[];
  teams: number;
  divisions: { id: number; name: string }[];
  members: { espnMemberId: string; displayName: string }[];
  checkedAt: string;
};

/** Pulls the league id out of whatever was pasted: the number itself or a league page address (…leagueId=243008…). */
export function parseLeagueId(input: string): string | null {
  const s = input.trim();
  if (/^\d{1,12}$/.test(s)) return s;
  const m = /[?&]leagueId=(\d{1,12})\b/i.exec(s);
  return m ? m[1]! : null;
}

/** Reads the parts of a season response the setup page shows. */
export function readProbe(leagueId: string, season: number, json: unknown, now = new Date()): LeagueProbe {
  const r = (json ?? {}) as { settings?: { name?: unknown }; status?: { previousSeasons?: unknown } };
  const parsed = parseSeason(json);
  const prev = Array.isArray(r.status?.previousSeasons) ? r.status!.previousSeasons.filter((y): y is number => Number.isInteger(y)) : [];
  const seasons = [...new Set([...prev, season])].sort((a, b) => a - b);
  return {
    leagueId,
    season,
    name: typeof r.settings?.name === "string" && r.settings.name.trim() ? r.settings.name.trim() : null,
    seasons,
    teams: parsed.teams.length,
    divisions: parsed.divisions,
    members: parsed.members,
    checkedAt: now.toISOString(),
  };
}

/** Tries this season, then last season (a league that hasn't renewed yet has no current one). */
export async function probeLeague(leagueId: string, auth: EspnAuth, thisSeason: number, fetchImpl: typeof fetch = fetch): Promise<LeagueProbe> {
  let firstError: unknown;
  for (const year of [thisSeason, thisSeason - 1]) {
    try {
      const r = await fetchEspn(leagueId, year, "view=mSettings&view=mTeam&view=mStatus", auth, fetchImpl);
      return readProbe(leagueId, year, r.json);
    } catch (err) {
      firstError ??= err;
    }
  }
  const msg = firstError instanceof Error ? firstError.message : String(firstError);
  if (/401|403|cookies/i.test(msg)) throw new Error("ESPN refused: this looks like a private league, and the cookies are missing, wrong or expired. Paste fresh espn_s2 and SWID values.");
  if (/404/.test(msg)) throw new Error(`ESPN has no league ${leagueId}. Check the league ID.`);
  throw new Error(`ESPN didn't answer: ${msg}`);
}
