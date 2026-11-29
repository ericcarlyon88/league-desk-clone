/**
 * Admin accounts from the command line, run on the machine that holds the database. This is how the first owner is
 * made, and how an owner who is locked out gets back in.
 *
 *   npm run admin -- create <username> [owner|editor|viewer]   (default owner)
 *   npm run admin -- reset-password <username>
 *   npm run admin -- list
 *
 * The password is asked for and never echoed. To script it, set ADMIN_PASSWORD for that one command.
 */
import { createInterface } from "node:readline";
import { Writable } from "node:stream";
import { eq } from "drizzle-orm";
import { openDb } from "../src/db/client";
import { adminSessions, adminUsers } from "../src/db/schema";
import { audit, createAdmin } from "../src/lib/auth/accounts";
import { hashPassword, passwordProblem } from "../src/lib/auth/password";
import type { Role } from "../src/lib/auth/roles";

try {
  process.loadEnvFile(".env");
} catch {
  // no .env
}

async function askHidden(question: string): Promise<string> {
  if (process.env.ADMIN_PASSWORD) return process.env.ADMIN_PASSWORD;
  let muted = false;
  const out = new Writable({ write: (chunk, _enc, cb) => (muted ? cb() : process.stdout.write(chunk, cb)) });
  const rl = createInterface({ input: process.stdin, output: out, terminal: true });
  const answer = await new Promise<string>((resolve) => {
    rl.question(question, resolve);
    muted = true;
  });
  rl.close();
  process.stdout.write("\n");
  return answer;
}

async function newPassword(): Promise<string> {
  const pw = await askHidden("Password (12 or more characters): ");
  const weak = passwordProblem(pw);
  if (weak) throw new Error(weak);
  if (!process.env.ADMIN_PASSWORD && (await askHidden("Same password again: ")) !== pw) throw new Error("The two passwords don't match.");
  return pw;
}

const [cmd, name, roleArg] = process.argv.slice(2);
const { db, close } = await openDb();
try {
  if (cmd === "create" && name) {
    const role = (roleArg ?? "owner") as Role;
    if (!["owner", "editor", "viewer"].includes(role)) throw new Error("Role must be owner, editor or viewer.");
    const u = await createAdmin(db, null, name, await newPassword(), role);
    console.log(`Created ${u.username} (${u.role}). Sign in at /admin/login.`);
  } else if (cmd === "reset-password" && name) {
    const username = name.trim().toLowerCase();
    const [u] = await db.select().from(adminUsers).where(eq(adminUsers.username, username));
    if (!u) throw new Error(`No admin called ${username}.`);
    await db.update(adminUsers).set({ passwordHash: await hashPassword(await newPassword()) }).where(eq(adminUsers.id, u.id));
    await db.delete(adminSessions).where(eq(adminSessions.userId, u.id));
    await audit(db, "command line", "password-reset", username);
    console.log(`Password reset for ${username}; their other sessions are signed out.`);
  } else if (cmd === "list") {
    for (const u of await db.select().from(adminUsers).orderBy(adminUsers.username)) {
      console.log(`${u.username.padEnd(24)} ${u.role.padEnd(7)} ${u.disabledAt ? "disabled" : "active"}`);
    }
  } else {
    console.log("Usage: npm run admin -- create <username> [owner|editor|viewer] | reset-password <username> | list");
    process.exitCode = 1;
  }
} catch (err) {
  console.error(err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
} finally {
  await close();
}
