#!/usr/bin/with-contenv bash
# Copies the dev seed config in on first start only; never overwrites an
# existing config. qBittorrent's image writes a default conf before this runs,
# so for it we copy only while the conf lacks a WebUI password.
# DEV ONLY: seeded API keys and credentials are committed on purpose.
dest="${SEED_DEST:-/config/config.xml}"
src="/seed/$(basename "$dest")"
if [ ! -f "$dest" ] || { [ "${SEED_REQUIRE:-}" != "" ] && ! grep -q "$SEED_REQUIRE" "$dest"; }; then
  mkdir -p "$(dirname "$dest")"
  cp "$src" "$dest"
  chown -R abc:abc "$(dirname "$dest")"
  echo "[arrtemis-seed] seeded $dest"
fi
