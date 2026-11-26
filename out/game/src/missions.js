export const MISSIONS = [
  { name: 'RING RUN', detail: 'Thread the golden gates', type: 'rings' },
  { name: 'RUNWAY LANDING', detail: 'Touch down on A-07', type: 'runway' },
  { name: 'FREE FLIGHT', detail: 'Explore and survive', type: 'free' },
];

export function selectMission(state, index = 0) {
  const selected = wrapIndex(index);
  state.missionSelection = selected;
  state.missionType = MISSIONS[selected].type;
  state.message = MISSIONS[selected].name;
  return MISSIONS[selected];
}

export function cycleMission(state, direction = 1) {
  return selectMission(state, (state.missionSelection || 0) + direction);
}

export function startMission(state, index = state.missionSelection ?? state.missionIndex ?? 0) {
  const selected = wrapIndex(index);
  state.missionIndex = selected;
  state.missionSelection = selected;
  state.missionType = MISSIONS[selected].type;
  state.missionProgress = 0;
  state.missionComplete = false;
  state.rings = [];
  state.message = MISSIONS[selected].name;
  ensureRandom(state);

  if (MISSIONS[selected].type === 'rings') {
    const ringCount = 5 + Math.min(4, Math.max(0, (state.level || 1) - 1));
    const ringWidth = Math.max(250, 560 - (state.level || 1) * 24);
    const ringRadius = Math.max(38, 94 - (state.level || 1) * 7);
    for (let ringIndex = 0; ringIndex < ringCount; ringIndex += 1) {
      state.rings.push({
        x: (state.random() - 0.5) * ringWidth,
        y: 72 + state.random() * 150,
        z: state.plane.z + 650 + ringIndex * Math.max(300, 430 - (state.level || 1) * 12),
        radius: ringRadius,
        hit: false,
      });
    }
    setMissionTarget(state, state.rings[0], 'GATE');
  } else if (MISSIONS[selected].type === 'runway') {
    setMissionTarget(state, { x: 0, y: 22, z: 1420 }, 'RUNWAY');
  } else {
    setMissionTarget(state, { x: 0, y: 90, z: state.plane.z + 1800 }, 'PATROL');
  }
  return MISSIONS[selected];
}

export function updateMission(state, terrain, dt = 0) {
  const mission = MISSIONS[state.missionIndex ?? state.missionSelection ?? 0];
  if (!mission) return '';

  if (mission.type === 'rings') {
    for (const ring of state.rings || []) {
      if (ring.hit || Math.abs(ring.z - state.plane.z) > 110) continue;
      if (Math.hypot(state.plane.x - ring.x, state.plane.y - ring.y) > ring.radius) continue;
      ring.hit = true;
      state.missionProgress += 1;
      state.score = (state.score || 0) + 250 + (state.level || 1) * 35;
    }
    const next = state.rings.find((ring) => !ring.hit);
    if (next) setMissionTarget(state, next, 'GATE');
    if (!next) return completeMission(state, 'complete');
    return '';
  }

  if (mission.type === 'runway') {
    const runway = terrain?.runway;
    if (!runway) return '';
    const plane = state.plane;
    const onRunway = Math.abs(plane.x - runway.x) < runway.width * 0.5
      && plane.z > runway.z
      && plane.z < runway.z + runway.length;
    const gentleDescent = plane.y <= runway.elevation + 26
      && Math.abs(plane.verticalSpeed || plane.vy || 0) < 70
      && (plane.airspeed || plane.vz || 0) < 285;
    if (onRunway && gentleDescent) {
      plane.y = runway.elevation + 9;
      plane.touchdown = 1;
      state.score = (state.score || 0) + 1400 + (state.level || 1) * 100;
      return completeMission(state, 'landing');
    }
    return '';
  }

  state.missionProgress = (state.missionProgress || 0) + Math.max(0, dt);
  if (state.missionProgress >= 35) {
    state.score = (state.score || 0) + 500 + (state.level || 1) * 40;
    return completeMission(state, 'patrol');
  }
  return '';
}

export function missionStatus(state) {
  const mission = MISSIONS[state.missionIndex ?? state.missionSelection ?? 0] || MISSIONS[0];
  if (mission.type === 'rings') return `${state.missionProgress || 0}/${state.rings?.length || 0} GATES`;
  if (mission.type === 'runway') return 'DESCEND TO A-07';
  return 'PATROL SECTOR';
}

function completeMission(state, event) {
  if (state.missionComplete) return '';
  state.missionComplete = true;
  state.score = (state.score || 0) + 1000;
  state.level = (state.level || 1) + 1;
  state.eventMessage = `${MISSIONS[state.missionIndex].name} COMPLETE // LEVEL ${state.level}`;
  const nextMission = (state.missionIndex + 1) % MISSIONS.length;
  startMission(state, nextMission);
  return event;
}

function setMissionTarget(state, target, type) {
  state.missionTarget = target ? { x: target.x, y: target.y, z: target.z, type } : null;
}

function ensureRandom(state) {
  if (typeof state.random === 'function') return;
  let seed = (state.randomSeed || 0x9e3779b9) >>> 0;
  state.random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function wrapIndex(index) {
  return ((Math.trunc(index) % MISSIONS.length) + MISSIONS.length) % MISSIONS.length;
}
