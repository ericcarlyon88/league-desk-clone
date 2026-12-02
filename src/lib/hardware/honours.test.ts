import { describe, expect, it } from "vitest";
import { RULES, naturalKey } from "./rules";
import { basicSeason, ctxOf, line } from "./rules/fixture.test-helper";
import { managersOfTheYear, seasonHonours } from "./honours";
import type { Line } from "./rules/types";

// Four clubs, two regular-season weeks (basicSeason). Each club starts a QB, an RB and a D/ST.
function lines(): Line[] {
  const out: Line[] = [];
  const pos = (week: number, club: number, id: number, pts: number, position: string, slot = position) =>
    out.push(line(week, club, id, pts, true, { position, slot, name: `${position} ${id}` }));
  for (const w of [1, 2]) {
    pos(w, 1, 101, 5000, "QB"); // club 1's QB is great
    pos(w, 2, 102, 1500, "QB");
    pos(w, 3, 103, 1400, "QB");
    pos(w, 4, 104, 1300, "QB");
    pos(w, 1, 201, 900, "RB");
    pos(w, 2, 202, 2500, "RB", w === 2 ? "FLEX" : "RB");
    pos(w, 3, 203, 800, "RB");
    pos(w, 4, 204, 700, "RB");
    pos(w, 1, 301, 4000, "D/ST"); // a huge defence: big points, but never MVP
    pos(w, 2, 302, 100, "D/ST");
    pos(w, 3, 303, 200, "D/ST");
    pos(w, 4, 304, 300, "D/ST");
  }
  return out;
}

describe("season honours", () => {
  it("MVP is the skill player who added the most wins; a defence never wins it", () => {
    const h = seasonHonours(basicSeason({ lines: lines() }))!;
    expect(h.mvp[0]!.playerId).toBe(101);
    expect(h.mvp.map((m) => m.position)).not.toContain("D/ST");
    expect(h.dst!.playerId).toBe(301);
  });

  it("picks First and Second Teams by started points, credited to the club he scored most for", () => {
    const h = seasonHonours(basicSeason({ lines: lines() }))!;
    const qb = h.picks.filter((p) => p.slot === "QB");
    expect(qb.map((p) => [p.team, p.player.playerId])).toEqual([[1, 101], [2, 102]]);
    expect(h.picks.filter((p) => p.slot === "RB" && p.team === 1).map((p) => p.player.playerId)).toEqual([202, 201]);
    expect(qb[0]!.player.clubId).toBe(1);
  });

  it("FLEX only takes players not already picked, and needs FLEX starts", () => {
    const h = seasonHonours(basicSeason({ lines: lines() }))!;
    // 202 had the only FLEX start but is already an RB pick.
    expect(h.picks.some((p) => p.slot === "FLEX")).toBe(false);
    expect(h.flexAvailable).toBe(false);
  });

  it("ignores sides with incomplete lineups and seasons without lines", () => {
    expect(seasonHonours(basicSeason())).toBeNull();
    const s = basicSeason({ lines: lines() });
    s.games = s.games.map((g) => (g.homeClubId === 1 || g.awayClubId === 1 ? { ...g, homeLineupComplete: g.homeClubId === 1 ? false : g.homeLineupComplete, awayLineupComplete: g.awayClubId === 1 ? false : g.awayLineupComplete } : g));
    expect(seasonHonours(s)!.mvp[0]!.playerId).not.toBe(101);
  });

  it("Manager of the Year is the best average rank of wins, points and all-play", () => {
    expect(managersOfTheYear(basicSeason())[0]!.clubId).toBe(1);
  });

  it("gives each All-League pick its own grant, even two from one club", () => {
    const ctx = ctxOf([basicSeason({ lines: lines() })]);
    const first = RULES["all-league-first"]!(ctx);
    expect(first.length).toBe(h(ctx).filter((p) => p.team === 1).length);
    expect(new Set(first.map(naturalKey)).size).toBe(first.length);
    expect(RULES["season-mvp"]!(ctx).map((d) => d.clubId)).toEqual([1]);
    expect(RULES["manager-of-the-year"]!(ctx).map((d) => d.clubId)).toEqual([1]);
  });
});

describe("season honours while a season is played", () => {
  it("gives nothing for an unfinished season unless asked for the races so far", () => {
    const open = basicSeason({ lines: lines(), complete: false, standingsThrough: 1 });
    expect(seasonHonours(open)).toBeNull();
    const so = seasonHonours(open, true)!;
    expect(so.final).toBe(false);
    expect(so.through).toBe(1);
    expect(managersOfTheYear(open)).toEqual([]);
    expect(managersOfTheYear(open, true).length).toBeGreaterThan(0);
  });

  it("names a player of the week for every week counted", () => {
    const h2 = seasonHonours(basicSeason({ lines: lines() }))!;
    expect(h2.weekStars.map((x) => x.week)).toEqual([1, 2]);
    expect(h2.weekStars.every((x) => ["QB", "RB", "WR", "TE"].includes(x.position))).toBe(true);
  });
});

const h = (ctx: ReturnType<typeof ctxOf>) => seasonHonours(ctx.seasons[0]!)!.picks;
