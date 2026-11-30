/** Catalog rows for the hardware explorer: each award with who holds it and how often. */
import { asTier, pointsLabel, type AwardRow } from "./index";
import type { Holding } from "./holdings";
import { shelfOf } from "./shelf";
import type { League } from "@/lib/site/model";
import { TIER_LABEL } from "@/components/hardware/hardware-art";
import type { ExplorerItem } from "@/components/hardware/HardwareExplorer";

export function explorerItems(awards: AwardRow[], holdings: Holding[], L: League, showPoints: boolean): ExplorerItem[] {
  return awards
    .filter((a) => a.status !== "archived")
    .map((a) => {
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
        desc: a.description.replace(/\s*\((proposed|formerly)[^)]*\)/gi, ""),
        pts: showPoints ? pointsLabel(a.points) : "",
        ptsLine: !showPoints ? "" : ladder ? a.steps!.map((s) => `${s.label} ${pointsLabel(s.points)}`).join(" · ") : a.points ? `${pointsLabel(a.points)}${a.id === "landlord" ? " per rival" : ""}` : "No points",
        ladder,
        status: a.status === "disabled" ? "disabled" : "enabled",
        times: hs.length,
        holders: per.size,
        owners: [...per.keys()],
        top: [...per.entries()].sort((x, y) => y[1] - x[1]).slice(0, 3).map(([o, n]) => ({ ownerId: o, name: L.owner(o)?.name ?? "", n })),
        lastSeason: seasons.length ? Math.max(...seasons) : null,
        firstSeason: seasons.length ? Math.min(...seasons) : null,
        order: a.sortOrder,
      };
    });
}
