#!/usr/bin/env bash
set -euo pipefail
: "${WORKSHOP_REPO:?Set WORKSHOP_REPO to the participant repository path.}"
cd "$WORKSHOP_REPO/board/worker"
npx --no-install wrangler whoami
printf 'Apply remote D1 migrations and deploy the configured Worker. Type DEPLOY: '
read -r confirmation
test "$confirmation" = DEPLOY
npx --no-install wrangler d1 migrations apply BOARD_DB --remote
npx --no-install wrangler deploy
