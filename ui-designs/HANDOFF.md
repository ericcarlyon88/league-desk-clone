# Handoff: design the full League Desk site UI

Give this file to Claude Code (with `README.md` beside it) when you want the whole website designed. It covers what to
design, the look to start from, the rules that can't bend, and how designs get approved before anything is built.

## Goal

Design the layout and look of every page on the new League Desk site (League of Champs!!, ESPN league 1374431,
seasons 2013 to 2026). Start from the hardware catalog look Eric liked (`hardware-catalog/`). The output is a set of
**designs to review**, not code in the app. Nothing changes in `src/` until Eric approves a design.

## Read first

- `ui-designs/README.md`: the look (colours, fonts, building blocks) taken from the hardware catalog.
- `ui-designs/hardware-catalog/hardware-catalog.html`: the reference page. Open it in a browser.
- The app in this repo (Next.js, Tailwind v4):
  - Pages are in `src/app/`. Theme tokens are in `src/app/globals.css`.
  - The site name and colours come from `leagues/<slug>.json`, through `src/config/league.ts`.
- `hardware-design/HANDOFF.md` and `hardware-design/v2/HANDOFF.md`: how awards are drawn (`HardwareMark`, cards or
  rings) and the admin rules for them.

## Pages to design

Public pages:
1. **Home**: this week at a glance, standings, latest articles, recent hardware.
2. **Seasons** (`/seasons`) and **Season** (`/seasons/[year]`): standings, results by week, playoff bracket, season awards.
3. **Owners** (`/owners`) and **Owner** (`/owners/[id]`): career record, head-to-head, and the owner's trophy cabinet.
4. **Hardware** (`/hardware`): the catalog plus Player Rankings (This Season and All-Time).
5. **Articles**: list and article page (AI-written recaps; they publish on a schedule).
6. **Playoff chances**: from week 8.

Admin pages (`/admin`):
- Admin home, Data health, Hardware, Admins, Audit log, article schedule.
- Admin is a tool, not a showcase. Keep it plain and readable, but in the same theme.

Shared pieces:
- site header and nav, footer
- page title block
- tables (sortable, sticky header on long lists)
- stat tiles
- tabs and segmented buttons
- empty, loading and error states
- a "sample data" notice

## Rules that can't bend

- **Data must be 100% correct.** A design shows only numbers the site really has from verified seasons. Mockups use clearly
  labelled sample data (the dashed SAMPLE notice), never made-up numbers that could pass as real.
- **Hardware:**
  - Use `HardwareMark` in the style the admin picked. Cards or rings is an admin-only setting, never a visitor control.
  - Points and Hardware Scores are hidden from guests unless the admin turns them on, so every hardware layout must
    look right without them.
  - Earned trophies are permanent. Disabled awards show as paused, archived ones as retired.
- **Players with incomplete lineups** (some 2013 to 2016 weeks): never show or total player points for those sides.
  A design needs a way to say "lineup incomplete".
- **No owner logins yet.** The public site is read-only. Only admins sign in.
- **Phones first.** Every page works at 390px wide: 16px side gutters, no sideways scrolling, tap targets at least 40px.
  Wide tables scroll inside their own box.
- **Accessible:**
  - text contrast of at least 4.5:1
  - real buttons, links and form labels
  - visible keyboard focus
  - respect reduced motion
  - name and points also written as text beside every hardware image

## How to deliver

1. Make one folder per page under `ui-designs/`, e.g. `ui-designs/home/`, `ui-designs/owner/`. Put a standalone `.html` mockup
   in each (inline CSS, sample data labelled), plus a phone screenshot and a desktop screenshot.
2. First, write `ui-designs/design-system.html`: one page showing every colour, type size and shared building block.
   Everything else reuses it.
3. Add a line for each new design to the table in `ui-designs/README.md`.
4. Stop and ask Eric to review. Change nothing in `src/` until he approves a page. Then build that page in the app,
   using the same tokens added to `globals.css`, in a pull request.

## Prompt to paste into Claude Code

> Read `ui-designs/HANDOFF.md` and `ui-designs/README.md`, then open `ui-designs/hardware-catalog/hardware-catalog.html`.
> Design the full League Desk site in that look. Start with `ui-designs/design-system.html`, then a mockup folder per
> page as the handoff describes. Use labelled sample data only, and don't change anything in `src/` until I approve.
