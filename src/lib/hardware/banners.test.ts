import { describe, expect, it } from "vitest";
import { hangingBanners } from "./banners";

describe("hangingBanners", () => {
  it("keeps one division banner per owner and division (the newest) and every champion banner", () => {
    const g = (awardId: string, season: number, ownerId: number | null, clubId = 1) => ({ awardId, season, ownerId, clubId });
    const hs = [
      g("division-banner-east", 2024, 1),
      g("champion-banner", 2024, 1),
      g("division-banner-east", 2019, 1),
      g("division-banner-west", 2018, 1),
      g("division-banner-east", 2020, 2, 2),
      g("champion-banner", 2019, 1),
    ];
    expect(hangingBanners(hs).map((h) => `${h.awardId}:${h.season}:${h.ownerId}`)).toEqual([
      "division-banner-east:2024:1",
      "champion-banner:2024:1",
      "division-banner-west:2018:1",
      "division-banner-east:2020:2",
      "champion-banner:2019:1",
    ]);
  });
});
