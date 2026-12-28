#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DSH_HOME_DIR="${DSH_HOME:-$HOME/.dsh}"
DSH_VERSION=0.2.2-rc.5
WITH_VOICE=0
WITH_MEMORY=0

usage() { echo "Usage: $0 [--with-voice] [--with-memory] [--dsh-home PATH]"; }
while [[ $# -gt 0 ]]; do
  case "$1" in
    --with-voice) WITH_VOICE=1; shift ;;
    --with-memory) WITH_MEMORY=1; shift ;;
    --dsh-home) [[ $# -ge 2 && -n "$2" ]] || { usage >&2; exit 2; }; DSH_HOME_DIR="$2"; shift 2 ;;
    -h|--help) usage; exit 0 ;;
    *) echo "Unknown option: $1" >&2; usage >&2; exit 2 ;;
  esac
done

# DSH 0.2.2-rc.5 requires Node >=24.9.0, not just Node 22.
node -e 'const [a,b]=process.versions.node.split(".").map(Number); if(a<24||(a===24&&b<9)){console.error("Neot requires Node >=24.9.0");process.exit(1)}'
dsh() {
  if [[ -n "${NEOT_DSH_BIN:-}" ]]; then "$NEOT_DSH_BIN" "$@"
  else npx --yes "@deepseek-ai/dsh@$DSH_VERSION" "$@"; fi
}
[[ "$(dsh --version)" == "$DSH_VERSION" ]] || { echo "Expected DSH $DSH_VERSION" >&2; exit 1; }

mkdir -p "$DSH_HOME_DIR"
DSH_HOME_DIR="$(cd "$DSH_HOME_DIR" && pwd)"
export DSH_HOME="$DSH_HOME_DIR"
PROFILE_DIR="$DSH_HOME/profiles/web"
NODE_MODS="$PROFILE_DIR/node_modules"
mkdir -p "$NODE_MODS"
HAD_PATCH=0
if [[ -e "$PROFILE_DIR/cordis.patch.yml" || -L "$PROFILE_DIR/cordis.patch.yml" ]]; then HAD_PATCH=1; fi

link_plugin() {
  local name="$1" source="$REPO_ROOT/packages/$1" target="$NODE_MODS/$1"
  if [[ -L "$target" ]]; then
    [[ "$(readlink "$target")" == "$source" ]] || { echo "Existing link points elsewhere: $target (not replaced)" >&2; exit 1; }
  elif [[ -e "$target" ]]; then
    echo "Existing installed plugin preserved: $target; move it yourself or choose a new --dsh-home" >&2
    exit 1
  else
    ln -s "$source" "$target"
  fi
  echo "[neot] Linked $name"
}
link_plugin neot-assistant
if [[ "$WITH_VOICE" == 1 ]]; then link_plugin neot-voice; fi

# Derive full preset lists from the pinned runtime rather than replacing
# standard/PTC/Cordis with a single tool. Preserve all upstream !!js tags.
arg=()
if [[ "$WITH_VOICE" == 1 ]]; then arg+=(--with-voice); fi
if [[ "$WITH_MEMORY" == 1 ]]; then arg+=(--with-memory); fi
# Bash 3.2 + nounset treats an empty array as unset.
tmp="$(mktemp "$PROFILE_DIR/.neot-patch.XXXXXX")"
trap 'rm -f "$tmp"' EXIT
dsh web --dump-default-config | node "$REPO_ROOT/scripts/generate-patch.mjs" ${arg[@]+"${arg[@]}"} > "$tmp"
if [[ "$HAD_PATCH" == 0 && ! -L "$PROFILE_DIR/cordis.patch.yml" ]] && { [[ ! -e "$PROFILE_DIR/cordis.patch.yml" ]] || [[ "$(grep -vE '^[[:space:]]*(#|$)' "$PROFILE_DIR/cordis.patch.yml" || true)" == "[]" ]]; }; then
  mv "$tmp" "$PROFILE_DIR/cordis.patch.yml"
  echo "[neot] Created $PROFILE_DIR/cordis.patch.yml"
else
  echo "[neot] Existing cordis.patch.yml preserved."
  # Never overwrite a previously prepared candidate.
  candidate="$(mktemp "$PROFILE_DIR/neot-merge.XXXXXX")"
  mv "$tmp" "$candidate"
  echo "Merge Neot inserts and append its tool rows to your custom presets: $candidate"
  echo "Do not replace existing custom preset/model configuration."
fi
if [[ ! -e "$DSH_HOME/AGENTS.md" && ! -L "$DSH_HOME/AGENTS.md" ]]; then
  cp "$REPO_ROOT/templates/AGENTS.example.md" "$DSH_HOME/AGENTS.md"
else
  echo "[neot] Existing AGENTS.md preserved; merge the behavior guidance manually."
fi

if [[ "$WITH_MEMORY" == 1 ]]; then
  echo "[neot] Before boot, install @everos-ai/dsh-plugin into the web profile and start EverOS (see docs/setup.md)."
fi
if [[ "$WITH_VOICE" == 1 ]]; then
  echo "[neot] Configure the ASR/TTS endpoints before using voice (see docs/setup.md)."
fi
echo "[neot] Launch (configure a model in DSH settings or merge templates/model-openai.example.yml):"
printf '  DSH_HOME=%q npx @deepseek-ai/dsh@%s web --host 127.0.0.1 --no-open\n' "$DSH_HOME" "$DSH_VERSION"
