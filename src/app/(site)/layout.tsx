import Link from "next/link";
import { headerLogo, league } from "@/config/league";
import { FitTables, SiteNav, type NavEntry } from "@/components/site/client";
import { SiteSearch } from "@/components/site/SiteSearch";
import { ThemeToggle } from "@/components/site/ThemeToggle";
import { cookies } from "next/headers";
import { getLeague } from "@/lib/site/model";
import { appVersion } from "@/lib/version";
import { MomentsRuntime } from "@/components/site/moments-client";

/**
 * The main nav follows ESPN Fantasy's menu (League, Players, Scoreboard, Standings), plus a Playoffs menu and one
 * Analytics menu that lists every stats view by name, so members find things where they expect them.
 * Links that open a tab use the page's own ?tab= (or #tab for This Week); `year` is the season in progress or the latest.
 */
function nav(year: number | null): NavEntry[] {
  const season = year ? `/seasons/${year}` : "/seasons";
  const tab = (t: string) => (year ? `${season}?tab=${t}` : season);
  return [
    {
      label: "League",
      items: [
        { href: "/league", label: "Settings" },
        { href: "/owners", label: "Members" },
        { href: tab("results"), label: "Schedule" },
        { href: tab("moves"), label: "Transactions" },
        { href: "/records", label: "History" },
        { href: tab("draft"), label: "Draft Recap" },
        { href: "/trophy-case", label: "Trophy Case" },
        { href: "/articles", label: "Articles" },
      ],
    },
    {
      label: "Players",
      items: [
        { href: "/players", label: "Scoring Leaders" },
        { href: "/stats?tab=pickups", label: "Added / Dropped" },
        { href: "/this-week#waivers", label: "Waiver Report" },
        { href: "/this-week#injuries", label: "Injury Report" },
      ],
    },
    { href: "/this-week", label: "Scoreboard" },
    { href: tab("standings"), label: "Standings" },
    {
      label: "Playoffs",
      items: [
        { href: "/playoffs", label: "Bracket & seeds" },
        { href: "/playoff-chances", label: "Playoff chances" },
        { href: "/playoff-chances#bubble-watch", label: "Bubble watch" },
        { href: "/playoff-chances#key-games", label: "Key games" },
        { href: "/playoffs#history", label: "Past finals" },
        { href: "/playoffs#records", label: "Playoff records" },
      ],
    },
    {
      label: "Analytics",
      sections: [
        {
          label: "Season stats",
          items: [
            { href: "/stats?tab=scoring", label: "Scoring" },
            { href: "/stats?tab=lineups", label: "Lineup efficiency" },
            { href: "/stats?tab=draft", label: "Draft value" },
            { href: "/stats?tab=trends", label: "League trends" },
          ],
        },
        {
          label: "Advanced",
          items: [
            { href: "/stats?tab=power", label: "Power & luck" },
            { href: "/stats?tab=swap", label: "Schedule swap" },
            { href: "/stats?tab=perfect", label: "Perfect lineups" },
            { href: "/stats?tab=managers", label: "Manager activity" },
            { href: "/owners/compare", label: "Head to head" },
          ],
        },
        {
          label: "Records & hardware",
          items: [
            { href: "/records?tab=games", label: "Game records" },
            { href: "/records?tab=season-records", label: "Season records" },
            { href: "/records?tab=champions", label: "Champions" },
            { href: "/hardware", label: "Hardware catalog" },
          ],
        },
      ],
    },
  ];
}

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const theme = (await cookies()).get("ld-theme")?.value === "paper" ? "paper" : "dark";
  const cfg = league();
  const version = appVersion();
  const logo = headerLogo();
  // The season the Schedule / Standings links open. The nav never blocks the page if the league can't load.
  const year = await getLeague().then((L) => L.current?.year ?? (L.seasons.length ? Math.max(...L.seasons.map((x) => x.year)) : null), () => null);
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
          <SiteNav items={nav(year)} />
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
