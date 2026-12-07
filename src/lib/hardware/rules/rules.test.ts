import { setLeagueOverrides } from "@/config/league";
import { describe, expect, it } from "vitest";
import spec from "../../../../hardware-design/awards-spec.json";
import { RULES } from "./index";
import { SEASON_RULES } from "./season";
import { WEEKLY_RULES } from "./weekly";
import { CAREER_RULES } from "./career";
import { HONOUR_RULES } from "./honours";
import { basicSeason, ctxOf, game, line, season } from "./fixture.test-helper";

const run = (id: string, ctx = ctxOf([basicSeason()])) => RULES[id]!(ctx);
const clubs = (id: string, ctx?: Parameters<typeof run>[1]) => run(id, ctx).map((d) => d.clubId).sort();

describe("award rules: coverage", () => {
  it("has exactly one rule for every award in the approved spec", () => {
    const ids = (spec as { awards: { id: string }[] }).awards.map((a) => a.id).sort();
    expect(Object.keys(RULES).sort()).toEqual(ids);
    expect(Object.keys(SEASON_RULES).length + Object.keys(WEEKLY_RULES).length + Object.keys(CAREER_RULES).length + Object.keys(HONOUR_RULES).length).toBe(70);
  });
});

describe("season awards", () => {
  it("Champs Cup and Runner-up come from the final and must match ESPN", () => {
    expect(clubs("the-champs-cup")).toEqual([1]);
    expect(clubs("runner-up")).toEqual([2]);
    // ESPN says someone else won: no grant.
    expect(clubs("the-champs-cup", ctxOf([basicSeason({ championClubId: 3 })]))).toEqual([]);
  });

  it("nothing that needs the playoffs is given before the season is complete", () => {
    const open = ctxOf([basicSeason({ complete: false, championClubId: null })]);
    expect(run("the-champs-cup", open)).toEqual([]);
    expect(run("the-sacko", open)).toEqual([]);
  });

  it("Sacko is ESPN's last place", () => {
    expect(clubs("the-sacko")).toEqual([4]);
  });

  it("Points Title shares exact ties", () => {
    // Clubs 1 and 3 both score 190.00 over the two weeks; 2 and 4 score 170.00.
    const s = season({ games: [game(1, 1, 2, 10000, 9000), game(1, 3, 4, 10000, 9000), game(2, 1, 4, 9000, 8000), game(2, 3, 2, 9000, 8000)] });
    expect(clubs("points-title", ctxOf([s]))).toEqual([1, 3]);
  });

  it("Regular Season Crown breaks a record tie with ESPN's #1 seed", () => {
    const s = season({ games: [game(1, 1, 2, 10000, 9000), game(1, 3, 4, 10000, 9000), game(2, 1, 4, 10000, 9000), game(2, 3, 2, 10000, 9000)] });
    s.teams[2]!.seed = 1;
    s.teams[0]!.seed = 2;
    expect(clubs("regular-season-crown", ctxOf([s]))).toEqual([3]);
  });

  it("Biggest Beatdown and Body Bag are two sides of the same game", () => {
    expect(clubs("biggest-beatdown")).toEqual([1]);
    expect(clubs("body-bag")).toEqual([3]);
  });

  it("Top Seed Flop only when the #1 seed loses its first playoff game", () => {
    expect(run("top-seed-flop")).toEqual([]);
    const s = basicSeason();
    s.games[4] = game(3, 1, 2, 11000, 12000, { isPlayoff: true, playoffTier: "WINNERS_BRACKET" });
    s.championClubId = 2;
    expect(clubs("top-seed-flop", ctxOf([s]))).toEqual([1]);
  });

  it("Sharpest Manager skips a season with any incomplete lineup", () => {
    const lines = [1, 2].flatMap((w) => [1, 2, 3, 4].flatMap((c) => [line(w, c, c * 100 + w, 1000 * c, true), line(w, c, c * 100 + w + 50, 500, false)]));
    expect(run("sharpest-manager", ctxOf([basicSeason({ lines })])).length).toBeGreaterThan(0);
    const s = basicSeason({ lines });
    s.games[0] = { ...s.games[0]!, homeLineupComplete: false };
    expect(run("sharpest-manager", ctxOf([s]))).toEqual([]);
  });
});

describe("weekly awards", () => {
  it("Gameball goes to the week's top score; ties share", () => {
    const ds = run("gameball");
    expect(ds.filter((d) => d.week === 1).map((d) => d.clubId)).toEqual([1]);
    const tie = season({ games: [game(1, 1, 2, 12000, 9000), game(1, 3, 4, 12000, 8000)] });
    expect(run("gameball", ctxOf([tie])).map((d) => d.clubId).sort()).toEqual([1, 3]);
  });

  it("Photo Finish and Bad Beat: margins under 1.00", () => {
    expect(run("photo-finish").map((d) => [d.clubId, d.week])).toEqual([[2, 2]]);
    expect(run("bad-beat").map((d) => [d.clubId, d.week])).toEqual([[4, 2]]);
  });

  it("Big Number uses the locked line", () => {
    expect(run("big-number", ctxOf([basicSeason()], { thresholds: { bigNumberCenti: 13000, monsterGameCenti: 4000, careerPoints: [1, 2, 3] } })).map((d) => d.clubId).sort()).toEqual([1, 1]);
  });

  it("Monster Game and Goose Egg skip incomplete lineups", () => {
    const lines = [line(1, 1, 7, 4500, true), line(1, 2, 8, 0, true)];
    const s = basicSeason({ lines, coverage: "partial" });
    expect(run("monster-game", ctxOf([s])).map((d) => d.clubId)).toEqual([1]);
    expect(run("goose-egg", ctxOf([s])).map((d) => d.clubId)).toEqual([2]);
    s.games[0] = { ...s.games[0]!, homeLineupComplete: false, awayLineupComplete: false };
    expect(run("monster-game", ctxOf([s]))).toEqual([]);
    expect(run("goose-egg", ctxOf([s]))).toEqual([]);
  });

  it("Benchwarmer: a bench player outscored every starter", () => {
    const lines = [line(1, 1, 1, 2000, true), line(1, 1, 2, 2500, false)];
    expect(run("benchwarmer", ctxOf([basicSeason({ lines })])).map((d) => d.clubId)).toEqual([1]);
  });

  it("Hot Streak: one grant per streak of five", () => {
    const games = [1, 2, 3, 4, 5, 6].map((w) => game(w, 1, 2, 12000, 10000));
    const s = season({ regularWeeks: 6, standingsThrough: 6, games, complete: false });
    const d = run("hot-streak", ctxOf([s]));
    expect(d).toHaveLength(1);
    expect(d[0]!.week).toBe(5);
  });
});

describe("career awards", () => {
  it("Career Wins steps are each their own grant, in the week reached", () => {
    const d = run("career-wins");
    expect(d.filter((x) => x.ownerId === 10).map((x) => [x.step, x.week])).toEqual([["bronze", 2]]);
  });

  it("Original (Founder tier) goes to founding owners still playing", () => {
    expect(clubs("original")).toEqual([1, 2, 3, 4]);
    // Only founders still playing in the newest season.
    const later = season({ year: 2021, teams: [1, 3].map((c) => ({ clubId: c, ownerId: c * 10, seed: c, finalRank: c, divisionId: null })) });
    expect(run("original", ctxOf([basicSeason(), later])).map((d) => d.clubId).sort()).toEqual([1, 3]);
  });

  it("Landlord is per rival", () => {
    const games = Array.from({ length: 10 }, (_, i) => game(i + 1, 1, 2, 12000, 10000));
    const s = season({ regularWeeks: 10, standingsThrough: 10, games });
    const d = run("landlord", ctxOf([s]));
    expect(d).toHaveLength(1);
    expect(d[0]!.rivalOwnerId).toBe(20);
  });
});

describe("banner rules", () => {
  // Clubs 1 and 3 in East (id 0), 2 and 4 in West (id 1). basicSeason: 1 is 2-0, 3 is 1-1, 2 is 1-1, 4 is 0-2.
  const divided = () =>
    basicSeason({
      teams: [1, 2, 3, 4].map((c) => ({ clubId: c, ownerId: c * 10, seed: c, finalRank: c, divisionId: c % 2 ? 0 : 1 })),
      divisions: [{ id: 0, name: "East" }, { id: 1, name: "West" }],
    });
  it("gives each named division's winner its own banner", () => {
    const ctx = ctxOf([divided()]);
    expect(clubs("division-banner-east", ctx)).toEqual([1]);
    expect(clubs("division-banner-west", ctx)).toEqual([2]);
    expect(run("division-banner-east", ctx)[0]!.reason).toMatch(/^Won the East division, 2-0/);
  });
  it("matches Division Title's winners exactly", () => {
    const ctx = ctxOf([divided()]);
    const banners = [...clubs("division-banner-east", ctx), ...clubs("division-banner-west", ctx)].sort();
    expect(banners).toEqual(clubs("division-title", ctx));
  });
  it("gives nothing to a league without those divisions", () => {
    expect(run("division-banner-east")).toEqual([]);
  });
  it("follows a league's own division names (League setup)", () => {
    setLeagueOverrides({ divisionNames: { east: "North", west: "South" } });
    try {
      const named = () => ({ ...divided(), divisions: [{ id: 0, name: "North" }, { id: 1, name: "South" }] });
      const ctx = ctxOf([named()]);
      expect(clubs("division-banner-east", ctx)).toEqual([1]);
      expect(clubs("division-banner-west", ctx)).toEqual([2]);
      expect(run("division-banner-east", ctx)[0]!.reason).toMatch(/^Won the North division/);
      // An East/West season gives nothing to a league that calls its divisions North and South.
      expect(clubs("division-banner-east", ctxOf([divided()]))).toEqual([]);
    } finally {
      setLeagueOverrides({});
    }
  });
  it("hangs the league champion's banner on the same team as The Champs Cup", () => {
    expect(clubs("champion-banner")).toEqual(clubs("the-champs-cup"));
    expect(clubs("champion-banner")).toEqual([1]);
  });
});

describe("founder banner", () => {
  it("goes to exactly the owners who hold Original", () => {
    const first = season({ year: 2019 });
    const now = season({ year: 2020, teams: [1, 2].map((c) => ({ clubId: c, ownerId: c * 10, seed: c, finalRank: c, divisionId: null })) });
    const ctx = ctxOf([first, now]);
    expect(clubs("founder-banner", ctx)).toEqual(clubs("original", ctx));
    expect(clubs("founder-banner", ctx)).toEqual([1, 2]);
  });
});
