/**
 * Fantasy points are stored and summed as integer hundredths ("centipoints") so totals are exact.
 * ESPN sends floats such as 145.76000000000002; `toCenti` rounds them to the hundredth ESPN displays.
 */
export function toCenti(points: number): number {
  if (!Number.isFinite(points)) throw new Error(`Not a number of points: ${points}`);
  // Round half away from zero on the decimal string, avoiding float drift like 1.005 * 100 = 100.49999.
  const sign = points < 0 ? -1 : 1;
  const [whole = "0", frac = ""] = Math.abs(points).toFixed(6).split(".");
  const hundredths = Number(whole) * 100 + Number(frac.slice(0, 2).padEnd(2, "0"));
  const roundUp = Number(frac[2] ?? "0") >= 5 ? 1 : 0;
  return sign * (hundredths + roundUp);
}

/** Display form, always two decimals: 14575 → "145.75". */
export function formatCenti(centi: number): string {
  const sign = centi < 0 ? "-" : "";
  const abs = Math.abs(centi);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

/** Thousandths (expected wins, luck) with two decimals: 1500 → "1.50", -250 → "-0.25". */
export function formatMilli(milli: number, signed = false): string {
  const v = Math.round(milli / 10); // hundredths
  const s = formatCenti(v);
  return signed && v > 0 ? `+${s}` : s;
}

/** A record like 9-4 or 9-4-1. */
export function formatRecord(w: number, l: number, t: number): string {
  return t ? `${w}-${l}-${t}` : `${w}-${l}`;
}
