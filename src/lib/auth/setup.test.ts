import { afterEach, beforeEach, expect, it } from "vitest";
import { openDb, type Db } from "@/db/client";
import { signIn } from "./accounts";
import { completeSetup, needsSetup, setupCode } from "./setup";

let db: Db;
let close: () => Promise<void>;
beforeEach(async () => ({ db, close } = await openDb({ url: "", dir: "" })));
afterEach(async () => close());

const PW = "correct horse battery";

it("creates the first owner only with the code from the server window, once", async () => {
  const lines: string[] = [];
  const code = setupCode((l) => lines.push(l));
  expect(lines.join("\n")).toContain(code);
  expect(await needsSetup(db)).toBe(true);
  await expect(completeSetup(db, "WRONG-CODE", "eric", PW, PW)).rejects.toThrow(/setup code/);
  await expect(completeSetup(db, code, "eric", PW, "something else entirely")).rejects.toThrow(/don't match/);
  await completeSetup(db, code.toLowerCase().replace("-", " "), "eric", PW, PW);
  expect(await needsSetup(db)).toBe(false);
  expect((await signIn(db, "eric", PW)).ok).toBe(true);
  // Never again, even with a fresh code.
  await expect(completeSetup(db, setupCode(() => {}), "mallory", PW, PW)).rejects.toThrow(/already done/);
});
