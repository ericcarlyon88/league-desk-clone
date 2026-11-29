/**
 * The job runner: one table of jobs, worked by `npm run worker` (a systemd service on the VM, a terminal on the PC).
 *
 * - A job is claimed by one worker at a time; if the worker dies, the claim lapses and the job runs again.
 * - A failure is retried with growing waits (2, 4, 8 … minutes) up to max_attempts; the last failure is written to
 *   the audit log as job-failed and sent to the alert hook (ALERT_WEBHOOK_URL), so it never fails silently.
 * - Recurring work (weekly refresh, nightly backup) is queued by slot with a dedupe key, so a slot runs once even
 *   if two workers are up or the worker restarts.
 */
import { and, asc, eq, lte, or, sql } from "drizzle-orm";
import type { Db, OpenDb } from "@/db/client";
import { auditLog, jobs } from "@/db/schema";
import { latestSlot } from "./time";

export type JobContext = { open: OpenDb; db: Db; now: Date; payload: unknown };
export type JobHandler = (ctx: JobContext) => Promise<unknown>;

export const CLAIM_MINUTES = 30;

export async function enqueue(db: Db, kind: string, opts: { runAt?: Date; payload?: unknown; dedupeKey?: string; maxAttempts?: number } = {}) {
  const [row] = await db
    .insert(jobs)
    .values({ kind, runAt: opts.runAt ?? new Date(), payload: opts.payload ?? null, dedupeKey: opts.dedupeKey ?? null, maxAttempts: opts.maxAttempts ?? 3 })
    .onConflictDoNothing({ target: jobs.dedupeKey })
    .returning();
  return row ?? null;
}

/** Claims the next due job (or one whose worker died), oldest first. */
export async function claimNext(db: Db, now = new Date()) {
  const due = await db
    .select({ id: jobs.id })
    .from(jobs)
    .where(or(and(eq(jobs.status, "queued"), lte(jobs.runAt, now)), and(eq(jobs.status, "running"), lte(jobs.lockedUntil, now))))
    .orderBy(asc(jobs.runAt), asc(jobs.id))
    .limit(1);
  if (!due[0]) return null;
  const lockedUntil = new Date(now.getTime() + CLAIM_MINUTES * 60_000);
  // The status check in the update makes the claim safe if two workers race for the same row.
  const [claimed] = await db
    .update(jobs)
    .set({ status: "running", lockedUntil, startedAt: now, updatedAt: now, attempts: sql`${jobs.attempts} + 1` })
    .where(and(eq(jobs.id, due[0].id), or(eq(jobs.status, "queued"), and(eq(jobs.status, "running"), lte(jobs.lockedUntil, now)))))
    .returning();
  return claimed ?? null;
}

export type Alert = { kind: string; jobId: number; attempts: number; error: string };
export type Notify = (alert: Alert) => Promise<void>;

/** Posts failures to ALERT_WEBHOOK_URL (any service that takes a JSON POST: ntfy, Discord, Slack, email bridge). */
export const webhookNotify: Notify = async (alert) => {
  const url = process.env.ALERT_WEBHOOK_URL;
  if (!url) return;
  const text = `League Desk job failed: ${alert.kind} (job ${alert.jobId}) after ${alert.attempts} tries: ${alert.error}`;
  try {
    await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text, content: text, ...alert }), signal: AbortSignal.timeout(10_000) });
  } catch {
    // The audit log still has it, and the data health page shows it.
  }
};

export type RunResult = { id: number; kind: string; outcome: "done" | "retry" | "failed"; error?: string };

/** Runs one due job, if any. */
export async function runOne(
  open: OpenDb,
  handlers: Record<string, JobHandler>,
  opts: { now?: Date; notify?: Notify; timeoutMs?: number } = {},
): Promise<RunResult | null> {
  const { db } = open;
  const now = opts.now ?? new Date();
  const job = await claimNext(db, now);
  if (!job) return null;
  const handler = handlers[job.kind];
  try {
    if (!handler) throw new Error(`No handler for job kind "${job.kind}"`);
    const timeout = opts.timeoutMs ?? CLAIM_MINUTES * 60_000 - 60_000;
    let timer: NodeJS.Timeout | undefined;
    const result = await Promise.race([
      handler({ open, db, now, payload: job.payload }),
      new Promise((_, reject) => (timer = setTimeout(() => reject(new Error(`timed out after ${Math.round(timeout / 1000)}s`)), timeout))),
    ]).finally(() => clearTimeout(timer));
    const done = new Date();
    await db.update(jobs).set({ status: "done", result: result ?? null, lastError: null, lockedUntil: null, finishedAt: done, updatedAt: done }).where(eq(jobs.id, job.id));
    return { id: job.id, kind: job.kind, outcome: "done" };
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    const at = new Date();
    if (job.attempts < job.maxAttempts) {
      const wait = 2 ** job.attempts * 60_000;
      await db.update(jobs).set({ status: "queued", lastError: error, lockedUntil: null, runAt: new Date(now.getTime() + wait), updatedAt: at }).where(eq(jobs.id, job.id));
      return { id: job.id, kind: job.kind, outcome: "retry", error };
    }
    await db.update(jobs).set({ status: "failed", lastError: error, lockedUntil: null, finishedAt: at, updatedAt: at }).where(eq(jobs.id, job.id));
    await db.insert(auditLog).values({ actor: "job runner", action: "job-failed", target: `${job.kind}#${job.id}`, detail: { attempts: job.attempts, error } });
    await (opts.notify ?? webhookNotify)({ kind: job.kind, jobId: job.id, attempts: job.attempts, error });
    return { id: job.id, kind: job.kind, outcome: "failed", error };
  }
}

/** A recurring job: on these weekdays (0 = Sunday; omitted = every day) at HH:MM in the league's time zone. */
export type Recurring = { kind: string; time: string; days?: number[]; payload?: unknown };

/** How late a missed slot may still run (e.g. the worker was down); older slots are skipped, not caught up. */
export const CATCH_UP_HOURS = 6;

export async function queueRecurring(db: Db, schedule: Recurring[], timeZone: string, now = new Date()) {
  const queued: string[] = [];
  for (const r of schedule) {
    const slot = latestSlot(now, timeZone, r.time, r.days);
    if (!slot || now.getTime() - slot.getTime() > CATCH_UP_HOURS * 3_600_000) continue;
    const key = `${r.kind}:${slot.toISOString()}`;
    if (await enqueue(db, r.kind, { runAt: slot, payload: r.payload, dedupeKey: key })) queued.push(key);
  }
  return queued;
}
