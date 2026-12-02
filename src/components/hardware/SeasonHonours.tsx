"use client";
/** <SeasonHonours>: one season at a time: Season MVP, Manager of the Year, the All-League First and Second Teams. */
import Link from "next/link";
import { useEffect, useState } from "react";
import type { HonourRow, HonoursYearView } from "@/lib/hardware/honours-view";

const f2 = (n: number) => n.toFixed(2);

function Team({ title, rows }: { title: string; rows: HonourRow[] }) {
  return (
    <div>
      <h4>{title}</h4>
      <div className="hn-team">
        {rows.map((p) => (
          <div key={p.slot + p.playerId} className={p.slot === "FLEX" ? "row flex" : "row"}>
            <span className="pos">{p.slot}</span>
            <span>
              <Link className="pl" href={`/players/${p.playerId}`}>{p.name}</Link>
              <span className="by">{p.slot === "FLEX" ? `${p.pos} · ${p.flexWeeks} FLEX starts · ` : ""}{p.owner}</span>
            </span>
            <span className="pt">{f2(p.pts)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function SeasonHonours({ years }: { years: HonoursYearView[] }) {
  const [year, setYear] = useState(years[0]?.year);
  useEffect(() => {
    const y = Number(new URLSearchParams(window.location.search).get("year"));
    if (years.some((x) => x.year === y)) setYear(y);
  }, [years]);
  const t = years.find((x) => x.year === year);
  if (!t) return null;
  return (
    <div className="honours">
      {years.length > 1 && (
      <div className="hn-years" role="group" aria-label="Season">
        {years.map((x) => (
          <button key={x.year} type="button" aria-pressed={x.year === year} onClick={() => setYear(x.year)}>
            {x.year}
            {x.final ? "" : " so far"}
          </button>
        ))}
      </div>
      )}
      {years.length > 1 && (
      <label className="hn-pick field">
        <span>Season</span>
        <select value={year} onChange={(e) => setYear(Number(e.target.value))}>
          {years.map((x) => (
            <option key={x.year} value={x.year}>
              {x.year}
              {x.final ? "" : " so far"}
            </option>
          ))}
        </select>
      </label>
      )}
      {!t.final && (
        <p className="hn-note hn-live">
          <b>{t.year} so far, through week {t.through}.</b> The races as they stand, not awards: the honours are given when the regular season is verified.
        </p>
      )}
      <div className="hn-body">
        <div>
          {t.mvp ? (
            <div className="hn-big">
              <div className="k">{t.year} Season MVP{t.final ? "" : " race"}</div>
              <Link className="v" href={`/players/${t.mvp.playerId}`}>{t.mvp.name}</Link>
              <div className="o">{t.mvp.pos} · +{f2(t.mvp.wa)} wins added · turned {t.mvp.swing} {t.mvp.swing === 1 ? "loss" : "losses"} into wins</div>
              <div className="o">{f2(t.mvp.pts)} pts in {t.mvp.weeks} starts</div>
              <div className="o">Started by {t.mvp.ownerId != null ? <Link href={`/owners/${t.mvp.ownerId}`}><b>{t.mvp.owner}</b></Link> : <b>{t.mvp.owner}</b>}, {t.mvp.team}</div>
              {t.runners.length > 0 && <div className="o">Next: {t.runners.map((r) => `${r.name} (+${f2(r.wa)})`).join(", ")}</div>}
            </div>
          ) : (
            <div className="hn-big"><div className="k">{t.year} Season MVP</div><div className="o">No lineup data for this season.</div></div>
          )}
          {t.moty && (
            <div className="hn-big">
              <div className="k">{t.year} Manager of the Year{t.final ? "" : " race"}</div>
              {t.moty.ownerId != null ? <Link className="v" href={`/owners/${t.moty.ownerId}`}>{t.moty.owner}</Link> : <div className="v">{t.moty.owner}</div>}
              <div className="o">{t.moty.team} · {t.moty.rec} · {f2(t.moty.pf)} pts</div>
              <div className="o">Ranks: record #{t.moty.ranks[0]}, points #{t.moty.ranks[1]}, all-play #{t.moty.ranks[2]}</div>
            </div>
          )}
        </div>
        <div>
          {t.first.length > 0 && (
            <div className="hn-teams">
              <Team title={`${t.year} First Team${t.final ? "" : " so far"}`} rows={t.first} />
              <Team title={`${t.year} Second Team${t.final ? "" : " so far"}`} rows={t.second} />
            </div>
          )}
          {t.first.length > 0 && !t.flexAvailable && <p className="hn-note">FLEX picks start in 2018: ESPN&rsquo;s records before then list starters without their lineup slot.</p>}
          {t.flexAvailable && t.flexLeaders.length > 0 && (
            <p className="hn-note"><b>FLEX value:</b> best points per FLEX start (3+ starts): {t.flexLeaders.map((x) => `${x.name} ${f2(x.avg)} (${x.starts})`).join(", ")}.</p>
          )}
          {t.dst && (
            <p className="hn-note">
              <b>Most valuable defence:</b> {t.dst.name}, +{f2(t.dst.wa)} wins added for {t.dst.owner} (turned {t.dst.swing} {t.dst.swing === 1 ? "loss" : "losses"} into wins). Defences and kickers aren&rsquo;t eligible for MVP.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
