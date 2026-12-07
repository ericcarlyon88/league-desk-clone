# Settings shared by the deploy scripts. Edit here, not in the scripts.
PROJECT="league-desk-test-l"
ZONE="us-central1-a"
VM="league-desk-test"
MACHINE="e2-small"
BUCKET="league-desk-test-l-backups"          # Cloud Storage bucket for nightly backups (off the VM)
REPO="git@github.com:ericcarlyon88/League-desk-test.git"
APP_USER="leaguedesk"
APP_DIR="/opt/league-desk"                    # releases/<tag>, current -> releases/<tag>, shared/
ENV_FILE="/etc/league-desk/env"
BACKUP_DIR="/var/backups/league-desk"
DB_NAME="league_desk"
TZ_NAME="America/Chicago"
LEAGUE_SLUG="template"                # leagues/<slug>.json; a new league starts with "template"
