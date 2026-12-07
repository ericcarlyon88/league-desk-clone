/** Catalog rows for the hardware explorer: each award with who holds it and how often. */
import { asTier, pointsLabel, publicDescription, type AwardRow } from "./index";
import type { Holding } from "./holdings";
import { shelfOf } from "./shelf";
import type { League } from "@/lib/site/model";
import { TIER_LABEL } from "@/components/hardware/hardware-art";
import type { ExplorerItem } from "@/components/hardware/HardwareExplorer";
import type { PlayerAward } from "./player-awards";
import { recipientOf } from "./player-shelf";

/**
 * `playerWon`: player hardware (./player-awards). Player-only awards are counted from it, by player; their owner
 * filter matches the owners whose teams the players won them for.
 */
export function explorerItems(awards: AwardRow[], holdings: Holding[], L: League, showPoints: boolean, playerWon: PlayerAward[] = []): ExplorerItem[] {
  return awards
    .filter((a) => a.status !== "archived")
    .map((a) => {
      if (recipientOf(a.id) === "player") {
        const ws = playerWon.filter((w) => w.awardId === a.id);
        const per = new Map<number, { name: string; n: number }>();
        for (const w of ws) per.set(w.playerId, { name: w.name, n: (per.get(w.playerId)?.n ?? 0) + 1 });
        const owners = new Set(ws.map((w) => L.team(w.season, w.clubId)?.ownerId).filter((o): o is number => o != null));
        const seasons = ws.map((w) => w.season);
        return {
          id: a.id,
          name: a.name,
          tier: asTier(a.tier),
          tierLabel: TIER_LABEL[asTier(a.tier)],
          shelf: shelfOf(a),
          cadence: a.cadence,
          desc: publicDescription(a.description),
          pts: "",
          ptsLine: "",
          ladder: false,
          status: a.status === "disabled" ? ("disabled" as const) : ("enabled" as const),
          times: ws.length,
          holders: per.size,
          holderKind: "player" as const,
          owners: [...owners],
          top: [...per.entries()].sort((x, y) => y[1].n - x[1].n).slice(0, 3).map(([id, v]) => ({ ownerId: id, name: v.name, n: v.n })),
          lastSeason: seasons.length ? Math.max(...seasons) : null,
          firstSeason: seasons.length ? Math.min(...seasons) : null,
          order: a.sortOrder,
        };
      }
      const hs = holdings.filter((h) => h.awardId === a.id);
      const per = new Map<number, number>();
      for (const h of hs) if (h.ownerId != null) per.set(h.ownerId, (per.get(h.ownerId) ?? 0) + 1);
      const seasons = hs.map((h) => h.season);
      const ladder = !!a.steps?.length;
      return {
        id: a.id,
        name: a.name,
        tier: asTier(a.tier),
        tierLabel: TIER_LABEL[asTier(a.tier)],
        shelf: shelfOf(a),
        cadence: a.cadence,
        desc: publicDescription(a.description),
        pts: showPoints ? pointsLabel(a.points) : "",
        ptsLine: !showPoints ? "" : ladder ? a.steps!.map((s) => `${s.label} ${pointsLabel(s.points)}`).join(" · ") : a.points ? `${pointsLabel(a.points)}${a.id === "landlord" ? " per rival" : ""}` : "No points",
        ladder,
        status: a.status === "disabled" ? "disabled" : "enabled",
        times: hs.length,
        holders: per.size,
        holderKind: "owner" as const,
        owners: [...per.keys()],
        top: [...per.entries()].sort((x, y) => y[1] - x[1]).slice(0, 3).map(([o, n]) => ({ ownerId: o, name: L.owner(o)?.name ?? "", n })),
        lastSeason: seasons.length ? Math.max(...seasons) : null,
        firstSeason: seasons.length ? Math.min(...seasons) : null,
        order: a.sortOrder,
      };
    });
}
