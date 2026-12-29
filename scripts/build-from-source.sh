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
OUT_DIR="${T3CODE_OUT_DIR:-$ROOT_DIR/dist}"
REUSE="${T3CODE_REUSE_CHECKOUT:-0}"

echo "Building T3 Code Kanban against upstream pingdotgg/t3code@${T3_TAG}..."

PATCH_FILE="$ROOT_DIR/patches/t3code-${T3_TAG}-sidebar.patch"
if [ ! -f "$PATCH_FILE" ]; then
  echo "Error: patch file not found for ${T3_TAG}: $PATCH_FILE" >&2
  echo "Available patches:" >&2
  ls -1 "$ROOT_DIR/patches"/t3code-*-sidebar.patch >&2 || true
  exit 1
fi

if [ "$REUSE" = "1" ] && [ -d "$WORK_DIR/.git" ]; then
  echo "Reusing existing upstream checkout: $WORK_DIR"
  git -C "$WORK_DIR" reset --hard HEAD >/dev/null
  git -C "$WORK_DIR" clean -fd apps/web/src/components/kanban apps/web/src/routes/_chat.kanban.tsx >/dev/null || true
else
  rm -rf "$WORK_DIR"
  mkdir -p "$(dirname "$WORK_DIR")"
  git clone --depth 1 --branch "$T3_TAG" https://github.com/pingdotgg/t3code.git "$WORK_DIR"
fi

echo "Applying sidebar integration patch: $(basename "$PATCH_FILE")"
git -C "$WORK_DIR" apply --check "$PATCH_FILE"
git -C "$WORK_DIR" apply "$PATCH_FILE"

echo "Copying Kanban overlay..."
cp -R "$ROOT_DIR/overlay/." "$WORK_DIR/"

if [ "$REUSE" != "1" ] || [ ! -d "$WORK_DIR/node_modules" ]; then
  echo "Installing dependencies..."
  cd "$WORK_DIR"
  COREPACK_ENABLE_DOWNLOAD_PROMPT=0 CI=true pnpm install --frozen-lockfile
fi

echo "Building web frontend..."
cd "$WORK_DIR/apps/web"
T3CODE_WEB_SOURCEMAP=0 COREPACK_ENABLE_DOWNLOAD_PROMPT=0 CI=true vp build --outDir dist

rm -rf "$OUT_DIR"
mv "$WORK_DIR/apps/web/dist" "$OUT_DIR"

PROD_ICON_DIR="$WORK_DIR/assets/prod"
if [ -d "$PROD_ICON_DIR" ]; then
  echo "Applying production black T3 Code brand icons..."
  cp "$PROD_ICON_DIR/t3-black-web-apple-touch-180.png" "$OUT_DIR/apple-touch-icon.png"
  cp "$PROD_ICON_DIR/t3-black-web-favicon-16x16.png" "$OUT_DIR/favicon-16x16.png"
  cp "$PROD_ICON_DIR/t3-black-web-favicon-32x32.png" "$OUT_DIR/favicon-32x32.png"
  cp "$PROD_ICON_DIR/t3-black-web-favicon.ico" "$OUT_DIR/favicon.ico"
  cp "$PROD_ICON_DIR/t3-black-web-icon-192x192.png" "$OUT_DIR/icon-192x192.png"
  cp "$PROD_ICON_DIR/t3-black-web-icon-512x512.png" "$OUT_DIR/icon-512x512.png"
fi

echo ""
echo "Build complete:"
ls -lh "$OUT_DIR/index.html"
echo ""
echo "Load this folder via T3 Code -> View -> Use Custom Frontend...:"
echo "  $OUT_DIR"
