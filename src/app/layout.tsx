import type { Metadata } from "next";
import { league } from "@/config/league";
import "./globals.css";

export function generateMetadata(): Metadata {
  const cfg = league();
  return { title: { default: cfg.siteName, template: `%s · ${cfg.siteName}` }, description: cfg.tagline };
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const cfg = league();
  const theme = {
    "--color-ink": cfg.colors.ink,
    "--color-paper": cfg.colors.paper,
    "--color-accent": cfg.colors.accent,
  } as React.CSSProperties;
  return (
    <html lang="en" style={theme}>
      <body className="min-h-dvh antialiased">
        <header className="flex flex-wrap items-baseline gap-x-6 gap-y-1 border-b border-white/10 px-4 py-3">
          <a href="/" className="font-display text-2xl font-bold uppercase tracking-wide">
            {cfg.siteName}
          </a>
          <nav className="flex gap-4 text-sm text-white/70">
            <a href="/seasons" className="hover:text-accent">Seasons</a>
            <a href="/owners" className="hover:text-accent">Owners</a>
          </nav>
        </header>
        <main className="mx-auto max-w-5xl px-4 py-8">{children}</main>
      </body>
    </html>
  );
}
