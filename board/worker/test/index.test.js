import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import Database from "better-sqlite3";
import app, { createEventRateLimiter, resolveSessionId, validEvent } from "../src/index.js";

let workerSequence = 0;

async function withWorker(fn, { operatorKey = "secret", beforeRun = async () => {}, maxTeams } = {}) {
  const database = new Database(":memory:");
  try {
    for (const migration of ["0001_init.sql", "0002_timing.sql", "0003_ci_completion.sql"]) {
      database.exec(await readFile(new URL(`../migrations/${migration}`, import.meta.url), "utf8"));
    }
    const env = { BOARD_OPERATOR_KEY: operatorKey, BOARD_TOKEN: `worker-reset-${workerSequence++}`,
      ...(maxTeams === undefined ? {} : { BOARD_MAX_TEAMS: String(maxTeams) }),
      BOARD_SESSION_ID: "universe-2026", BOARD_DB: {
      prepare(sql) {
        const statement = database.prepare(sql);
        const bound = (parameters = []) => ({
          first: async () => statement.get(...parameters),
          all: async () => ({ results: statement.all(...parameters) }),
          run: async () => {
            await beforeRun(sql, env);
            return { meta: statement.run(...parameters) };
          },
          bind: (...values) => bound(values),
        });
        return bound();
      },
    } };
    const send = (phase, teamId = "participant-one") => app.request("/api/events", {
      method: "POST", headers: { "content-type": "application/json", "x-board-reporter-token": env.BOARD_TOKEN },
      body: JSON.stringify({ sessionId: env.BOARD_SESSION_ID, teamId,
        alias: "Reset Team", phase, source: "participant" }),
    }, env);
    await fn(env, send);
  } finally {
    database.close();
  }
}

test("worker operator resets one participant and preserves the other record", async () => {
  await withWorker(async (env, send) => {
    assert.equal((await send("started", "participant-two")).status, 201);
    for (const phase of ["started", "red", "purple", "green", "blue"]) {
      assert.equal((await send(phase)).status, phase === "started" ? 201 : 200);
    }
    const before = await (await app.request("/api/state", {}, env)).json();
    const survivor = before.teams.find((team) => team.teamId === "participant-two");
    for (const headers of [{}, { "x-operator-key": "wrong" }]) {
      assert.equal((await app.request("/api/teams/participant-one", { method: "DELETE", headers }, env)).status, 401);
      assert.deepEqual(await (await app.request("/api/state", {}, env)).json(), before);
    }
    const headers = { "x-operator-key": "secret" };
    for (const teamId of ["ab", "x".repeat(81)]) {
      assert.equal((await app.request(`/api/teams/${teamId}`, { method: "DELETE", headers }, env)).status, 400);
    }
    assert.equal((await app.request("/api/teams/participant-one", { method: "DELETE", headers }, env)).status, 204);
    assert.deepEqual(await (await app.request("/api/state", {}, env)).json(), { teams: [survivor] });
    assert.equal((await app.request("/api/teams/participant-one", { method: "DELETE", headers }, env)).status, 404);
    assert.equal((await send("red")).status, 409);
    const registration = await send("started");
    assert.equal(registration.status, 201);
    const { team } = await registration.json();
    assert.equal(team.finishedAt, null);
    assert.equal(team.ciStatus, "pending");
    assert.equal((await app.request("/api/reset", { method: "POST", headers }, env)).status, 204);
    assert.deepEqual(await (await app.request("/api/state", {}, env)).json(), { teams: [] });
  });
});

test("worker individual reset is disabled without an operator key", async () => {
  await withWorker(async (env) => {
    assert.equal((await app.request("/api/teams/participant-one", {
      method: "DELETE", headers: { "x-operator-key": "secret" },
    }, env)).status, 401);
  }, { operatorKey: "" });
});

test("worker cannot recreate a deleted participant from an in-flight phase event", async () => {
  let deleteDuringUpdate = false;
  await withWorker(async (env, send) => {
    assert.equal((await send("started")).status, 201);
    deleteDuringUpdate = true;
    assert.equal((await send("red")).status, 409);
    assert.deepEqual(await (await app.request("/api/state", {}, env)).json(), { teams: [] });
    assert.equal((await send("started")).status, 201);
  }, { beforeRun: async (sql, env) => {
    if (deleteDuringUpdate && /^\s*UPDATE teams SET alias/.test(sql)) {
      deleteDuringUpdate = false;
      const removed = await app.request("/api/teams/participant-one", {
        method: "DELETE", headers: { "x-operator-key": "secret" },
      }, env);
      assert.equal(removed.status, 204);
    }
  } });
});

test("worker rejects CI completion when its participant is deleted during the update", async () => {
  let deleteDuringUpdate = false;
  await withWorker(async (env, send) => {
    for (const phase of ["started", "red", "purple", "green", "blue"]) {
      assert.equal((await send(phase)).status, phase === "started" ? 201 : 200);
    }
    deleteDuringUpdate = true;
    const receipt = await app.request("/api/events", {
      method: "POST", headers: { "content-type": "application/json", "x-board-reporter-token": env.BOARD_TOKEN },
      body: JSON.stringify({ sessionId: env.BOARD_SESSION_ID, teamId: "participant-one",
        phase: "ci-clean", source: "ci", repository: "participant/workshop", commitSha: "a".repeat(40) }),
    }, env);
    assert.equal(receipt.status, 409);
    assert.equal(deleteDuringUpdate, false);
    assert.deepEqual(await (await app.request("/api/state", {}, env)).json(), { teams: [] });
  }, { beforeRun: async (sql, env) => {
    if (deleteDuringUpdate && /^UPDATE teams SET ciStatus/.test(sql)) {
      deleteDuringUpdate = false;
      assert.equal((await app.request("/api/teams/participant-one", {
        method: "DELETE", headers: { "x-operator-key": "secret" },
      }, env)).status, 204);
    }
  } });
});

test("worker defaults its session ID to the current UTC day and accepts a shared override", () => {
  const now = new Date("2026-09-23T23:30:00-07:00");
  assert.equal(resolveSessionId({}, now), "20260924");
  assert.equal(resolveSessionId({ BOARD_SESSION_ID: "rehearsal-2026" }, now), "rehearsal-2026");
});

test("worker accepts authenticated Default Setup completion only after corrected delivery", async () => {
  await withWorker(async (env, send) => {
    const receipt = { sessionId: env.BOARD_SESSION_ID, teamId: "participant-one",
      phase: "ci-clean", source: "codeql", repository: "participant/workshop", commitSha: "b".repeat(40) };
    const complete = (token) => app.request("/api/events", { method: "POST",
      headers: { "content-type": "application/json", "x-board-reporter-token": token },
      body: JSON.stringify(receipt) }, env);
    assert.equal((await complete(env.BOARD_TOKEN)).status, 409);
    for (const phase of ["started", "red", "purple", "green", "blue"]) {
      assert.equal((await send(phase)).status, phase === "started" ? 201 : 200);
    }
    const pending = await (await app.request("/api/state", {}, env)).json();
    assert.equal(pending.teams[0].finishedAt, null);
    assert.equal((await complete("wrong")).status, 401);
    const accepted = await complete(env.BOARD_TOKEN);
    assert.equal(accepted.status, 200);
    const { team } = await accepted.json();
    assert.equal(team.ciStatus, "clean");
    assert.equal(team.finishedAt, team.ciCompletedAt);
    assert.equal(team.ciCommitSha, receipt.commitSha);
    assert.equal(team.ciRepository, receipt.repository);
    const repeated = await complete(env.BOARD_TOKEN);
    assert.equal(repeated.status, 200);
    const { team: repeatedTeam } = await repeated.json();
    assert.equal(repeatedTeam.finishedAt, team.finishedAt);
    assert.equal(repeatedTeam.ciCompletedAt, team.ciCompletedAt);
  });
});

test("worker deployment config does not pin the session ID", async () => {
  const config = await readFile(new URL("../wrangler.jsonc", import.meta.url), "utf8");
  assert.doesNotMatch(config, /"BOARD_SESSION_ID"\s*:/);
});

test("worker deployment config uses the requested Cloudflare name", async () => {
  const config = JSON.parse(await readFile(new URL("../wrangler.jsonc", import.meta.url), "utf8"));
  assert.equal(config.name, "ghu26-tru1378s-board");
  assert.equal(config.d1_databases[0].database_name, config.name);
  assert.match(config.d1_databases[0].database_id, /^[0-9a-f-]{36}$/);
});

test("worker rate limiter permits a large cohort behind one NAT", () => {
  const limiter = createEventRateLimiter();
  for (let index = 0; index < 100; index += 1) {
    assert.equal(limiter.take({
      ip: "192.0.2.60",
      source: "participant",
      teamId: `capacity-${index}`,
      token: "shared-token",
    }), true, `registration ${index + 1}`);
  }
});

test("worker accepts cohorts above the former fixed capacity", async () => {
  await withWorker(async (_env, send) => {
    for (let index = 0; index < 100; index += 1) {
      const response = await send("started", `large-cohort-${index}`);
      assert.equal(response.status, 201, `registration ${index + 1}`);
    }
  });
});

test("worker enforces an optional configured participant capacity", async () => {
  await withWorker(async (_env, send) => {
    assert.equal((await send("started", "limited-one")).status, 201);
    assert.equal((await send("started", "limited-two")).status, 201);
    const overflow = await send("started", "limited-overflow");
    assert.equal(overflow.status, 409);
    assert.deepEqual(await overflow.json(), { error: "board capacity reached" });
  }, { maxTeams: 2 });
});

test("worker rate limiter throttles one abusive participant identity", () => {
  const limiter = createEventRateLimiter({ identityLimit: 3 });
  const identity = {
    ip: "192.0.2.60",
    source: "participant",
    teamId: "burst-team",
    token: "burst-token",
  };

  assert.equal(limiter.take(identity), true);
  assert.equal(limiter.take(identity), true);
  assert.equal(limiter.take(identity), true);
  assert.equal(limiter.take(identity), false);
  assert.equal(limiter.take({ ...identity, teamId: "neighbor-team" }), true);
});

test("worker event validation enforces the phase source contract", () => {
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

test("worker accepts the Red, Purple, Green, Blue phase vocabulary", () => {
  for (const phase of ["started", "red", "purple", "green", "blue"]) {
    assert.equal(validEvent({
      sessionId: "universe-2026",
      teamId: `team-${phase}`,
      alias: "Purple Test",
      phase,
      source: "participant",
    }, "universe-2026"), null, phase);
  }
});

test("worker accepts CI completion payloads for a real repository and commit", () => {
  const payload = {
    sessionId: "universe-2026",
    teamId: "participant-one",
    phase: "ci-clean",
    source: "ci",
    repository: "example/participant-one",
    commitSha: "a".repeat(40),
  };
  assert.equal(validEvent(payload, "universe-2026"), null);
  assert.equal(
    validEvent({ ...payload, repository: "not a repository" }, "universe-2026"),
    "invalid repository"
  );
  assert.equal(
    validEvent({ ...payload, commitSha: "not-a-sha" }, "universe-2026"),
    "invalid commitSha"
  );
  assert.equal(
    validEvent({ ...payload, phase: "blue" }, "universe-2026"),
    "invalid CI phase"
  );
  assert.equal(
    validEvent({ ...payload, extra: true }, "universe-2026"),
    "CI payload must contain exactly sessionId, teamId, phase, source, repository, commitSha"
  );
});
