# Troubleshooting

Start here: `docker compose ps` and `docker compose logs --tail 50` (run inside the HomeDrive folder on the server).

## "Drive not connected"

HomeDrive cannot see the hard drive. Check that it is plugged in and powered (USB drives sometimes need their own power adapter), then wait a few seconds. The page reconnects by itself.

If it stays disconnected after you replug:

```bash
findmnt /mnt/homedrive          # should show your drive
sudo systemctl start mnt-homedrive.mount
dmesg | tail -20                # shows USB or filesystem errors
```

If `findmnt` shows the drive but the app still says disconnected, restart the container once: `docker compose restart`. If that is ever needed, check that `/` on the host is a shared mount: `findmnt -o TARGET,PROPAGATION /`. On Ubuntu it normally says `shared`. If it says `private`, run `sudo mount --make-rshared /`.

## The drive is read-only

An NTFS drive that Windows did not eject cleanly is flagged "dirty", and Linux mounts it read-only to protect it. Fix it once:

- Easiest: plug it into a Windows PC, open File Explorer, right-click the drive, **Properties > Tools > Check**, and eject it properly.
- Or on the server: `sudo umount /mnt/homedrive && sudo ntfsfix /dev/sdXN && sudo mount /mnt/homedrive` (replace `sdXN` with your partition from `lsblk`).

Then remove `ro,` from the drive's line in `/etc/fstab` if the installer added it, and run `sudo mount -o remount,rw /mnt/homedrive`.

## Uploads fail with "permission denied" (ext4, Btrfs, XFS drives)

The container runs as the owner of the drive's top-level folder. If your files are owned by different users, either make them yours (`sudo chown -R youruser:youruser /mnt/homedrive`, which only changes ownership, not content) or set `HOMEDRIVE_UID` and `HOMEDRIVE_GID` in `.env` to the owner you want, then `docker compose up -d`.

NTFS, exFAT and FAT32 drives do not have this problem; the installer mounts them so your user owns everything.

## Uploads of big videos fail on a FAT32 drive

FAT32 cannot store a single file over 4 GB. Use an exFAT, NTFS or ext4 drive for large videos. Reformatting erases the drive, so copy your data off first. HomeDrive never does this for you.

## Android says the site can't be reached

Tailscale addresses use MagicDNS. On Android, **Private DNS** can block it.

- Open Android **Settings > Network & internet > Private DNS** and set it to **Off** or **Automatic**, not a custom hostname.
- Make sure the Tailscale app is connected (the key icon in the status bar).
- Make sure MagicDNS and HTTPS Certificates are enabled in the [Tailscale DNS settings](https://login.tailscale.com/admin/dns).

## "tailscale serve" said HTTPS is not enabled

Enable **HTTPS Certificates** in the Tailscale DNS settings, then run:

```bash
sudo tailscale serve --bg --https=443 http://127.0.0.1:47310
tailscale serve status
```

## The installer lists no drives

Only ext2/3/4, NTFS, exFAT, FAT32, Btrfs and XFS partitions are offered, and the server's own disk is always hidden. Plug the drive in, wait ten seconds, check `lsblk -f`, and run the installer again. An encrypted (LUKS) or BitLocker drive must be unlocked and mounted by you first.

## I forgot my password and lost my recovery codes

Use the last-resort command on the server. It does not touch your files:

```bash
cd homedrive
docker compose exec homedrive node scripts/admin-recover.mjs <username>
# lost your authenticator app too?
docker compose exec homedrive node scripts/admin-recover.mjs <username> --disable-2fa
```

It prints a temporary password. Sign in with it and choose a new one.

## I want to use a different port

`sudo ./install.sh --port 48000` (re-running the installer is safe), or edit `HOMEDRIVE_PORT` in `.env`, run `docker compose up -d`, and update the `tailscale serve` target.

## Starting over

`sudo ./uninstall.sh --purge-data` removes the app and its accounts. Your drive's files stay exactly as they were.
