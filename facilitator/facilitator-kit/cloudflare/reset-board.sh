#!/usr/bin/env bash
set -euo pipefail
: "${BOARD_URL:?Set BOARD_URL to the deployed board URL.}"
case "$BOARD_URL" in https://*) ;; *) echo "BOARD_URL must use HTTPS" >&2; exit 2;; esac
confirmation="${RESET_CONFIRMATION:-}"
if [ -z "$confirmation" ]; then
  printf 'This deletes every team record. Type RESET: '
  read -r confirmation
else
  printf 'This deletes every team record.\n'
fi
test "$confirmation" = RESET
operator_key="${BOARD_OPERATOR_KEY:-}"
if [ -z "$operator_key" ]; then
  read -rsp 'BOARD_OPERATOR_KEY: ' operator_key
  echo
fi
curl --fail-with-body --silent --show-error -X POST "${BOARD_URL%/}/api/reset" \
  -H "x-operator-key: $operator_key" -o /dev/null -w 'Reset HTTP %{http_code}\n'
unset operator_key
