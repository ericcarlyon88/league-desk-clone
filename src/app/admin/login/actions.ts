"use server";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { signIn, signOut } from "@/lib/auth/accounts";
import { clearSessionCookie, sessionToken, setSessionCookie } from "@/lib/auth/web";

export async function signInAction(form: FormData) {
  const r = await signIn(await getDb(), String(form.get("username") ?? ""), String(form.get("password") ?? ""));
  if (!r.ok) redirect(`/admin/login?error=${r.reason}`);
  await setSessionCookie(r.token, r.expiresAt);
  redirect("/admin");
}

export async function signOutAction() {
  await signOut(await getDb(), await sessionToken());
  await clearSessionCookie();
  redirect("/admin/login");
}
