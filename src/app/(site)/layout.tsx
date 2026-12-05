import Link from "next/link";
import { league } from "@/config/league";
import { FitTables, SiteNav } from "@/components/site/client";
import { SiteSearch } from "@/components/site/SiteSearch";
import { ThemeToggle } from "@/components/site/ThemeToggle";
import { cookies } from "next/headers";
import { appVersion } from "@/lib/version";
import { MomentsRuntime } from "@/components/site/moments-client";

const NAV = [
  { href: "/", label: "Home" },
  { href: "/this-week", label: "This Week" },
  { href: "/seasons", label: "Seasons" },
  { href: "/records", label: "Records" },
  { href: "/stats", label: "Stats" },
  { href: "/players", label: "Players" },
  { href: "/hardware", label: "Hardware" },
  { href: "/trophy-case", label: "Trophy Case" },
  { href: "/articles", label: "Articles" },
  { href: "/playoff-chances", label: "Playoffs" },
  { href: "/league", label: "League Info" },
];

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const theme = (await cookies()).get("ld-theme")?.value === "paper" ? "paper" : "dark";
  const cfg = league();
  const version = appVersion();
  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <header className="site-hd">
        <div className="wrap">
          <Link className="brand" href="/">
            <i aria-hidden />
            <span>
              <b>{cfg.siteName}</b>
              <span>{cfg.leagueName}</span>
            </span>
          </Link>
          <SiteNav items={NAV} />
          <SiteSearch />
          <ThemeToggle initial={theme} />
        </div>
      </header>
      <main id="main" className="wrap">
        {children}
        <FitTables />
      </main>
      <MomentsRuntime />
      <footer className="site-ft">
        <div className="wrap">
          <p>
            {cfg.siteName} · {cfg.leagueName} · since {cfg.firstSeason}
            <br />
            Results are checked against ESPN league {cfg.espnLeagueId} before they appear here.
            <br />
            <span className="ver">{version === "dev" ? "Development build" : `Update ${version}`}</span>
          </p>
          <nav aria-label="Footer">
            <Link href="/league">League info, rules &amp; scoring</Link>
            <Link href="/about">About the numbers</Link>
            <Link href="/admin/login">Admin sign-in</Link>
          </nav>
        </div>
      </footer>
    </>
  );
}
