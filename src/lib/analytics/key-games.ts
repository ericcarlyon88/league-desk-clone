/**
 * Key playoff games: which remaining games move the playoff race the most, and why.
 *
 * From one simulation (playoff-odds.ts), each remaining game's runs are split by who won it. A game's swing is the
 * total change in playoff chances across every team between the two results: sum over teams of
 * |chance if home wins − chance if away wins|. A game between two locked-in teams barely moves anything; a game
 * between two bubble teams moves both of them and everyone chasing them.
 *
 * Labels, per week (so they stay rare enough to mean something in a tight race):
 *  - Key Playoff Game: the week's biggest swing, if it moves at least 30 percentage points in all, and any other game
 *    that moves 60 or more.
 *  - Game to Watch: the week's second-biggest swing, if it also moves at least 30.
 */
import type { GameImpact, Scenario, TeamOdds } from "./playoff-odds";

export const KEY_TOP_MIN = 0.3;
export const KEY_ANY_MIN = 0.6;
export const WATCH_MIN = 0.3;
/** Only the week's top this-many games can be a Game to Watch. */
export const WATCH_MAX_RANK = 2;
/** Other teams are listed as affected when their chance moves at least this much. */
export const AFFECTED_MIN = 0.03;

export type Level = "key" | "watch" | null;

export type Side = {
  clubId: number;
  /** Chance now (before the game). */
  now: number;
  ifWin: Scenario;
  ifLose: Scenario;
  winProb: number;
  wins: number;
  losses: number;
  ties: number;
  pfCenti: number;
};

export type Affected = { clubId: number; ifHomeWins: number; ifAwayWins: number; now: number; rootsFor: number };

export type KeyGame = {
  week: number;
  homeClubId: number;
  awayClubId: number;
  swing: number;
  byeSwing: number;
  titleSwing: number;
  level: Level;
  /** 1 = the week's biggest swing. */
  rankInWeek: number;
  sides: [Side, Side];
  affected: Affected[];
  /** Plain sentences explaining why the game matters, strongest first. */
  reasons: string[];
};

export type Standing = { clubId: number; wins: number; losses: number; ties: number; pfCenti: number };

const pp = (x: number) => Math.round(x * 100);
const pctText = (x: number) => (x >= 0.995 && x < 1 ? ">99%" : x > 0 && x < 0.005 ? "<1%" : `${pp(x)}%`);
const rec = (s: { wins: number; losses: number; ties: number }) => (s.ties ? `${s.wins}-${s.losses}-${s.ties}` : `${s.wins}-${s.losses}`);

export function keyGames(input: { games: GameImpact[]; odds: TeamOdds[]; standings: Standing[]; playoffTeams: number; nameOf: (clubId: number) => string }): KeyGame[] {
  const { games, odds, standings, playoffTeams, nameOf } = input;
  const now = new Map(odds.map((o) => [o.clubId, o]));
  const st = new Map(standings.map((s) => [s.clubId, s]));
  const byWins = [...standings].sort((a, b) => b.wins + b.ties / 2 - (a.wins + a.ties / 2) || b.pfCenti - a.pfCenti);
  const line = byWins[playoffTeams - 1];
  const firstOut = byWins[playoffTeams];
  const winsOf = (s: Standing | undefined) => (s ? s.wins + s.ties / 2 : 0);

  const out: KeyGame[] = games.map((g) => {
    const scen = (list: Scenario[], c: number) => list.find((x) => x.clubId === c)!;
    let swing = 0, byeSwing = 0, titleSwing = 0;
    const affected: Affected[] = [];
    for (const h of g.ifHome) {
      const a = scen(g.ifAway, h.clubId);
      swing += Math.abs(h.playoffs - a.playoffs);
      byeSwing += Math.abs(h.bye - a.bye);
      titleSwing += Math.abs(h.title - a.title);
      if (h.clubId !== g.homeClubId && h.clubId !== g.awayClubId && Math.abs(h.playoffs - a.playoffs) >= AFFECTED_MIN) {
        affected.push({ clubId: h.clubId, ifHomeWins: h.playoffs, ifAwayWins: a.playoffs, now: now.get(h.clubId)?.playoffs ?? 0, rootsFor: h.playoffs > a.playoffs ? g.homeClubId : g.awayClubId });
      }
    }
    affected.sort((x, y) => Math.abs(y.ifHomeWins - y.ifAwayWins) - Math.abs(x.ifHomeWins - x.ifAwayWins));
    const side = (c: number, winProb: number, winList: Scenario[], loseList: Scenario[]): Side => {
      const s = st.get(c);
      return { clubId: c, now: now.get(c)?.playoffs ?? 0, ifWin: scen(winList, c), ifLose: scen(loseList, c), winProb, wins: s?.wins ?? 0, losses: s?.losses ?? 0, ties: s?.ties ?? 0, pfCenti: s?.pfCenti ?? 0 };
    };
    const sides: [Side, Side] = [side(g.homeClubId, g.homeWinProb, g.ifHome, g.ifAway), side(g.awayClubId, 1 - g.homeWinProb, g.ifAway, g.ifHome)];

    // Why it matters, in plain sentences.
    const reasons: string[] = [];
    const moved = g.ifHome.filter((h) => Math.abs(h.playoffs - scen(g.ifAway, h.clubId).playoffs) >= AFFECTED_MIN).length;
    reasons.push(`Moves ${pp(swing)} percentage points of playoff chances across ${moved} team${moved === 1 ? "" : "s"}.`);
    for (const s of sides) {
      const d = s.ifWin.playoffs - s.ifLose.playoffs;
      reasons.push(`${nameOf(s.clubId)}: ${pctText(s.ifWin.playoffs)} with a win, ${pctText(s.ifLose.playoffs)} with a loss (${d >= 0 ? "+" : "−"}${Math.abs(pp(d))} points).`);
      if (s.ifLose.playoffs === 0 && s.now > 0) reasons.push(`A loss knocks ${nameOf(s.clubId)} out of the playoffs in every run.`);
      if (s.ifWin.playoffs === 1 && s.now < 1) reasons.push(`A win puts ${nameOf(s.clubId)} in the playoffs in every run (not a clinch, but close).`);
    }
    if (line && firstOut) {
      const near = sides.filter((s) => Math.abs(winsOf(st.get(s.clubId)) - winsOf(line)) <= 1);
      if (near.length === 2) reasons.push(`Both teams are within a win of the playoff line (the ${playoffTeams}th-best record is ${rec(line)}).`);
      else if (near.length === 1) reasons.push(`${nameOf(near[0]!.clubId)} is within a win of the playoff line (the ${playoffTeams}th-best record is ${rec(line)}).`);
    }
    if (byeSwing >= 0.2) reasons.push(`Shapes the race for a first-round bye (${pp(byeSwing)} points of bye chances move).`);
    if (affected[0]) {
      const a = affected[0];
      reasons.push(`${nameOf(a.clubId)} has the most riding on it from the sidelines: ${pctText(Math.max(a.ifHomeWins, a.ifAwayWins))} if ${nameOf(a.rootsFor)} wins, ${pctText(Math.min(a.ifHomeWins, a.ifAwayWins))} if not.`);
    }
    return { week: g.week, homeClubId: g.homeClubId, awayClubId: g.awayClubId, swing, byeSwing, titleSwing, level: null, rankInWeek: 0, sides, affected, reasons };
  });

  // Rank within each week and label.
  for (const w of new Set(out.map((k) => k.week))) {
    const wk = out.filter((k) => k.week === w).sort((a, b) => b.swing - a.swing);
    wk.forEach((k, i) => {
      k.rankInWeek = i + 1;
      k.level = (i === 0 && k.swing >= KEY_TOP_MIN) || k.swing >= KEY_ANY_MIN ? "key" : i < WATCH_MAX_RANK && k.swing >= WATCH_MIN ? "watch" : null;
    });
  }
  return out.sort((a, b) => a.week - b.week || b.swing - a.swing);
}
