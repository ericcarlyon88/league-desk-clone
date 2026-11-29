# alert "<message>": posts to ALERT_WEBHOOK_URL (same as failed jobs), and always logs to the journal.
alert() {
  echo "ALERT: $1" >&2
  if [[ -n "${ALERT_WEBHOOK_URL:-}" ]]; then
    curl -fsS -m 10 -H 'Content-Type: application/json' \
      -d "$(jq -n --arg text "League Desk ($(hostname)): $1" '{text: $text, content: $text}')" "$ALERT_WEBHOOK_URL" >/dev/null || true
  fi
}
