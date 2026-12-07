"use client";
/**
 * <TrophyCase>: the league trophy between the East and West division trophies, every winner on a nameplate.
 * Tap a plate (or a row of the honour roll) to see that title. ?set=east&year=2019 opens one directly.
 */
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

export type CaseWinner = { year: number; owner: string; ownerId: number | null; team: string; logo?: string; record: string; seed: number | null; final: string; titleNo: number; champion: boolean };
/** label: the division's own name for its tab, when the league doesn't call it East or West. */
export type CaseSet = { key: string; name: string; svg: string; list: CaseWinner[]; label?: string };

const label = (key: string) => (key === "league" ? "League" : key === "east" ? "East" : "West");

export function TrophyCase({ sets }: { sets: CaseSet[] }) {
  const [cur, setCur] = useState({ set: "league", i: (sets.find((s) => s.key === "league")?.list.length ?? 1) - 1 });
  const stage = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const set = sets.find((s) => s.key === q.get("set"));
    const i = set ? set.list.findIndex((w) => w.year === Number(q.get("year"))) : -1;
    if (set && i >= 0) setCur({ set: set.key, i });
  }, [sets]);
  useEffect(() => {
    stage.current?.querySelectorAll<SVGGElement>(".plate").forEach((p) => p.classList.toggle("on", p.closest<HTMLElement>(".tc-t")?.dataset.set === cur.set && p.dataset.i === String(cur.i)));
  }, [cur]);
  const pick = (target: EventTarget | null) => {
    const p = (target as Element | null)?.closest<SVGGElement>(".plate[data-i]");
    const set = p?.closest<HTMLElement>(".tc-t")?.dataset.set;
    if (p && set) setCur({ set, i: Number(p.dataset.i) });
  };
  const S = sets.find((s) => s.key === cur.set);
  const c = S?.list[cur.i];
  const order = ["east", "league", "west"].map((k) => sets.find((s) => s.key === k)).filter((s): s is CaseSet => !!s);

  return (
    <>
      <div
        className="tc-case"
        ref={stage}
        onClick={(e) => pick(e.target)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            const p = (e.target as Element).closest(".plate[data-i]");
            if (!p) return;
            e.preventDefault();
            pick(e.target);
          }
        }}
      >
        {order.map((s) => (
          <figure key={s.key} className={`tc-t tc-${s.key}`} data-set={s.key}>
            <div dangerouslySetInnerHTML={{ __html: s.svg }} />
            <figcaption>{s.name}</figcaption>
          </figure>
        ))}
      </div>
      <div className="tc-below">
        <section className="tc-detail" aria-live="polite">
          {S && c ? (
            <>
              <div className="kd">{S.name}</div>
              <div className="yr">{c.year}</div>
              <div className="tm">{c.team}</div>
              <div className="ow">
                {c.ownerId != null ? <Link href={`/owners/${c.ownerId}`}>{c.owner}</Link> : c.owner}
                {S.key === "league" ? (c.titleNo > 1 ? ` · league title no. ${c.titleNo}` : " · first league title") : ` · division title no. ${c.titleNo}`}
              </div>
              <div className="facts">
                <div><b>{c.record || "—"}</b><span>Record</span></div>
                <div><b>{c.seed ? `#${c.seed}` : "—"}</b><span>Seed</span></div>
                {S.key === "league" ? (
                  <div className="wide"><b>{c.final || "—"}</b><span>Final</span></div>
                ) : (
                  <div className="wide"><b>{c.champion ? "Yes" : "No"}</b><span>League title that year</span></div>
                )}
              </div>
              <p className="tnote"><Link href={`/seasons/${c.year}`}>The {c.year} season</Link></p>
            </>
          ) : (
            <p className="muted">Tap a nameplate.</p>
          )}
        </section>
        <section>
          <h3 className="subhead">Honour roll</h3>
          <div className="seg" style={{ marginBottom: 10 }} role="group" aria-label="Trophy">
            {sets.map((s) => (
              <button key={s.key} type="button" aria-pressed={s.key === cur.set} onClick={() => setCur({ set: s.key, i: s.list.length - 1 })}>
                {s.label ?? label(s.key)}
              </button>
            ))}
          </div>
          {S && S.list.length > 0 && <TitleCounts list={S.list} />}
          <ol className="hroll" aria-label={`${S?.name ?? "Trophy"} winners, newest first`}>
            {S &&
              [...S.list.keys()].reverse().map((i) => {
                const w = S.list[i]!;
                const latest = i === S.list.length - 1;
                return (
                  <li key={w.year}>
                    <button type="button" className={`hroll-row${i === cur.i ? " on" : ""}${latest ? " latest" : ""}`} aria-pressed={i === cur.i} onClick={() => setCur({ set: S.key, i })}>
                      <span className="hroll-yr">{w.year}</span>
                      <span className="hroll-logo">{w.logo ? <img src={w.logo} width={40} height={40} alt="" loading="lazy" /> : <i aria-hidden />}</span>
                      <span className="hroll-who">
                        <b>{w.team}</b>
                        <small>
                          {w.owner}
                          <span className={`hroll-no${w.titleNo >= 5 ? " t5" : w.titleNo >= 3 ? " t3" : ""}`}>{ordinal(w.titleNo)} title</span>
                        </small>
                      </span>
                      <span className="hroll-res">
                        {S.key === "league" ? <b>{w.final || "—"}</b> : <b>{w.record || "—"}</b>}
                        <small>
                          {S.key === "league" ? `${w.record}${w.seed ? ` · #${w.seed} seed` : ""}` : w.champion ? "League champion too" : w.seed ? `#${w.seed} seed` : ""}
                        </small>
                      </span>
                    </button>
                  </li>
                );
              })}
          </ol>
        </section>
      </div>
    </>
  );
}

const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;

/** Owners by titles won on this trophy, most first: a one-line leaderboard above the roll. */
function TitleCounts({ list }: { list: CaseWinner[] }) {
  const by = new Map<string, { owner: string; ownerId: number | null; n: number; last: number }>();
  for (const w of list) {
    const k = w.ownerId != null ? `o${w.ownerId}` : `n${w.owner}`;
    const x = by.get(k) ?? { owner: w.owner, ownerId: w.ownerId, n: 0, last: 0 };
    x.n += 1;
    x.last = Math.max(x.last, w.year);
    by.set(k, x);
  }
  const rows = [...by.values()].sort((a, b) => b.n - a.n || b.last - a.last);
  return (
    <ul className="hroll-counts" aria-label="Titles by owner">
      {rows.map((r) => (
        <li key={`${r.ownerId ?? r.owner}`} className={r.n >= 5 ? "t5" : r.n >= 3 ? "t3" : undefined}>
          {r.ownerId != null ? <Link href={`/owners/${r.ownerId}`}>{r.owner}</Link> : r.owner}
          <b>{r.n}</b>
        </li>
      ))}
    </ul>
  );
}
