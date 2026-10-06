---
title: Workshop Facilitator Guide
description: "Operator instructions for resetting individual participants or the entire workshop board."
---

## Before the Timer

Prepare individual participant repositories, Node.js 22, dependencies,
Squad 0.13.1, Copilot access, `gh` authentication, and repository permissions
before the 30-minute exercise. Participants recruit Blue, Red, and Green during
the exercise. Do not preselect their next tasks or overwrite learned histories.

CodeQL Default Setup requires supported repository licensing and organization
policy, with permission to configure code scanning. The participant enables
it at `Settings/security_analysis > CodeQL analysis > Set up > Default`.
There is no repository-managed security workflow or CI board secret to install.

> [!IMPORTANT]
> Pilot the exact participant template and Default Setup in a disposable
> authorized repository before scheduling the workshop. This checkout does
> not guarantee that Blue's eventual delivery contains a SQL injection finding.
> Never ask Blue to deliberately introduce one. A safe delivery with no finding
> is valid; the correction milestones must not be fabricated for that outcome.
> Reference material can support discussion, not substitute for scan evidence.

The timer budgets 3 minutes for discovery, 9 for delivery, 8 for review, 8 for
correction, and 2 for debrief. GitHub queue and scan time is not guaranteed.
If analysis is pending when time ends, retain that status and resume later.

## Milestone Reference

| CLI identifier | Meaning | Required evidence |
| --- | --- | --- |
| `started` | Team registered | Participant registration |
| `red` | Initial delivery | Normal public search checks and pushed `main` |
| `purple` | Security review | Actual CodeQL finding reviewed by the participant |
| `green` | Verified correction | Approved scope and passing local verification |
| `blue` | Corrected delivery | Regression evidence and pushed correction |
| `codeql` | Final completion | Same finding fixed; exact commit analyses clean |

Wire identifiers remain compatible with existing board records. The final
publisher sends `source: codeql`, `phase: ci-clean`; older CI reporters remain
compatible. Board reporter tokens are a trusted workshop reporting boundary,
not independent GitHub attestation. The participant collector verifies GitHub;
the board does not re-query GitHub for every received event.

Completed local phases are retained when reporting fails; there is no automatic
replay or automatic recovery of earlier missing board events. Use the local
recap for offline participants rather than resetting a whole room.

## Board Administration

Use an operator terminal with the board's `BOARD_OPERATOR_KEY` configured.
Keep this key private; participants need only the reporter token. Never commit
keys or include them in chat messages.

Set `BOARD_URL` to your local or hosted board. For local startup and participant
connection settings, see the [local board reference](README.md#local-board-reference).

```bash
export BOARD_URL=http://127.0.0.1:8080
```

The operator CLI supports local loopback HTTP and deployed HTTPS boards:

```bash
npm run board:reset -- --participant your-github-login
npm run board:reset -- --all
```

Both commands require the confirmation `RESET` and the operator key. Prefer
the participant-specific command when only one record needs recovery.

### Reset one participant

Select the exact `teamId` returned by `/api/state`. For registrations using
`BOARD_USER`, this is the lowercase GitHub login, not the display alias.

```bash
curl --fail-with-body --silent --show-error "$BOARD_URL/api/state"
PARTICIPANT_ID=your-github-login
curl --fail-with-body --silent --show-error \
  --request DELETE \
  --header "x-operator-key: $BOARD_OPERATOR_KEY" \
  "$BOARD_URL/api/teams/$PARTICIPANT_ID"
```

A successful reset returns HTTP 204 with no body. Other participants remain
unchanged. An unknown participant returns 404; an invalid identifier returns
400; a missing, incorrect or unconfigured operator key returns 401. The same
endpoint is available on the hosted worker board.

> [!IMPORTANT]
> This deletes the board record only. It does not reset the participant's app,
> Git commits, local progress or pending board events. The participant must
> explicitly reset local workshop state before registering again. A fresh
> registration can recreate the record; deletion does not revoke their token.

### Reset the entire board

> [!WARNING]
> This removes every participant from the board. Use the individual reset above
> when only one participant needs a fresh start.

```bash
curl --fail-with-body --silent --show-error \
  --request POST \
  --header "x-operator-key: $BOARD_OPERATOR_KEY" \
  "$BOARD_URL/api/reset"
```

A successful reset returns HTTP 204 with no body. The operator-key requirements
and board-only scope are the same as for an individual reset.

## Local Board Reference

Install this repository's dependencies with Node.js 22 and `npm ci`, then run
from the facilitator repository root:

```bash
export BOARD_SESSION_ID=local-workshop
export BOARD_TOKEN="$(openssl rand -hex 24)"
export BOARD_OPERATOR_KEY="$(openssl rand -hex 24)"
npm run board:local
```

Open <http://127.0.0.1:8080>. This starts the board and its API, not the hotel
app. No Cloudflare account, Wrangler deployment, or D1 database is needed.
If port 8080 is occupied, use `PORT=8081 npm run board:local`.
Set `BOARD_HOST` explicitly only when another machine must access the board.

> [!IMPORTANT]
> Local records are held in memory. Restarting the board clears every record.
> Share the reporter token privately; participants never receive the operator key.
> GitHub avatars and the workshop's GitHub/CodeQL activities require internet
> access even when the board runs locally.

Give participants the board URL, matching `BOARD_SESSION_ID`, and reporter
token. Their
[connection instructions](https://github.com/chriscrcodes/github-universe26-ctf#connect-to-the-workshop-board)
are maintained in the participant repository. `ALLOW_LOCAL_BOARD=1` is needed
by the participant reporter only when using a loopback board URL.

## Rehearsal Tools

Use `npm run load:board` only on a board prepared for a load rehearsal. Set
`BOARD_SESSION_ID` to match the server. The command creates synthetic records;
never run it on an active participant board.

`scripts/restart-workshop.sh` is now a board-only compatibility launcher.
It does not start or reset any participant app and never kills a process by
port. Stop a local board with Ctrl+C in its owning terminal, then start it
again when clearing all in-memory records is intended.