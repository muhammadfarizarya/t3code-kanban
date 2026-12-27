#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
USE_HTTPS=0
T3_TAG=""

for arg in "$@"; do
  case "$arg" in
    --https) USE_HTTPS=1 ;;
    *) T3_TAG="$arg" ;;
  esac
done

T3_TAG="${T3_TAG:-$(tr -d '[:space:]' < "$ROOT_DIR/VERSION")}"
T3_VER="${T3_TAG#v}"
T3_BIN="${T3CODE_DEV_BIN:-$HOME/.t3/runtime/versions/${T3_VER}/t3}"
if [ ! -x "$T3_BIN" ]; then
  T3_BIN="$(command -v t3 || true)"
fi
if [ -z "$T3_BIN" ] || [ ! -x "$T3_BIN" ]; then
  echo "Error: t3 binary not found for version ${T3_VER}." >&2
  exit 1
fi

HOST="${T3CODE_DEV_HOST:-}"
if [ -z "$HOST" ]; then
  if command -v tailscale >/dev/null 2>&1; then
    HOST="$(tailscale ip -4 2>/dev/null | head -n 1 || true)"
  fi
  HOST="${HOST:-127.0.0.1}"
fi

PORT="${T3CODE_DEV_PORT:-3790}"
BASE_DIR="${T3CODE_DEV_BASE_DIR:-$HOME/.t3-kanban-dev}"
DEV_URL="${T3CODE_DEV_URL:-http://${HOST}:5733}"

mkdir -p "$BASE_DIR"

EXTRA_FLAGS=()
if [ "$USE_HTTPS" = "1" ]; then
  HTTPS_PORT="${T3CODE_DEV_HTTPS_PORT:-8443}"
  EXTRA_FLAGS+=(--tailscale-serve --tailscale-serve-port "$HTTPS_PORT")
fi

echo "Starting isolated T3 Code dev server:"
echo "  Binary:   $T3_BIN ($("$T3_BIN" --version))"
echo "  Host:     $HOST:$PORT"
echo "  Base dir: $BASE_DIR"
echo "  Dev URL:  $DEV_URL"
echo ""

exec "$T3_BIN" serve \
  --no-browser \
  --host "$HOST" \
  --port "$PORT" \
  --base-dir "$BASE_DIR" \
  --dev-url "$DEV_URL" \
  "${EXTRA_FLAGS[@]}"
