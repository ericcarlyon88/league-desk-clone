"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { audit } from "@/lib/auth/accounts";
import { requireAdmin } from "@/lib/auth/web";
import { savedTheme, saveTheme } from "@/lib/league-setup";
import { PRESETS, checks, isTheme, type Theme } from "@/lib/theme";

const back = (kind: "ok" | "error", message: string): never => redirect(`/admin/theme?${kind}=${encodeURIComponent(message)}`);

/** Saves the colour theme for the whole site. Owners only; audited. Refused if any text would be hard to read. */
export async function saveThemeAction(form: FormData) {
  const me = await requireAdmin("site-look");
  const db = await getDb();
  const pick = (k: string) => String(form.get(k) ?? "").toLowerCase();
  const preset = String(form.get("preset") ?? "");
  const next: Theme = { page: pick("page"), panel: pick("panel"), text: pick("text"), muted: pick("muted"), accent: pick("accent"), ...(PRESETS.some((p) => p.key === preset) ? { preset } : {}) };
  if (!isTheme(next)) back("error", "Pick all five colours.");
  const failing = checks(next).filter((c) => c.ratio < c.need);
  if (failing.length) back("error", `Not saved: some text would be hard to read (${failing.map((c) => c.label.toLowerCase()).join(", ")}). Change those colours and try again.`);
  await saveTheme(db, next, me.username);
  await audit(db, me.username, "theme-changed", "site_theme", { from: savedTheme(), to: next });
  revalidatePath("/", "layout");
  back("ok", "Colours saved. Every page uses them now.");
}

/** Back to the built-in look. */
export async function resetThemeAction() {
  const me = await requireAdmin("site-look");
  const db = await getDb();
  const before = savedTheme();
  await saveTheme(db, null, me.username);
  await audit(db, me.username, "theme-changed", "site_theme", { from: before, to: null });
  revalidatePath("/", "layout");
  back("ok", "Back to the built-in colours.");
}
