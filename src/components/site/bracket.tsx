/** The playoff bracket of one season (winners bracket, then placement and consolation games). Shared by the season page and /playoffs. */
import type { League } from "@/lib/site/model";
import type { Game } from "@/lib/analytics/types";
import { playoffRounds } from "@/lib/site/derive";
import { ordinal, pts } from "@/lib/site/format";
import { EmptyState, Matchup, Sec } from "./ui";

export function tierLabel(g: Game) {
  if (!g.isPlayoff) return `Week ${g.matchupPeriod}`;
  if (g.playoffTier === "WINNERS_BRACKET") return "Playoffs";
  if (g.playoffTier === "WINNERS_CONSOLATION_LADDER") return "Placement game";
  return "Consolation";
}

export function Bracket({ L, year }: { L: League; year: number }) {
  const rounds = playoffRounds(L, year);
  const cons = playoffRounds(L, year, "CONSOLATION");
  if (!rounds.length) return <EmptyState title="Playoffs haven't started">The bracket fills in as playoff weeks are verified.</EmptyState>;
  const seed = (c: number | null) => (c == null ? "" : (L.team(year, c)?.playoffSeed ?? ""));
  const box = (g: Game, final: boolean) => {
    const sides: [number | null, number, string][] = [[g.homeClubId, g.homePointsCenti, "home"], [g.awayClubId, g.awayPointsCenti, "away"]];
    return (
      <div key={`${g.matchupPeriod}-${g.homeClubId}`} className={final ? "bk final" : "bk"}>
        {sides.map(([c, sc, side]) =>
          c == null ? (
            <div key={side}><em /><span className="nm muted" style={{ textTransform: "none", fontWeight: 400, fontStyle: "italic" }}>Bye</span><span /></div>
          ) : (
            <div key={side} className={g.awayClubId !== null && g.winner !== side ? "lost" : undefined}>
              <em>{seed(c)}</em>
              <span className="nm">{L.team(year, c)?.name}</span>
              <span className="s">{g.awayClubId === null ? "" : pts(sc)}</span>
            </div>
          ),
        )}
      </div>
    );
  };
  return (
    <>
      <div className="bracket" tabIndex={0} role="region" aria-label={`${year} playoff bracket`}>
        <div className="rounds">
          {rounds.map((r, i) => (
            <div key={r.week} className="col">
              <h4>{r.label} · week {r.week}</h4>
              {r.games.map((g) => box(g, i === rounds.length - 1 && g.awayClubId !== null))}
            </div>
          ))}
        </div>
      </div>
      <p className="tnote">Seeds beside each name. The winners bracket is fixed: no reseeding.</p>
      {cons.length > 0 && (
        <Sec title="Placement and consolation games">
          <div className="grid" style={{ "--min": "280px" } as React.CSSProperties}>
            {cons.flatMap((r) => r.games.filter((g) => g.awayClubId !== null)).map((g) => (
              <Matchup key={`${g.matchupPeriod}-${g.homeClubId}`} L={L} g={g} compact foot={<><span>{tierLabel(g)}</span><span>Week {g.matchupPeriod}</span></>} />
            ))}
          </div>
          <p className="tnote">Final places, including the Sacko, are ESPN&rsquo;s own final ranks: {L.teamsOf(year).filter((t) => t.finalRank).sort((a, b) => a.finalRank! - b.finalRank!).map((t) => `${ordinal(t.finalRank!)} ${t.name}`).join(", ")}.</p>
        </Sec>
      )}
    </>
  );
}
