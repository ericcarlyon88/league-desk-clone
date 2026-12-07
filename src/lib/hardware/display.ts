/**
 * Hardware display: everything a public page needs to draw the awards and banners a manager holds, in one place.
 *
 * A page loads the site's hardware look once (art style, whether points show, banner colours) and then asks this
 * module for ready-to-draw marks and banners, instead of wiring the settings, tier, step, held state, points label
 * and short rule into each <FlipMark> by hand.
 */
import type { Db } from "@/db/client";
import type { FlipMarkProps } from "@/components/hardware/FlipMark";
import type { HardwareStyle } from "@/components/hardware/hardware-art";
import type { BannerData } from "@/components/hardware/division-banner";
import type { BannerColors } from "@/components/hardware/banner-colors";
import type { League } from "@/lib/site/model";
import { getBannerColors, getHardwareStyle, getShowHardwarePoints } from "@/lib/settings";
import { asTier, heldState, pointsLabel, type AwardRow } from "./index";
import { shortRule } from "./short-rules";
import { bannerFor } from "./banners";
import type { Holding } from "./holdings";

/** How the whole site draws hardware, as an admin set it. */
export type HardwareLook = { style: HardwareStyle; showPoints: boolean; bannerColors: BannerColors };

export async function getHardwareLook(db: Db): Promise<HardwareLook> {
  const [style, showPoints, bannerColors] = await Promise.all([getHardwareStyle(db), getShowHardwarePoints(db), getBannerColors(db)]);
  return { style, showPoints, bannerColors };
}

/** A milestone ladder's step (bronze, silver, gold), or none. */
export type Step = "bronze" | "silver" | "gold" | null;
export const asStep = (s: string | null | undefined): Step => (s as Step) ?? null;

/** A points figure as printed when the look shows points: "+100", "−40"; nothing when points are hidden. */
export const shownPoints = (look: HardwareLook, points: number) => (look.showPoints ? pointsLabel(points) : "");

/**
 * The props for one held award drawn as a card (or ring) that flips to show its rule. `points` is the figure printed
 * on the front; `title` is the back's heading (the award's name unless given).
 */
export function heldMark(
  look: HardwareLook,
  award: Pick<AwardRow, "id" | "name" | "tier" | "status" | "description">,
  o: { points: number; step?: Step; width: number; title?: string },
): FlipMarkProps {
  return {
    style: look.style,
    award: { id: award.id, name: award.name, tier: asTier(award.tier), pts: shownPoints(look, o.points) },
    step: o.step ?? null,
    state: heldState(award.status),
    width: o.width,
    back: { title: o.title ?? award.name, rule: shortRule(award) },
  };
}

/** A shelf spot: one award (and ladder step) with every grant of it, in the order the grants came. */
export type ShelfSpot<H> = { award: H extends { award: infer A } ? A : never; step: Step; list: H[] };

/** Group grants by award and step, keeping the first-seen order. */
export function byAwardAndStep<H extends { awardId: string; step: string | null; award: unknown }>(grants: H[]): ShelfSpot<H>[] {
  const m = new Map<string, ShelfSpot<H>>();
  for (const h of grants) {
    const k = `${h.awardId}:${h.step ?? ""}`;
    const e = m.get(k) ?? ({ award: h.award, step: asStep(h.step), list: [] } as ShelfSpot<H>);
    e.list.push(h);
    m.set(k, e);
  }
  return [...m.values()];
}

/** Highlight order: the rarest tiers first. Founder sits just under the two top tiers here. */
const HIGHLIGHT_RANK: Record<string, number> = { dynasty: 0, allpro: 1, founder: 2, legendary: 3, contender: 4, starter: 5, rookie: 6, bench: 7, practicesquad: 8, waiverwire: 9 };
export const highlightRank = (tier: string) => HIGHLIGHT_RANK[tier] ?? 99;

type Grant = Pick<Holding, "awardId" | "season" | "clubId" | "ownerId">;

/**
 * The banners for these grants, drawn in the look's colours, each with a stable key. `all` is every holding (a
 * banner counts the owner's titles up to its season). Grants that aren't banners are skipped.
 */
export function bannersOf<H extends Grant>(L: League, look: HardwareLook, grants: H[], all: Grant[], key: (h: H) => string): { key: string; banner: BannerData }[] {
  return grants.flatMap((h) => {
    const b = bannerFor(L, h, all, look.bannerColors);
    return b ? [{ key: key(h), banner: b }] : [];
  });
}
