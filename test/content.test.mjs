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
  for (const file of ["board/server/src/server.js", "board/worker/src/index.js", "board/web/index.html",
    "scripts/load-board.mjs", ".github/images/arcade-scoreboard-participant.png", ".github/workflows/reset-board.yml"]) {
    await access(new URL(file, root));
  }
});

test("reset workflow supports confirmed whole-board and participant resets", async () => {
  const workflow = await read(".github/workflows/reset-board.yml");
  assert.match(workflow, /reset_scope:[\s\S]*?type: choice[\s\S]*?- participant[\s\S]*?- all/);
  assert.match(workflow, /participant_id:[\s\S]*?Exact participant GitHub login\/teamId/);
  assert.match(workflow, /Type RESET to confirm the selected deletion/);
  assert.match(workflow, /reset-board\.sh --participant "\$PARTICIPANT_ID"/);
  assert.match(workflow, /reset-board\.sh --all/);
  assert.match(workflow, /PARTICIPANT_ID.*Leave participant_id empty/s);
});

test("facilitator pages have metadata, working local links and required presentation assets", async () => {
  const files = await readdir(root);
  assert.ok(files.includes("FACILITATOR.md"));
  assert.ok(!files.includes("facilitator.md"));
  for (const file of ["README.md", "FACILITATOR.md",
    "facilitator/facilitator-kit/README.md", "facilitator/facilitator-kit/RUNBOOK.md",
    "facilitator/facilitator-kit/slides/SLIDE-OUTLINE.md"]) {
    const content = await read(file);
    assert.match(content, /^---\ntitle: .+\ndescription: .+\n---/, `${file}: metadata`);
    assert.equal((content.match(/^\s*```/gm) || []).length % 2, 0, `${file}: code blocks`);
    for (const [, target] of content.matchAll(/\]\(([^)\s]+)\)/g)) {
      if (/^(?:[a-z]+:|#)/i.test(target)) continue;
      await access(new URL(decodeURIComponent(target.split("#")[0]), new URL(file, root)));
    }
  }
  await access(new URL("facilitator/Universe%202026%20Presentation%20Template.potx", root));

  const facilitator = await read("FACILITATOR.md");
  const runbook = await read("facilitator/facilitator-kit/RUNBOOK.md");
  for (const content of [facilitator, runbook]) {
    assert.match(content, /🖥️ Terminal 1/);
    assert.match(content, /🤖 Terminal 2/);
    assert.ok(content.indexOf("squad doctor") < content.indexOf("Terminal 2"));
    assert.ok(content.indexOf("Terminal 2") < content.indexOf("/model"));
    assert.ok(content.indexOf("/model") < content.indexOf("npm run workshop:start"));
    assert.match(content, /npm` commands in 🖥️ Terminal 1|`npm` commands\s+stay in 🖥️ Terminal 1/);
    assert.match(content, /answer No/);
    assert.match(content, /❯ Yes, hire this team/);
    assert.match(content, /answer `node app`/);
  }
});