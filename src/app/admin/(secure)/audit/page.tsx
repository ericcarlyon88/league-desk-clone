import Link from "next/link";
import { and, desc, eq, type SQL } from "drizzle-orm";
import { getDb } from "@/db/client";
import { auditLog } from "@/db/schema";
import { league } from "@/config/league";
import { PageHead, Sec } from "@/components/site/ui";

export const metadata = { title: "Audit log" };

export default async function Audit({ searchParams }: { searchParams: Promise<{ who?: string; what?: string }> }) {
  const db = await getDb();
  const { who, what } = await searchParams;
  const where: SQL[] = [];
  if (who) where.push(eq(auditLog.actor, who));
  if (what) where.push(eq(auditLog.action, what));
  const [rows, actors, actions] = await Promise.all([
    db.select().from(auditLog).where(where.length ? and(...where) : undefined).orderBy(desc(auditLog.at), desc(auditLog.id)).limit(200),
    db.selectDistinct({ v: auditLog.actor }).from(auditLog),
    db.selectDistinct({ v: auditLog.action }).from(auditLog),
  ]);
  const when = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: league().timezone });
  return (
    <>
      <PageHead kicker="Admin" title="Audit log" lede="Every admin change and sign-in attempt, newest first, in the league's time zone. Up to 200 at a time." />
      <Sec title="Filter">
        <form className="form-row" method="get">
          <label className="field"><span>Who</span>
            <select name="who" defaultValue={who ?? ""}>
              <option value="">Anyone</option>
              {actors.map((a) => <option key={a.v} value={a.v}>{a.v}</option>)}
            </select>
          </label>
          <label className="field"><span>What</span>
            <select name="what" defaultValue={what ?? ""}>
              <option value="">Any action</option>
              {actions.map((a) => <option key={a.v} value={a.v}>{a.v}</option>)}
            </select>
          </label>
          <button className="btn" type="submit">Show</button>
          {(who || what) && <Link className="btn" href="/admin/audit">Clear</Link>}
        </form>
      </Sec>
      <Sec title={`Entries (${rows.length})`}>
        {rows.length ? (
          <div className="tbl long" tabIndex={0} role="region" aria-label="Audit entries">
            <table style={{ "--tmin": "720px" } as React.CSSProperties}>
              <thead><tr><th>When</th><th>Who</th><th>What</th><th>On</th><th>Details</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td className="nowrap">{when.format(r.at)}</td>
                    <td><b>{r.actor}</b></td>
                    <td><span className="tag">{r.action}</span></td>
                    <td>{r.target ?? ""}</td>
                    <td className="mono" style={{ fontSize: 12, maxWidth: 360, overflowWrap: "anywhere" }}>{r.detail ? JSON.stringify(r.detail) : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted">Nothing matches.</p>
        )}
      </Sec>
    </>
  );
}
