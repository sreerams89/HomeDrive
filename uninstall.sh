#!/usr/bin/env bash
# Remove HomeDrive from this server. Your drive's files are NEVER touched.
#   sudo ./uninstall.sh                 stop HomeDrive and remove its Tailscale and udev settings
#   sudo ./uninstall.sh --remove-mount  also remove the /etc/fstab line and unmount the drive
#   sudo ./uninstall.sh --purge-data    also delete HomeDrive's accounts (data/ folder)
set -Eeuo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$REPO_DIR"

REMOVE_MOUNT=0
PURGE=0
ASSUME_YES=0
while [[ $# -gt 0 ]]; do
  case "$1" in
    --remove-mount) REMOVE_MOUNT=1 ;;
    --purge-data) PURGE=1 ;;
    --yes|-y) ASSUME_YES=1 ;;
    -h|--help) sed -n '2,6p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "Unknown option: $1" >&2; exit 1 ;;
  esac
  shift
done

if [[ $EUID -ne 0 ]]; then
  exec sudo -E bash "$0" "$@"
fi

TTY=/dev/tty
( : <"$TTY" ) 2>/dev/null || TTY=/dev/stdin
ask() {
  local reply
  (( ASSUME_YES )) && return 0
  read -r -p "$1 [y/N] " reply <"$TTY" || reply=""
  [[ "$reply" =~ ^[Yy] ]]
}

echo "This removes the HomeDrive app. The files on your hard drive stay exactly as they are."
ask "Continue?" || { echo "Cancelled."; exit 0; }

PORT="$(grep '^HOMEDRIVE_PORT=' .env 2>/dev/null | cut -d= -f2 || true)"
PORT="${PORT:-47310}"
MOUNT_POINT="$(grep '^HOMEDRIVE_DRIVE_PATH=' .env 2>/dev/null | cut -d= -f2 || true)"

echo "==> Stopping HomeDrive"
if command -v docker >/dev/null 2>&1; then
  docker compose down --remove-orphans || true
fi

if command -v tailscale >/dev/null 2>&1 && tailscale serve status 2>/dev/null | grep -q "127.0.0.1:${PORT}"; then
  echo "==> Removing the Tailscale address"
  tailscale serve --https=443 off || true
fi

if [[ -f /etc/udev/rules.d/99-homedrive.rules ]]; then
  echo "==> Removing the plug-and-play rule"
  rm -f /etc/udev/rules.d/99-homedrive.rules
  udevadm control --reload-rules || true
fi

if (( REMOVE_MOUNT )) && grep -q '# homedrive$' /etc/fstab; then
  echo "==> Removing the drive's /etc/fstab line (backup saved first)"
  cp -p /etc/fstab "/etc/fstab.homedrive.bak.$(date +%Y%m%d-%H%M%S)"
  grep -v '# homedrive$' /etc/fstab > /etc/fstab.new && cat /etc/fstab.new > /etc/fstab && rm -f /etc/fstab.new
  systemctl daemon-reload
  if [[ -n "$MOUNT_POINT" ]] && findmnt -rn --mountpoint "$MOUNT_POINT" >/dev/null 2>&1; then
    umount "$MOUNT_POINT" || echo "    Could not unmount $MOUNT_POINT (still in use). It will be gone after a reboot."
  fi
else
  echo "    The drive's mount settings were kept (use --remove-mount to remove them)."
fi

if (( PURGE )); then
  if ask "Delete HomeDrive's accounts and settings (data/ and .env)? Your drive files are not affected."; then
    rm -rf "$REPO_DIR/data" "$REPO_DIR/.env"
    echo "==> Accounts and settings deleted"
  fi
else
  echo "    Accounts and settings were kept in data/ (use --purge-data to delete them)."
fi

echo "Done. You can delete this folder whenever you like. Nothing on the drive was changed."
