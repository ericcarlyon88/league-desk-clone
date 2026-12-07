# UI Moments test template

A standalone test page (not a change to the live site) that tries interaction patterns from the
[UI Moments gallery](https://guanmo-ai.github.io/ui-moments/) in the League Desk look.

- `index.html`: the page. Open it in a browser; it needs no server.
- `template.html`: the page source. `data.json`: the numbers. `build.ts`: puts them together.
- Rebuild: `npx tsx ui-designs/ui-moments/build.ts`

## The data

Real 2026 numbers, through week 12, copied from the test site's own pages on Dec 5, 2026 (season page standings and
every result, playoff chances page, stats page lineup table). The build checks that the 60 copied games add up to the
site's W-L, points for and points against for all ten teams, and writes nothing if one number disagrees. Points are
integer hundredths throughout. It is a snapshot and does not update.

## Patterns used

| UI Moments pattern | Where | Why it fits a stats site |
|---|---|---|
| Step Track | Season rail under the headline | Shows where the season is at a glance; done weeks open their results |
| Odometer Stepper | Week picker in Results | Rolling digits make stepping through weeks feel like a scoreboard |
| Odometer digits (own) | Headline tiles, every score | Numbers roll in once, then sit still |
| Leaf Tabs | Playoffs / Bye / Title, Points / Result | Sliding segmented control: the site's segmented buttons with motion |
| Tide Progress | Playoff chance orbs | A water level reads as "how full" faster than a bare % |
| Drawer | Team file (bottom sheet on phones, side panel on desktop) | Team detail without leaving the table; swipe down to close |
| Notch Slider | Week slider | Scrub through 12 weeks with one thumb |
| Skeleton loading | Between weeks | What live and slow sections should show while loading |
| Copy Button + Toast | Each matchup | Copy a score line for the group chat |
| Teaching Popover | Lineup table headers | Explains Efficiency, Bench pts lost and the rest in place |
| Plan Picker (radio cards) | Bubble watch | Pick a team, see its playoff, bye and title chances |
| Searchable Combobox | Search (or press /) | Find a team or owner by any part of the name, keyboard first |
| Ink Switch | Labels switch | Turns on the dashed labels naming each pattern, for this review |
| Ripple Pad | Buttons | Tap feedback |
| Accordion | Notes at the end | Smooth open and close |
| Status Dot (Astryx) | Hero status pills, season rail, standings, every result, a legend | One 8px dot, five meanings (positive, warning, negative, info, neutral), always beside words |

Our own additions: last-five form strips, a weekly score sparkline per team (gold dot = best week), a score heat
grid (teams x weeks), and a scroll read meter under the header.

Left out on purpose: decorative ones with no data job (Magnet Grid, Like Burst, Breath Orb, Jelly Cube, Pebble
Rating), and anything that would let visitors change settings (the cards/rings look stays admin-only).

All motion stops for visitors who ask for reduced motion.
