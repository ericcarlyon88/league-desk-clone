import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "League Desk", template: "%s · League Desk" },
  description: "The newspaper of the League of Champs!! fantasy football league.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-dvh antialiased">
        <header className="border-b border-white/10 px-4 py-3">
          <a href="/" className="font-display text-2xl font-bold uppercase tracking-wide">
            League Desk
          </a>
        </header>
        <main className="mx-auto max-w-5xl px-4 py-8">{children}</main>
      </body>
    </html>
  );
}
