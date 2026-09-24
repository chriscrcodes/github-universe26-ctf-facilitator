#!/usr/bin/env bash
set -euo pipefail
: "${BOARD_URL:?Set BOARD_URL to the deployed board URL.}"
curl --fail --silent --show-error "${BOARD_URL%/}/health"
printf '\n'
curl --fail --silent --show-error "${BOARD_URL%/}/api/state"
printf '\n'
