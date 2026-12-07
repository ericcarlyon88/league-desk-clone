import { getDb } from "@/db/client";
import { league } from "@/config/league";
import { espnCookiesSet, failedJobs, latestBackup, recentJobs, seasonHealth } from "@/lib/data/health";
import { hardwareStatus } from "@/lib/hardware/engine";
import { can } from "@/lib/auth/roles";
import { requireAdmin } from "@/lib/auth/web";
import { PageHead, Sec } from "@/components/site/ui";
import { dismissFailedJobsAction, runJobAction } from "./actions";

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
      <button className="btn sm" type="submit">{label}</button>
    </form>
  );
}

export default async function Health() {
  const me = await requireAdmin();
  const db = await getDb();
  const [seasons, jobs, failed, hw] = await Promise.all([seasonHealth(db), recentJobs(db), failedJobs(db), hardwareStatus(db)]);
  const backup = latestBackup();
  const cookies = espnCookiesSet();
  const fmt = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: league().timezone });
  const when = (d: Date | null) => (d ? fmt.format(d) : "never");
  const unverified = seasons.filter((s) => !s.verified);
  return (
    <>
      <PageHead kicker="Admin" title="Data health" lede="Whether every season still matches ESPN, the jobs that keep it that way, and the latest backup." />
      <Sec title="Checks">
        <ul className="checks">
          <li className={!seasons.length || unverified.length ? "bad" : "ok"}>{!seasons.length ? "No seasons imported yet" : unverified.length ? `${unverified.length} season(s) not verified: ${unverified.map((s) => s.year).join(", ")}` : `All ${seasons.length} seasons verified`}</li>
          <li className={failed.length ? "bad" : "ok"}>
            {failed.length ? (
              <>
                {failed.length} failed job{failed.length === 1 ? "" : "s"}:{" "}
                {failed.map((j, i) => (
                  <span key={j.id}>
                    {i ? "; " : ""}
                    <b>{j.kind}</b> #{j.id} ({when(j.finishedAt ?? j.updatedAt)}){j.lastError ? `: ${j.lastError}` : ""}
                  </span>
                ))}
                {can(me.role, "run-jobs") && (
                  <form action={dismissFailedJobsAction} style={{ display: "inline", marginLeft: 10 }}>
                    {failed.map((j) => <input key={j.id} type="hidden" name="id" value={j.id} />)}
                    <button className="btn sm" type="submit">Mark as seen</button>
                  </form>
                )}
              </>
            ) : (
              "No failed jobs"
            )}
          </li>
          <li className={cookies.espnS2 && cookies.swid ? "ok" : "warn"}>{cookies.espnS2 && cookies.swid ? "ESPN cookies are set on this server" : "ESPN cookies aren't set here, so live imports of past seasons will be refused"}</li>
          <li className={backup ? "ok" : "warn"}>{backup ? `Last backup: ${when(backup.at)} (${(backup.bytes / 1_048_576).toFixed(1)} MB)` : "No backup found in data/backups"}</li>
          <li className={hw.flagged.length ? "bad" : hw.lastRun ? "ok" : "warn"}>
            {hw.flagged.length
              ? `Hardware cross-check: ${hw.flagged.map((f) => `${f.season} (${f.problem})`).join("; ")}. Those seasons' trophies are hidden.`
              : hw.lastRun
                ? `Every automatic award matches the verified data: computed champion, runner-up and last place equal ESPN's in all ${hw.locked.length} finished seasons`
                : "Award rules haven't run yet"}
          </li>
        </ul>
      </Sec>

      <Sec title="Seasons">
        <div className="tbl">
          <table style={{ "--tmin": "980px" } as React.CSSProperties}>
            <thead><tr><th>Season</th><th>Status</th><th>Verified</th><th>Players</th><th className="num">Incomplete lineups</th><th className="num">Hand-filled</th><th>Moves</th><th>Last ESPN fetch</th><th>Imported</th></tr></thead>
            <tbody>
              {seasons.map((s) => (
                <tr key={s.year}>
                  <td><b>{s.year}</b></td>
                  <td>{s.status.replace("_", " ")}</td>
                  <td>{s.verified ? <span className="tag ok">Yes</span> : <span className="tag bad">No ({s.problems} problem{s.problems === 1 ? "" : "s"})</span>}</td>
                  <td>{s.lineupCoverage ?? "none"}</td>
                  <td className="num">{s.incompleteLineups}</td>
                  <td className="num">{s.handFilled}</td>
                  <td>{TX[s.transactions] ?? s.transactions}</td>
                  <td>{when(s.lastFetch)}</td>
                  <td>{when(s.importedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Sec>

      <Sec title="Jobs" note="Jobs run within a minute of being due. Live scores refresh an hour before and about four hours after each set of NFL games (planned from ESPN's NFL schedule at 4:00 and 16:00), and the week is verified after its last game, with Tuesday 5:00 as the backstop. A failing job is retried after 2 and 4 minutes, then marked failed and sent as an alert.">
        {can(me.role, "run-jobs") && (
          <div className="form-row" style={{ marginBottom: 14 }}>
            <RunButton kind="refresh-season" label="Refresh this season now" />
            <RunButton kind="refresh-live" label="Refresh live week" />
            <RunButton kind="refresh-scores" label="Refresh live scores" />
            <RunButton kind="plan-game-windows" label="Plan game-day refreshes" />
            <RunButton kind="award-rules" label="Run award rules" />
            {can(me.role, "backup") && <RunButton kind="backup" label="Back up now" />}
            <RunButton kind="test-job" label="Run a test job" />
            <RunButton kind="test-job" label="Run a failing test job" fail />
          </div>
        )}
        {jobs.length ? (
          <div className="tbl">
            <table style={{ "--tmin": "820px" } as React.CSSProperties}>
              <thead><tr><th>Job</th><th>Status</th><th className="num">Tries</th><th>Due</th><th>Finished</th><th>Last error</th></tr></thead>
              <tbody>
                {jobs.map((j) => (
                  <tr key={j.id}>
                    <td><b>{j.kind}</b> <span className="muted">#{j.id}</span></td>
                    <td><span className={`tag ${j.status === "failed" ? "bad" : j.status === "done" ? "ok" : ""}`}>{j.status}</span></td>
                    <td className="num">{j.attempts}/{j.maxAttempts}</td>
                    <td>{when(j.runAt)}</td>
                    <td>{when(j.finishedAt)}</td>
                    <td className={j.lastError ? "l" : undefined}>{j.lastError ?? ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted">No jobs have run yet.</p>
        )}
      </Sec>
    </>
  );
}
