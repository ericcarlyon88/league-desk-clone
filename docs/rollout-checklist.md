# League Desk rollout: phase exit checks

_Updated Dec 1, 2026. Copied from the [rebuild plan](https://claude.ai/artifact/PBC4UeMLTnbdLqAbCZfTAg) with
today's status. Eric ticks the boxes in the plan himself; a phase starts only after the one before it is ticked.
`[x]` = done and checked, `[ ]` = not yet. Notes in italics say what's known._

## Phase 1. Foundation: complete (Nov 28)

- [x] `npm run dev` starts on Eric's PC and `/api/health` says ok
- [x] CI is green on the pull request
- [x] PR #1 merged to `main`

## Phase 2. Data backbone: complete (Dec 1; the 2013 to 2016 hand fill is skipped by choice)

- [x] All 14 seasons say VERIFIED _(Nov 28; still true after import run 3, Nov 29)_
- [x] Running the import twice gives the same database
- [x] An offline replay from saved files gives the same result as the live import _(check:replay PASS, Nov 29)_
- [ ] Hand-filled lineups load, and any row that doesn't add up exactly is rejected
  _(loader built and tested, PR #2; Eric skipped the 2013 to 2016 fill for now and doesn't count it as a blocker)_
- [x] No player shows as "Player 12345" _(all 23 placeholder names resolved, Nov 29)_
- [x] Transactions imported for every season ESPN has them _(2018 to 2026 match, proven against ESPN's weekly
  rosters, PRs #6 to #10)_
- [x] 2026 refreshes after each week and stays verified _(Dec 1: the server's first automatic refresh, Tue 5:00, imported
  and verified; confirmed by Eric on Data health. From v0.1.13 the week is also refreshed after each set of games.)_
- [x] A backup restores to an identical database
- [x] Spot check: Eric compares three seasons he remembers well against the site _(Dec 1: Eric, "everything looks good")_

## Phase 3. Platform backbone: all server checks passed (Nov 30)

- [x] Eric signs in to the test site; a viewer account can't change anything
- [x] A deploy goes live, and a bad deploy rolls back by itself _(v0.1.4 rolled back to v0.1.3, alert sent)_
- [x] A scheduled test job runs on time; a failing job retries and alerts _(jobs 721 and 722, Discord alerts)_
- [x] Restoring last night's backup on the VM works _(restore check PASS on all 14 seasons)_
- [x] The data health page matches the import results
- [ ] A second league config (the family league) runs as its own site without code changes
  _(not shown yet; the family league's config isn't in the repo. See `family-league-handover.md`)_

Clean-up: disable the `testviewer` account on Admin › Admins.

## Phase 4. Analytics and playoff chances: complete (Dec 1)

- [x] Eric has reviewed the season and owner pages and the numbers match what he knows _(Dec 1)_
- [x] Back-test: teams given about 70% made it about 70% of the time _(Nov 30: every finished season replayed
  from week 7, 800 forecasts. Given 70-80%: made it 73.5%. None of 228 "certain" forecasts wrong. Title chances are
  weak (skill 16%), said on the page. See `docs/backtest-playoff-odds.md`; also on the Playoff chances page.)_
- [x] Clinched and eliminated flags are never wrong in any past season _(Nov 30: proven flags, division-winner
  seeding included; replayed over the last six weeks of every finished season, 265 flags, 0 wrong)_

## Phase 5. Players and live game day: built, checks open (added Dec 1)

- [ ] Eric has reviewed the Players pages and the numbers match what he knows _(Players shipped in v0.1.12)_
- [ ] Player totals add up to every counted team score _(`npm run check:players`, Nov 30: 1,964 team-weeks, 0 off)_
- [ ] A full NFL week of game-day refreshes runs on time on the server: before and after each set of games, then the
  week verified _(shipped in v0.1.13; first full week Thu Dec 3 to Tue Dec 8)_

## Phase 6. Articles on a schedule: built (v0.1.27), checks open

- [ ] Every number and name in a test article is matched to the database (write a draft from Admin › Articles once ANTHROPIC_API_KEY is set)
- [x] An article with a planted wrong number is held, not published (unit test: src/lib/articles/factcheck.test.ts)
- [ ] A full week of slots runs on the test site on time

## Phase 7. Hardware

- [x] Eric approves the catalog and the art direction _(58 awards in 9 tiers, Nov 29; v2 Chrome cards and Halo
  rings, admin page and public page built in PR #13, Nov 30)_
- [x] Every automatic award matches the verified data for every season _(award rules built for all 58 awards,
  Nov 30; `npm run awards -- --check` shows the computed champion, runner-up and last place equal ESPN's in all 13
  finished seasons, 2013 to 2025. Eric still to review the grants on the owner pages.)_
- [ ] Hardware cards flip over to show what each award is for: on hover with a mouse, on tap on a phone _(built Dec 1,
  v0.1.15)_

## Phase 8. Launch

Step by step in `docs/launch.md`: open the public address with only `/admin` behind Cloudflare Access, an uptime
check, redirect and retire the old `.us` site, then retire the test address.

- [ ] Phone layout reviewed on Eric's phone _(every page is built in the app in the round-1 look, Nov 30; checked at
  390 px wide with no sideways scrolling. Waiting for Eric's review on his phone.)_
- [ ] Old and new sites run side by side for one week with no data differences
- [ ] The public address opens without a login; `/admin` still asks for the Cloudflare login (launch steps 1 and 2)
- [ ] Eric switches the address over (the old `.us` address redirects; launch steps 4 to 6)
