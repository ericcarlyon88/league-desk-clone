/** Season honours with names filled in, ready for the client component (plain data only). */
import type { League } from "@/lib/site/model";
import type { HonoursYear } from "./honours-data";
import type { HonourPlayer } from "./honours";

export type HonourRow = { slot: string; playerId: number; name: string; pos: string; pts: number; flexWeeks: number; owner: string; ownerId: number | null };
export type HonoursYearView = {
  year: number;
  /** False: the season is still being played and these are the races so far. */
  final: boolean;
  through: number;
  moty: { owner: string; ownerId: number | null; team: string; rec: string; pf: number; ranks: [number, number, number] } | null;
  mvp: { playerId: number; name: string; pos: string; wa: number; swing: number; pts: number; weeks: number; owner: string; ownerId: number | null; team: string } | null;
  runners: { playerId: number; name: string; pos: string; wa: number; owner: string }[];
  first: HonourRow[];
  second: HonourRow[];
  flexAvailable: boolean;
  flexLeaders: { playerId: number; name: string; avg: number; starts: number; owner: string }[];
  dst: { playerId: number; name: string; wa: number; swing: number; owner: string } | null;
};

export function honoursView(L: League, all: HonoursYear[]): HonoursYearView[] {
  return all.map((h) => {
    const who = (club: number) => {
      const t = L.team(h.year, club);
      return { owner: L.owner(t?.ownerId)?.name ?? t?.ownerName ?? "", ownerId: t?.ownerId ?? null, team: t?.name ?? "" };
    };
    const m = h.moty[0];
    const P = h.players;
    const mv = P?.mvp[0];
    const row = (slot: string, p: HonourPlayer): HonourRow => ({ slot, playerId: p.playerId, name: p.name, pos: p.position, pts: (slot === "FLEX" ? p.flex : p.pts) / 100, flexWeeks: p.flexWeeks, ...who(p.clubId) });
    const rec = (w: number, l: number, t: number) => `${w}-${l}${t ? `-${t}` : ""}`;
    return {
      year: h.year,
      final: h.final,
      through: h.through,
      moty: m ? { ...who(m.clubId), rec: rec(m.wins, m.losses, m.ties), pf: m.pointsForCenti / 100, ranks: m.ranks } : null,
      mvp: mv ? { playerId: mv.playerId, name: mv.name, pos: mv.position, wa: mv.wa, swing: mv.swing, pts: mv.pts / 100, weeks: mv.weeks, ...who(mv.mvpClubId) } : null,
      runners: (P?.mvp.slice(1, 3) ?? []).map((r) => ({ playerId: r.playerId, name: r.name, pos: r.position, wa: r.wa, owner: who(r.mvpClubId).owner })),
      first: (P?.picks ?? []).filter((x) => x.team === 1).map((x) => row(x.slot, x.player)),
      second: (P?.picks ?? []).filter((x) => x.team === 2).map((x) => row(x.slot, x.player)),
      flexAvailable: P?.flexAvailable ?? false,
      flexLeaders: (P?.flexLeaders ?? []).map((r) => ({ playerId: r.playerId, name: r.name, avg: Math.round(r.flex / r.flexWeeks) / 100, starts: r.flexWeeks, owner: who(r.clubId).owner })),
      dst: P?.dst ? { playerId: P.dst.playerId, name: P.dst.name, wa: P.dst.wa, swing: P.dst.swing, owner: who(P.dst.mvpClubId).owner } : null,
    };
  });
}
