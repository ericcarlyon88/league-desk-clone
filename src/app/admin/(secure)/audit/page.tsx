import { desc } from "drizzle-orm";
import { getDb } from "@/db/client";
import { auditLog } from "@/db/schema";
import { Td, Th, TableWrap } from "@/components/table";
import { league } from "@/config/league";

export const metadata = { title: "Audit log" };

export default async function Audit() {
  const rows = await (await getDb()).select().from(auditLog).orderBy(desc(auditLog.at), desc(auditLog.id)).limit(200);
  const when = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: league().timezone });
  return (
    <section className="space-y-6">
      <h1 className="font-display text-3xl font-bold uppercase">Audit log</h1>
      <p className="text-sm text-white/60">The latest 200 admin actions and sign-in attempts, newest first, in the league's time zone.</p>
      <TableWrap>
        <thead className="text-white/60">
          <tr><Th>When</Th><Th>Who</Th><Th>What</Th><Th>On</Th></tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-t border-white/10">
              <Td>{when.format(r.at)}</Td>
              <Td>{r.actor}</Td>
              <Td>{r.action}</Td>
              <Td>{r.target ?? ""}</Td>
            </tr>
          ))}
        </tbody>
      </TableWrap>
    </section>
  );
}
