# Maintainer checklist (read-only public repository)

HomeDrive is meant to be public to read and download, but not editable by others. Do this once, on GitHub, after creating the repository.

## Repository settings

- [ ] **Settings > General > Features:** turn **Issues** off. Also turn off Wikis, Projects and Discussions.
- [ ] **Settings > Collaborators and teams:** make sure nobody else has write access. Keep the list empty.
- [ ] **Settings > Branches > Add rule for `main`:** require a pull request before merging, require status checks (CI), block force pushes and deletions, and include administrators if you want to protect yourself from accidents.
- [ ] **Settings > Actions > General:** set "Fork pull request workflows from outside collaborators" to **Require approval for all outside collaborators**, and set workflow permissions to **Read repository contents** by default.
- [ ] **Settings > Code security:** enable Dependabot alerts and security updates, and **Private vulnerability reporting** (so security reports reach you privately even with Issues off).
- [ ] **Your GitHub account:** turn on two-factor authentication. This is what actually protects the code.
- [ ] Forks are possible on any public repository; the license says forks may not be modified or redistributed. You cannot technically prevent copies of public code.

## Releasing

Friends should install from a tagged release, not from `main`.

```bash
git tag v1.0.0
git push origin v1.0.0
```

The `Release` workflow publishes a GitHub release with a source archive and `SHA256SUMS`, and the `Docker image` workflow publishes a multi-architecture image to `ghcr.io/sreerams89/homedrive:1.0.0`. Install from a release with:

```bash
git clone --branch v1.0.0 --depth 1 https://github.com/sreerams89/HomeDrive.git
```

To let friends use the prebuilt image instead of building on their server, they run `sudo ./install.sh --image ghcr.io/sreerams89/homedrive:1.0.0`.

## License note

`LICENSE` is a custom "view and use only" license written for this project. It is not legal advice; have a lawyer review it if it matters to you. Put your own name on the copyright line.
