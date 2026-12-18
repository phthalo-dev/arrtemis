# arrtemis

arrtemis is a public, open-source web UI that replaces the separate interfaces of Radarr, Sonarr,
Prowlarr and qBittorrent with one fast, cohesive app. It runs as a single container: a Hono server
that proxies your existing services (keeping their API keys and passwords server-side) and serves a
Vite/React single-page app.

<!-- TODO: add a screenshot (docs/screenshot.png) once the UI settles. -->

> Screenshot placeholder.

## Quick start

1. Copy [`docker-compose.example.yml`](docker-compose.example.yml) next to your other compose files.
2. Set the URL and credentials for each service you run. Leave out the ones you do not.
3. Generate a password hash and set `AUTH_PASSWORD_HASH` (see below), and create a `.env` file
   next to the compose file holding `SESSION_SECRET`:
   `echo "SESSION_SECRET=$(openssl rand -hex 32)" > .env`. Compose refuses to start without it.
4. `docker compose up -d`, then open `http://localhost:3000`.

The image is published for `linux/amd64` and `linux/arm64`, runs as a non-root user, listens on
port 3000 and has a health check on `{BASE_PATH}/healthz`.

## Configuration

All configuration is through environment variables.

| Variable               | Default                 | Required                            | Description                                                                                              |
| ---------------------- | ----------------------- | ----------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `HOST`                 | unset (all interfaces)  | No                                  | Address to listen on. Set `127.0.0.1` to keep it to this machine (the dev env files do).                 |
| `PORT`                 | `3000`                  | No                                  | Port the server listens on.                                                                              |
| `BASE_PATH`            | empty (served at `/`)   | No                                  | Sub-path to serve under, e.g. `/arrtemis`.                                                               |
| `TRUST_PROXY`          | `false`                 | No                                  | `true` to trust the proxy's `X-Forwarded-For` for client IPs. See below.                                 |
| `WEB_DIST`             | built into the image    | No                                  | Directory holding the built web app. Set to `/app/web` in the image; only change it for a custom layout. |
| `AUTH`                 | `password`              | No                                  | `password` or `none`. `none` disables login: only use it behind other auth.                              |
| `AUTH_USERNAME`        | none                    | When `AUTH=password`                | Login username.                                                                                          |
| `AUTH_PASSWORD_HASH`   | none                    | One of the two when `AUTH=password` | Argon2id hash from `hash-password`. Preferred. Wins over `AUTH_PASSWORD`.                                |
| `AUTH_PASSWORD`        | none                    | One of the two when `AUTH=password` | Plain password, hashed at startup. Convenient, but the secret sits in your config.                       |
| `SESSION_SECRET`       | none                    | When `AUTH=password`                | Signs session cookies. At least 32 characters.                                                           |
| `RADARR_URL`           | none (service disabled) | No                                  | Radarr base URL, e.g. `http://radarr:7878`.                                                              |
| `RADARR_API_KEY`       | none                    | When `RADARR_URL` is set            | Radarr API key.                                                                                          |
| `SONARR_URL`           | none (service disabled) | No                                  | Sonarr base URL.                                                                                         |
| `SONARR_API_KEY`       | none                    | When `SONARR_URL` is set            | Sonarr API key.                                                                                          |
| `PROWLARR_URL`         | none (service disabled) | No                                  | Prowlarr base URL.                                                                                       |
| `PROWLARR_API_KEY`     | none                    | When `PROWLARR_URL` is set          | Prowlarr API key.                                                                                        |
| `QBITTORRENT_URL`      | none (service disabled) | No                                  | qBittorrent WebUI base URL.                                                                              |
| `QBITTORRENT_USERNAME` | none                    | When `QBITTORRENT_URL` is set       | qBittorrent WebUI username.                                                                              |
| `QBITTORRENT_PASSWORD` | none                    | When `QBITTORRENT_URL` is set       | qBittorrent WebUI password.                                                                              |

There is one instance per service. Invalid or missing required values stop the server at startup
with a message naming the variable.

### Generating a password hash

```sh
docker run --rm -it ghcr.io/phthalo-dev/arrtemis hash-password
# or non-interactively
printf '%s' 'my password' | docker run --rm -i ghcr.io/phthalo-dev/arrtemis hash-password
```

It prompts without echo on a terminal and reads stdin otherwise, then prints an argon2id hash. In a
compose file, double every `$` in the hash (`$$argon2id$$v=19...`), or compose will try to
interpolate it. Passing it through an `.env` file or `env_file` needs no escaping.

arrtemis refuses to start if `AUTH_PASSWORD_HASH` is set but is not an argon2 hash (for example the
`changeme` placeholder from the compose example).

### `AUTH=none`

> [!WARNING]
> `AUTH=none` turns arrtemis' login off, and arrtemis holds every service's API key and password.
> Only use it behind an authenticating reverse proxy (Authelia, authentik, oauth2-proxy, ...) that
> routes by `Host`, and never publish arrtemis' port directly. Without a `Host`-routing proxy in
> front, any web page you visit can use DNS rebinding to reach arrtemis on your LAN and drive your
> services.

### Sessions

Sessions are stateless signed cookies, so there is no server-side session list to clear. To sign
everyone out (for example after a leaked cookie), rotate `SESSION_SECRET` and restart. Cookies are
`HttpOnly` and `SameSite=Strict`, and `Secure` only when the request arrived over HTTPS, so plain
HTTP on a LAN works.

## Reverse proxy and `BASE_PATH`

arrtemis works at the root of a host or under a sub-path. For a sub-path, set `BASE_PATH` and have
the proxy forward the full path without stripping it. Caddy:

```caddyfile
example.com {
  handle /arrtemis/* {
    reverse_proxy arrtemis:3000
  }
}
```

nginx:

```nginx
location /arrtemis/ {
  proxy_pass http://arrtemis:3000;
  proxy_http_version 1.1;
  proxy_set_header Upgrade $http_upgrade;
  proxy_set_header Connection "upgrade";
  proxy_set_header Host $host;
  proxy_set_header X-Forwarded-For $remote_addr;
  proxy_set_header X-Forwarded-Proto $scheme;
}
```

The live-update WebSocket needs the proxy to pass upgrade requests (Caddy does by default).

### `TRUST_PROXY`

Login attempts are rate limited per client IP. Behind a reverse proxy every request comes from the
proxy's address, so set `TRUST_PROXY=true` and arrtemis uses the last `X-Forwarded-For` entry, the
one your proxy appended. Only a single proxy hop is supported: with a chain of proxies the
rightmost entry is the previous proxy, not the client. Leave it `false` (the default) when clients
connect directly, otherwise anyone can spoof the header to dodge the rate limit.

## Supported versions

| Service     | Minimum |
| ----------- | ------- |
| Radarr      | 5.0.0   |
| Sonarr      | 4.0.0   |
| Prowlarr    | 1.0.0   |
| qBittorrent | 5.0.0   |

Older versions are reported as unsupported in the app.

## Development

See [CONTRIBUTING.md](CONTRIBUTING.md). In short:

```sh
pnpm install
pnpm dev:mock      # web only, mocked backend in the browser; no server, no Docker
pnpm dev:stack     # pinned Radarr, Sonarr, Prowlarr, qBittorrent in Docker
pnpm dev:local     # server and web against that stack (reads .env.dev)
pnpm dev:live      # server and web against your real stack (reads .env.live)
```

- **`pnpm dev:mock`**: nothing to configure. Sign in with any username and password (`wrong` is
  rejected). Pick a scenario with `?mock=<name>` (remembered in `localStorage`) or from the command
  palette's `Mock:` commands: `default`, `radarr-down`, `sonarr-bad-key`, `qbit-bad-login`,
  `prowlarr-old-version`, `no-services`, `slow`, `session-expired`. A "Mock data" badge shows
  while it is on.
- **`pnpm dev:local`**: needs `cp .env.dev.example .env.dev` first (public dev credentials).
- **`pnpm dev:live`**: `cp .env.live.example .env.live` and fill in your real URLs and keys. Use
  Tailscale MagicDNS hostnames and it works at home and away. This is real data: saving changes
  your real apps.

The dev stack binds to `127.0.0.1` only and uses public, seeded credentials. Do not expose it.

## License

MIT. See [LICENSE](LICENSE).
