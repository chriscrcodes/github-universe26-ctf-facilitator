import test from "node:test";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { MISSION_PHASES, formationPositions } from "./mission-progress.js";
import {
  ARCADE_LEVELS,
  ARCADE_FLAG,
  arcadeLevelsAscending,
  arcadeLevelsDescending,
  arcadeDetailsFor,
  capturePath,
  climbPath,
  flagProgress,
  roomBreakdown,
} from "./arcade-stage.js";

test("the arcade stage covers exactly the mission phases", () => {
  assert.deepEqual(Object.keys(ARCADE_LEVELS).sort(), [...MISSION_PHASES].sort());
  assert.deepEqual(arcadeLevelsAscending().map((entry) => entry.phase), MISSION_PHASES);
  assert.deepEqual(arcadeLevelsDescending().map((entry) => entry.phase), [...MISSION_PHASES].reverse());
});

test("levels are numbered and stacked from the briefing floor up to the flag", () => {
  const levels = arcadeLevelsAscending();
  levels.forEach((entry, index) => assert.equal(entry.level, index));
  for (let index = 1; index < levels.length; index += 1) {
    assert.ok(
      levels[index].platform.top < levels[index - 1].platform.top,
      `${levels[index].phase} must sit above ${levels[index - 1].phase}`,
    );
  }
});

test("platforms narrow as the climb rises and the flag crowns the summit", () => {
  const levels = arcadeLevelsAscending();
  for (let index = 1; index < levels.length; index += 1) {
    assert.ok(
      levels[index].platform.width < levels[index - 1].platform.width,
      `${levels[index].phase} must be narrower than ${levels[index - 1].phase}`,
    );
  }
  assert.ok(ARCADE_FLAG.y < levels.at(-1).platform.top, "the flag must sit above the summit platform");
});

test("each ladder links a platform to the one above, inside both slabs", () => {
  const levels = arcadeLevelsAscending();
  for (let index = 1; index < levels.length; index += 1) {
    const { ladder, platform } = levels[index];
    const below = levels[index - 1].platform;
    assert.equal(ladder.top, platform.top);
    assert.equal(ladder.bottom, below.top);
    for (const slab of [platform, below]) {
      assert.ok(ladder.x > slab.left && ladder.x < slab.left + slab.width, `${levels[index].phase} ladder off its slab`);
    }
  }
});

test("the drawn ladders match the ladders squads climb", async () => {
  const css = await readFile(fileURLToPath(new URL("./arcade.css", import.meta.url)), "utf8");
  const width = Number(css.match(/\.arcade__ladder \{[^}]*width: ([\d.]+)%/)[1]);
  arcadeLevelsAscending().slice(1).forEach(({ ladder }, index) => {
    const [, left, top] = css.match(new RegExp(`\\.arcade__ladder--${index} \\{ left: ([\\d.]+)%; top: ([\\d.]+)%`));
    assert.ok(Math.abs(Number(left) + width / 2 - ladder.x) < 1e-9, `ladder ${index} is drawn off its climb`);
    assert.equal(Number(top), ladder.top);
  });
});

test("squads climb between levels by the ladders, never through the middle of the stage", () => {
  const start = { x: 30, y: ARCADE_LEVELS.onboarding.platform.top };
  const target = { x: 40, y: ARCADE_LEVELS.green.platform.top };
  const path = climbPath("onboarding", "green", start, target);

  assert.deepEqual(path[0], start);
  assert.deepEqual(path.at(-1), target);
  const climbs = [];
  for (let index = 1; index < path.length; index += 1) {
    const [from, to] = [path[index - 1], path[index]];
    if (from.y !== to.y) {
      assert.equal(from.x, to.x, "a change of level must be a vertical climb");
      climbs.push(to.x);
    }
  }
  assert.deepEqual(climbs, ["red", "purple", "green"].map((phase) => ARCADE_LEVELS[phase].ladder.x));
});

test("the flag stands in the top-left corner, one hop from the summit platform", () => {
  const { platform } = ARCADE_LEVELS.blue;
  const summit = ARCADE_FLAG.platform;
  assert.ok(ARCADE_FLAG.x < platform.left, "the flag must sit left of the summit platform");
  assert.ok(summit.left + summit.width < platform.left, "the flag block must not overlap the platform");
  assert.ok(platform.left - (summit.left + summit.width) <= 3, "the flag block must be one hop away");
  assert.ok(ARCADE_FLAG.x > summit.left && ARCADE_FLAG.x < summit.left + summit.width);
});

test("the drawn flag matches the flag captors walk to", async () => {
  const css = await readFile(fileURLToPath(new URL("./arcade.css", import.meta.url)), "utf8");
  const summit = css.match(/\.arcade__summit \{[^}]*left: ([\d.]+)%; top: ([\d.]+)%; width: ([\d.]+)%/);
  assert.deepEqual(summit.slice(1).map(Number), [ARCADE_FLAG.platform.left, ARCADE_FLAG.platform.top, ARCADE_FLAG.platform.width]);
  const flag = css.match(/\.arcade__flag \{[^}]*left: ([\d.]+)%; top: ([\d.]+)%/);
  assert.deepEqual(flag.slice(1).map(Number), [ARCADE_FLAG.x, ARCADE_FLAG.y]);
  assert.equal(Number(css.match(/\.arcade__burst \{[^}]*left: ([\d.]+)%/)[1]), ARCADE_FLAG.x);
});

test("a captor crosses the summit platform toward the flag and hops onto its block", () => {
  const start = { x: 60, y: ARCADE_LEVELS.blue.platform.top };
  const path = capturePath(start);
  assert.deepEqual(path[0], start);
  assert.deepEqual(path.at(-1), { x: ARCADE_FLAG.x, y: ARCADE_FLAG.platform.top });
  for (let index = 1; index < path.length; index += 1) {
    assert.ok(path[index].x <= path[index - 1].x, "the walk must head toward the flag without turning back");
  }
});

test("a current 25-squad cohort lays out dynamically without waiting for capacity", () => {
  const teams = Array.from({ length: 25 }, (_, index) => ({
    teamId: `current-${String(index).padStart(2, "0")}`,
    phase: MISSION_PHASES[index % MISSION_PHASES.length],
    ciStatus: MISSION_PHASES[index % MISSION_PHASES.length] === "blue" ? "clean" : "pending",
  }));
  const positions = formationPositions(teams, ARCADE_LEVELS);

  // The five squads that captured the flag have left the stage.
  assert.equal(positions.size, 20);
  for (const [teamId, position] of positions) {
    const level = ARCADE_LEVELS[position.phase];
    assert.ok(position.x >= level.platform.left, `${teamId} left its platform`);
    assert.ok(position.x <= level.platform.left + level.platform.width, `${teamId} left its platform`);
  }
  assert.deepEqual(flagProgress(teams), { captured: 5, total: 25, ratio: 0.2 });
});

test("mission copy is shared with the board instead of duplicated", () => {
  const details = arcadeDetailsFor("purple");
  assert.equal(details.squad, "Red");
  assert.equal(details.label, "CodeQL review");
});

test("flag progress counts the squads whose CodeQL CI completed", () => {
  const teams = [
    { teamId: "a", phase: "blue", ciStatus: "clean" },
    { teamId: "b", phase: "blue", ciStatus: "clean" },
    { teamId: "c-pending", phase: "blue", ciStatus: "pending" },
    { teamId: "c", phase: "green" },
    { teamId: "d", phase: "onboarding" },
  ];
  assert.deepEqual(flagProgress(teams), { captured: 2, total: 5, ratio: 0.4 });
  assert.deepEqual(flagProgress([]), { captured: 0, total: 0, ratio: 0 });
});


test("every room counter splits the same cohort and adds up to it", () => {
  // The room from the 15:27 rehearsal capture: 2 · 2 · 11 · 13 · 9 waiting · 37 flags.
  const spread = { onboarding: 2, red: 2, purple: 11, green: 13, blue: 9 };
  const teams = [
    ...Object.entries(spread).flatMap(([phase, count]) =>
      Array.from({ length: count }, () => ({ phase, ciStatus: "pending" }))),
    ...Array.from({ length: 37 }, () => ({ phase: "blue", ciStatus: "clean" })),
  ];
  const room = roomBreakdown(teams);

  assert.deepEqual(room, { ...spread, flag: 37, total: 74 });
  // Level plates plus the flag badge.
  assert.equal(room.onboarding + room.red + room.purple + room.green + room.blue + room.flag, room.total);
  // Room progress: reviewing, fixing, awaiting CodeQL, CodeQL clean.
  assert.deepEqual([room.onboarding + room.red + room.purple, room.green, room.blue, room.flag], [15, 13, 9, 37]);
  assert.equal(flagProgress(teams).captured, room.flag);
});
