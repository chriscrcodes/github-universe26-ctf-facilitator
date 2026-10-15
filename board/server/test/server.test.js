const test = require("node:test");
const assert = require("node:assert/strict");
const { createBoard, validEvent } = require("../src/server");

async function withBoard(fn, options = {}) {
  const board = createBoard({ sessionId: "universe-2026", operatorKey: "secret", port: 0, ...options });
  const server = await board.start(0);
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;
  try {
    await fn(baseUrl);
  } finally {
    await board.stop();
  }
}

test("board can bind explicitly to loopback without starting the workshop app", async () => {
  const board = createBoard({ host: "127.0.0.1", sessionId: "local-workshop", reporterToken: "", operatorKey: "" });
  const server = await board.start(0);
  try {
    const address = server.address();
    assert.equal(address.address, "127.0.0.1");
    const baseUrl = `http://127.0.0.1:${address.port}`;
    const health = await fetch(`${baseUrl}/health`);
    assert.deepEqual(await health.json(), { ok: true, sessionId: "local-workshop" });
    assert.equal((await fetch(baseUrl)).status, 200);
    assert.deepEqual(await (await fetch(`${baseUrl}/api/state`)).json(), { teams: [] });
  } finally {
    await board.stop();
  }
});

test("board requires the shared reporter token when configured", async () => {
  const board = createBoard({ sessionId: "universe-2026", reporterToken: "shared-token", port: 0 });
  const server = await board.start(0);
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;
  const event = {
    sessionId: "universe-2026",
    teamId: "token-team",
    alias: "Purple Test",
    phase: "started",
    source: "participant",
  };

  try {
    for (const headers of [
      { "content-type": "application/json" },
      { "content-type": "application/json", "x-board-reporter-token": "wrong-token" },
    ]) {
      const rejected = await fetch(`${baseUrl}/api/events`, {
        method: "POST",
        headers,
        body: JSON.stringify(event),
      });
      assert.equal(rejected.status, 401);
    }

    const accepted = await fetch(`${baseUrl}/api/events`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-board-reporter-token": "shared-token" },
      body: JSON.stringify(event),
    });
    assert.equal(accepted.status, 201);
  } finally {
    await board.stop();
  }
});

test("board accepts an allowlisted event and returns state", async () => {
  await withBoard(async (baseUrl) => {
    const event = {
      sessionId: "universe-2026",
      teamId: "team-1",
      alias: "Purple Test",
      phase: "started",
      source: "participant",
    };

    const create = await fetch(`${baseUrl}/api/events`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(event),
    });
    assert.equal(create.status, 201);
    const createdBody = await create.json();
    assert.ok(createdBody.team.updatedAt);

    const state = await fetch(`${baseUrl}/api/state`);
    assert.equal(state.status, 200);
    const stateBody = await state.json();
    assert.equal(stateBody.teams.length, 1);
  });
});

test("event validation enforces the phase source contract", () => {
  const combinations = [
    ["started", "participant", null],
    ["red", "participant", null],
    ["blue", "participant", null],
    ["purple", "participant", null],
    ["green", "participant", null],
    ["started", "actions", "invalid source"],
    ["red", "actions", "invalid source"],
    ["blue", "actions", "invalid source"],
    ["purple", "actions", "invalid source"],
    ["green", "actions", "invalid source"],
  ];

  for (const [phase, source, expected] of combinations) {
    const payload = {
      sessionId: "universe-2026",
      teamId: `team-${phase}-${source}`,
      alias: "Purple Test",
      phase,
      source,
    };
    assert.equal(validEvent(payload, "universe-2026"), expected, `${phase}/${source}`);
  }
});

test("CI completion uses the shared reporter token and cannot be declared by a participant", async () => {
  await withBoard(async (baseUrl) => {
    const headers = {
      "content-type": "application/json",
      "x-board-reporter-token": "participant-token",
    };
    const ciEvent = {
      sessionId: "universe-2026",
      teamId: "hybrid-team",
      phase: "ci-clean",
      source: "ci",
      repository: "octo/ctf",
      commitSha: "a".repeat(40),
    };

    for (const phase of ["started", "red", "purple", "green", "blue"]) {
      const response = await fetch(`${baseUrl}/api/events`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          sessionId: "universe-2026",
          teamId: "hybrid-team",
          alias: "Hybrid Team",
          phase,
          source: "participant",
        }),
      });
      assert.equal(response.status, phase === "started" ? 201 : 200);
    }

    const participantClaim = await fetch(`${baseUrl}/api/events`, {
      method: "POST",
      headers,
      body: JSON.stringify({ ...ciEvent, source: "participant" }),
    });
    assert.equal(participantClaim.status, 400);

    const unauthenticated = await fetch(`${baseUrl}/api/events`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(ciEvent),
    });
    assert.equal(unauthenticated.status, 401);

    const accepted = await fetch(`${baseUrl}/api/events`, {
      method: "POST",
      headers,
      body: JSON.stringify(ciEvent),
    });
    assert.equal(accepted.status, 200);
    assert.equal((await accepted.json()).team.ciStatus, "clean");
  }, { reporterToken: "participant-token" });
});

test("CI completion validates its repository and commit SHA", () => {
  const base = {
    sessionId: "universe-2026",
    teamId: "validation-team",
    phase: "ci-clean",
    source: "ci",
    repository: "octo/ctf",
    commitSha: "b".repeat(40),
  };
  assert.equal(validEvent(base, "universe-2026"), null);
  assert.equal(validEvent({ ...base, repository: "not a repo" }, "universe-2026"), "invalid repository");
  assert.equal(validEvent({ ...base, commitSha: "not-a-sha" }, "universe-2026"), "invalid commitSha");
  assert.equal(validEvent({ ...base, phase: "blue" }, "universe-2026"), "invalid CI phase");
});

test("Default Setup review can complete the board without a custom CI workflow", async () => {
  await withBoard(async (baseUrl) => {
    const headers = { "content-type": "application/json", "x-board-reporter-token": "review-token" };
    const receipt = { sessionId: "universe-2026", teamId: "review-team", phase: "ci-clean", source: "codeql",
      repository: "participant/workshop", commitSha: "b".repeat(40) };
    const send = (payload, requestHeaders = headers) => fetch(`${baseUrl}/api/events`, {
      method: "POST", headers: requestHeaders, body: JSON.stringify(payload) });
    assert.equal((await send(receipt)).status, 409);
    for (const phase of ["started", "red", "purple", "green", "blue"]) {
      assert.equal((await send({ sessionId: receipt.sessionId, teamId: receipt.teamId,
        alias: "Review Team", phase, source: "participant" })).status, phase === "started" ? 201 : 200);
    }
    assert.equal((await send(receipt, { "content-type": "application/json" })).status, 401);
    const accepted = await send(receipt);
    assert.equal(accepted.status, 200);
    const { team } = await accepted.json();
    assert.equal(team.ciStatus, "clean");
    assert.equal(team.ciCommitSha, receipt.commitSha);
    assert.equal(team.ciRepository, receipt.repository);
  }, { reporterToken: "review-token" });
});

test("CI completion follows the locally verified participant phases", async () => {
  await withBoard(async (baseUrl) => {
    const headers = { "content-type": "application/json", "x-board-reporter-token": "participant-token" };
    const participant = (phase) => ({
      sessionId: "universe-2026",
      teamId: "ordered-team",
      alias: "Ordered Team",
      phase,
      source: "participant",
    });
    const ciEvent = {
      sessionId: "universe-2026",
      teamId: "ordered-team",
      phase: "ci-clean",
      source: "ci",
      repository: "octo/ctf",
      commitSha: "c".repeat(40),
    };

    let response = await fetch(`${baseUrl}/api/events`, {
      method: "POST", headers, body: JSON.stringify(participant("started")),
    });
    assert.equal(response.status, 201);
    response = await fetch(`${baseUrl}/api/events`, {
      method: "POST", headers, body: JSON.stringify(ciEvent),
    });
    assert.equal(response.status, 409);

    for (const phase of ["red", "purple", "green", "blue"]) {
      response = await fetch(`${baseUrl}/api/events`, {
        method: "POST", headers, body: JSON.stringify(participant(phase)),
      });
      assert.equal(response.status, 200);
    }
    response = await fetch(`${baseUrl}/api/events`, {
      method: "POST", headers, body: JSON.stringify(ciEvent),
    });
    assert.equal(response.status, 200);
  }, { reporterToken: "participant-token" });
});

test("board accepts cohorts above the former fixed capacity", async () => {
  await withBoard(async (baseUrl) => {
    for (let index = 0; index < 100; index += 1) {
      const response = await fetch(`${baseUrl}/api/events`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "192.0.2.60" },
        body: JSON.stringify({
          sessionId: "universe-2026",
          teamId: `capacity-${index}`,
          alias: `Team ${index}`,
          phase: "started",
          source: "participant",
        }),
      });
      assert.equal(response.status, 201);
    }
    const state = await (await fetch(`${baseUrl}/api/state`)).json();
    assert.equal(state.teams.length, 100);
    assert.ok(state.teams.some((team) => team.teamId === "capacity-0"));
    assert.ok(state.teams.every((team) => team.ciStatus === "pending"));
  });
});

test("board enforces an optional configured participant capacity", async () => {
  await withBoard(async (baseUrl) => {
    for (let index = 0; index < 2; index += 1) {
      const response = await fetch(`${baseUrl}/api/events`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          sessionId: "universe-2026",
          teamId: `limited-${index}`,
          alias: `Team ${index}`,
          phase: "started",
          source: "participant",
        }),
      });
      assert.equal(response.status, 201);
    }
    const response = await fetch(`${baseUrl}/api/events`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        sessionId: "universe-2026",
        teamId: "limited-overflow",
        alias: "Overflow Team",
        phase: "started",
        source: "participant",
      }),
    });
    assert.equal(response.status, 409);
    assert.deepEqual(await response.json(), { error: "board capacity reached" });
  }, { maxTeams: 2 });
});

test("board throttles an abusive burst for one participant identity", async () => {
  await withBoard(async (baseUrl) => {
    const event = {
      sessionId: "universe-2026",
      teamId: "burst-team",
      alias: "Burst Team",
      phase: "started",
      source: "participant",
    };
    const headers = {
      "content-type": "application/json",
      "x-board-reporter-token": "burst-token",
      "x-forwarded-for": "192.0.2.60",
    };

    for (const expectedStatus of [201, 409, 409]) {
      const response = await fetch(`${baseUrl}/api/events`, {
        method: "POST",
        headers,
        body: JSON.stringify(event),
      });
      assert.equal(response.status, expectedStatus);
    }

    const throttled = await fetch(`${baseUrl}/api/events`, {
      method: "POST",
      headers,
      body: JSON.stringify(event),
    });
    assert.equal(throttled.status, 429);
    assert.deepEqual(await throttled.json(), { error: "rate limit exceeded" });

    const neighbor = await fetch(`${baseUrl}/api/events`, {
      method: "POST",
      headers,
      body: JSON.stringify({ ...event, teamId: "neighbor-team", alias: "Neighbor Team" }),
    });
    assert.equal(neighbor.status, 201);
  }, {
    reporterToken: "burst-token",
    rateLimit: { identityLimit: 3 },
  });
});

test("board enforces phase source combinations before persistence", async () => {
  await withBoard(async (baseUrl) => {
    for (const [index, phase, source] of [
      [0, "started", "participant"],
      [1, "red", "participant"],
      [2, "purple", "participant"],
      [3, "green", "participant"],
      [4, "blue", "participant"],
    ]) {
      const response = await fetch(`${baseUrl}/api/events`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          sessionId: "universe-2026",
          teamId: "accepted-phases",
          alias: "Purple Test",
          phase,
          source,
        }),
      });
      assert.equal(response.status, index === 0 ? 201 : 200, `${phase}/${source}`);
    }

    for (const [phase, source] of [
      ["started", "actions"],
      ["red", "actions"],
      ["blue", "actions"],
      ["purple", "actions"],
      ["green", "actions"],
    ]) {
      const response = await fetch(`${baseUrl}/api/events`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          sessionId: "universe-2026",
          teamId: `rejected-${phase}`,
          alias: "Purple Test",
          phase,
          source,
        }),
      });
      assert.equal(response.status, 400, `${phase}/${source}`);
      assert.deepEqual(await response.json(), { error: "invalid source" });
    }

    const state = await fetch(`${baseUrl}/api/state`);
    assert.equal((await state.json()).teams.length, 1);
  });
});

test("board requires Red, Purple, and Green before Blue reaches victory", async () => {
  await withBoard(async (baseUrl) => {
    const headers = { "content-type": "application/json" };
    const event = (phase) => ({
      sessionId: "universe-2026",
      teamId: "victory-team",
      alias: "Purple Test",
      phase,
      source: "participant",
    });

    for (const phase of ["started", "red", "purple", "green", "blue"]) {
      const response = await fetch(`${baseUrl}/api/events`, {
        method: "POST",
        headers,
        body: JSON.stringify(event(phase)),
      });
      assert.equal(response.status, phase === "started" ? 201 : 200, phase);
    }

    const skipped = await fetch(`${baseUrl}/api/events`, {
      method: "POST",
      headers,
      body: JSON.stringify({ ...event("green"), teamId: "skipped-team" }),
    });
    assert.equal(skipped.status, 409, "a team must start at registration");
  });
});

test("board rejects unknown fields and protects reset", async () => {
  await withBoard(async (baseUrl) => {
    const invalid = await fetch(`${baseUrl}/api/events`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        sessionId: "universe-2026",
        teamId: "team-2",
        alias: "Purple Test",
        phase: "started",
        source: "participant",
        repository: "forbidden",
      }),
    });
    assert.equal(invalid.status, 400);

    const resetDenied = await fetch(`${baseUrl}/api/reset`, { method: "POST" });
    assert.equal(resetDenied.status, 401);

    const resetAllowed = await fetch(`${baseUrl}/api/reset`, {
      method: "POST",
      headers: { "x-operator-key": "secret" },
    });
    assert.equal(resetAllowed.status, 204);
  });
});

test("operator can reset one participant without changing other teams", async () => {
  await withBoard(async (baseUrl) => {
    const register = (teamId) => fetch(`${baseUrl}/api/events`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sessionId: "universe-2026", teamId,
        alias: "Reset Team", phase: "started", source: "participant" }),
    });
    assert.equal((await register("participant-one")).status, 201);
    assert.equal((await register("participant-two")).status, 201);
    const before = await (await fetch(`${baseUrl}/api/state`)).json();
    const survivor = before.teams.find((team) => team.teamId === "participant-two");
    for (const headers of [{}, { "x-operator-key": "wrong" }]) {
      const denied = await fetch(`${baseUrl}/api/teams/participant-one`, { method: "DELETE", headers });
      assert.equal(denied.status, 401);
      assert.deepEqual(await (await fetch(`${baseUrl}/api/state`)).json(), before);
    }
    const headers = { "x-operator-key": "secret" };
    for (const teamId of ["ab", "x".repeat(81)]) {
      assert.equal((await fetch(`${baseUrl}/api/teams/${teamId}`, { method: "DELETE", headers })).status, 400);
    }
    const removed = await fetch(`${baseUrl}/api/teams/participant-one`, { method: "DELETE", headers });
    assert.equal(removed.status, 204);
    assert.deepEqual(await (await fetch(`${baseUrl}/api/state`)).json(), { teams: [survivor] });
    assert.equal((await fetch(`${baseUrl}/api/teams/participant-one`, { method: "DELETE", headers })).status, 404);
    assert.equal((await register("participant-one")).status, 201);
    assert.equal((await fetch(`${baseUrl}/api/reset`, { method: "POST", headers })).status, 204);
    assert.deepEqual(await (await fetch(`${baseUrl}/api/state`)).json(), { teams: [] });
  });
});

test("individual reset is disabled without an operator key", async () => {
  await withBoard(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/teams/participant-one`, {
      method: "DELETE", headers: { "x-operator-key": "secret" },
    });
    assert.equal(response.status, 401);
  }, { operatorKey: "" });
});

test("board stamps mission timing for diagnostics and aggregate rehearsal analysis", async () => {
  await withBoard(async (baseUrl) => {
    const headers = { "content-type": "application/json" };
    const event = (phase) => ({
      sessionId: "universe-2026",
      teamId: "timed-team",
      alias: "Purple Test",
      phase,
      source: "participant",
    });

    const registration = await fetch(`${baseUrl}/api/events`, {
      method: "POST",
      headers,
      body: JSON.stringify(event("started")),
    });
    const { team: registered } = await registration.json();
    assert.ok(registered.startedAt, "registration stamps startedAt");
    assert.equal(registered.finishedAt, null, "an unfinished team has no finish time");

    let latest = registered;
    for (const phase of ["red", "purple", "green", "blue"]) {
      const response = await fetch(`${baseUrl}/api/events`, {
        method: "POST",
        headers,
        body: JSON.stringify(event(phase)),
      });
      ({ team: latest } = await response.json());
      assert.equal(latest.startedAt, registered.startedAt, `startedAt is preserved through ${phase}`);
      assert.equal(latest.finishedAt, null, `${phase} does not complete hosted CodeQL review`);
    }

    const completion = await fetch(`${baseUrl}/api/events`, { method: "POST", headers,
      body: JSON.stringify({ sessionId: "universe-2026", teamId: "timed-team", phase: "ci-clean", source: "codeql",
        repository: "participant/workshop", commitSha: "b".repeat(40) }) });
    assert.equal(completion.status, 200);
    ({ team: latest } = await completion.json());
    assert.equal(latest.finishedAt, latest.ciCompletedAt);
    assert.equal(latest.startedAt, registered.startedAt);
    const repeated = await fetch(`${baseUrl}/api/events`, { method: "POST", headers,
      body: JSON.stringify({ sessionId: "universe-2026", teamId: "timed-team", phase: "ci-clean", source: "codeql",
        repository: "participant/workshop", commitSha: "b".repeat(40) }) });
    const { team: repeatedTeam } = await repeated.json();
    assert.equal(repeatedTeam.finishedAt, latest.finishedAt, "repeated receipts preserve the first completion time");
    assert.equal(repeatedTeam.ciCompletedAt, latest.ciCompletedAt);
    const state = await (await fetch(`${baseUrl}/api/state`)).json();
    assert.equal(state.teams[0].finishedAt, latest.finishedAt, "timing is exposed on /api/state");
  });
});
