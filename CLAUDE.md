# League Desk (rebuild)

Start with `HANDOVER.md`: project state, the hard accuracy rule, the test server, and the front-end design plan.
Phase exit checks are in `docs/rollout-checklist.md`; commands are in `README.md`; the server is in `deploy/README.md`.

- Every number must match ESPN exactly. Read data only through `src/lib/data` and `src/lib/analytics`; points are integer hundredths.
- Never show player points for sides whose lineup is incomplete (`matchups.home_lineup_complete` / `away_lineup_complete` false).
- Work on a branch and open a pull request; Eric merges. Never publish a release or change the server unless asked.
- League-specific settings live in `leagues/<slug>.json` or Admin › League setup (`src/lib/league-setup.ts`), never in code. A new league starts from `leagues/template.json`; see `docs/new-league.md`.
- Every release gets notes first: copy `docs/releases/TEMPLATE.md` to `docs/releases/vX.Y.Z.md`, fill it in from `git log <last tag>..main`, and add it to `docs/releases/README.md`.
