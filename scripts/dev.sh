#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
WORK_DIR="${T3CODE_BUILD_DIR:-$ROOT_DIR/.upstream/t3code}"
WEB_DIR="$WORK_DIR/apps/web"

if [ -f "$HOME/.config/vite-plus/env" ]; then
  # shellcheck disable=SC1091
  . "$HOME/.config/vite-plus/env"
fi
VP_NODE_BIN="$(find "$HOME/.local/share/vite-plus/js_runtime/node" -maxdepth 2 -name bin -type d 2>/dev/null | sort -V | tail -n 1 || true)"
if [ -n "$VP_NODE_BIN" ]; then
  export PATH="$VP_NODE_BIN:$PATH"
fi

T3_TAG="${1:-$(tr -d '[:space:]' < "$ROOT_DIR/VERSION")}"
T3_VER="${T3_TAG#v}"
T3_BIN="${T3CODE_DEV_BIN:-$HOME/.t3/runtime/versions/${T3_VER}/t3}"
if [ ! -x "$T3_BIN" ]; then
  T3_BIN="$(command -v t3 || true)"
fi

HOST="${T3CODE_DEV_HOST:-}"
if [ -z "$HOST" ]; then
  if command -v tailscale >/dev/null 2>&1; then
    HOST="$(tailscale ip -4 2>/dev/null | head -n 1 || true)"
  fi
  HOST="${HOST:-127.0.0.1}"
fi

WEB_PORT="${T3CODE_WEB_PORT:-5733}"
API_PORT="${T3CODE_API_PORT:-3790}"
BASE_DIR="${T3CODE_DEV_BASE_DIR:-$HOME/.t3-kanban-dev}"
mkdir -p "$BASE_DIR"

if [ ! -d "$WEB_DIR" ]; then
  echo "Error: upstream checkout not found at $WEB_DIR. Run ./scripts/dev-setup.sh first." >&2
  exit 1
fi
if [ -z "$T3_BIN" ] || [ ! -x "$T3_BIN" ]; then
  echo "Error: t3 binary not found for version ${T3_VER}." >&2
  exit 1
fi

PIDS=()
cleanup() {
  for pid in "${PIDS[@]:-}"; do
    kill "$pid" 2>/dev/null || true
  done
}
trap cleanup EXIT INT TERM

echo "Starting T3 Code Kanban dev stack:"
echo "  Open in browser: http://${HOST}:${WEB_PORT}/kanban"
echo "  Backend (local): http://127.0.0.1:${API_PORT}  (base-dir: $BASE_DIR)"
echo "  T3 binary:       $T3_BIN ($("$T3_BIN" --version))"
echo ""

# 1. Watch overlay/ and sync changes into .upstream/t3code
"$ROOT_DIR/scripts/sync-overlay.sh" --watch &
PIDS+=($!)

# 2. Run isolated T3 Code backend on loopback (Vite proxies /api and /ws to it)
"$T3_BIN" serve \
  --no-browser \
  --host 127.0.0.1 \
  --port "$API_PORT" \
  --base-dir "$BASE_DIR" \
  --dev-url "http://${HOST}:${WEB_PORT}" &
PIDS+=($!)

# 3. Run Vite dev server bound to Tailscale IP, proxying API/WS to the backend
cd "$WEB_DIR"
HOST="$HOST" \
PORT="$WEB_PORT" \
T3CODE_HOST="127.0.0.1" \
T3CODE_PORT="$API_PORT" \
T3CODE_SINGLE_ORIGIN_DEV=1 \
COREPACK_ENABLE_DOWNLOAD_PROMPT=0 \
exec vp dev
