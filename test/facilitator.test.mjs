import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { execFile } from "node:child_process";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { createBoard } = require("../board/server/src/server.js");
const root = fileURLToPath(new URL("../", import.meta.url));

function runOperator(script, args, environment, input = "") {
  return new Promise((resolve, reject) => {
    const child = execFile("bash", [path.join(root, script), ...args], {
      env: { ...process.env, ...environment }, timeout: 5000,
    }, (error, stdout, stderr) => error ? reject(Object.assign(error, { stdout, stderr })) : resolve({ stdout, stderr }));
    child.stdin.end(input);
  });
}

test("facilitator sequence keeps one participant through every evidence gate", async () => {
  const board = createBoard({ sessionId: "facilitator-test", operatorKey: "secret", port: 0 });
  const server = await board.start(0);
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  const headers = { "content-type": "application/json" };
  const team = {
    sessionId: "facilitator-test",
    teamId: "participant-one",
    alias: "Purple Team",
    source: "participant",
  };

  try {
    for (const [phase, expectedStatus] of [
      ["started", 201],
      ["red", 200],
      ["purple", 200],
      ["green", 200],
      ["blue", 200],
    ]) {
      const response = await fetch(`${baseUrl}/api/events`, {
        method: "POST",
        headers,
        body: JSON.stringify({ ...team, phase }),
      });
      assert.equal(response.status, expectedStatus, phase);
      const state = await (await fetch(`${baseUrl}/api/state`)).json();
      assert.equal(state.teams.length, 1, `${phase} must keep one participant`);
      assert.equal(state.teams[0].teamId, team.teamId);
      assert.equal(state.teams[0].phase, phase);
    }
  } finally {
    await board.stop();
  }
});

test("operator CLI resets one participant or all records on an isolated local board", async () => {
  const board = createBoard({ sessionId: "operator-test", reporterToken: "operator-reporter", operatorKey: "operator-key",
    host: "127.0.0.1" });
  const server = await board.start(0);
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const script = "facilitator/facilitator-kit/cloudflare/reset-board.sh";
  const env = { BOARD_URL: baseUrl, BOARD_OPERATOR_KEY: "operator-key", RESET_CONFIRMATION: "RESET" };
  try {
    for (const teamId of ["participant-one", "participant-two"]) {
      assert.equal((await fetch(`${baseUrl}/api/events`, { method: "POST",
        headers: { "content-type": "application/json", "x-board-reporter-token": "operator-reporter" },
        body: JSON.stringify({ sessionId: "operator-test", teamId, alias: "Operator Test", phase: "started", source: "participant" }) })).status, 201);
    }
    await assert.rejects(runOperator(script, ["--all"], { ...env, RESET_CONFIRMATION: "NO" }));
    await assert.rejects(runOperator(script, ["--participant", "participant-one"], { ...env, BOARD_OPERATOR_KEY: "wrong" }));
    assert.equal((await (await fetch(`${baseUrl}/api/state`)).json()).teams.length, 2);
    const individual = await runOperator(script, ["--participant", "participant-one"], env);
    assert.match(individual.stdout, /Other participants remain unchanged/);
    assert.match(individual.stdout, /Reset HTTP 204/);
    const { teams } = await (await fetch(`${baseUrl}/api/state`)).json();
    assert.deepEqual(teams.map((team) => team.teamId), ["participant-two"]);
    const global = await runOperator(script, ["--all"], env);
    assert.match(global.stdout, /deletes every team record/);
    assert.deepEqual(await (await fetch(`${baseUrl}/api/state`)).json(), { teams: [] });
  } finally {
    await board.stop();
  }
});

test("operator reset rejects non-loopback HTTP, embedded credentials, and unknown options", async () => {
  const script = "facilitator/facilitator-kit/cloudflare/reset-board.sh";
  const env = { BOARD_OPERATOR_KEY: "test-key", RESET_CONFIRMATION: "RESET" };
  for (const BOARD_URL of ["http://example.invalid", "https://user:fake@example.invalid", "https://example.invalid?query=1"]) {
    await assert.rejects(runOperator(script, ["--all"], { ...env, BOARD_URL }), /HTTPS or a loopback/);
  }
  await assert.rejects(runOperator(script, ["--unknown"], { ...env, BOARD_URL: "http://127.0.0.1:1" }), /Usage/);
});

test("deployment resolves the worker from the facilitator repository without a participant checkout", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "facilitator-deploy-"));
  try {
    const bin = path.join(directory, "bin");
    await mkdir(bin);
    const wrangler = path.join(bin, "wrangler");
    await writeFile(wrangler, '#!/usr/bin/env node\nconsole.log(JSON.stringify({cwd:process.cwd(),args:process.argv.slice(2)}));\n', { mode: 0o755 });
    const result = await runOperator("facilitator/facilitator-kit/cloudflare/deploy-board.sh", [], {
      PATH: `${bin}:${process.env.PATH}`, WRANGLER_BIN: wrangler,
      WORKSHOP_REPO: path.join(directory, "absent-participant"),
    }, "DEPLOY\n");
    assert.equal((result.stdout.match(/board\/worker/g) || []).length, 3);
    assert.match(result.stdout, /migrations/);
    assert.match(result.stdout, /deploy/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("board-only rehearsal launcher rejects old app flags without touching processes", async () => {
  await assert.rejects(runOperator("scripts/restart-workshop.sh", ["--fixed"], { BOARD_TOKEN: "fake-token" }), /Board-only launcher/);
});
