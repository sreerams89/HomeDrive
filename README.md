# HomeDrive

Your own private "Google Drive" for the hard drive plugged into your home server.

Upload photos, videos and files from your phone, browse the files that are already on the drive, and share it with your family. Everything stays on your own hardware. There is no monthly fee, no cloud, and nothing is reachable from the public internet.

- Works in any phone browser and installs like an app (Android and iPhone), light and dark theme.
- Uses your **existing drive as it is**. It is never formatted, partitioned or reorganised.
- Reached privately over [Tailscale](https://tailscale.com) (free for personal use), so only devices you approve can even see it.
- Uploads stream straight onto the drive. Nothing from your uploads is stored on the server's own disk.
- Unplug the drive and the app says "Drive not connected". Plug it back in and it reconnects by itself.

> **License:** free for personal, non-commercial use. You may read and run the code but not modify or redistribute it. See [LICENSE](LICENSE).

## What you can do

| | |
| --- | --- |
| Browse | Open any folder on the drive, grid or list view, filter by name, see free space |
| Upload | Pick photos and videos from the gallery or any files, many at once, with progress, cancel and retry |
| Organise | New folder, rename, download files, select several items at once |
| View | Full-screen photo viewer, video and audio playback with seeking, swipe between items |
| Delete | **Permanent.** Always asks first with a clear warning. Folders ask you to type their name. Space is freed immediately, there is no trash |
| Sign in | Username and password, optional authenticator-app 2FA, recovery codes, sessions last 30 days |
| Family | The admin adds members. Each person gets a private folder only they can see, plus access to the shared drive if allowed. Members cannot delete shared files unless the admin lets them |

## Install on your server

You need an always-on Ubuntu (or Debian) server with your USB drive attached, and a free [Tailscale account](https://login.tailscale.com/start).

```bash
git clone https://github.com/OWNER/homedrive.git
cd homedrive
sudo ./install.sh
```

Replace `OWNER` with the account that hosts this repository. Prefer a pinned version? Check out a release first: `git checkout v1.0.0`.

The script asks a few questions and then:

1. Installs Docker and Tailscale if they are missing (it asks first).
2. Lists the drives it can see and lets you pick yours. **It never formats or partitions anything**, and it refuses to touch the server's own disk.
3. Backs up `/etc/fstab`, adds a safe `nofail` line so the drive mounts at boot, and installs a udev rule so unplug and replug just works.
4. Builds and starts HomeDrive in a locked-down container.
5. Publishes it privately on your tailnet with `tailscale serve` and prints the address and a **one-time setup code**.

Want to see what it will do first? Run `sudo ./install.sh --dry-run`. Nothing is changed in a dry run.

### One-time Tailscale setting

In the [Tailscale admin console](https://login.tailscale.com/admin/dns), turn on **MagicDNS** and **HTTPS Certificates**. HomeDrive then lives at an address like `https://your-server.your-tailnet.ts.net`. Tailscale's certificate log will list that name, so pick a server name you are happy to have visible.

### First sign-in

1. Install Tailscale on your phone and sign in with the same account.
2. Open the address the installer printed and enter the setup code.
3. Choose a username and password and **save the 10 recovery codes** (screenshot or paper). They are the only way back in if you forget your password, because there is no email.
4. Tap the browser menu and choose **Add to Home screen** (Android) or **Share, then Add to Home Screen** (iPhone).

### Adding family

Your wife, partner or kids each need two things:

1. **Tailscale access.** In the Tailscale admin console, invite them to your tailnet (the free personal plan allows 3 users). They install Tailscale on their phone and sign in **with their own account**, not yours.
2. **A HomeDrive login.** In HomeDrive open the profile menu, then **Manage users**, and add them. Give them the temporary password; HomeDrive makes them pick their own at first sign-in.

Choose per person whether they can see the shared drive, and whether they may delete shared files. Everyone always has a private folder only they can see.

## Day-to-day

| Task | Command |
| --- | --- |
| Update to the newest version | `sudo ./update.sh` |
| See what it is doing | `docker compose logs -f` |
| Restart | `docker compose restart` |
| Uninstall (drive files untouched) | `sudo ./uninstall.sh` |

Something not working? See [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md).

## How it works

- A Next.js web app running in one Docker container (read-only filesystem, no extra Linux capabilities, runs as the user that owns your files).
- Your drive is mounted on the host at `/mnt/homedrive` and bind-mounted into the container with `rslave` propagation, which is why replugging the drive is noticed without any restart.
- The app checks that `/drive` really is a mounted filesystem. A plain empty folder (what you get when the drive is unplugged) is reported as "Drive not connected" instead of silently accepting uploads onto the server's disk.
- The port is bound to `127.0.0.1` only. `tailscale serve` provides HTTPS to devices on your tailnet.
- Accounts and the session secret live in `./data` next to the install (a few kilobytes). Your files live only on the drive.
- Uploads are streamed to a hidden `.homedrive/uploading` folder **on the drive** and renamed into place when complete. Thumbnails are made in memory and never written.
- Each person's private folder is `.homedrive/private/<username>` on the drive. The shared drive hides `.homedrive` and system folders such as `$RECYCLE.BIN`.

## Security in short

- Private by default: no public port, no Cloudflare tunnel, no router changes.
- Passwords are hashed with scrypt; sessions are signed, HTTP-only, same-site cookies; login attempts are rate limited; every state-changing request is checked against cross-site abuse.
- Optional authenticator-app 2FA, one-time recovery codes, "sign out other devices", and a security activity log in Settings.
- Paths are validated so nobody can escape the drive folder, and symlinks are never followed out of it.
- Report problems privately: see [SECURITY.md](SECURITY.md).

## Important notes

- **Deletes are permanent** and cannot be undone. HomeDrive is not a backup. If the photos matter, keep a second copy of the drive somewhere else.
- Drives formatted as **FAT32** cannot hold single files over 4 GB.
- An **NTFS** drive that was not ejected cleanly in Windows is mounted read-only until it is repaired. The app shows a banner when that happens (see troubleshooting).

## Development

```bash
npm install
cp .env.example .env.local      # dev defaults: ./dev-drive and ./.homedrive-data
node scripts/dev-seed.mjs       # creates a sample drive with photos, videos and folders
npm run dev                     # http://localhost:47310
npm run check                   # lint, type-check and tests
```

In development `HOMEDRIVE_MOUNT_CHECK=off` lets a plain folder act as the drive. Never set that in production.
