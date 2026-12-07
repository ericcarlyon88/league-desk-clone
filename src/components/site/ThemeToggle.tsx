"use client";
/** The header switch (an ink switch) between the dark theme and Paper (light). Saved in a cookie for a year; flips at once. */
import { useState } from "react";

export const THEME_COOKIE = "ld-theme";

export function ThemeToggle({ initial }: { initial: "dark" | "paper" }) {
  const [theme, setTheme] = useState(initial);
  const next = theme === "paper" ? "dark" : "paper";
  return (
    <button
      type="button"
      role="switch"
      className="ink-sw"
      aria-checked={theme === "paper"}
      aria-label="Light theme"
      title={next === "paper" ? "Switch to the light theme" : "Switch to the dark theme"}
      onClick={() => {
        document.documentElement.dataset.theme = next;
        document.cookie = `${THEME_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
        document.querySelector('meta[name="theme-color"]')?.setAttribute("content", next === "paper" ? "#f4f1e8" : getComputedStyle(document.documentElement).getPropertyValue("--color-ink").trim() || "#0b0d12");
        setTheme(next);
      }}
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
      <span className="t" aria-hidden />
    </button>
  );
}
