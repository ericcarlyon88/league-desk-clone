#!/usr/bin/env bash
# One-time setup of a fresh Debian 12 VM, as root: sudo bash setup-vm.sh
# Installs Node 22, Postgres, git and cloudflared; makes the app user, database, folders, env file and services.
# Safe to run again.
set -euo pipefail
cd "$(dirname "$0")"
source ./config.sh

timedatectl set-timezone "$TZ_NAME"
apt-get update
apt-get install -y ca-certificates curl gnupg git postgresql postgresql-contrib jq
if ! command -v node >/dev/null || [[ "$(node -v)" != v22* ]]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi
if ! command -v cloudflared >/dev/null; then
  mkdir -p --mode=0755 /usr/share/keyrings
  curl -fsSL https://pkg.cloudflare.com/cloudflare-main.gpg -o /usr/share/keyrings/cloudflare-main.gpg
  echo "deb [signed-by=/usr/share/keyrings/cloudflare-main.gpg] https://pkg.cloudflare.com/cloudflared bookworm main" > /etc/apt/sources.list.d/cloudflared.list
  apt-get update && apt-get install -y cloudflared
fi

id "$APP_USER" >/dev/null 2>&1 || useradd --system --create-home --shell /bin/bash "$APP_USER"
install -d -o "$APP_USER" -g "$APP_USER" "$APP_DIR" "$APP_DIR/releases" "$APP_DIR/shared" "$APP_DIR/shared/espn-raw" "$BACKUP_DIR"
install -d -m 0750 -o root -g "$APP_USER" /etc/league-desk

# Postgres: a role for the app with peer login over the local socket (no password to keep).
sudo -u postgres psql -tc "select 1 from pg_roles where rolname='$APP_USER'" | grep -q 1 || sudo -u postgres createuser "$APP_USER"
sudo -u postgres psql -tc "select 1 from pg_database where datname='$DB_NAME'" | grep -q 1 || sudo -u postgres createdb -O "$APP_USER" "$DB_NAME"
# The backup check restores into a scratch database, so the app user may create databases.
sudo -u postgres psql -c "alter role $APP_USER createdb" >/dev/null

if [[ ! -f "$ENV_FILE" ]]; then
  cat > "$ENV_FILE" <<ENV
NODE_ENV=production
DATABASE_URL=postgresql:///$DB_NAME?host=/var/run/postgresql
LEAGUE=league-of-champs
BACKUP_DIR=$BACKUP_DIR
BACKUP_BUCKET=$BUCKET
# Failed jobs, failed deploys and failed backups are posted here (ntfy, Discord, Slack webhook, ...).
ALERT_WEBHOOK_URL=
# ESPN cookies for the Tuesday refresh of the current season (see deploy/README.md). Never share these values.
ESPN_S2=
ESPN_SWID=
ENV
  chown root:"$APP_USER" "$ENV_FILE"
  chmod 0640 "$ENV_FILE"
fi

# Read-only deploy key for the private GitHub repo.
KEY="/home/$APP_USER/.ssh/id_ed25519"
if [[ ! -f "$KEY" ]]; then
  sudo -u "$APP_USER" mkdir -p "/home/$APP_USER/.ssh"
  sudo -u "$APP_USER" ssh-keygen -t ed25519 -N "" -C "league-desk-test deploy" -f "$KEY" >/dev/null
  sudo -u "$APP_USER" sh -c "ssh-keyscan github.com >> /home/$APP_USER/.ssh/known_hosts 2>/dev/null"
fi

# Scripts and services.
install -m 0755 ./deploy.sh /usr/local/bin/league-desk-deploy
install -m 0755 ./backup.sh /usr/local/bin/league-desk-backup
install -m 0755 ./restore.sh /usr/local/bin/league-desk-restore
install -d /usr/local/lib/league-desk
install -m 0644 ./config.sh ./alert.sh /usr/local/lib/league-desk/
# The deploy and restore (run as the app user) may restart, stop and start the two app services, and nothing else.
cat > /etc/sudoers.d/league-desk <<SUDO
$APP_USER ALL=(root) NOPASSWD: /bin/systemctl restart league-desk-web league-desk-worker, /bin/systemctl stop league-desk-web league-desk-worker, /bin/systemctl start league-desk-web league-desk-worker
SUDO
chmod 0440 /etc/sudoers.d/league-desk
visudo -cf /etc/sudoers.d/league-desk >/dev/null
for f in ./systemd/*; do install -m 0644 "$f" /etc/systemd/system/; done
systemctl daemon-reload
systemctl enable league-desk-web league-desk-worker league-desk-deploy.timer league-desk-backup.timer
systemctl start league-desk-deploy.timer league-desk-backup.timer

echo
echo "Setup done. Two things for you:"
echo "1. Add this as a read-only deploy key in GitHub (repo Settings > Deploy keys):"
cat "$KEY.pub"
echo "2. Connect the Cloudflare Tunnel: sudo cloudflared service install <token from the Cloudflare dashboard>"
echo "Then publish a release on GitHub (tag v0.1.0). The deploy timer picks it up within 5 minutes."
