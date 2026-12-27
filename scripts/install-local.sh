#!/usr/bin/env bash
set -euo pipefail

# 将 Neot 个人助理插件链接到本地 DeepSeek Harness (`dsh`) 的 web profile。
# 用法：
#   ./scripts/install-local.sh [--with-voice] [--dsh-home ~/.dsh]

REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DSH_HOME_DIR="${DSH_HOME:-$HOME/.dsh}"
WITH_VOICE=0

while [[ $# -gt 0 ]]; do
  case "$1" in
    --with-voice) WITH_VOICE=1; shift ;;
    --dsh-home) DSH_HOME_DIR="$2"; shift 2 ;;
    -h|--help)
      echo "Usage: $0 [--with-voice] [--dsh-home PATH]"
      exit 0
      ;;
    *)
      echo "Unknown option: $1" >&2
      exit 1
      ;;
  esac
done

PROFILE_DIR="$DSH_HOME_DIR/profiles/web"
NODE_MODS="$PROFILE_DIR/node_modules"
mkdir -p "$NODE_MODS"

echo "[neot] Linking neot-assistant -> $NODE_MODS/neot-assistant"
rm -rf "$NODE_MODS/neot-assistant"
ln -s "$REPO_ROOT/packages/neot-assistant" "$NODE_MODS/neot-assistant"

if [[ "$WITH_VOICE" -eq 1 ]]; then
  echo "[neot] Linking neot-voice -> $NODE_MODS/neot-voice"
  rm -rf "$NODE_MODS/neot-voice"
  ln -s "$REPO_ROOT/packages/neot-voice" "$NODE_MODS/neot-voice"
fi

if [[ ! -f "$PROFILE_DIR/cordis.patch.yml" ]]; then
  echo "[neot] Creating starter $PROFILE_DIR/cordis.patch.yml from template"
  cp "$REPO_ROOT/templates/cordis.patch.example.yml" "$PROFILE_DIR/cordis.patch.yml"
else
  echo "[neot] Existing $PROFILE_DIR/cordis.patch.yml preserved."
  echo "       Merge the 'neot-assistant' and '@everos-ai/dsh-plugin' blocks from:"
  echo "       $REPO_ROOT/templates/cordis.patch.example.yml"
fi

if [[ ! -f "$DSH_HOME_DIR/AGENTS.md" ]]; then
  echo "[neot] Creating starter $DSH_HOME_DIR/AGENTS.md from template"
  cp "$REPO_ROOT/templates/AGENTS.example.md" "$DSH_HOME_DIR/AGENTS.md"
fi

echo ""
echo "[neot] Done! Next steps:"
echo "  1. Install & start EverOS (optional, for cross-session memory):"
echo "       uv tool install everos && everos init && everos server start --port 8125"
echo "  2. Install @everos-ai/dsh-plugin into $PROFILE_DIR (see README.md)."
echo "  3. Start DeepSeek Harness Web UI:"
echo "       npx @deepseek-ai/dsh web"
