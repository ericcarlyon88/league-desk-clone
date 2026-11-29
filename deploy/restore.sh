#!/usr/bin/env bash
# Restores a backup, as the app user. Without --apply it only proves the backup restores (into a scratch
# database, fingerprints compared with the live one). With --apply it replaces the live database.
#   league-desk-restore                          newest backup in the bucket, check only
#   league-desk-restore league-....dump          that backup (bucket or BACKUP_DIR), check only
#   league-desk-restore league-....dump --apply  replace the live database with it (the old one is kept, renamed)
set -euo pipefail
source /usr/local/lib/league-desk/config.sh
set -a; source "$ENV_FILE"; set +a

name="${1:-}"
apply="${2:-}"
[[ "$name" == "--apply" ]] && { echo "name the backup file to apply"; exit 1; }
if [[ -z "$name" ]]; then
  name="$(gcloud storage ls "gs://$BACKUP_BUCKET/league-*.dump" | sort | tail -n1 | xargs basename)"
  [[ -n "$name" ]] || { echo "no backups in gs://$BACKUP_BUCKET"; exit 1; }
fi
file="$BACKUP_DIR/$name"
[[ -f "$file" ]] || gcloud storage cp --quiet "gs://$BACKUP_BUCKET/$name" "$file"
echo "backup: $file"

check_db="${DB_NAME}_restore_$(date +%s)"
createdb "$check_db"
pg_restore --no-owner -d "$check_db" "$file"
echo "restored into $check_db"

if [[ "$apply" != "--apply" ]]; then
  (cd "$APP_DIR/current" && npm run --silent fingerprint -- --compare "postgresql:///$check_db?host=/var/run/postgresql") || true
  dropdb "$check_db"
  echo "Check only: nothing changed. Seasons marked DIFFERENT have changed since this backup was taken."
  exit 0
fi

old="${DB_NAME}_before_$(date +%Y%m%d%H%M%S)"
sudo /bin/systemctl stop league-desk-web league-desk-worker
psql -d postgres -qc "alter database $DB_NAME rename to $old"
psql -d postgres -qc "alter database $check_db rename to $DB_NAME"
sudo /bin/systemctl start league-desk-web league-desk-worker
echo "Live database replaced with $name. The previous one is kept as $old (drop it with: dropdb $old)."
