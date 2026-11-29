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

/** Reads a password from the keyboard, showing * for each character (works in PowerShell, cmd and bash). */
async function askHidden(question: string): Promise<string> {
  if (process.env.ADMIN_PASSWORD) return process.env.ADMIN_PASSWORD;
  const stdin = process.stdin;
  process.stdout.write(question);
  if (!stdin.isTTY) {
    // Piped input: read one line.
    const rl = createInterface({ input: stdin });
    const line = await new Promise<string>((resolve) => rl.once("line", resolve));
    rl.close();
    return line;
  }
  stdin.setRawMode(true);
  stdin.resume();
  stdin.setEncoding("utf8");
  return new Promise<string>((resolve, reject) => {
    let pw = "";
    const onData = (chunk: string) => {
      for (const ch of chunk) {
        if (ch === "\r" || ch === "\n") {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off("data", onData);
          process.stdout.write("\n");
          return resolve(pw);
        }
        if (ch === "\u0003") {
          stdin.setRawMode(false);
          process.stdout.write("\n");
          return reject(new Error("Cancelled."));
        }
        if (ch === "\u007f" || ch === "\b") {
          if (pw.length) {
            pw = pw.slice(0, -1);
            process.stdout.write("\b \b");
          }
          continue;
        }
        pw += ch;
        process.stdout.write("*");
      }
    };
    stdin.on("data", onData);
  });
}

async function newPassword(): Promise<string> {
  const pw = await askHidden("Password (12 or more characters): ");
  const weak = passwordProblem(pw);
  if (weak) throw new Error(weak);
  if (!process.env.ADMIN_PASSWORD && (await askHidden("Same password again: ")) !== pw) throw new Error("The two passwords don't match.");
  return pw;
}

const [cmd, name, roleArg] = process.argv.slice(2);
const usage = "Usage: npm run admin -- create <username> [owner|editor|viewer] | reset-password <username> | list";
let close: (() => Promise<void>) | undefined;
try {
  if (!((cmd === "create" || cmd === "reset-password") && name) && cmd !== "list") throw new Error(usage);
  const role = (roleArg ?? "owner") as Role;
  if (cmd === "create" && !["owner", "editor", "viewer"].includes(role)) throw new Error("Role must be owner, editor or viewer.");
  // Ask first, so the prompt shows straight away.
  if (cmd !== "list") console.log(cmd === "create" ? `Choose a password for ${(name ?? "").trim().toLowerCase()} (${role}).` : `Choose a new password for ${(name ?? "").trim().toLowerCase()}.`);
  const password = cmd === "list" ? "" : await newPassword();
  console.log("Opening the database... (if this hangs, stop the site first: press Ctrl+C in its window)");
  const open = await openDb();
  close = open.close;
  const db = open.db;
  if (cmd === "create") {
    const u = await createAdmin(db, null, name!, password, role);
    console.log(`Created ${u.username} (${u.role}). Start the site and sign in at http://localhost:8080/admin/login`);
  } else if (cmd === "reset-password") {
    const username = name!.trim().toLowerCase();
    const [u] = await db.select().from(adminUsers).where(eq(adminUsers.username, username));
    if (!u) throw new Error(`No admin called ${username}.`);
    await db.update(adminUsers).set({ passwordHash: await hashPassword(password) }).where(eq(adminUsers.id, u.id));
    await db.delete(adminSessions).where(eq(adminSessions.userId, u.id));
    await audit(db, "command line", "password-reset", username);
    console.log(`Password reset for ${username}; their other sessions are signed out.`);
  } else {
    for (const u of await db.select().from(adminUsers).orderBy(adminUsers.username)) {
      console.log(`${u.username.padEnd(24)} ${u.role.padEnd(7)} ${u.disabledAt ? "disabled" : "active"}`);
    }
  }
} catch (err) {
  console.error(err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
} finally {
  await close?.();
}
