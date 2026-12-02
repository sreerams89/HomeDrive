#!/usr/bin/env bash
# HomeDrive installer for Ubuntu / Debian servers.
#
#   sudo ./install.sh              interactive install
#   sudo ./install.sh --dry-run    show everything it would do, change nothing
#
# What it does: mounts your existing USB drive (never formats or partitions it),
# starts HomeDrive in a locked-down Docker container and publishes it privately
# on your Tailscale network. Run it again at any time; it is safe to repeat.
set -Eeuo pipefail

APP="homedrive"
DEFAULT_PORT=47310
DEFAULT_MOUNT="/mnt/homedrive"
UDEV_RULE="/etc/udev/rules.d/99-homedrive.rules"
FSTAB_TAG="# homedrive"

DRY_RUN=0
ASSUME_YES=0
PORT="$DEFAULT_PORT"
MOUNT_POINT="$DEFAULT_MOUNT"
DRIVE_UUID=""
HD_UID=""
HD_GID=""
SKIP_TAILSCALE=0
IMAGE=""

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

if [[ -t 1 ]]; then
  B=$'\033[1m'; G=$'\033[32m'; Y=$'\033[33m'; R=$'\033[31m'; D=$'\033[2m'; N=$'\033[0m'
else
  B=""; G=""; Y=""; R=""; D=""; N=""
fi

info() { printf '%s\n' "${B}==>${N} $*"; }
ok()   { printf '%s\n' "  ${G}✓${N} $*"; }
warn() { printf '%s\n' "  ${Y}!${N} $*" >&2; }
die()  { printf '%s\n' "${R}Error:${N} $*" >&2; exit 1; }

usage() {
  cat <<EOF
HomeDrive installer

Usage: sudo ./install.sh [options]

  --dry-run            Print what would happen; change nothing.
  --yes                Accept the default answer to every yes/no question.
  --drive-uuid UUID    Use this drive without asking (see: lsblk -o NAME,FSTYPE,SIZE,LABEL,UUID).
  --mount-point PATH   Where the drive is mounted (default: $DEFAULT_MOUNT).
  --port N             Local port (default: $DEFAULT_PORT). Only reachable from this server.
  --uid N --gid N      Run the app as this user/group (default: owner of the drive's files).
  --image NAME         Use a prebuilt image instead of building from source.
  --skip-tailscale     Do not touch Tailscale (you will publish the port yourself).
  -h, --help           Show this help.

The installer never formats, partitions or deletes anything on your drive.
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --dry-run) DRY_RUN=1 ;;
    --yes|-y) ASSUME_YES=1 ;;
    --drive-uuid) DRIVE_UUID="${2:?--drive-uuid needs a value}"; shift ;;
    --mount-point) MOUNT_POINT="${2:?--mount-point needs a value}"; shift ;;
    --port) PORT="${2:?--port needs a value}"; shift ;;
    --uid) HD_UID="${2:?--uid needs a value}"; shift ;;
    --gid) HD_GID="${2:?--gid needs a value}"; shift ;;
    --image) IMAGE="${2:?--image needs a value}"; shift ;;
    --skip-tailscale) SKIP_TAILSCALE=1 ;;
    -h|--help) usage; exit 0 ;;
    *) die "Unknown option: $1 (try --help)" ;;
  esac
  shift
done

[[ "$PORT" =~ ^[0-9]+$ ]] && (( PORT >= 1024 && PORT <= 65535 )) || die "--port must be a number between 1024 and 65535."
[[ "$MOUNT_POINT" == /* && "$MOUNT_POINT" != "/" ]] || die "--mount-point must be an absolute path such as $DEFAULT_MOUNT."
[[ "$MOUNT_POINT" =~ ^/[A-Za-z0-9._/-]+$ ]] || die "--mount-point may only contain letters, numbers, dots, dashes, underscores and slashes."
[[ -z "$HD_UID" || "$HD_UID" =~ ^[0-9]+$ ]] || die "--uid must be a number."
[[ -z "$HD_GID" || "$HD_GID" =~ ^[0-9]+$ ]] || die "--gid must be a number."

[[ "$(uname -s)" == "Linux" ]] || die "HomeDrive's installer only supports Linux."

if [[ $EUID -ne 0 ]]; then
  command -v sudo >/dev/null || die "Run this script as root (sudo ./install.sh)."
  info "Needs administrator rights; asking for sudo."
  exec sudo -E bash "$0" "$@"
fi

TTY=/dev/tty
( : <"$TTY" ) 2>/dev/null || TTY=/dev/stdin

ask() {
  local prompt="$1" default="${2:-y}" reply hint="[Y/n]"
  [[ "$default" == "n" ]] && hint="[y/N]"
  if (( ASSUME_YES )); then
    [[ "$default" == "y" ]]; return
  fi
  read -r -p "  ${prompt} ${hint} " reply <"$TTY" || reply=""
  reply="${reply:-$default}"
  [[ "$reply" =~ ^[Yy] ]]
}

run() {
  if (( DRY_RUN )); then
    printf '%s\n' "  ${D}[dry-run]${N} $*"
  else
    "$@"
  fi
}

write_file() {
  local path="$1" mode="$2" content
  content="$(cat)"
  if (( DRY_RUN )); then
    printf '%s\n' "  ${D}[dry-run] would write ${path}:${N}"
    printf '%s\n' "$content" | sed 's/^/      /'
  else
    ( umask 077; printf '%s\n' "$content" > "$path" )
    chmod "$mode" "$path"
  fi
}

need_pkg() {
  local cmd="$1" pkg="${2:-$1}"
  command -v "$cmd" >/dev/null 2>&1 && return 0
  command -v apt-get >/dev/null || die "Please install '$pkg' and run this script again."
  info "Installing $pkg"
  run env DEBIAN_FRONTEND=noninteractive apt-get install -y "$pkg"
}

printf '\n%s\n' "${B}HomeDrive installer${N}"
printf '%s\n\n' "Your drive's files are never formatted, moved or deleted by this script."
(( DRY_RUN )) && warn "Dry run: nothing will be changed."

# ---------------------------------------------------------------------------
info "Checking this server"
[[ -f "$REPO_DIR/docker-compose.yml" ]] || die "Run install.sh from inside the HomeDrive folder (docker-compose.yml not found next to it)."
command -v python3 >/dev/null || { command -v apt-get >/dev/null && run apt-get install -y python3; }
command -v python3 >/dev/null || (( DRY_RUN )) || die "python3 is required (sudo apt install python3)."
command -v lsblk >/dev/null || die "lsblk was not found (sudo apt install util-linux)."
command -v findmnt >/dev/null || die "findmnt was not found (sudo apt install util-linux)."
command -v curl >/dev/null || need_pkg curl
ok "Linux, root access, tools present"

# ---------------------------------------------------------------------------
info "Docker"
if command -v docker >/dev/null 2>&1; then
  ok "Docker is installed"
else
  warn "Docker is not installed."
  if ask "Install Docker using Docker's official script (get.docker.com)?"; then
    run bash -c 'curl -fsSL https://get.docker.com | sh'
  else
    die "Docker is required. Install it and run this script again."
  fi
fi
if ! (( DRY_RUN )); then
  docker compose version >/dev/null 2>&1 || die "The 'docker compose' plugin is missing. Install docker-compose-plugin and run this again."
  run systemctl enable --now docker >/dev/null 2>&1 || true
fi

# ---------------------------------------------------------------------------
info "Tailscale"
if (( SKIP_TAILSCALE )); then
  warn "Skipping Tailscale as requested."
elif command -v tailscale >/dev/null 2>&1; then
  ok "Tailscale is installed"
else
  warn "Tailscale is not installed."
  if ask "Install Tailscale using Tailscale's official script?"; then
    run bash -c 'curl -fsSL https://tailscale.com/install.sh | sh'
  else
    warn "Continuing without Tailscale. You will need another way to reach port $PORT."
    SKIP_TAILSCALE=1
  fi
fi
if (( ! SKIP_TAILSCALE )) && ! (( DRY_RUN )); then
  if ! tailscale status >/dev/null 2>&1; then
    warn "This server is not signed in to Tailscale yet. A sign-in link will appear; open it in any browser."
    tailscale up
  fi
  ok "Tailscale is connected"
fi

# ---------------------------------------------------------------------------
info "Choosing your hard drive"

# One JSON object per drive. Empty label or mountpoint must not shift later
# fields: a tab-separated line collapses blank columns, and this server's USB
# stick (no volume name, not mounted, model "ProductCode") was saved as
# UUID=ProductCode instead of its real id 76E8-CACF.
detect_drives() {
  python3 - <<'PY'
import json, subprocess, sys

SUPPORTED = {"ext2", "ext3", "ext4", "ntfs", "exfat", "vfat", "btrfs", "xfs"}

def run(*cmd, check=False):
    result = subprocess.run(cmd, capture_output=True, text=True)
    if check and result.returncode != 0:
        sys.stderr.write(result.stderr or f"{cmd[0]} failed\n")
        sys.exit(result.returncode)
    return result.stdout

def clean(value):
    text = "" if value is None else str(value)
    for ch in ("\x1e", "\t", "\r", "\n"):
        text = text.replace(ch, " ")
    return text.strip()

def mountpoint_of(dev):
    direct = clean(dev.get("mountpoint"))
    if direct:
        return direct
    for item in dev.get("mountpoints") or []:
        found = clean(item)
        if found:
            return found
    return ""

def filesystems(node):
    fs = node.get("fstype")
    uuid = clean(node.get("uuid"))
    if fs in SUPPORTED and uuid:
        yield node, fs, uuid
    for child in node.get("children") or []:
        yield from filesystems(child)

raw = run("lsblk", "-J", "-b", "-p", "-o",
          "NAME,TYPE,FSTYPE,SIZE,LABEL,UUID,MOUNTPOINT,MOUNTPOINTS,TRAN,MODEL", check=True)
try:
    tree = json.loads(raw)["blockdevices"]
except (json.JSONDecodeError, KeyError, TypeError) as exc:
    sys.stderr.write(f"Could not read the disk list from lsblk: {exc}\n")
    sys.exit(1)

system_sources = set()
for target in ("/", "/boot", "/boot/efi", "/home", "/var", "/usr", "/opt"):
    src = run("findmnt", "-rno", "SOURCE", "--target", target).strip().split("[")[0]
    if src.startswith("/dev/"):
        system_sources.add(src)
for line in run("swapon", "--noheadings", "--raw", "--show=NAME").split():
    if line.startswith("/dev/"):
        system_sources.add(line)

system_disks = set()
for src in system_sources:
    for row in run("lsblk", "-s", "-r", "-n", "-p", "-o", "NAME,TYPE", src).splitlines():
        parts = row.split()
        if len(parts) == 2 and parts[1] == "disk":
            system_disks.add(parts[0])

seen = set()
for disk in tree:
    if disk.get("name") in system_disks or disk.get("type") != "disk":
        continue
    model = clean(disk.get("model")) or clean(disk.get("tran")) or "disk"
    for dev, fs, uuid in filesystems(disk):
        if uuid in seen:
            continue
        seen.add(uuid)
        print(json.dumps({
            "name": clean(dev.get("name")),
            "fs": fs,
            "size": str(dev.get("size") or 0),
            "label": clean(dev.get("label")),
            "uuid": uuid,
            "mountpoint": mountpoint_of(dev),
            "model": model,
        }, ensure_ascii=False))
PY
}

# Splits one detect_drives JSON line into name fs size label uuid mp model.
# The separator is a non-whitespace character, so blank label and mountpoint
# stay blank instead of sliding the UUID into the wrong column.
load_drive() {
  local record="$1" parsed
  parsed="$(DRIVE_RECORD="$record" python3 - <<'PY'
import json, os, sys
try:
    data = json.loads(os.environ.get("DRIVE_RECORD", ""))
except json.JSONDecodeError as exc:
    sys.stderr.write(f"Could not read a drive entry: {exc}\n")
    sys.exit(1)
keys = ("name", "fs", "size", "label", "uuid", "mountpoint", "model")
fields = []
for key in keys:
    value = data.get(key)
    text = "" if value is None else str(value)
    fields.append(text.replace("\x1e", " "))
sys.stdout.write("\x1e".join(fields))
PY
)" || die "Could not read a drive entry. Nothing was changed."
  IFS=$'\x1e' read -r name fs size label uuid mp model <<<"$parsed"
}

uuid_is_filesystem_id() {
  local uuid="$1"
  # FAT and exFAT volume ids look like 76E8-CACF.
  [[ "$uuid" =~ ^[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}$ ]] && return 0
  # ext4, Btrfs, XFS, and some NTFS ids use the 8-4-4-4-12 form.
  [[ "$uuid" =~ ^[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12}$ ]] && return 0
  # lsblk prints an NTFS serial as 16 hex digits with no dashes, such as 744A3B644A3B21F2.
  [[ "$uuid" =~ ^[0-9A-Fa-f]{16}$ ]] && return 0
  return 1
}

# Never write fstab or udev from a value that is not this device's filesystem id.
confirm_drive_uuid() {
  local uuid="$1" dev="$2" link got want
  if ! uuid_is_filesystem_id "$uuid"; then
    die "'${uuid}' is not a filesystem id for ${dev}. Nothing was changed."
  fi
  link="/dev/disk/by-uuid/${uuid}"
  if [[ ! -e "$link" ]]; then
    die "UUID ${uuid} for ${dev} is not in /dev/disk/by-uuid yet. Unplug the drive, plug it back in, wait a few seconds, and run this again."
  fi
  got="$(readlink -f "$link")"
  want="$(readlink -f "$dev")"
  [[ "$got" == "$want" ]] || die "UUID ${uuid} belongs to ${got}, not ${dev}. Nothing was changed."
}

human_size() { numfmt --to=iec-i --suffix=B "$1" 2>/dev/null || echo "$1 B"; }

drive_list="$(detect_drives)" || die "Could not list the drives on this server."
DRIVES=()
if [[ -n "$drive_list" ]]; then
  mapfile -t DRIVES <<< "$drive_list"
fi

pick_drive() {
  local i=1 line
  if [[ -n "$DRIVE_UUID" ]]; then
    for line in "${DRIVES[@]}"; do
      [[ -n "$line" ]] || continue
      load_drive "$line"
      if [[ "${uuid,,}" == "${DRIVE_UUID,,}" ]]; then CHOSEN="$line"; return 0; fi
    done
    die "No usable drive with UUID $DRIVE_UUID was found."
  fi
  (( ${#DRIVES[@]} > 0 )) || die "No suitable external drive was found. Plug the drive in, wait a few seconds and run this again.
       (Only ext2/3/4, NTFS, exFAT, FAT32, Btrfs and XFS are shown. The server's own disk is always hidden.)"
  printf '\n  %-3s %-12s %-8s %-8s %-18s %s\n' "#" "Device" "Type" "Size" "Name" "Currently"
  for line in "${DRIVES[@]}"; do
    [[ -n "$line" ]] || continue
    load_drive "$line"
    printf '  %-3s %-12s %-8s %-8s %-18s %s\n' "$i" "$name" "$fs" "$(human_size "$size")" "${label:-(no name)}" "${mp:-not mounted}"
    printf '      %s%s · UUID %s%s\n' "$D" "$model" "$uuid" "$N"
    i=$((i + 1))
  done
  printf '\n'
  local choice
  while true; do
    read -r -p "  Which one holds your files? Enter a number: " choice <"$TTY" || die "No answer given."
    if [[ "$choice" =~ ^[0-9]+$ ]] && (( choice >= 1 && choice <= ${#DRIVES[@]} )); then
      CHOSEN="${DRIVES[$((choice - 1))]}"; return 0
    fi
    warn "Please enter a number from the list."
  done
}

CHOSEN=""
pick_drive
load_drive "$CHOSEN"
DEV="$name"
FSTYPE="$fs"
SIZE="$size"
LABEL="$label"
UUID="$uuid"
CURRENT_MP="$mp"
MODEL="$model"
confirm_drive_uuid "$UUID" "$DEV"
ok "Using ${DEV} (${FSTYPE}, $(human_size "$SIZE"), ${LABEL:-no name}, UUID ${UUID})"
printf '  %s\n' "${D}Nothing will be formatted. HomeDrive will only mount this drive and read and write ordinary files on it.${N}"
if (( ! ASSUME_YES )) && ! ask "Continue with this drive?"; then
  die "Cancelled. Nothing was changed."
fi

# ---------------------------------------------------------------------------
info "Preparing the mount (/etc/fstab and udev)"

OWNER_UID="${HD_UID:-${SUDO_UID:-1000}}"
OWNER_GID="${HD_GID:-${SUDO_GID:-1000}}"

case "$FSTYPE" in
  ntfs)
    command -v ntfs-3g >/dev/null || need_pkg ntfs-3g
    FS_FSTAB="ntfs-3g"
    OPTIONS="defaults,nofail,x-systemd.device-timeout=10,uid=${OWNER_UID},gid=${OWNER_GID},umask=022,windows_names,big_writes"
    ;;
  exfat)
    FS_FSTAB="exfat"
    OPTIONS="defaults,nofail,x-systemd.device-timeout=10,uid=${OWNER_UID},gid=${OWNER_GID},umask=022"
    ;;
  vfat)
    FS_FSTAB="vfat"
    OPTIONS="defaults,nofail,x-systemd.device-timeout=10,uid=${OWNER_UID},gid=${OWNER_GID},umask=022,iocharset=utf8,shortname=mixed"
    warn "FAT32 drives cannot store a single file larger than 4 GB (long videos may fail to upload)."
    ;;
  *)
    FS_FSTAB="$FSTYPE"
    OPTIONS="defaults,nofail,x-systemd.device-timeout=10"
    ;;
esac

FSTAB_LINE="UUID=${UUID} ${MOUNT_POINT} ${FS_FSTAB} ${OPTIONS} 0 0 ${FSTAB_TAG}"

if [[ -n "$CURRENT_MP" && "$CURRENT_MP" != "$MOUNT_POINT" ]]; then
  warn "The drive is currently mounted at ${CURRENT_MP} (probably by the desktop)."
  if ask "Unmount it there and mount it at ${MOUNT_POINT} instead?"; then
    run umount "$CURRENT_MP" || die "Could not unmount ${CURRENT_MP}; close anything using it and try again."
  else
    die "Cancelled. Nothing was changed."
  fi
fi

BACKUP="/etc/fstab.homedrive.bak.$(date +%Y%m%d-%H%M%S)"
info "Backing up /etc/fstab to ${BACKUP}"
run cp -p /etc/fstab "$BACKUP"

update_fstab() {
  local tmp
  tmp="$(mktemp)"
  # Replace any earlier HomeDrive line, including one that stored the wrong id.
  awk -v uuid="$UUID" -v mp="$MOUNT_POINT" '
    $0 ~ /# homedrive[[:space:]]*$/ { next }
    index($1, "UUID=") == 1 && substr($1, 6) == uuid { next }
    $2 == mp { next }
    { print }
  ' /etc/fstab > "$tmp"
  printf '%s\n' "$FSTAB_LINE" >> "$tmp"
  cat "$tmp" > /etc/fstab
  rm -f "$tmp"
}
if (( DRY_RUN )); then
  printf '%s\n' "  ${D}[dry-run] would set this line in /etc/fstab (replacing any older line for this drive):${N}"
  printf '      %s\n' "$FSTAB_LINE"
else
  update_fstab
  ok "Added to /etc/fstab (with nofail, so the server still boots without the drive)"
fi

run mkdir -p "$MOUNT_POINT"
run systemctl daemon-reload

MOUNT_UNIT="$(systemd-escape -p --suffix=mount "$MOUNT_POINT" 2>/dev/null || echo "")"
if [[ -n "$MOUNT_UNIT" ]]; then
  write_file "$UDEV_RULE" 644 <<EOF
# Created by HomeDrive. Mounts the drive when it is plugged in and cleans up when it is unplugged.
ACTION=="add", SUBSYSTEM=="block", ENV{ID_FS_UUID}=="${UUID}", TAG+="systemd", ENV{SYSTEMD_WANTS}+="${MOUNT_UNIT}"
ACTION=="remove", SUBSYSTEM=="block", ENV{ID_FS_UUID}=="${UUID}", RUN+="/bin/sh -c 'umount -l ${MOUNT_POINT} 2>/dev/null || true'"
EOF
  run udevadm control --reload-rules
  ok "Plug-and-play rule installed (unplug and replug the drive any time)"
else
  warn "systemd-escape is unavailable; skipping the replug rule. The drive will mount at boot only."
fi

if ! (( DRY_RUN )); then
  if findmnt -rn --mountpoint "$MOUNT_POINT" >/dev/null 2>&1; then
    ok "Already mounted at $MOUNT_POINT"
  else
    info "Mounting the drive"
    if ! mount "$MOUNT_POINT"; then
      if [[ "$FSTYPE" == "ntfs" ]]; then
        warn "Mounting failed. NTFS drives that were not ejected cleanly in Windows are often refused for writing."
        if ask "Mount it read-only for now so you can still browse and download?"; then
          sed -i "\\|^UUID=${UUID} |s|defaults,|defaults,ro,|" /etc/fstab
          systemctl daemon-reload
          mount "$MOUNT_POINT" || die "Still could not mount. Plug the drive into Windows, run chkdsk, then try again (see docs/TROUBLESHOOTING.md)."
        else
          die "Not mounted. Fix the drive (see docs/TROUBLESHOOTING.md) and run this script again."
        fi
      else
        die "Could not mount ${DEV}. Check 'dmesg | tail' and docs/TROUBLESHOOTING.md."
      fi
    fi
    ok "Mounted at $MOUNT_POINT"
  fi
  read -r used avail < <(df -h --output=used,avail "$MOUNT_POINT" | tail -1)
  ITEMS="$(find "$MOUNT_POINT" -mindepth 1 -maxdepth 1 -not -name '.*' 2>/dev/null | head -200 | wc -l | tr -d ' ')"
  ok "Your files are there: ${used} used, ${avail} free, ${ITEMS} items in the top folder"
fi

if [[ -z "$HD_UID" && -z "$HD_GID" ]]; then
  if [[ "$FSTYPE" =~ ^(ntfs|exfat|vfat)$ ]]; then
    HD_UID="$OWNER_UID"; HD_GID="$OWNER_GID"
  elif ! (( DRY_RUN )); then
    HD_UID="$(stat -c %u "$MOUNT_POINT")"; HD_GID="$(stat -c %g "$MOUNT_POINT")"
    if [[ "$HD_UID" == "0" ]]; then
      warn "The drive's top folder belongs to root, so HomeDrive will run as root inside its locked-down container."
      warn "If uploads fail with 'permission denied', see docs/TROUBLESHOOTING.md."
    fi
  else
    HD_UID="$OWNER_UID"; HD_GID="$OWNER_GID"
  fi
fi
HD_UID="${HD_UID:-$OWNER_UID}"
HD_GID="${HD_GID:-$OWNER_GID}"

# ---------------------------------------------------------------------------
info "Configuring HomeDrive"
ENV_FILE="$REPO_DIR/.env"
DATA_DIR="$REPO_DIR/data"

random_code() {
  local alphabet="ABCDEFGHJKLMNPQRSTUVWXYZ23456789" out="" i
  local bytes
  bytes="$(head -c 16 /dev/urandom | od -An -tu1)"
  i=0
  for b in $bytes; do
    out+="${alphabet:$((b % 32)):1}"
    i=$((i + 1))
    (( i % 4 == 0 && i < 16 )) && out+="-"
  done
  printf '%s' "$out"
}

SETUP_CODE=""
if [[ -f "$ENV_FILE" ]] && grep -q '^HOMEDRIVE_SETUP_CODE=' "$ENV_FILE"; then
  SETUP_CODE="$(grep '^HOMEDRIVE_SETUP_CODE=' "$ENV_FILE" | head -1 | cut -d= -f2-)"
fi
[[ -n "$SETUP_CODE" ]] || SETUP_CODE="$(random_code)"

write_file "$ENV_FILE" 600 <<EOF
# Written by install.sh. Safe to edit; run 'docker compose up -d' afterwards.
HOMEDRIVE_DRIVE_PATH=${MOUNT_POINT}
HOMEDRIVE_UID=${HD_UID}
HOMEDRIVE_GID=${HD_GID}
HOMEDRIVE_PORT=${PORT}
HOMEDRIVE_SETUP_CODE=${SETUP_CODE}
${IMAGE:+HOMEDRIVE_IMAGE=${IMAGE}}
EOF
run mkdir -p "$DATA_DIR"
run chown "${HD_UID}:${HD_GID}" "$DATA_DIR"
run chmod 700 "$DATA_DIR"
ok "Settings saved to .env (readable only by root)"

# ---------------------------------------------------------------------------
info "Starting HomeDrive"
cd "$REPO_DIR"
if [[ -n "$IMAGE" ]]; then
  run docker compose pull
else
  run docker compose build
fi
run docker compose up -d --remove-orphans

if ! (( DRY_RUN )); then
  printf '  Waiting for it to start'
  healthy=0
  for _ in $(seq 1 60); do
    if curl -fsS "http://127.0.0.1:${PORT}/api/setup" >/dev/null 2>&1; then healthy=1; break; fi
    printf '.'
    sleep 1
  done
  printf '\n'
  (( healthy )) || die "HomeDrive did not start. Check: docker compose logs --tail 50"
  ok "HomeDrive is running"
fi

# ---------------------------------------------------------------------------
URL=""
if (( ! SKIP_TAILSCALE )); then
  info "Publishing privately on your Tailscale network"
  if (( DRY_RUN )); then
    run tailscale serve --bg --https=443 "http://127.0.0.1:${PORT}"
  else
    SERVE_OUT="$(tailscale serve --bg --https=443 "http://127.0.0.1:${PORT}" 2>&1)" || {
      printf '%s\n' "$SERVE_OUT" >&2
      warn "Tailscale could not publish the app. Most often HTTPS is not enabled for your tailnet yet."
      warn "Open https://login.tailscale.com/admin/dns , turn on MagicDNS and 'HTTPS Certificates', then run:"
      warn "    sudo tailscale serve --bg --https=443 http://127.0.0.1:${PORT}"
    }
    DNS_NAME="$(tailscale status --json 2>/dev/null | python3 -c 'import json,sys; print(json.load(sys.stdin)["Self"]["DNSName"].rstrip("."))' 2>/dev/null || true)"
    [[ -n "$DNS_NAME" ]] && URL="https://${DNS_NAME}"
  fi
fi

# ---------------------------------------------------------------------------
printf '\n%s\n' "${G}${B}HomeDrive is ready.${N}"
if (( DRY_RUN )); then
  printf '%s\n' "That was a dry run. Run again without --dry-run to apply these changes."
  exit 0
fi
printf '\n'
if [[ -n "$URL" ]]; then
  printf '  Open on your phone (with Tailscale turned on):  %s%s%s\n' "$B" "$URL" "$N"
else
  printf '  Local address on this server:  %shttp://127.0.0.1:%s%s\n' "$B" "$PORT" "$N"
fi
printf '  One-time setup code:              %s%s%s\n' "$B" "$SETUP_CODE" "$N"
cat <<EOF

  Next steps
    1. On your phone, install Tailscale and sign in to the same account.
    2. Open the address above and enter the setup code to create your admin login.
    3. Save the recovery codes it shows you.
    4. To add family: invite them to your Tailscale network (Tailscale admin console),
       then add a user for them in HomeDrive (profile menu > Manage users).

  The setup code stops working once the admin account exists.
  Updating later:  sudo ./update.sh        Removing:  sudo ./uninstall.sh
EOF
