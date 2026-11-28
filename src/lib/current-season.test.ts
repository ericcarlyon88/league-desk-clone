import { expect, it } from "vitest";
import { currentSeason } from "./current-season";

it("counts January playoffs as last year's season", () => {
  expect(currentSeason(new Date(2027, 0, 15))).toBe(2026);
  expect(currentSeason(new Date(2026, 10, 28))).toBe(2026);
  expect(currentSeason(new Date(2026, 7, 1))).toBe(2026);
});
