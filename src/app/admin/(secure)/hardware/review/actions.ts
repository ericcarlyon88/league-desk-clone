"use server";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import { can } from "@/lib/auth/roles";
import { requireAdmin } from "@/lib/auth/web";
import { applyReview, type ReviewSave } from "@/lib/hardware/review";

/** Saves the hardware review page's edits to the awards table. Owners and editors; the pill look is owners only. Audited. */
export async function saveReviewAction(json: string): Promise<ReviewSave> {
  const me = await requireAdmin("edit-content");
  if (json.length > 1_000_000) return { applied: [], skipped: [], error: "That list is too large." };
  const db = await getDb();
  const r = await applyReview(db, json, me.username, { canChangePills: can(me.role, "site-look") });
  if (r.applied.length) revalidatePath("/", "layout");
  return r;
}
