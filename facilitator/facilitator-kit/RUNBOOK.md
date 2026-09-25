# Workshop facilitator runbook

## Before participants arrive

1. Run `cloudflare/deploy-board.sh`, then `cloudflare/check-board.sh`.
2. Set `BOARD_OPERATOR_KEY` and the participant reporter token with Wrangler.
   Never put either in slides, chat, source files, or shell history.
3. Privately distribute `BOARD_URL`, `BOARD_TOKEN`, and the session identifier.
4. Confirm each participant uses an individual private repository and Codespace.

## During and after

- Participants make predictions, approve patches, and authorize phases.
- Board outages do not block the exercise: local evidence is authoritative.
- `reset-board.sh` deletes every team record; announce it first. To run it in
   GitHub Actions, use **Actions > Reset board > Run workflow** and enter `RESET`
   as the confirmation. The workflow uses the `BOARD_URL` repository variable
   and `BOARD_OPERATOR_KEY` repository secret.
- Rotate exposed credentials and retire board access after the event.
