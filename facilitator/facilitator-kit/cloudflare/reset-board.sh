#!/usr/bin/env bash
set -euo pipefail
: "${BOARD_URL:?Set BOARD_URL to the local or deployed board URL.}"
board_url="$(node -e '
  let url;
  try { url = new URL(process.env.BOARD_URL); }
  catch { console.error("Invalid BOARD_URL."); process.exit(2); }
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (url.username || url.password || url.search || url.hash
    || !(url.protocol === "https:" || (local && url.protocol === "http:"))) {
    console.error("BOARD_URL must use HTTPS or a loopback HTTP address without credentials, query or fragment.");
    process.exit(2);
  }
  process.stdout.write(url.href.replace(/\/$/, ""));
')"
method=POST
endpoint=/api/reset
notice='This deletes every team record.'
if [[ $# -eq 2 && "$1" == --participant ]]; then
  participant_id="$2"
  if [[ ${#participant_id} -lt 3 || ${#participant_id} -gt 80 ]]; then
    echo "Participant ID must contain 3 to 80 characters." >&2
    exit 2
  fi
  encoded_id="$(node -e 'process.stdout.write(encodeURIComponent(process.argv[1]));' "$participant_id")"
  method=DELETE
  endpoint="/api/teams/$encoded_id"
  notice="This deletes only participant $participant_id. Other participants remain unchanged."
elif [[ $# -gt 0 && !( $# -eq 1 && "$1" == --all ) ]]; then
  echo "Usage: reset-board.sh [--all | --participant <teamId>]" >&2
  exit 2
fi
confirmation="${RESET_CONFIRMATION:-}"
if [ -z "$confirmation" ]; then
  printf '%s Type RESET: ' "$notice"
  read -r confirmation
else
  printf '%s\n' "$notice"
fi
test "$confirmation" = RESET
operator_key="${BOARD_OPERATOR_KEY:-}"
if [ -z "$operator_key" ]; then
  read -rsp 'BOARD_OPERATOR_KEY: ' operator_key
  echo
fi
curl --fail-with-body --silent --show-error -X "$method" "$board_url$endpoint" \
  -H "x-operator-key: $operator_key" -o /dev/null -w 'Reset HTTP %{http_code}\n'
unset operator_key
