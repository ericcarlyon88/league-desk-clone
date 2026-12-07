/**
 * The Locker Room: one locker per owner, built from the grants they hold. Art is sent as its short recipe (the
 * banner's details, the medal's options), not as drawn SVG: the page draws it from the recipe (./locker-art), so each
 * piece reaches the browser once instead of twice (in the page and again in its data).
 *
 * Highlights: an owner's highest-tier pieces, rarest first within a tier (fewest ever awarded league-wide), then
 * points. Banners hang separately; Scars only appear in the full list.
 */
import { league } from "@/config/league";
import { renderStyled } from "@/components/hardware/hardware-styles";
import type { MarkOptions } from "@/components/hardware/hardware-art";
import type { BannerArt } from "@/components/hardware/locker-art";
export type { BannerArt };
import type { League } from "@/lib/site/model";
import { asTier } from "./index";
import { bannerFor, hangingBanners, isBannerAward } from "./banners";
import type { BannerColors } from "@/components/hardware/banner-colors";
import { rankings, type Holding } from "./holdings";
import { shelfOf } from "./shelf";
import { highlightRank } from "./display";

/** What the page gets. Points never leave the server: they only order the highlights. */
export type LockerItem = { id: string; name: string; count: number; years: number[]; reasons: string[] };
type Item = LockerItem & { points: number };
export type LockerGroup = { title: string; items: LockerItem[] };
export type Locker = {
  id: number;
  name: string;
  current: boolean;
  since: number;
  seasons: number;
  color: string;
  initials: string;
  /** Logo image of the owner's latest team (set by the page). */
  logo?: string;
  team?: string;
  /** Hardware Score and its rank: null unless an admin has made points public. */
  score: number | null;
  rank: number | null;
  total: number;
  banners: BannerArt[];
  /** How many banners hang in the rafters (the art itself is sent only for the open locker). */
  bannerCount: number;
  /** False when banners and groups were left out (they load from /api/lockers/<id> when the locker opens). */
  full: boolean;
  /** Locker front: up to 3 banner kinds (League Champion, then East, then West), the newest of each, with a count. */
  rail: { name: string; count: number; art: BannerArt }[];
  cups: { id: string; name: string; count: number }[];
  door: [string, number][];
  highlights: (LockerItem & { rarity: number })[];
  groups: LockerGroup[];
};

/** Banners on the locker front, most prestigious first. */
const RAIL_ORDER = ["champion-banner", "division-banner-east", "division-banner-west"];
/** Title trophies that stand on the locker shelf, in this order. */
const SHELF_CUPS = ["the-champs-cup", "runner-up", "third-place"];
const HONOUR_IDS = new Set(["season-mvp", "manager-of-the-year", "all-league-first", "all-league-second"]);

export function buildLockers(L: League, holdings: Holding[], showPoints: boolean, colors?: BannerColors): { lockers: Locker[]; icons: Record<string, MarkOptions> } {
  const icons: Record<string, MarkOptions> = {};
  const cfg = league();
  const founder = { since: cfg.firstSeason, seasons: L.seasons.length };
  const iconOf = (h: Holding) => {
    if (icons[h.awardId] || isBannerAward(h.awardId)) return;
    const opts: MarkOptions = { awardId: h.awardId, tier: asTier(h.award.tier), name: h.award.name, pts: "", state: "earned", animate: false, uid: `lk${h.awardId.replace(/[^a-z0-9]/gi, "")}`, founder };
    try {
      renderStyled("medals", opts); // drawn here only to check the award has art; the page draws it from opts
      icons[h.awardId] = opts;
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
      const group = (pred: (h: Holding) => boolean): Item[] => {
        const m = new Map<string, Item>();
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
      // The page shows at most 12 reasons per item (in its tooltip), so only those are sent.
      const strip = ({ points: _p, reasons, ...x }: Item): LockerItem => ({ ...x, reasons: reasons.slice(0, 12) });
      const count = (xs: Item[]) => xs.reduce((a, x) => a + x.count, 0);

      const tierOf = new Map(mine.map((h) => [h.awardId, h.award.tier]));
      const highlights = [...crowns, ...honours, ...season, ...milestones, ...gameballs]
        .filter((x) => x.points > 0)
        .map((x) => ({ ...x, rarity: freq.get(x.id) ?? 0 }))
        .sort((a, b) => highlightRank(tierOf.get(a.id) ?? "") - highlightRank(tierOf.get(b.id) ?? "") || a.rarity - b.rarity || b.points - a.points)
        .slice(0, 8)
        .map(({ rarity, ...x }) => ({ ...strip(x), rarity }));

      const bannerHs = mine.filter((h) => isBannerAward(h.awardId) && h.awardId !== "founder-banner").sort((a, b) => b.season - a.season || a.awardId.localeCompare(b.awardId));
      const draw = (h: Holding, uid: string): BannerArt | null => {
        const b = bannerFor(L, h, holdings, colors);
        return b ? { banner: b, uid: `${uid}${o.id}${h.awardId.replace(/\W/g, "")}${h.season}` } : null;
      };
      const banners = hangingBanners(bannerHs).flatMap((h) => draw(h, "lk") ?? []);
      const rail = RAIL_ORDER.flatMap((id) => {
        const hs = bannerHs.filter((h) => h.awardId === id);
        const art = hs[0] && draw(hs[0], "lr");
        return art ? [{ name: hs[0]!.award.name, count: hs.length, art }] : [];
      }).slice(0, 3);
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
        rank: showPoints ? (r?.rank ?? null) : null,
        total: mine.length,
        banners,
        bannerCount: banners.length,
        full: true,
        rail,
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
        ]
          .filter((g) => g.items.length > 0)
          .map((g) => ({ title: g.title, items: g.items.map(strip) })),
      };
    })
    .filter((x): x is Locker => x !== null)
    // Points public: by rank. Private: by trophy count, so the order gives nothing away.
    .sort((a, b) => Number(b.current) - Number(a.current) || (showPoints ? (a.rank ?? 999) - (b.rank ?? 999) : b.total - a.total) || a.name.localeCompare(b.name));
  return { lockers, icons };
}
