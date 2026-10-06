---
title: Workshop Facilitator Runbook
description: "Preparation and recovery for local and deployed workshop boards."
---

## Workshop Facilitator Runbook

### Before Participants Arrive

1. Run `npm ci` at this repository root. Choose `npm run board:local` for a
   local-only board, or `npm run board:deploy` for the configured worker.
1. Run `npm run board:check` with `BOARD_URL` set to the selected board.
2. Set `BOARD_OPERATOR_KEY` and the participant reporter token with Wrangler.
   Never put either in slides, chat, source files, or shell history.
3. Privately distribute `BOARD_URL`, `BOARD_TOKEN`, and the session identifier.
4. Confirm each participant uses an individual private repository and Codespace.

### During and After

- Participants recruit their team, review evidence, approve patches, and authorize phases.
- Board outages do not block the exercise: local evidence is authoritative.
- `reset-board.sh` deletes every team record; announce it first. To run it in
   GitHub Actions, use **Actions > Reset board > Run workflow** and enter `RESET`
   as the confirmation. The workflow uses the `BOARD_URL` repository variable
   and `BOARD_OPERATOR_KEY` repository secret.
- Rotate exposed credentials and retire board access after the event.

For one participant, prefer `npm run board:reset -- --participant <teamId>`.
It preserves every other record. A reset does not clear a participant's local
progress, app data, or Git commits. See the [facilitator guide](../../FACILITATOR.md)
for both API forms, preparation requirements, and pending CodeQL handling.
