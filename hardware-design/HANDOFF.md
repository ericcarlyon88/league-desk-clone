# Hardware handoff to the site build (approved by Eric, Nov 28, 2026)

Rollout phase 6 (hardware). Follow the rollout gates: don't start until the earlier phases pass.

## Source files

> **Art update (Nov 30, 2026):** the illustrated marks were replaced by the v2 Chrome cards and Halo rings, now built
> into the site. For anything about how awards are drawn, follow `v2/HANDOFF.md`. The rules, points, tiers and admin
> decisions below still apply.

- `awards-spec.json`: the final 58 awards, each with id, name, tier, pts (milestones also list their step points), cadence, desc (the exact rule) and data tags. It also lists the 9 tiers with their rank, label and accent colour.
- Art: `src/components/hardware/` (see `v2/HANDOFF.md`). Heartbreaker's id is `heartbreaker` (formerly Robbed).
- `hardware-catalog.html`: the approved reference page (all hardware in one grid, sort menu, Reveal Tiers toggle, Player Rankings). Live copy: https://claude.ai/artifact/AQTwaZzURdAPVzFVmewsPQ

## Tiers (hidden rank 1-9)
Dynasty, All-Pro, Legendary, Contender, Starter, Rookie, Bench, Practice Squad, Waiver Wire (penalties, negative points).

## Eric's decisions
- Final list: all 58 awards. This includes the four from the handover (Waiver Wire Steal, Benchwarmer, Tinker Stinker, Goose Egg) and Back-to-Back (Legendary, +40).
- Points: keep the current values (Sacko −40, Photo Finish +1, Heartbreaker −1, Ugly Win = a bottom-three score of the week).
- Art: superseded on Nov 30, 2026 by the v2 cards and rings, which Eric approved.
- Trophies are visible to everyone by default. Award points and Hardware Scores are hidden from read-only guests by default, and an admin setting can show them.
- In the admin panel, each award can be:
  - enabled
  - disabled: paused, so no new grants are made, and anyone who earned it keeps it
  - archived: hidden from the catalog, while the people who earned it keep it, shown as retired
- Earned trophies are permanent and stay with the owner. Disabling an award, archiving it or starting a new season never removes one.
- Each season starts fresh: Player Rankings has a "This Season" view and an "All-Time" view.
- Hardware Score is the sum of the points of everything an owner holds. Each milestone step adds its own points. Ranking ties break by more Champs Cups, then more Runner-up finishes, then fewer Sackos.

## Data rules (HARD RULE: 100% correct)
- Compute awards only over verified seasons. Lineup-based awards need complete lineups for that team-week (`*_lineup_complete`). Skip incomplete team-weeks; don't guess.
- Where ESPN states the answer (champion, final rank, seed, record), the result must match ESPN, or the season's awards stay hidden.
- Awards are computed by code and never typed in by hand. A season's grants are recomputed only while the season is open. Once it is final and verified, they are locked.
- Exact ties to the hundredth are shared.
- The thresholds for Big Number, Monster Game and the Career Points steps are set from league history after the import, then never change.
- Tinker Stinker uses the version that can be computed: a player who started for you last week sat on your bench this week, and you lost by less than he scored.
- Player Rankings must use real grants. The sample data in the reference page is only there to show the layout.
