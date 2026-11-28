import { describe, expect, it } from "vitest";
import { fetchEspn } from "./client";

const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

describe("fetchEspn", () => {
  it("falls back to leagueHistory when the season address refuses, and unwraps its array", async () => {
    const calls: string[] = [];
    const fake = (async (url: string, init?: RequestInit) => {
      calls.push(url);
      expect((init?.headers as Record<string, string>).Cookie).toBe("espn_s2=S; SWID={W}");
      return url.includes("/seasons/") ? new Response("", { status: 401 }) : ok([{ seasonId: 2015 }]);
    }) as typeof fetch;
    const r = await fetchEspn("1", 2015, "view=mTeam", { espnS2: "S", swid: "{W}" }, fake);
    expect(r.json).toEqual({ seasonId: 2015 });
    expect(calls).toHaveLength(2);
  });

  it("says the cookies are the problem when both addresses refuse", async () => {
    const fake = (async () => new Response("", { status: 401 })) as unknown as typeof fetch;
    await expect(fetchEspn("1", 2015, "view=mTeam", {}, fake)).rejects.toThrow(/cookies/);
  });
});
