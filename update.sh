#!/usr/bin/env bash
# Update HomeDrive to the newest version. Your drive, accounts and settings are kept.
#   sudo ./update.sh            pull the latest code, rebuild, restart
#   sudo ./update.sh --no-pull  rebuild and restart the code you already have
#   sudo ./update.sh --ref v1.2.0   switch to a specific release tag
set -Eeuo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$REPO_DIR"

PULL=1
REF=""
while [[ $# -gt 0 ]]; do
  case "$1" in
    --no-pull) PULL=0 ;;
    --ref) REF="${2:?--ref needs a tag}"; shift ;;
    -h|--help) sed -n '2,6p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "Unknown option: $1" >&2; exit 1 ;;
  esac
  shift
done

if [[ $EUID -ne 0 ]]; then
  exec sudo -E bash "$0" "$@"
fi

[[ -f .env ]] || { echo "No .env found. Run ./install.sh first." >&2; exit 1; }

if (( PULL )); then
  if [[ -d .git ]]; then
    echo "==> Fetching the latest version"
    git fetch --tags --quiet origin
    if [[ -n "$REF" ]]; then
      git checkout --quiet "$REF"
    else
      git pull --ff-only --quiet
    fi
    echo "    Now at: $(git describe --tags --always 2>/dev/null || git rev-parse --short HEAD)"
  else
    echo "This folder is not a git checkout, so it can't pull updates by itself."
    echo "Download the newest release, unpack it over this folder (keep .env and data/), then run: sudo ./update.sh --no-pull"
    exit 1
  fi
fi

echo "==> Rebuilding"
if grep -q '^HOMEDRIVE_IMAGE=.' .env; then
  docker compose pull
else
  docker compose build --pull
fi
docker compose up -d --remove-orphans
docker image prune -f >/dev/null 2>&1 || true

PORT="$(grep '^HOMEDRIVE_PORT=' .env | cut -d= -f2 || true)"
PORT="${PORT:-47310}"
printf 'Waiting for it to start'
for _ in $(seq 1 60); do
  if curl -fsS "http://127.0.0.1:${PORT}/api/setup" >/dev/null 2>&1; then
    printf '\nHomeDrive is up to date and running.\n'
    exit 0
  fi
  printf '.'
  sleep 1
done
printf '\nIt did not come back. Check: docker compose logs --tail 50\n' >&2
exit 1
