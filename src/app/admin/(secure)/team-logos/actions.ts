"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { cleanSvg } from "@/config/league";
import { logoKeyOf } from "@/components/site/logo-src";
import { audit } from "@/lib/auth/accounts";
import { requireAdmin } from "@/lib/auth/web";
import { getLeague } from "@/lib/site/model";
import { saveTeamLogos } from "@/lib/league-setup";

const MAX = 200_000;
const back = (kind: "ok" | "error", message: string): never => redirect(`/admin/team-logos?${kind}=${encodeURIComponent(message)}`);

/**
 * Uploads team logos. Each file goes to the team whose name matches the file name (letters and digits only, so
 * "Last Call.svg", "last-call.svg" and "lastcall.svg" all mean Last Call), or to the team picked on its row.
 * Owners only; audited.
 */
export async function uploadTeamLogosAction(form: FormData) {
  const me = await requireAdmin("site-look");
  const db = await getDb();
  const L = await getLeague();
  const known = new Set(L.teams.map((t) => logoKeyOf(t.name)).filter(Boolean));
  const forKey = String(form.get("key") ?? "");
  const files = form.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
  if (!files.length) back("error", "Pick at least one SVG file.");
  const changes: Record<string, string> = {};
  const skipped: string[] = [];
  for (const f of files) {
    const key = forKey && known.has(forKey) ? forKey : logoKeyOf(f.name.replace(/\.svg$/i, ""));
    if (!known.has(key)) { skipped.push(`${f.name} (no team with that name)`); continue; }
    if (f.size > MAX) { skipped.push(`${f.name} (over 200 KB)`); continue; }
    try {
      changes[key] = cleanSvg(await f.text(), f.name);
    } catch {
      skipped.push(`${f.name} (not a plain SVG)`);
    }
  }
  const keys = Object.keys(changes);
  if (keys.length) {
    await saveTeamLogos(db, changes, me.username);
    await audit(db, me.username, "team-logos-uploaded", "team_logos", { teams: keys });
    revalidatePath("/", "layout");
  }
  const done = keys.length ? `${keys.length} logo${keys.length === 1 ? "" : "s"} saved.` : "No logos saved.";
  if (skipped.length) back(keys.length ? "ok" : "error", `${done} Skipped: ${skipped.join("; ")}.`);
  back("ok", `${done} They show on the site within five minutes (sooner after a page refresh).`);
}

/** Removes an uploaded logo, so the team goes back to its built-in drawing or monogram. */
export async function removeTeamLogoAction(form: FormData) {
  const me = await requireAdmin("site-look");
  const db = await getDb();
  const key = String(form.get("key") ?? "");
  if (!key) back("error", "Nothing to remove.");
  await saveTeamLogos(db, { [key]: null }, me.username);
  await audit(db, me.username, "team-logo-removed", "team_logos", { team: key });
  revalidatePath("/", "layout");
  back("ok", "Logo removed.");
}
