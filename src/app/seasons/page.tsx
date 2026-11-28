import Link from "next/link";
import { getDb } from "@/db/client";
import { seasonTeamsOf, verifiedSeasons } from "@/lib/data/league";

export const dynamic = "force-dynamic";
export const metadata = { title: "Seasons" };

export default async function Seasons() {
  const db = await getDb();
  const list = await verifiedSeasons(db);
  const rows = await Promise.all(
    list.map(async (s) => {
      const teams = await seasonTeamsOf(db, s.year);
      const champ = teams.find((t) => t.clubId === s.championClubId);
      return { ...s, champ };
    }),
  );
  return (
    <section className="space-y-6">
      <h1 className="font-display text-4xl font-bold uppercase">Seasons</h1>
      {rows.length === 0 && <p className="text-white/70">No verified seasons yet. Run the import.</p>}
      <ul className="divide-y divide-white/10">
        {rows.map((s) => (
          <li key={s.year}>
            <Link href={`/seasons/${s.year}`} className="flex items-baseline justify-between gap-4 py-3 hover:text-accent">
              <span className="font-display text-2xl">{s.year}</span>
              <span className="text-right text-sm text-white/70">
                {s.status === "complete"
                  ? s.champ
                    ? `Champion: ${s.champ.name}${s.champ.ownerName ? ` (${s.champ.ownerName})` : ""}`
                    : "Complete"
                  : "In progress"}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
