# League Desk

The history, stats, articles and hardware of one ESPN fantasy football league, rebuilt so every number matches ESPN exactly.

## Lineups

**Side**:
One team's half of a game in one week: its score and the players it started and benched.
_Avoid_: team-week, entry

**Lineup status**:
Whether a **Side**'s player points can be trusted. Every side is **complete**, **incomplete** or has **no player data**.
_Avoid_: lineup complete flag, verified lineup

**Complete**:
A **Side** whose players' points add up exactly to its score, counting any **Stat correction**. Only a complete side's player points may be shown or totalled.

**Stat correction**:
A change ESPN made to a player's stats after a game was scored, which ESPN left out of the game's score. The score stays the official result and the players keep ESPN's current points; the difference is stored with the **Side** and labelled on the site. It is accepted only when ESPN's game-day stat tally for the team explains it to the hundredth.
_Avoid_: adjustment (ESPN's word for a commissioner's change to a score), score fix

**Incomplete**:
A **Side** whose players come up short of its score because ESPN's pre-2018 history dropped a player who later left the team. The site labels it and never shows or totals its player points.
_Avoid_: partial lineup, missing lineup

**No player data**:
A **Side** in a season where ESPN has no player lines at all. Treated like **Incomplete** for player points, but not labelled.

**Lineup coverage**:
How much player data ESPN has for a whole season: full (starters and bench, 2018 on), starters, partial (starters, with some **Incomplete** sides) or none.
_Avoid_: lineup data level

## Hardware

**Hardware**:
The trophies, medals and banners managers win, awarded by rules over verified results.
_Avoid_: badges, achievements

**Award**:
One kind of **Hardware** in the catalog, with a tier, points and a rule.
_Avoid_: trophy type

**Grant**:
One time a manager won an **Award**: the season (and week), the team and why. Grants are never removed.
_Avoid_: holding, win

**Step**:
A rung (bronze, silver, gold) on a milestone **Award** that is won in stages.
_Avoid_: level

**Banner**:
An **Award** drawn as a hanging banner: League Champions, a division title, or Founder.

**Hardware look**:
How the whole site draws **Hardware**, as an admin set it: the art style, whether points show, and the **Banner** colours.
_Avoid_: hardware settings, theme

## Leagues and setup

**League file**:
`leagues/<slug>.json`, picked with `LEAGUE`: one league's base settings. `template` is the blank one a new league starts from.
_Avoid_: config, settings file

**League setup**:
The values an admin saves in Admin › League setup (ESPN league, cookies, names, divisions, owners). They sit over the **League file** in that league's own database.
_Avoid_: overrides (in talk with Eric), onboarding

**Division slot**:
One of the two fixed places, `east` (left) and `west` (right), that get a banner and a division trophy. Award ids and banner colours use the slot; the league's own division names are shown.
_Avoid_: division key

**Theme**:
The site's colours, saved in Admin › Colours: five chosen colours (page, panels, text, quiet text, accent) and everything worked out from them. No theme saved means the built-in look.
_Avoid_: skin, palette (palette is the worked-out set)
