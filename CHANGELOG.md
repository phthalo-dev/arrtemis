# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project
adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

Before tagging a release, rename `## [Unreleased]` to `## [X.Y.Z]` (the release workflow takes its
notes from that section and fails if it is missing), then add a fresh `Unreleased` heading.

## [Unreleased]

### Added

- Hono server that proxies Radarr, Sonarr, Prowlarr and qBittorrent. API keys and the qBittorrent
  password stay on the server and are never sent to the browser.
- Service discovery with version checks (Radarr >=5, Sonarr >=4, Prowlarr >=1, qBittorrent >=5).
- Password login with stateless signed session cookies and login rate limiting, or `AUTH=none`.
- Live updates over a WebSocket, including a SignalR proxy for the \*arr apps.
- Typed \*arr and qBittorrent client packages, generated from pinned OpenAPI schemas.
- Vite and React single-page app with a dark-first theme, command registry and a generic provider
  settings form (secrets stay masked on save).
- Sub-path deployments through `BASE_PATH` and reverse proxy support through `TRUST_PROXY`.
- `hash-password` subcommand for generating `AUTH_PASSWORD_HASH` values.
- Multi-arch (amd64, arm64) Docker image for GHCR, running as a non-root user with a health check.
- Dev stack (`pnpm dev:stack`) with pinned Radarr, Sonarr, Prowlarr and qBittorrent containers,
  bound to localhost only.
