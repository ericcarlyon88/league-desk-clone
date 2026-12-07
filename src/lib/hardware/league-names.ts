/**
 * The two divisions that get trophies and banners. Their award ids and colour settings use fixed slots ("east",
 * "west"); the names people see come from the league (divisionNames in leagues/<slug>.json or Admin › League setup).
 */
import { league } from "@/config/league";

export type DivisionSlot = "east" | "west";
export const DIVISION_SLOTS: DivisionSlot[] = ["east", "west"];

/** The division's name as the league calls it ("East" unless the league says otherwise). */
export const divisionLabel = (slot: DivisionSlot): string => league().divisionNames[slot];

/** The slot for a division name, matched the way the award rules match it (any case), or null. */
export function slotOf(name: string): DivisionSlot | null {
  const n = name.trim().toLowerCase();
  return DIVISION_SLOTS.find((s) => divisionLabel(s).trim().toLowerCase() === n) ?? null;
}

/** Fixed text written for East and West, with the league's own division names. Unchanged for an East/West league. */
export function relabelDivisions(text: string): string {
  const east = divisionLabel("east"), west = divisionLabel("west");
  if (east === "East" && west === "West") return text;
  return text.replace(/\bEast\b/g, "\u0000").replace(/\bWest\b/g, west).replace(/\u0000/g, east).replace(/\bEAST\b/g, east.toUpperCase()).replace(/\bWEST\b/g, west.toUpperCase());
}

/** A division's own name for a slot name ("East"), or undefined when the league uses the slot name itself. */
export function renamedDivision(slotName: string | undefined): string | undefined {
  if (!slotName) return undefined;
  const label = relabelDivisions(slotName);
  return label !== slotName ? label : undefined;
}

// ---- The league trophy's name (trophyName: "The Champs Cup" unless the league names it otherwise) ----

const DEFAULT_TROPHY = "The Champs Cup";
/** "The League Cup" → "League Cup". */
const bare = (name: string) => name.replace(/^the\s+/i, "");

/** The trophy without "The", plural: "Champs Cups". For table headings and counts. */
export const trophyPlural = (): string => `${bare(league().trophyName)}s`;

/** Fixed text written for The Champs Cup, with the league's own trophy name. Unchanged when it's The Champs Cup. */
export function relabelTrophy(text: string): string {
  const name = league().trophyName;
  if (name === DEFAULT_TROPHY) return text;
  const b = bare(name);
  const the = /^the\s/i.test(name);
  return text
    .replace(/\bThe Champs Cup\b/g, the ? `The ${b}` : b)
    .replace(/\bthe Champs Cup\b/g, the ? `the ${b}` : b)
    .replace(/\bChamps Cups\b/g, `${b}s`)
    .replace(/\bChamps Cup\b/g, b);
}

/** Award text with the league's own division and trophy names. */
export const relabelAward = (text: string): string => relabelTrophy(relabelDivisions(text));
