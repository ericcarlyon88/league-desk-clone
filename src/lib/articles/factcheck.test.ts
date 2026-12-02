import { describe, expect, it } from "vitest";
import { factCheck, numbersIn } from "./factcheck";

const facts = {
  week: 12,
  games: [{ winner: { team: "Flint Tropics", owner: "Andrew Malosh", points: "124.25", topScorer: { player: "Josh Allen", points: "33.18" } }, loser: { team: "Who's Next?", owner: "Mark Jolly", points: "108.25" }, margin: "16.00" }],
  standingsAfter: [{ rank: 1, team: "Flint Tropics", record: "7-5", pointsFor: "1,693.75" }],
  playoffChance: ">99%",
};
const known = ["Flint Tropics", "Who's Next?", "Andrew Malosh", "Mark Jolly", "Josh Allen", "Patrick Mahomes", "Xtra Lrg.Scooter"];

describe("article fact check", () => {
  it("reads scores, records, thousands and percentages as written", () => {
    expect(numbersIn("Won 124.25 to 108.25, now 7-5 with 1,693.75 points and a >99% chance")).toEqual(["124.25", "108.25", "7-5", "1693.75", "99%"]);
  });

  it("passes an article that uses only the facts", () => {
    const r = factCheck("Flint Tropics beat Who's Next? 124.25 to 108.25 in week 12. Josh Allen had 33.18 for Andrew Malosh, who sits 1st at 7-5 with 1,693.75 points.", facts, known);
    expect(r.passed).toBe(true);
    expect(r.checked).toBeGreaterThan(5);
    expect(r.names).toBe(4);
  });

  it("holds an article with a planted wrong number", () => {
    const r = factCheck("Flint Tropics won 124.50 to 108.25.", facts, known);
    expect(r.passed).toBe(false);
    expect(r.badNumbers).toEqual(["124.50"]);
  });

  it("holds an article naming a league player or team that isn't in this week's facts", () => {
    const r = factCheck("Patrick Mahomes and Xtra Lrg.Scooter loomed.", facts, known);
    expect(r.passed).toBe(false);
    expect(r.badNames.length).toBe(2);
  });
});
