import type { Metadata, Viewport } from "next";
import { Barlow_Condensed, JetBrains_Mono, Source_Serif_4 } from "next/font/google";
import { league } from "@/config/league";
import { currentSeason } from "@/lib/current-season";
import { getOpenDb } from "@/db/client";
import { savedTheme } from "@/lib/league-setup";
import { themeCss } from "@/lib/theme";
import { FounderProvider } from "@/components/hardware/founder-context";
import { cookies } from "next/headers";
import "./globals.css";

// Display face for headings, labels and the hardware cards (their SVG text asks for "Barlow Condensed").
const display = Barlow_Condensed({ subsets: ["latin"], weight: ["600", "700", "800"], variable: "--font-barlow" });
const serif = Source_Serif_4({ subsets: ["latin"], weight: ["400", "600", "700"], variable: "--font-source-serif" });
const mono = JetBrains_Mono({ subsets: ["latin"], weight: ["400", "500", "700"], variable: "--font-jetbrains" });

export function generateMetadata(): Metadata {
  const cfg = league();
  return { title: { default: `${cfg.siteName} · ${cfg.leagueName}`, template: `%s · ${cfg.siteName}` }, description: cfg.tagline };
}

export async function generateViewport(): Promise<Viewport> {
  const paper = (await cookies()).get("ld-theme")?.value === "paper";
  await getOpenDb(); // loads the saved colour theme on a fresh server
  return { themeColor: paper ? "#f4f1e8" : (savedTheme()?.page ?? "#0b0d12"), colorScheme: paper ? "light" : "dark" };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  await getOpenDb(); // League setup and the colour theme are loaded with the database
  const cfg = league();
  const saved = savedTheme();
  const theme_ = (await cookies()).get("ld-theme")?.value === "paper" ? "paper" : "dark";
  // The league file can recolour the site; every other token derives from these three.
  const theme = {
    "--color-ink": saved?.page ?? cfg.colors.ink,
    "--color-paper": saved?.text ?? cfg.colors.paper,
    "--color-accent": saved?.accent ?? cfg.colors.accent,
  } as React.CSSProperties;
  return (
    <html lang="en" data-theme={theme_} className={`${display.variable} ${serif.variable} ${mono.variable}`} style={theme}>
      {/* A colour theme saved in Admin › Colours. Nothing is added for the built-in look. */}
      {saved && (
        <head>
          <style id="ld-theme" dangerouslySetInnerHTML={{ __html: themeCss(saved) }} />
        </head>
      )}
      <body>
        {/* Seasons the league has run before this one: the Founder award shows a star for each. */}
        <FounderProvider value={{ since: cfg.firstSeason, seasons: Math.max(0, currentSeason() - cfg.firstSeason), league: cfg.leagueName }}>{children}</FounderProvider>
      </body>
    </html>
  );
}
