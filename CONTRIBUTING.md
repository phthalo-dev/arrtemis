# Contributing

## Setup

Requires Node 26 (see `.nvmrc`), pnpm (pinned in `package.json`) and Docker for the dev stack.

There are three ways to run the app locally.

**Mocked backend** (no server, no Docker):

```sh
pnpm install
pnpm dev:mock                        # Vite only; MSW answers /api and /signalr in the browser
```

Any username and password sign in, except the password `wrong`. Choose a scenario with
`?mock=<name>` (stored in `localStorage`) or the palette's `Mock:` commands: `default`,
`radarr-down`, `sonarr-bad-key`, `qbit-bad-login`, `prowlarr-old-version`, `no-services`, `slow`
(1.5 s latency), `session-expired` (next API call returns 401). The handlers live in
`apps/web/src/mocks/` and are only bundled in `mock` mode. The worker script is in
`apps/web/mock-public/`, used as Vite's `publicDir` only in that mode; regenerate it with
`pnpm --filter @arrtemis/web mock:worker` after upgrading `msw`.

**Docker dev stack**:

```sh
pnpm dev:stack                       # Radarr, Sonarr, Prowlarr, qBittorrent in Docker
cp .env.dev.example .env.dev         # points arrtemis at the dev stack
pnpm dev:local                       # server (:3000) and web (Vite) with hot reload
```

**Your real stack** (LAN or Tailscale):

```sh
cp .env.live.example .env.live       # fill in your real URLs and API keys; gitignored
pnpm dev:live
```

Use Tailscale MagicDNS hostnames in `.env.live` to reach the same stack at home and away. For LAN
IPs, keep another file and run `node scripts/dev-env.mjs .env.home`. This is real data: saving a
setting changes your real apps.

The dev stack binds to `127.0.0.1` only (ports 17878, 18989, 19696, 18080) and uses public, seeded
credentials. Never expose it, and never reuse those credentials on a real instance. Its data lives
in `dev/data/` (gitignored).

## Checks

```sh
pnpm typecheck && pnpm lint && pnpm test && pnpm build
```

CI runs the same four commands. Run `pnpm format` to fix formatting.

## Releasing

Rename `## [Unreleased]` in `CHANGELOG.md` to `## [X.Y.Z]`, commit, then tag `vX.Y.Z`. The release
workflow fails before building if that section is missing. Prerelease tags (`v1.0.0-rc.1`) do not
move `:latest`.

## Commits

Use [Conventional Commits](https://www.conventionalcommits.org/): `feat(server): ...`,
`fix(web): ...`, `chore: ...`, `docs: ...`. Keep changes focused, add tests with behavior changes,
and add a line under `Unreleased` in `CHANGELOG.md` for anything user-visible.
