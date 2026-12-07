/** Site-wide settings an admin can change (the site_settings table). */
import { eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { siteSettings } from "@/db/schema";
import type { HardwareStyle } from "@/components/hardware/hardware-art";
import { isHardwareStyle } from "@/components/hardware/hardware-styles";
import { DEFAULT_PILL_LOOK, isPillLook, type PillLook } from "@/components/hardware/pill-looks";
import { DEFAULT_BANNER_COLORS, isBannerColors, type BannerColors } from "@/components/hardware/banner-colors";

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

/** How the whole site draws hardware: Chrome cards (default), Halo rings, or one of the newer looks. */
export async function getHardwareStyle(db: Db): Promise<HardwareStyle> {
  const v = await read(db, "hardware_style");
  return isHardwareStyle(v) ? v : "cards";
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

/** How player trophy-shelf pills are drawn (Metal tag unless an admin picks another look). */
export async function getPlayerPillLook(db: Db): Promise<PillLook> {
  const v = await read(db, "player_pill_look");
  return isPillLook(v) ? v : DEFAULT_PILL_LOOK;
}

export async function setPlayerPillLook(db: Db, look: PillLook, actor: string) {
  await write(db, "player_pill_look", look, actor);
}

/** Division banner colours: East and West colourway and the top-tier look. Set M (ice and orchid) by default. */
export async function getBannerColors(db: Db): Promise<BannerColors> {
  const v = await read(db, "banner_colors");
  return isBannerColors(v) ? v : DEFAULT_BANNER_COLORS;
}

export async function setBannerColors(db: Db, colors: BannerColors, actor: string) {
  await write(db, "banner_colors", colors, actor);
}
