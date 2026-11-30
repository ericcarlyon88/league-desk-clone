import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@/db/client";
import { careers } from "@/lib/analytics/careers";
import { allVerified } from "@/lib/data/league";
import { formatCenti, formatRecord } from "@/lib/points";
import { TableWrap, Td, Th } from "@/components/table";

export const dynamic = "force-dynamic";

export default async function OwnerPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const db = await getDb();
  const { seasons, teams, games, owners } = await allVerified(db);
  const owner = owners.find((o) => o.id === id);
  if (!owner) notFound();
  const bySeason = new Map(seasons.map((s) => [s.year, s]));
  const refs = teams.map((t) => {
    const s = bySeason.get(t.season)!;
    return { ...t, regularWeeks: s.regularSeasonWeeks ?? 0, playoffTeams: s.playoffTeams, championClubId: s.status === "complete" ? s.championClubId : null };
  });
  const { careers: list, h2h } = careers(refs, games);
  const me = list.find((c) => c.ownerId === id);
  const name = new Map(owners.map((o) => [o.id, o.displayName]));
  const mine = h2h.filter((h) => h.ownerId === id).sort((a, b) => (name.get(a.opponentId) ?? "").localeCompare(name.get(b.opponentId) ?? ""));
  const myTeams = teams.filter((t) => t.ownerId === id).sort((a, b) => b.season - a.season);

  return (
    <section className="space-y-8">
      <div>
        <Link href="/owners" className="text-sm text-white/60 hover:text-accent">All owners</Link>
        <h1 className="font-display text-4xl font-bold uppercase">{owner.displayName}</h1>
        {me && (
          <p className="mt-1 text-white/70">
            {me.seasons.length} seasons · {formatRecord(me.regular.wins, me.regular.losses, me.regular.ties)} regular season ·{" "}
            {me.titles.length ? `Champion ${me.titles.join(", ")}` : "No titles yet"}
          </p>
        )}
      </div>
      <div className="space-y-2">
        <h2 className="font-display text-2xl uppercase text-accent">Teams</h2>
        <ul className="text-sm">
          {myTeams.map((t) => (
            <li key={t.season}><Link className="hover:text-accent" href={`/seasons/${t.season}`}>{t.season}</Link>: {t.name}</li>
          ))}
        </ul>
      </div>
      <div className="space-y-2">
        <h2 className="font-display text-2xl uppercase text-accent">Head to head</h2>
        <TableWrap>
          <thead className="text-white/60"><tr><Th>Opponent</Th><Th num>Regular season</Th><Th num>Playoffs</Th><Th num>Points for</Th><Th num>Points against</Th></tr></thead>
          <tbody>
            {mine.map((h) => (
              <tr key={h.opponentId} className="border-t border-white/10">
                <Td strong><Link className="hover:text-accent" href={`/owners/${h.opponentId}`}>{name.get(h.opponentId)}</Link></Td>
                <Td num>{formatRecord(h.regular.wins, h.regular.losses, h.regular.ties)}</Td>
                <Td num>{formatRecord(h.playoffs.wins, h.playoffs.losses, h.playoffs.ties)}</Td>
                <Td num>{formatCenti(h.regular.pointsForCenti + h.playoffs.pointsForCenti)}</Td>
                <Td num>{formatCenti(h.regular.pointsAgainstCenti + h.playoffs.pointsAgainstCenti)}</Td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      </div>
    </section>
  );
}
