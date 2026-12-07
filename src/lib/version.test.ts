import { describe, expect, it } from "vitest";
import { versionFrom } from "./version";

describe("versionFrom", () => {
  it("reads the release folder's tag", () => {
    expect(versionFrom("/opt/league-desk/releases/v0.1.14", undefined)).toBe("v0.1.14");
  });
  it("prefers RELEASE_TAG when it's a tag", () => {
    expect(versionFrom("/opt/league-desk/releases/v0.1.14", "v0.2.0")).toBe("v0.2.0");
    expect(versionFrom("/opt/league-desk/releases/v0.1.14", "nonsense")).toBe("v0.1.14");
  });
  it("is dev anywhere else", () => {
    expect(versionFrom("F:/eric/league-desk-rebuild", undefined)).toBe("dev");
    expect(versionFrom("/opt/league-desk/current", undefined)).toBe("dev");
  });
});
