# Handover: League Desk hardware (awards), for Claude Code

Give this file to Claude Code in the League Desk repo (`ericcarlyon88/League-desk-test`). It says what is already
built for hardware, what Eric decided, and what to build next: the award rules that hand out trophies.

Read the repo's `CLAUDE.md`, `HANDOVER.md` and `docs/rollout-checklist.md` first. Hardware is **rollout phase 6**.
Follow the rollout gates.

## The hard rule

**Data must be 100% correct.** Every trophy is computed by code from verified ESPN data, never typed in by hand.
If a rule can't be computed exactly from the data, it grants nothing. It never guesses.

## What is already built (on `main`)

PRs #13 and #17 are merged.

| Piece | Where |
|---|---|
| 58 awards: id, name, tier, points, steps, cadence, exact rule | `hardware-design/awards-spec.json` |
| Art: Chrome cards and Halo rings (SVG renderers) | `src/components/hardware/hardware-art.ts` |
| `HardwareMark` component (tilt, reduced motion, states) | `src/components/hardware/HardwareMark.tsx` |
| Schema: 9 tiers, award status, `awards`, `award_grants` (with `step`), `site_settings` | `src/db/schema.ts`, `drizzle/0008_hardware_v2.sql` |
| Seeding awards and default settings | `src/db/seed-defaults.ts` |
| Settings: card or ring style, show points to guests | `src/lib/settings.ts` |
| Helpers: points label, held state, tier, award list | `src/lib/hardware.ts` |
| Admin page: style, points for guests, enable/disable/archive each award | `src/app/admin/(secure)/hardware/` |
| Public catalog | `src/app/hardware/page.tsx` |
| Art and admin rules | `hardware-design/HANDOFF.md`, `hardware-design/v2/HANDOFF.md` |

The approved reference page (whole catalog, sort menu, Reveal Tiers, Player Rankings with SAMPLE data) is in the
project files at `hardware/hardware-catalog.html`. A copy is on Eric's PC at
`F:\Eric\league-desk-rebuild\ui-designs\hardware-catalog\`.

**Built Nov 30 (branch `design/ui-round-1`):** the award rules for all 58 awards, Player Rankings on `/hardware`,
trophy cabinets on owner pages, and the admin "Recompute open season" button. See "Status" at the end. This file
now describes the rules as built; the sections below are kept as the specification.

## Eric's decisions (approved Nov 28 to 30, 2026)

- **Awards:** keep all 58. That includes Waiver Wire Steal, Benchwarmer, Tinker Stinker, Goose Egg, and
  Back-to-Back (Legendary, +40).
- **Points:** keep the current values. Sacko is −40, Photo Finish +1, Heartbreaker −1. Ugly Win means a winning
  score that was in the bottom three of the week.
- **Tiers (hidden rank 1 to 9):** Dynasty, All-Pro, Legendary, Contender, Starter, Rookie, Bench, Practice Squad,
  Waiver Wire. Waiver Wire awards are penalties with negative points.
- **Who sees what:**
  - Trophies are visible to everyone.
  - Award points and Hardware Scores are hidden from guests unless an admin turns them on.
  - Every layout must look right with the points hidden.
- **Admin only:**
  - Card or ring style is an admin setting, never a visitor control.
  - So is enable, disable or archive for each award.
    - **Disabled** means paused: no new grants, and owners keep what they earned.
    - **Archived** means the award is hidden from the catalog, and owners who earned it keep it, shown as retired.
- **Earned trophies are permanent.** Disabling, archiving or a new season never removes one.
- **Each season starts fresh:** Player Rankings has a This Season view and an All-Time view.
- **Hardware Score:**
  - It is the sum of the points of everything an owner holds. Each milestone step is its own grant with its own
    points.
  - Ties break by more Champs Cups, then more Runner-up finishes, then fewer Sackos. Still level means a shared rank.

## The award rules (built)

Eric said on Nov 30 to go ahead and build the whole site, so the rules were built ahead of the phase order.

### Where and how

- Put the rules in `src/lib/hardware/rules/`, one module per award or per small family, keyed by the award `id`
  in `awards-spec.json`.
  - `src/lib/hardware.ts` already exists. Either move it to `src/lib/hardware/index.ts` or name the folder
    something else.
- Read data only through `src/lib/data/league.ts`: `verifiedSeasons`, `allVerified`, `loadSeason`,
  `seasonTeamsOf`, `gamesOf`, `lineupsOf`, `picksOf`, `transactionsOf`. Use the analytics in `src/lib/analytics/`
  where they already compute what a rule needs.
- Each rule is a pure function: verified data in, a list of grants out.
- Write grants to `award_grants`:
  - `awardId`, `season`, `week` (the week it happened when there is one, e.g. a season-high game or the week a
    milestone was reached; null otherwise), `clubId`, `ownerId`, `rivalOwnerId` (Landlord only)
  - `step` for milestone ladders (`bronze`, `silver`, `gold`)
  - `reason`, the fact in words, e.g. "Scored 187.42 in week 6"
  - `grantedBy = "rule"`
- Fantasy scores are integer hundredths (centipoints) everywhere; compare them to the hundredth. Award points are
  whole numbers (the Sacko is stored as −40, not −4000).


### Rules the engine follows

1. **Verified seasons only.** Unverified seasons grant nothing. In an open season, only weeks up to its last
   verified week count.
2. **ESPN cross-check.** For every finished season, the computed final must agree with ESPN: the final's winner is
   ESPN's champion with final rank 1, its loser has final rank 2, and some team has ESPN's last-place rank. If not,
   that season grants nothing, it is listed in `site_settings` `hardware_flagged_seasons`, its existing grants are
   hidden from the site (kept in the database), and Data health and Admin home say so.
3. **Incomplete lineups.**
   - Lineup awards use a team-week only when its `*LineupComplete` flag is true. Some 2013 to 2016 weeks are not.
   - Season-long lineup awards (Sharpest Manager, Draft Day King, Waiver Hawk) skip a season with any incomplete
     side, since the totals couldn't be compared fairly.
   - Bench-based awards (Perfect Lineup, Bench Blunder, Benchwarmer, Tinker Stinker, Sharpest Manager) need bench
     data, which ESPN has from 2018 on.
4. **Missing data means no grant, never zero.** `transactionsOf` returns null when moves don't match ESPN's counts
   (before 2018): Trade Baron, Waiver Hawk and Waiver Wire Steal give nothing for that season. Underdog needs a
   projection for every starter on both sides; otherwise that game gives nothing.
5. **Exact ties are shared.** Everyone tied to the hundredth gets the grant.
6. **Locking.**
   - An open season's season and weekly grants are provisional: each run replaces them with what the verified weeks
     now say (only for enabled, non-career awards).
   - A finished, verified, unflagged season is granted once and then locked (`hardware_locked_seasons`); it is never
     recomputed.
   - Career and milestone grants are only ever added, never removed.
   - `revokedAt` / `revokedReason` exist for a correction ESPN itself makes to a past result. Nothing sets them
     automatically; use them only by hand, with an audit entry.
7. **Disabled and archived awards get no new grants.** Existing grants stay.
8. **Thresholds** are set once, on the first run, from finished seasons, and stored with how they were chosen in
   `hardware_thresholds` (Admin › Hardware shows them read-only):
   - Big Number: the 95th percentile of every team score in history (175.50 on Nov 30).
   - Monster Game: 40.00 as proposed; checked against history (2.10% of starts reached it).
   - Career Points steps: the 25th, 50th and 90th percentile of career regular-season points of owners with at
     least three finished seasons, rounded down to the nearest 1,000 (9,000 / 15,000 / 22,000).
   - When a threshold is set, the public catalog drops the "(proposed: …)" note from the award's description.
9. **Tinker Stinker** uses the version that can be computed: a player who started for you last week sat on your
   bench this week, and you lost by less than he scored.
10. **Heartbreaker** is the award once called Robbed (id `heartbreaker`). The "(formerly Robbed)" note is hidden on
    the public site.
11. **Idempotent.** Each grant has a unique `natural_key` (award, step, season, week, club, rival owner); migration
    `0009_hardware_grant_keys` adds it with a unique index and `rival_owner_id` for Landlord. A second run adds
    nothing.

Award ids differ from some names: the Sacko is `the-sacko`, Waiver Wire Steal is `waiver-steal`. The rules are
keyed by id in `src/lib/hardware/rules/` (`season.ts`, `weekly.ts`, `career.ts`).

### Where it runs

- `npm run awards` runs every rule; `npm run awards -- --check` runs only the ESPN cross-check. Stop the site first
  when using PGlite.
- The Tuesday `refresh-season` job runs the rules after a successful refresh.
- Admin › Hardware › "Recompute open season" (owner and editor, audited), and Admin › Data health › "Run award
  rules" (queues the `award-rules` job).

### Tests

- `src/lib/hardware/rules/rules.test.ts`: every award id has a rule; normal cases, exact ties and skipped
  incomplete lineups for the main families. (Grouped by family rather than one file per rule.)
- `src/lib/hardware/engine.test.ts`: on an in-memory database, a second run adds nothing, a paused award gets no
  grant, a season whose final disagrees with ESPN is flagged and hidden.
- History check (Nov 30, local data): `npm run awards -- --check` passes for all 13 finished seasons, 2013 to 2025.

## Status (Nov 30)

First run on the local data: 3,709 trophies across 2013 to 2026, a second run added 0. 2013 to 2025 are locked.

For Eric to look at:
- **Goose Egg (787) and Benchwarmer (377) are frequent.** Both follow the approved rules: most Goose Eggs are
  defences with negative scores and players started on a bye or while hurt; Benchwarmer often fires on a backup QB.
  Tune or pause them in Admin › Hardware if they feel too common.
- **Founder tier (Eric, Nov 30, 2026):** a tier above Dynasty, rank 0, no points. Original moved there and now goes
  only to founding-season owners who still own a team in the newest season. A one-time correction
  (`src/lib/hardware/corrections.ts`) revoked it, with the reason recorded, for founders who had left; after that it
  is permanent like every trophy.
- **Art styles:** Chrome cards and Halo rings, plus four drafts (Rafter banners, Medals, Enamel pins, Plaques) in
  `src/components/hardware/hardware-styles.ts`. Compare them on Admin › Hardware › Compare every style.
- **Card or ring style is owner-only** (Eric, Nov 30). The `site-look` permission; editors keep guest points.
- **Owners with two ESPN accounts** are merged by `ownerMerges` in `leagues/league-of-champs.json` (Eric, Nov 30):
  Jordan Koepke's accounts (including "lil kekee", 2013), and Ryan Six into Ryan Sixwidit. The engine gives an owner each career milestone
  once (`career-*`, `playoff-regular`, `gameball-collector`, `landlord` per rival, `original`, `iron-man`). To add a
  merge, add a line there; it applies at the next start and in every import.
- On the server, the first `npm run awards` sets the thresholds from the server's data (the same data, so the same
  values).

## Working notes

- GitHub works through `gh api` REST only in cloud sessions. `gh pr` and GraphQL are refused there.
- Commit migrations made with `npx drizzle-kit generate`. Its rename prompts need answers, so check the SQL by hand.
- Change nothing that touches production without Eric's go-ahead.
