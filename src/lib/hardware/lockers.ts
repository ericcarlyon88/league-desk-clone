/**
 * The Locker Room: one locker per owner, built from the grants they hold. Each piece of art is drawn here once, as an
 * SVG string, so the client component only lays it out.
 *
 * Highlights: an owner's highest-tier pieces, rarest first within a tier (fewest ever awarded league-wide), then
 * points. Banners hang separately; Scars only appear in the full list.
 */
import { league } from "@/config/league";
import { renderStyled } from "@/components/hardware/hardware-styles";
import { renderBanner } from "@/components/hardware/division-banner";
import type { League } from "@/lib/site/model";
import { asTier } from "./index";
import { bannerFor, isBannerAward } from "./banners";
import { rankings, type Holding } from "./holdings";
import { shelfOf } from "./shelf";

export type LockerItem = { id: string; name: string; count: number; years: number[]; reasons: string[]; points: number };
export type LockerGroup = { title: string; items: LockerItem[] };
export type Locker = {
  id: number;
  name: string;
  current: boolean;
  since: number;
  seasons: number;
  color: string;
  initials: string;
  score: number | null;
  rank: number | null;
  total: number;
  banners: string[];
  cups: { id: string; name: string; count: number }[];
  door: [string, number][];
  highlights: (LockerItem & { rarity: number })[];
  groups: LockerGroup[];
};

/** Title trophies that stand on the locker shelf, in this order. */
const SHELF_CUPS = ["the-champs-cup", "runner-up", "third-place"];
const HONOUR_IDS = new Set(["season-mvp", "manager-of-the-year", "all-league-first", "all-league-second"]);
/** Highlight order: the rarest tiers first. Founder sits just under the two top tiers here. */
const TIER_RANK: Record<string, number> = { dynasty: 0, allpro: 1, founder: 2, legendary: 3, contender: 4, starter: 5, rookie: 6, bench: 7, practicesquad: 8, waiverwire: 9 };

export function buildLockers(L: League, holdings: Holding[], showPoints: boolean): { lockers: Locker[]; icons: Record<string, string> } {
  const icons: Record<string, string> = {};
  const cfg = league();
  const founder = { since: cfg.firstSeason, seasons: L.seasons.length };
  const iconOf = (h: Holding) => {
    if (icons[h.awardId] || isBannerAward(h.awardId)) return;
    try {
      icons[h.awardId] = renderStyled("medals", { awardId: h.awardId, tier: asTier(h.award.tier), name: h.award.name, pts: "", state: "earned", animate: false, uid: `lk${h.awardId.replace(/[^a-z0-9]/gi, "")}`, founder });
    } catch {
      /* no art: the page draws a plain disc */
    }
  };
  const freq = new Map<string, number>();
  for (const h of holdings) {
    freq.set(h.awardId, (freq.get(h.awardId) ?? 0) + 1);
    iconOf(h);
  }
  const ranks = new Map(rankings(holdings).map((r) => [r.ownerId, r]));

  const lockers = L.owners
    .map((o): Locker | null => {
      const mine = holdings.filter((h) => h.ownerId === o.id);
      if (!mine.length && !o.current) return null;
      const group = (pred: (h: Holding) => boolean): LockerItem[] => {
        const m = new Map<string, LockerItem>();
        for (const h of mine.filter(pred)) {
          const k = h.awardId + (h.step ? `:${h.step}` : "");
          const g = m.get(k) ?? { id: h.awardId, name: h.award.name + (h.step ? ` · ${h.step}` : ""), count: 0, years: [], reasons: [], points: 0 };
          g.count++;
          g.points += h.points;
          if (!g.years.includes(h.season)) g.years.push(h.season);
          g.reasons.push(`${h.season}${h.week ? ` wk ${h.week}` : ""}: ${h.reason}`);
          m.set(k, g);
        }
        return [...m.values()].map((g) => ({ ...g, years: g.years.sort((a, b) => a - b) })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
      };
      const on = (shelf: string) => (h: Holding) => !isBannerAward(h.awardId) && shelfOf(h.award) === shelf;
      const crowns = group(on("Crowns"));
      const honours = group((h) => HONOUR_IDS.has(h.awardId));
      const season = group((h) => on("Season honors")(h) && !HONOUR_IDS.has(h.awardId));
      const milestones = group((h) => on("Founders")(h) || on("Milestones")(h));
      const gameballs = group(on("Gameballs"));
      const scars = group(on("Scars"));
      const count = (xs: LockerItem[]) => xs.reduce((a, x) => a + x.count, 0);

      const tierOf = new Map(mine.map((h) => [h.awardId, h.award.tier]));
      const highlights = [...crowns, ...honours, ...season, ...milestones, ...gameballs]
        .filter((x) => x.points > 0)
        .map((x) => ({ ...x, rarity: freq.get(x.id) ?? 0 }))
        .sort((a, b) => (TIER_RANK[tierOf.get(a.id) ?? ""] ?? 99) - (TIER_RANK[tierOf.get(b.id) ?? ""] ?? 99) || a.rarity - b.rarity || b.points - a.points)
        .slice(0, 8);

      const banners = mine
        .filter((h) => isBannerAward(h.awardId) && h.awardId !== "founder-banner")
        .sort((a, b) => b.season - a.season || a.awardId.localeCompare(b.awardId))
        .flatMap((h) => {
          const b = bannerFor(L, h, holdings);
          return b ? [renderBanner(b, { uid: `lk${o.id}${h.awardId.replace(/\W/g, "")}${h.season}`, motion: false })] : [];
        });
      const r = ranks.get(o.id);
      return {
        id: o.id,
        name: o.name,
        current: o.current,
        since: o.seasons[0] ?? cfg.firstSeason,
        seasons: o.seasons.length,
        color: L.ownerColor(o.id),
        initials: L.ownerInitials(o.id),
        score: showPoints ? (r?.score ?? 0) : null,
        rank: r?.rank ?? null,
        total: mine.length,
        banners,
        cups: SHELF_CUPS.flatMap((id) => {
          const c = crowns.find((x) => x.id === id);
          return c ? [{ id, name: c.name, count: c.count }] : [];
        }),
        door: [
          ["All-League", count(honours)],
          ["Honours", count(season) + count(crowns.filter((c) => !SHELF_CUPS.includes(c.id)))],
          ["Gameballs", count(gameballs)],
          ["Career", count(milestones)],
          ["Scars", count(scars)],
          ["Seasons", o.seasons.length],
        ],
        highlights,
        groups: [
          { title: "Titles and crowns", items: crowns },
          { title: "Season MVP, Manager of the Year and All-League", items: honours },
          { title: "Season awards", items: season },
          { title: "Milestones", items: milestones },
          { title: "Gameballs and weekly feats", items: gameballs },
          { title: "Scars", items: scars },
        ].filter((g) => g.items.length > 0),
      };
    })
    .filter((x): x is Locker => x !== null)
    .sort((a, b) => Number(b.current) - Number(a.current) || (a.rank ?? 999) - (b.rank ?? 999) || a.name.localeCompare(b.name));
  return { lockers, icons };
}
