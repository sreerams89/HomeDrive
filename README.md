# HomeDrive

HomeDrive is a private website for the hard drive plugged into a computer at home. Docker runs that website on the home computer. From your phone you open it in the browser, then browse the files already on that drive, upload photos and videos, and share folders with your family.

![HomeDrive: a small computer connected to an external hard drive](docs/homedrive-banner.jpg)

The files stay on that drive. HomeDrive does not upload them to a storage company, and it does not open the drive to the public internet.

There is no HomeDrive app to install from the App Store or Play Store. The only app you install is Tailscale, and Tailscale only connects the phone to the home computer. You can also save the website to the home screen. That icon opens the same website.

- It works in Safari or Chrome on Android and iPhone.
- It uses the drive as it already is. The installer does not format, partition, or rearrange it.
- Unplug the drive and the page says "Drive not connected". Plug it back in and the page sees it again.

> **License:** free for personal, non-commercial use. You may read and run the code but not modify or redistribute it. See [LICENSE](LICENSE).

## Two different logins

HomeDrive uses two logins. They are not interchangeable.

| | Tailscale | HomeDrive |
| --- | --- | --- |
| What it is | The private path from your phone to the home computer | The username and password for the website |
| Where you sign in | The Tailscale app, and the Tailscale website | The HomeDrive page in the browser |
| Which account | The personal Google, Apple, Microsoft, or GitHub account you choose when you create Tailscale | A username you invent after setup, such as `sreeram` |
| Who uses yours | You, on the home computer and on your own phone | You, in the browser |
| A family member | Their own email, after you invite that email | A username you create for them in HomeDrive |

When this guide says "your Tailscale account", it means the personal email you used at [Tailscale's signup page](https://login.tailscale.com/start). When it says "your HomeDrive username", it means the name you choose inside the website after entering the setup code.

## How a visit reaches the drive

The home computer stays on, with the drive plugged into it. HomeDrive runs on that computer and reads and writes the drive.

Your phone cannot open HomeDrive by guessing the computer's address on the internet. HomeDrive listens only on the home computer itself. [Tailscale](https://tailscale.com) is the free app that carries the visit across.

1. You create one Tailscale account and sign the home computer into it.
2. You install the Tailscale app on your phone and sign that app into the same Tailscale account.
3. Tailscale gives the computer a private name, such as `https://homeserver.tail1234.ts.net`. The installer prints the real name.
4. You open that name in the phone browser. The Tailscale app on the phone encrypts the visit and delivers it to HomeDrive.
5. HomeDrive shows the folders on the drive. An upload is written onto the drive.

You do not forward a port on the home router. Someone who has the link but is not signed into your Tailscale network cannot open the page.

```mermaid
flowchart LR
  phone[Phone browser]
  tunnel[Tailscale app]
  site[HomeDrive website in Docker]
  drive[Your hard drive]
  phone --> tunnel --> site --> drive
```

## Before you start

You need:

- An Ubuntu or Debian computer that stays on. This guide calls it the home computer.
- The hard drive plugged into that computer.
- Your phone.
- A Tailscale account.

Create the Tailscale account before you run the installer. Open [https://login.tailscale.com/start](https://login.tailscale.com/start) and continue with a personal Google, Apple, Microsoft, or GitHub account. That sign-in is your Tailscale account. Write down which email you used.

Use a personal address such as Gmail. Tailscale then puts you on the free Personal plan: up to 6 people, for personal use. An email on a company's own domain can start a business trial instead.

## Set up the home computer

Plug in the drive, then on the home computer:

```bash
git clone https://github.com/sreerams89/HomeDrive.git
cd HomeDrive
sudo ./install.sh
```

To install a specific release instead of the latest code, run `git checkout v1.0.0` before `sudo ./install.sh`.

To read what the installer would change, run `sudo ./install.sh --dry-run` first. A dry run writes nothing.

The installer asks a few questions, then does this:

1. Offers to install Docker and Tailscale if they are missing. Docker runs the HomeDrive website on this computer. Tailscale is the private path from your phone. Accept both.
2. If this computer is not signed in to Tailscale yet, it prints a link. Open that link and approve it with **your Tailscale account**, the email from the step above.
3. Lists drives it can use and asks you to pick one. The computer's own system disk is hidden. Nothing on the drive is formatted or deleted.
4. Mounts that drive at `/mnt/homedrive`, including after a reboot, and mounts it again if you unplug it and plug it back in.
5. Builds the website into a Docker container, starts it, and prints two things. Keep both:
   - the address, which looks like `https://homeserver.tail1234.ts.net`
   - a one-time setup code

The setup code works once, to create the first HomeDrive user. After that user exists, the code stops working.

### Two switches in Tailscale

HomeDrive's address only works after two switches are on. Open [Tailscale's DNS page](https://login.tailscale.com/admin/dns) while you are signed in as your Tailscale account, and turn on:

- **MagicDNS**, so the name the installer printed points at your home computer.
- **HTTPS Certificates**, so the phone browser can open that name with a padlock.

Tailscale's certificate list shows the computer's name. Choose a computer name you are willing to have listed there.

## Open HomeDrive on your phone

1. Install the Tailscale app from the App Store or Play Store.
2. In that app, sign in with **your Tailscale account**, the same email you used on the home computer. The app is connected when it says so. This sign-in is not a HomeDrive username. You create that in the next steps.
3. Open the address the installer printed, in Safari or Chrome.
4. Enter the setup code.
5. Choose a HomeDrive username and password. Save the 10 recovery codes on paper or in a photo. There is no email reset. Those codes are the way back in if you forget the password.
6. Optional: save the website to the home screen. In the browser menu, choose **Add to Home screen** on Android, or **Share**, then **Add to Home Screen** on iPhone. The icon opens this website. It does not install a separate app.

From then on, connect the Tailscale app, open the website, and sign in with your HomeDrive username and password.

## Add a family member

Each person needs their own Tailscale sign-in and their own HomeDrive username.

1. On [Tailscale's Users page](https://login.tailscale.com/admin/users), signed in as your Tailscale account, invite their email.
2. They install the Tailscale app and sign in with **that email**, the one you invited. They accept the invite. They do not sign the Tailscale app in with your email.
3. In the HomeDrive website, open the profile menu, choose **Manage users**, and add them. Give them the temporary password. The website asks them to choose their own password at the first sign-in.

For each person you choose whether they can see the shared drive, and whether they may delete shared files. Every person also has a private folder that only they can see.

The free Personal plan covers 6 people in total, including you.

## Day-to-day

Run these on the home computer, inside the HomeDrive folder.

| Task | Command |
| --- | --- |
| Update to the newest version | `sudo ./update.sh` |
| See what it is doing | `docker compose logs -f` |
| Restart | `docker compose restart` |
| Uninstall, leaving the drive's files in place | `sudo ./uninstall.sh` |

Something not working? See [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md).

## What you can do in the website

| | |
| --- | --- |
| Browse | Open any folder on the drive, as a grid or a list, filter by name, see free space |
| Upload | Pick photos and videos from the gallery, or any files, many at once, with progress, cancel and retry |
| Organise | New folder, rename, download, select several items at once |
| View | Full-screen photos, video and audio with seeking, swipe between items |
| Delete | **Permanent.** HomeDrive asks first. Deleting a folder asks you to type its name. There is no trash, and the space is freed immediately |
| Sign in | HomeDrive username and password, optional authenticator-app 2FA, recovery codes, sessions last 30 days |
| Family | You add people. Each person gets a private folder. Access to the shared drive, and permission to delete shared files, are choices you make per person |

## A closer look

- Docker runs the website in one container on the home computer. The container's own disk cannot be changed, and the website runs as the user that owns the files on the drive.
- The drive is mounted at `/mnt/homedrive` on the home computer and shown to the program as `/drive`.
- If that path is an empty folder because the drive is unplugged, HomeDrive says "Drive not connected". It does not save uploads onto the computer's own disk.
- The website's port accepts connections only from the home computer. Tailscale receives the phone visit and passes it to that port.
- Usernames, password hashes, and the session secret are a few kilobytes in the `data` folder next to the program. Your photos and videos are only on the drive.
- An upload is written to a hidden `.homedrive/uploading` folder on the drive, then moved into place when it finishes. Thumbnails are made in memory and are not stored.
- A private folder is `.homedrive/private/<username>` on the drive. The shared view hides `.homedrive` and Windows system folders such as `$RECYCLE.BIN`.

## Security in short

- The page is private: no public port, no router change, and no public tunnel.
- Passwords are hashed with scrypt. The sign-in cookie is signed, HTTP-only, and same-site. Sign-in attempts are rate limited. Actions that change files are checked so another website cannot trigger them.
- Optional authenticator-app 2FA, one-time recovery codes, "sign out other devices", and a security activity log in Settings.
- File paths are checked so a request cannot leave the drive. HomeDrive does not follow a shortcut that points outside the drive.
- To report a security problem, see [SECURITY.md](SECURITY.md).

## Good to know

- **Deletes are permanent.** HomeDrive is not a backup. Keep a second copy of photos that matter.
- A **FAT32** drive cannot hold a single file over 4 GB.
- An **NTFS** drive that was not ejected cleanly in Windows is mounted read-only until it is repaired. The page shows a banner. See [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md).

## Development

```bash
npm install
cp .env.example .env.local      # dev defaults: ./dev-drive and ./.homedrive-data
node scripts/dev-seed.mjs       # creates a sample drive with photos, videos and folders
npm run dev                     # http://localhost:47310
npm run check                   # lint, type-check and tests
```

In development, `HOMEDRIVE_MOUNT_CHECK=off` lets a plain folder stand in for the drive. Leave that unset on the home computer.
