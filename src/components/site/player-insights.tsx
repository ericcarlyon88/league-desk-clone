/** Players › Trades, Got away and Loyal: built on the server from verified lines and the moves that match ESPN. */
import Link from "next/link";
import type { League } from "@/lib/site/model";
import { initials } from "@/lib/site/model";
import type { PlayersData } from "@/lib/site/players";
import { gotAway, longestRun, loyalty, tradeReport } from "@/lib/analytics/insights";
import { plural, pts } from "@/lib/site/format";
import { SortTable } from "./client";
import { TradeReportCard, type Person, type TradeCard } from "./insights";
import { EmptyState, OwnerWho, TeamWho } from "./ui";

const person = (L: League, ownerId: number | null | undefined): Person => {
  const o = L.owner(ownerId);
  return { id: ownerId ?? -1, name: o?.name ?? "Former owner", short: initials(o?.name ?? "?"), color: L.ownerColor(ownerId) };
};

export function TradesTab({ L, D }: { L: League; D: PlayersData }) {
  if (!D.trades.length) return <EmptyState title="No trades on file">Trades show for the seasons whose moves match ESPN&rsquo;s own counts.</EmptyState>;
  const reports = tradeReport(D.trades, D.lines, D.kindOf);
  const owner = (season: number, club: number) => L.team(season, club)?.ownerId ?? null;
  const cards: TradeCard[] = reports
    .filter((r) => r.sides.length >= 2)
    .map((r) => ({
      id: r.id,
      season: r.season,
      week: r.week,
      margin: r.margin,
      winner: r.winner === null ? null : owner(r.season, r.winner),
      sides: r.sides.map((s) => ({
        ownerId: owner(r.season, s.clubId) ?? -1,
        team: L.team(r.season, s.clubId)?.name ?? "A team",
        person: person(L, owner(r.season, s.clubId)),
        total: s.startedCenti,
        players: s.players.map((p) => ({ id: p.playerId, name: D.info.get(p.playerId)?.name ?? `Player ${p.playerId}`, pos: D.info.get(p.playerId)?.position ?? null, pts: p.startedCenti, starts: p.starts })),
      })),
    }));
  const traders = [...new Set(cards.flatMap((c) => c.sides.map((s) => s.ownerId)))].map((id) => person(L, id)).sort((a, b) => a.name.localeCompare(b.name));
  return <TradeReportCard trades={cards} owners={traders} />;
}

export function GotAwayTab({ L, D }: { L: League; D: PlayersData }) {
  if (!D.drops.length) return <EmptyState title="No drops on file">Drops show for the seasons whose moves match ESPN&rsquo;s own counts.</EmptyState>;
  const rows = gotAway(D.drops, D.lines, D.kindOf)
    .filter((g) => g.startedCenti > 0)
    .sort((a, b) => b.startedCenti - a.startedCenti)
    .slice(0, 200);
  return (
    <>
      <SortTable
        caption="Dropped players who scored for someone else"
        search="Find a player"
        long
        initial="pts"
        minWidth={820}
        cols={[
          { key: "p", label: "Player", type: "text" },
          { key: "by", label: "Dropped by", type: "text" },
          { key: "when", label: "When", num: true },
          { key: "pts", label: "Then scored", num: true, title: "Started points for other teams, rest of that season" },
          { key: "st", label: "Starts", num: true },
          { key: "for", label: "For", type: "text" },
        ]}
        rows={rows.map((g, i) => {
          const name = D.info.get(g.playerId)?.name ?? `Player ${g.playerId}`;
          const t = L.team(g.season, g.fromClubId);
          return {
            key: `${g.season}-${g.playerId}-${g.fromClubId}-${i}`,
            values: [name, t?.ownerName ?? "", g.season * 100 + (g.week ?? 0), g.startedCenti, g.starts, g.byClubs.map((c) => L.team(g.season, c)?.name ?? "").join(", ")],
            cells: [
              <span key="p" className="pname"><Link href={`/players/${g.playerId}`}><b>{name}</b></Link><small className="muted">{D.info.get(g.playerId)?.position}</small></span>,
              <TeamWho key="by" L={L} season={g.season} clubId={g.fromClubId} size={28} />,
              `${g.season}${g.week ? ` wk ${g.week}` : ""}`,
              pts(g.startedCenti),
              g.starts,
              <span key="f" style={{ fontSize: 14 }}>{g.byClubs.map((c) => L.team(g.season, c)?.name ?? "").join(", ")}</span>,
            ],
          };
        })}
      />
      <p className="tnote">A dropped player&rsquo;s started points for other league teams for the rest of that season. Drops are shown for seasons whose moves match ESPN&rsquo;s counts{D.moveSeasons.length ? ` (${D.moveSeasons[0]} on)` : ""}.</p>
    </>
  );
}

export function LoyalTab({ L, D }: { L: League; D: PlayersData }) {
  const rows = loyalty(D.lines, D.kindOf, (s, c) => L.team(s, c)?.ownerId)
    .filter((r) => r.seasons.length >= 3)
    .sort((a, b) => b.seasons.length - a.seasons.length || b.startedCenti - a.startedCenti)
    .slice(0, 200);
  if (!rows.length) return <EmptyState title="No player has stayed three seasons with one owner yet" />;
  return (
    <>
      <SortTable
        caption="Most loyal players"
        search="Find a player"
        long
        initial="yrs"
        minWidth={820}
        cols={[
          { key: "p", label: "Player", type: "text" },
          { key: "o", label: "Owner", type: "text" },
          { key: "yrs", label: "Seasons", num: true },
          { key: "run", label: "In a row", num: true, title: "Longest run of back-to-back seasons" },
          { key: "span", label: "Span", num: true, firstAsc: true },
          { key: "st", label: "Starts", num: true },
          { key: "pts", label: "Started pts", num: true },
        ]}
        rows={rows.map((r) => {
          const name = D.info.get(r.playerId)?.name ?? `Player ${r.playerId}`;
          const run = longestRun(r.seasons);
          return {
            key: `${r.playerId}-${r.ownerId}`,
            values: [name, L.owner(r.ownerId)?.name ?? "", r.seasons.length, run, r.seasons[0]!, r.starts, r.startedCenti],
            cells: [
              <span key="p" className="pname"><Link href={`/players/${r.playerId}`}><b>{name}</b></Link><small className="muted">{D.info.get(r.playerId)?.position}</small></span>,
              <OwnerWho key="o" L={L} ownerId={r.ownerId} size={28} />,
              r.seasons.length,
              run,
              `${r.seasons[0]}–${r.seasons[r.seasons.length - 1]}`,
              r.starts,
              pts(r.startedCenti),
            ],
          };
        })}
      />
      <p className="tnote">Seasons a player spent on the same owner&rsquo;s roster (any team that owner ran), with their started points for that owner. Players with three or more seasons; {plural(rows.length, "pairing")} shown.</p>
    </>
  );
}
