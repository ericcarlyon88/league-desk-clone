import Link from "next/link";
import { getDb } from "@/db/client";
import { careers } from "@/lib/analytics/careers";
import { allVerified } from "@/lib/data/league";
import { formatCenti, formatRecord } from "@/lib/points";
import { TableWrap, Td, Th } from "@/components/table";

export const dynamic = "force-dynamic";
export const metadata = { title: "Owners" };

export default async function Owners() {
  const db = await getDb();
  const { seasons, teams, games, owners } = await allVerified(db);
  const bySeason = new Map(seasons.map((s) => [s.year, s]));
  const refs = teams.map((t) => {
    const s = bySeason.get(t.season)!;
    return { ...t, regularWeeks: s.regularSeasonWeeks ?? 0, playoffTeams: s.playoffTeams, championClubId: s.status === "complete" ? s.championClubId : null };
  });
  const { careers: list } = careers(refs, games);
  const name = new Map(owners.map((o) => [o.id, o.displayName]));
  list.sort((a, b) => b.titles.length - a.titles.length || b.regular.wins - a.regular.wins);
  return (
    <section className="space-y-4">
      <h1 className="font-display text-4xl font-bold uppercase">Owners</h1>
      <TableWrap>
        <thead className="text-white/60">
          <tr><Th>Owner</Th><Th num>Seasons</Th><Th num>Titles</Th><Th num>Playoffs</Th><Th num>Regular season</Th><Th num>Playoff record</Th><Th num>Points for</Th></tr>
        </thead>
        <tbody>
          {list.map((c) => (
            <tr key={c.ownerId} className="border-t border-white/10">
              <Td strong><Link className="hover:text-accent" href={`/owners/${c.ownerId}`}>{name.get(c.ownerId)}</Link></Td>
              <Td num>{c.seasons.length}</Td>
              <Td num>{c.titles.length}</Td>
              <Td num>{c.playoffAppearances.length}</Td>
              <Td num>{formatRecord(c.regular.wins, c.regular.losses, c.regular.ties)}</Td>
              <Td num>{formatRecord(c.playoffs.wins, c.playoffs.losses, c.playoffs.ties)}</Td>
              <Td num>{formatCenti(c.regular.pointsForCenti)}</Td>
            </tr>
          ))}
        </tbody>
      </TableWrap>
      <p className="text-xs text-white/50">Playoff record counts championship-bracket games only. Owners are followed across team names.</p>
    </section>
  );
}
