import Link from "next/link";
import { count, eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { articles, awardGrants } from "@/db/schema";
import { failedJobs, seasonHealth, espnCookiesSet, latestBackup } from "@/lib/data/health";
import { hardwareStatus } from "@/lib/hardware/engine";
import { requireAdmin } from "@/lib/auth/web";
import { isConnected } from "@/config/league";
import { dateTimeLabel } from "@/lib/site/format";
import { PageHead, Sec, Tile, Tiles } from "@/components/site/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin" };

export default async function AdminHome() {
  const me = await requireAdmin();
  const db = await getDb();
  const [seasons, failed, hw, [held], [grants]] = await Promise.all([
    seasonHealth(db),
    failedJobs(db),
    hardwareStatus(db),
    db.select({ n: count() }).from(articles).where(eq(articles.status, "held")),
    db.select({ n: count() }).from(awardGrants),
  ]);
  const unverified = seasons.filter((s) => !s.verified);
  const cookies = espnCookiesSet();
  const backup = latestBackup();
  const current = seasons[0];
  const todo: { tone: "bad" | "warn"; text: string; href: string }[] = [];
  // A fresh copy of the site: everything starts with connecting the league.
  if (!isConnected()) todo.push({ tone: "warn", text: "No ESPN league connected yet. League setup walks you through it", href: "/admin/league-setup" });
  if (unverified.length) todo.push({ tone: "bad", text: `${unverified.length} season(s) aren't verified, so they're hidden from the site: ${unverified.map((s) => s.year).join(", ")}`, href: "/admin/health" });
  if (failed.length) todo.push({ tone: "bad", text: `${failed.length} job(s) failed`, href: "/admin/health" });
  if (hw.flagged.length) todo.push({ tone: "bad", text: `Hardware cross-check flagged ${hw.flagged.map((f) => f.season).join(", ")}; those trophies are hidden`, href: "/admin/hardware" });
  if (held?.n) todo.push({ tone: "warn", text: `${held.n} article(s) held`, href: "/admin/articles" });
  if (!cookies.espnS2 || !cookies.swid) todo.push({ tone: "warn", text: "ESPN cookies aren't set on this server", href: "/admin/health" });
  if (!backup) todo.push({ tone: "warn", text: "No backup found", href: "/admin/health" });
  if (!hw.lastRun) todo.push({ tone: "warn", text: "Award rules haven't run yet", href: "/admin/hardware" });

  return (
    <>
      <PageHead kicker={`Signed in as ${me.username} · ${me.role}`} title="Admin" lede="What needs you, then the state of the site at a glance." />
      <Sec title="What needs you">
        {todo.length ? (
          <ul className="checks">
            {todo.map((t) => (
              <li key={t.text} className={t.tone}><span>{t.text}. <Link href={t.href}>Open</Link></span></li>
            ))}
          </ul>
        ) : (
          <ul className="checks"><li className="ok">Nothing. Every season is verified, no jobs failed, no articles are held.</li></ul>
        )}
      </Sec>
      <Tiles>
        <Tile label="Seasons verified" value={`${seasons.length - unverified.length}/${seasons.length}`} sub={current ? `${current.year}: ${current.status.replace("_", " ")}` : ""} href="/admin/health" />
        <Tile label="Trophies awarded" value={grants?.n ?? 0} sub={hw.lastRun ? `Rules ran ${dateTimeLabel(hw.lastRun.ranAt)}` : "Rules not run yet"} href="/admin/hardware" />
        <Tile label="Held articles" value={held?.n ?? 0} href="/admin/articles" />
        <Tile label="Last backup" variant="s" value={backup ? dateTimeLabel(backup.at) : "None"} href="/admin/health" />
      </Tiles>
      <Sec title="Pages">
        <div className="grid" style={{ "--min": "240px" } as React.CSSProperties}>
          {[
            ["/admin/health", "Data health", "Checks, the season table, jobs and backups."],
            ["/admin/articles", "Articles", "The publishing schedule, held and scheduled articles."],
            ["/admin/hardware", "Hardware", "Art style, guest points, award status and the award rules."],
            ["/admin/admins", "Admins", "Accounts and roles. Change your password."],
            ["/admin/theme", "Colours", "The site's colour theme: presets, your own colours, a live preview."],
            ["/admin/league-setup", "League setup", "The ESPN league, its name and look, divisions, owners, and importing every season."],
            ["/admin/audit", "Audit log", "Every admin change and sign-in attempt."],
          ].map(([href, t, d]) => (
            <Link key={href} className="panel card" href={href!}>
              <h3>{t}</h3>
              <p className="muted">{d}</p>
            </Link>
          ))}
        </div>
      </Sec>
    </>
  );
}
