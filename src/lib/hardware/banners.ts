/**
 * The details printed on each champion banner, worked out from the verified league model: that season's team name,
 * the owner, the regular-season record and seed, how many titles of that kind the owner had by then, whether a
 * division winner also won the league, and the final's score for a league champion.
 */
import { renamedDivision } from "@/lib/hardware/league-names";
import { league } from "@/config/league";
import { BANNER_AWARDS, isBannerAward, type BannerData } from "@/components/hardware/division-banner";
import type { BannerColors } from "@/components/hardware/banner-colors";
import type { League } from "@/lib/site/model";
import { standings } from "@/lib/site/derive";
import { pts } from "@/lib/site/format";
import type { Holding } from "./holdings";

export { isBannerAward };

type G = Pick<Holding, "awardId" | "season" | "clubId" | "ownerId">;

/** The banner for one grant. `all` is every holding, to count the owner's titles up to this season. */
export function bannerFor(L: League, h: G, all: G[], colors?: BannerColors): BannerData | null {
  const kind = BANNER_AWARDS[h.awardId];
  if (!kind) return null;
  const s = L.season(h.season);
  const team = L.team(h.season, h.clubId);
  const row = standings(L, h.season).find((r) => r.team.clubId === h.clubId);
  // League titles count champion banners. A division banner is one per owner and division: it counts (and lists) that
  // division's titles up to this season, so its tint steps up with the years on it.
  const same = (x: G) => (kind.kind === "champion" ? x.awardId === "champion-banner" : x.awardId === h.awardId);
  const mine = all.filter((x) => same(x) && x.ownerId != null && x.ownerId === h.ownerId && x.season <= h.season);
  const titleNo = mine.length;
  const priorYears = kind.kind === "division" ? [...new Set(mine.map((x) => x.season).filter((y) => y < h.season))].sort((a, b) => a - b) : undefined;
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
    divisionLabel: renamedDivision(kind.division),
    league: league().leagueName,
    year: h.season,
    team: team?.name ?? "",
    owner: L.owner(h.ownerId)?.name ?? team?.ownerName ?? "",
    record: st ? `${st.wins}-${st.losses}${st.ties ? `-${st.ties}` : ""}` : "",
    seed: team?.playoffSeed ?? null,
    titleNo: Math.max(1, titleNo),
    champion: kind.kind === "division" ? s?.championClubId === h.clubId : undefined,
    final,
    priorYears: priorYears?.length ? priorYears : undefined,
    colors: kind.kind === "division" ? colors : undefined,
  };
}

/**
 * The banners that hang: a division banner is one per owner and division, showing the newest title (earlier years
 * along its foot), so only each owner's newest grant of a division award is kept. Champion and founder banners stay
 * one per grant. Order is kept.
 */
export function hangingBanners<T extends G>(hs: T[]): T[] {
  const newest = new Map<string, number>();
  const key = (h: G) => `${h.awardId}|${h.ownerId ?? `club${h.clubId}`}`;
  for (const h of hs) if (BANNER_AWARDS[h.awardId]?.kind === "division") newest.set(key(h), Math.max(newest.get(key(h)) ?? -Infinity, h.season));
  return hs.filter((h) => BANNER_AWARDS[h.awardId]?.kind !== "division" || newest.get(key(h)) === h.season);
}

/** The stand-in banner for an award with no particular season (catalog, ledger). */
export function genericBanner(awardId: string, colors?: BannerColors): BannerData | null {
  const kind = BANNER_AWARDS[awardId];
  return kind ? { kind: kind.kind, division: kind.division, divisionLabel: renamedDivision(kind.division), league: league().leagueName, colors } : null;
}
