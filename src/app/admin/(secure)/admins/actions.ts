"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { AccountError, changePassword, createAdmin, setDisabled, setRole } from "@/lib/auth/accounts";
import { NotAllowed, type Role } from "@/lib/auth/roles";
import { requireAdmin } from "@/lib/auth/web";

const ROLES: Role[] = ["owner", "editor", "viewer"];
const role = (v: FormDataEntryValue | null): Role => {
  const r = String(v ?? "");
  if (!ROLES.includes(r as Role)) throw new AccountError("Pick a role.");
  return r as Role;
};

/** Runs an account change and comes back to the page with its outcome. */
async function run(fn: () => Promise<unknown>, done: string) {
  let message = done;
  let ok = true;
  try {
    await fn();
  } catch (err) {
    if (!(err instanceof AccountError || err instanceof NotAllowed)) throw err;
    message = err.message;
    ok = false;
  }
  revalidatePath("/admin/admins");
  redirect(`/admin/admins?${ok ? "ok" : "error"}=${encodeURIComponent(message)}`);
}

export async function createAdminAction(form: FormData) {
  const me = await requireAdmin("manage-users");
  const name = String(form.get("username") ?? "");
  await run(async () => createAdmin(await getDb(), me, name, String(form.get("password") ?? ""), role(form.get("role"))), `Added ${name.trim().toLowerCase()}.`);
}

export async function setRoleAction(form: FormData) {
  const me = await requireAdmin("manage-users");
  await run(async () => setRole(await getDb(), me, Number(form.get("id")), role(form.get("role"))), "Role changed.");
}

export async function setDisabledAction(form: FormData) {
  const me = await requireAdmin("manage-users");
  const disable = form.get("disable") === "1";
  await run(async () => setDisabled(await getDb(), me, Number(form.get("id")), disable), disable ? "Account disabled." : "Account enabled.");
}

export async function changeOwnPasswordAction(form: FormData) {
  const me = await requireAdmin("view");
  await run(
    async () => changePassword(await getDb(), me, me.id, String(form.get("new") ?? ""), String(form.get("current") ?? "")),
    "Password changed. Other devices are signed out.",
  );
}
