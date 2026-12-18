# Vendored OpenAPI specs

Downloaded unmodified from upstream release tags (matching the dev stack in `docker-compose.dev.yml`).
Regenerate types with `pnpm --filter @arrtemis/arr-client gen`.

| Service  | Tag             | URL                                                                                                    | SHA-256                                                            |
| -------- | --------------- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------ |
| Radarr   | v7.0.3.10918    | https://raw.githubusercontent.com/Radarr/Radarr/v7.0.3.10918/src/Radarr.Api.V3/openapi.json            | 01520188df1e1039d41f03f9dfb22e488dc04365195762ea92e0825e7ecb217f |
| Sonarr   | v4.0.20.3014    | https://raw.githubusercontent.com/Sonarr/Sonarr/v4.0.20.3014/src/Sonarr.Api.V3/openapi.json            | 03108f7f6b20300b84af879392ac44947cd3d3c19c073184e5fbf94e127165f9 |
| Prowlarr | v3.1.0.5799     | https://raw.githubusercontent.com/Prowlarr/Prowlarr/v3.1.0.5799/src/Prowlarr.Api.V1/openapi.json       | efe3dfb9a928658d8a1f2f307a965fb1275bad2853012a2f9bdc2404215d0fbb |

Prowlarr 3.1.0.5799 still serves `/api/v1` (confirmed against the dev stack).
