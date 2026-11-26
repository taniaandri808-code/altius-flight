import {
  createGameState,
  resetFlight,
  finishFlight,
  SCREEN_MENU,
  SCREEN_FLYING,
  SCREEN_GAMEOVER,
} from './state.js';
import { updatePlane, STALL_SPEED } from './plane.js';
import {
  selectMission,
  cycleMission,
  startMission,
  updateMission,
  MISSIONS,
} from './missions.js';
import { createTerrain } from './terrain.js';
import { drawSky } from './sky.js';
import { drawHud } from './hud.js';
import { createAudio } from './audio.js';
import { createRenderer } from './render.js';
import { createInput } from './input.js';

const canvas = document.getElementById('game');
const state = createGameState();
const terrain = createTerrain(state.randomSeed || 0x9e3779b9);
const audio = createAudio();
const renderer = createRenderer(canvas, terrain);
const input = createInput(canvas);
let lastTime = performance.now();

function handleMissionSelection() {
  if (state.screen !== SCREEN_MENU) return;

  if (input.key1) selectMission(state, 0);
  if (input.key2) selectMission(state, 1);
  if (input.key3) selectMission(state, 2);
}

function handleStart() {
  if (state.screen === SCREEN_MENU || state.screen === SCREEN_GAMEOVER) {
    if (input.startRequested()) {
      audio.start();
      startMission(state, state.missionSelection ?? 0);
      resetFlight(state);
    }
  }
}

function handlePause() {
  if (state.screen === SCREEN_FLYING && input.pauseRequested()) {
    state.screen = 'paused';
  } else if (state.screen === 'paused' && input.pauseRequested()) {
    state.screen = SCREEN_FLYING;
    lastTime = performance.now();
  }
}

function update(dt) {
  if (dt <= 0) dt = 0.016;

  handleMissionSelection();
  handleStart();
  handlePause();

  if (state.screen !== SCREEN_FLYING) {
    state.time = (state.time || 0) + dt;
    return;
  }

  const steering = input.steering();
  const result = updatePlane(state, steering, dt, terrain);

  if (result === 'crash' || result === 'fuel') {
    audio.crash();
    finishFlight(state);
    return;
  }

  if (state.explosion?.active) {
    audio.crash();
  }

  const missionEvent = updateMission(state, terrain, dt);
  if (missionEvent === 'complete' || missionEvent === 'landing' || missionEvent === 'patrol') {
    audio.ringPass();
  }

  const ringPassed = state.rings?.some((ring) => ring.hit && !ring._scored);
  if (ringPassed) {
    state.rings.forEach((ring) => { ring._scored = ring.hit; });
    audio.ringPass();
  }

  if (state.plane.touchdown > 0.5) {
    audio.touchdown();
  }

  audio.update(state.plane.throttle, state.damage > 0, state.plane.airspeed);
  state.time = (state.time || 0) + dt;
}

function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
  lastTime = now;
  update(dt);
  renderer.draw(state);
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);