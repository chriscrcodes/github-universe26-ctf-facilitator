import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { MISSION_PHASES, PHASE_DETAILS, avatarUrlFor, displayNameFor, formationPositions, missionPhaseFor } from "./mission-progress.js";
import { ARCADE_LEVELS, flagProgress } from "./arcade-stage.js";

const boardHtml = await readFile(fileURLToPath(new URL("./index.html", import.meta.url)), "utf8");

test("Arcade route ends with Blue's verified victory", () => {
  assert.deepEqual(MISSION_PHASES, ["onboarding", "red", "purple", "green", "blue"]);
});

test("Blue distinguishes corrected delivery from CodeQL completion", () => {
  assert.match(boardHtml, /Corrected delivery/);
  assert.match(boardHtml, /Wait for CodeQL fixed/);
  assert.match(boardHtml, /CodeQL pending or clean/);
  assert.match(boardHtml, /<span>Progress<\/span>/);
  assert.match(boardHtml, /id="arcade-flag-status">0 \/ 0 squads at LV4/);
  assert.doesNotMatch(boardHtml, /Server integrity|arcade-integrity/);
  assert.deepEqual(
    flagProgress([
      { phase: "blue", ciStatus: "pending" },
      { phase: "blue", ciStatus: "clean" },
    ]),
    { captured: 1, total: 2, ratio: 1 / 2 },
  );
});

test("legacy color identifiers now describe delivery milestones without an attack or quiz gate", () => {
  assert.equal(PHASE_DETAILS.red.title, "Initial delivery");
  assert.equal(PHASE_DETAILS.purple.title, "CodeQL review");
  assert.equal(PHASE_DETAILS.green.title, "Verified correction");
  assert.equal(PHASE_DETAILS.blue.title, "Corrected delivery");
  assert.doesNotMatch(boardHtml, /Break it|Reproduce the flaw|Mentor|quiz/);
});

test("milestone labels describe evidence rather than agent colors", () => {
  assert.equal(PHASE_DETAILS.red.shortLabel, "Initial delivery");
  assert.equal(ARCADE_LEVELS.red.cue, "Public search");
  assert.equal(PHASE_DETAILS.purple.shortLabel, "Alert explained");
  assert.equal(PHASE_DETAILS.green.shortLabel, "Fix verified");
  assert.equal(PHASE_DETAILS.blue.shortLabel, "Fix delivered");
  assert.match(PHASE_DETAILS.red.goal, /supplied synthetic exposure/);
  assert.match(boardHtml, /Public search/);
  assert.doesNotMatch(PHASE_DETAILS.red.goal, /main/i);
  assert.doesNotMatch(ARCADE_LEVELS.red.cue, /main/i);
  assert.doesNotMatch(boardHtml, /Public search on main/);
});

test("the room board reports collective progress without a speed ranking", () => {
  assert.match(boardHtml, /id="collective-investigating"/);
  assert.match(boardHtml, /id="collective-fixing"/);
  assert.match(boardHtml, /id="collective-complete"/);
  assert.doesNotMatch(boardHtml, /Fastest three|id="podium"/);
});

test("the room board exposes only the Arcade theme", () => {
  assert.match(boardHtml, /<h1>Mission <span>Capture the Flag<\/span><\/h1>/);
  assert.match(boardHtml, /0 active squads/);
  assert.match(
    boardHtml,
    /class="arcade__flag-banner">[\s\S]*?class="arcade__copilot-icon"[\s\S]*?class="arcade__flag-caption">Capture the Flag/,
  );
  assert.match(boardHtml, /href="board\.css"/);
  assert.match(boardHtml, /href="arcade\.css"/);
  assert.match(boardHtml, /src="board\.js"/);
  assert.match(boardHtml, /icons\/copilot-24\.svg/);
  assert.doesNotMatch(boardHtml, /fort-mason|mission-map|theme-switch/i);
});

test("board phases retain the Arcade progression", () => {
  assert.equal(missionPhaseFor("started"), "onboarding");
  assert.equal(missionPhaseFor("red"), "red");
  assert.equal(missionPhaseFor("blue"), "blue");
  assert.equal(missionPhaseFor("unknown"), null);
});

test("participants use GitHub avatars and show the first three handle characters", () => {
  assert.equal(displayNameFor({ teamId: "chriscrcodes", alias: "Azure Nova" }), "chr");
  assert.equal(displayNameFor({ githubLogin: "octocat", teamId: "other" }), "oct");
  assert.equal(avatarUrlFor("octocat"), "https://github.com/octocat.png?size=64");
  assert.equal(avatarUrlFor("octo cat"), "https://github.com/octo%20cat.png?size=64");
});

test("a single Arcade level lays out seventy-four teams at distinct readable positions", () => {
  const teams = Array.from({ length: 74 }, (_, index) => ({
    teamId: `team-${String(index).padStart(2, "0")}`,
    phase: "red",
  }));
  const positions = [...formationPositions(teams, ARCADE_LEVELS).values()];

  assert.equal(positions.length, 74);
  assert.equal(new Set(positions.map(({ x, y }) => `${x}:${y}`)).size, 74);
  assert.ok(positions.every(({ x, y }) => x >= 0 && x <= 100 && y >= 0 && y <= 100));
});

test("every formation stays inside its Arcade level at full capacity", () => {
  for (const phase of MISSION_PHASES) {
    const details = ARCADE_LEVELS[phase];
    const teams = Array.from({ length: 74 }, (_, index) => ({
      teamId: `team-${String(index).padStart(2, "0")}`,
      phase,
    }));
    const positions = [...formationPositions(teams, ARCADE_LEVELS).values()];
    const columns = new Set(positions.map(({ x }) => x.toFixed(4)));

    assert.equal(positions.length, 74, `${phase} must place every team`);
    assert.ok(
      columns.size <= details.formation.maxColumns,
      `${phase} must not exceed ${details.formation.maxColumns} columns`,
    );
    assert.ok(
      positions.every(({ x, y }) =>
        Math.abs(x - details.x) <= details.formation.width / 2 + 1e-9 &&
        Math.abs(y - details.y) <= details.formation.height / 2 + 1e-9),
      `${phase} must keep every team inside its zone`,
    );
  }
});
