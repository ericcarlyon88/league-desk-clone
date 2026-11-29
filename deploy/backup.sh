#!/usr/bin/env bash
# Nightly backup, run by league-desk-backup.timer as the app user (03:15 league time).
# 1. pg_dump the database.  2. Restore it into a scratch database and compare every season's fingerprint with the
# live one; a backup that doesn't restore identically is not kept.  3. Copy it to the Cloud Storage bucket (off the
# VM; the bucket deletes copies after 30 days).  4. Keep 7 days on the VM.
set -euo pipefail
source /usr/local/lib/league-desk/config.sh
source /usr/local/lib/league-desk/alert.sh
set -a; source "$ENV_FILE"; set +a

stamp="$(date -u +%Y-%m-%dT%H-%M-%SZ)"
file="$BACKUP_DIR/league-$stamp.dump"
tmp="$file.partial"
check_db="${DB_NAME}_restore_check"
trap 'dropdb --if-exists "$check_db" 2>/dev/null || true; rm -f "$tmp"' EXIT
fail() { alert "backup failed: $1"; exit 1; }

pg_dump -Fc --no-owner "$DB_NAME" > "$tmp" || fail "pg_dump"

dropdb --if-exists "$check_db"
createdb "$check_db"
pg_restore --no-owner -d "$check_db" "$tmp" || fail "restore check: pg_restore"
(cd "$APP_DIR/current" && npm run --silent fingerprint -- --compare "postgresql:///$check_db?host=/var/run/postgresql") \
  || fail "restore check: the restored copy differs from the live database"
mv "$tmp" "$file"

gcloud storage cp --quiet "$file" "gs://$BACKUP_BUCKET/$(basename "$file")" || fail "upload to gs://$BACKUP_BUCKET"
find "$BACKUP_DIR" -name 'league-*.dump' -mtime +7 -delete
echo "backup ok: $file (and gs://$BACKUP_BUCKET)"
