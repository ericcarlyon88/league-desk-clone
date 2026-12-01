"use server";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import { audit } from "@/lib/auth/accounts";
import { requireAdmin } from "@/lib/auth/web";
import { enqueue } from "@/lib/jobs/runner";

const RUNNABLE = new Set(["refresh-season", "refresh-live", "refresh-scores", "plan-game-windows", "award-rules", "backup", "test-job"]);

/** Queues a job now; the worker picks it up within a minute. */
export async function runJobAction(form: FormData) {
  const kind = String(form.get("kind") ?? "");
  const me = await requireAdmin(kind === "backup" ? "backup" : "run-jobs");
  if (!RUNNABLE.has(kind)) throw new Error("That job can't be started from here.");
  const payload = kind === "test-job" ? { fail: form.get("fail") === "1" } : null;
  const db = await getDb();
  const job = await enqueue(db, kind, { payload });
  await audit(db, me.username, "job-queued", `${kind}#${job?.id}`, payload);
  revalidatePath("/admin/health");
}
