/** Shared server-rendered building blocks (see ui-designs/design-system.html). */
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import type { Game } from "@/lib/analytics/types";
import type { League } from "@/lib/site/model";
import { pts } from "@/lib/site/format";

export function PageHead({ kicker, title, lede, crumbs, children }: { kicker?: ReactNode; title: ReactNode; lede?: ReactNode; crumbs?: { href: string; label: string }[]; children?: ReactNode }) {
  return (
    <header className="pagehead">
      {crumbs && (
        <nav className="crumbs" aria-label="Breadcrumb">
          {crumbs.map((c, i) => (
            <span key={c.href}>
              {i > 0 && " / "}
              <Link href={c.href}>{c.label}</Link>
            </span>
          ))}
        </nav>
      )}
      {kicker && <p className="kicker">{kicker}</p>}
      <h1>{title}</h1>
      {lede && <p className="lede">{lede}</p>}
      {children}
    </header>
  );
}

export function Sec({ id, title, more, note, children, className }: { id?: string; title: ReactNode; more?: { href: string; label: string }; note?: ReactNode; children: ReactNode; className?: string }) {
  const hid = id ? `${id}-h` : undefined;
  return (
    <section className={className ? `sec ${className}` : "sec"} id={id} aria-labelledby={hid}>
      <div className="sec-head">
        <h2 id={hid}>{title}</h2>
        {more && (
          <Link className="more" href={more.href}>
            {more.label}
          </Link>
        )}
        {note && <p>{note}</p>}
      </div>
      {children}
    </section>
  );
}

export function Tiles({ children }: { children: ReactNode }) {
  return <div className="tiles">{children}</div>;
}

export function Tile({ label, value, sub, hi, variant, href }: { label: string; value: ReactNode; sub?: ReactNode; hi?: boolean; variant?: "m" | "s"; href?: string }) {
  const body = (
    <>
      <div className="lbl">{label}</div>
      <div className={variant ? `val ${variant}` : "val"}>{value}</div>
      {sub && <div className="sub">{sub}</div>}
    </>
  );
  const cls = hi ? "tile hi" : "tile";
  return href ? (
    <Link className={cls} href={href}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

export function Notice({ label, children, sample }: { label?: string; children: ReactNode; sample?: boolean }) {
  return (
    <p className={sample ? "notice sample" : "notice"}>
      {label && <b>{label}</b>}
      <span>{children}</span>
    </p>
  );
}

export function EmptyState({ title, children, tone }: { title: string; children?: ReactNode; tone?: "err" | "warn" }) {
  return (
    <div className={tone ? `state ${tone}` : "state"} role={tone === "err" ? "alert" : undefined}>
      <div className="ico" aria-hidden />
      <h3>{title}</h3>
      {children && <p>{children}</p>}
    </div>
  );
}

export function Chip({ L, ownerId, size = 32 }: { L: League; ownerId: number | null | undefined; size?: number }) {
  return (
    <i className="chip" aria-hidden style={{ "--c": L.ownerColor(ownerId), "--s": `${size}px` } as CSSProperties}>
      {L.ownerInitials(ownerId)}
    </i>
  );
}

/** A team in one season: chip, team name, owner. Links to the owner page. */
export function TeamWho({ L, season, clubId, sub, link = true, size }: { L: League; season: number; clubId: number | null | undefined; sub?: ReactNode; link?: boolean; size?: number }) {
  const t = L.team(season, clubId);
  if (!t) return <span className="muted">—</span>;
  const inner = (
    <>
      <Chip L={L} ownerId={t.ownerId} size={size} />
      <span>
        <b>{t.name}</b>
        <small>{sub ?? t.ownerName ?? ""}</small>
      </span>
    </>
  );
  return link && t.ownerId != null ? (
    <Link className="who" href={`/owners/${t.ownerId}`}>
      {inner}
    </Link>
  ) : (
    <span className="who">{inner}</span>
  );
}

/** An owner (not tied to a season): chip, name, a line under it. */
export function OwnerWho({ L, ownerId, sub, link = true, size }: { L: League; ownerId: number; sub?: ReactNode; link?: boolean; size?: number }) {
  const o = L.owner(ownerId);
  const inner = (
    <>
      <Chip L={L} ownerId={ownerId} size={size} />
      <span>
        <b>{o?.name ?? "Unknown owner"}</b>
        {sub && <small>{sub}</small>}
      </span>
    </>
  );
  return link ? (
    <Link className="who" href={`/owners/${ownerId}`}>
      {inner}
    </Link>
  ) : (
    <span className="who">{inner}</span>
  );
}

/** One game: both sides, scores, and a footer. The winner's score is bold; incomplete lineups are marked. */
export function Matchup({ L, g, foot, first, compact, topLine }: { L: League; g: Game; foot?: ReactNode; first?: number; compact?: boolean; topLine?: (clubId: number) => ReactNode }) {
  const sides: [number, number, boolean | null, "home" | "away"][] = [
    [g.homeClubId, g.homePointsCenti, g.homeLineupComplete, "home"],
    [g.awayClubId!, g.awayPointsCenti, g.awayLineupComplete, "away"],
  ];
  if (first !== undefined && first === g.awayClubId) sides.reverse();
  const decided = g.winner === "home" || g.winner === "away";
  return (
    <article className={compact ? "mu compact" : "mu"}>
      {sides.map(([club, score, complete, side]) => (
        <div key={side} className={`side ${decided ? (g.winner === side ? "won" : "lost") : ""}`}>
          <div>
            <TeamWho L={L} season={g.season} clubId={club} size={compact ? 28 : 32} />
            {complete === false ? <div className="top"><span className="inc">Lineup incomplete</span></div> : topLine?.(club)}
          </div>
          <div className="sc">
            {g.winner === "undecided" ? "—" : pts(score)}
            {g.decidedByTiebreak && g.winner === side && <span className="sr"> (won on tiebreak)</span>}
          </div>
        </div>
      ))}
      {foot && <div className="foot">{foot}</div>}
    </article>
  );
}

/** A small trend line (values 0..1), drawn at a fixed size. */
export function Spark({ values, label }: { values: number[]; label: string }) {
  if (values.length < 2) return <span className="muted">—</span>;
  const W = 96, H = 26, pad = 3;
  const x = (i: number) => pad + (i * (W - pad * 2)) / (values.length - 1);
  const y = (v: number) => H - pad - v * (H - pad * 2);
  const d = values.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(" ");
  const last = values[values.length - 1]!;
  return (
    <svg className="spark" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      <line x1={pad} x2={W - pad} y1={H - pad} y2={H - pad} stroke="var(--line)" />
      <path d={d} />
      <circle cx={x(values.length - 1)} cy={y(last)} r="2.5" fill="var(--gold)" />
    </svg>
  );
}

/** A labelled line chart for a few series over integer x (weeks or seasons). Server-rendered SVG. */
export function LineChart({ series, xLabels, yFormat, height = 240, label, highlight }: { series: { name: string; values: (number | null)[] }[]; xLabels: string[]; yFormat: (v: number) => string; height?: number; label: string; highlight?: string }) {
  const W = 720, H = height, L = 56, R = 120, T = 12, B = 28;
  const all = series.flatMap((s) => s.values.filter((v): v is number => v !== null));
  if (!all.length) return null;
  let min = Math.min(...all), max = Math.max(...all);
  if (min === max) { min -= 1; max += 1; }
  const span = max - min;
  min -= span * 0.08; max += span * 0.08;
  const n = xLabels.length;
  const x = (i: number) => L + (n <= 1 ? 0 : (i * (W - L - R)) / (n - 1));
  const y = (v: number) => T + (1 - (v - min) / (max - min)) * (H - T - B);
  const ticks = Array.from({ length: 5 }, (_, i) => min + ((max - min) * i) / 4);
  const every = Math.ceil(n / 10);
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} preserveAspectRatio="xMidYMid meet">
      {ticks.map((t) => (
        <g key={t}>
          <line className="grid-line" x1={L} x2={W - R} y1={y(t)} y2={y(t)} />
          <text x={L - 8} y={y(t) + 4} textAnchor="end">{yFormat(t)}</text>
        </g>
      ))}
      {xLabels.map((lab, i) => (i % every === 0 || i === n - 1 ? <text key={lab} x={x(i)} y={H - 8} textAnchor="middle">{lab}</text> : null))}
      {series.map((s) => {
        const pts2 = s.values.map((v, i) => (v === null ? null : ([x(i), y(v)] as const)));
        let d = "";
        pts2.forEach((p, i) => { if (p) d += `${d && pts2[i - 1] ? "L" : "M"}${p[0].toFixed(1)} ${p[1].toFixed(1)} `; });
        const lastI = pts2.map((p, i) => (p ? i : -1)).filter((i) => i >= 0).pop();
        const quiet = highlight !== undefined && s.name !== highlight;
        return (
          <g key={s.name}>
            <path className={quiet ? "series quiet" : "series"} d={d} />
            {lastI !== undefined && !quiet && (
              <>
                <circle className="dot" cx={pts2[lastI]![0]} cy={pts2[lastI]![1]} r="3.5" />
                <text x={pts2[lastI]![0] + 8} y={pts2[lastI]![1] + 4} style={{ fill: "var(--paper)" }}>{s.name.length > 14 ? `${s.name.slice(0, 13)}…` : s.name}</text>
              </>
            )}
          </g>
        );
      })}
    </svg>
  );
}

/** Horizontal bars with the value in its own column (so the longest bar can't push it off). */
export function Bars({ rows, format, max }: { rows: { key: string; label: ReactNode; value: number }[]; format: (v: number) => string; max?: number }) {
  const top = max ?? Math.max(1, ...rows.map((r) => Math.abs(r.value)));
  return (
    <div className="stack" style={{ gap: 8 }}>
      {rows.map((r) => (
        <div key={r.key} style={{ display: "grid", gridTemplateColumns: "minmax(0,1.2fr) minmax(0,2fr) auto", gap: 12, alignItems: "center" }}>
          <div style={{ minWidth: 0 }}>{r.label}</div>
          <div className="bar"><i style={{ width: `${Math.max(1, (Math.abs(r.value) / top) * 100)}%` }} /></div>
          <span className="num" style={{ fontSize: 14 }}>{format(r.value)}</span>
        </div>
      ))}
    </div>
  );
}

/** A proven clinched / eliminated tag (see src/lib/analytics/clinch.ts). Words, not just colour. */
export function ClinchTag({ label }: { label: { text: string; tone: "ok" | "bad" } | null }) {
  if (!label) return null;
  return <span className={`tag ${label.tone}`} title="Proven for every possible result of the remaining games" style={{ marginTop: 4 }}>{label.text}</span>;
}
