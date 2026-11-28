# League Desk (rebuild)

The new League Desk site for the League of Champs!! fantasy football league. Built and tested locally first, then deployed to a new Google Cloud VM.

## Run it

```bash
npm ci
cp .env.example .env      # optional; defaults work with no setup
npm run dev               # http://localhost:8080
```

With no `DATABASE_URL`, the app uses PGlite (an embedded Postgres) in `DATABASE_DIR`, or in memory if that is empty. Set `DATABASE_URL` to use a real Postgres server; the schema and migrations are the same.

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

Everything league-specific (name, ESPN league id, first season, colors, article schedule) is in `leagues/<slug>.json`. Pick one with `LEAGUE=<slug>` in `.env`. A second league gets its own config file, its own database (`DATABASE_DIR` or `DATABASE_URL`), its own import and its own deploy, with no code changes.
