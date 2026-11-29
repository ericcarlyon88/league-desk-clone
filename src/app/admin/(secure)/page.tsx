import { asc } from "drizzle-orm";
import { getDb } from "@/db/client";
import { articleSchedules } from "@/db/schema";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin" };

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default async function AdminHome() {
  const db = await getDb();
  const slots = await db.select().from(articleSchedules).orderBy(asc(articleSchedules.publishDay), asc(articleSchedules.publishTime));
  return (
    <section className="space-y-6">
      <h1 className="font-display text-3xl font-bold uppercase">Admin</h1>
      <div>
        <h2 className="font-display text-xl uppercase text-accent">Publishing schedule (Central)</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-white/60">
              <tr>
                <th className="py-2 pr-4">Article</th>
                <th className="py-2 pr-4">Drafted</th>
                <th className="py-2 pr-4">Publishes</th>
                <th className="py-2 pr-4">Weeks</th>
                <th className="py-2">Mode</th>
              </tr>
            </thead>
            <tbody>
              {slots.map((s) => (
                <tr key={s.type} className="border-t border-white/10">
                  <td className="py-2 pr-4">{s.label}</td>
                  <td className="py-2 pr-4">{DAYS[s.draftDay]} {s.draftTime}</td>
                  <td className="py-2 pr-4">{DAYS[s.publishDay]} {s.publishTime}</td>
                  <td className="py-2 pr-4">{s.firstWeek} to {s.lastWeek ?? "final"}</td>
                  <td className="py-2">{s.autoPublish ? "Auto, unless held or fact check fails" : "Needs approval"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
