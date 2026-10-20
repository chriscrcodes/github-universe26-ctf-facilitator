import { PHASE_DETAILS, MISSION_PHASES, isCaptured } from "./mission-progress.js";

/**
 * The five phases are five stacked levels and the flag is planted on top of
 * the last one.
 *
 * Levels are listed bottom-up: `onboarding` is the ground floor, `blue` is the
 * summit. Platforms narrow as they rise, so the climb reads as a pyramid and
 * the flag at the top is never crowded. Squads stand on `platform.top` and a
 * crowd may rise `headroom` above it before reaching the next slab.
 *
 * Each level above the floor is reached by its `ladder`, which runs from the
 * platform below (`bottom`) up to this one (`top`) at a fixed `x`.
 */
export const ARCADE_LEVELS = {
  onboarding: {
    level: 0,
    label: PHASE_DETAILS.onboarding.title,
    cue: "Recruit and check in",
    platform: { left: 4, width: 74, top: 92.5 },
    headroom: 13,
  },
  red: {
    level: 1,
    label: PHASE_DETAILS.red.title,
    cue: "Public search",
    platform: { left: 9, width: 66, top: 76 },
    headroom: 13,
    ladder: { x: 73.6, top: 76, bottom: 92.5 },
  },
  purple: {
    level: 2,
    label: PHASE_DETAILS.purple.title,
    cue: "Read the CodeQL finding",
    platform: { left: 14, width: 58, top: 59.5 },
    headroom: 13,
    ladder: { x: 69.6, top: 59.5, bottom: 76 },
  },
  green: {
    level: 3,
    label: PHASE_DETAILS.green.title,
    cue: "Approved patch verified",
    platform: { left: 19, width: 50, top: 43 },
    headroom: 13,
    ladder: { x: 66.6, top: 43, bottom: 59.5 },
  },
  blue: {
    level: 4,
    label: PHASE_DETAILS.blue.title,
    cue: "Wait for CodeQL fixed",
    platform: { left: 24, width: 42, top: 26.5 },
    headroom: 13,
    ladder: { x: 63.6, top: 26.5, bottom: 43 },
  },
};

/**
 * Where the flag is planted: on a summit block in the free top-left corner,
 * one hop past the left end of the last platform. Squads reach LV4 by the
 * right-hand ladder, so the last walk crosses the whole summit platform.
 */
export const ARCADE_FLAG = { x: 15, y: 11, platform: { left: 8, width: 14, top: 20 } };

/**
 * Waypoints, in stage percent, for a squad climbing from one level to a higher
 * one: walk along the platform to the ladder, climb it, and repeat until the
 * destination level, then walk to the squad's slot. Every climb is vertical.
 */
export function climbPath(fromPhase, toPhase, start, target) {
  const from = MISSION_PHASES.indexOf(fromPhase);
  const to = MISSION_PHASES.indexOf(toPhase);
  const path = [start];
  for (let index = from + 1; index <= to; index += 1) {
    const { ladder } = ARCADE_LEVELS[MISSION_PHASES[index]];
    path.push({ x: ladder.x, y: ladder.bottom }, { x: ladder.x, y: ladder.top });
  }
  path.push(target);
  return path;
}

/**
 * Waypoints for the last step: walk to the end of the summit platform that
 * faces the flag, hop onto the summit block and stand under the flag.
 */
export function capturePath(start) {
  const { platform } = ARCADE_LEVELS.blue;
  const summit = ARCADE_FLAG.platform;
  const toLeft = summit.left < platform.left;
  const edge = toLeft ? platform.left + 1 : platform.left + platform.width - 1;
  const landing = toLeft ? summit.left + summit.width - 2 : summit.left + 2;
  return [
    start,
    { x: edge, y: platform.top },
    { x: (edge + landing) / 2, y: summit.top - 4 },
    { x: landing, y: summit.top },
    { x: ARCADE_FLAG.x, y: summit.top },
  ];
}

/** Mission copy stays in one place; the arcade only adds its own labels. */
export function arcadeDetailsFor(phase) {
  return { ...PHASE_DETAILS[phase], ...ARCADE_LEVELS[phase] };
}

/** Levels bottom-up, the order a squad climbs them. */
export function arcadeLevelsAscending() {
  return MISSION_PHASES.map((phase) => ({ phase, ...ARCADE_LEVELS[phase] }));
}

/** Levels top-down, the order the stage is read on screen. */
export function arcadeLevelsDescending() {
  return arcadeLevelsAscending().slice().reverse();
}

/**
 * Where every squad of the room is right now, as buckets that always add up to
 * the cohort: one per level, LV4 counting only squads still waiting for
 * CodeQL, and `flag` for those who captured it. Every counter on the board
 * reads from this, so the numbers agree with each other.
 */
export function roomBreakdown(teams) {
  const counts = Object.fromEntries([...MISSION_PHASES, "flag"].map((bucket) => [bucket, 0]));
  teams.forEach((team) => { counts[isCaptured(team) ? "flag" : team.phase] += 1; });
  return { ...counts, total: teams.length };
}

/**
 * How much of the flag the room has captured: the share of squads that reached
 * the summit. This is the headline the audience watches, not a ranking.
 */
export function flagProgress(teams) {
  const captured = teams.filter(isCaptured).length;
  return { captured, total: teams.length, ratio: teams.length ? captured / teams.length : 0 };
}
