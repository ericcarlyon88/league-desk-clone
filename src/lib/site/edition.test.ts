import { describe, expect, it } from "vitest";
import { articleDate, editionDate, week1Thursday, zonedTime, type EditionContext } from "./edition";

const ctx: EditionContext = {
  slots: new Map([
    ["recap", { publishDay: 2, publishTime: "09:00" }],
    ["power-rankings", { publishDay: 3, publishTime: "09:00" }],
    ["preview", { publishDay: 5, publishTime: "12:00" }],
    ["playoff-preview", { publishDay: 4, publishTime: "12:00" }],
  ]),
  periods: new Map([[2024, new Map([[16, [16, 17]]])]]),
  finalWeek: new Map([[2024, 17]]),
  tz: "America/Chicago",
};
const ymd = (d: Date | null) => d && d.toLocaleString("en-US", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

describe("edition dates", () => {
  it("finds NFL week 1", () => {
    expect(week1Thursday(2024).toISOString().slice(0, 10)).toBe("2024-09-05");
    expect(week1Thursday(2025).toISOString().slice(0, 10)).toBe("2025-09-04");
    expect(week1Thursday(2020).toISOString().slice(0, 10)).toBe("2020-09-10");
    expect(week1Thursday(2017).toISOString().slice(0, 10)).toBe("2017-09-07");
  });

  it("converts Central wall-clock time across daylight saving", () => {
    expect(zonedTime(new Date(Date.UTC(2024, 8, 10)), "09:00", "America/Chicago").toISOString()).toBe("2024-09-10T14:00:00.000Z");
    expect(zonedTime(new Date(Date.UTC(2024, 11, 10)), "09:00", "America/Chicago").toISOString()).toBe("2024-12-10T15:00:00.000Z");
  });

  it("dates each type on its slot in its own season", () => {
    expect(ymd(editionDate({ type: "recap", season: 2024, week: 7 }, ctx))).toBe("10/22/2024, 09:00");
    expect(ymd(editionDate({ type: "power-rankings", season: 2024, week: 7 }, ctx))).toBe("10/23/2024, 09:00");
    // A preview of week 8 runs the Friday after week 7.
    expect(ymd(editionDate({ type: "preview", season: 2024, week: 8 }, ctx))).toBe("10/25/2024, 12:00");
    expect(ymd(editionDate({ type: "preview", season: 2024, week: 1 }, ctx))).toBe("09/06/2024, 12:00");
  });

  it("uses the last NFL week of a two-week round, and puts the review after the final", () => {
    expect(ymd(editionDate({ type: "recap", season: 2024, week: 16 }, ctx))).toBe("12/31/2024, 09:00");
    expect(ymd(editionDate({ type: "season-review", season: 2024, week: 0 }, ctx))).toBe("01/07/2025, 12:00");
  });

  it("keeps the real time for on-time articles and the edition date for archive ones", () => {
    const onTime = articleDate({ type: "recap", season: 2024, week: 7, publishedAt: new Date("2024-10-22T14:05:00Z") }, ctx);
    expect(onTime.archive).toBe(false);
    expect(onTime.date?.toISOString()).toBe("2024-10-22T14:05:00.000Z");
    const late = articleDate({ type: "recap", season: 2024, week: 7, publishedAt: new Date("2026-12-02T15:00:00Z") }, ctx);
    expect(late.archive).toBe(true);
    expect(ymd(late.date)).toBe("10/22/2024, 09:00");
    const custom = articleDate({ type: "custom", season: null, week: null, publishedAt: new Date("2026-12-02T15:00:00Z") }, ctx);
    expect(custom.archive).toBe(false);
  });
});
