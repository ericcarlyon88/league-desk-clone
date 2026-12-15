import Link from "next/link";
import { headerLogo, league } from "@/config/league";
import { FitTables, SiteNav, type NavEntry } from "@/components/site/client";
import { SiteSearch } from "@/components/site/SiteSearch";
import { ThemeToggle } from "@/components/site/ThemeToggle";
import { cookies } from "next/headers";
import { appVersion } from "@/lib/version";
import { MomentsRuntime } from "@/components/site/moments-client";

// Four everyday links, then two groups (History, Hardware); League Info sits apart as a utility link.
const NAV: NavEntry[] = [
  { href: "/", label: "Home" },
  { href: "/this-week", label: "This Week" },
  { href: "/playoff-chances", label: "Playoffs" },
  { href: "/articles", label: "Articles" },
  {
    label: "History",
    items: [
      { href: "/records", label: "Records", also: ["/seasons", "/owners"] },
      { href: "/stats", label: "Stats" },
      { href: "/players", label: "Players" },
    ],
  },
  {
    label: "Hardware",
    items: [
      { href: "/hardware", label: "Hardware catalog" },
      { href: "/trophy-case", label: "Trophy Case" },
    ],
  },
];
const UTILITY = [{ href: "/league", label: "League Info" }];

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const theme = (await cookies()).get("ld-theme")?.value === "paper" ? "paper" : "dark";
  const cfg = league();
  const version = appVersion();
  const logo = headerLogo();
  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <header className="site-hd">
        <div className="wrap">
          {logo ? (
            <Link className="brand brand-logo" href="/" dangerouslySetInnerHTML={{ __html: logo }} />
          ) : (
            <Link className="brand" href="/">
              <i aria-hidden />
              <span>
                <b>{cfg.siteName}</b>
                <span>{cfg.leagueName}</span>
              </span>
            </Link>
          )}
          <SiteNav items={NAV} utility={UTILITY} />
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
            {cfg.espnLeagueId ? <>Results are checked against ESPN league {cfg.espnLeagueId} before they appear here.</> : "No ESPN league is connected yet."}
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
