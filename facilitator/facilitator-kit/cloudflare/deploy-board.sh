#!/usr/bin/env bash
set -euo pipefail
facilitator_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
wrangler="${WRANGLER_BIN:-$facilitator_root/node_modules/.bin/wrangler}"
if [[ ! -x "$wrangler" ]]; then
	printf 'Wrangler is unavailable at %s. Run npm ci from the facilitator repository.\n' "$wrangler" >&2
	exit 1
fi
cd "$facilitator_root/board/worker"
"$wrangler" whoami
printf 'Apply remote D1 migrations and deploy the configured Worker. Type DEPLOY: '
read -r confirmation
test "$confirmation" = DEPLOY
"$wrangler" d1 migrations apply BOARD_DB --remote
"$wrangler" deploy
