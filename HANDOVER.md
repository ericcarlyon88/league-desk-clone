# League Desk rebuild: handover

_Updated Nov 30, 2026. This file holds no secrets: it says where each one lives, never its value._

Give this file to a new Claude Code session. It is written so that session can pick up the project cold and
**design and then build the site's front end** using design skills. Read it top to bottom once, then follow
"Front-end design: what to do next".

---

## 1. The project in one paragraph

League Desk is the website for the **League of Champs!!** fantasy football league (ESPN league `1374431`, seasons
2013 to 2026). Eric (GitHub `ericcarlyon88`) is rebuilding it from scratch in `ericcarlyon88/League-desk-test`:
every season re-imported from ESPN and verified, better analytics, AI articles on a schedule, playoff chances from
week 8, a reworked hardware (trophies) system, and better admin tools. The work runs in 8 gated phases (phase 5, Players and live game day, was added Dec 1). Phases 1 to
3 (the backbone) are done; the site's back end works on a test server. **The front end is still bare**, and that is
the job this handover sets up.

Related docs:
- Plan (phases, exit checks, decisions): <https://claude.ai/artifact/PBC4UeMLTnbdLqAbCZfTAg>
- Phase checklist, current as of today: `docs/rollout-checklist.md` in the repo (also in the project files at
  `handover/rollout-checklist.md`)
- Family league (a second league on the same code): `handover/family-league-handover.md` in the project files

## 2. The hard rule

**Every number on the site and in every article must match ESPN exactly.** Eric set this and it does not bend.

- Points are stored as integer hundredths (`src/lib/points.ts`), never floats. Format them, never recompute them.
- Pages read only **verified** seasons (`src/lib/data/league.ts`: `verifiedSeasons`, `allVerified`; it throws
  `SeasonNotVerified` otherwise). Pages and articles read the same tables; no page keeps its own copy of a number.
- **2013 to 2016 have 132 team-weeks with incomplete lineups** (ESPN's history dropped players who later left a
  team). Scores and records for those weeks are verified; player points are not. Never show or total player points
  for those sides; show a "lineup incomplete" marker instead (`matchups.*_lineup_complete = false`).
- Mockups use clearly labelled **sample** data only, never numbers that could pass for the league's real history.

## 3. Where things stand (Dec 1, 2026)

| Phase | Status |
|---|---|
| 1. Foundation | **Complete** (Nov 28) |
| 2. Data backbone | **Complete** (Dec 1). The first server refresh (Tue Dec 1) stayed verified; Eric's 3-season spot check passed. The 2013 to 2016 hand lineup fill is skipped by choice. |
| 3. Platform backbone | **Complete on the test server** (Nov 30). All server checks passed (details below). Eric still ticks the boxes in the plan. |
| 4. Analytics and playoff chances | **Complete** (Dec 1). Back-test passed (`docs/backtest-playoff-odds.md`), clinch flags proven, Eric reviewed the pages. |
| 5. Players and live game day | **Built** (v0.1.12 Players, v0.1.13 game-day refreshes). Checks open: Eric's review of Players, and a full NFL week of refreshes on the server (Dec 3 to 8). |
| 6. Articles on a schedule | Built (v0.1.27): Claude writes from fact packs, the code fact check holds anything not in the data. Needs ANTHROPIC_API_KEY. |
| 7. Hardware | Catalog and art **approved and built** (PR #13). **Award rules built** for all 58 awards (Nov 30); the ESPN cross-check passes for every finished season. See `hardware-design/RULES-HANDOVER.md`. |
| 8. Launch | **Every page built in the round-1 look** (Nov 30, branch `design/ui-round-1`). Waiting for Eric's review on his phone, then a release. |

Phase 3 results on the test server (Nov 30):
- Sign-in works; a viewer account can look but not change anything.
- Deploys come from GitHub releases. A bad release (`v0.1.4`) failed its health check and rolled back to `v0.1.3`
  by itself, with an alert.
- Failed deploys and failed jobs post to Eric's Discord channel (the job retries 3 times first).
- Nightly backups: the restore check gave PASS on all 14 seasons.
- The data health page matches the import; ESPN cookies are set on the server for Tuesday's refresh.
- The tests found a real bug (ESPN files linked before the build) fixed in PR #14. PR #15 added the lessons to
  `deploy/README.md`.

Merged PRs, for reference: #1 app and importer · #2 data backbone · #3 admin sign-in, roles, jobs, data health ·
#4 first-run setup · #5 to #10 names and transactions proven against ESPN · #11 to #12 server kit · #13 hardware v2 ·
#14 deploy fix · #15 deploy notes.

## 4. Open items (not front-end work, but don't trip over them)

- **Eric:** disable the `testviewer` account on Admin › Admins (it was made for the phase 3 viewer test).
- **Eric:** tick the phase 3 exit checks in the plan. One check, "a second league config (the family league) runs
  as its own site", has not been shown yet; the family league's config isn't in the repo.
- **Decision waiting** in the hardware thread: start the award-earning rules (phase 6) early, or keep to the phase
  order (phase 4 next).
- **Release tags:** the server deploys the highest plain `vX.Y.Z` tag. `v0.1.4` is the deliberately broken
  rollback test, so the server stays on `v0.1.3` and **the next real release must be `v0.1.5` or higher**.
  Never publish a release without Eric asking.
- Tuesday Dec 1: the first server-side refresh of 2026. Data health should still show it verified afterwards.

## 5. The test server (no secrets here)

| | |
|---|---|
| Address | <https://leaguedesk-test.carlyon.net>, behind Cloudflare Tunnel and Cloudflare Access (Google login). No public port. |
| Google Cloud | project `league-desk-test-l` (lower-case L), VM `league-desk-test`, zone `us-central1-a`, e2-small, Postgres on the VM |
| Deploys | a timer every 5 min pulls the newest release tag, builds, migrates, switches, health-checks, rolls back on failure |
| Backups | nightly `pg_dump`, restore-checked, copied to `gs://league-desk-test-l-backups` (30 days) |
| Alerts | `ALERT_WEBHOOK_URL` in `/etc/league-desk/env` on the VM (a Discord webhook) |
| ESPN cookies | `ESPN_S2` / `ESPN_SWID` in `/etc/league-desk/env` on the VM, and in `.env` on Eric's PC. Never paste their values anywhere. |
| Article writer key | `ANTHROPIC_API_KEY` in `/etc/league-desk/env` on the VM (and `.env` on Eric's PC to test). Never paste its value anywhere. |

Everything about the server is in `deploy/README.md`. Gotchas:
- Scripts in `/usr/local/bin` on the VM don't update with releases; `deploy/README.md` has the refresh steps.
- Eric's PC (Windows) has no `gcloud` or bash. Server commands run in **Google Cloud Shell**; files go up through
  its Upload menu.
- Domains: Eric owns carlyon.net and carlyon.org. No domain is hard-coded; the tunnel's hostname picks it.

## 6. The code

Next.js 16 (App Router), React 19, Tailwind 4, Drizzle ORM, zod, vitest. PGlite (embedded Postgres) on a PC,
Postgres on the server; same migrations.

```
leagues/<slug>.json      everything league-specific (name, ESPN id, first season, colours, article schedule)
src/config/league.ts     loads it (LEAGUE env picks the file)
src/app/                 pages (public site, /admin, /api/health)
src/app/globals.css      design tokens and every shared block (from ui-designs/design-system.html)
src/app/(site)/          public pages; the site header and footer are in (site)/layout.tsx
src/components/site/     shared blocks: ui.tsx (server) and client.tsx (nav, tabs, sortable table)
src/components/hardware/ HardwareMark + art
src/lib/data/league.ts   the verified-data readers pages should use
src/lib/analytics/       season stats (all-play, expected wins, luck), careers + head-to-head, lineup efficiency, draft value
src/lib/site/            the league model every page reads (model.ts), derived views, formats, playoff chances, articles
src/lib/hardware/        award list (index.ts), holdings and Player Rankings, the award rules (rules/) and engine.ts
src/lib/settings.ts      cards/rings look, guest points on/off
src/db/schema.ts         tables (owners, clubs, seasons, matchups, lineup_entries, draft_picks, transactions,
                         articles, article_schedules, jobs, awards, award_grants, admin_users, audit_log, site_settings)
hardware-design/         approved hardware spec (HANDOFF.md, awards-spec.json) and v2 art (v2/HANDOFF.md)
deploy/                  server kit
```

Pages (all in the round-1 look): `/`, `/seasons`, `/seasons/[year]`, `/owners`, `/owners/[id]`, `/records`,
`/stats`, `/players`, `/players/[id]`, `/hardware`, `/articles`, `/articles/[slug]`, `/playoff-chances`, `/about`, and admin: `/admin`,
`/admin/health`, `/admin/articles`, `/admin/hardware`, `/admin/admins`, `/admin/audit`, `/admin/login`,
`/admin/setup`.

The article pages show an empty state until the writer (phase 6) publishes; they only ever show published articles
whose fact check passed.

`npm run awards` runs the award rules (`npm run awards -- --check` runs only the ESPN cross-check). With PGlite, stop
the site first.

Run it:

```bash
npm ci
cp .env.example .env     # optional; with no DATABASE_URL it uses PGlite
npm run dev              # http://localhost:8080
npm run typecheck && npm test && npm run build
```

With PGlite only one process may open the database: stop the site before `npm run import`, `backup`, etc. On
Windows, if `npm install` fails with ENOTEMPTY, close anything holding `node_modules`, delete it, and install again.
A cloud session can't reach ESPN; real data lives on Eric's PC (`F:\Eric\league-desk-rebuild`) and the test server.

---

## 7. Front-end design: what to do next

### What already exists

A **first round of mockups for every page** (Nov 30) is committed in `ui-designs/` on branch `design/ui-round-1`.
Eric then asked (Nov 30) for the whole site to be built, so **every page is now built in the app** from that look,
with the round-1 audit fixes applied (review page: <https://claude.ai/artifact/GJpPfmAekDsmbkvmmYJ2xX>). The mockups
stay as the design reference; the app is now the source of truth for the look.

```
ui-designs/
  README.md              the look (tokens) and a table of every mockup with its status
  HANDOFF.md             the design brief: pages, rules, how to deliver
  design-system.html     every colour (with contrast checks), type size and shared block
  hardware-catalog/      the reference page Eric liked
  home/ seasons/ season/ owners/ owner/ hardware/ articles/ article/ playoff-chances/
  admin/ admin-health/ admin-schedule/ admin-hardware/ admin-admins/ admin-audit/
                         each: {page}.html, {page}-phone.png (390 px), {page}-desktop.png (1280 px)
  _build/                kit.ts (tokens + CSS), pages.ts (pages), data.ts (sample league), build.ts
```

Regenerate with `npx tsx ui-designs/_build/build.ts` (add `--shots` for screenshots; needs Edge or Chrome, or
`BROWSER_PATH`). `_build` imports the art from `src/components/hardware/hardware-art.ts`.

### The look

Taken from the hardware catalog, which Eric liked:
- Dark theme. Page `#0b0d12`, panels `#13161d`, raised `#1b1f28`, lines `#2a2f3a`, text `#f2efe7`, muted
  `#a19d93`, accent gold `#fbbf24`.
- Type: Barlow Condensed (uppercase headings, labels, buttons), Source Serif 4 (body), JetBrains Mono (numbers, tags).
- Cards with a 3px tier-colour left edge, segmented buttons, small mono tags, sortable tables, dashed SAMPLE notice.
- Tier colours: Dynasty `#fbbf24`, All-Pro `#4ade80`, Legendary `#f87171`, Contender `#e879f9`, Starter `#38bdf8`,
  Rookie `#f59e0b`, Bench `#e2e8f0`, Practice Squad `#d97706`, Waiver Wire `#94a3b8`.
- One column up to 1120px, 16px side gutters, no sideways page scroll; wide tables scroll in their own box.

### Rules for every design

- The hard rule (section 2): sample data in mockups, verified data only in the app, "lineup incomplete" marker.
- **Hardware:** use `HardwareMark` in the look the admin picked (cards or rings is admin-only, never a visitor
  switch). Points and Hardware Scores are hidden from guests by default, so every hardware layout must work without
  them. Earned trophies are permanent; disabled awards show as paused, archived ones as retired. Name and points
  (when shown) are written as text beside every image.
- **No owner logins.** The public site is read-only; only admins sign in.
- **Phones first:** 390px wide, tap targets at least 40px.
- **Accessible:** contrast at least 4.5:1, real buttons and links, labels on inputs, visible focus, reduced motion.
- **Admin is a tool:** plain and readable, same theme.

### What the build decided

- **Live scores (Dec 1).** `plan-game-windows` (4:00 and 16:00, and on worker start) reads ESPN's NFL schedule and
  queues `refresh-live` an hour before each set of games and `refresh-scores` about four hours after its last
  kickoff, on whatever day the games are; after the week's last set it also queues `refresh-season`, so the week is
  verified once ESPN finalises it (Tuesday 5:00 stays as the backstop). Live scores show on Home and This Week,
  labelled "Live · unofficial"; standings and stats still use verified weeks only.
- **Hardware.** The award rules are built, so hardware sections show real trophies.
- **Articles** are built with empty states until phase 6 publishes. **Playoff chances** are a seeded simulation
  (same numbers on every load), shown from week 8 to the end of the regular season.
- **Final places** come only from ESPN's final rank (the mockup data had a bug that called a #1 seed "Champion").
- **UI Moments round (Dec 5).** Patterns from the UI Moments gallery, tried first in `ui-designs/ui-moments/`, are now
  in the site: status dots (`Dot`, `Status`), the season rail, form strips, playoff "tide" orbs, the score heat grid
  (`src/components/site/moments.tsx`); rolling digits on tiles, sliding leaf tabs, the team drawer on Home, the week
  stepper and slider, copy buttons with toasts, "?" column explanations, bubble-watch radio cards, the ink theme switch,
  ripples, the read meter and the "/" search shortcut (`moments-client.tsx`); skeletons in `(site)/loading.tsx`.
  For design work without the real database: `npm run demo:seed -- <empty-folder>` writes a clearly labelled SAMPLE
  league, then run the site with `DATABASE_DIR=<that folder>`.
- **Additional analytics:** `/records` (single-game, season, streak, close-game, champion and rivalry records) and
  `/stats` (all-play, luck, form, schedule strength, lineup efficiency, projections, underdog record, where points
  come from, best pickups, league scoring trends).

### Steps

1. **Eric reviews the built site** on his phone and a laptop (`npm run dev`, then <http://localhost:8080>), and the
   trophies on the owner pages.
2. Changes go straight into `src/` on the branch; keep `npm run typecheck`, `npm test` and `npm run build` green and
   check each page at 390px and 1280px.
3. Merge the pull request, then Eric publishes a release (`v0.1.5` or higher). On the server, run `npm run awards`
   once after the release so the server sets its thresholds and grants (or wait for Tuesday's refresh, which runs
   it).

### Design & Build Skills to Use

Invoke these installed skills at their corresponding stages:

- **`frontend-design`** — Required for auditing the round-1 HTML mockups and building all production pages in Next.js and Tailwind CSS while maintaining our sports-editorial newspaper aesthetic.
- **`espn-fantasy`** — Required whenever wiring mockups or components to ESPN Fantasy API endpoints, league math, standings, matchups, or historical records.
- **`design:design-system`** — Audit the tokens and components in `design-system.html` before building.
- **`design:design-critique`** — Critique each mockup before it goes to Eric.
- **`design:accessibility-review`** — Run on each mockup and again on each built Next.js page (verifying light/dark mode contrast and keyboard navigation).
- **`design:ux-copy`** — Refine empty states, errors, the "lineup incomplete" marker, and admin labels.
- **`design:design-handoff`** — Write the implementation spec for a page once Eric approves it.
- **`dataviz`** — Use for charts (playoff chance trend lines, score bars).
- **`web-design-guidelines`** & **`vercel-react-best-practices`** — Run as a final quality pass once pages are built in `src/`.

### Prompt to paste into Claude Code

> Read HANDOVER.md, then ui-designs/README.md and ui-designs/HANDOFF.md. Commit ui-designs/ on a new branch first.
> Then immediately invoke `frontend-design` along with `design:design-system`, `design:design-critique`, and
> `design:accessibility-review` to audit `design-system.html` and review the round-1 mockups (also note any
> `espn-fantasy` data requirements or `design:ux-copy` improvements you spot). List everything you'd change and wait
> for my review—do not change anything in `src/` until I approve a page.

---

## 8. Working rules

- Work on a branch, open a pull request, Eric merges. No Znuny tickets or change requests for this test repo.
- Never publish a release, change the server, or touch production without Eric asking.
- Keep league-specific things in `leagues/<slug>.json`, never in code.
- The backbone is gated: feature phases start only after Eric ticks the previous phase's exit checks.
- Write to Eric in plain sentences; he skims. Lead with the result or the question.
