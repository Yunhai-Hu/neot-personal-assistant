#!/usr/bin/env bash
set -euo pipefail
# Only initialize an empty profile. Existing user settings and volumes persist.
if [[ ! -e "$DSH_HOME/profiles/web/cordis.patch.yml" ]]; then
  /bin/bash /opt/neot/scripts/install-local.sh
fi
# DSH 0.2.2 rejects wildcard addresses; bind the concrete container interface.
host="$(hostname -I | awk '{print $1}')"
[[ -n "$host" ]] || { echo "No container IP" >&2; exit 1; }
exec dsh web --no-open --host "$host" --port 3080 \
  --public-url "${NEOT_PUBLIC_URL:-http://127.0.0.1:3080}" \
  --trusted-host "${NEOT_TRUSTED_HOST:-127.0.0.1:3080}" "$@"
