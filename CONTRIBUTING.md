# Contributing

## Setup

Requires Node 26 (see `.nvmrc`), pnpm (pinned in `package.json`) and Docker for the dev stack.

```sh
pnpm install
pnpm dev:stack                       # Radarr, Sonarr, Prowlarr, qBittorrent in Docker
cp .env.dev.example .env.dev         # points arrtemis at the dev stack
set -a && . ./.env.dev && set +a     # export the dev env into this shell
pnpm dev                             # server (:3000) and web (Vite) with hot reload
```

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
