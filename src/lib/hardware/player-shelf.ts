/**
 * The player trophy shelf: a player's hardware (./player-awards) grouped into pills on three rows.
 *
 * - Row 1, marquee (Season MVP, Offensive and Comeback Player of the Year, Finals MVP): one gold pill per win, until
 *   `collapseAfter` wins (default 4), then one "4× Season MVP" pill.
 * - Row 2, yearly (All-League First and Second Team): one cream pill per selection, until more than `collapseAfter`
 *   (default 6), then one "7× All-League 1st" pill.
 * - Row 3, counters (Player of the Week, Monster Game): one "Player of the Week ×12" pill, its colour from the
 *   award's badge steps (bronze from 1, silver 5, gold 10, dynasty 15).
 *
 * Every pill opens a list of what it counts (season, week, team, points). Each award's row and steps come from
 * hardware-design/awards-spec.json (`recipient`, `display`). Paused awards still show what was won; retired ones show
 * it marked as retired. Pure: plain data in and out.
 */
import spec from "../../../hardware-design/awards-spec.json";
import type { PlayerAward } from "./player-awards";

export type ShelfRow = "tier1-marquee" | "tier2-yearly" | "tier3-counter";
export type PillStyle = "gold-foil" | "cream-outline" | "bronze" | "silver" | "gold" | "dynasty";
export type PillIcon = "star" | "crown" | null;
export type BadgeStep = { min: number; style: Exclude<PillStyle, "gold-foil" | "cream-outline">; icon?: "star" | "crown" };
export type Display = { shelf: ShelfRow; collapseAfter?: number; badgeSteps?: BadgeStep[] };
export type Recipient = "owner" | "player" | "both";

type SpecAward = { id: string; name: string; cadence: string; recipient?: Recipient; display?: Display };
const SPEC = new Map((spec as { awards: SpecAward[] }).awards.map((a) => [a.id, a]));

export const DEFAULT_STEPS: BadgeStep[] = [
  { min: 1, style: "bronze" },
  { min: 5, style: "silver" },
  { min: 10, style: "gold", icon: "star" },
  { min: 15, style: "dynasty", icon: "crown" },
];

export const recipientOf = (id: string): Recipient => SPEC.get(id)?.recipient ?? "owner";

/** The award's shelf row; awards without one get the row of their kind (season → yearly, weekly → counter). */
export function displayOf(id: string): Display {
  const a = SPEC.get(id);
  if (a?.display) return a.display;
  return { shelf: a?.cadence.startsWith("Weekly") ? "tier3-counter" : "tier2-yearly" };
}

/** The highest step reached (steps sorted by `min`; below the first step, the first step's look). */
export function badgeStep(count: number, steps: BadgeStep[] = DEFAULT_STEPS): BadgeStep {
  const sorted = [...steps].sort((a, b) => a.min - b.min);
  return sorted.filter((s) => count >= s.min).at(-1) ?? sorted[0] ?? DEFAULT_STEPS[0]!;
}

/** Short pill names; the full name is the pill's accessible label. */
export const SHORT: Record<string, string> = {
  "season-mvp": "MVP",
  "offensive-player-of-the-year": "OPOY",
  "comeback-player-of-the-year": "CPOY",
  "finals-mvp": "Finals MVP",
  "all-league-first": "All-League 1st",
  "all-league-second": "All-League 2nd",
  "player-of-the-week": "Player of the Week",
  "monster-game": "Monster Game",
};

export type ShelfEntry = { season: number; week: number | null; clubId: number; pts: number; note: string };
/** The emblem drawn on each award's medallion (components/hardware/emblems). */
export const EMBLEM: Record<string, string> = {
  "season-mvp": "mvp",
  "offensive-player-of-the-year": "opoy",
  "comeback-player-of-the-year": "cpoy",
  "finals-mvp": "fmvp",
  "all-league-first": "al1",
  "all-league-second": "al2",
  "player-of-the-week": "potw",
  "monster-game": "monster",
};

export type Pill = {
  key: string;
  awardId: string;
  /** Full award name. */
  name: string;
  /** Text for the pill, e.g. "4× MVP" or "2024 MVP" (also the plain-text form). */
  label: string;
  /** Short award name and the season for a single win: the pill draws "2024 MVP" or "MVP ×4" from them. */
  short: string;
  year: number | null;
  row: ShelfRow;
  style: PillStyle;
  icon: PillIcon;
  count: number;
  /** Several wins in one pill (a marquee or yearly award past its collapse point, or a counter). */
  grouped: boolean;
  retired: boolean;
  /** Newest first. */
  entries: ShelfEntry[];
};
export type PlayerShelf = { rows: { row: ShelfRow; pills: Pill[] }[]; total: number };

export const ROWS: ShelfRow[] = ["tier1-marquee", "tier2-yearly", "tier3-counter"];

/**
 * `defs`: the awards table rows (name and status). An award with no row yet uses the spec's name.
 * `order`: award ids in display order within a row.
 */
export function resolveShelf(won: PlayerAward[], defs: { id: string; name: string; status: string }[], order: readonly string[]): PlayerShelf {
  const def = new Map(defs.map((d) => [d.id, d]));
  const by = new Map<string, PlayerAward[]>();
  for (const a of won) (by.get(a.awardId) ?? by.set(a.awardId, []).get(a.awardId)!).push(a);
  const rank = (id: string) => (order.indexOf(id) + 1 || order.length + 1);
  const rows = new Map<ShelfRow, Pill[]>(ROWS.map((r) => [r, []]));

  for (const [id, list] of [...by.entries()].sort((a, b) => rank(a[0]) - rank(b[0]))) {
    const d = def.get(id);
    const name = d?.name ?? SPEC.get(id)?.name ?? id;
    const retired = d?.status === "archived";
    const disp = displayOf(id);
    const short = SHORT[id] ?? name;
    const entries = list
      .map((a) => ({ season: a.season, week: a.week, clubId: a.clubId, pts: a.pts, note: a.note }))
      .sort((a, b) => b.season - a.season || (b.week ?? 0) - (a.week ?? 0) || b.pts - a.pts);
    const n = entries.length;
    const base = { awardId: id, name, row: disp.shelf, retired };

    if (disp.shelf === "tier3-counter") {
      const step = badgeStep(n, disp.badgeSteps);
      rows.get("tier3-counter")!.push({ ...base, key: id, label: `${short} ×${n}`, short, year: null, style: step.style, icon: step.icon ?? null, count: n, grouped: true, entries });
      continue;
    }
    const style: PillStyle = disp.shelf === "tier1-marquee" ? "gold-foil" : "cream-outline";
    const limit = disp.collapseAfter ?? (disp.shelf === "tier1-marquee" ? 4 : 6);
    // Marquee awards collapse once they reach the limit; yearly ones once they pass it.
    const collapse = disp.shelf === "tier1-marquee" ? n >= limit : n > limit;
    if (collapse) {
      rows.get(disp.shelf)!.push({ ...base, key: id, label: `${n}× ${short}`, short, year: null, style, icon: null, count: n, grouped: true, entries });
    } else {
      for (const e of entries) {
        rows.get(disp.shelf)!.push({ ...base, key: `${id}:${e.season}:${e.week ?? ""}:${e.clubId}`, label: `${e.season} ${short}`, short, year: e.season, style, icon: null, count: 1, grouped: false, entries: [e] });
      }
    }
  }
  return { rows: ROWS.map((row) => ({ row, pills: rows.get(row)! })).filter((r) => r.pills.length > 0), total: won.length };
}

/** One season's honours for one team, as short labels for the season-by-season table (e.g. "MVP", "POTW ×3"). */
export function seasonHonourLabels(won: PlayerAward[], season: number, clubId: number, order: readonly string[]): { awardId: string; label: string; name: string }[] {
  const mine = won.filter((a) => a.season === season && a.clubId === clubId);
  const ids = [...new Set(mine.map((a) => a.awardId))].sort((a, b) => order.indexOf(a) - order.indexOf(b));
  const COL: Record<string, string> = { "player-of-the-week": "POTW", "monster-game": "Monster", "finals-mvp": "FMVP", "all-league-first": "AL-1", "all-league-second": "AL-2" };
  return ids.map((id) => {
    const n = mine.filter((a) => a.awardId === id).length;
    const short = COL[id] ?? SHORT[id] ?? id;
    return { awardId: id, label: n > 1 ? `${short} ×${n}` : short, name: SPEC.get(id)?.name ?? id };
  });
}
