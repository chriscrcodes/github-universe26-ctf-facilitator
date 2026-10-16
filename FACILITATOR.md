---
title: Workshop Facilitator Guide
description: "Operator instructions for resetting individual participants or the entire workshop board."
---

## Before the Timer

Prepare individual participant repositories, Node.js 24 LTS, dependencies,
Squad 1.0.0, Copilot access, `gh` authentication, and repository permissions
before the 30-minute exercise. Participants recruit Blue, Red, and Green during
the exercise. Do not preselect their next tasks or overwrite learned histories.

CodeQL is already configured before participants start. Verify supported
licensing, organization policy, JavaScript coverage and a completed successful
analysis in every participant repository. For Default Setup, organizers use
`Settings/security_analysis > CodeQL analysis > Set up > Default` before the
timer. There is no repository-managed security workflow or CI board secret to install.

> [!IMPORTANT]
> Pilot the exact supplied prototype and event CodeQL configuration in an
> authorized disposable repository. Blue integrates that prototype only with
> explicit participant authorization for the isolated synthetic challenge.
> Do not rely on a model-generated mistake or ask Blue to invent another flaw.
> Verify an open `js/sql-injection` finding on the initial pushed SHA and the
> same alert fixed on the corrected SHA. A completed scan with no matching
> finding is a baseline problem, not a completed exercise. Reference material
> supports discussion but cannot substitute for exact-commit scan evidence.

Keep app access on localhost or private Codespaces port forwarding. Use only
the seeded fictitious records, never credentials or real customer data.
Do not expose the deliberately vulnerable training app as a public website.

### Preflight Checklist

1. Confirm each repository namespace, participant push/API access and Actions
  runner eligibility. EMU and organization ownership are event assumptions,
  not proof that each repository can run CodeQL. Verify the actual setup mode
  and push triggers rather than enabling CodeQL during the session.
1. Validate Node.js 24 LTS, dependencies, pinned Squad, `gh` and Copilot access.
  Leave recruitment to the participant. They initialize Squad and run
  `squad init --no-workflows` in 🖥️ Terminal 1 and answer No if asked to add
  `@copilot` as an autonomous team member. They run `squad doctor` in 🖥️ Terminal 1,
  then start Copilot in 🤖 Terminal 2, select `gpt-6-luna` with `/model`, and request
  the roster. Wait for approval and team creation before they run
  `npm run workshop:start` in 🖥️ Terminal 1. Keep all `npm` commands in 🖥️ Terminal 1.
  At `Roster approval`, tell them to select `❯ Yes, hire this team`. If Copilot
  asks which language the app uses, tell them to answer `node app`. Startup
  adopts role contracts, registers and launches the app; it never authorizes
  delivery or phases.
1. Verify normal searches, the supplied synthetic exposure and the bound-query
  correction through the real app. Preserve details, partners and other filters.
1. Validate the mapping among EMU login, repository, board `teamId` and
  `BOARD_SESSION_ID`. Do not infer the GitHub login from a shortened board ID.
1. Reset or isolate board storage before each session. D1 records and capacity
  remain globally keyed by `teamId`; changing only the session ID does not
  clear old records. Confirm `/api/state` is empty before admitting participants.
1. Rehearse at the expected peak cohort size, including starts and board reads.
  Measure initial and corrected scan tail latency using the exact template;
  a local board load test is not a CodeQL capacity test.

### Timed Flow and Recovery

| Minutes | Activity |
| --- | --- |
| 0-3 | Discover Squad and recruit Blue, Red and Green |
| 3-8 | Blue integrates the authorized supplied prototype |
| 8-10 | Participant records normal city result counts, reviews and authorizes push |
| 10-16 | Red explains source while CodeQL runs; participant reviews the alert |
| 16-19 | Green proposes the patch; participant explains and approves it |
| 19-25 | Blue applies the approved correction; local verification passes |
| 25-28 | Participant reviews and authorizes corrected delivery |
| 28-30 | Review final CodeQL evidence if available and debrief |

Have participants initialize Squad and run `squad doctor` in 🖥️ Terminal 1 before
starting Copilot in 🤖 Terminal 2. They set `/model gpt-6-luna` and approve the
roster in that Copilot conversation. Wait for the team to be created before
asking them to start the app with `npm run workshop:start` in 🖥️ Terminal 1. After
Blue's change is restarted, direct the participant back to the browser interface
to record how many listings each city returns.
The supplied challenge input belongs in Step 2, not the initial search activity.

Project the board instead of asking participants to keep a separate board tab
open. Use one Squad conversation plus the app and GitHub evidence tabs.
Ask the participant to name the untrusted input, unsafe SQL construction,
PUBLIC predicate bypass and why binding makes input data rather than syntax.
An agent answer or `--reviewed` flag alone does not prove understanding.

At minute 16, without the matching open initial finding, stop scored progression.
Continue explanation and debrief, but do not modify `main`, approve remediation
or publish the review milestone. Resume when the exact-commit finding arrives.
Calibrate this provisional cutoff from rehearsal measurements. Distinguish
queued analysis, failed analysis, inaccessible API and completed analysis without
the expected finding; they require different recovery actions.

At minute 30, a correction may be locally verified and pushed while the final
scan is pending. Report "Correction delivered, CodeQL pending", not completion.
Resume review after the analysis finishes; never dismiss an alert or alter scan
settings to manufacture completion. GitHub queue and scan time is not guaranteed.

## Milestone Reference

| CLI identifier | Meaning | Required evidence |
| --- | --- | --- |
| `started` | Team registered | Participant registration |
| `red` | Initial challenge delivery | Normal search, exact synthetic exposure receipt and pushed `feature/city-search` |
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

Install this repository's dependencies with Node.js 24 LTS and `npm ci`, then run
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
Set `BOARD_MAX_TEAMS` to a positive integer to enforce an operator-defined
participant cap. Leave it unset for no application-level cap; configure the
same variable in the Cloudflare Worker environment and redeploy to enforce it
on the shared board.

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