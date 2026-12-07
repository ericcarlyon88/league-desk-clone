import { describe, expect, it } from "vitest";
import { game, line, season } from "./rules/fixture.test-helper";
import { seasonHonours } from "./honours";
import { playerAwards } from "./player-awards";
import type { Line, SeasonCtx } from "./rules/types";

const WEEKS = 6;

/** Four clubs, six regular weeks and a final in week 7 (club 1 beats club 2). `starts` = playerId → [club, position, pts] per season. */
function year(y: number, starts: Record<number, [number, string, number] | null>, over: Partial<SeasonCtx> = {}): SeasonCtx {
  const games = [];
  for (let w = 1; w <= WEEKS; w++) games.push(game(w, 1, 2, 12000 + w, 10000), game(w, 3, 4, 11000, 9000 + w));
  games.push(game(WEEKS + 1, 1, 2, 15000, 12000, { isPlayoff: true, playoffTier: "WINNERS_BRACKET" }));
  const lines: Line[] = [];
  for (let w = 1; w <= WEEKS + 1; w++) {
    for (const c of [1, 2, 3, 4]) {
      lines.push(line(w, c, 100 + c, 1500, true, { position: "QB", slot: "QB", name: `QB ${c}` }));
      lines.push(line(w, c, 200 + c, 500, true, { position: "RB", slot: "RB", name: `RB ${c}` }));
      lines.push(line(w, c, 300 + c, 400, true, { position: "WR", slot: "WR", name: `WR ${c}` }));
    }
    for (const [id, v] of Object.entries(starts)) {
      if (!v) continue;
      const [club, position, pts] = v;
      if (w > WEEKS && club > 2) continue;
      lines.push(line(w, club, Number(id), pts, true, { position, slot: position, name: `P${id}` }));
    }
  }
  return season({ year: y, regularWeeks: WEEKS, standingsThrough: WEEKS, decidedThrough: WEEKS + 1, games, lines, ...over });
}

function run(seasons: SeasonCtx[], monster = 4000) {
  const h = new Map(seasons.map((s) => [s.year, seasonHonours(s, true)]));
  return playerAwards(seasons, h, monster);
}
const of = (xs: ReturnType<typeof run>, id: string, y?: number) => xs.filter((x) => x.awardId === id && (y == null || x.season === y));

describe("player awards", () => {
  // 500 (RB): 6 starts in 2018, none in 2019, back in 2020. 700 (RB): a new arrival in 2020, worth more.
  // 600 (WR): started every year (no down year).
  const seasons = [
    year(2018, { 500: [3, "RB", 2000], 600: [4, "WR", 1200] }),
    year(2019, { 600: [4, "WR", 1200] }),
    year(2020, { 500: [3, "RB", 2600], 600: [4, "WR", 1300], 700: [2, "RB", 3000], 101: null }),
  ];
  const all = run(seasons);

  it("Comeback Player of the Year needs a real down year after a real prior season", () => {
    const c = of(all, "comeback-player-of-the-year");
    expect(c.map((x) => [x.season, x.playerId])).toEqual([[2020, 500]]);
    expect(c[0]!.note).toContain("0 starts in 2019");
  });

  it("no comeback when the down year has an incomplete lineup", () => {
    const gap = seasons.map((s) => (s.year === 2019 ? { ...s, games: s.games.map((g, i) => (i === 0 ? { ...g, awayLineupComplete: false } : g)) } : s));
    expect(of(run(gap), "comeback-player-of-the-year")).toEqual([]);
  });

  it("Offensive Player of the Year is the best RB/WR/TE by Wins Added, never the MVP", () => {
    const mvp = of(all, "season-mvp", 2020)[0]!;
    const opoy = of(all, "offensive-player-of-the-year", 2020);
    expect(opoy).toHaveLength(1);
    expect(["RB", "WR", "TE"]).toContain(opoy[0]!.position);
    expect(opoy[0]!.playerId).not.toBe(mvp.playerId);
  });

  it("Finals MVP is the champion's top starter in the title game", () => {
    const f = of(all, "finals-mvp");
    expect(f.every((x) => x.clubId === 1 && x.week === WEEKS + 1)).toBe(true);
    expect(f.map((x) => x.season)).toEqual([2018, 2019, 2020]);
  });

  it("no Finals MVP when the champion's final lineup is incomplete or the champion isn't ESPN's", () => {
    const s = year(2020, {});
    const bad = { ...s, games: s.games.map((g) => (g.isPlayoff ? { ...g, homeLineupComplete: false } : g)) };
    expect(of(run([bad]), "finals-mvp")).toEqual([]);
    expect(of(run([{ ...s, championClubId: 2 }]), "finals-mvp")).toEqual([]);
  });

  it("Player of the Week: one per counted regular-season week", () => {
    expect(of(all, "player-of-the-week", 2020).map((x) => x.week)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it("Monster Game credits every 40-point start, even two on one roster in a week, playoffs included", () => {
    const s = year(2021, { 801: [1, "WR", 4100], 802: [1, "RB", 4000], 803: [2, "TE", 3999] });
    const m = of(run([s]), "monster-game");
    expect(new Set(m.map((x) => x.playerId))).toEqual(new Set([801, 802]));
    expect(m.filter((x) => x.week === 1)).toHaveLength(2);
    expect(m.some((x) => x.week === WEEKS + 1 && x.note === "Playoffs")).toBe(true);
  });

  it("a season still being played gives weekly awards so far, no season awards", () => {
    const open = year(2022, { 600: [4, "WR", 1200] }, { complete: false, standingsThrough: 3, decidedThrough: 3, championClubId: null });
    open.games = open.games.filter((g) => g.matchupPeriod <= 3);
    const r = run([open]);
    expect(of(r, "player-of-the-week").map((x) => x.week)).toEqual([1, 2, 3]);
    expect(r.filter((x) => x.week === null)).toEqual([]);
    expect(of(r, "finals-mvp")).toEqual([]);
  });
});
