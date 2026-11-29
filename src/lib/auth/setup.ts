/**
 * First-run setup: while no admin exists, /admin/setup lets you create the owner account in the browser.
 *
 * So that nobody else who reaches the site first can claim it, the page also asks for a one-time setup code that is
 * printed only in the server's own window (the `npm run dev` / `npm start` terminal, or the service log on the VM).
 */
import { randomInt, timingSafeEqual } from "node:crypto";
import { count } from "drizzle-orm";
import type { Db } from "@/db/client";
import { adminUsers } from "@/db/schema";
import { AccountError, createAdmin, type AdminUser } from "./accounts";

export async function needsSetup(db: Db): Promise<boolean> {
  const [r] = await db.select({ n: count() }).from(adminUsers);
  return (r?.n ?? 0) === 0;
}

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O or 1/I
const holder = globalThis as unknown as { __leagueDeskSetupCode?: string };

/** The setup code for this server run, made (and printed to the server log) the first time it is needed. */
export function setupCode(log: (line: string) => void = console.log): string {
  if (!holder.__leagueDeskSetupCode) {
    const pick = () => Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
    holder.__leagueDeskSetupCode = `${pick()}-${pick()}`;
    log("");
    log("  ┌──────────────────────────────────────────────────────────┐");
    log("  │  No admin account yet. Open /admin/setup in your browser  │");
    log(`  │  and enter this setup code:  ${holder.__leagueDeskSetupCode}                   │`);
    log("  └──────────────────────────────────────────────────────────┘");
    log("");
  }
  return holder.__leagueDeskSetupCode;
}

const normalizeCode = (c: string) => c.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");

export function codeMatches(given: string): boolean {
  const want = holder.__leagueDeskSetupCode;
  if (!want) return false;
  const a = Buffer.from(normalizeCode(given));
  const b = Buffer.from(normalizeCode(want));
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Creates the first owner. Refused once any admin exists, or with a wrong code or mismatched passwords. */
export async function completeSetup(db: Db, code: string, username: string, password: string, confirm: string): Promise<AdminUser> {
  if (!(await needsSetup(db))) throw new AccountError("Setup is already done. Sign in instead.");
  if (!codeMatches(code)) throw new AccountError("That setup code isn't right. It's shown in the window where the site is running.");
  if (password !== confirm) throw new AccountError("The two passwords don't match.");
  const user = await createAdmin(db, null, username, password, "owner", "first-run setup");
  holder.__leagueDeskSetupCode = undefined;
  return user;
}
