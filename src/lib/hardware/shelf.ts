/** Trophy-cabinet shelves, from the approved spec (hardware-design/awards-spec.json). */
import spec from "../../../hardware-design/awards-spec.json";

export const SHELVES = ["Founders", "Banners", "Crowns", "Milestones", "Season honors", "Gameballs", "Scars"] as const;
export type Shelf = (typeof SHELVES)[number];
/** Player-only awards (./player-awards): never in an owner's cabinet, only in the catalog and on player pages. */
export const PLAYER_SHELF = "Player Hardware";
export const CATALOG_SHELVES: string[] = [...SHELVES, PLAYER_SHELF];

const BY_ID = new Map((spec as { awards: { id: string; shelf?: string }[] }).awards.map((a) => [a.id, a.shelf]));

/** Awards added after the shelves were drawn get the shelf of their kind. */
export function shelfOf(award: { id: string; tier: string; cadence: string }): Shelf | typeof PLAYER_SHELF {
  const s = BY_ID.get(award.id);
  if (s === PLAYER_SHELF) return PLAYER_SHELF;
  if (s && (SHELVES as readonly string[]).includes(s)) return s as Shelf;
  if (award.tier === "waiverwire") return "Scars";
  if (award.id === "back-to-back") return "Crowns";
  if (award.cadence.startsWith("Weekly")) return "Gameballs";
  if (award.cadence.startsWith("Career")) return "Milestones";
  return "Season honors";
}
