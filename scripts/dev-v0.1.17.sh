#!/usr/bin/env bash
set -euo pipefail

# Safe Vite dev server for testing t3code-kanban against a live t3@0.1.17 backend
# (e.g. http://127.0.0.1:3773 where Threebot runs) WITHOUT modifying or restarting it.
#
# Usage:
#   ./scripts/dev-v0.1.17.sh              # setup (if needed) + start Vite on Tailscale:5743
#   ./scripts/dev-v0.1.17.sh --setup-only # clone, patch, sync overlay, rewrite imports, install deps
#   ./scripts/dev-v0.1.17.sh --sync-only  # re-sync overlay + rewrite @t3tools/contracts imports only

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
UPSTREAM_DIR="$ROOT_DIR/.upstream/t3code-v0.1.17"
PATCH_FILE="$ROOT_DIR/patches/t3code-v0.1.17-sidebar.patch"
SETUP_ONLY=0
SYNC_ONLY=0

for arg in "$@"; do
  case "$arg" in
    --setup-only) SETUP_ONLY=1 ;;
    --sync-only) SYNC_ONLY=1 ;;
    *)
      echo "Unknown option: $arg" >&2
      exit 1
      ;;
  esac
done

# Prefer Vite+ env and Node 26 runtime when installed locally.
if [ -f "$HOME/.config/vite-plus/env" ]; then
  # shellcheck disable=SC1090
  . "$HOME/.config/vite-plus/env"
fi
NODE26_BIN="$(ls -d "$HOME/.local/share/vite-plus/js_runtime/node/26."*/bin 2>/dev/null | tail -n 1 || true)"
if [ -n "$NODE26_BIN" ]; then
  export PATH="$NODE26_BIN:$PATH"
fi

sync_and_compat_v0117() {
  mkdir -p "$UPSTREAM_DIR/apps/web/src/components/kanban"
  cp -a "$ROOT_DIR/overlay/." "$UPSTREAM_DIR/"
  # v0.1.17 exports @t3tools/contracts from its bare "." entrypoint instead of subpaths.
  node -e '
    const fs = require("node:fs");
    const path = require("node:path");
    const dir = process.argv[1];
    for (const file of fs.readdirSync(dir)) {
      if (!file.endsWith(".ts") && !file.endsWith(".tsx")) continue;
      const full = path.join(dir, file);
      const src = fs.readFileSync(full, "utf8");
      const next = src.replace(/from\s+"@t3tools\/contracts\/[^"]+"/g, "from \"@t3tools/contracts\"");
      if (next !== src) {
        fs.writeFileSync(full, next);
      }
    }
  ' "$UPSTREAM_DIR/apps/web/src/components/kanban"
  echo "[dev-v0.1.17] Synced overlay + normalized @t3tools/contracts imports for v0.1.17"
}

if [ "$SYNC_ONLY" = "1" ]; then
  sync_and_compat_v0117
  exit 0
fi

if [ ! -d "$UPSTREAM_DIR/.git" ]; then
  echo "[dev-v0.1.17] Cloning pingdotgg/t3code@v0.1.17 into $UPSTREAM_DIR ..."
  mkdir -p "$ROOT_DIR/.upstream"
  git clone --depth 1 --branch v0.1.17 https://github.com/pingdotgg/t3code.git "$UPSTREAM_DIR"
fi

if git -C "$UPSTREAM_DIR" apply --check "$PATCH_FILE" >/dev/null 2>&1; then
  echo "[dev-v0.1.17] Applying $PATCH_FILE ..."
  git -C "$UPSTREAM_DIR" apply "$PATCH_FILE"
else
  echo "[dev-v0.1.17] Sidebar patch already applied (skipping apply)."
fi

sync_and_compat_v0117

if [ ! -d "$UPSTREAM_DIR/node_modules" ]; then
  echo "[dev-v0.1.17] Installing dependencies with pnpm ..."
  (cd "$UPSTREAM_DIR" && COREPACK_ENABLE_DOWNLOAD_PROMPT=0 pnpm install --frozen-lockfile)
fi

if [ "$SETUP_ONLY" = "1" ]; then
  echo "[dev-v0.1.17] Setup complete."
  exit 0
fi

VITE_HOST="${T3CODE_DEV_HOST:-}"
if [ -z "$VITE_HOST" ]; then
  if command -v tailscale >/dev/null 2>&1; then
    VITE_HOST="$(tailscale ip -4 2>/dev/null | head -n 1 || true)"
  fi
  VITE_HOST="${VITE_HOST:-127.0.0.1}"
fi
VITE_PORT="${T3CODE_V0117_VITE_PORT:-5743}"
TARGET_HOST="${T3CODE_HOST:-127.0.0.1}"
TARGET_PORT="${T3CODE_PORT:-3773}"

echo ""
echo "=========================================================="
echo "  t3code-kanban v0.1.17 test UI (read/proxy to live 0.1.17)"
echo "  URL:      http://${VITE_HOST}:${VITE_PORT}/kanban"
echo "  Proxy ->  http://${TARGET_HOST}:${TARGET_PORT} (untouched)"
echo "  Pairing:  t3 auth pairing create --ttl 15m --label kanban-v0.1.17"
echo "=========================================================="
echo ""

export T3CODE_HOST="$TARGET_HOST"
export T3CODE_PORT="$TARGET_PORT"
export COREPACK_ENABLE_DOWNLOAD_PROMPT=0

if command -v vp >/dev/null 2>&1; then
  exec bash -c "cd '$UPSTREAM_DIR/apps/web' && vp dev --host '$VITE_HOST' --port '$VITE_PORT'"
else
  exec bash -c "cd '$UPSTREAM_DIR/apps/web' && pnpm dev -- --host '$VITE_HOST' --port '$VITE_PORT'"
fi
