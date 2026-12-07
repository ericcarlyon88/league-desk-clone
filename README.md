# League Desk

A self-hosted ESPN fantasy football league history, stats, awards, and automated recap platform. Built with Next.js and Postgres (or embedded PGlite with zero database setup), and deployable to any Linux VM.

## Run it

1. Clone the repo and install dependencies:
   ```bash
   git clone https://github.com/ericcarlyon88/league-desk-clone.git my-league
   cd my-league
   npm ci
   ```
2. Copy `.env.example` to `.env` (`Copy-Item .env.example .env` on Windows, or `cp .env.example .env` on Mac/Linux). Defaults to `LEAGUE=template`.
3. Start the server with `npm run dev` and open `http://localhost:8080/admin/setup` using the one-time setup code printed in your terminal.
4. Complete **Admin > League setup** to connect your ESPN league ID, cookies (if private), and import seasons. Full guide: `docs/new-league.md`.


```bash
npm ci
cp .env.example .env      # optional; defaults work with no setup
npm run dev               # http://localhost:8080
```

With no `DATABASE_URL`, the app uses PGlite (an embedded Postgres) in `DATABASE_DIR`, or in memory if that is empty. Set `DATABASE_URL` to use a real Postgres server; the schema and migrations are the same.

## Commands

Stop the site before running a command that opens the database (with PGlite, only one process may open it).

| Command | What it does |
|---|---|
| `npm run import -- all` (or `2025`, `2013-2016`, `--offline`) | Import and verify seasons from ESPN; saves every response to `data/espn-raw/` |
| `npm run refresh` | Re-import the current season; keeps the last verified copy if a check fails |
| `npm run gaps -- --checklist` | Write the hand-check list for lineups ESPN's history left short |
| `npm run lineups:load` | Load `data/manual/lineup-fill.csv`; only weeks that then add up exactly are kept |
| `npm run check:replay` | Prove importing twice and replaying the saved files give the same database |
| `npm run backup` / `npm run restore -- <file> <folder>` | Back up (with a restore check) / restore into a new folder |
| `npm run admin -- create <username> [owner\|editor\|viewer]` | Make an admin (the first owner is made this way); also `reset-password`, `list` |
| `npm run worker` | Job worker for a Postgres server (with PGlite the site runs jobs itself; `JOBS=off` turns that off) |
| `npm run check:rosters -- <seasons>` | Replay every move against ESPN's weekly rosters (read-only) |
| `npm run fingerprint` (`-- --compare <url>`) | Print each season's data fingerprint, or compare with another database |

The test server (VM, deploys, backups off the VM) is described in [`deploy/README.md`](deploy/README.md).

## Admin

The first time, open `/admin`: it asks you to create the owner account (username and password), with a one-time setup code that is printed in the window where the site is running. After that, sign in at `/admin/login`. Owners manage admins and backups, editors manage content and run jobs, viewers can only look. Every sign-in and change is in the audit log (`/admin/audit`). `/admin/health` shows each season's checks, the job queue and the last backup. Set `ALERT_WEBHOOK_URL` to get failed jobs posted to a chat or notification service.

Scheduled jobs (league time zone): game-day plan daily 4:00 and 16:00 (from ESPN's NFL schedule: live refresh an hour
before each set of NFL games, live scores about four hours after it, and a season refresh after the week's last game),
season refresh Tuesday 5:00 as the backstop, live rosters daily 7:00, backup daily 3:00, session clean-up daily 3:30.

## Checks

```bash
npm run typecheck
npm test
npm run build
```

## Accuracy rule

Every number on the site and in every article must match ESPN exactly.

- Points are stored as integer hundredths (`src/lib/points.ts`), never floats.
- A season is used only after `src/lib/verify/season.ts` proves its games add up to ESPN's own totals.
- Articles are fact-checked in code; one that fails is held, not published.

## Layout

```
drizzle/            SQL migrations (generated: npm run db:generate)
src/db/             schema, connection (PGlite or Postgres), default rows
src/lib/            league logic, points, verifiers
src/app/            pages: public site, /admin, /api/health
```

## More than one league

Everything league-specific (name, ESPN league id, first season, colors, division and trophy names, article schedule) is in `leagues/<slug>.json`. Pick one with `LEAGUE=<slug>` in `.env`. A second league gets its own database (`DATABASE_DIR` or `DATABASE_URL`), its own import and its own deploy, with no code changes.

A new league starts from the blank `leagues/template.json` (`LEAGUE=template`) and is set up in the browser at **Admin › League setup**: connect the ESPN league (with a private league's cookies), name and look, divisions, import every season, owners. Those values are saved in the league's own database over the file. Step by step: [docs/new-league.md](docs/new-league.md).


