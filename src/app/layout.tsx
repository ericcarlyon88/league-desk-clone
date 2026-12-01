import type { Metadata, Viewport } from "next";
import { Barlow_Condensed, JetBrains_Mono, Source_Serif_4 } from "next/font/google";
import { league } from "@/config/league";
import { currentSeason } from "@/lib/current-season";
import { FounderProvider } from "@/components/hardware/founder-context";
import "./globals.css";

// Display face for headings, labels and the hardware cards (their SVG text asks for "Barlow Condensed").
const display = Barlow_Condensed({ subsets: ["latin"], weight: ["600", "700", "800"], variable: "--font-barlow" });
const serif = Source_Serif_4({ subsets: ["latin"], weight: ["400", "600", "700"], variable: "--font-source-serif" });
const mono = JetBrains_Mono({ subsets: ["latin"], weight: ["400", "500", "700"], variable: "--font-jetbrains" });

export function generateMetadata(): Metadata {
  const cfg = league();
  return { title: { default: `${cfg.siteName} · ${cfg.leagueName}`, template: `%s · ${cfg.siteName}` }, description: cfg.tagline };
}

export const viewport: Viewport = { themeColor: "#0b0d12", colorScheme: "dark" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const cfg = league();
  // The league file can recolour the site; every other token derives from these three.
  const theme = {
    "--color-ink": cfg.colors.ink,
    "--color-paper": cfg.colors.paper,
    "--color-accent": cfg.colors.accent,
  } as React.CSSProperties;
  return (
    <html lang="en" className={`${display.variable} ${serif.variable} ${mono.variable}`} style={theme}>
      <body>
        {/* Seasons the league has run before this one: the Founder award shows a star for each. */}
        <FounderProvider value={{ since: cfg.firstSeason, seasons: Math.max(0, currentSeason() - cfg.firstSeason), league: cfg.leagueName }}>{children}</FounderProvider>
      </body>
    </html>
  );
}
