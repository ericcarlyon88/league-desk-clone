import { describe, expect, it } from "vitest";
import { planJobs, windowLabel } from "./game-plan";
import type { Kickoff } from "@/lib/espn/game-windows";

const k = (gameId: number, iso: string, period = 13): Kickoff => ({ gameId, period, at: new Date(iso), tbd: false });
const week = [k(1, "2026-12-04T01:15:00Z"), k(2, "2026-12-06T18:00:00Z"), k(3, "2026-12-08T01:15:00Z")];

describe("planJobs", () => {
  it("plans a refresh before and after every set, and a verify after the week's last set", () => {
    const jobs = planJobs(week, 2026, new Date("2026-12-01T00:00:00Z"), () => "x");
    expect(jobs.map((j) => j.kind)).toEqual(["refresh-live", "refresh-scores", "refresh-live", "refresh-scores", "refresh-live", "refresh-scores", "refresh-season"]);
    expect(new Set(jobs.map((j) => j.dedupeKey)).size).toBe(jobs.length);
  });

  it("only plans what's still ahead", () => {
    const jobs = planJobs(week, 2026, new Date("2026-12-06T19:00:00Z"), () => "x");
    // Sunday's pre-game refresh has passed; its post-game one hasn't.
    expect(jobs.map((j) => j.kind)).toEqual(["refresh-scores", "refresh-live", "refresh-scores", "refresh-season"]);
  });

  it("gives the same keys when planned again", () => {
    const a = planJobs(week, 2026, new Date("2026-12-01T00:00:00Z"), () => "x").map((j) => j.dedupeKey);
    const b = planJobs(week, 2026, new Date("2026-12-02T00:00:00Z"), () => "y").map((j) => j.dedupeKey);
    expect(b).toEqual(a);
  });

  it("labels a set in the league's time zone", () => {
    const jobs = planJobs([k(2, "2026-12-06T18:00:00Z")], 2026, new Date("2026-12-01T00:00:00Z"), (w) => windowLabel(w, "America/Chicago"));
    expect(jobs[0]!.payload.set).toBe("week 13, Sun, Dec 6, 12:00 PM (1 game)");
  });
});
