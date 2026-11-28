/** Rows every install starts with. Safe to run on every start: existing rows are left alone. */
import type { Db } from "./client";
import { articleSchedules } from "./schema";

/** Starting publishing slots (America/Chicago; day 0 = Sunday). Admins change them later. */
export const DEFAULT_SCHEDULES = [
  { type: "recap", label: "Weekly Recap", draftDay: 2, draftTime: "06:00", publishDay: 2, publishTime: "09:00", firstWeek: 1, lastWeek: null },
  { type: "power-rankings", label: "Power Rankings", draftDay: 2, draftTime: "06:00", publishDay: 3, publishTime: "09:00", firstWeek: 1, lastWeek: 14 },
  { type: "waiver-wire", label: "Waiver Wire", draftDay: 3, draftTime: "06:00", publishDay: 3, publishTime: "12:00", firstWeek: 1, lastWeek: 15 },
  { type: "playoff-picture", label: "Playoff Picture", draftDay: 3, draftTime: "06:00", publishDay: 4, publishTime: "09:00", firstWeek: 8, lastWeek: null },
  { type: "preview", label: "Week Preview", draftDay: 5, draftTime: "06:00", publishDay: 5, publishTime: "12:00", firstWeek: 1, lastWeek: null },
] as const;

export async function seedDefaults(db: Db): Promise<void> {
  await db
    .insert(articleSchedules)
    .values(DEFAULT_SCHEDULES.map((s) => ({ ...s, lastWeek: s.lastWeek ?? null, autoPublish: true, enabled: true })))
    .onConflictDoNothing();
}
