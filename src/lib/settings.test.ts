import { describe, expect, it } from "vitest";
import { openDb } from "@/db/client";
import { seedDefaults } from "@/db/seed-defaults";
import { getHardwareStyle, getPlayerPillLook, getShowHardwarePoints, setHardwareStyle, setPlayerPillLook, setShowHardwarePoints } from "./settings";

describe("site settings", () => {
  it("defaults to cards with points hidden, and stores an admin's change", async () => {
    const { db, close } = await openDb({ url: "", dir: "" });
    try {
      await seedDefaults(db);
      expect(await getHardwareStyle(db)).toBe("cards");
      expect(await getShowHardwarePoints(db)).toBe(false);
      await setHardwareStyle(db, "rings", "eric");
      await setShowHardwarePoints(db, true, "eric");
      expect(await getHardwareStyle(db)).toBe("rings");
      expect(await getShowHardwarePoints(db)).toBe(true);
      await seedDefaults(db); // re-seeding never overwrites a choice
      expect(await getHardwareStyle(db)).toBe("rings");
      await setHardwareStyle(db, "cards", "eric");
      expect(await getHardwareStyle(db)).toBe("cards");
      // Player pills: Metal tag until an admin picks another look.
      expect(await getPlayerPillLook(db)).toBe("tag");
      await setPlayerPillLook(db, "plaque", "eric");
      expect(await getPlayerPillLook(db)).toBe("plaque");
    } finally {
      await close();
    }
  });
});
