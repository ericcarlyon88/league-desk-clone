"use client";
/**
 * <TrophyCase>: the league trophy between the East and West division trophies, every winner on a nameplate.
 * Tap a plate (or a row of the honour roll) to see that title. ?set=east&year=2019 opens one directly.
 */
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

export type CaseWinner = { year: number; owner: string; ownerId: number | null; team: string; logo?: string; record: string; seed: number | null; final: string; titleNo: number; champion: boolean };
export type CaseSet = { key: string; name: string; svg: string; list: CaseWinner[] };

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
                {label(s.key)}
              </button>
            ))}
          </div>
          <div className="tbl">
            <table style={{ "--tmin": "420px" } as React.CSSProperties}>
              <thead><tr><th>Year</th><th>Owner</th><th>Team</th><th className="num">{cur.set === "league" ? "Final" : "Record"}</th></tr></thead>
              <tbody>
                {S &&
                  [...S.list.keys()].reverse().map((i) => {
                    const w = S.list[i]!;
                    const go = () => setCur({ set: S.key, i });
                    return (
                      <tr
                        key={w.year}
                        className={i === cur.i ? "tc-on" : undefined}
                        tabIndex={0}
                        onClick={go}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            go();
                          }
                        }}
                      >
                        <td className="num">{w.year}</td>
                        <td>{w.owner}</td>
                        <td><span className="tc-team">{w.logo && <img src={w.logo} width={24} height={24} alt="" loading="lazy" />}{w.team}</span></td>
                        <td className="num">{S.key === "league" ? w.final : w.record}</td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </>
  );
}
