import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { MISSION_PHASES, PHASE_DETAILS, avatarUrlFor, displayNameFor, formationPositions, isCaptured, missionPhaseFor } from "./mission-progress.js";
import { ARCADE_LEVELS, flagProgress } from "./arcade-stage.js";

const boardHtml = await readFile(fileURLToPath(new URL("./index.html", import.meta.url)), "utf8");

test("Arcade route ends with Blue's verified victory", () => {
  assert.deepEqual(MISSION_PHASES, ["onboarding", "red", "purple", "green", "blue"]);
});

test("Blue distinguishes corrected delivery from CodeQL completion", () => {
  assert.match(boardHtml, /Wait for CodeQL fixed/);
  assert.doesNotMatch(boardHtml, /phase-rail/);
  assert.match(boardHtml, /class="capture-bar"/);
  assert.match(boardHtml, /id="capture-count" class="capture-bar__count">0 \/ 0 flags/);
  assert.match(boardHtml, /id="capture-feed"/);
  assert.match(boardHtml, /id="arcade-capture-banner"/);
  assert.doesNotMatch(boardHtml, /arcade__hud|squads at LV4/);
  assert.match(boardHtml, /data-phase-count="flag"/);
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
  assert.match(boardHtml, /id="collective-shipped"/);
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

test("a single Arcade level lays out large cohorts without truncation", () => {
  const cohortSize = 100;
  const teams = Array.from({ length: cohortSize }, (_, index) => ({
    teamId: `team-${String(index).padStart(2, "0")}`,
    phase: "red",
  }));
  const positions = [...formationPositions(teams, ARCADE_LEVELS).values()];

  assert.equal(positions.length, cohortSize);
  assert.equal(new Set(positions.map(({ x, y }) => `${x}:${y}`)).size, cohortSize);
  assert.ok(positions.every(({ x, y }) => x >= 0 && x <= 100 && y >= 0 && y <= 100));
});

// Slot sizes as board.js measures them for a stage of this pixel size.
function slotsFor(width, height, cohortSize) {
  const sprite = Math.max(10, Math.min(30, Math.min(width, height) * 0.034) * (cohortSize > 40 ? 0.75 : 1));
  return {
    pitch: (sprite * 1.2 / width) * 100,
    labelledPitch: (sprite * 1.8 / width) * 100,
    spriteHeight: (sprite / height) * 100,
    labelHeight: (sprite * 0.75 / height) * 100,
  };
}

test("74 squads on one level stay on their platform and below the next one at every screen size", () => {
  const stages = [[1500, 950], [820, 560], [560, 373], [340, 227]];
  for (const [width, height] of stages) {
    const slots = slotsFor(width, height, 74);
    for (const phase of MISSION_PHASES) {
      const { platform, headroom } = ARCADE_LEVELS[phase];
      const teams = Array.from({ length: 74 }, (_, index) => ({
        teamId: `team-${String(index).padStart(2, "0")}`,
        phase,
      }));
      const positions = [...formationPositions(teams, ARCADE_LEVELS, slots).values()];
      const where = `${phase} at ${width}x${height}`;

      assert.equal(positions.length, 74, `${where} must place every squad`);
      assert.equal(new Set(positions.map(({ x, y }) => `${x}:${y}`)).size, 74, `${where} must not stack squads`);
      for (const { x, y } of positions) {
        assert.ok(x >= platform.left && x <= platform.left + platform.width, `${where}: x=${x} left the platform`);
        assert.ok(y <= platform.top + 1e-9, `${where}: feet below the platform`);
        assert.ok(y - slots.spriteHeight >= platform.top - headroom - 1e-9, `${where}: sprite reached the level above`);
      }
    }
  }
});

test("a quiet level shows names in a single row on the platform", () => {
  const teams = ["ada", "bob", "cyd"].map((teamId) => ({ teamId, phase: "purple" }));
  const positions = [...formationPositions(teams, ARCADE_LEVELS).values()];
  assert.ok(positions.every(({ y, labelled }) => labelled && y === ARCADE_LEVELS.purple.platform.top));
  assert.deepEqual(positions.map(({ x }) => x), positions.map(({ x }) => x).sort((a, b) => a - b));
});

test("squads that captured the flag leave the stage", () => {
  const teams = [
    { teamId: "done", phase: "blue", ciStatus: "clean" },
    { teamId: "waiting", phase: "blue", ciStatus: "pending" },
  ];
  assert.equal(isCaptured(teams[0]), true);
  assert.equal(isCaptured(teams[1]), false);
  assert.deepEqual([...formationPositions(teams, ARCADE_LEVELS).keys()], ["waiting"]);
});
