/** Display formats for the site. Points are integer hundredths everywhere; these only format, never recompute. */
import { formatCenti } from "@/lib/points";

/** 186742 → "1,867.42". */
export function pts(centi: number): string {
  const s = formatCenti(centi);
  const [whole, frac] = s.replace("-", "").split(".");
  const grouped = whole!.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${centi < 0 ? "−" : ""}${grouped}.${frac}`;
}

/** Signed margin: "+12.40" / "−3.10". */
export const signedPts = (centi: number) => (centi > 0 ? `+${pts(centi)}` : centi < 0 ? pts(centi) : "0.00");

export const record = (w: number, l: number, t = 0) => (t ? `${w}-${l}-${t}` : `${w}-${l}`);

/** Win percentage with ties as half: ".585". */
export function winPct(w: number, l: number, t = 0): string {
  const g = w + l + t;
  if (!g) return "—";
  const p = (w + t / 2) / g;
  return p >= 1 ? "1.000" : `.${String(Math.round(p * 1000)).padStart(3, "0")}`;
}

export function ordinal(n: number): string {
  const s = n % 100 >= 11 && n % 100 <= 13 ? "th" : n % 10 === 1 ? "st" : n % 10 === 2 ? "nd" : n % 10 === 3 ? "rd" : "th";
  return `${n}${s}`;
}

/** Probability (0..1) as a whole percentage; never shows 0 or 100 for something that isn't certain. */
export function pct(p: number, certain?: boolean): string {
  if (certain) return p >= 0.5 ? "100%" : "0%";
  if (p >= 0.995) return ">99%";
  if (p > 0 && p < 0.005) return "<1%";
  return `${Math.round(p * 100)}%`;
}

/** Thousandths (expected wins, luck) to two decimals, optionally signed. */
export function milli(m: number, signed = false): string {
  const v = (m / 1000).toFixed(2);
  if (!signed) return v;
  return m > 0 ? `+${v}` : m < 0 ? `−${v.slice(1)}` : "0.00";
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

export function dateLabel(d: Date | string | null | undefined, tz = "America/Chicago"): string {
  if (!d) return "";
  return new Date(d).toLocaleDateString("en-US", { timeZone: tz, weekday: "short", month: "short", day: "numeric", year: "numeric" });
}

export function dateTimeLabel(d: Date | string | null | undefined, tz = "America/Chicago"): string {
  if (!d) return "";
  return new Date(d).toLocaleString("en-US", { timeZone: tz, month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
}

export function slugify(s: string): string {
  return s.toLowerCase().normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/[\s_]+/g, "-").replace(/-+/g, "-").slice(0, 60) || "article";
}
