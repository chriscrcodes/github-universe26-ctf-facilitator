---
title: GitHub Universe CTF Facilitator
description: "Private operator repository for the workshop board, resets, deployment, and facilitator materials."
---

## Facilitator Repository

The workshop board and all operator actions live here, not in participant
repositories. Keep this repository private and do not store credentials in it.
The [participant workshop](https://github.com/chriscrcodes/github-universe26-ctf)
contains the hotel app, role contracts, and progress reporter only.

## Local Board Reference

With Node.js 24 LTS, install this repository's dependencies using `npm ci`.
Follow the [facilitator guide](FACILITATOR.md#local-board-reference) to set
the session and credentials, then run `npm run board:local`.
The board opens at <http://127.0.0.1:8080>; use `PORT=8081` if that port is occupied.
The hotel app is not installed or started by this repository.

![Workshop scoreboard](.github/images/arcade-scoreboard-participant.png)

## Operator Commands

| Command | Purpose |
| --- | --- |
| `npm run board:local` | Start the loopback Express board |
| `npm run board:check` | Check `BOARD_URL` health and state |
| `npm run board:reset -- --participant <teamId>` | Reset one participant after confirmation |
| `npm run board:reset -- --all` | Reset every participant after confirmation |
| `npm run board:deploy` | Confirm and deploy the worker from this repository |
| `npm run load:board` | Generate rehearsal events on an isolated board |
| `npm test` | Test the board and operator contracts |

Set `BOARD_URL` to your local or hosted board before checks or resets. Keep
`BOARD_OPERATOR_KEY` private. Board resets do not reset the participant's app,
Git commits, or local progress. See [FACILITATOR.md](FACILITATOR.md) for the
HTTP/API contracts, preparation checklist, and evidence milestones.

Express state is in memory; stopping or restarting the local process clears
all its records. Use an individual API reset to recover one participant.
The optional cloud deployment keeps records in D1. The
[runbook](facilitator/facilitator-kit/RUNBOOK.md) covers setup and incident handling.

The [facilitator kit](facilitator/facilitator-kit/README.md) contains slides
and Cloudflare scripts. The existing **Reset board** GitHub Actions workflow
remains here and uses the operator key from this repository's secrets.

## Tests

`npm test` runs the local board, worker and operator suites without a running
service. External checks run separately:

```bash
BOARD_URL=http://127.0.0.1:8080 npm run test:integration
```

Use an isolated rehearsal board with the matching `BOARD_SESSION_ID` and
reporter token already configured in your terminal. These checks create teams
and send a rate-limit probe. If `BOARD_OPERATOR_KEY` is configured, they also
reset the entire board; never run them against an active workshop. A missing
board fails the suite rather than silently skipping it. The operator reset
check is skipped when its key is not configured. These tests are not a hosted
CodeQL pilot.