# Security policy

HomeDrive protects personal files, so security reports are welcome.

## Reporting a vulnerability

Please do **not** open a public issue (Issues are turned off on purpose). Use GitHub's **Report a vulnerability** button on the repository's **Security** tab to send a private report. Include what you found, how to reproduce it, and what you think the impact is.

You will get an acknowledgement as soon as the maintainer sees it. Please give a reasonable time to fix the problem before telling anyone else.

## Supported versions

Only the latest tagged release receives fixes. Run `sudo ./update.sh` to move to it.

## Design notes

- The app is meant to be reached only over a private [Tailscale](https://tailscale.com) network. The container port is bound to `127.0.0.1`; never forward it through your router or put it behind a public tunnel.
- Passwords use scrypt. Sessions are signed HTTP-only same-site cookies. Optional TOTP 2FA and one-time recovery codes are supported. Login, recovery and setup endpoints are rate limited.
- Files are accessed through validated paths that cannot leave the drive folder; symlinks are not followed outside it.
- The container filesystem is read-only, all Linux capabilities are dropped, and `no-new-privileges` is set.
- Deletes are permanent by design. HomeDrive is not a backup.
