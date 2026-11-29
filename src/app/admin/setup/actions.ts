"use server";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { AccountError, signIn } from "@/lib/auth/accounts";
import { completeSetup } from "@/lib/auth/setup";
import { setSessionCookie } from "@/lib/auth/web";

export async function setupAction(form: FormData) {
  const db = await getDb();
  const username = String(form.get("username") ?? "");
  const password = String(form.get("password") ?? "");
  try {
    await completeSetup(db, String(form.get("code") ?? ""), username, password, String(form.get("confirm") ?? ""));
  } catch (err) {
    if (!(err instanceof AccountError)) throw err;
    redirect(`/admin/setup?error=${encodeURIComponent(err.message)}&username=${encodeURIComponent(username)}`);
  }
  // Signed straight in.
  const r = await signIn(db, username, password);
  if (r.ok) await setSessionCookie(r.token, r.expiresAt);
  redirect("/admin");
}
