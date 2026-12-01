/** Trophy-cabinet shelves, from the approved spec (hardware-design/awards-spec.json). */
import spec from "../../../hardware-design/awards-spec.json";

export const SHELVES = ["Founders", "Banners", "Crowns", "Milestones", "Season honors", "Gameballs", "Scars"] as const;
export type Shelf = (typeof SHELVES)[number];

const BY_ID = new Map((spec as { awards: { id: string; shelf?: string }[] }).awards.map((a) => [a.id, a.shelf]));

/** Awards added after the shelves were drawn get the shelf of their kind. */
export function shelfOf(award: { id: string; tier: string; cadence: string }): Shelf {
  const s = BY_ID.get(award.id);
  if (s && (SHELVES as readonly string[]).includes(s)) return s as Shelf;
  if (award.tier === "waiverwire") return "Scars";
  if (award.id === "back-to-back") return "Crowns";
  if (award.cadence.startsWith("Weekly")) return "Gameballs";
  if (award.cadence.startsWith("Career")) return "Milestones";
  return "Season honors";
}
