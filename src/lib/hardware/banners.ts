/**
 * The details printed on each champion banner, worked out from the verified league model: that season's team name,
 * the owner, the regular-season record and seed, how many titles of that kind the owner had by then, whether a
 * division winner also won the league, and the final's score for a league champion.
 */
import { league } from "@/config/league";
import { BANNER_AWARDS, isBannerAward, type BannerData } from "@/components/hardware/division-banner";
import type { League } from "@/lib/site/model";
import { standings } from "@/lib/site/derive";
import { pts } from "@/lib/site/format";
import type { Holding } from "./holdings";

export { isBannerAward };

type G = Pick<Holding, "awardId" | "season" | "clubId" | "ownerId">;

/** The banner for one grant. `all` is every holding, to count the owner's titles up to this season. */
export function bannerFor(L: League, h: G, all: G[]): BannerData | null {
  const kind = BANNER_AWARDS[h.awardId];
  if (!kind) return null;
  const s = L.season(h.season);
  const team = L.team(h.season, h.clubId);
  const row = standings(L, h.season).find((r) => r.team.clubId === h.clubId);
  // Division titles count East and West together; league titles count champion banners.
  const same = (x: G) => (kind.kind === "champion" ? x.awardId === "champion-banner" : BANNER_AWARDS[x.awardId]?.kind === "division");
  const titleNo = all.filter((x) => same(x) && x.ownerId != null && x.ownerId === h.ownerId && x.season <= h.season).length;
  let final: string | undefined;
  if (kind.kind === "champion") {
    const games = L.gamesOf(h.season).filter((g) => g.isPlayoff && (g.playoffTier === "WINNERS_BRACKET" || g.playoffTier === null) && g.awayClubId !== null && (g.homeClubId === h.clubId || g.awayClubId === h.clubId));
    const f = games.sort((a, b) => b.matchupPeriod - a.matchupPeriod)[0];
    if (f) {
      const home = f.homeClubId === h.clubId;
      final = `${pts(home ? f.homePointsCenti : f.awayPointsCenti)}–${pts(home ? f.awayPointsCenti : f.homePointsCenti)}`;
    }
  }
  if (kind.kind === "founder") {
    const o = L.owner(h.ownerId);
    return { kind: "founder", league: league().leagueName, year: h.season, since: league().firstSeason, team: team?.name ?? "", owner: o?.name ?? team?.ownerName ?? "", seasons: o?.seasons.length ?? 1 };
  }
  const st = row?.stats;
  return {
    kind: kind.kind,
    division: kind.division,
    league: league().leagueName,
    year: h.season,
    team: team?.name ?? "",
    owner: L.owner(h.ownerId)?.name ?? team?.ownerName ?? "",
    record: st ? `${st.wins}-${st.losses}${st.ties ? `-${st.ties}` : ""}` : "",
    seed: team?.playoffSeed ?? null,
    titleNo: Math.max(1, titleNo),
    champion: kind.kind === "division" ? s?.championClubId === h.clubId : undefined,
    final,
  };
}

/** The stand-in banner for an award with no particular season (catalog, ledger). */
export function genericBanner(awardId: string): BannerData | null {
  const kind = BANNER_AWARDS[awardId];
  return kind ? { kind: kind.kind, division: kind.division, league: league().leagueName } : null;
}
