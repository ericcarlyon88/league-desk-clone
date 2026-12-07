# Start a new league from the template

The same code runs any ESPN fantasy football league. Each league is its own copy of the site: its own folder or
server, its own database, its own import. Nothing is shared between leagues except the code, so every fix and
feature reaches all of them.

A fresh copy starts **empty**: no seasons, owners, trophies, articles or names from any other league. Everything the
new league needs is set in the browser, in **Admin › League setup**.

## What is league-specific, and where it lives

| What | Where |
|---|---|
| Site name, league name, tagline, header logo, league trophy name | League setup step 2 (or `leagues/<slug>.json`) |
| Colours (presets or your own, with a live preview) | Admin › Colours |
| Team logos (one SVG per team name; past names get the INACTIVE band on their own) | Admin › Team logos, kept in the league's database (`team_logos`). Without one a team shows its built-in drawing or a monogram. |
| ESPN league ID, first season | League setup step 1 and 4 |
| ESPN cookies for a private league (`espn_s2`, `SWID`) | League setup step 1, kept in the league's own database and never shown again. `ESPN_S2` / `ESPN_SWID` in `.env` still work and are used when none are saved. |
| Which two ESPN divisions get banners and division trophies | League setup step 3 (`divisionNames`) |
| Owner display names, one person with several ESPN accounts | League setup step 5 (`ownerNames`, `ownerMerges`) |
| Playoff round names, article schedule, time zone | `leagues/<slug>.json` |
| Seasons, games, players, trophies, articles, admins, banner colours, hardware look | The league's own database |

What League setup saves sits on top of the league file, so `leagues/template.json` is the base for any new league and
`leagues/league-of-champs.json` keeps working exactly as before.

## Local Setup (Windows / Mac / Linux)

ESPN only answers private leagues to a browser that's signed in, so the first import is easiest on the PC.

```powershell
cd ~/projects
git clone https://github.com/ericcarlyon88/league-desk-clone league-desk-family
cd league-desk-family
npm ci
copy .env.example .env
```

Edit `.env` in that folder:

```
LEAGUE=template
DATABASE_DIR=./data/pg
ESPN_S2=
ESPN_SWID=
```

Leave the cookie lines empty (League setup asks for them) and **never point two leagues at the same `DATABASE_DIR`**.

Then:

```powershell
npm run dev
```

1. The window prints a setup code. Open <http://localhost:8080/admin/setup>, enter it, and make your owner account.
2. Admin home says "No ESPN league connected yet". Open **League setup** and work down the steps:
   1. **Connect to ESPN**: the league ID (or the league's whole ESPN address) and the two cookies. The page has the
      steps for finding them in Chrome or Edge. The site checks with ESPN before it saves anything, then shows ESPN's
      name for the league, its seasons and its team count.
   2. **Name and look**: names, trophy name, an optional SVG logo. Colours are on **Admin › Colours**: pick a
      theme or your own five colours and check the preview.
   3. **Divisions**: the two ESPN divisions that get banners and trophies.
   4. **Import every season**: one season at a time, each checked against ESPN's own totals. The page updates by
      itself while it runs. A season that doesn't match stays off the site and the table says what didn't match.
   5. **Owners**: fix names; merge a person who had more than one ESPN account.
3. Open the site and check it.

The same import still works from the command line (`npm run import -- all`); it uses the ESPN league and cookies
saved in League setup.

## On its own server

Give the new league its own VM, like the test server for the main league (see `deploy/README.md`):

- A new Google Cloud project, VM and backup bucket: copy `deploy/config.sh` values for them before running
  `create-vm.sh` and `setup-vm.sh`.
- Set `LEAGUE_SLUG="template"` in `deploy/config.sh` too, so `setup-vm.sh` writes `LEAGUE=template` into that VM's
  `/etc/league-desk/env`.
- Its own web address through Cloudflare (a new tunnel and Access policy).
- Then sign in and use League setup the same way. A database copied from the PC (backup and restore) brings the
  saved setup and cookies with it.

## Giving a league its own file later

When a league settles, its settings can move from the database into its own file: copy `leagues/template.json` to
`leagues/<slug>.json`, set `slug` and the values from League setup, and set `LEAGUE=<slug>`. Values saved in League
setup still win over the file, so nothing on the site changes when you do this.
