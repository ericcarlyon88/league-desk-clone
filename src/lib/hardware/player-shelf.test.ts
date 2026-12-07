import { describe, expect, it } from "vitest";
import { PLAYER_AWARD_IDS, type PlayerAward, type PlayerAwardId } from "./player-awards";
import { badgeStep, displayOf, recipientOf, resolveShelf, seasonHonourLabels } from "./player-shelf";

const win = (awardId: PlayerAwardId, season: number, week: number | null = null, clubId = 1): PlayerAward => ({ awardId, season, week, playerId: 9, name: "P", position: "RB", clubId, pts: 2000, note: "" });
const defs = PLAYER_AWARD_IDS.map((id) => ({ id, name: id, status: "enabled" }));
const shelf = (won: PlayerAward[], d = defs) => resolveShelf(won, d, PLAYER_AWARD_IDS);

describe("player shelf", () => {
  it("reads each award's row and recipient from the spec", () => {
    expect(displayOf("season-mvp").shelf).toBe("tier1-marquee");
    expect(displayOf("all-league-first").shelf).toBe("tier2-yearly");
    expect(displayOf("player-of-the-week").shelf).toBe("tier3-counter");
    expect(recipientOf("finals-mvp")).toBe("player");
    expect(recipientOf("season-mvp")).toBe("both");
    expect(recipientOf("the-sacko")).toBe("owner");
  });

  it("marquee wins are one pill each until four, then one collapsed pill", () => {
    const three = shelf([2018, 2019, 2020].map((y) => win("season-mvp", y)));
    expect(three.rows[0]!.pills.map((p) => p.label)).toEqual(["2020 MVP", "2019 MVP", "2018 MVP"]);
    const four = shelf([2017, 2018, 2019, 2020].map((y) => win("season-mvp", y)));
    expect(four.rows[0]!.pills).toHaveLength(1);
    expect(four.rows[0]!.pills[0]).toMatchObject({ label: "4× MVP", style: "gold-foil", grouped: true, count: 4 });
    expect(four.rows[0]!.pills[0]!.entries.map((e) => e.season)).toEqual([2020, 2019, 2018, 2017]);
  });

  it("yearly selections collapse only past six", () => {
    const six = shelf([1, 2, 3, 4, 5, 6].map((i) => win("all-league-first", 2010 + i)));
    expect(six.rows[0]!.pills).toHaveLength(6);
    expect(six.rows[0]!.pills[0]!.style).toBe("cream-outline");
    const seven = shelf([1, 2, 3, 4, 5, 6, 7].map((i) => win("all-league-first", 2010 + i)));
    expect(seven.rows[0]!.pills.map((p) => p.label)).toEqual(["7× All-League 1st"]);
  });

  it("counters step from bronze to dynasty", () => {
    expect(badgeStep(1).style).toBe("bronze");
    expect(badgeStep(4).style).toBe("bronze");
    expect(badgeStep(5).style).toBe("silver");
    expect(badgeStep(10)).toMatchObject({ style: "gold", icon: "star" });
    expect(badgeStep(15)).toMatchObject({ style: "dynasty", icon: "crown" });
    // Unsorted steps still work.
    expect(badgeStep(6, [{ min: 5, style: "silver" }, { min: 1, style: "bronze" }]).style).toBe("silver");
    const s = shelf(Array.from({ length: 11 }, (_, i) => win("player-of-the-week", 2020, i + 1)));
    expect(s.rows[0]!.pills[0]).toMatchObject({ label: "Player of the Week ×11", style: "gold", icon: "star" });
  });

  it("keeps rows in order, keeps paused awards, and marks retired ones", () => {
    const won = [win("monster-game", 2020, 3), win("all-league-second", 2020), win("finals-mvp", 2020, 17)];
    const d = defs.map((x) => (x.id === "monster-game" ? { ...x, status: "archived" } : x.id === "finals-mvp" ? { ...x, status: "disabled" } : x));
    const s = shelf(won, d);
    expect(s.rows.map((r) => r.row)).toEqual(["tier1-marquee", "tier2-yearly", "tier3-counter"]);
    expect(s.rows[2]!.pills[0]!.retired).toBe(true);
    expect(s.rows[0]!.pills[0]!.retired).toBe(false);
    expect(s.total).toBe(3);
  });

  it("labels one season's honours for the season table", () => {
    const won = [win("season-mvp", 2020), win("player-of-the-week", 2020, 2), win("player-of-the-week", 2020, 5), win("monster-game", 2020, 5, 2)];
    expect(seasonHonourLabels(won, 2020, 1, PLAYER_AWARD_IDS).map((x) => x.label)).toEqual(["MVP", "POTW ×2"]);
    expect(seasonHonourLabels(won, 2020, 2, PLAYER_AWARD_IDS).map((x) => x.label)).toEqual(["Monster"]);
  });
});
