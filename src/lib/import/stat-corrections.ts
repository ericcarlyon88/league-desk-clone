/**
 * ESPN stat corrections made after a game was scored.
 *
 * ESPN keeps every game's score as it stood when the week was scored, but keeps correcting players' stats afterwards
 * (a touchdown taken off a defense, a sack added). Then a side's starters no longer add up to its score. The game
 * score stays the official result. The difference is accepted, as a labelled correction for that side and week, only
 * when ESPN's own stat tally for the team that week (`cumulativeScore.scoreByStat`, kept as it was on game day)
 * explains it to the hundredth once it's scored with the league's own scoring settings. Anything else still fails.
 */

/** One rule from ESPN's settings.scoringSettings.scoringItems. */
export type ScoringItem = { statId: number; points: number; pointsOverrides: Record<string, number>; isReverseItem: boolean };

/** What ESPN sent for one side of a single-week game: the team's stat tally and each starter's current stats. */
export type SideTally = {
  scoringPeriod: number;
  clubId: number;
  /** stat id -> the team's total for the week, as it stood on game day. */
  scoreByStat: Record<string, number>;
  /** Each starter's lineup slot id and current raw stats for the week (stat id -> amount). */
  starters: { slotId: number; stats: Record<string, number> }[];
};

/** One stat that changed after the game: how much, and what each unit is worth. */
export type StatChange = { statId: number; change: number; pointsEach: number };

export type GapCheck = { ok: true; correctionCenti: number; changes: StatChange[] } | { ok: false; reason: string };

/** The league's scoring rules from ESPN's season settings; empty when ESPN sent none. */
export function scoringItemsOf(settings: unknown): ScoringItem[] {
  const items = (settings as { scoringSettings?: { scoringItems?: unknown[] } } | null)?.scoringSettings?.scoringItems;
  if (!Array.isArray(items)) return [];
  return items.flatMap((x) => {
    const i = x as { statId?: unknown; points?: unknown; pointsOverrides?: unknown; isReverseItem?: unknown };
    if (typeof i?.statId !== "number") return [];
    const overrides: Record<string, number> = {};
    if (i.pointsOverrides && typeof i.pointsOverrides === "object") {
      for (const [k, v] of Object.entries(i.pointsOverrides)) if (typeof v === "number") overrides[k] = v;
    }
    return [{ statId: i.statId, points: typeof i.points === "number" ? i.points : 0, pointsOverrides: overrides, isReverseItem: i.isReverseItem === true }];
  });
}

/**
 * Whether ESPN's game-day stat tally explains `gapCenti` (the side's score minus what its starters add up to now).
 * Every scoring stat is compared: the team's tally against the starters' current stats. Each one that changed is
 * scored with the league's rule for it. Where a rule scores a lineup slot differently (a sack is worth 1 point only
 * for a D/ST), the slots of the starters who have that stat decide, or every starter's slot when none has it now;
 * if those slots don't agree on one value the change can't be priced and nothing is accepted.
 */
export function explainGap(gapCenti: number, tally: SideTally, items: ScoringItem[]): GapCheck {
  if (gapCenti === 0) return { ok: false, reason: "there is no gap to explain" };
  if (!items.length) return { ok: false, reason: "ESPN sent no scoring settings for this season" };
  if (!tally.starters.length) return { ok: false, reason: "no starters" };
  const rules = new Map<number, ScoringItem[]>();
  for (const i of items) rules.set(i.statId, [...(rules.get(i.statId) ?? []), i]);

  const changes: StatChange[] = [];
  let total = 0;
  for (const [statId, list] of [...rules].sort((a, b) => a[0] - b[0])) {
    const key = String(statId);
    const team = tally.scoreByStat[key] ?? 0;
    const now = tally.starters.reduce((a, s) => a + (s.stats[key] ?? 0), 0);
    const change = team - now;
    if (Math.abs(change) < 1e-9) continue;
    if (list.length !== 1 || list[0]!.isReverseItem) return { ok: false, reason: `stat ${statId} changed and has more than one scoring rule` };
    const rule = list[0]!;
    const holders = tally.starters.filter((s) => (s.stats[key] ?? 0) !== 0);
    const slots = [...new Set((holders.length ? holders : tally.starters).map((s) => s.slotId))];
    const values = [...new Set(slots.map((slot) => rule.pointsOverrides[String(slot)] ?? rule.points))];
    if (values.length !== 1) return { ok: false, reason: `stat ${statId} changed but is worth different points in the starters' slots` };
    const pointsEach = values[0]!;
    if (pointsEach === 0) continue;
    changes.push({ statId, change, pointsEach });
    total += change * pointsEach;
  }
  if (!changes.length) return { ok: false, reason: "ESPN's stat tally for the week matches the starters" };
  const hundredths = total * 100;
  const correctionCenti = Math.round(hundredths);
  if (Math.abs(hundredths - correctionCenti) > 1e-6) return { ok: false, reason: `the stat changes come to ${total}, not a whole number of hundredths` };
  if (correctionCenti !== gapCenti) {
    return { ok: false, reason: `the stat changes come to ${fmt(correctionCenti)}, but the gap is ${fmt(gapCenti)}` };
  }
  return { ok: true, correctionCenti, changes };
}

const fmt = (centi: number) => `${centi < 0 ? "-" : "+"}${(Math.abs(centi) / 100).toFixed(2)}`;
