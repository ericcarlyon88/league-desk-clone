/** Award catalog helpers shared by the public and admin hardware pages. */
import { asc } from "drizzle-orm";
import type { Db } from "@/db/client";
import { awards } from "@/db/schema";
import type { MarkState, TierKey } from "@/components/hardware/hardware-art";

export type AwardRow = typeof awards.$inferSelect;

/** Points as printed on a mark: "+100", "−40" (a real minus sign). No points (Founder awards) prints nothing. */
/** An award's rule as the public sees it: internal notes such as "(proposed …)" or "(formerly …)" stay in admin. */
export const publicDescription = (d: string) => d.replace(/\s*\((proposed|formerly)[^)]*\)/gi, "");

export const pointsLabel = (n: number) => (n === 0 ? "" : n < 0 ? `−${-n}` : `+${n}`);

/** How an award a manager holds is drawn, from the award's admin status. Earned grants are never removed. */
export function heldState(status: AwardRow["status"]): MarkState {
  return status === "archived" ? "retired" : status === "disabled" ? "paused" : "earned";
}

export const asTier = (t: AwardRow["tier"]): TierKey => t;

/** Every award in catalog order (tier, then points high to low, as seeded). */
export async function listAwards(db: Db): Promise<AwardRow[]> {
  return db.select().from(awards).orderBy(asc(awards.sortOrder));
}
