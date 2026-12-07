"use server";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { awards } from "@/db/schema";
import { relabelDivisions } from "@/lib/hardware/league-names";
import { audit } from "@/lib/auth/accounts";
import { requireAdmin } from "@/lib/auth/web";
import { runAwardRules } from "@/lib/hardware/engine";
import { STYLES, isHardwareStyle } from "@/components/hardware/hardware-styles";
import { getBannerColors, getHardwareStyle, getPlayerPillLook, getShowHardwarePoints, setBannerColors, setHardwareStyle, setPlayerPillLook, setShowHardwarePoints } from "@/lib/settings";
import { colorway, isBannerColors } from "@/components/hardware/banner-colors";
import { PILL_LOOKS, isPillLook } from "@/components/hardware/pill-looks";

const STATUSES = ["enabled", "disabled", "archived"] as const;
type Status = (typeof STATUSES)[number];

function done(message: string): never {
  revalidatePath("/", "layout"); // every public page re-renders with the new look
  redirect(`/admin/hardware?ok=${encodeURIComponent(message)}`);
}

/** Cards or rings for the whole site. Owners only (Eric, Nov 30, 2026); audited. */
export async function saveArtStyleAction(form: FormData) {
  const me = await requireAdmin("site-look");
  const db = await getDb();
  const raw = form.get("style");
  if (!isHardwareStyle(raw)) throw new Error("Pick one of the art styles.");
  const before = await getHardwareStyle(db);
  if (raw !== before) {
    await setHardwareStyle(db, raw, me.username);
    await audit(db, me.username, "hardware-style-changed", "hardware_style", { from: before, to: raw });
  }
  done(`Art style saved: ${STYLES.find((x) => x.key === raw)?.label ?? raw}.`);
}

/** How player trophy-shelf pills look across the site. Owners only, like the art style; audited. */
export async function savePlayerPillAction(form: FormData) {
  const me = await requireAdmin("site-look");
  const db = await getDb();
  const raw = form.get("pillLook");
  if (!isPillLook(raw)) throw new Error("Pick one of the pill looks.");
  const before = await getPlayerPillLook(db);
  if (raw !== before) {
    await setPlayerPillLook(db, raw, me.username);
    await audit(db, me.username, "player-pill-look-changed", "player_pill_look", { from: before, to: raw });
  }
  done(`Player pills saved: ${PILL_LOOKS.find((x) => x.key === raw)?.label ?? raw}.`);
}

/** Division banner colours: East and West each from any colourway, plus the 5+ look. Owners only; audited. */
export async function saveBannerColorsAction(form: FormData) {
  const me = await requireAdmin("site-look");
  const db = await getDb();
  const next = { east: form.get("east"), west: form.get("west"), top: form.get("top") };
  if (!isBannerColors(next)) throw new Error("Pick an East colour, a West colour and a 5+ look.");
  const before = await getBannerColors(db);
  if (before.east !== next.east || before.west !== next.west || before.top !== next.top) {
    await setBannerColors(db, next, me.username);
    await audit(db, me.username, "banner-colors-changed", "banner_colors", { from: before, to: next });
  }
  done(relabelDivisions(`Banner colours saved: East ${colorway(next.east)?.label}, West ${colorway(next.west)?.label}.`));
}

/** Whether guests see award points and Hardware Scores. Owners and editors; audited. */
export async function saveGuestPointsAction(form: FormData) {
  const me = await requireAdmin("edit-content");
  const db = await getDb();
  const show = form.get("showPoints") === "yes";
  const before = await getShowHardwarePoints(db);
  if (show !== before) {
    await setShowHardwarePoints(db, show, me.username);
    await audit(db, me.username, "hardware-points-visibility-changed", "hardware_show_points", { from: before, to: show });
  }
  done(show ? "Guest setting saved: points are shown." : "Guest setting saved: points are hidden.");
}

/** Runs the award rules now: recomputes the open season, adds career milestones. Owners and editors; audited. */
export async function runAwardRulesAction() {
  const me = await requireAdmin("edit-content");
  const db = await getDb();
  const r = await runAwardRules(db, me.username);
  await audit(db, me.username, "award-rules-run", "award_grants", { inserted: r.inserted, replacedOpen: r.replacedOpen, flagged: r.flagged });
  done(`Award rules ran: ${r.inserted} added${r.replacedOpen ? `, ${r.replacedOpen} provisional replaced` : ""}${r.flagged.length ? `. Flagged: ${r.flagged.map((f) => f.season).join(", ")}` : ""}.`);
}

/** Enable, disable (pause) or archive (retire) one award. Earned grants are never touched. */
export async function setAwardStatusAction(form: FormData) {
  const me = await requireAdmin("edit-content");
  const db = await getDb();
  const id = String(form.get("id") ?? "");
  const status = String(form.get("status") ?? "") as Status;
  if (!STATUSES.includes(status)) throw new Error("Pick enabled, disabled or archived.");
  const [row] = await db.select().from(awards).where(eq(awards.id, id));
  if (!row) throw new Error("No such award.");
  if (row.status !== status) {
    await db.update(awards).set({ status }).where(eq(awards.id, id));
    await audit(db, me.username, "award-status-changed", id, { from: row.status, to: status });
  }
  done(`${row.name} is ${status}.`);
}
