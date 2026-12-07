/**
 * League Desk hardware art, version 2: "C2 Chrome" trading cards and "D2 Halo" rings.
 *
 * One source of truth for both looks. Pure functions that return SVG markup strings, with no DOM and no React,
 * so the same code draws the live site (via HardwareMark.tsx) and the exported files (scripts/export-hardware.ts).
 *
 * - Tier decides the look: card frame metal, art colour and foil; ring stone, cut and enamel band.
 * - The award id picks the engraved icon (GLYPHS). Every one of the 66 awards in awards-spec.json has one.
 * - Milestone ladders re-strike the card or ring in bronze, silver or gold.
 * - States follow the admin rules: earned (full colour), locked (not yet earned), paused (award disabled),
 *   retired (award archived). Only earned marks move.
 * - Motion is SVG SMIL, so it also plays inside a plain <img>. Pass animate: false for still art (PNG export,
 *   reduced motion).
 */

export type TierKey =
  | "founder"
  | "dynasty"
  | "allpro"
  | "legendary"
  | "contender"
  | "starter"
  | "rookie"
  | "bench"
  | "practicesquad"
  | "waiverwire";
export type Step = "bronze" | "silver" | "gold";
export type MarkState = "earned" | "locked" | "paused" | "retired";
export type HardwareStyle = "cards" | "rings" | "banners" | "medals" | "pins" | "plaques";

export interface MarkOptions {
  /** Award id from awards-spec.json; picks the icon. */
  awardId: string;
  tier: TierKey;
  /** Display name, printed on the card and engraved on the ring band. */
  name: string;
  /** Points label for the card's hex badge, e.g. "+100" or "−40" (use the real minus sign). Short: 4 characters. Empty hides the badge. */
  pts: string;
  /** Milestone step, for ladder awards. */
  step?: Step | null;
  state?: MarkState;
  /** Ambient motion (default true). Ignored unless state is "earned". */
  animate?: boolean;
  /** Suffix that keeps SVG ids unique when several marks share a page. Letters, digits, - and _ only. */
  uid?: string;
  /** Pixel width to write as width/height attributes (files). Omit for inline use, where CSS sizes the SVG. */
  fileWidth?: number;
  /** Ring only: heavier lines for very small rings (under ~56 px). */
  small?: boolean;
  /** Ring only: engrave the name around the band (default true). Turn off under ~120 px, where it can't be read. */
  bandText?: boolean;
  /** Founder award only: the league's first season and how many seasons it has run (one star each). From the league. */
  founder?: { since: number; seasons: number };
}

// ---------------------------------------------------------------------------------------------------------------
// Data
// ---------------------------------------------------------------------------------------------------------------

export const TIER_ORDER: readonly TierKey[] = [
  "founder",
  "dynasty",
  "allpro",
  "legendary",
  "contender",
  "starter",
  "rookie",
  "bench",
  "practicesquad",
  "waiverwire",
];

export const TIER_LABEL: Record<TierKey, string> = {
  founder: "Founder",
  dynasty: "Dynasty",
  allpro: "All-Pro",
  legendary: "Legendary",
  contender: "Contender",
  starter: "Starter",
  rookie: "Rookie",
  bench: "Bench",
  practicesquad: "Practice Squad",
  waiverwire: "Waiver Wire",
};

export interface AwardArt {
  id: string;
  name: string;
  tier: TierKey;
  /** Card hex label. For ladders, the gold step. */
  pts: string;
  steps?: readonly { step: Step; pts: string; label: string }[];
}

const LADDER = (a: string, b: string, c: string, unit: [string, string, string]) =>
  [
    { step: "bronze" as const, pts: a, label: unit[0] },
    { step: "silver" as const, pts: b, label: unit[1] },
    { step: "gold" as const, pts: c, label: unit[2] },
  ] as const;

/** The 66 awards (62 owner awards and 4 player-only awards), in catalog order. scripts/export-hardware.ts checks this list against awards-spec.json. */
export const AWARDS: readonly AwardArt[] = [
  { id: "dynasty", name: "Dynasty", tier: "dynasty", pts: "+150" },
  { id: "perfect-season", name: "Perfect Season", tier: "dynasty", pts: "+125" },
  { id: "the-champs-cup", name: "The Champs Cup", tier: "allpro", pts: "+100" },
  { id: "runner-up", name: "Runner-up", tier: "legendary", pts: "+45" },
  { id: "regular-season-crown", name: "Regular Season Crown", tier: "legendary", pts: "+40" },
  { id: "back-to-back", name: "Back-to-Back", tier: "legendary", pts: "+40" },
  { id: "points-title", name: "Points Title", tier: "legendary", pts: "+35" },
  { id: "wire-to-wire", name: "Wire to Wire", tier: "legendary", pts: "+30" },
  { id: "manager-of-the-year", name: "Manager of the Year", tier: "legendary", pts: "+30" },
  { id: "cinderella", name: "Cinderella", tier: "contender", pts: "+25" },
  { id: "third-place", name: "Third Place", tier: "contender", pts: "+20" },
  { id: "all-play-king", name: "All-Play King", tier: "contender", pts: "+20" },
  { id: "sharpest-manager", name: "Sharpest Manager", tier: "contender", pts: "+20" },
  { id: "division-title", name: "Division Title", tier: "starter", pts: "+15" },
  { id: "lazarus", name: "Lazarus", tier: "starter", pts: "+15" },
  { id: "draft-day-king", name: "Draft Day King", tier: "starter", pts: "+12" },
  { id: "waiver-hawk", name: "Waiver Hawk", tier: "starter", pts: "+12" },
  { id: "iron-man", name: "Iron Man", tier: "starter", pts: "+10" },
  { id: "season-mvp", name: "Season MVP", tier: "starter", pts: "+10" },
  { id: "offensive-player-of-the-year", name: "Offensive Player of the Year", tier: "starter", pts: "" },
  { id: "comeback-player-of-the-year", name: "Comeback Player of the Year", tier: "starter", pts: "" },
  { id: "finals-mvp", name: "Finals MVP", tier: "starter", pts: "" },
  { id: "career-wins", name: "Career Wins", tier: "rookie", pts: "+35", steps: LADDER("+10", "+20", "+35", ["50 wins", "100 wins", "150 wins"]) },
  { id: "career-points", name: "Career Points", tier: "rookie", pts: "+35", steps: LADDER("+10", "+20", "+35", ["Bronze line", "Silver line", "Gold line"]) },
  { id: "playoff-regular", name: "Playoff Regular", tier: "rookie", pts: "+35", steps: LADDER("+10", "+20", "+35", ["5 playoff seasons", "8 playoff seasons", "11 playoff seasons"]) },
  { id: "gameball-collector", name: "Gameball Collector", tier: "rookie", pts: "+20", steps: LADDER("+5", "+10", "+20", ["10 gameballs", "25 gameballs", "50 gameballs"]) },
  { id: "most-improved", name: "Most Improved", tier: "rookie", pts: "+8" },
  { id: "season-high", name: "Season High", tier: "rookie", pts: "+8" },
  { id: "landlord", name: "Landlord", tier: "rookie", pts: "+8" },
  { id: "consolation-cup", name: "Consolation Cup", tier: "rookie", pts: "+5" },
  { id: "biggest-beatdown", name: "Biggest Beatdown", tier: "rookie", pts: "+5" },
  { id: "mr-consistent", name: "Mr. Consistent", tier: "rookie", pts: "+5" },
  { id: "hot-streak", name: "Hot Streak", tier: "rookie", pts: "+5" },
  { id: "original", name: "Original", tier: "founder", pts: "" },
  { id: "giant-killer", name: "Giant Killer", tier: "bench", pts: "+4" },
  { id: "perfect-lineup", name: "Perfect Lineup", tier: "bench", pts: "+4" },
  { id: "the-horseshoe", name: "The Horseshoe", tier: "bench", pts: "+3" },
  { id: "hard-luck-medal", name: "Hard Luck Medal", tier: "bench", pts: "+3" },
  { id: "iron-wall", name: "Iron Wall", tier: "bench", pts: "+3" },
  { id: "big-number", name: "Big Number", tier: "bench", pts: "+3" },
  { id: "all-league-first", name: "All-League First Team", tier: "bench", pts: "+3" },
  { id: "all-league-second", name: "All-League Second Team", tier: "bench", pts: "+2" },
  { id: "trade-baron", name: "Trade Baron", tier: "bench", pts: "+2" },
  { id: "gameball", name: "Gameball", tier: "bench", pts: "+2" },
  { id: "monster-game", name: "Monster Game", tier: "bench", pts: "+2" },
  { id: "underdog", name: "Underdog", tier: "bench", pts: "+2" },
  { id: "waiver-steal", name: "Waiver Wire Steal", tier: "practicesquad", pts: "+2" },
  { id: "photo-finish", name: "Photo Finish", tier: "practicesquad", pts: "+1" },
  { id: "shootout", name: "Shootout", tier: "practicesquad", pts: "+1" },
  { id: "ugly-win", name: "Ugly Win", tier: "practicesquad", pts: "+1" },
  { id: "benchwarmer", name: "Benchwarmer", tier: "practicesquad", pts: "+1" },
  { id: "player-of-the-week", name: "Player of the Week", tier: "practicesquad", pts: "" },
  { id: "the-sacko", name: "The Sacko", tier: "waiverwire", pts: "−40" },
  { id: "the-collapse", name: "The Collapse", tier: "waiverwire", pts: "−15" },
  { id: "top-seed-flop", name: "Top Seed Flop", tier: "waiverwire", pts: "−10" },
  { id: "paper-tiger", name: "Paper Tiger", tier: "waiverwire", pts: "−8" },
  { id: "champ-hangover", name: "Champ Hangover", tier: "waiverwire", pts: "−8" },
  { id: "empty-seat", name: "Empty Seat", tier: "waiverwire", pts: "−5" },
  { id: "cold-streak", name: "Cold Streak", tier: "waiverwire", pts: "−5" },
  { id: "bench-blunder", name: "Bench Blunder", tier: "waiverwire", pts: "−3" },
  { id: "body-bag", name: "Body Bag", tier: "waiverwire", pts: "−3" },
  { id: "tinker-stinker", name: "Tinker Stinker", tier: "waiverwire", pts: "−3" },
  { id: "wooden-spoon", name: "Wooden Spoon", tier: "waiverwire", pts: "−2" },
  { id: "goose-egg", name: "Goose Egg", tier: "waiverwire", pts: "−2" },
  { id: "heartbreaker", name: "Heartbreaker", tier: "waiverwire", pts: "−1" },
  { id: "bad-beat", name: "Bad Beat", tier: "waiverwire", pts: "−1" },
];

/** Icons: one stroke path per award on a 24-unit grid. */
const CUP = "M7 4h10v4a5 5 0 0 1-10 0z M7 6H4.5a2.5 2.5 0 0 0 2.5 4 M17 6h2.5a2.5 2.5 0 0 1-2.5 4 M12 13v4 M8.5 20.5h7 M9.5 17h5";
const BALL = "M4 20c0-9 7-16 16-16 0 9-7 16-16 16z M9 15l6-6 M10.5 11l2.5 2.5 M12.5 9l2.5 2.5 M8.5 13l2.5 2.5";
export const GLYPHS: Record<string, string> = {
  // Clipboard with a star: the manager.
  "manager-of-the-year": "M8 4H6v17h12V4h-2 M9 2.5h6v3H9z M12 9.5l1.3 2.6 2.9.4-2.1 2 .5 2.9L12 16l-2.6 1.4.5-2.9-2.1-2 2.9-.4z",
  // Star over a football: the player.
  "season-mvp": "M12 2l1.6 3.3 3.6.5-2.6 2.5.6 3.6L12 10.2 8.8 11.9l.6-3.6-2.6-2.5 3.6-.5z M5 20c0-3.5 3-6 7-6s7 2.5 7 6c-4 1.3-10 1.3-14 0z M9.5 17.5h5",
  // A one and a two on a shield: the teams.
  "all-league-first": "M12 2.5l8 3v6c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10v-6z M10.5 9l2-1.5V16 M10.5 16h4",
  "all-league-second": "M12 2.5l8 3v6c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10v-6z M9.8 10a2.2 2.2 0 1 1 3.6 1.7L9.8 16h4.6",
  "the-champs-cup": CUP,
  "runner-up": "M8 2.5l3 6 M16 2.5l-3 6 M12 9a5.5 5.5 0 1 1 0 11a5.5 5.5 0 1 1 0-11z M10.4 13.1a1.6 1.6 0 1 1 2.7 1.3l-2.7 2.4h3.2",
  "third-place": "M8 2.5l3 6 M16 2.5l-3 6 M12 9a5.5 5.5 0 1 1 0 11a5.5 5.5 0 1 1 0-11z M10.5 12.4h3l-1.6 1.9a1.5 1.5 0 1 1-1.5 2",
  "regular-season-crown": "M4 17L3 7l5 4 4-6 4 6 5-4-1 10z M4 20.5h16",
  "points-title": "M4 20v-6h3v6 M10.5 20V9h3v11 M17 20V4h3v16 M2.5 20.5h19",
  "division-title": "M5 3v18 M5 4l14 4.5L5 13",
  "consolation-cup": "M8 2.5h8v3a4 4 0 0 1-8 0z M12 9.5v2.5 M12 12a3.5 3.5 0 1 1 0 7a3.5 3.5 0 1 1 0-7z M10.3 18.6L9.5 22 M13.7 18.6l.8 3.4",
  "perfect-season": "M12 2.5l2.7 5.5 6 .9-4.35 4.25 1 6L12 16.3l-5.35 2.85 1-6L3.3 8.9l6-.9z",
  dynasty: "M4 19.5l-1-8 4.5 3.5L12 8.5l4.5 6.5 4.5-3.5-1 8z M4 22h16 M12 2v3.5 M10.25 3.75h3.5 M5 5.5v2.5 M3.75 6.75h2.5 M19 5.5v2.5 M17.75 6.75h2.5",
  "all-play-king": "M12 2v4 M10 4h4 M9 11a3 3 0 0 1 6 0 M7 11h10 M8.5 20l1.5-9h4l1.5 9 M6 21h12",
  "the-horseshoe": "M6 4v8a6 6 0 0 0 12 0V4 M4.5 4h3 M16.5 4h3 M6 8.5h1.5 M16.5 8.5H18 M7.5 15.5l1-1 M16.5 15.5l-1-1",
  "hard-luck-medal": "M12 4a8 8 0 1 1 0 16a8 8 0 1 1 0-16z M12 4l-1.5 5 3 3-2 3 1 5",
  "sharpest-manager": "M8 4H6v17h12V4h-2 M9 2.5h6v3H9z M9 13l2 2 4-4.5",
  "draft-day-king": "M5 10h14v11H5z M8 14h8 M8 17.5h5 M7 7.5L6 3l3 2 3-3 3 3 3-2-1 4.5z",
  "waiver-hawk": "M2 8c3 0 6 1 8 4l2-3 2 3c2-3 5-4 8-4-2 4-5 6-8 6.5V20l-2-1.5L10 20v-5.5C7 14 4 12 2 8z",
  "most-improved": "M3 20h5v-5h5v-5h5 M14 4h6v6 M20 4l-7 7",
  lazarus: "M6 21V10a6 6 0 0 1 12 0v11 M4 21h16 M12 17V9 M9 12l3-3 3 3",
  "season-high": "M2 20l8-12 3.5 5L16 10l6 10z M10 8V2.5 M10 3h5l-1.2 1.8L15 6.5h-5",
  "biggest-beatdown": "M14 3l7 7-2.5 2.5-7-7z M13 7.5l-10 10 3.5 3.5 10-10",
  "wire-to-wire": "M3 21V4 M21 21V4 M3 4h18v4H3z M7.5 4v4 M12 4v4 M16.5 4v4 M3 12c3 2 6 2 9 0s6-2 9 0",
  cinderella: "M3 18h16v-2c-3 0-4-1.5-4-4V6h-3c0 5-4 8-9 9z M3 18v2 M17 3.5l1-1.5 M19.5 6l1.5-.5 M20 2.5l.6-.6",
  "iron-wall": "M3 5h18v14H3z M3 9.7h18 M3 14.3h18 M9 5v4.7 M15 5v4.7 M6 9.7v4.6 M12 9.7v4.6 M18 9.7v4.6 M9 14.3V19 M15 14.3V19",
  "mr-consistent": "M2 9h20v6H2z M9 9v6 M15 9v6 M10.5 12h3",
  "trade-baron": "M4 8h15 M15 4l4 4-4 4 M20 16H5 M9 12l-4 4 4 4",
  gameball: BALL,
  "photo-finish": "M3 8h4l2-3h6l2 3h4v12H3z M12 10.5a3.5 3.5 0 1 1 0 7a3.5 3.5 0 1 1 0-7z",
  "big-number": "M3 4h18v12H3z M8 16v4.5 M16 16v4.5 M6.5 8.5l1-.5V12 M9.5 8h2.5l-2.5 4h2.5 M14.5 8H17v4h-2.5z",
  "giant-killer": "M12 21v-8 M12 13L7 4 M12 13l5-9 M7 4c2 4 8 4 10 0",
  "monster-game": "M6 3c1 6 0 12-3 18 M12 3c1 6 0 12-2 18 M18 3c1 6 0 12-2 18",
  "perfect-lineup": "M4 6l1.5 1.5L8 5 M4 12l1.5 1.5L8 11 M4 18l1.5 1.5L8 17 M11 6.5h9 M11 12.5h9 M11 18.5h9",
  shootout: "M12 2l2 6 6-2-3 5.5 5 3.5-6.5 1 .5 6L12 18l-4.5 4 .5-6-6.5-1 5-3.5L4 6l6 2z",
  underdog: "M7 4L4 6v5l3 1 M17 4l3 2v5l-3 1 M7 4h10v9a5 5 0 0 1-10 0z M10 9v.5 M14 9v.5 M11 14.5h2",
  "ugly-win": "M3 12.5l5.5 5.5L21 5.5 M5 9.5l2 1.5 M12 18l1.5-2 M16 7l2 1",
  "hot-streak": "M12 22c-4 0-7-3-7-7 0-4 3-6 4-10 2 2 2 4 2 5 1-1 2-2 2-4 3 2 6 5 6 9 0 4-3 7-7 7z M12 22c-2 0-3-1.5-3-3.5S11 15 12 13c1 2 3 3.5 3 5.5S14 22 12 22z",
  "career-wins": "M7 20c-4-3-5-9-2-14 M17 20c4-3 5-9 2-14 M5.5 9l-2-.5 M5 13l-2 .5 M6.5 16.5l-2 1.5 M18.5 9l2-.5 M19 13l2 .5 M17.5 16.5l2 1.5 M8.5 9l1.5 6 2-4 2 4 1.5-6",
  "career-points": "M12 3c4 0 7 1 7 2.5S16 8 12 8 5 7 5 5.5 8 3 12 3z M5 5.5v4C5 11 8 12 12 12s7-1 7-2.5v-4 M5 9.5v4c0 1.5 3 2.5 7 2.5s7-1 7-2.5v-4 M5 13.5v4c0 1.5 3 2.5 7 2.5s7-1 7-2.5v-4",
  "playoff-regular": "M2 5h6v10H2 M8 10h5 M13 6h6v8h-6 M19 10h3",
  landlord: "M7.5 7a4.5 4.5 0 1 1 0 9a4.5 4.5 0 1 1 0-9z M12 11.5h9 M18 11.5v3 M21 11.5v3",
  original: "M12 3.5a4.5 4.5 0 0 1 4.3 3.1A3.6 3.6 0 0 1 17.6 13.6H6.4A3.6 3.6 0 0 1 7.7 6.6A4.5 4.5 0 0 1 12 3.5z M12 13.6V20.5 M12 16.6l-2.6-2.2 M12 15.6l2.4-1.9 M8.5 20.5h7",
  "iron-man": "M3 7h13c0 3 2 4 5 4v1H15l-1 3h-4l-1-3H6c-2 0-3-2-3-5z M9 15l-2 5h10l-2-5",
  "gameball-collector": "M3 16.5a4 2.5 0 1 0 8 0a4 2.5 0 1 0-8 0z M13 16.5a4 2.5 0 1 0 8 0a4 2.5 0 1 0-8 0z M8 8.5a4 2.5 0 1 0 8 0a4 2.5 0 1 0-8 0z M6 16.5h2 M16 16.5h2 M11 8.5h2",
  "the-sacko": "M8 7c-3 3-5 7-4 11 1 2 4 3 8 3s7-1 8-3c1-4-1-8-4-11 M8 7h8 M9 3l3 2 3-2-1 4h-4z",
  "wooden-spoon": "M17 3c2.5 0 4 1.8 4 3.5 0 2.5-2.5 4.5-5 4.5L5 21l-2-2L13 8c0-3 1.5-5 4-5z",
  heartbreaker: "M12 20s-8-5-8-11a4 4 0 0 1 8-1 4 4 0 0 1 8 1c0 6-8 11-8 11z M12 8l-1.5 4 3 2-1.5 4",
  "bench-blunder": "M9.5 2l5 5 M14.5 2l-5 5 M3 11h18 M3 14.5h18 M5 14.5V20 M19 14.5V20",
  "empty-seat": "M7 3h10v9H7z M5 12h14 M7 12l-2 9 M17 12l2 9 M8 17h8",
  "top-seed-flop": "M6.5 6l3-2v12 M6.5 16h6 M17 4v14 M14 15l3 3 3-3",
  "the-collapse": "M3 4l6 6 4-3 8 11 M21 13v5h-5",
  "cold-streak": "M12 2v20 M3.3 7l17.4 10 M3.3 17l17.4-10 M9.5 3.5l2.5 2 2.5-2 M9.5 20.5l2.5-2 2.5 2",
  "bad-beat": "M12 7a7 7 0 1 1 0 14a7 7 0 1 1 0-14z M10 2.5h4 M12 2.5V7 M12 14v-3.5 M18 6l1.5-1.5",
  // Player awards. A football with a plus: the offence.
  "offensive-player-of-the-year": "M3 19c0-8 6-14 14-14 0 8-6 14-14 14z M7.5 14.5l5-5 M9 11l2 2 M11 9l2 2 M19 14v7 M15.5 17.5h7",
  // A turning arrow climbing back up: the comeback.
  "comeback-player-of-the-year": "M20 12a8 8 0 1 1-2.3-5.7 M20 3.5V7h-3.5 M12 16.5V9 M9 12l3-3 3 3",
  // The cup with a star: the title game's best player.
  "finals-mvp": CUP + " M12 4.8l.8 1.6 1.7.3-1.2 1.2.3 1.7-1.6-.8-1.6.8.3-1.7-1.2-1.2 1.7-.3z",
  // A lightning bolt: the week's star.
  "player-of-the-week": "M13.5 2L5 13.5h6L9.5 22 19 9.5h-6z",
  "body-bag": "M3 9c0-1.5 1-2.5 2.5-2.5h13C20 6.5 21 7.5 21 9v6c0 1.5-1 2.5-2.5 2.5h-13C4 17.5 3 16.5 3 15z M5.5 12h11 M16.5 12v3.5 M8 10.5v3 M11 10.5v3 M14 10.5v3",
  "paper-tiger": "M6 3h9l4 4v14H6z M15 3v4h4 M9 10l3 2 M9 14l5 2 M16 11l-3 1.5",
  "champ-hangover": "M4 13l7-4 2 3.5-7 4a2.3 2.3 0 0 1-2-3.5z M12 11l3 5 M13 18h7 M15 3h4l-4 4h4",
  "back-to-back": "M3 5h7v3a3.5 3.5 0 0 1-7 0z M6.5 11.5V15 M4.5 15h4 M14 5h7v3a3.5 3.5 0 0 1-7 0z M17.5 11.5V15 M15.5 15h4 M3 20h18",
  "waiver-steal": "M5 4h4v8a3 3 0 0 0 6 0V4h4v8a7 7 0 0 1-14 0z M5 8h4 M15 8h4",
  benchwarmer: "M10 4a2 2 0 0 1 4 0v10a4 4 0 1 1-4 0z M12 9v7 M17 6h2 M17 10h2",
  "tinker-stinker": "M14.5 3a4.5 4.5 0 0 0-4 6.5L3 17l3 3 7.5-7.5A4.5 4.5 0 0 0 20 9l-3 1-2-2 1-3z M18 15c-1 1 1 2 0 3 M21 14c-1 1 1 2 0 3",
  "goose-egg": "M12 3c3.5 0 7 5 7 10a7 7 0 0 1-14 0c0-5 3.5-10 7-10z M12 10.5a2 2.5 0 1 1 0 5a2 2.5 0 1 1 0-5z",
};
export const FALLBACK_GLYPH = "M12 4a8 8 0 1 1 0 16a8 8 0 1 1 0-16z";

export type Metal = readonly [string, string, string, string, string];
export const METAL: Record<"gold" | "emerald" | "brass" | "silver" | "bronze" | "black", Metal> = {
  gold: ["#fff7cf", "#f2c65a", "#9c6a0e", "#f8de8f", "#7a4e00"],
  emerald: ["#eafff2", "#7fdca5", "#0f6a38", "#c9f6db", "#063a1d"],
  brass: ["#fff1c4", "#e3ab45", "#8e5a0c", "#f1cb7c", "#674004"],
  silver: ["#ffffff", "#d3d9e1", "#7a8494", "#f1f4f8", "#545d6b"],
  bronze: ["#ffe2c8", "#d58d4f", "#7a3e16", "#f2bd8b", "#55270a"],
  black: ["#a3adbb", "#4b5563", "#0f1520", "#6b7484", "#070a10"],
};
export type MetalKey = keyof typeof METAL;

const HOLO: Record<"rainbow" | "gold" | "none", Metal> = {
  rainbow: ["#ff6ec7", "#ffd36e", "#7afcff", "#b28dff", "#6effa5"],
  gold: ["#fff3b0", "#e8b730", "#fff8d6", "#b8860b", "#ffe680"],
  none: ["#ffffff", "#ffffff", "#ffffff", "#ffffff", "#ffffff"],
};
type HoloKey = keyof typeof HOLO;

interface CardTier {
  rank: number;
  label: string;
  frame: MetalKey;
  art: readonly [string, string];
  glyph: string;
  ray: string;
  rayOp: number;
  accent: string;
  holo: HoloKey;
  hazard?: boolean;
}
const CARD_TIERS: Record<TierKey, CardTier> = {
  // Above every ranked tier: original members still playing. Heritage navy and cream, no points.
  founder: { rank: 0, label: "FOUNDER", frame: "gold", art: ["#1d3a8a", "#040a1f"], glyph: "#fef3c7", ray: "#fef3c7", rayOp: 0.1, accent: "#a5b4fc", holo: "gold" },
  dynasty: { rank: 1, label: "DYNASTY", frame: "gold", art: ["#3d2e0b", "#050301"], glyph: "#f6cf5c", ray: "#f6cf5c", rayOp: 0.14, accent: "#fbbf24", holo: "gold" },
  allpro: { rank: 2, label: "ALL-PRO", frame: "emerald", art: ["#2fd36d", "#03301a"], glyph: "#f0fdf4", ray: "#ffffff", rayOp: 0.09, accent: "#4ade80", holo: "rainbow" },
  legendary: { rank: 3, label: "LEGENDARY", frame: "silver", art: ["#ef4444", "#3b0606"], glyph: "#fff1f2", ray: "#ffffff", rayOp: 0.08, accent: "#f87171", holo: "rainbow" },
  contender: { rank: 4, label: "CONTENDER", frame: "silver", art: ["#c026d3", "#2a0533"], glyph: "#fdf4ff", ray: "#ffffff", rayOp: 0.08, accent: "#e879f9", holo: "rainbow" },
  starter: { rank: 5, label: "STARTER", frame: "silver", art: ["#0ea5e9", "#062a44"], glyph: "#f0f9ff", ray: "#ffffff", rayOp: 0.08, accent: "#38bdf8", holo: "none" },
  rookie: { rank: 6, label: "ROOKIE", frame: "brass", art: ["#f59e0b", "#4a2503"], glyph: "#fffbeb", ray: "#ffffff", rayOp: 0.08, accent: "#f59e0b", holo: "none" },
  bench: { rank: 7, label: "BENCH", frame: "silver", art: ["#94a3b8", "#1e293b"], glyph: "#ffffff", ray: "#ffffff", rayOp: 0.08, accent: "#cbd5e1", holo: "none" },
  practicesquad: { rank: 8, label: "PRACTICE SQUAD", frame: "bronze", art: ["#ea580c", "#3b1404"], glyph: "#fff7ed", ray: "#ffffff", rayOp: 0.08, accent: "#fb923c", holo: "none" },
  waiverwire: { rank: 9, label: "WAIVER WIRE", frame: "black", art: ["#334155", "#05070b"], glyph: "#e2e8f0", ray: "#ffffff", rayOp: 0.06, accent: "#f87171", holo: "none", hazard: true },
};
const CARD_STEPS: Record<Step, { frame: MetalKey; art: readonly [string, string]; glyph: string; holo: HoloKey; accent: string; word: string }> = {
  bronze: { frame: "bronze", art: ["#c47a3f", "#2e1405"], glyph: "#fff1e0", holo: "none", accent: "#e0a26b", word: "BRONZE" },
  silver: { frame: "silver", art: ["#a3afbf", "#161c27"], glyph: "#ffffff", holo: "rainbow", accent: "#e2e8f0", word: "SILVER" },
  gold: { frame: "gold", art: ["#d9a520", "#241600"], glyph: "#fff7d6", holo: "gold", accent: "#fbbf24", word: "GOLD" },
};

type Cut = "round" | "emerald" | "trillion" | "hexagon" | "kite" | "oval" | "pearl" | "princess" | "coal";
interface RingTier {
  gem: readonly [string, string, string];
  cut: Cut;
  metal: MetalKey;
  stone: string;
  band: readonly [string, string];
  bandText: string;
}
const RING_TIERS: Record<TierKey, RingTier> = {
  founder: { gem: ["#e0e7ff", "#4f5fd8", "#0b1446"], cut: "round", metal: "gold", stone: "Tanzanite", band: ["#1e3a8a", "#0a1433"], bandText: "#fde68a" },
  dynasty: { gem: ["#fffbe0", "#f7cf3c", "#8a5c00"], cut: "round", metal: "gold", stone: "Canary diamond", band: ["#3a2c0c", "#0f0a03"], bandText: "#f6cf5c" },
  allpro: { gem: ["#c4f8d8", "#10a050", "#022d15"], cut: "emerald", metal: "gold", stone: "Emerald", band: ["#22b85a", "#065f2c"], bandText: "#ffffff" },
  legendary: { gem: ["#ffc2c2", "#d0142a", "#3f030c"], cut: "trillion", metal: "gold", stone: "Ruby", band: ["#e23434", "#7f1d1d"], bandText: "#ffffff" },
  contender: { gem: ["#f4d2ff", "#9b30c8", "#2a053d"], cut: "hexagon", metal: "gold", stone: "Amethyst", band: ["#b32bc4", "#4a0b5c"], bandText: "#ffffff" },
  starter: { gem: ["#cdeaff", "#1673d1", "#051c40"], cut: "kite", metal: "gold", stone: "Sapphire", band: ["#2a7fe0", "#0a2f66"], bandText: "#ffffff" },
  rookie: { gem: ["#fff0c0", "#f29a12", "#6a3402"], cut: "oval", metal: "gold", stone: "Citrine", band: ["#e08a0e", "#7a3a03"], bandText: "#ffffff" },
  bench: { gem: ["#ffffff", "#ece8e0", "#a39d90"], cut: "pearl", metal: "silver", stone: "Pearl", band: ["#71809a", "#1e293b"], bandText: "#ffffff" },
  practicesquad: { gem: ["#ffd6b8", "#e0601c", "#5e1c04"], cut: "princess", metal: "gold", stone: "Carnelian", band: ["#f0661a", "#7c2d12"], bandText: "#ffffff" },
  waiverwire: { gem: ["#6b7280", "#262b33", "#06080b"], cut: "coal", metal: "black", stone: "Coal", band: ["#2e343e", "#0b0d12"], bandText: "#f87171" },
};
const CUTS: Record<Cut, { ts: number; gs: number }> = {
  round: { ts: 0.55, gs: 1.2 },
  emerald: { ts: 0.6, gs: 1.0 },
  trillion: { ts: 0.62, gs: 0.8 },
  hexagon: { ts: 0.56, gs: 1.12 },
  kite: { ts: 0.55, gs: 0.95 },
  oval: { ts: 0.58, gs: 1.05 },
  princess: { ts: 0.58, gs: 1.15 },
  coal: { ts: 0.55, gs: 1.0 },
  pearl: { ts: 0, gs: 1.3 },
};

/** Ring stone, for captions and alt text. */
export const ringStone = (tier: TierKey) => RING_TIERS[tier].stone;

// ---------------------------------------------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------------------------------------------

export const n = (x: number) => String(Math.round(x * 100) / 100);
export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export const cleanUid = (s: string | undefined) => (s ?? "x").replace(/[^A-Za-z0-9_-]/g, "");
export const FONT = "'Barlow Condensed','Arial Narrow',Arial,sans-serif";

type Pt = readonly [number, number];

export function spark(x: number, y: number, r: number) {
  const k = 0.2;
  return (
    `M${n(x)} ${n(y - r)} L${n(x + r * k)} ${n(y - r * k)} L${n(x + r)} ${n(y)} L${n(x + r * k)} ${n(y + r * k)} ` +
    `L${n(x)} ${n(y + r)} L${n(x - r * k)} ${n(y + r * k)} L${n(x - r)} ${n(y)} L${n(x - r * k)} ${n(y - r * k)} Z`
  );
}

function rootStyle(state: MarkState, inline: boolean) {
  const filter =
    state === "locked" ? "grayscale(1) brightness(0.5)" : state === "paused" ? "grayscale(1)" : state === "retired" ? "grayscale(0.75)" : "none";
  const opacity = state === "paused" ? 0.7 : 1;
  return `display:block;overflow:visible;${inline ? "width:100%;height:100%;" : ""}filter:${filter};opacity:${opacity}`;
}

export function svgOpen(viewBox: [number, number, number, number], opts: MarkOptions, label: string) {
  const [, , vw, vh] = viewBox;
  const size = opts.fileWidth ? ` width="${opts.fileWidth}" height="${n((opts.fileWidth * vh) / vw)}"` : "";
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox.join(" ")}"${size} role="img" aria-label="${esc(label)}" ` +
    `style="${rootStyle(opts.state ?? "earned", !opts.fileWidth)}">`
  );
}

/** Lock, pause and retired overlays, centred at (cx, cy). */
export function stateOverlay(state: MarkState, cx: number, cy: number, w: number) {
  if (state === "locked")
    return (
      `<circle cx="${cx}" cy="${cy}" r="13" fill="rgba(10,12,16,0.85)" stroke="#9aa3b2" stroke-width="1.2"/>` +
      `<path d="M${cx - 5.5} ${cy - 2}h11v9h-11z M${cx - 3} ${cy - 2}v-3a3 3 0 0 1 6 0v3 M${cx} ${cy + 1.5}v2.5" fill="none" stroke="#e2e8f0" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>`
    );
  if (state === "paused")
    return (
      `<circle cx="${cx}" cy="${cy}" r="13" fill="rgba(10,12,16,0.85)" stroke="#9aa3b2" stroke-width="1.2"/>` +
      `<path d="M${cx - 3.5} ${cy - 5.5}v11 M${cx + 3.5} ${cy - 5.5}v11" stroke="#e2e8f0" stroke-width="2.8" stroke-linecap="round"/>`
    );
  if (state === "retired")
    return (
      `<g transform="rotate(-22 ${cx} ${cy})"><rect x="${cx - w / 2 - 12}" y="${cy - 9}" width="${w + 24}" height="18" fill="#0e1014" opacity="0.92"/>` +
      `<text x="${cx}" y="${cy + 3.6}" text-anchor="middle" font-size="10" font-weight="800" letter-spacing="3" fill="#e2e8f0" font-family="${FONT}">RETIRED</text></g>`
    );
  return "";
}

export const metalStops = (m: Metal) =>
  `<stop offset="0" stop-color="${m[0]}"/><stop offset="0.25" stop-color="${m[1]}"/><stop offset="0.5" stop-color="${m[2]}"/><stop offset="0.75" stop-color="${m[3]}"/><stop offset="1" stop-color="${m[4]}"/>`;

// ---------------------------------------------------------------------------------------------------------------
// C2 Chrome card (viewBox content 100 x 140)
// ---------------------------------------------------------------------------------------------------------------

export const CARD_VIEWBOX: [number, number, number, number] = [-5, -4, 110, 152];
export const CARD_ASPECT = CARD_VIEWBOX[2] / CARD_VIEWBOX[3];

export function renderCard(opts: MarkOptions): string {
  const t = CARD_TIERS[opts.tier];
  const step = opts.step ? CARD_STEPS[opts.step] : null;
  const state = opts.state ?? "earned";
  const motion = (opts.animate ?? true) && state === "earned";
  const id = `hc${cleanUid(opts.uid)}`;
  const m = METAL[step ? step.frame : t.frame];
  const holoKey: HoloKey = step ? step.holo : t.holo;
  const hl = HOLO[holoKey];
  const art = step ? step.art : t.art;
  const accent = step ? step.accent : t.accent;
  const glyphColor = step ? step.glyph : t.glyph;
  const glyph = GLYPHS[opts.awardId] ?? FALLBACK_GLYPH;
  const name = opts.name.toUpperCase();
  const pts = opts.pts;
  const darkFrame = !step && t.frame === "black";
  const len = opts.name.length;
  const fs = (len > 18 ? 6.2 : len > 13 ? 7.2 : 8.4) + 0.6;
  const hexFs = pts.length > 3 ? 5.8 : 6.6;
  const tierLabel = step ? `${t.label} · ${step.word}` : t.label;
  const isDyn = opts.tier === "dynasty" && !step;
  const isPro = opts.tier === "allpro" && !step;
  const sparkly = isDyn || opts.step === "gold";

  let rays = "";
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    rays += `M50 54 L${n(50 + Math.cos(a) * 120)} ${n(54 + Math.sin(a) * 120)} `;
  }
  let pipsOn = "";
  let pipsOff = "";
  for (let k = 0; k < 9; k++) {
    const d = `M${n(28 + k * 7.4)} 114.2 l2.4 2.4 -2.4 2.4 -2.4 -2.4z `;
    if (k < 10 - t.rank) pipsOn += d;
    else pipsOff += d;
  }

  const anim = (s: string) => (motion ? s : "");
  const glyphT = "translate(18.8 22.8) scale(2.6)";

  const defs =
    `<defs>` +
    `<linearGradient id="${id}-frame" x1="0" y1="0" x2="1" y2="1">${metalStops(m)}</linearGradient>` +
    `<radialGradient id="${id}-art" cx="0.5" cy="0.42" r="0.75"><stop offset="0" stop-color="${art[0]}"/><stop offset="1" stop-color="${art[1]}"/></radialGradient>` +
    `<linearGradient id="${id}-holo" x1="0" y1="0" x2="1" y2="1" spreadMethod="reflect">` +
    anim(`<animateTransform attributeName="gradientTransform" type="rotate" values="0 0.5 0.5;360 0.5 0.5" dur="9s" repeatCount="indefinite"/>`) +
    `<stop offset="0" stop-color="${hl[0]}"/><stop offset="0.2" stop-color="${hl[1]}"/><stop offset="0.4" stop-color="${hl[2]}"/><stop offset="0.6" stop-color="${hl[3]}"/><stop offset="0.8" stop-color="${hl[4]}"/><stop offset="1" stop-color="${hl[0]}"/></linearGradient>` +
    `<linearGradient id="${id}-sheen" x1="0" y1="0" x2="1" y2="1">` +
    anim(`<animateTransform attributeName="gradientTransform" type="translate" values="-1.2 -1.2;-1.2 -1.2;1.2 1.2" keyTimes="0;0.5;1" dur="5s" repeatCount="indefinite"/>`) +
    `<stop offset="0.3" stop-color="#fff" stop-opacity="0"/><stop offset="0.45" stop-color="#fff" stop-opacity="0.28"/><stop offset="0.52" stop-color="#fff" stop-opacity="0.05"/><stop offset="0.6" stop-color="#fff" stop-opacity="0"/></linearGradient>` +
    `<pattern id="${id}-hz" patternUnits="userSpaceOnUse" width="5" height="5" patternTransform="rotate(45)"><rect width="5" height="5" fill="#1a0505"/><rect width="2.5" height="5" fill="#b91c1c"/></pattern>` +
    `<pattern id="${id}-st" patternUnits="userSpaceOnUse" width="3" height="3" patternTransform="rotate(8)"><rect width="0.7" height="3" fill="#fff" opacity="0.5"/></pattern>` +
    `<clipPath id="${id}-clip"><rect x="0" y="0" width="100" height="140" rx="6"/></clipPath>` +
    `<filter id="${id}-ds" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="3" stdDeviation="2.6" flood-color="#000" flood-opacity="0.6"/></filter>` +
    `<filter id="${id}-glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="0.7"/></filter>` +
    `<linearGradient id="${id}-beam" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0.5"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>` +
    `</defs>`;

  // Dynasty: turning gold rays and a breathing glow behind the crown.
  const dynBack =
    isDyn && motion
      ? `<g><animateTransform attributeName="transform" type="rotate" values="0 50 54;360 50 54" dur="36s" repeatCount="indefinite"/>` +
        `<path d="${rays}" stroke="#f6cf5c" stroke-width="3.4" opacity="0.16"/></g>` +
        `<g transform="${glyphT}"><path d="${glyph}" fill="none" stroke="#ffcf40" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" filter="url(#${id}-glow)" opacity="0.3">` +
        `<animate attributeName="opacity" values="0.15;0.8;0.15" dur="3.2s" repeatCount="indefinite"/></path></g>`
      : "";
  // All-Pro: two sweeping stadium spotlights and a pulse ring from the cup.
  const proBack =
    isPro && motion
      ? `<path d="M10 142 L0 -14 L26 -14 Z" fill="url(#${id}-beam)" style="mix-blend-mode:screen"><animateTransform attributeName="transform" type="rotate" values="-16 10 142;14 10 142;-16 10 142" dur="6s" repeatCount="indefinite"/></path>` +
        `<path d="M90 142 L74 -14 L100 -14 Z" fill="url(#${id}-beam)" style="mix-blend-mode:screen"><animateTransform attributeName="transform" type="rotate" values="16 90 142;-14 90 142;16 90 142" dur="6s" begin="-2s" repeatCount="indefinite"/></path>` +
        `<circle cx="50" cy="54" r="10" fill="none" stroke="#d9ffe8" stroke-width="1.4" opacity="0"><animate attributeName="r" values="10;54" dur="2.8s" repeatCount="indefinite"/>` +
        `<animate attributeName="opacity" values="0.85;0" dur="2.8s" repeatCount="indefinite"/><animate attributeName="stroke-width" values="1.8;0.2" dur="2.8s" repeatCount="indefinite"/></circle>`
      : "";
  // Dynasty: embers rising. All-Pro: falling confetti.
  let front = "";
  if (isDyn && motion) {
    const embers: [number, number, number, number, number][] = [
      [20, 0.9, 4.2, 0, 28], [33, 0.7, 5, -1.6, 34], [45, 1.1, 4.6, -3.1, 26], [57, 0.8, 3.8, -0.9, 30],
      [68, 1, 4.9, -2.4, 32], [80, 0.7, 4.4, -3.6, 36], [39, 0.6, 3.6, -2, 40], [62, 0.6, 4, -0.3, 38],
    ];
    front += `<g fill="#ffd65a">`;
    for (const [x, r, dur, begin, top] of embers) {
      front +=
        `<circle cx="${x}" cy="112" r="${r}" opacity="0"><animate attributeName="cy" values="112;${top}" dur="${dur}s" begin="${begin}s" repeatCount="indefinite"/>` +
        `<animate attributeName="cx" values="${x};${x + 3};${x - 1}" dur="${dur}s" begin="${begin}s" repeatCount="indefinite"/>` +
        `<animate attributeName="opacity" values="0;1;0" dur="${dur}s" begin="${begin}s" repeatCount="indefinite"/></circle>`;
    }
    front += `</g>`;
  }
  if (isPro && motion) {
    const bits: [number, string, number, number, number][] = [
      [12, "#4ade80", 3.4, 0, 5], [22, "#fde047", 3.9, -1.2, -4], [31, "#ffffff", 3.1, -2.3, 6], [40, "#22d3ee", 3.6, -0.6, -5],
      [49, "#f472b6", 4.1, -2.9, 4], [58, "#4ade80", 3.3, -1.8, -6], [67, "#a78bfa", 3.7, -3.3, 5], [76, "#fde047", 3.2, -0.2, -3],
      [85, "#ffffff", 4, -2.1, 4], [6, "#22d3ee", 3.5, -1.5, -4], [92, "#f472b6", 3.8, -2.6, 6], [53, "#fde047", 4.3, -3.8, -5],
    ];
    bits.forEach(([x, c, dur, begin, drift], i) => {
      const w = i % 2 ? 1.6 : 1.8;
      const h = i % 2 ? 2.6 : 3;
      const spin = (0.8 + (i % 5) * 0.15).toFixed(2);
      front +=
        `<g><animateTransform attributeName="transform" type="translate" values="0 -10;${drift} 150" dur="${dur}s" begin="${begin}s" repeatCount="indefinite"/>` +
        `<rect x="${x}" y="0" width="${w}" height="${h}" fill="${c}"><animateTransform attributeName="transform" type="rotate" values="0 ${n(x + w / 2)} ${n(h / 2)};${i % 2 ? -360 : 360} ${n(x + w / 2)} ${n(h / 2)}" dur="${spin}s" repeatCount="indefinite"/></rect></g>`;
    });
  }

  const band = "M0 96 L100 84 L100 106 L0 118 Z";
  const body =
    `<g filter="url(#${id}-ds)">` +
    `<g clip-path="url(#${id}-clip)">` +
    `<rect width="100" height="140" fill="url(#${id}-art)"/>` +
    `<path d="${rays}" stroke="${step ? "#ffffff" : t.ray}" stroke-width="2.6" opacity="${t.rayOp}"/>` +
    `<rect width="100" height="140" fill="url(#${id}-st)" opacity="0.18"/>` +
    dynBack +
    proBack +
    `<g transform="${glyphT}"><path d="${glyph}" fill="none" stroke="rgba(0,0,0,0.6)" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" transform="translate(0.15 0.35)"/>` +
    `<path d="${glyph}" fill="none" stroke="${glyphColor}" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></g>` +
    front +
    // Foil strength: Dynasty keeps its black ground, so its gold foil is lighter than the rainbow foil.
    `<rect width="100" height="140" fill="url(#${id}-holo)" opacity="${isDyn ? 0.28 : holoKey === "gold" ? 0.35 : holoKey !== "none" ? 0.45 : 0.16}" style="mix-blend-mode:color-dodge"/>` +
    `<path d="${band}" fill="rgba(0,0,0,0.45)" transform="translate(0 2)"/>` +
    `<path d="${band}" fill="url(#${id}-frame)"/>` +
    (t.hazard && !step ? `<path d="${band}" fill="url(#${id}-hz)"/>` : "") +
    `<text x="50" y="104.6" text-anchor="middle" font-size="${fs}" font-weight="800" letter-spacing="0.3" fill="${darkFrame ? "#ffffff" : "#111318"}" ` +
    `stroke="${darkFrame ? "rgba(0,0,0,0.7)" : "rgba(255,255,255,0.35)"}" stroke-width="${t.hazard && !step ? 1.4 : 0.5}" paint-order="stroke" transform="rotate(-6.84 50 101)" font-family="${FONT}">${esc(name)}</text>` +
    `<rect x="0" y="112" width="100" height="28" fill="rgba(0,0,0,0.55)"/>` +
    `<g transform="translate(-7.6 11.6)"><path d="${pipsOn || "M0 0"}" fill="${accent}"/><path d="${pipsOff || "M0 0"}" fill="none" stroke="rgba(255,255,255,0.35)" stroke-width="0.6"/></g>` +
    `<text x="50" y="135.4" text-anchor="middle" font-size="3.8" letter-spacing="0.8" fill="#c7ccd6" font-family="${FONT}">${t.rank ? `TIER ${t.rank} OF 9 · LEAGUE DESK` : opts.founder ? `EST. ${opts.founder.since} · ${opts.founder.seasons} SEASONS` : "FOUNDING MEMBER · LEAGUE DESK"}</text>` +
    `</g>` +
    `<text x="7" y="13" font-size="6" font-weight="800" letter-spacing="0.8" fill="#ffffff" stroke="rgba(0,0,0,0.6)" stroke-width="1.2" paint-order="stroke" font-family="${FONT}">${esc(tierLabel)}</text>` +
    // An empty points label drops the hex badge (points hidden from guests).
    (pts
      ? `<path d="M83 6 L92.5 11.5 L92.5 22.5 L83 28 L73.5 22.5 L73.5 11.5 Z" fill="url(#${id}-frame)" stroke="rgba(0,0,0,0.5)" stroke-width="0.5"/>` +
        `<text x="83" y="19.6" text-anchor="middle" font-size="${hexFs}" font-weight="800" fill="${darkFrame ? "#ffffff" : "#111318"}" font-family="${FONT}">${esc(pts)}</text>`
      : "") +
    `<rect x="1" y="1" width="98" height="138" rx="5.2" fill="none" stroke="url(#${id}-frame)" stroke-width="2.2"/>` +
    (isDyn && motion
      ? `<rect x="1" y="1" width="98" height="138" rx="5.2" fill="none" stroke="#fffbe6" stroke-width="2.4" stroke-linecap="round" pathLength="100" stroke-dasharray="7 43"><animate attributeName="stroke-dashoffset" values="0;-100" dur="3.6s" repeatCount="indefinite"/></rect>`
      : "") +
    (isPro && motion
      ? `<rect x="1" y="1" width="98" height="138" rx="5.2" fill="none" stroke="#eafff2" stroke-width="1.7" stroke-linecap="round" pathLength="100" stroke-dasharray="0.01 2.5"><animate attributeName="stroke-dashoffset" values="0;-2.51" dur="0.6s" repeatCount="indefinite"/></rect>`
      : "") +
    `<rect width="100" height="140" rx="6" fill="url(#${id}-sheen)"/>` +
    (sparkly && state === "earned"
      ? `<g fill="#fff8d6">` +
        ([
          [22, 34, 3.6, 2.4, 0],
          [79, 42, 2.8, 2.8, 0.7],
          [30, 76, 2.4, 2.2, 1.3],
          [71, 72, 3.2, 3.1, 0.4],
          [54, 24, 2.2, 2.6, 1.9],
        ] as const)
          .map(([x, y, r, dur, b]) =>
            motion
              ? `<path d="${spark(x, y, r)}" opacity="0"><animate attributeName="opacity" values="0;1;0" dur="${dur}s" begin="${b}s" repeatCount="indefinite"/></path>`
              : `<path d="${spark(x, y, r)}" opacity="0.85"/>`,
          )
          .join("") +
        `</g>`
      : "") +
    `</g>`;

  return svgOpen(CARD_VIEWBOX, opts, `${opts.name} (${TIER_LABEL[opts.tier]}${opts.step ? `, ${opts.step}` : ""})`) + defs + body + stateOverlay(state, 50, 54, 100) + `</svg>`;
}

// ---------------------------------------------------------------------------------------------------------------
// D2 Halo ring (viewBox content 100 x 100)
// ---------------------------------------------------------------------------------------------------------------

export const RING_VIEWBOX: [number, number, number, number] = [-5, -4, 110, 110];

function polygon(count: number, rx: number, ry: number, start: number, radii?: readonly number[]): Pt[] {
  const pts: Pt[] = [];
  for (let i = 0; i < count; i++) {
    const a = start + (i / count) * Math.PI * 2;
    const r = radii ? (radii[i] ?? 1) : 1;
    pts.push([50 + Math.cos(a) * rx * r, 50 + Math.sin(a) * ry * r]);
  }
  return pts;
}
const outline = (pts: readonly Pt[]) => pts.map((p, i) => `${i ? "L" : "M"}${n(p[0])} ${n(p[1])}`).join(" ") + " Z ";

function stoneOutline(cut: Cut): Pt[] {
  const up = -Math.PI / 2;
  switch (cut) {
    case "round":
      return polygon(16, 34, 34, up);
    case "pearl":
      return polygon(40, 31, 31, up);
    case "emerald":
      return [[37, 16], [63, 16], [72, 25], [72, 75], [63, 84], [37, 84], [28, 75], [28, 25]];
    case "trillion":
      return polygon(3, 39, 39, up);
    case "hexagon":
      return polygon(6, 35, 35, up);
    case "kite":
      return [[50, 13], [79, 50], [50, 87], [21, 50]];
    case "oval":
      return polygon(14, 27, 35, up);
    case "princess":
      return [[23, 23], [77, 23], [77, 77], [23, 77]];
    case "coal":
      return polygon(9, 34, 33, up, [0.98, 0.84, 1, 0.88, 0.97, 0.8, 0.93, 0.86, 1]);
  }
}

export function renderRing(opts: MarkOptions): string {
  const t = RING_TIERS[opts.tier];
  const cut = CUTS[t.cut];
  const state = opts.state ?? "earned";
  const motion = (opts.animate ?? true) && state === "earned";
  const id = `hr${cleanUid(opts.uid)}`;
  const step = opts.step ?? null;
  const m = METAL[step ?? t.metal];
  const glyph = GLYPHS[opts.awardId] ?? FALLBACK_GLYPH;
  const coal = t.cut === "coal";
  const pearl = t.cut === "pearl";
  const isDyn = opts.tier === "dynasty" && !step;
  const isPro = opts.tier === "allpro" && !step;
  const showBand = opts.bandText ?? true;

  // Faceted stone: crown facets lit from the top left, a table, prongs.
  const outer = stoneOutline(t.cut);
  const table = outer.map((p): Pt => [50 + (p[0] - 50) * cut.ts, 50 + (p[1] - 50) * cut.ts]);
  const L = -Math.PI * 0.75;
  let light = "";
  let hi = "";
  let dark = "";
  let all = "";
  if (!pearl) {
    for (let i = 0; i < outer.length; i++) {
      const j = (i + 1) % outer.length;
      const oi = outer[i]!;
      const oj = outer[j]!;
      const ti = table[i]!;
      const tj = table[j]!;
      const b = Math.cos(Math.atan2((oi[1] + oj[1]) / 2 - 50, (oi[0] + oj[0]) / 2 - 50) - L);
      const A = outline([oi, oj, ti]);
      const B = outline([oj, tj, ti]);
      all += A + B;
      if (b > 0.8) hi += A;
      else if (b > 0.3) light += A;
      else if (b < -0.35) dark += A;
      const b2 = b - 0.55;
      if (b2 > 0.3) light += B;
      else if (b2 < -0.35) dark += B;
    }
  }
  const pick =
    outer.length > 8
      ? pearl
        ? [0, 10, 20, 30]
        : [0, Math.round(outer.length / 4), Math.round(outer.length / 2), Math.round((3 * outer.length) / 4)]
      : outer.map((_, k) => k);
  let prongs = "";
  for (const k of pick) {
    const p = outer[k];
    if (!p) continue;
    const dx = p[0] - 50;
    const dy = p[1] - 50;
    const len = Math.hypot(dx, dy) || 1;
    const px = 50 + dx * (1 + 1.2 / len);
    const py = 50 + dy * (1 + 1.2 / len);
    prongs += `M${n(px - 2.6)} ${n(py)} a2.6 2.6 0 1 0 5.2 0 a2.6 2.6 0 1 0 -5.2 0 Z `;
  }

  // Halo of pavé stones: 8 / 16 / 24 for bronze / silver / gold, 24 otherwise.
  const count = step === "bronze" ? 8 : step === "silver" ? 16 : 24;
  let pave = "";
  let paveSparks = "";
  const chase = 2.4;
  // Layout, outside in: metal rim (48-46), enamel band with the engraved name (46-39.5), metal lip, dark seat
  // (38.6), the halo of small stones (35.6), then the centre stone at 80%.
  const R_PAVE = 36.6;
  const S_PAVE = 1.6;
  for (let q = 0; q < count; q++) {
    const a = (q / count) * Math.PI * 2;
    const x = 50 + Math.cos(a) * R_PAVE;
    const y = 50 + Math.sin(a) * R_PAVE;
    pave += `M${n(x - S_PAVE)} ${n(y)} a${S_PAVE} ${S_PAVE} 0 1 0 ${S_PAVE * 2} 0 a${S_PAVE} ${S_PAVE} 0 1 0 ${-S_PAVE * 2} 0 Z `;
    if (motion) {
      paveSparks += `<path d="${spark(x - 0.5, y - 0.5, 1.2)}" opacity="0"><animate attributeName="opacity" values="0;1;0;0" keyTimes="0;0.08;0.2;1" dur="${chase}s" begin="${n((q / count) * chase)}s" repeatCount="indefinite"/></path>`;
    } else if (q % 3 === 0) {
      paveSparks += `<path d="${spark(x - 0.5, y - 0.5, 1)}"/>`;
    }
  }

  const scale = 0.86;
  const gemT = `translate(${n(50 - 50 * scale)} ${n(50 - 50 * scale)}) scale(${scale})`;
  // The award icon is inlaid in bright metal with a dark outline, one size on every cut (about 30% of the ring),
  // so it reads on every stone at any size.
  const gs = 1.45;
  const gw = (opts.small ? 2.8 : 2.1) / gs;
  const etchLip = pearl ? "rgba(255,255,255,0.9)" : "rgba(0,0,0,0.72)";
  const etchLipW = pearl ? gw : gw * 1.9;
  const etchGroove = pearl ? "#334155" : "#ffffff";
  const ringText = `${opts.name.toUpperCase()}${step ? `  ·  ${step.toUpperCase()}` : ""}  ·  LEAGUE DESK`;
  const a = (s: string) => (motion ? s : "");

  const defs =
    `<defs>` +
    `<linearGradient id="${id}-m" x1="0" y1="0" x2="1" y2="1">${metalStops(m)}</linearGradient>` +
    `<radialGradient id="${id}-band" cx="0.4" cy="0.3" r="0.8"><stop offset="0" stop-color="${t.band[0]}"/><stop offset="1" stop-color="${t.band[1]}"/></radialGradient>` +
    `<radialGradient id="${id}-g" cx="0.38" cy="0.32" r="0.8"><stop offset="0" stop-color="${t.gem[0]}"/><stop offset="0.5" stop-color="${t.gem[1]}"/><stop offset="1" stop-color="${t.gem[2]}"/></radialGradient>` +
    `<linearGradient id="${id}-t" x1="0.2" y1="0" x2="0.8" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0.55"/><stop offset="0.45" stop-color="#fff" stop-opacity="0.08"/><stop offset="1" stop-color="#000" stop-opacity="0.2"/></linearGradient>` +
    `<radialGradient id="${id}-pave" cx="0.35" cy="0.3" r="0.8"><stop offset="0" stop-color="#fff"/><stop offset="0.6" stop-color="${coal ? "#4b5563" : t.metal === "silver" ? "#dfe5ec" : "#e7edf5"}"/><stop offset="1" stop-color="${coal ? "#111318" : "#8b95a5"}"/></radialGradient>` +
    `<linearGradient id="${id}-glint" x1="0" y1="0" x2="1" y2="1">` +
    a(`<animateTransform attributeName="gradientTransform" type="translate" values="-1.2 -1.2;-1.2 -1.2;1.2 1.2" keyTimes="0;0.55;1" dur="4.5s" repeatCount="indefinite"/>`) +
    `<stop offset="0.38" stop-color="#fff" stop-opacity="0"/><stop offset="0.5" stop-color="#fff" stop-opacity="${coal ? 0.15 : 0.6}"/><stop offset="0.62" stop-color="#fff" stop-opacity="0"/></linearGradient>` +
    `<clipPath id="${id}-sc"><path d="${outline(outer)}"/></clipPath>` +
    `<path id="${id}-ring" d="M50 50 m-42.6 0 a42.6 42.6 0 1 1 85.2 0 a42.6 42.6 0 1 1 -85.2 0"/>` +
    `<filter id="${id}-ds" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="3.2" stdDeviation="2.6" flood-color="#000" flood-opacity="0.6"/></filter>` +
    `<filter id="${id}-pr" x="-50%" y="-50%" width="200%" height="200%"><feDropShadow dx="0" dy="0.8" stdDeviation="0.6" flood-color="#000" flood-opacity="0.7"/></filter>` +
    `<filter id="${id}-glow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="1.4"/></filter>` +
    `</defs>`;

  const body =
    `<g filter="url(#${id}-ds)">` +
    `<circle cx="50" cy="50" r="48" fill="url(#${id}-m)" stroke="rgba(0,0,0,0.5)" stroke-width="0.6"/>` +
    `<circle cx="50" cy="50" r="47" fill="none" stroke="${m[4]}" stroke-width="1.1" stroke-dasharray="0.9 0.9" opacity="0.8"/>` +
    // Dynasty: two gold lights travel around the bezel. All-Pro: marquee bulbs chase around it.
    (isDyn && motion
      ? `<circle cx="50" cy="50" r="47" fill="none" stroke="#fffbe6" stroke-width="2" stroke-linecap="round" pathLength="100" stroke-dasharray="7 43"><animate attributeName="stroke-dashoffset" values="0;-100" dur="3.6s" repeatCount="indefinite"/></circle>`
      : "") +
    (isPro && motion
      ? `<circle cx="50" cy="50" r="47" fill="none" stroke="#eafff2" stroke-width="1.6" stroke-linecap="round" pathLength="100" stroke-dasharray="0.01 2.5"><animate attributeName="stroke-dashoffset" values="0;-2.5" dur="0.6s" repeatCount="indefinite"/></circle>`
      : "") +
    `<circle cx="50" cy="50" r="46" fill="url(#${id}-band)"/>` +
    `<circle cx="50" cy="50" r="46" fill="none" stroke="rgba(0,0,0,0.45)" stroke-width="0.5"/>` +
    `<circle cx="50" cy="50" r="45.3" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="0.5"/>` +
    (showBand
      ? `<text font-size="4.6" font-weight="800" letter-spacing="1.2" fill="${t.bandText}" stroke="rgba(0,0,0,0.45)" stroke-width="0.5" paint-order="stroke" font-family="${FONT}"><textPath href="#${id}-ring" startOffset="25%" text-anchor="middle">${esc(ringText)}</textPath></text>`
      : "") +
    `<circle cx="50" cy="50" r="39.5" fill="url(#${id}-m)" stroke="rgba(0,0,0,0.5)" stroke-width="0.4"/>` +
    `<circle cx="50" cy="50" r="38.6" fill="#0c0803"/>` +
    // Dynasty: a warm gold aura breathes around the seat.
    (isDyn && motion
      ? `<circle cx="50" cy="50" r="38.5" fill="none" stroke="#ffd65a" stroke-width="3" filter="url(#${id}-glow)" opacity="0.2"><animate attributeName="opacity" values="0.15;0.75;0.15" dur="3.2s" repeatCount="indefinite"/></circle>`
      : "") +
    // The halo turns slowly while a sparkle chases round it.
    `<g>` +
    a(`<animateTransform attributeName="transform" type="rotate" values="0 50 50;360 50 50" dur="48s" repeatCount="indefinite"/>`) +
    `<path d="${pave}" fill="url(#${id}-pave)" stroke="rgba(0,0,0,0.45)" stroke-width="0.35"/>` +
    `<g fill="#fff" opacity="0.95">${paveSparks}</g>` +
    `</g>` +
    `<g transform="${gemT}">` +
    `<path d="${outline(outer)}" fill="url(#${id}-g)"/>` +
    `<path d="${light || "M0 0"}" fill="#fff" opacity="${coal ? 0.1 : 0.26}"/>` +
    `<path d="${hi || "M0 0"}" fill="#fff" opacity="${coal ? 0.18 : 0.55}"/>` +
    `<path d="${dark || "M0 0"}" fill="#000" opacity="${coal ? 0.35 : 0.42}"/>` +
    `<path d="${all || "M0 0"}" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="0.3" stroke-linejoin="round"/>` +
    (pearl ? "" : `<path d="${outline(table)}" fill="url(#${id}-t)" stroke="rgba(255,255,255,0.55)" stroke-width="0.45" opacity="${coal ? 0.35 : 1}"/>`) +
    `<g transform="translate(${n(50 - 12 * gs)} ${n(50 - 12 * gs)}) scale(${gs})">` +
    `<path d="${glyph}" fill="none" stroke="${etchLip}" stroke-width="${n(etchLipW)}" stroke-linecap="round" stroke-linejoin="round" transform="translate(0 0.15)"/>` +
    `<path d="${glyph}" fill="none" stroke="${etchGroove}" stroke-width="${n(gw)}" stroke-linecap="round" stroke-linejoin="round"/>` +
    `</g>` +
    // A glint of light sweeps across the stone.
    `<rect width="100" height="100" fill="url(#${id}-glint)" clip-path="url(#${id}-sc)"/>` +
    `<path d="${outline(outer)}" fill="none" stroke="rgba(0,0,0,0.45)" stroke-width="0.6"/>` +
    `<path d="${spark(37, 33, 5.5)} ${spark(62, 62, 2.6)}" fill="#fff" opacity="${coal ? 0.25 : 0.95}">` +
    a(coal ? "" : `<animate attributeName="opacity" values="0.45;1;0.45" dur="2.2s" repeatCount="indefinite"/>`) +
    `</path>` +
    `<path d="${prongs}" fill="url(#${id}-m)" stroke="rgba(0,0,0,0.45)" stroke-width="0.4" filter="url(#${id}-pr)"/>` +
    `</g>` +
    // All-Pro: a pulse ring rises off the stone.
    (isPro && motion
      ? `<circle cx="50" cy="50" r="6" fill="none" stroke="#d9ffe8" stroke-width="1.2" opacity="0"><animate attributeName="r" values="6;33" dur="2.8s" repeatCount="indefinite"/>` +
        `<animate attributeName="opacity" values="0.9;0" dur="2.8s" repeatCount="indefinite"/><animate attributeName="stroke-width" values="1.6;0.2" dur="2.8s" repeatCount="indefinite"/></circle>`
      : "") +
    `</g>`;

  return (
    svgOpen(RING_VIEWBOX, opts, `${opts.name} (${TIER_LABEL[opts.tier]}, ${t.stone}${step ? `, ${step}` : ""})`) +
    defs +
    body +
    stateOverlay(state, 50, 50, 100) +
    `</svg>`
  );
}

/** Either look, by style. */
export const renderMark = (style: HardwareStyle, opts: MarkOptions) => (style === "rings" ? renderRing(opts) : renderCard(opts));
