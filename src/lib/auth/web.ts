/** The admin session cookie, for server components and server actions. */
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { sessionUser, type AdminUser } from "./accounts";
import { can, type Action } from "./roles";

export const SESSION_COOKIE = "ld_admin";

export async function sessionToken(): Promise<string | undefined> {
  return (await cookies()).get(SESSION_COOKIE)?.value;
}

export async function currentAdmin(): Promise<AdminUser | null> {
  return sessionUser(await getDb(), await sessionToken());
}

/** The signed-in admin; anyone else is sent to the sign-in page. A role without `action` gets a plain refusal. */
export async function requireAdmin(action: Action = "view"): Promise<AdminUser> {
  const user = await currentAdmin();
  if (!user) redirect("/admin/login");
  if (!can(user.role, action)) throw new Error(`Your role (${user.role}) can't do this.`);
  return user;
}

export async function setSessionCookie(token: string, expires: Date) {
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires,
  });
}

export async function clearSessionCookie() {
  (await cookies()).delete(SESSION_COOKIE);
}
