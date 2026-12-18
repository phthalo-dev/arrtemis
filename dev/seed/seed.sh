#!/usr/bin/with-contenv bash
# Copies the dev seed config in on first start only (tracked by a marker file,
# because the qBittorrent image creates a default conf before this runs).
# DEV ONLY: seeded API keys and credentials are committed on purpose.
dest="${SEED_DEST:-/config/config.xml}"
src="/seed/$(basename "$dest")"
marker="$(dirname "$dest")/.arrtemis-seeded"
if [ ! -f "$marker" ]; then
  mkdir -p "$(dirname "$dest")"
  cp "$src" "$dest"
  touch "$marker"
  chown -R abc:abc "$(dirname "$dest")"
  echo "[arrtemis-seed] seeded $dest"
fi
