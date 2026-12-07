import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadHeaderLogo, loadLeagueConfig } from "./league";

describe("league configs", () => {
  it("every file in leagues/ is valid", () => {
    for (const f of readdirSync("leagues").filter((n) => n.endsWith(".json"))) {
      const cfg = loadLeagueConfig(f.replace(/\.json$/, ""));
      expect(cfg.slug).toBe(f.replace(/\.json$/, ""));
      const logo = loadHeaderLogo(cfg);
      if (cfg.headerLogo) expect(logo).toMatch(/^<svg[\s\S]*<\/svg>$/);
    }
  });
  it("rejects a slug that could escape the folder", () => {
    expect(() => loadLeagueConfig("../etc")).toThrow();
  });
});
