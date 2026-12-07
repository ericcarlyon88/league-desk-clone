# Handover: new-league template, League setup and Colours

_Written Dec 7, 2026. No secrets here: it says where each one lives, never its value._

Give this file to a new Claude Code session working on making League Desk run a second league (Eric's private ESPN
league) or on the admin tools for setting up and styling a league. Read `HANDOVER.md` first for the project as a
whole and its hard rule. This file covers only the template work.

---

## 1. What Eric asked for

> "I want to use everything we've made on a private espn league. Please provide the base template and a walk through
> screen to import my other league." (Dec 6)
>
> "Ideally, I'd like a full admin center where it's easier to customize color themes to better fit the new league."
> (Dec 7)

The reading taken (and told to Eric): **a separate copy of the site for each league**, not one site hosting two. Each
copy has its own folder or server, its own database and its own import; the code is shared. The other league is
probably the family league "Live.Work.Pretend.Play" (ESPN league 243008, private), but nothing in the code assumes it.

How to talk to Eric: he isn't a coder. Ask only about what he'd see on the site, in plain words, and make
under-the-hood choices yourself (project memory: `eric-working-preferences`). He checks a change by looking at the
test site. He merges fast: once a PR merges, start a new branch from `main` rather than pushing to the merged one.

## 2. Where it stands

| | |
|---|---|
| PR | [#75](https://github.com/ericcarlyon88/League-desk-test/pull/75), branch `claude/project-thread-r63vwu`. CI green on the first push. Waiting on Eric's merge. |
| Release | None yet. Release notes go in `docs/releases/` first (see `CLAUDE.md`); never publish without Eric asking. |
| Migrations | None. Everything new is stored in the existing `site_settings` table. |
| Tested | typecheck, unit tests (new: `src/lib/league-setup.test.ts`, `src/lib/theme.test.ts`, division names in `rules.test.ts`), production build, a 298-page before/after crawl, a fresh template copy driven in a browser. |
| **Not tested** | A real ESPN connection and import: cloud sessions can't reach ESPN. The first real run must happen on Eric's PC (section 5). |

## 3. What was built

### Blank template
`leagues/template.json` (`LEAGUE=template`): no ESPN league (`espnLeagueId: ""`), no owners, no logo, generic names,
default playoff round names, the usual article schedule. A copy on it starts empty: Home says "This site is new…",
the footer says no league is connected, and the ESPN jobs (refreshes, game-window planning) skip quietly instead of
failing and alerting.

### Admin › League setup (`/admin/league-setup`)
One page, six numbered steps, each saving on its own (owner accounts only; others can look):

1. **Connect to ESPN**: league ID (or the whole league address), `espn_s2` and `SWID` with click-by-click steps for
   Chrome/Edge. Checked with ESPN (`src/lib/espn/probe.ts`) **before** anything is saved; shows ESPN's league name,
   seasons and team count. The first connect also fills the league name and the two division names from ESPN.
2. **Name and look**: site name, league name, tagline, league trophy name, optional SVG logo (checked by `cleanSvg`:
   no scripts, event handlers or outside links). Colours moved to their own page.
3. **Divisions**: which two ESPN divisions are the left and right **division slots** (banners, division trophies).
4. **Import every season**: queues one `import-season` job per season, then `setup-finish` (player names, owner
   names and merges, award rules). Same importer and verifier as the main league; a season that doesn't match ESPN
   stays hidden and the table shows why. The page reloads itself every 15 s while jobs run.
5. **Owners**: display names, and "Same person as" merges (uses the existing `applyOwnerMerges`, which moves teams
   and trophies). A merge is undone only by editing the league file and re-importing.
6. **Check the site**: links and reminders (award rules, article key, cookie freshness).

### Admin › Colours (`/admin/theme`)
Eight presets plus five colour pickers (accent, page, panels, text, quiet text), a live preview of the site's main
pieces, and six readability checks. Saving is refused if any check fails (Eric's rule: contrast at least 4.5 to 1).
Everything else (raised boxes, borders, control outlines, hover colours, and a darker accent for the light "paper"
look) is worked out in `src/lib/theme.ts`. "Go back to the built-in colours" deletes the saved theme. Tier colours and
win/loss colours never change, so they keep their meaning.

### League-specific text taken out of code
- Division names: new `divisionNames` (default East/West) in the league file and League setup. Award ids and banner
  colour settings keep the fixed slots `east`/`west`, so nothing stored changed. Text goes through
  `src/lib/hardware/league-names.ts` (`relabelDivisions`, `renamedDivision`).
- League trophy: new `trophyName` (default "The Champs Cup"; the template says "The League Cup"). `relabelTrophy`,
  `trophyPlural`. New installs seed award names and rules with the league's names; renaming in League setup rewrites
  them in the `awards` table.
- "2013 to 2016" incomplete-lineup notes are now worked out from the data (`incompleteYearsText` in
  `src/lib/data/lineup-status.ts`) and only shown when a season really has incomplete lineups.

## 4. How it works (for the code)

| File | What it does |
|---|---|
| `src/config/league.ts` | `LeagueConfig` (+ `divisionNames`, `trophyName`, empty `espnLeagueId` allowed), `LeagueOverrides`, `league()` = file with saved values on top (cached by version), `espnLeagueId()`, `isConnected()`, `cleanSvg()`. Overrides live on `globalThis` because Next.js can load the module twice. |
| `src/lib/league-setup.ts` | Reads and saves `site_settings` keys `league_setup`, `espn_cookies`, `league_setup_probe`, `site_theme`. `loadLeagueSetup(db)` puts them in force for the process. `espnAuth()`: saved cookies, else `ESPN_S2`/`ESPN_SWID`. `leagueOwners()`. |
| Who calls `loadLeagueSetup` | `getOpenDb()` (web server, before `seedDefaults`), every worker tick (`src/lib/jobs/inline.ts`, `scripts/worker.ts`), and the scripts that read league settings (`import-espn`, `live`, `lineup-gaps`, `award-rules`, `season-honours`). A new script that reads `league()` after opening the database must call it too. |
| `src/lib/espn/probe.ts` | Connection check: `parseLeagueId`, `readProbe`, `probeLeague` (this season, then last). |
| `src/lib/jobs/handlers.ts` | New jobs `import-season` and `setup-finish`; ESPN jobs return `{ skipped }` until connected. |
| `src/app/admin/(secure)/league-setup/` | The page and its server actions (audited). |
| `src/lib/theme.ts`, `src/app/admin/(secure)/theme/` | Theme maths (mix, contrast, palette, CSS) and the Colours page. |
| `src/app/layout.tsx` | Adds a `<style id="ld-theme">` (`:root{…}` and `html[data-theme="paper"]:root{…}`) only when a theme is saved, and the theme's page/text/accent on `<html>`. Nothing is added for the built-in look. |
| `docs/new-league.md` | Eric-facing steps: new folder, `.env`, first sign-in, League setup; own server via `deploy/config.sh` `LEAGUE_SLUG`. |

Rules kept: every number still comes from the verified importer; player points of incomplete sides are still never
shown; secrets are never rendered back (the page only says where cookies come from).

## 5. Next steps

1. **Eric merges PR #75.** Then the test site (main league) should look the same plus two admin tabs (Colours,
   League setup). Ask him to check it on his phone.
2. **First real import, on Eric's PC** (ESPN needs his signed-in browser's cookies): follow `docs/new-league.md`. A
   new folder (e.g. `F:\Eric\league-desk-family`), `.env` with `LEAGUE=template` and its own `DATABASE_DIR`, then
   `npm run dev`, `/admin/setup`, `/admin/league-setup`. A cloud session can drive this through a Remote Control
   session on his PC; read the import table afterwards and report any season that didn't verify, with its reasons.
3. **Watch for on the first real league**:
   - ESPN's `previousSeasons` might not list every year; the import step lets him change the first season.
   - A league with no divisions, or more than two: only two slots get banners (by design; tell Eric if it matters).
   - Seasons before 2018 may come back with incomplete lineups, like the main league's 2013 to 2016. That's expected
     and labelled.
   - `firstSeason` drives the Founder award; check it after the import.
4. **Its own server**, if Eric wants one: new GCP project, VM, bucket and Cloudflare tunnel like the test server;
   `LEAGUE_SLUG="template"` in `deploy/config.sh`. Never change a server without Eric asking.
5. **Possible follow-ups** (ask Eric in plain terms first): fonts as part of the theme; a light-look theme editor
   (today only its accent follows the theme); per-league award picks (turning awards off already works in Admin ›
   Hardware); a header logo maker for leagues without an SVG; the "current week" chip and the League of Champs logo
   still use gold whatever the theme.

## 6. Skills

### In the repo (`.claude/skills/`, from mattpocock/skills)
| Skill | Use it when |
|---|---|
| `handoff` | Ending a session mid-way: write the next handover (update this file rather than starting another). |
| `domain-modeling` | Naming things or editing `GLOSSARY.md` (this work added League file, League setup, Division slot, Theme). |
| `codebase-design` | Changing where League setup values are loaded or how `league()` layers them (a seam worth keeping deep). |
| `improve-codebase-architecture` | A wider review, e.g. if a third league or a multi-league site is ever wanted. |
| `grilling` / `grill-with-docs` | Only for a plan Eric wants stress-tested. He didn't follow technical design questions, so keep any grilling about what he'd see. |

### Built into Claude Code (no install)
| Skill | Use it when |
|---|---|
| `run` | Starting the app to see a change (`npm run demo:seed` gives a sample league; see `HANDOVER.md`). |
| `code-review` | Before opening a PR on this work (the import and setup paths touch every league's data). |
| `security-review` | Any change to how cookies or uploads are handled (`src/lib/league-setup.ts`, `cleanSvg`). |
| `design:accessibility-review` | Changing the Colours page, the theme maths, or adding presets. |
| `design:design-critique`, `design:ux-copy` | Wording or layout of the setup walkthrough for Eric. |

### Suggested skills to add (none exist yet)
- **`league-desk-compare-crawl`**: the "renders the same" check used here: seed the sample league
  (`npm run demo:seed`, `npm run awards`), production build, crawl every same-site link before and after, and diff with
  React ids (`_R_…_`) and `<!-- -->` markers stripped. Every refactor needs it and it was rebuilt by hand twice.
- **`league-desk-new-league`**: walks a session through standing up a league copy on Eric's PC with Remote Control,
  running League setup, and reading back the import table.
- **`league-desk-release`**: the release-notes routine from `CLAUDE.md` (template, `git log <last tag>..main`,
  README index, tag rules: plain `vX.Y.Z` only, above `v0.1.4`).
- **`espn-fixture`**: build an ESPN-shaped response for tests (members, divisions, `previousSeasons`, schedule) so
  importer and probe tests don't each hand-roll one.
