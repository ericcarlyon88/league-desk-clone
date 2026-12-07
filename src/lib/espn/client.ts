/**
 * ESPN fantasy API client. Every good response is saved to disk (see raw-store) so the import can be replayed
 * offline and audited later. Cookies are read from the environment and never written anywhere.
 */
export const BASE = "https://lm-api-reads.fantasy.espn.com/apis/v3/games/ffl";

export type EspnAuth = { espnS2?: string; swid?: string };

export function espnUrls(leagueId: string, season: number, query: string): string[] {
  return [
    `${BASE}/seasons/${season}/segments/0/leagues/${leagueId}?${query}`,
    `${BASE}/leagueHistory/${leagueId}?seasonId=${season}&${query}`,
  ];
}

function headers(auth: EspnAuth): Record<string, string> {
  const h: Record<string, string> = { Accept: "application/json", "User-Agent": "league-desk-importer" };
  const cookies = [auth.espnS2 && `espn_s2=${auth.espnS2}`, auth.swid && `SWID=${auth.swid}`].filter(Boolean);
  if (cookies.length) h.Cookie = cookies.join("; ");
  return h;
}

/** leagueHistory answers with an array of one season; unwrap it. */
export function unwrap(json: unknown): unknown {
  return Array.isArray(json) ? json[0] : json;
}

export async function fetchEspn(
  leagueId: string,
  season: number,
  query: string,
  auth: EspnAuth,
  fetchImpl: typeof fetch = fetch,
  extraHeaders: Record<string, string> = {},
): Promise<{ json: unknown; text: string; url: string }> {
  const errors: string[] = [];
  for (const url of espnUrls(leagueId, season, query)) {
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const res = await fetchImpl(url, { headers: { ...headers(auth), ...extraHeaders }, signal: AbortSignal.timeout(30_000) });
        if (res.status === 401 || res.status === 403) {
          errors.push(`${res.status} (cookies missing or expired)`);
          break;
        }
        if (res.status === 404) {
          errors.push("404");
          break;
        }
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const text = await res.text();
        const json = unwrap(JSON.parse(text));
        if (!json || typeof json !== "object") throw new Error("empty response");
        return { json, text, url };
      } catch (err) {
        if (attempt === 3) errors.push(String(err));
        else await new Promise((r) => setTimeout(r, 1000 * attempt));
      }
    }
  }
  throw new Error(`ESPN did not return ${season} (${query}): ${errors.join("; ")}`);
}
