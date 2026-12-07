/**
 * Admin accounts, sign-in and sessions. No Next.js imports, so every rule here is unit tested; the web layer
 * (./web.ts) only moves the session token in and out of a cookie.
 *
 * Every change and every sign-in attempt is written to the audit log.
 */
import { createHash, randomBytes } from "node:crypto";
import { and, count, eq, gt, isNull, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { adminSessions, adminUsers, auditLog } from "@/db/schema";
import { hashPassword, passwordProblem, verifyPassword } from "./password";
import { can, NotAllowed, type Action, type Role } from "./roles";

export const SESSION_DAYS = 7;
export const MAX_FAILURES = 5;
export const LOCK_MINUTES = 15;

export type AdminUser = { id: number; username: string; role: Role };

export class AccountError extends Error {}

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
const normalize = (username: string) => username.trim().toLowerCase();

export async function audit(db: Db, actor: string, action: string, target?: string | null, detail?: unknown) {
  await db.insert(auditLog).values({ actor, action, target: target ?? null, detail: detail ?? null });
}

/** Throws unless the user's role allows the action. */
export function assertCan(user: AdminUser, action: Action) {
  if (!can(user.role, action)) throw new NotAllowed(user.role, action);
}

async function activeOwners(db: Db) {
  const [r] = await db.select({ n: count() }).from(adminUsers).where(and(eq(adminUsers.role, "owner"), isNull(adminUsers.disabledAt)));
  return r?.n ?? 0;
}

/**
 * Creates an admin. `by` is the signed-in owner, or null for the command-line bootstrap (npm run admin:create),
 * which runs on the server itself.
 */
export async function createAdmin(db: Db, by: AdminUser | null, username: string, password: string, role: Role, actor = "command line"): Promise<AdminUser> {
  if (by) assertCan(by, "manage-users");
  const name = normalize(username);
  if (!/^[a-z0-9._@+-]{3,80}$/.test(name)) throw new AccountError("Use 3 to 80 letters, digits or . _ @ + - for the username.");
  const weak = passwordProblem(password);
  if (weak) throw new AccountError(weak);
  const [exists] = await db.select({ id: adminUsers.id }).from(adminUsers).where(eq(adminUsers.username, name));
  if (exists) throw new AccountError(`There is already an admin called ${name}.`);
  const [row] = await db.insert(adminUsers).values({ username: name, passwordHash: await hashPassword(password), role }).returning();
  await audit(db, by?.username ?? actor, "admin-created", name, { role });
  return { id: row!.id, username: row!.username, role: row!.role };
}

// A real hash to compare against when the username doesn't exist, so a wrong name takes as long as a wrong password.
let dummyHash: Promise<string> | undefined;

export type SignIn = { ok: true; token: string; user: AdminUser; expiresAt: Date } | { ok: false; reason: "wrong" | "locked" };

export async function signIn(db: Db, username: string, password: string, now = new Date()): Promise<SignIn> {
  const name = normalize(username);
  const since = new Date(now.getTime() - LOCK_MINUTES * 60_000);
  const [recent] = await db
    .select({ n: count() })
    .from(auditLog)
    .where(and(eq(auditLog.action, "sign-in-failed"), eq(auditLog.target, name), gt(auditLog.at, since)));
  if ((recent?.n ?? 0) >= MAX_FAILURES) {
    await audit(db, name, "sign-in-locked", name);
    return { ok: false, reason: "locked" };
  }
  const [u] = await db.select().from(adminUsers).where(eq(adminUsers.username, name));
  const good = await verifyPassword(password, u?.passwordHash ?? (await (dummyHash ??= hashPassword(randomBytes(16).toString("hex")))));
  if (!u || !good || u.disabledAt) {
    await audit(db, name, "sign-in-failed", name, { reason: !u ? "no such admin" : u.disabledAt ? "disabled" : "wrong password" });
    return { ok: false, reason: "wrong" };
  }
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(now.getTime() + SESSION_DAYS * 86_400_000);
  await db.insert(adminSessions).values({ tokenHash: hashToken(token), userId: u.id, createdAt: now, expiresAt });
  await audit(db, u.username, "signed-in", u.username);
  return { ok: true, token, user: { id: u.id, username: u.username, role: u.role }, expiresAt };
}

/** The admin a session token belongs to, or null if it is unknown, expired, or the account is disabled. */
export async function sessionUser(db: Db, token: string | undefined | null, now = new Date()): Promise<AdminUser | null> {
  if (!token) return null;
  const [row] = await db
    .select({ id: adminUsers.id, username: adminUsers.username, role: adminUsers.role, disabledAt: adminUsers.disabledAt, expiresAt: adminSessions.expiresAt })
    .from(adminSessions)
    .innerJoin(adminUsers, eq(adminUsers.id, adminSessions.userId))
    .where(eq(adminSessions.tokenHash, hashToken(token)));
  if (!row || row.disabledAt || row.expiresAt <= now) return null;
  return { id: row.id, username: row.username, role: row.role };
}

export async function signOut(db: Db, token: string | undefined | null) {
  if (!token) return;
  const user = await sessionUser(db, token);
  await db.delete(adminSessions).where(eq(adminSessions.tokenHash, hashToken(token)));
  if (user) await audit(db, user.username, "signed-out", user.username);
}

export async function listAdmins(db: Db, by: AdminUser) {
  assertCan(by, "view");
  return db
    .select({ id: adminUsers.id, username: adminUsers.username, role: adminUsers.role, createdAt: adminUsers.createdAt, disabledAt: adminUsers.disabledAt })
    .from(adminUsers)
    .orderBy(adminUsers.username);
}

async function target(db: Db, id: number) {
  const [u] = await db.select().from(adminUsers).where(eq(adminUsers.id, id));
  if (!u) throw new AccountError("No such admin.");
  return u;
}

export async function setRole(db: Db, by: AdminUser, id: number, role: Role) {
  assertCan(by, "manage-users");
  const u = await target(db, id);
  if (u.role === "owner" && role !== "owner" && !u.disabledAt && (await activeOwners(db)) <= 1) {
    throw new AccountError("The site needs at least one owner. Make someone else an owner first.");
  }
  await db.update(adminUsers).set({ role }).where(eq(adminUsers.id, id));
  await audit(db, by.username, "admin-role-changed", u.username, { from: u.role, to: role });
}

export async function setDisabled(db: Db, by: AdminUser, id: number, disabled: boolean) {
  assertCan(by, "manage-users");
  const u = await target(db, id);
  if (disabled && u.role === "owner" && !u.disabledAt && (await activeOwners(db)) <= 1) {
    throw new AccountError("The site needs at least one owner. Make someone else an owner first.");
  }
  await db.update(adminUsers).set({ disabledAt: disabled ? new Date() : null }).where(eq(adminUsers.id, id));
  if (disabled) await db.delete(adminSessions).where(eq(adminSessions.userId, id));
  await audit(db, by.username, disabled ? "admin-disabled" : "admin-enabled", u.username);
}

/** An admin changes their own password (needs the current one), or an owner resets someone else's. */
export async function changePassword(db: Db, by: AdminUser, id: number, newPassword: string, currentPassword?: string) {
  const u = await target(db, id);
  if (id === by.id) {
    if (!currentPassword || !(await verifyPassword(currentPassword, u.passwordHash))) throw new AccountError("Your current password is wrong.");
  } else {
    assertCan(by, "manage-users");
  }
  const weak = passwordProblem(newPassword);
  if (weak) throw new AccountError(weak);
  await db.update(adminUsers).set({ passwordHash: await hashPassword(newPassword) }).where(eq(adminUsers.id, id));
  // Sign the account out everywhere else.
  await db.delete(adminSessions).where(eq(adminSessions.userId, id));
  await audit(db, by.username, id === by.id ? "password-changed" : "password-reset", u.username);
}

/** Removes expired sessions; run by the job runner. */
export async function pruneSessions(db: Db, now = new Date()) {
  await db.delete(adminSessions).where(sql`${adminSessions.expiresAt} <= ${now}`);
}
