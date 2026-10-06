import test from "node:test";
import assert from "node:assert/strict";
import { access, readFile, readdir } from "node:fs/promises";

const root = new URL("../", import.meta.url);
const read = (file) => readFile(new URL(file, root), "utf8");

test("facilitator owns board dependencies, tests, and reset commands", async () => {
  const manifest = JSON.parse(await read("package.json"));
  assert.deepEqual(manifest.workspaces, ["board/server", "board/worker"]);
  assert.equal(manifest.scripts["board:local"], "npm --workspace @github-universe26/board-server start -- --local");
  assert.match(manifest.scripts["board:reset"], /reset-board\.sh/);
  assert.ok(manifest.devDependencies["better-sqlite3"]);
  const workerTests = await read("board/worker/test/index.test.js");
  assert.doesNotMatch(workerTests, /app\/package\.json/);
  for (const file of ["board/server/src/server.js", "board/worker/src/index.js", "board/web/index.html",
    "scripts/load-board.mjs", ".github/images/arcade-scoreboard-participant.png", ".github/workflows/reset-board.yml"]) {
    await access(new URL(file, root));
  }
});

test("facilitator guide owns local startup and isolated or global resets", async () => {
  const files = await readdir(root);
  assert.ok(files.includes("FACILITATOR.md"));
  assert.ok(!files.includes("facilitator.md"));
  const guide = await read("FACILITATOR.md");
  assert.match(guide, /^---\ntitle: Workshop Facilitator Guide\ndescription: .+\n---/);
  assert.match(guide, /BOARD_OPERATOR_KEY/);
  assert.match(guide, /BOARD_SESSION_ID=local-workshop/);
  assert.match(guide, /npm run board:local/);
  assert.match(guide, /--request DELETE[\s\S]*x-operator-key[\s\S]*\/api\/teams\/\$PARTICIPANT_ID/);
  assert.match(guide, /--request POST[\s\S]*x-operator-key[\s\S]*\/api\/reset/);
  assert.match(guide, /Other participants remain[\s\S]*unchanged/);
  assert.match(guide, /does not reset the participant's app/);
  assert.match(guide, /204[\s\S]*404[\s\S]*400[\s\S]*401/);
  assert.match(guide, /\[!WARNING\][\s\S]*removes every participant/);
  const readme = await read("README.md");
  assert.match(readme, /\[facilitator guide\]\(FACILITATOR\.md#local-board-reference\)/);
  assert.match(readme, /github-universe26-ctf\)/);
});

test("facilitator materials keep the current outline separate from archived rehearsal history", async () => {
  const outline = await read("facilitator/facilitator-kit/slides/SLIDE-OUTLINE.md");
  assert.match(outline, /30-Minute/);
  assert.doesNotMatch(outline, /Mentor|45-minute/);
  const history = await read("facilitator/facilitator-kit/interaction-log.md");
  assert.match(history, /Historical Re-validation Checklist \(Retired\)/);
  assert.match(history, /not instructions to reproduce it/);
  await access(new URL("facilitator/Universe%202026%20Presentation%20Template.potx", root));
});