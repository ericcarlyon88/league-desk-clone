# League Desk: Template Handover & Setup Guide

*This file contains no secrets—it documents where configuration lives and how to launch a new league from this template.*

## 1. Project Overview
League Desk is a self-hosted ESPN fantasy football platform featuring verified historical season imports, advanced analytics, playoff simulations, custom awards/hardware, and scheduled AI recaps. Each league runs as its own isolated instance (its own folder or VM, its own database, and its own ESPN import) driven by `leagues/template.json` or a dedicated `leagues/<slug>.json`.

## 2. Step-by-Step New League Launch

### Phase 1: Local Setup
1. **Prerequisites:** Install **Node.js 20+** and **Git**.
2. **Clone & Install:**
   ```bash
   git clone https://github.com my-league
   cd my-league
   npm ci
   ```
3. **Environment File:**
   Copy `.env.example` to `.env` (`Copy-Item .env.example .env` on Windows PowerShell, or `cp .env.example .env` on Mac/Linux):
   ```env
   LEAGUE=template
   DATABASE_DIR=./data/pg
   ESPN_S2=
   ESPN_SWID=
   ```
   *(Leave `ESPN_S2` and `ESPN_SWID` empty; the browser wizard saves them directly into your league's database. Never share a `DATABASE_DIR` across two leagues.)*
4. **Create Owner Account:**
   * Run `npm run dev` and copy the **one-time setup code** printed in the terminal.
   * Open `http://localhost:8080/admin/setup`, enter the code, and create your primary `owner` account.

### Phase 2: ESPN Connection & Import (`Admin › League setup`)
1. **Connect to ESPN (Step 1):** Enter your ESPN League ID (or full ESPN league URL). For private leagues, paste your `espn_s2` and `SWID` cookies from Chrome/Edge (instructions are shown on the setup page) and verify the connection.
2. **Name & Look (Step 2 & `Admin › Colours`):** Set your site name, league name, tagline, trophy name, optional header SVG logo, and 5 theme colors. Upload custom team SVGs under **Admin › Team logos**.
3. **Divisions (Step 3):** Pick the two ESPN divisions that receive division banners and trophies.
4. **Import Seasons (Step 4):** Import each season one at a time. Every season is verified against ESPN's official totals (`src/lib/verify/season.ts`) before appearing on the public site. *(CLI alternative: stop the dev server first, then run `npm run import -- all`.)*
5. **Owners (Step 5):** Customize owner display names and merge managers who used multiple ESPN accounts across seasons.

### Phase 3: Server Deployment (Optional VM)
1. Configure your own cloud project, VM name, backup bucket, and `LEAGUE_SLUG="template"` in `deploy/config.sh`.
2. Provision the VM following `deploy/README.md` (`create-vm.sh` and `setup-vm.sh`) and point your domain or Cloudflare Tunnel to the web service.
3. Transfer your local database to the VM using `npm run backup` locally and `npm run restore -- <file> <folder>` on the server.
4. *(Optional)* Once settled, copy `leagues/template.json` to `leagues/<slug>.json`, fill in your values, and set `LEAGUE=<slug>` in `.env`.

## 3. Core Architecture & Rules
* **Exact ESPN Accuracy:** Every number on the site and in articles must match ESPN totals. Points are stored as integer hundredths (`src/lib/points.ts`), never floats.
* **Verified Data Only:** Public pages only read verified seasons (`src/lib/data/league.ts`). Incomplete historical lineups are flagged (`*_lineup_complete = false`) rather than summed.
* **Stack:** Next.js 16 (App Router), React 19, Tailwind 4, Drizzle ORM, Zod, Vitest. Uses embedded PGlite when `DATABASE_URL` is unset, or PostgreSQL in production.
* **Single-Process PGlite Rule:** Stop `npm run dev` before running CLI database commands (`npm run import`, `npm run backup`, `npm run awards`, `npm run admin`).

## 4. Key Commands
* `npm run dev` — Start local dev server (`http://localhost:8080`)
* `npm run import -- all` — Import and verify all seasons from ESPN via CLI
* `npm run awards` — Evaluate award rules and grant trophies
* `npm run backup` / `npm run restore -- <file> <folder>` — Back up or restore the database
* `npm run typecheck && npm test && npm run build` — Run typecheck, unit tests, and production build
