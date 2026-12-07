/**
 * Visual building blocks for the Stats tabs: ranked meter lists, stacked share bars, leader cards and a season
 * strip. Server components; every value is passed in already computed from verified data, so these only draw.
 */
import type { ReactNode } from "react";

export type RankRow = {
  key: string;
  who: ReactNode;
  /** The number the bar is drawn from (any unit). */
  value: number;
  /** The text shown for the value. */
  text: ReactNode;
  /** Small text under the value. */
  sub?: ReactNode;
  /** Small chips after the name (extra facts). */
  facts?: ReactNode;
  /** Colour the value green/red. */
  tone?: "w" | "l";
};

/**
 * A ranked list where each row carries a meter. `diverge` draws bars left (negative) or right (positive) of a
 * centre line, for numbers like luck or points against projection. `me` highlights one row (one team picked).
 */
export function RankList({ rows, label, diverge, me, numbered = true, min, max }: { rows: RankRow[]; label: string; diverge?: boolean; me?: string; numbered?: boolean; min?: number; max?: number }) {
  if (!rows.length) return null;
  const hi = max ?? Math.max(...rows.map((r) => (diverge ? Math.abs(r.value) : r.value)), 0);
  const lo = diverge ? 0 : (min ?? 0);
  const span = hi - lo || 1;
  return (
    <ol className={`rank-list${diverge ? " diverge" : ""}${numbered ? "" : " plain"}`} aria-label={label}>
      {rows.map((r, i) => {
        const w = diverge ? Math.min(50, (Math.abs(r.value) / span) * 50) : Math.max(0, Math.min(100, ((r.value - lo) / span) * 100));
        const style = (diverge ? { "--w": `${w}%`, "--x": r.value < 0 ? `${50 - w}%` : "50%" } : { "--w": `${w}%` }) as unknown as React.CSSProperties;
        return (
          <li key={r.key} className={r.key === me ? "me" : undefined}>
            {numbered && <span className="rl-n">{i + 1}</span>}
            <span className="rl-who">
              {r.who}
              {r.facts && <span className="rl-facts">{r.facts}</span>}
            </span>
            <span className={`rl-bar${r.value < 0 ? " neg" : ""}`} aria-hidden style={style}><i /></span>
            <span className="rl-val">
              <b className={r.tone}>{r.text}</b>
              {r.sub && <small>{r.sub}</small>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** One small labelled fact, for the `facts` slot of a RankList row. */
export function Fact({ k, children, tone }: { k?: string; children: ReactNode; tone?: "w" | "l" }) {
  return (
    <span className="fact">
      {k && <span>{k}</span>}
      <b className={tone}>{children}</b>
    </span>
  );
}

/** Stacked horizontal bars: each row splits 100% across the same parts, with one legend on top. */
export function ShareBars({ parts, rows, label, me }: { parts: { key: string; label: string; color: string }[]; rows: { key: string; who: ReactNode; shares: Record<string, number>; total: ReactNode }[]; label: string; me?: string }) {
  return (
    <figure className="share" aria-label={label}>
      <figcaption className="share-key">
        {parts.map((p) => (
          <span key={p.key}><i style={{ background: p.color }} />{p.label}</span>
        ))}
      </figcaption>
      <ol>
        {rows.map((r) => {
          const tot = parts.reduce((a, p) => a + (r.shares[p.key] ?? 0), 0) || 1;
          return (
            <li key={r.key} className={r.key === me ? "me" : undefined}>
              <span className="share-who">{r.who}</span>
              <span className="share-bar" role="img" aria-label={parts.map((p) => `${p.label} ${Math.round(((r.shares[p.key] ?? 0) / tot) * 100)}%`).join(", ")}>
                {parts.map((p) => {
                  const pc = ((r.shares[p.key] ?? 0) / tot) * 100;
                  return pc > 0 ? (
                    <i key={p.key} style={{ width: `${pc}%`, background: p.color }} title={`${p.label} ${Math.round(pc)}%`}>
                      {pc >= 9 ? `${Math.round(pc)}%` : ""}
                    </i>
                  ) : null;
                })}
              </span>
              <span className="share-tot">{r.total}</span>
            </li>
          );
        })}
      </ol>
    </figure>
  );
}

/** Feature cards for the top few: a big value, who, and a line of detail. */
export function LeaderCards({ cards }: { cards: { key: string; kicker: string; title: ReactNode; value: ReactNode; sub?: ReactNode; hi?: boolean }[] }) {
  if (!cards.length) return null;
  return (
    <div className="lead-cards">
      {cards.map((c) => (
        <div key={c.key} className={`lead-card${c.hi ? " hi" : ""}`}>
          <small>{c.kicker}</small>
          <div className="lc-title">{c.title}</div>
          <div className="lc-val">{c.value}</div>
          {c.sub && <div className="lc-sub">{c.sub}</div>}
        </div>
      ))}
    </div>
  );
}

/** Seasons side by side as columns: bar height from `value`, numbers under each. */
export function SeasonStrip({ items, label }: { items: { key: string; year: ReactNode; value: number | null; text: ReactNode; lines: ReactNode[]; me?: number | null; meText?: ReactNode; on?: boolean }[]; label: string }) {
  const vals = items.flatMap((i) => [i.value, i.me ?? null]).filter((v): v is number => v != null);
  if (!vals.length) return null;
  const hi = Math.max(...vals), lo = Math.min(...vals) * 0.9;
  const h = (v: number) => `${Math.max(6, ((v - lo) / (hi - lo || 1)) * 100)}%`;
  return (
    <ol className="sstrip" aria-label={label}>
      {items.map((i) => (
        <li key={i.key} className={i.on ? "on" : undefined}>
          <div className="ss-col" aria-hidden>
            {i.value != null && <i style={{ height: h(i.value) }} />}
            {i.me != null && <i className="me" style={{ height: h(i.me) }} />}
          </div>
          <b className="ss-yr">{i.year}</b>
          <span className="ss-val">{i.text}</span>
          {i.meText != null && <span className="ss-me">{i.meText}</span>}
          {i.lines.map((l, k) => <small key={k}>{l}</small>)}
        </li>
      ))}
    </ol>
  );
}
