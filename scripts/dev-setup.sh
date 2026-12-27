#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
if [ -f "$HOME/.config/vite-plus/env" ]; then
  # shellcheck disable=SC1091
  . "$HOME/.config/vite-plus/env"
fi
VP_NODE_BIN="$(find "$HOME/.local/share/vite-plus/js_runtime/node" -maxdepth 2 -name bin -type d 2>/dev/null | sort -V | tail -n 1 || true)"
if [ -n "$VP_NODE_BIN" ]; then
  export PATH="$VP_NODE_BIN:$PATH"
fi
T3_TAG="${1:-$(tr -d '[:space:]' < "$ROOT_DIR/VERSION")}"
WORK_DIR="${T3CODE_BUILD_DIR:-$ROOT_DIR/.upstream/t3code}"
PATCH_FILE="$ROOT_DIR/patches/t3code-${T3_TAG}-sidebar.patch"

if ! command -v git >/dev/null 2>&1; then
  echo "Error: git is required." >&2
  exit 1
fi
if ! command -v node >/dev/null 2>&1; then
  echo "Error: node is required." >&2
  exit 1
fi
if ! command -v pnpm >/dev/null 2>&1; then
  echo "Error: pnpm is required." >&2
  exit 1
fi
if ! command -v vp >/dev/null 2>&1; then
  echo "Error: vp (Vite+ CLI) is not installed." >&2
  echo "Install it with: curl -fsSL https://vite.plus | bash" >&2
  exit 1
fi

if [ ! -f "$PATCH_FILE" ]; then
  echo "Error: patch file not found for ${T3_TAG}: $PATCH_FILE" >&2
  ls -1 "$ROOT_DIR/patches"/t3code-*-sidebar.patch >&2 || true
  exit 1
fi

if [ ! -d "$WORK_DIR/.git" ]; then
  echo "Cloning pingdotgg/t3code@${T3_TAG} into $WORK_DIR..."
  mkdir -p "$(dirname "$WORK_DIR")"
  git clone --depth 1 --branch "$T3_TAG" https://github.com/pingdotgg/t3code.git "$WORK_DIR"
else
  echo "Upstream checkout already exists at $WORK_DIR"
  git -C "$WORK_DIR" checkout -- .
fi

echo "Checking & applying patch: $(basename "$PATCH_FILE")"
git -C "$WORK_DIR" apply --check "$PATCH_FILE"
git -C "$WORK_DIR" apply "$PATCH_FILE"

echo "Syncing Kanban overlay..."
"$ROOT_DIR/scripts/sync-overlay.sh"

echo "Installing dependencies..."
cd "$WORK_DIR"
COREPACK_ENABLE_DOWNLOAD_PROMPT=0 CI=true pnpm install --frozen-lockfile

echo ""
echo "Dev setup complete for ${T3_TAG}!"
echo "Next steps:"
echo "  1. Terminal 1: ./scripts/sync-overlay.sh --watch"
echo "  2. Terminal 2: cd $WORK_DIR && COREPACK_ENABLE_DOWNLOAD_PROMPT=0 vp run dev:web"
echo "  3. Terminal 3: ./scripts/dev-serve.sh ${T3_TAG}"
