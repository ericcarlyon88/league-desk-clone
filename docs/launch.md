# Going live: League Desk becomes the main site

_Written Dec 7, 2026. This is the step list for phase 8 (Launch) in `docs/rollout-checklist.md`. It moves the site
from the private test address to its public address and retires the old `.us` site. No step needs a code change or a
new server: the site on the test VM **is** the main site; only who can open it and at what address change._

The new address is `fantasy.carlyon.net` (Eric's pick, Dec 6). The old `.us` domain is `carlyon.us`.

What stays exactly as it is: the Google Cloud VM, the database, nightly backups, automatic deploys from releases, the
Tuesday refresh and game-day refreshes, the Discord alerts. The names with "test" in them (Google Cloud project, VM,
backup bucket, GitHub repo) stay too: visitors never see them, a Google Cloud project id can't be renamed, and moving
the VM or bucket would mean a risky copy for no visible gain.

## Before the switch (phase 8 checks)

- [ ] Phone review on Eric's phone.
- [ ] One week side by side with the old site with no data differences. The new address (step 1) can be open
      during this week.
- [ ] Data health page green after the Tuesday refresh.

## 1. Open the new address (about 10 minutes, nothing changes for the test address)

In the Cloudflare dashboard:

1. **Zero Trust → Networks → Tunnels →** the League Desk tunnel **→ Edit → Public hostnames → Add a public hostname.**
   Subdomain `fantasy`, domain `carlyon.net`, service `HTTP` `localhost:8080`. Save. Cloudflare adds the DNS
   record by itself.
2. **Zero Trust → Access → Applications → Add an application → Self-hosted.** Name it `League Desk admin`. Add two
   destinations on the new hostname: path `admin` and path `admin/*`. Policy: **Allow**, include **Emails**, your
   email only (the same as on the test app). Save.

   This keeps everything under `/admin` behind the same Google login as today, in front of the site's own admin
   password, and leaves every other page open to anyone with the link.
3. Leave the existing Access application for `leaguedesk-test.carlyon.net` alone for now.

Check it, in a private (incognito) window:

- `https://fantasy.carlyon.net` opens the home page with **no** login screen.
- `https://fantasy.carlyon.net/admin` shows the **Cloudflare** login screen first. Also try
  `https://fantasy.carlyon.net/admin/health`: same.
- `https://fantasy.carlyon.net/api/health` says ok.

If `/admin` opens without the Cloudflare screen, stop and close the new hostname again (delete it in step 1's list)
until the Access paths are fixed. The site's own admin password still protects it, but it should never be the only
lock.

## 2. Watch that it stays up (about 5 minutes)

The Discord alerts cover failed jobs, deploys and backups, but not "the site is down", because they come from the VM
itself. Add an outside check:

**Google Cloud console** (project `league-desk-test-l`) **→ Monitoring → Uptime checks → Create uptime check.**
Protocol HTTPS, hostname `fantasy.carlyon.net`, path `/api/health`, check every 5 minutes. On the alert step,
create an **Email** notification channel with your address. Free at this size.

## 3. Tell the league

Post the new address in the league chat and on the ESPN league message board. Search engines are asked not to list
the site (it has members' real names), so the link is how people find it.

## 4. Point the old `.us` address at the new site

So old bookmarks keep working while people switch over:

- **If `carlyon.us`'s DNS is on Cloudflare:** open that domain **→ Rules → Redirect Rules → Create rule →**
  template *Redirect from one domain to another*. Match all requests to `carlyon.us`, send them to
  `https://fantasy.carlyon.net/` with status **301**. (Send everything to the home page: the old site's page
  addresses don't match the new site's.)
- **If it isn't:** use the URL forwarding (often called "domain forwarding") page at the company you registered it
  with, permanent (301), to `https://fantasy.carlyon.net/`.

Then **turn off auto-renew** for `carlyon.us` at its registrar. The redirect runs until it expires, and after
that your details leave its WHOIS record. `.us` rules forbid hiding the owner's details, so there's no way to keep
it privately; letting it lapse is the fix.

## 5. Shut down the old site (once the redirect works)

1. Take one last copy of the old site's database and keep it somewhere private (it is not needed by the new site,
   which re-imported every season from ESPN, but it costs nothing to keep).
2. Stop the old site's server or hosting plan and cancel its billing.
3. Archive the old GitHub repo `ericcarlyon88/league-desk` (Settings → Archive): it stays readable, nothing can change.

## 6. Retire the test address (after a week on the new address with no problems)

1. Tunnel **→ Public hostnames →** delete `leaguedesk-test.carlyon.net`. Delete its DNS record if it remains.
2. **Access → Applications →** delete the old application for `leaguedesk-test.carlyon.net`.
3. Tick the last phase 8 box: Eric switches the address over.

## Undo

Every step above can be undone in the same Cloudflare page: deleting the new public hostname takes the site off the
new address instantly, and the test address keeps working until step 6.
