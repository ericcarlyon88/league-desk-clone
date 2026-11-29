import { getDb } from "@/db/client";
import { league } from "@/config/league";
import { espnCookiesSet, failedJobs, latestBackup, recentJobs, seasonHealth } from "@/lib/data/health";
import { Td, Th, TableWrap } from "@/components/table";
import { can } from "@/lib/auth/roles";
import { requireAdmin } from "@/lib/auth/web";
import { runJobAction } from "./actions";

export const metadata = { title: "Data health" };

const TX: Record<string, string> = {
  matches: "Match ESPN",
  differs: "Differ, hidden",
  "no-counters": "Unchecked, hidden",
  none: "None from ESPN",
  "not imported": "Not imported yet",
};

function RunButton({ kind, label, fail }: { kind: string; label: string; fail?: boolean }) {
  return (
    <form action={runJobAction}>
      <input type="hidden" name="kind" value={kind} />
      {fail && <input type="hidden" name="fail" value="1" />}
      <button className="rounded border border-white/30 px-3 py-1 text-sm hover:border-accent">{label}</button>
    </form>
  );
}

export default async function Health() {
  const me = await requireAdmin();
  const db = await getDb();
  const [seasons, jobs, failed] = await Promise.all([seasonHealth(db), recentJobs(db), failedJobs(db)]);
  const backup = latestBackup();
  const cookies = espnCookiesSet();
  const fmt = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: league().timezone });
  const when = (d: Date | null) => (d ? fmt.format(d) : "never");
  const unverified = seasons.filter((s) => !s.verified);
  return (
    <section className="space-y-8">
      <h1 className="font-display text-3xl font-bold uppercase">Data health</h1>

      <ul className="space-y-1 text-sm">
        <li>{!seasons.length ? "⚠ No seasons imported yet" : unverified.length ? `⚠ ${unverified.length} season(s) not verified: ${unverified.map((s) => s.year).join(", ")}` : `✓ All ${seasons.length} seasons verified`}</li>
        <li>{failed.length ? `⚠ ${failed.length} failed job(s), see below` : "✓ No failed jobs"}</li>
        <li>{cookies.espnS2 && cookies.swid ? "✓ ESPN cookies are set on this server" : "⚠ ESPN cookies are not set here, so live imports of past seasons will be refused"}</li>
        <li>{backup ? `Last backup: ${when(backup.at)} (${(backup.bytes / 1_048_576).toFixed(1)} MB)` : "⚠ No backup found in data/backups"}</li>
      </ul>

      <div>
        <h2 className="font-display text-xl uppercase text-accent">Seasons</h2>
        <TableWrap>
          <thead className="text-white/60">
            <tr>
              <Th>Season</Th><Th>Status</Th><Th>Verified</Th><Th>Players</Th><Th num>Incomplete lineups</Th><Th num>Hand-filled</Th><Th>Moves</Th><Th>Last ESPN fetch</Th><Th>Imported</Th>
            </tr>
          </thead>
          <tbody>
            {seasons.map((s) => (
              <tr key={s.year} className="border-t border-white/10">
                <Td strong>{s.year}</Td>
                <Td>{s.status.replace("_", " ")}</Td>
                <Td>{s.verified ? "Yes" : `No (${s.problems} problem${s.problems === 1 ? "" : "s"})`}</Td>
                <Td>{s.lineupCoverage ?? "none"}</Td>
                <Td num>{s.incompleteLineups}</Td>
                <Td num>{s.handFilled}</Td>
                <Td>{TX[s.transactions] ?? s.transactions}</Td>
                <Td>{when(s.lastFetch)}</Td>
                <Td>{when(s.importedAt)}</Td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      </div>

      <div>
        <h2 className="font-display text-xl uppercase text-accent">Jobs</h2>
        {can(me.role, "run-jobs") && (
          <div className="my-3 flex flex-wrap gap-2">
            <RunButton kind="refresh-season" label="Refresh this season now" />
            {can(me.role, "backup") && <RunButton kind="backup" label="Back up now" />}
            <RunButton kind="test-job" label="Run a test job" />
            <RunButton kind="test-job" label="Run a failing test job" fail />
          </div>
        )}
        <p className="mb-2 text-sm text-white/60">Jobs run within a minute of being due. A failing job is retried after 2 and 4 minutes, then marked failed and sent as an alert.</p>
        <TableWrap>
          <thead className="text-white/60">
            <tr><Th>Job</Th><Th>Status</Th><Th num>Tries</Th><Th>Due</Th><Th>Finished</Th><Th>Last error</Th></tr>
          </thead>
          <tbody>
            {jobs.map((j) => (
              <tr key={j.id} className={`border-t border-white/10 ${j.status === "failed" ? "text-red-300" : ""}`}>
                <Td strong>{j.kind} #{j.id}</Td>
                <Td>{j.status}</Td>
                <Td num>{j.attempts}/{j.maxAttempts}</Td>
                <Td>{when(j.runAt)}</Td>
                <Td>{when(j.finishedAt)}</Td>
                <Td>{j.lastError ?? ""}</Td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
        {!jobs.length && <p className="mt-2 text-sm text-white/60">No jobs have run yet.</p>}
      </div>
    </section>
  );
}
