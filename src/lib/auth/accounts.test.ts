import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openDb, type Db } from "@/db/client";
import { adminSessions, auditLog } from "@/db/schema";
import { AccountError, changePassword, createAdmin, MAX_FAILURES, sessionUser, setDisabled, setRole, signIn, signOut } from "./accounts";
import { hashPassword, verifyPassword } from "./password";
import { can, NotAllowed } from "./roles";

let db: Db;
let close: () => Promise<void>;
beforeEach(async () => ({ db, close } = await openDb({ url: "", dir: "" })));
afterEach(async () => close());

const PW = "correct horse battery";

describe("passwords and roles", () => {
  it("hashes with a fresh salt and verifies only the right password", async () => {
    const a = await hashPassword(PW);
    expect(a).not.toBe(await hashPassword(PW));
    expect(await verifyPassword(PW, a)).toBe(true);
    expect(await verifyPassword("wrong horse battery", a)).toBe(false);
    expect(await verifyPassword(PW, "garbage")).toBe(false);
  });

  it("gives viewers read-only access and keeps user management to owners", () => {
    expect(can("viewer", "view")).toBe(true);
    expect(can("viewer", "edit-content")).toBe(false);
    expect(can("editor", "edit-content")).toBe(true);
    expect(can("editor", "manage-users")).toBe(false);
    expect(can("owner", "backup")).toBe(true);
    expect(can("owner", "site-look")).toBe(true);
    expect(can("editor", "site-look")).toBe(false);
  });
});

describe("accounts", () => {
  it("signs in, finds the session, and signs out", async () => {
    await createAdmin(db, null, "Eric", PW, "owner");
    const r = await signIn(db, "  eric ", PW);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(await sessionUser(db, r.token)).toEqual({ id: r.user.id, username: "eric", role: "owner" });
    // Only a hash of the token is stored.
    expect((await db.select().from(adminSessions))[0]!.tokenHash).not.toContain(r.token);
    await signOut(db, r.token);
    expect(await sessionUser(db, r.token)).toBeNull();
    expect((await db.select().from(auditLog)).map((a) => a.action)).toEqual(["admin-created", "signed-in", "signed-out"]);
  });

  it("expires sessions", async () => {
    await createAdmin(db, null, "eric", PW, "owner");
    const now = new Date("2026-12-01T00:00:00Z");
    const r = await signIn(db, "eric", PW, now);
    if (!r.ok) throw new Error("sign-in failed");
    expect(await sessionUser(db, r.token, new Date("2026-12-07T23:00:00Z"))).not.toBeNull();
    expect(await sessionUser(db, r.token, new Date("2026-12-08T00:00:01Z"))).toBeNull();
  });

  it("locks an account after repeated wrong passwords, even for the right one", async () => {
    await createAdmin(db, null, "eric", PW, "owner");
    for (let i = 0; i < MAX_FAILURES; i++) expect(await signIn(db, "eric", "nope nope nope")).toEqual({ ok: false, reason: "wrong" });
    expect(await signIn(db, "eric", PW)).toEqual({ ok: false, reason: "locked" });
    // Fifteen minutes later it opens again.
    expect((await signIn(db, "eric", PW, new Date(Date.now() + 16 * 60_000))).ok).toBe(true);
  });

  it("refuses unknown and disabled admins the same way", async () => {
    const owner = await createAdmin(db, null, "eric", PW, "owner");
    const ed = await createAdmin(db, owner, "editor1", PW, "editor");
    expect(await signIn(db, "nobody", PW)).toEqual({ ok: false, reason: "wrong" });
    const s = await signIn(db, "editor1", PW);
    await setDisabled(db, owner, ed.id, true);
    expect(await signIn(db, "editor1", PW)).toEqual({ ok: false, reason: "wrong" });
    if (s.ok) expect(await sessionUser(db, s.token)).toBeNull();
  });

  it("only owners manage admins, and the last owner can't be removed", async () => {
    const owner = await createAdmin(db, null, "eric", PW, "owner");
    const viewer = await createAdmin(db, owner, "viewer1", PW, "viewer");
    await expect(createAdmin(db, viewer, "x123", PW, "owner")).rejects.toBeInstanceOf(NotAllowed);
    await expect(setRole(db, viewer, viewer.id, "owner")).rejects.toBeInstanceOf(NotAllowed);
    await expect(setRole(db, owner, owner.id, "editor")).rejects.toBeInstanceOf(AccountError);
    await expect(setDisabled(db, owner, owner.id, true)).rejects.toBeInstanceOf(AccountError);
    await setRole(db, owner, viewer.id, "owner");
    await setRole(db, owner, owner.id, "editor");
  });

  it("rejects weak passwords and duplicate names", async () => {
    await expect(createAdmin(db, null, "eric", "short", "owner")).rejects.toThrow(/12 characters/);
    await createAdmin(db, null, "eric", PW, "owner");
    await expect(createAdmin(db, null, "ERIC", PW, "editor")).rejects.toThrow(/already/);
  });

  it("changing a password needs the current one and signs out other sessions", async () => {
    const owner = await createAdmin(db, null, "eric", PW, "owner");
    const s = await signIn(db, "eric", PW);
    await expect(changePassword(db, owner, owner.id, "another long password", "wrong")).rejects.toThrow(/current password/);
    await changePassword(db, owner, owner.id, "another long password", PW);
    if (s.ok) expect(await sessionUser(db, s.token)).toBeNull();
    expect((await signIn(db, "eric", "another long password")).ok).toBe(true);
  });
});
