/** Rows every install starts with. Safe to run on every start: existing rows are left alone. */
import { league } from "@/config/league";
import type { Db } from "./client";
import { articleSchedules } from "./schema";

/** Publishing slots come from the league's config file; admins change them later in the database. */
export async function seedDefaults(db: Db): Promise<void> {
  const slots = league().schedules;
  if (!slots.length) return;
  await db
    .insert(articleSchedules)
    .values(slots.map((s) => ({ ...s, autoPublish: true, enabled: true })))
    .onConflictDoNothing();
}
