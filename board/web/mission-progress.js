// Default slot sizes, in stage percent, for callers that cannot measure the
// stage (tests, first paint). The board passes measured values instead.
export const DEFAULT_FORMATION_SLOTS = { pitch: 2.2, labelledPitch: 3.4, spriteHeight: 3.6, labelHeight: 2 };

// Back rows overlap the row in front by this share of a sprite, like a crowd.
const CROWD_ROW_OVERLAP = 0.3;

export const MISSION_PHASES = [
  "onboarding",
  "red",
  "purple",
  "green",
  "blue",
];

export const PHASE_DETAILS = {
  onboarding: {
    squad: "Start",
    title: "Team ready",
    shortLabel: "Team ready",
    goal: "The participant recruited the team and registered.",
  },
  red: {
    squad: "Blue",
    title: "Initial delivery",
    shortLabel: "Initial delivery",
    goal: "The supplied synthetic exposure is verified locally for public search.",
  },
  purple: {
    squad: "Red",
    title: "CodeQL review",
    shortLabel: "Alert explained",
    goal: "The participant reviewed an actual CodeQL finding and Red's impact analysis.",
  },
  green: {
    squad: "Blue",
    title: "Verified correction",
    shortLabel: "Fix verified",
    goal: "Blue implemented Green's approved patch and local verification passed.",
  },
  blue: {
    squad: "Blue",
    title: "Corrected delivery",
    shortLabel: "Fix delivered",
    goal: "The corrected commit is pushed; completion waits for CodeQL fixed evidence.",
  },
};

const LEGACY_PHASES = {
  started: "onboarding",
};

export function missionPhaseFor(phase) {
  const normalized = typeof phase === "string" ? phase.trim().toLowerCase() : "";
  return PHASE_DETAILS[normalized] ? normalized : LEGACY_PHASES[normalized] || null;
}

export function displayNameFor(team, index = 0) {
  const login = typeof team?.githubLogin === "string" ? team.githubLogin.trim() : "";
  const teamId = typeof team?.teamId === "string" ? team.teamId.trim() : "";
  const handle = login || teamId;
  return handle ? handle.slice(0, 3) : `Team ${index + 1}`;
}

export function avatarUrlFor(handle) {
  return `https://github.com/${encodeURIComponent(handle)}.png?size=64`;
}

/** A squad has captured the flag once Blue shipped and CodeQL came back clean. */
export function isCaptured(team) {
  return team?.phase === "blue" && team?.ciStatus === "clean";
}

/**
 * Stands every squad on its level's platform, feet on the slab.
 *
 * A level that fits its squads in one labelled row shows them side by side
 * with their names. A busier level packs unlabelled sprites in rows that
 * climb behind each other, never higher than the level's headroom, so a crowd
 * can overlap itself but never spill onto the level above. Squads that
 * captured the flag have left the stage.
 *
 * `slots` sizes are stage percents: horizontal pitch with and without a name
 * label, and the sprite and label heights.
 */
export function formationPositions(teams, details, slots = DEFAULT_FORMATION_SLOTS) {
  const { pitch, labelledPitch, spriteHeight, labelHeight } = { ...DEFAULT_FORMATION_SLOTS, ...slots };
  const positions = new Map();
  for (const phase of MISSION_PHASES) {
    const phaseTeams = teams
      .filter((team) => team.phase === phase && !isCaptured(team))
      .slice()
      .sort((left, right) => left.teamId.localeCompare(right.teamId));
    if (!phaseTeams.length) continue;

    const { platform, headroom } = details[phase];
    const center = platform.left + platform.width / 2;
    const fitsOnOneRow = (rowPitch) => (phaseTeams.length - 1) * rowPitch <= platform.width - rowPitch;
    const labelled = fitsOnOneRow(labelledPitch) && spriteHeight + labelHeight <= headroom;

    if (labelled || fitsOnOneRow(pitch)) {
      const rowPitch = labelled ? labelledPitch : pitch;
      phaseTeams.forEach((team, index) => {
        const x = center + (index - (phaseTeams.length - 1) / 2) * rowPitch;
        positions.set(team.teamId, { phase, x, y: platform.top, labelled });
      });
      continue;
    }

    // Front rows hold `columns` sprites, back rows one fewer so they sit in the gaps.
    const columns = Math.max(2, Math.floor((platform.width - pitch) / pitch) + 1);
    const rows = [];
    for (let index = 0; index < phaseTeams.length;) {
      const size = rows.length % 2 === 0 ? columns : columns - 1;
      rows.push(phaseTeams.slice(index, index + size));
      index += size;
    }
    const rowPitch = Math.min(
      spriteHeight * (1 - CROWD_ROW_OVERLAP),
      (headroom - spriteHeight) / (rows.length - 1),
    );
    rows.forEach((row, rowIndex) => {
      row.forEach((team, index) => {
        const x = center + (index - (row.length - 1) / 2) * pitch;
        positions.set(team.teamId, { phase, x, y: platform.top - rowIndex * rowPitch, labelled: false });
      });
    });
  }
  return positions;
}
