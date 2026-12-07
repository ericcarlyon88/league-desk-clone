"use client";
import { useMemo, useState } from "react";
import { COLORWAYS, TOP_STYLES, type BannerColors, type TopStyle } from "@/components/hardware/banner-colors";
import { renderBanner } from "@/components/hardware/division-banner";

const SETS = [...new Set(COLORWAYS.map((c) => c.set))];
const SAMPLE = [
  { titleNo: 1, year: 2025, priorYears: [] as number[] },
  { titleNo: 3, year: 2024, priorYears: [2019, 2021] },
  { titleNo: 5, year: 2025, priorYears: [2016, 2018, 2020, 2022] },
];

/**
 * Division banner colours (Eric, Dec 6, 2026): East and West each pick from every colourway (mix and match), plus the
 * 5+ title look. Live preview of 1, 3 and 5+ titles per division; the form posts to saveBannerColorsAction.
 */
export function BannerColorsPicker({ initial, league, disabled, names = { east: "East", west: "West" } }: { initial: BannerColors; league: string; disabled: boolean; names?: { east: string; west: string } }) {
  const nameOf = (d: "East" | "West") => (d === "East" ? names.east : names.west);
  const [c, setC] = useState<BannerColors>(initial);
  const preview = useMemo(
    () =>
      (["East", "West"] as const).flatMap((division) =>
        SAMPLE.map((s, i) => ({
          key: `${division}-${i}`,
          label: `${nameOf(division)} · ${s.titleNo === 5 ? "5+" : s.titleNo} title${s.titleNo > 1 ? "s" : ""}`,
          svg: renderBanner(
            { kind: "division", division, ...(nameOf(division) !== division ? { divisionLabel: nameOf(division) } : {}), league, year: s.year, team: "Sample Team", owner: "Owner", record: "10-4", titleNo: s.titleNo, priorYears: s.priorYears, colors: c },
            { uid: `bcp-${division}-${i}`, motion: false, width: 120 },
          ),
        })),
      ),
    [c, league, names.east, names.west],
  );
  const pick = (side: "east" | "west") => (
    <label className="stack" style={{ gap: 4 }}>
      <span style={{ font: "700 15px/1 var(--display)", textTransform: "uppercase" }}>{names[side]}</span>
      <select name={side} value={c[side]} onChange={(e) => setC({ ...c, [side]: e.target.value })} aria-label={`${names[side]} colour`}>
        {SETS.map((set) => (
          <optgroup key={set} label={`Set ${set}`}>
            {COLORWAYS.filter((w) => w.set === set).map((w) => (
              <option key={w.key} value={w.key}>{w.set} · {w.label}</option>
            ))}
          </optgroup>
        ))}
      </select>
    </label>
  );
  return (
    <fieldset disabled={disabled} style={{ border: 0, padding: 0, margin: 0 }}>
      <legend className="sr">Division banner colours</legend>
      <div className="stack">
        <div style={{ display: "flex", flexWrap: "wrap", gap: 16, alignItems: "end" }}>
          {pick("east")}
          {pick("west")}
          <label className="stack" style={{ gap: 4 }}>
            <span style={{ font: "700 15px/1 var(--display)", textTransform: "uppercase" }}>Quick pick a set</span>
            <select
              value=""
              onChange={(e) => {
                const ws = COLORWAYS.filter((w) => w.set === e.target.value);
                if (ws.length === 2) setC({ ...c, east: ws[0]!.key, west: ws[1]!.key });
              }}
              aria-label="Quick pick a set"
            >
              <option value="">Choose…</option>
              {SETS.map((set) => {
                const ws = COLORWAYS.filter((w) => w.set === set);
                return <option key={set} value={set}>Set {set}: {ws.map((w) => w.label).join(" / ")}</option>;
              })}
            </select>
          </label>
        </div>
        <div className="radio-cards">
          {TOP_STYLES.map((t) => (
            <label key={t.key}>
              <span className="top"><input type="radio" name="top" value={t.key} checked={c.top === t.key} onChange={() => setC({ ...c, top: t.key as TopStyle })} /> 5+ titles: {t.label}</span>
              <span className="muted" style={{ fontSize: 14 }}>{t.help}</span>
            </label>
          ))}
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 14 }} aria-label="Preview">
          {preview.map((p) => (
            <figure key={p.key} style={{ margin: 0, width: 120, textAlign: "center" }}>
              <div dangerouslySetInnerHTML={{ __html: p.svg }} />
              <figcaption className="muted" style={{ fontSize: 13 }}>{p.label}</figcaption>
            </figure>
          ))}
        </div>
      </div>
    </fieldset>
  );
}
