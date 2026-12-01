# Playoff chances back-test

_Run Nov 30, 2026 with `npm run backtest` (stop the site first when using PGlite). Phase 4 exit check: "teams given
about 70% made it about 70% of the time"._

**How:** every finished season (2013 to 2025) replayed week by week from week 7 (the site shows chances from week 8)
to the end of the regular season. Each forecast uses only the games played so far and the remaining schedule, with
the same model the site uses (division winners seeded first). It is judged against ESPN's final playoff seeds and
champion. 800 forecasts, 5,000 runs each.

## Result

- **Playoffs: well calibrated.** Teams given 70% to 80% made it 73.5% of the time (average given 75.6%); 70% to 90%
  together: 85% made it, 82% given. Skill 65% (share of the error of always guessing the league-wide rate that the
  model removes).
- **Never wrong when sure.** 228 forecasts where every run agreed (in every run / out in every run): none wrong.
- **Byes:** skill 76%, no "certain" forecast wrong. Slightly cautious at the top (75% given, 90% happened, on 10
  forecasts).
- **Titles: weak, as expected.** Skill 16%. In the middle range it's overconfident (teams given 20% to 30% won 4% of
  the time, on 72 forecasts from a handful of team-seasons). Fantasy playoffs are single games, close to a coin flip,
  and there are only 13 champions to judge by, so the page says so instead of tuning the model to them.
- **Tuning checked, not changed.** The model pulls each team's scoring toward the league average by 4 weeks of average
  games. Trying 0, 2, 8 and 16 changed playoff skill by under 1.5 points; 0 made one "certain" title forecast wrong.
  Kept at 4.

The site shows the same back-test (coarser bins) on Playoff chances › "How accurate are these chances?", computed once
per server process from the verified seasons.

## Full output

```
Seasons 2013, 2014, 2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025; forecasts after weeks 7 to the end of the regular season; 5000 runs each.

Make the playoffs: 800 forecasts, Brier 0.0844 (always-the-average 0.2440, skill 65.4%); 0 of 228 "certain" forecasts wrong
  given          forecasts  avg given  happened
  0%                    78       0.0%      0.0%
  0-10%                110       3.2%      2.7%
  10-20%                48      15.2%     20.8%
  20-30%                45      24.4%     33.3%
  30-40%                33      34.8%     30.3%
  40-50%                30      44.7%     40.0%
  50-60%                24      54.9%     45.8%
  60-70%                27      65.0%     74.1%
  70-80%                34      75.6%     73.5%
  80-90%                52      85.8%     92.3%
  90-100%              169      97.2%     93.5%
  100%                 150     100.0%    100.0%

First-round bye: 542 forecasts, Brier 0.0376 (always-the-average 0.1573, skill 76.1%); 0 of 248 "certain" forecasts wrong
  given          forecasts  avg given  happened
  0%                   222       0.0%      0.0%
  0-10%                154       2.4%      1.9%
  10-20%                25      14.8%     12.0%
  20-30%                19      24.5%     21.1%
  30-40%                12      36.1%     33.3%
  40-50%                13      45.2%     30.8%
  50-60%                 9      56.3%     55.6%
  60-70%                10      64.2%     70.0%
  70-80%                10      75.3%     90.0%
  80-90%                14      84.8%     92.9%
  90-100%               28      95.8%    100.0%
  100%                  26     100.0%    100.0%

Win the title: 800 forecasts, Brier 0.0779 (always-the-average 0.0930, skill 16.3%); 0 of 101 "certain" forecasts wrong
  given          forecasts  avg given  happened
  0%                   101       0.0%      0.0%
  0-10%                408       3.4%      6.9%
  10-20%               135      14.8%      6.7%
  20-30%                72      24.4%      4.2%
  30-40%                62      35.0%     45.2%
  40-50%                17      43.0%     58.8%
  50-60%                 5      53.6%    100.0%
```
