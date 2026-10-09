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
5. Follow the [preflight checklist](../../FACILITATOR.md#preflight-checklist):
   verify CodeQL in every repository, pilot the supplied synthetic prototype
   and correction, validate participant identity mapping and measure scan latency.
6. Reset or isolate storage per session and confirm `/api/state` is empty.
   D1 team records are globally keyed; changing the session ID alone does not
   remove old records or release capacity.

### During and After

- Participants initialize Squad and run `squad doctor` in 🖥️ Terminal 1. They then
   open 🤖 Terminal 2, start Copilot, select `gpt-6-luna` with `/model`, and ask
   Squad to create the roster. If prompted during initialization, they answer No
   to adding `@copilot` as an autonomous member and do not add other workshop
   specialists.
- At `Roster approval`, participants select `❯ Yes, hire this team`. If asked
   which language the app uses, they answer `node app`.
- Wait until the participant approves the roster and Squad creates the team
   before they run `npm run workshop:start` in 🖥️ Terminal 1. All `npm` commands
   stay in 🖥️ Terminal 1. After startup and Blue's integration, return them to the
   browser for ordinary city searches and listing counts; the supplied
   challenge input comes in Step 2.
- Board outages do not block the exercise: local evidence is authoritative.
- At minute 16, without the exact-commit initial alert, stop scored progression
   and keep main unchanged. Continue source explanation and resume after the alert.
- At minute 30, distinguish local correction delivered from CodeQL confirmed.
   Pending or failed analysis never counts as completion.
- `reset-board.sh` deletes every team record; announce it first. To run it in
   GitHub Actions, use **Actions > Reset board > Run workflow** and enter `RESET`
   as the confirmation. The workflow uses the `BOARD_URL` repository variable
   and `BOARD_OPERATOR_KEY` repository secret.
- Rotate exposed credentials and retire board access after the event.

For one participant, prefer `npm run board:reset -- --participant <teamId>`.
It preserves every other record. A reset does not clear a participant's local
progress, app data, or Git commits. See the [facilitator guide](../../FACILITATOR.md)
for both API forms, preparation requirements, and pending CodeQL handling.
