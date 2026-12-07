/** Season honours as awards: Manager of the Year, Season MVP and the All-League First and Second Teams (see ../honours). */
import type { Rule } from "./types";
import { grant, p } from "./util";
import { honoursReady, managersOfTheYear, seasonHonours } from "../honours";

const rec = (w: number, l: number, t: number) => (t ? `${w}-${l}-${t}` : `${w}-${l}`);
const ord = (n: number) => `${n}${n % 10 === 1 && n % 100 !== 11 ? "st" : n % 10 === 2 && n % 100 !== 12 ? "nd" : n % 10 === 3 && n % 100 !== 13 ? "rd" : "th"}`;

export const managerOfTheYear: Rule = (ctx) =>
  ctx.seasons.filter((s) => s.games.length > 0).flatMap((s) => {
    const m = managersOfTheYear(s)[0];
    if (!m) return [];
    return [grant(s, "manager-of-the-year", m.clubId, `${rec(m.wins, m.losses, m.ties)}, ${p(m.pointsForCenti)} points: ${ord(m.ranks[0])} in wins, ${ord(m.ranks[1])} in points, ${ord(m.ranks[2])} in all-play`)];
  });

export const seasonMvp: Rule = (ctx) =>
  ctx.seasons.filter((s) => honoursReady(s)).flatMap((s) => {
    const m = seasonHonours(s)?.mvp[0];
    if (!m) return [];
    return [grant(s, "season-mvp", m.mvpClubId, `${m.name} (${m.position}): +${m.wa.toFixed(2)} wins added, ${m.swing} losses turned into wins, ${p(m.pts)} points in ${m.weeks} starts`, { playerId: m.playerId })];
  });

const allLeague = (team: 1 | 2): Rule => (ctx) =>
  ctx.seasons.filter((s) => honoursReady(s)).flatMap((s) =>
    (seasonHonours(s)?.picks ?? [])
      .filter((x) => x.team === team)
      .map((x) =>
        grant(
          s,
          team === 1 ? "all-league-first" : "all-league-second",
          x.player.clubId,
          x.slot === "FLEX"
            ? `${x.player.name} (${x.player.position}), FLEX: ${p(x.player.flex)} points in ${x.player.flexWeeks} FLEX starts`
            : `${x.player.name} (${x.slot}): ${p(x.player.pts)} points in ${x.player.weeks} starts`,
          { playerId: x.player.playerId },
        ),
      ),
  );

/** Player-only awards (../player-awards) are worked out with the season honours, not granted to owners. */
const playerOnly: Rule = () => [];

export const HONOUR_RULES: Record<string, Rule> = {
  "offensive-player-of-the-year": playerOnly,
  "comeback-player-of-the-year": playerOnly,
  "finals-mvp": playerOnly,
  "player-of-the-week": playerOnly,
  "manager-of-the-year": managerOfTheYear,
  "season-mvp": seasonMvp,
  "all-league-first": allLeague(1),
  "all-league-second": allLeague(2),
};
