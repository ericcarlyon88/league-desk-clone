/** The NFL season being played: this calendar year from August on, last year's before that (January playoffs). */
export function currentSeason(now = new Date()): number {
  return now.getMonth() >= 7 ? now.getFullYear() : now.getFullYear() - 1;
}
