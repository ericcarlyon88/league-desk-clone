import { describe, expect, it } from "vitest";
import { factCheck, numbersIn, problemsOf } from "./factcheck";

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

  // The week-12-style pack the checks below read: two games, standings and chances.
  const week = {
    games: [
      { winner: { team: "Flint Tropics", owner: "Andrew Malosh", points: "124.25", topScorer: { player: "Jonathan Taylor", points: "38.25" } }, loser: { team: "Who's Next?", owner: "Mark Jolly", points: "108.25", topScorer: { player: "Dak Prescott", points: "33.25" } }, margin: "16.00" },
      { winner: { team: "Personal Foul", owner: "Tara Bechtol", points: "176.00", topScorer: { player: "Jahmyr Gibbs", points: "52.25" } }, loser: { team: "Maize Rage", owner: "Jack Sweet", points: "146.50", topScorer: { player: "Blake Corum", points: "37.00" } }, margin: "29.50" },
    ],
    standingsAfterThisWeek: [
      { place: 1, team: "Flint Tropics", owner: "Andrew Malosh", record: "7-5", pointsFor: "1,693.75" },
      { place: 6, team: "Who's Next?", owner: "Mark Jolly", record: "6-6", pointsFor: "1,577.50" },
      { place: 7, team: "Personal Foul", owner: "Tara Bechtol", record: "5-7", pointsFor: "1,568.75" },
      { place: 9, team: "Maize Rage", owner: "Jack Sweet", record: "5-7", pointsFor: "1,420.25" },
    ],
    odds: [{ team: "Maize Rage", owner: "Jack Sweet", playoffChance: "<1%" }],
  };
  const pass = (t: string) => expect(problemsOf(factCheck(t, week, known))).toEqual([]);
  const fail = (t: string) => expect(factCheck(t, week, known).passed).toBe(false);

  it("holds swapped scores, a stat given to the wrong side, and a wrong record", () => {
    fail("Who's Next? beat Flint Tropics 124.25 to 108.25.");
    fail("Dak Prescott scored 38.25 for Mark Jolly.");
    fail("Jonathan Taylor went for 38.25 for Mark Jolly.");
    fail("Who's Next? is 7-5 after week 12.");
    fail("Maize Rage scored 176.00.");
  });

  it("holds a wrong place, a count that isn't in the data, and 1% for <1%", () => {
    fail("Personal Foul sits sixth.");
    fail("Flint Tropics have won three straight.");
    fail("Maize Rage have a 1% chance.");
  });

  it("passes the same facts written the usual ways", () => {
    pass("Flint Tropics beat Who's Next? 124.25 to 108.25.");
    pass("Mark Jolly's Who's Next? lost 108.25 to 124.25.");
    pass("Andrew Malosh's Flint Tropics got past Who's Next? 124.25 to 108.25. Jonathan Taylor went for 38.25.");
    pass("Mark Jolly got a strong 33.25 from Dak Prescott, but Flint Tropics won by 16.00.");
    pass("Flint Tropics sit first at 7-5 with 1,693.75. Who's Next? holds sixth at 6-6.");
    pass("Maize Rage have a <1% chance, under 1% by any reading.");
    pass("Personal Foul gets a shot at a 7-5 club.");
    pass("The visitors to Maize Rage are seventh.");
    pass("Mark Jolly's team is the only one below sixth place with 1,577.50 points.");
    pass("Personal Foul beat Maize Rage 176.00 to 146.50, and Jahmyr Gibbs had 52.25.");
  });
});
