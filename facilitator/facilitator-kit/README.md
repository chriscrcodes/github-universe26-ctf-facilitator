---
title: Facilitator Kit
description: "Private workshop runbook, slides, and board operations."
---

## Facilitator Kit

This kit lives with the board in the private facilitator repository. Never
store participant, operator, GitHub, or Cloudflare secret values here.
Install board dependencies from the repository root with `npm ci`; the scripts
no longer require a participant repository checkout.

- `RUNBOOK.md` provides the delivery and recovery checklist.
- `slides/` has the English outline; use the
  [approved PowerPoint template](../Universe%202026%20Presentation%20Template.potx).
- `cloudflare/` contains deployment, reset, and health-check scripts.
- `interaction-log.md` preserves historical rehearsal observations, not an
  active validation checklist.

See the [operator guide](../../FACILITATOR.md) for local startup and individual
participant resets.
