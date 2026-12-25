# Releasing

Releases run automatically on every merge to `main` via GitHub Actions
(`.github/workflows/release.yml`) and `semantic-release`. Versions follow
conventional commits: `fix:` -> patch, `feat:` -> minor, `feat!:` or
`BREAKING CHANGE:` -> major. npm publishing uses trusted publishing (OIDC):
no `NPM_TOKEN` secret is stored.

## First publish: 3 steps for Lewis

1. Create an npm account and log in: `npm login`, then verify `npm whoami`.
2. Create the `gtrends-api` package on npm (or let the first release create
   it) and, under the package settings, add a **trusted publisher**: GitHub
   Actions, repository `lewisdonovan/gtrends-api`, workflow
   `.github/workflows/release.yml`, environment empty.
3. Merge the first release commit to `main` (this PR, or any `feat:`/`fix:`
   PR). CI runs `semantic-release`, which publishes to npm with provenance
   and creates the GitHub Release. If it fails on the first run, check the
   Actions log: the usual cause is a missing trusted publisher entry.

After that, releases are automatic. Never publish from a laptop.
