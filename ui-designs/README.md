# League Desk UI designs

Candidate page designs for the **whole** League Desk website, not just hardware. Eric (Nov 30, 2026) liked the
hardware catalog's look and wants it considered as the design for the full site. Each design gets its own subfolder.

## Designs

| Folder | What | Status |
|---|---|---|
| `HANDOFF.md` | Directions for Claude Code to design the full site UI | Ready |
| `hardware-catalog/` | Hardware catalog: award grid, sort menu, Cards / Rings switch, Reveal Tiers, Player Rankings table | Liked by Eric, candidate for the site style |
| `design-system.html` | Every colour (with contrast checks), type size and shared block: header, title, tiles, tabs, tables, matchups, bracket, hardware marks and states, empty / loading / error | Built in the app (Nov 30) |
| `home/` | `/`: this week's live scores, standings, playoff chances, latest articles, new hardware | Built in the app (Nov 30) |
| `seasons/` | `/seasons`: every season with champion, #1 seed, Sacko and its verified status | Built in the app (Nov 30) |
| `season/` | `/seasons/[year]` (2015 shown): tabs for standings, results by week, playoff bracket, season and weekly awards; "lineup incomplete" marker | Built in the app (Nov 30) |
| `owners/` | `/owners`: current and former owners, top hardware, sortable all-time table | Built in the app (Nov 30) |
| `owner/` | `/owners/[id]`: career tiles, trophy cabinet by shelf (paused, retired, not-yet-earned), recent games, season by season, head-to-head | Built in the app (Nov 30) |
| `hardware/` | `/hardware`: the catalog in the site frame, plus Player Rankings (This season / All-time) | Built in the app (Nov 30) |
| `articles/` | `/articles`: publishing schedule, filter by type, articles by week | Built in the app (Nov 30) |
| `article/` | `/articles/[slug]`: a weekly recap with every score and the fact-check box | Built in the app (Nov 30) |
| `playoff-chances/` | `/playoff-chances`: playoffs, bye and title chances with a trend line (from week 8) | Built in the app (Nov 30) |
| `admin/` | `/admin`: what needs you, overview, links | Built in the app (Nov 30) |
| `admin-health/` | `/admin/health`: checks, season table, jobs | Built in the app (Nov 30) |
| `admin-schedule/` | `/admin/articles`: held and scheduled articles, the publishing schedule | Built in the app (Nov 30) |
| `admin-hardware/` | `/admin/hardware`: cards or rings, guest points, per-award enabled / disabled / archived | Built in the app (Nov 30) |
| `admin-admins/` | `/admin/admins`: admins, roles, add an admin | Built in the app (Nov 30) |
| `admin-audit/` | `/admin/audit`: filterable audit log | Built in the app (Nov 30) |

Each page folder has `{page}.html` (open it in a browser), `{page}-phone.png` (390 px) and `{page}-desktop.png`
(1280 px). All numbers are **sample**: fictional owners (Owner A to Owner K) and teams (Team Alpha …) from a seeded
simulation, so they agree from page to page but can't pass for the league's history. Pages with hardware have a
**Review controls** button (bottom right, mockup only) to preview cards or rings and guest points on or off.

Regenerate after changing anything in `_build/` (`kit.ts` holds the tokens and CSS, `pages.ts` the pages,
`data.ts` the sample league):

```bash
npx tsx ui-designs/_build/build.ts            # HTML
npx tsx ui-designs/_build/build.ts --shots    # HTML + screenshots (Edge or Chrome; BROWSER_PATH to override)
```

`hardware-catalog/hardware-catalog.html` opens on its own (all art built in). `template.html` is its source, filled in by
the generator in `/mnt/project-files/hardware/gridiron/src/gen.py`.

## The look (from the hardware catalog)

- **Theme:** dark. Page `#0b0d12`, panels `#13161d`, raised `#1b1f28`, lines `#2a2f3a`, text `#f2efe7`, muted `#a19d93`, accent gold `#fbbf24`.
- **Type:** Barlow Condensed (uppercase headings, labels, buttons), Source Serif 4 (body text), JetBrains Mono (numbers, tags).
- **Components:**
  - sticky toolbar with segmented buttons (view switch, art switch)
  - cards with a 3px left edge in the tier colour
  - small mono tags
  - sortable table with a score bar
  - dashed "sample data" notice
  - diamond-bullet rule lists
- **Tier colours:** Dynasty `#fbbf24`, All-Pro `#4ade80`, Legendary `#f87171`, Contender `#e879f9`, Starter `#38bdf8`, Rookie `#f59e0b`, Bench `#e2e8f0`, Practice Squad `#d97706`, Waiver Wire `#94a3b8`.
- **Layout:** one column up to 1120px, a grid that drops to a single column on phones, 16px side gutters, no sideways scrolling.

## Next candidates

These would use the same look:
- home
- seasons
- season detail
- owners
- owner page (trophy cabinet)
- admin
