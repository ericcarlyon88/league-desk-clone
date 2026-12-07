#!/usr/bin/env bash
# Pull-deploy, run every 5 minutes by league-desk-deploy.timer as the app user.
# Takes the newest GitHub release tag (vX.Y.Z), builds it in its own folder, migrates, switches, and checks
# /api/health. If the new release isn't healthy within 90 s, it switches back to the previous one and alerts.
# A tag that failed is remembered and never retried; publish a new tag with the fix.
#   league-desk-deploy            deploy the newest tag if it's new
#   league-desk-deploy v0.1.3     deploy that tag now (also to roll back by hand)
set -euo pipefail
source /usr/local/lib/league-desk/config.sh
source /usr/local/lib/league-desk/alert.sh
set -a; source "$ENV_FILE"; set +a

SRC="$APP_DIR/shared/repo.git"
FAILED="$APP_DIR/shared/failed-tags"
LOCK="$APP_DIR/shared/deploy.lock"
exec 9>"$LOCK"
flock -n 9 || { echo "another deploy is running"; exit 0; }
touch "$FAILED"

[[ -d "$SRC" ]] || git clone --quiet --mirror "$REPO" "$SRC"
git -C "$SRC" fetch --quiet --prune --tags origin

want="${1:-$(git -C "$SRC" tag --list 'v*' --sort=-v:refname | head -n1)}"
[[ -n "$want" ]] || { echo "no release tags yet"; exit 0; }
current="none"
[[ -L "$APP_DIR/current" ]] && current="$(basename "$(readlink "$APP_DIR/current")")"
if [[ $# -eq 0 ]]; then
  [[ "$want" == "$current" ]] && exit 0
  grep -qx "$want" "$FAILED" && exit 0
fi
previous="$current"
echo "deploying $want (now running: $previous)"

dir="$APP_DIR/releases/$want"
rm -rf "$dir" && mkdir -p "$dir"
git -C "$SRC" archive "$want" | tar -x -C "$dir"

fail() {
  alert "deploy of $want failed: $1. Running: $(basename "$(readlink "$APP_DIR/current" 2>/dev/null || echo none)")."
  echo "$want" >> "$FAILED"
  exit 1
}
(cd "$dir" && npm ci --include=dev --no-audit --no-fund >/dev/null && npm run build >/dev/null) || fail "build"
# Link the saved ESPN files only after the build: the bundler follows data/espn-raw and refuses a link that leaves
# the release folder, and the build never needs them.
mkdir -p "$dir/data" && ln -sfn "$APP_DIR/shared/espn-raw" "$dir/data/espn-raw"

# Migrations only ever add (drizzle, checked in review), so the previous release still runs on the new schema.
(cd "$dir" && npm run db:migrate >/dev/null) || fail "migration"

switch_to() {
  ln -sfn "$APP_DIR/releases/$1" "$APP_DIR/current.new" && mv -T "$APP_DIR/current.new" "$APP_DIR/current"
  sudo /bin/systemctl restart league-desk-web league-desk-worker 9>&-   # the lock stays with this script, not the services
}
healthy() {
  for _ in $(seq 1 30); do
    if curl -fsS -m 3 http://127.0.0.1:8080/api/health | jq -e '.ok == true' >/dev/null 2>&1; then return 0; fi
    sleep 3
  done
  return 1
}

switch_to "$want"
if healthy; then
  echo "$want is live"
  # Keep the five newest releases.
  ls -1dt "$APP_DIR"/releases/*/ | tail -n +6 | xargs -r rm -rf
  exit 0
fi

if [[ "$previous" != none && -d "$APP_DIR/releases/$previous" ]]; then
  switch_to "$previous"
  healthy && fail "health check; rolled back to $previous" || fail "health check; ROLLBACK TO $previous ALSO UNHEALTHY"
fi
fail "health check, and there is no previous release to roll back to"
