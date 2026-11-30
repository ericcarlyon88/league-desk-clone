/** Site-wide settings an admin can change (the site_settings table). */
import { eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { siteSettings } from "@/db/schema";
import type { HardwareStyle } from "@/components/hardware/hardware-art";

async function read(db: Db, key: string): Promise<unknown> {
  const [row] = await db.select().from(siteSettings).where(eq(siteSettings.key, key));
  return row?.value;
}

async function write(db: Db, key: string, value: unknown, actor: string) {
  await db
    .insert(siteSettings)
    .values({ key, value, updatedBy: actor })
    .onConflictDoUpdate({ target: siteSettings.key, set: { value, updatedBy: actor, updatedAt: new Date() } });
}

/** How the whole site draws hardware: Chrome cards (default) or Halo rings. */
export async function getHardwareStyle(db: Db): Promise<HardwareStyle> {
  return (await read(db, "hardware_style")) === "rings" ? "rings" : "cards";
}

export async function setHardwareStyle(db: Db, style: HardwareStyle, actor: string) {
  await write(db, "hardware_style", style, actor);
}

/** Whether public visitors see award points and Hardware Scores. Hidden unless an admin turns it on. */
export async function getShowHardwarePoints(db: Db): Promise<boolean> {
  return (await read(db, "hardware_show_points")) === true;
}

export async function setShowHardwarePoints(db: Db, show: boolean, actor: string) {
  await write(db, "hardware_show_points", show, actor);
}
