import { describe, expect, it } from "vitest";
import { arrangeArticles } from "./articles";

const a = (id: number, season: number | null, week: number | null, pinOrder: number | null = null, listOrder: number | null = null) => ({ id, season, week, pinOrder, listOrder });

describe("Articles page order", () => {
  // Newest first, as publishedArticles returns them.
  const list = [a(9, 2026, 13), a(8, 2026, 12), a(7, 2026, 12), a(6, 2026, 12), a(5, 2025, 0), a(4, null, null)];

  it("with no admin order: newest week first, newest first inside it, no Top stories", () => {
    const r = arrangeArticles(list);
    expect(r.top).toEqual([]);
    expect(r.sections.map((s) => [s.key, s.items.map((x) => x.id)])).toEqual([["2026:13", [9]], ["2026:12", [8, 7, 6]], ["2025:0", [5]], ["features", [4]]]);
    expect(r.sections.map((s) => s.label)).toEqual(["2026 · Week 13", "2026 · Week 12", "2025 · After the season", "Features"]);
  });

  it("puts pinned articles in Top stories, in their order, and only there", () => {
    const r = arrangeArticles([a(9, 2026, 13), a(8, 2026, 12, 2), a(7, 2026, 12), a(5, 2025, 0, 1)]);
    expect(r.top.map((x) => x.id)).toEqual([5, 8]);
    expect(r.sections.map((s) => [s.key, s.items.map((x) => x.id)])).toEqual([["2026:13", [9]], ["2026:12", [7]]]);
  });

  it("orders inside a week by hand, with unordered ones after, newest first", () => {
    const r = arrangeArticles([a(8, 2026, 12), a(7, 2026, 12, null, 1), a(6, 2026, 12), a(5, 2026, 12, null, 2)]);
    expect(r.sections[0]!.items.map((x) => x.id)).toEqual([7, 5, 8, 6]);
  });
});
