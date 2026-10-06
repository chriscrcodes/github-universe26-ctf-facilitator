#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."

if [[ $# -gt 0 ]]; then
  echo "Board-only launcher: stop your board with Ctrl+C, then run this script without arguments." >&2
  echo "Participant app modes, registration, and port-based process termination are no longer supported here." >&2
  exit 2
fi

: "${BOARD_TOKEN:?Set BOARD_TOKEN to the private participant reporter token.}"
export BOARD_SESSION_ID="${BOARD_SESSION_ID:-local-workshop}"
export PORT="${BOARD_PORT:-${PORT:-8080}}"
exec npm run board:local
