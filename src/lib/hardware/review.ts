/**
 * The admin hardware review page (/admin/hardware/review): the review tool from ui-designs/hardware-review, fed from
 * the live awards table instead of a copied snapshot, and able to save its edits back.
 *
 * What a save applies, per award: name, tier (the tiers the site has), points, step labels and points (three steps,
 * bronze to gold), cadence, rule text, status and catalog order; and the player pill look (owners only). What it
 * can't apply is reported back and left alone: new or deleted awards (they need a code rule; retire instead), the
 * proposed Milestone tier (needs a migration), no-stack groups and step-point modes (need code). Earned trophies are
 * never touched; a Hardware Score follows the new points because grant points are read from the award.
 */
import { asc, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { awards, hardwareTier } from "@/db/schema";
import { audit } from "@/lib/auth/accounts";
import { league } from "@/config/league";
import type { BannerData } from "@/components/hardware/division-banner";
import { PILL_LOOKS, isPillLook, type PillLook } from "@/components/hardware/pill-looks";
import { getBannerColors, getHardwareStyle, getPlayerPillLook, setPlayerPillLook } from "@/lib/settings";
import type { League } from "@/lib/site/model";
import spec from "../../../hardware-design/awards-spec.json";
import { bannerFor, hangingBanners, isBannerAward } from "./banners";
import type { Holding } from "./holdings";
import { EMBLEM, SHORT, displayOf, recipientOf } from "./player-shelf";

type SpecAward = { id: string; data?: string[]; note?: string };
type SpecTier = { label: string; rank: number; accent: string };
const SPEC = new Map((spec as { awards: SpecAward[] }).awards.map((a) => [a.id, a]));
const SITE_TIERS = hardwareTier.enumValues as readonly string[];
const STATUSES = ["enabled", "disabled", "archived"] as const;
const STEP_KEYS = ["bronze", "silver", "gold"] as const;

export type ReviewAward = {
  id: string; name: string; tier: string; points: number; steps: { label: string; points: number }[] | null;
  cadence: string; rule: string; status: string; data: string[]; note: string; won: [number, number]; order: number;
};

export type ReviewData = {
  live: true;
  snapshot: string;
  kick: string;
  source: string;
  liveStyle: string;
  league: string;
  firstSeason: number;
  seasons: number;
  tiers: Record<string, SpecTier & { art?: string; proposed?: boolean }>;
  awards: ReviewAward[];
  banners: Record<string, BannerData[]>;
  pills: { look: PillLook; canChange: boolean; looks: { key: string; label: string; help: string }[]; awards: { id: string; name: string; short: string; emblem: string; row: string }[] };
  canSave: boolean;
};

/** A short fingerprint of the awards table, so edits made against an older list aren't mixed with a newer one. */
function fingerprint(rows: { id: string; name: string; tier: string; points: number; status: string; sortOrder: number }[]) {
  let h = 2166136261;
  for (const ch of JSON.stringify(rows.map((r) => [r.id, r.name, r.tier, r.points, r.status, r.sortOrder]))) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return (h >>> 0).toString(36);
}

export async function reviewData(db: Db, L: League, holdings: Holding[], opts: { canSave: boolean; canChangePills: boolean }): Promise<ReviewData> {
  const [rows, style, look, bc] = await Promise.all([db.select().from(awards).orderBy(asc(awards.sortOrder)), getHardwareStyle(db), getPlayerPillLook(db), getBannerColors(db)]);
  const cfg = league();
  const tierSpec = (spec as { tiers: Record<string, SpecTier> }).tiers;
  const won = new Map<string, { n: number; owners: Set<number | string> }>();
  for (const h of holdings) {
    const w = won.get(h.awardId) ?? won.set(h.awardId, { n: 0, owners: new Set() }).get(h.awardId)!;
    w.n++;
    w.owners.add(h.ownerId ?? `club${h.clubId}`);
  }
  const list: ReviewAward[] = rows.map((a, i) => ({
    id: a.id,
    name: a.name,
    tier: a.tier,
    points: a.points,
    steps: a.steps?.length ? a.steps.map((s) => ({ label: s.label, points: s.points })) : null,
    cadence: a.cadence,
    rule: a.description,
    status: a.status,
    data: SPEC.get(a.id)?.data ?? [],
    note: SPEC.get(a.id)?.note ?? "",
    won: [won.get(a.id)?.n ?? 0, won.get(a.id)?.owners.size ?? 0],
    order: i,
  }));
  // Every banner hanging today: newest first, division banners one per owner and division.
  const banners: Record<string, BannerData[]> = {};
  const bh = hangingBanners(holdings.filter((h) => isBannerAward(h.awardId))).sort((a, b) => b.season - a.season);
  for (const h of bh) {
    const b = bannerFor(L, h, holdings, bc);
    if (b) (banners[h.awardId] ??= []).push(b);
  }
  const seasonsPlayed = new Set(holdings.map((h) => h.season)).size;
  const date = new Date().toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: cfg.timezone });
  return {
    live: true,
    snapshot: fingerprint(rows),
    kick: `${cfg.leagueName} · the live list, ${date}`,
    source: "Live from the site's awards table. Times won and banners come from the awards granted so far.",
    liveStyle: style,
    league: cfg.leagueName,
    firstSeason: cfg.firstSeason,
    seasons: Math.max(seasonsPlayed, 1),
    tiers: {
      ...Object.fromEntries(Object.entries(tierSpec).map(([k, t]) => [k, { label: t.label, rank: t.rank, accent: t.accent }])),
      // Proposed by Eric (Dec 5, 2026) for the career ladders; not a site tier yet, so a save leaves it out.
      milestone: { label: "Milestone", rank: 5.5, accent: "#2dd4bf", art: "rookie", proposed: true },
    },
    awards: list,
    banners,
    pills: {
      look,
      canChange: opts.canChangePills,
      looks: PILL_LOOKS.map((l) => ({ key: l.key, label: l.label, help: l.help })),
      awards: rows
        .filter((a) => recipientOf(a.id) !== "owner" && EMBLEM[a.id])
        .map((a) => ({ id: a.id, name: a.name, short: SHORT[a.id] ?? a.name, emblem: EMBLEM[a.id]!, row: displayOf(a.id).shelf })),
    },
    canSave: opts.canSave,
  };
}

export type ReviewSave = { applied: string[]; skipped: string[]; error?: string };
type InAward = { id?: unknown; name?: unknown; tier?: unknown; points?: unknown; steps?: unknown; cadence?: unknown; rule?: unknown; status?: unknown; added?: unknown; stackGroup?: unknown; stepMode?: unknown };

const int = (v: unknown) => (typeof v === "number" && Number.isInteger(v) ? v : null);
const text = (v: unknown, max: number) => (typeof v === "string" && v.trim() && v.length <= max ? v.trim() : null);

/**
 * Applies the review page's full list ("Copy full list" JSON). `basedOn` must match the current list's fingerprint,
 * so a save made against an older list is refused rather than undoing someone else's change. Audited per award.
 */
export async function applyReview(db: Db, raw: string, actor: string, opts: { canChangePills: boolean }): Promise<ReviewSave> {
  let j: { basedOn?: unknown; awards?: unknown; deleted?: unknown; antiStacking?: unknown; stepMode?: unknown; pillLook?: unknown };
  try {
    j = JSON.parse(raw);
  } catch {
    return { applied: [], skipped: [], error: "That isn't valid JSON." };
  }
  if (!Array.isArray(j.awards)) return { applied: [], skipped: [], error: "No award list to save." };
  const rows = await db.select().from(awards).orderBy(asc(awards.sortOrder));
  if (j.basedOn !== fingerprint(rows)) return { applied: [], skipped: [], error: "The awards changed since this page loaded (another save, or a new release). Reload the page; your edits are kept in this browser." };
  const by = new Map(rows.map((r) => [r.id, r]));
  const applied: string[] = [];
  const skipped: string[] = [];
  const seen = new Set<string>();
  let order = 0;
  for (const a of j.awards as InAward[]) {
    const id = typeof a.id === "string" ? a.id : "";
    const row = by.get(id);
    if (!row || a.added) {
      skipped.push(`${typeof a.name === "string" && a.name ? a.name : id || "A new award"}: new awards need a code rule before they can be granted, so it wasn't added.`);
      continue;
    }
    if (seen.has(id)) continue;
    seen.add(id);
    const set: Partial<typeof awards.$inferInsert> = {};
    const name = text(a.name, 80);
    if (name && name !== row.name) set.name = name;
    if (typeof a.tier === "string" && a.tier !== row.tier) {
      if (SITE_TIERS.includes(a.tier)) set.tier = a.tier as (typeof awards.$inferInsert)["tier"];
      else skipped.push(`${row.name}: the ${a.tier} tier isn't on the site yet (it needs a database change), so it stays in ${row.tier}.`);
    }
    const pts = int(a.points);
    if (pts !== null && pts !== row.points && Math.abs(pts) <= 1000) set.points = pts;
    if (row.steps?.length && Array.isArray(a.steps)) {
      const st = a.steps as { label?: unknown; points?: unknown }[];
      const ok = st.length === STEP_KEYS.length && st.every((s) => text(s.label, 60) && int(s.points) !== null);
      if (!ok) skipped.push(`${row.name}: a milestone ladder needs exactly three steps, each with a label and whole-number points.`);
      else {
        const next = st.map((s, i) => ({ step: STEP_KEYS[i]!, label: text(s.label, 60)!, points: int(s.points)! }));
        if (JSON.stringify(next) !== JSON.stringify(row.steps)) {
          set.steps = next;
          set.points = next[next.length - 1]!.points;
        }
      }
    }
    const cadence = text(a.cadence, 80);
    if (cadence && cadence !== row.cadence) set.cadence = cadence;
    const rule = text(a.rule, 1000);
    if (rule && rule !== row.description) set.description = rule;
    if (typeof a.status === "string" && a.status !== row.status && (STATUSES as readonly string[]).includes(a.status)) set.status = a.status as (typeof STATUSES)[number];
    if (order !== row.sortOrder) set.sortOrder = order;
    order++;
    if (a.stackGroup || a.stepMode) skipped.push(`${row.name}: no-stack groups and step-point modes need code, so they weren't saved.`);
    if (!Object.keys(set).length) continue;
    await db.update(awards).set(set).where(eq(awards.id, id));
    const from = Object.fromEntries(Object.keys(set).map((k) => [k, row[k as keyof typeof row]]));
    await audit(db, actor, "award-edited", id, { from, to: set, via: "hardware review" });
    applied.push(`${set.name ?? row.name}: ${Object.keys(set).map((k) => (k === "description" ? "rule" : k === "sortOrder" ? "order" : k)).join(", ")}`);
  }
  // Awards missing from the list keep their place after the listed ones.
  for (const r of rows) if (!seen.has(r.id)) {
    if (Array.isArray(j.deleted) && j.deleted.includes(r.id)) skipped.push(`${r.name}: awards can't be deleted here (it would take trophies off the site). Retire it instead.`);
    if (r.sortOrder !== order) await db.update(awards).set({ sortOrder: order }).where(eq(awards.id, r.id));
    order++;
  }
  if (Array.isArray(j.antiStacking) && j.antiStacking.length) skipped.push("No-stack groups need code, so they weren't saved. Send them to Claude.");
  if (j.stepMode) skipped.push("The milestone step-points default needs code, so it wasn't saved.");
  if (j.pillLook !== undefined) {
    const before = await getPlayerPillLook(db);
    if (!isPillLook(j.pillLook)) skipped.push("Player pills: that look isn't one of the four.");
    else if (j.pillLook !== before) {
      if (!opts.canChangePills) skipped.push("Player pills: only an owner can change the look.");
      else {
        await setPlayerPillLook(db, j.pillLook, actor);
        await audit(db, actor, "player-pill-look-changed", "player_pill_look", { from: before, to: j.pillLook, via: "hardware review" });
        applied.push(`Player pills: ${PILL_LOOKS.find((l) => l.key === j.pillLook)?.label}`);
      }
    }
  }
  return { applied, skipped };
}
