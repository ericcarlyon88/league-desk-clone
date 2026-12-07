# Test server (phase 3)

One e2-small VM in Google Cloud project `league-desk-test-l`, running Postgres, the site and the job worker.
Nothing on it is reachable from the internet directly: the site is published through a Cloudflare Tunnel, behind
Cloudflare Access. Settings are in `deploy/config.sh`.

| What | How |
|---|---|
| Site | `league-desk-web` (Next.js on 127.0.0.1:8080), `JOBS=off` |
| Scheduled jobs | `league-desk-worker` (season refresh Tue 5:00, session clean-up 3:30) |
| Deploys | `league-desk-deploy.timer`, every 5 min: newest GitHub release tag → build → migrate → switch → health check, automatic rollback |
| Backups | `league-desk-backup.timer`, 3:15 nightly: `pg_dump`, restored into a scratch database and compared season by season, then copied to `gs://league-desk-test-l-backups` (kept 30 days) |
| Secrets | `/etc/league-desk/env` on the VM only (root and the app user can read it) |

## First-time setup

1. **Create the VM and bucket.** In the Google Cloud console, open Cloud Shell (top right, `>_`), then:
   ```bash
   git clone https://github.com/ericcarlyon88/League-desk-test.git && cd League-desk-test
   bash deploy/create-vm.sh
   ```
   (The repo is private: Cloud Shell asks you to sign in to GitHub, or upload the `deploy` folder instead.)
2. **Set up the VM:**
   ```bash
   gcloud compute ssh league-desk-test --zone us-central1-a
   cd league-desk-deploy && sudo bash setup-vm.sh
   ```
   It prints a public key. Add it in GitHub: repo **Settings → Deploy keys → Add deploy key**, read-only.
3. **Cloudflare Tunnel and Access.** In the Cloudflare dashboard: **Zero Trust → Networks → Tunnels → Create**,
   copy the install token, and on the VM run `sudo cloudflared service install <token>`. Give the tunnel a public
   hostname (for example `test.<your domain>`) pointing to `http://localhost:8080`, then add an **Access application**
   for that hostname allowing only your email. To make the site public later with only `/admin` protected, see
   `docs/launch.md`.
4. **First release.** On GitHub: **Releases → Draft a new release**, tag `v0.1.0`, Publish. Within 5 minutes the
   VM builds and starts it (`journalctl -u league-desk-deploy -f` on the VM to watch).
5. **Load the verified data.** The VM never calls ESPN for history. It replays the files your PC saved, which
   `npm run check:replay` proved give exactly your database:
   ```powershell
   # on your PC, in F:\Eric\league-desk-rebuild
   gcloud storage cp -r data\espn-raw gs://league-desk-test-l-backups/seed/
   ```
   ```bash
   # on the VM
   sudo -iu leaguedesk
   gcloud storage cp -r gs://league-desk-test-l-backups/seed/espn-raw/* /opt/league-desk/shared/espn-raw/
   cd /opt/league-desk/current && set -a && source /etc/league-desk/env && set +a
   npm run import -- all --offline
   npm run fingerprint
   ```
   Run `npm run fingerprint` on your PC too. Every season's line must be identical.
6. **ESPN cookies:** see the section below.
7. **Owner account:** on the VM (as `leaguedesk`, env loaded as above) `npm run admin -- create eric`, or open
   the site's `/admin` and use the setup code from `journalctl -u league-desk-web`.

## Every day

- **Deploy:** publish a GitHub release with a higher tag (`v0.1.1`, …). A release that doesn't build, migrate or
  pass `/api/health` is rolled back to the previous one, alerted, and never retried.
- **Roll back by hand:** `sudo -u leaguedesk league-desk-deploy v0.1.0`.
- **Check a backup restores:** `sudo -u leaguedesk league-desk-restore` (newest backup, changes nothing).
- **Restore for real:** `sudo -u leaguedesk league-desk-restore <file> --apply` (the old database is kept, renamed).
- **Tags:** plain `vX.Y.Z`. The server deploys the highest version, whatever branch it points at, so a test
  release from another branch goes live too (and is rolled back if it fails).
- **Alerts:** set `ALERT_WEBHOOK_URL` in `/etc/league-desk/env` to a Discord or Slack webhook (the test server
  uses a Discord channel), then `sudo systemctl restart league-desk-web league-desk-worker`. Failed jobs, deploys
  and backups all post there. To check it: `npm run worker -- add test-job '{"fail":true}'` as `leaguedesk` with
  the env loaded; the alert comes after the third try, about 7 minutes later.
- **Update the server's own scripts:** a release updates the site, not the scripts installed in
  `/usr/local/bin` at setup. When a change touches `deploy/*.sh`, after merging run on the VM:
  ```bash
  REPO=/opt/league-desk/shared/repo.git
  sudo -u leaguedesk git -C $REPO fetch -q origin
  for s in deploy backup restore; do
    sudo -u leaguedesk git -C $REPO show main:deploy/$s.sh | sudo tee /usr/local/bin/league-desk-$s >/dev/null
  done
  sudo -u leaguedesk git -C $REPO show main:deploy/alert.sh | sudo tee /usr/local/lib/league-desk/alert.sh >/dev/null
  ```
  (Run git as `leaguedesk`, never as root, and don't use `>` with sudo: it empties the file if git fails.)

## ESPN cookies (decided Nov 29: the server runs the Tuesday refresh)

After setup, put your cookies in the env file on the VM, then restart the worker:
```bash
sudo nano /etc/league-desk/env        # fill in ESPN_S2= and ESPN_SWID=
sudo systemctl restart league-desk-worker
```
The file is readable only by root and the app user, and the VM has no public port. Never paste the values in chat,
commits or logs. When the cookies expire, the refresh fails and alerts you; copy fresh ones from your browser the
same way.
