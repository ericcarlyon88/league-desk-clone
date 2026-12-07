"use client";
import { useMemo, useState } from "react";
import { PRESETS, THEME_KEYS, checks, palette, type Theme, type ThemeColors } from "@/lib/theme";

/**
 * Admin › Colours: presets, five colour pickers and a live preview of the site's main pieces in the chosen colours,
 * with the contrast checks beside it. The form posts the five colours (and the preset) to saveThemeAction.
 */
export function ThemeEditor({ initial, disabled, leagueName, siteName }: { initial: Theme; disabled: boolean; leagueName: string; siteName: string }) {
  const [t, setT] = useState<Theme>(initial);
  const colors: ThemeColors = { page: t.page, panel: t.panel, text: t.text, muted: t.muted, accent: t.accent };
  const p = useMemo(() => palette(colors), [t.page, t.panel, t.text, t.muted, t.accent]); // eslint-disable-line react-hooks/exhaustive-deps
  const results = useMemo(() => checks(colors), [t.page, t.panel, t.text, t.muted, t.accent]); // eslint-disable-line react-hooks/exhaustive-deps
  const d = p.dark;
  const preview = { background: t.page, color: t.text, border: `1px solid ${d["--line"]}`, borderRadius: 10, padding: 16, display: "grid", gap: 12 } as React.CSSProperties;
  const panel = { background: t.panel, border: `1px solid ${d["--line"]}`, borderRadius: 8, padding: 12 } as React.CSSProperties;
  const label = { font: "700 12px/1 var(--display)", textTransform: "uppercase", letterSpacing: "0.08em", color: t.muted } as React.CSSProperties;

  return (
    <fieldset disabled={disabled} style={{ border: 0, padding: 0, margin: 0 }}>
      <legend className="sr">Colour theme</legend>
      <input type="hidden" name="preset" value={t.preset ?? ""} />
      <div className="stack">
        <div>
          <p style={{ ...label, color: "var(--muted)", marginBottom: 8 }}>Start from a theme</p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }} role="group" aria-label="Themes">
            {PRESETS.map((x) => (
              <button
                key={x.key}
                type="button"
                className="btn sm"
                aria-pressed={t.preset === x.key}
                onClick={() => setT({ ...x.colors, preset: x.key })}
                style={{ gap: 8, borderColor: t.preset === x.key ? "var(--gold)" : undefined }}
              >
                <span aria-hidden style={{ display: "inline-flex" }}>
                  {[x.colors.page, x.colors.panel, x.colors.accent].map((c, i) => (
                    <span key={i} style={{ width: 14, height: 14, borderRadius: "50%", background: c, border: "1px solid #6b7280", marginLeft: i ? -4 : 0 }} />
                  ))}
                </span>
                {x.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid" style={{ "--min": "300px", alignItems: "start" } as React.CSSProperties}>
          <div className="stack">
            {THEME_KEYS.map(({ key, label: l, help }) => (
              <label key={key} className="field">
                <span>{l}</span>
                <span style={{ display: "flex", gap: 10, alignItems: "center" }}>
                  <input type="color" name={key} value={t[key]} onChange={(e) => setT({ ...t, [key]: e.target.value, preset: undefined })} style={{ width: 56, height: 40, padding: 2 }} aria-label={`${l} colour`} />
                  <input type="text" value={t[key]} onChange={(e) => /^#[0-9a-f]{6}$/i.test(e.target.value) && setT({ ...t, [key]: e.target.value.toLowerCase(), preset: undefined })} aria-label={`${l} colour code`} maxLength={7} style={{ width: 110, fontFamily: "var(--mono)" }} />
                </span>
                <small>{help}</small>
              </label>
            ))}
          </div>

          <div className="stack">
            <p style={{ ...label, color: "var(--muted)" }}>Preview</p>
            <div style={preview} aria-label="Preview of the site in these colours">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: `1px solid ${d["--line"]}`, paddingBottom: 10 }}>
                <span style={{ font: "800 20px/1 var(--display)", textTransform: "uppercase" }}>{siteName} <small style={{ color: t.muted, fontWeight: 600, fontSize: 12 }}>{leagueName}</small></span>
                <span style={{ ...label, color: t.accent }}>Home</span>
              </div>
              <div style={{ ...label, color: t.accent }}>This week · Week 9</div>
              <div style={{ font: "800 30px/1 var(--display)", textTransform: "uppercase" }}>Standings</div>
              <div style={{ ...panel, borderLeft: `3px solid ${t.accent}` }}>
                <div style={{ display: "flex", justifyContent: "space-between" }}><b>Sample Comets</b><span style={{ fontFamily: "var(--mono)" }}>7-1</span></div>
                <div style={{ color: t.muted, fontSize: 14 }}>Sample owner · 1,024.36 points</div>
              </div>
              <div style={{ ...panel, background: d["--ink-3"], display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                <span style={{ border: `1px solid ${d["--line-2"]}`, borderRadius: 999, padding: "3px 10px", fontFamily: "var(--mono)", fontSize: 12, color: t.muted }}>Sample tag</span>
                <span style={{ color: t.accent, textDecoration: "underline" }}>A link</span>
              </div>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <span style={{ background: t.accent, color: t.page, borderRadius: 6, padding: "10px 16px", font: "600 15px/1 var(--display)", textTransform: "uppercase", letterSpacing: "0.06em" }}>Main button</span>
                <span style={{ background: t.panel, color: t.text, border: `1px solid ${d["--ctl"]}`, borderRadius: 6, padding: "10px 16px", font: "600 15px/1 var(--display)", textTransform: "uppercase", letterSpacing: "0.06em" }}>Button</span>
              </div>
            </div>
            <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
              <span style={{ ...label, color: "var(--muted)" }}>Light look accent</span>
              <span style={{ background: "#f4f1e8", color: p.light["--gold"], padding: "6px 12px", borderRadius: 6, fontWeight: 700 }}>Links and labels on paper</span>
            </div>
            <ul className="checks" aria-label="Readability checks">
              {results.map((c) => (
                <li key={c.label} className={c.ratio >= c.need ? "ok" : "bad"}>
                  <span>{c.label}: {c.ratio.toFixed(1)} to 1 {c.ratio >= c.need ? "" : `(needs ${c.need} to be easy to read)`}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </fieldset>
  );
}
