#!/bin/bash
# Characters, factions and holdings of every Discord-linked player -> the site (POST /api/game/profiles).
# Runs on a game host from cron; reads the game's PostgreSQL through its compose project, read-only.
#   GAME_DIR   the game checkout (compose project), e.g. /home/kcd2server-dev
#   SITE_URL   the site, e.g. http://127.0.0.1:3000 on the same host or https://iron-crown-rp.com
#   GAME_SYNC_TOKEN  the site's .env GAME_SYNC_TOKEN (or SITE_ENV=/home/site/.env to read it from there)
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
: "${GAME_DIR:?GAME_DIR}" "${SITE_URL:?SITE_URL}"
if [ -z "${GAME_SYNC_TOKEN:-}" ] && [ -n "${SITE_ENV:-}" ]; then
	GAME_SYNC_TOKEN=$(grep -E '^GAME_SYNC_TOKEN=' "$SITE_ENV" | cut -d= -f2-)
fi
: "${GAME_SYNC_TOKEN:?GAME_SYNC_TOKEN}"
exec 9>/tmp/game-profile-sync.lock
flock -n 9 || exit 0

tmp=$(mktemp)
trap 'rm -f "$tmp"' EXIT
(cd "$GAME_DIR" && docker compose exec -T db sh -c 'psql -v ON_ERROR_STOP=1 -At -U "$POSTGRES_USER" -d "$POSTGRES_DB" -f -') \
	< "$here/game-profiles.sql" > "$tmp"
python3 -I -c 'import json,sys; d=json.load(open(sys.argv[1])); json.dump({"profiles": d, "prune": True}, sys.stdout)' "$tmp" \
	| curl -fsS --max-time 60 -X POST "$SITE_URL/api/game/profiles" \
		-H "Authorization: Bearer $GAME_SYNC_TOKEN" -H 'Content-Type: application/json' --data-binary @- 
echo
