import { describe, expect, it } from "vitest";
import { framedUploadedLogo, renderTeamLogo } from "./team-logos";

const up = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="200"><circle cx="120" cy="100" r="90" fill="red"/></svg>`;

describe("framedUploadedLogo", () => {
  it("fits an uploaded file into the 120 box, keeping its own drawing", () => {
    const s = framedUploadedLogo(up, "Last Call");
    expect(s).toMatch(/^<svg [^>]*viewBox="0 0 120 120"/);
    expect(s).toContain('width="120" height="120" viewBox="0 0 240 200"');
    expect(s).toContain('<circle cx="120" cy="100" r="90" fill="red"/>');
    expect(s).not.toContain("INACTIVE");
    expect(s.match(/<svg/g)).toHaveLength(2);
    expect(s.endsWith("</svg></g></svg>")).toBe(true);
  });
  it("adds the INACTIVE band and muted colours for a past name, like the drawn logos", () => {
    const s = framedUploadedLogo(up, "Old <Name>", { inactive: true });
    expect(s).toContain("INACTIVE");
    expect(s).toContain("saturate(.35)");
    expect(s).toContain('aria-label="Old &lt;Name&gt; logo (inactive)"');
    expect(renderTeamLogo("Old Name", { inactive: true })).toContain("INACTIVE");
  });
});
