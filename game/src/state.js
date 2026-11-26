export const SCREEN_MENU = 'MENU';
export const SCREEN_FLYING = 'FLYING';
export const SCREEN_GAMEOVER = 'GAMEOVER';

export function createGameState() {
  return {
    screen: SCREEN_MENU,
    score: 0,
    bestScore: readBestScore(),
    fuel: 100,
    damage: 0,
    level: 1,
    missionType: 'ring-run',
    plane: {
      x: 0,
      y: 100,
      z: 0,
      pitch: 0,
      roll: 0,
      yaw: 0,
      heading: 0,
    },
  };
}

export function resetFlight(state) {
  state.screen = SCREEN_FLYING;
  state.score = 0;
  state.fuel = 100;
  state.damage = 0;
  state.level = 1;
  state.missionType = 'ring-run';
  Object.assign(state.plane, {
    x: 0,
    y: 100,
    z: 0,
    pitch: 0,
    roll: 0,
    yaw: 0,
    heading: 0,
  });
}

export function finishFlight(state) {
  state.screen = SCREEN_GAMEOVER;
  if (state.score > state.bestScore) {
    state.bestScore = state.score;
    saveBestScore(state.bestScore);
  }
}

function readBestScore() {
  try {
    return Number.parseInt(localStorage.getItem('altius.best-score') || '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBestScore(score) {
  try {
    localStorage.setItem('altius.best-score', String(score));
  } catch {
    // Best score remains available for the current session when storage is unavailable.
  }
}
