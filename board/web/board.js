import {
  PHASE_DETAILS,
  MISSION_PHASES,
  avatarUrlFor,
  displayNameFor,
  formationPositions,
  isCaptured,
  missionPhaseFor,
} from "./mission-progress.js";
import { ARCADE_LEVELS, capturePath, climbPath, flagProgress, roomBreakdown } from "./arcade-stage.js";

const POLL_INTERVAL_MS = 2_000;
const CAPTURE_FEED_SIZE = 8;
const VICTORY_MS = 2_600;
const BANNER_MS = 2_400;
// Sprite edge in pixels: a share of the stage's short side, within these bounds.
const SPRITE_SHARE = 0.034;
const SPRITE_MIN_PX = 10;
const SPRITE_MAX_PX = 30;

const stageElement = document.querySelector("#arcade-stage");
const teamListElement = document.querySelector("#team-list");
const statusElement = document.querySelector("#board-status");
const countElement = document.querySelector("#team-count");
const investigatingElement = document.querySelector("#collective-investigating");
const fixingElement = document.querySelector("#collective-fixing");
const shippedElement = document.querySelector("#collective-shipped");
const completeElement = document.querySelector("#collective-complete");
const captureGauge = document.querySelector("#capture-gauge");
const captureCount = document.querySelector("#capture-count");
const captureFeed = document.querySelector("#capture-feed");
const captureBanner = document.querySelector("#arcade-capture-banner");
const burstElement = document.querySelector("#arcade-burst");
// Last phase and capture state seen for each squad, to spot climbs and captures.
const seenTeams = new Map();
// Squads walking to the flag keep their sprite until the victory ends.
const capturingIds = new Set();
const bannerQueue = [];
let bannerRunning = false;

let latestTeams = [];
let pollInFlight = false;

function teamsFrom(payload) {
  return Array.isArray(payload?.teams) ? payload.teams : [];
}

function normalizeTeam(team, index) {
  if (!team || typeof team !== "object") return null;
  const teamId = typeof team.teamId === "string" ? team.teamId.trim() : "";
  const phase = missionPhaseFor(team.phase);
  const name = displayNameFor(team, index);
  if (!teamId || !phase || !name) return null;

  return {
    teamId,
    handle: teamId,
    name,
    phase,
    ciStatus: team.ciStatus === "clean" ? "clean" : "pending",
    updatedAt: typeof team.updatedAt === "string" ? team.updatedAt : null,
  };
}

// Four stages that add up to the room: LV0–LV2, LV3, LV4 waiting, flag.
function renderCollectiveProgress(room) {
  investigatingElement.textContent = `${room.onboarding + room.red + room.purple}`;
  fixingElement.textContent = `${room.green}`;
  shippedElement.textContent = `${room.blue}`;
  completeElement.textContent = `${room.flag}`;
}

function formatUpdatedAt(value) {
  const timestamp = Date.parse(value || "");
  if (Number.isNaN(timestamp)) return "Update time unavailable";
  const seconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1_000));
  return seconds < 60 ? `Updated ${seconds}s ago` : `Updated ${Math.floor(seconds / 60)}m ago`;
}

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function avatarFor(team, className, fallbackClassName) {
  const avatar = document.createElement("img");
  avatar.className = className;
  avatar.src = avatarUrlFor(team.handle);
  avatar.alt = `GitHub avatar for ${team.handle}`;
  avatar.width = 64;
  avatar.height = 64;
  avatar.loading = "lazy";
  avatar.referrerPolicy = "no-referrer";
  avatar.addEventListener("error", () => {
    const fallback = document.createElement("span");
    fallback.className = fallbackClassName;
    fallback.textContent = team.name.slice(0, 2).toUpperCase();
    fallback.setAttribute("aria-hidden", "true");
    avatar.replaceWith(fallback);
  }, { once: true });
  return avatar;
}

/** Compares this poll with the last one: who climbed, who just captured the flag. */
function transitionsFor(teams) {
  const climbs = new Map();
  const captures = [];
  for (const team of teams) {
    const previous = seenTeams.get(team.teamId);
    const captured = isCaptured(team);
    if (previous) {
      if (MISSION_PHASES.indexOf(team.phase) > MISSION_PHASES.indexOf(previous.phase)) {
        climbs.set(team.teamId, previous.phase);
      }
      if (captured && !previous.captured) captures.push({ team, fromPhase: previous.phase });
    }
    seenTeams.set(team.teamId, { phase: team.phase, captured });
  }
  return { climbs, captures };
}

/** Sizes sprites from the stage and turns them into formation slots in stage percent. */
function formationSlots(cohortSize) {
  const width = stageElement.clientWidth || 1;
  const height = stageElement.clientHeight || 1;
  const crowdScale = cohortSize > 40 ? 0.75 : 1;
  const sprite = Math.max(
    SPRITE_MIN_PX,
    Math.min(SPRITE_MAX_PX, Math.min(width, height) * SPRITE_SHARE) * crowdScale,
  );
  stageElement.style.setProperty("--sprite", `${sprite}px`);
  return {
    pitch: (sprite * 1.2 / width) * 100,
    labelledPitch: (sprite * 1.8 / width) * 100,
    spriteHeight: (sprite / height) * 100,
    labelHeight: (sprite * 0.75 / height) * 100,
  };
}

function markerPoint(marker) {
  return {
    x: Number.parseFloat(marker.style.getPropertyValue("--x")),
    y: Number.parseFloat(marker.style.getPropertyValue("--y")),
  };
}

function placeMarker(marker, { x, y }) {
  marker.style.setProperty("--x", `${x}%`);
  marker.style.setProperty("--y", `${y}%`);
}

/** Walks a sprite along waypoints with a stepped, 16-bit gait. */
function walk(marker, path) {
  placeMarker(marker, path.at(-1));
  if (prefersReducedMotion() || path.length < 2) return Promise.resolve();

  const lengths = path.slice(1).map((point, index) => Math.hypot(point.x - path[index].x, point.y - path[index].y));
  const total = lengths.reduce((sum, length) => sum + length, 0) || 1;
  let travelled = 0;
  const keyframes = path.map((point, index) => {
    if (index > 0) travelled += lengths[index - 1];
    return { left: `${point.x}%`, top: `${point.y}%`, offset: travelled / total };
  });
  const duration = Math.min(5_000, Math.max(1_200, total * 55));
  const animation = marker.animate(keyframes, { duration, easing: `steps(${Math.round(duration / 90)}, end)` });
  return animation.finished.catch(() => {});
}

function showNextBanner() {
  if (bannerRunning || !bannerQueue.length) return;
  bannerRunning = true;
  captureBanner.querySelector("b").textContent = bannerQueue.shift();
  captureBanner.hidden = false;
  captureBanner.dataset.show = "true";
  window.setTimeout(() => {
    captureBanner.dataset.show = "false";
    captureBanner.hidden = true;
    bannerRunning = false;
    showNextBanner();
  }, BANNER_MS);
}

function celebrate() {
  if (prefersReducedMotion()) return;
  burstElement.dataset.active = "false";
  void burstElement.offsetWidth;
  burstElement.dataset.active = "true";
}

/** The capture: walk to the flag, celebrate, then leave the stage for good. */
async function playCapture(marker, team, fromPhase) {
  capturingIds.add(team.teamId);
  // The banner names the captor, so its label would only cover the flag caption.
  marker.dataset.labelled = "false";
  marker.classList.add("team-marker--capturing");
  if (fromPhase !== "blue") {
    await walk(marker, climbPath(fromPhase, "blue", markerPoint(marker), capturePath(markerPoint(marker))[1]));
  }
  await walk(marker, capturePath(markerPoint(marker)));

  marker.classList.add("team-marker--victory");
  bannerQueue.push(team.handle);
  showNextBanner();
  celebrate();
  await new Promise((resolve) => window.setTimeout(resolve, VICTORY_MS));

  marker.classList.add("team-marker--leaving");
  await new Promise((resolve) => window.setTimeout(resolve, prefersReducedMotion() ? 0 : 700));
  marker.remove();
  capturingIds.delete(team.teamId);
}

function renderStage(teams, { climbs, captures }, room = roomBreakdown(teams)) {
  const positions = formationPositions(teams, ARCADE_LEVELS, formationSlots(teams.length));
  const currentMarkers = new Map(
    Array.from(stageElement.querySelectorAll(".team-marker")).map((marker) => [marker.dataset.teamId, marker])
  );

  for (const team of teams) {
    const position = positions.get(team.teamId);
    if (!position) continue;

    let marker = currentMarkers.get(team.teamId);
    if (!marker) {
      marker = document.createElement("div");
      marker.className = "team-marker";
      marker.dataset.teamId = team.teamId;
      const label = document.createElement("span");
      label.className = "team-marker__label";
      marker.append(avatarFor(team, "team-marker__sprite", "team-marker__fallback"), label);
      placeMarker(marker, position);
      stageElement.append(marker);
    }

    marker.dataset.labelled = `${position.labelled}`;
    marker.title = `${team.handle}: LV${ARCADE_LEVELS[team.phase].level} ${PHASE_DETAILS[team.phase].title}${team.phase === "blue" ? " (CodeQL pending)" : ""}`;
    marker.querySelector(".team-marker__label").textContent = team.name;

    if (climbs.has(team.teamId)) {
      walk(marker, climbPath(climbs.get(team.teamId), team.phase, markerPoint(marker), position));
    } else {
      placeMarker(marker, position);
    }
    currentMarkers.delete(team.teamId);
  }

  // A squad that captured the flag only walks to it if it was on stage; then it leaves.
  for (const { team, fromPhase } of captures) {
    const marker = currentMarkers.get(team.teamId);
    if (!marker || capturingIds.has(team.teamId)) continue;
    playCapture(marker, team, fromPhase);
  }

  currentMarkers.forEach((marker, teamId) => {
    if (!capturingIds.has(teamId)) marker.remove();
  });
  renderPhaseCounts(room);
}

/** Header strip: how much of the room captured the flag, and who did it last. */
function renderCaptureBar(teams, captures) {
  const { captured, total, ratio } = flagProgress(teams);
  captureGauge.style.setProperty("--fill", `${Math.round(ratio * 100)}`);
  captureCount.textContent = `${captured} / ${total} flags`;

  const fresh = new Set(captures.map(({ team }) => team.teamId));
  const latest = teams
    .filter(isCaptured)
    .sort((left, right) => (Date.parse(right.updatedAt || "") || 0) - (Date.parse(left.updatedAt || "") || 0))
    .slice(0, CAPTURE_FEED_SIZE);
  if (!latest.length) {
    const empty = document.createElement("li");
    empty.className = "capture-feed__empty";
    empty.textContent = "No flag captured yet";
    captureFeed.replaceChildren(empty);
    return;
  }
  captureFeed.replaceChildren(...latest.map((team) => {
    const item = document.createElement("li");
    item.className = "capture-feed__item";
    item.title = `${team.handle} captured the flag`;
    if (fresh.has(team.teamId)) item.dataset.fresh = "true";
    const name = document.createElement("span");
    name.textContent = team.name;
    item.append(avatarFor(team, "capture-feed__avatar", "capture-feed__avatar capture-feed__avatar--fallback"), name);
    return item;
  }));
}

// LV0–LV4 plates plus the flag badge: together they add up to the room.
function renderPhaseCounts(room) {
  document.querySelectorAll("[data-phase-count]").forEach((element) => {
    element.textContent = `${room[element.dataset.phaseCount] || 0}`;
  });
}

function renderList(teams) {
  teamListElement.replaceChildren();
  if (!teams.length) {
    const empty = document.createElement("p");
    empty.className = "team-list__empty";
    empty.textContent = "Waiting for squads to enter the briefing level.";
    teamListElement.append(empty);
    return;
  }

  const fragment = document.createDocumentFragment();
  for (const team of teams) {
    const details = PHASE_DETAILS[team.phase];
    const item = document.createElement("li");
    item.className = "team-list__item";
    item.dataset.phase = team.phase;
    if (isCaptured(team)) item.dataset.captured = "true";

    const name = document.createElement("strong");
    name.textContent = team.handle;
    const squad = document.createElement("span");
    squad.className = "team-list__phase";
    squad.textContent = `LV${ARCADE_LEVELS[team.phase].level}`;
    const mission = document.createElement("span");
    mission.textContent = details.title;
    const verification = document.createElement("span");
    verification.textContent = isCaptured(team)
      ? "Flag captured"
      : team.phase === "blue" ? "CodeQL pending" : "In progress";
    const updated = document.createElement("time");
    updated.className = "team-list__updated";
    updated.dateTime = team.updatedAt || "";
    updated.textContent = formatUpdatedAt(team.updatedAt);
    item.append(name, squad, mission, verification, updated);
    fragment.append(item);
  }
  teamListElement.append(fragment);
}

function render(teams) {
  document.body.dataset.cohortSize = `${teams.length}`;
  const transitions = transitionsFor(teams);
  const room = roomBreakdown(teams);
  renderStage(teams, transitions, room);
  renderCaptureBar(teams, transitions.captures);
  renderCollectiveProgress(room);
  renderList(teams);
  countElement.textContent = `${teams.length} active squads`;
}

async function pollState() {
  if (pollInFlight) return;
  pollInFlight = true;
  try {
    const response = await fetch("/api/state", { cache: "no-store", headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error(`Board responded with ${response.status}`);
    latestTeams = teamsFrom(await response.json())
      .map(normalizeTeam)
      .filter(Boolean)
      .sort((left, right) => left.handle.localeCompare(right.handle));
    render(latestTeams);
    statusElement.textContent = "Live board connected";
    statusElement.dataset.tone = "ok";
  } catch {
    render(latestTeams);
    statusElement.textContent = "Connection issue — retrying";
    statusElement.dataset.tone = "warning";
  } finally {
    pollInFlight = false;
  }
}

render(latestTeams);
// Sprites are sized from the stage, so a resize re-lays every formation.
new ResizeObserver(() => renderStage(latestTeams, { climbs: new Map(), captures: [] })).observe(stageElement);
pollState();
window.setInterval(pollState, POLL_INTERVAL_MS);
