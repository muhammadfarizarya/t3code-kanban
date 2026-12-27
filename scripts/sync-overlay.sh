#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
WORK_DIR="${T3CODE_BUILD_DIR:-$ROOT_DIR/.upstream/t3code}"
SRC_DIR="$ROOT_DIR/overlay"

if [ ! -d "$WORK_DIR" ]; then
  echo "Error: upstream checkout not found at $WORK_DIR. Run ./scripts/dev-setup.sh first." >&2
  exit 1
fi

sync_once() {
  if command -v rsync >/dev/null 2>&1; then
    rsync -a --checksum "$SRC_DIR/" "$WORK_DIR/"
  else
    cp -R "$SRC_DIR/." "$WORK_DIR/"
  fi
  printf '[%s] Synced overlay -> %s\n' "$(date +%H:%M:%S)" "$WORK_DIR"
}

sync_once

if [ "${1:-}" = "--watch" ]; then
  echo "Watching $SRC_DIR for changes (Ctrl+C to stop)..."
  if command -v inotifywait >/dev/null 2>&1; then
    while inotifywait -r -q -e modify,create,delete,move "$SRC_DIR"; do
      sync_once
    done
  else
    last_hash=""
    while true; do
      curr_hash="$(find "$SRC_DIR" -type f -printf '%T@ %p\n' 2>/dev/null | sort | sha256sum)"
      if [ "$curr_hash" != "$last_hash" ]; then
        if [ -n "$last_hash" ]; then
          sync_once
        fi
        last_hash="$curr_hash"
      fi
      sleep 1
    done
  fi
fi
