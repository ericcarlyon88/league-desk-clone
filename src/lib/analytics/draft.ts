/**
 * Draft value: the regular-season points each pick scored in the drafting club's starting lineup.
 * Only computed where every one of that club's weeks has complete player data; otherwise the pick's value is null
 * (unknown), never a partial total shown as if complete.
 */
export type Pick = { overallPick: number; round: number; clubId: number; playerId: number };
export type StartLine = { scoringPeriod: number; clubId: number; playerId: number; started: boolean; pointsCenti: number };

export type PickValue = Pick & {
  /** Started regular-season points for the drafting club; null when that club has incomplete weeks. */
  startedPointsCenti: number | null;
  /** Rank by startedPointsCenti among picks with a value (1 = best). */
  valueRank: number | null;
  /** Draft position minus value rank: positive = gave more than the slot implied (a steal). */
  surplus: number | null;
};

export function draftValue(picks: Pick[], lines: StartLine[], regularWeeks: number, incompleteClubs: Set<number>): PickValue[] {
  const pts = new Map<string, number>();
  for (const l of lines) {
    if (!l.started || l.scoringPeriod > regularWeeks) continue;
    const key = `${l.clubId}:${l.playerId}`;
    pts.set(key, (pts.get(key) ?? 0) + l.pointsCenti);
  }
  const valued = picks.map((p) => ({
    ...p,
    startedPointsCenti: incompleteClubs.has(p.clubId) ? null : (pts.get(`${p.clubId}:${p.playerId}`) ?? 0),
    valueRank: null as number | null,
    surplus: null as number | null,
  }));
  const ranked = valued.filter((v) => v.startedPointsCenti !== null).sort((a, b) => b.startedPointsCenti! - a.startedPointsCenti! || a.overallPick - b.overallPick);
  ranked.forEach((v, i) => {
    v.valueRank = i + 1;
    v.surplus = v.overallPick - v.valueRank;
  });
  return valued;
}
