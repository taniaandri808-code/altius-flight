const GRAVITY = 38;
const MIN_AIRSPEED = 28;
const MAX_AIRSPEED = 260;
const STALL_SPEED = 72;
const TERRAIN_CLEARANCE = 9;

export function updatePlane(state, input = {}, dt, terrain) {
  const p = ensurePlaneState(state);
  const seconds = Math.max(0, Math.min(0.05, dt || 0));
  const steering = readSteering(input);
  const throttleCommand = (input.throttleUp ? 1 : 0) - (input.throttleDown ? 1 : 0);
  const wind = getWind(state, p, seconds);

  p.throttle = clamp(p.throttle + throttleCommand * seconds * 0.7, 0.08, 1);
  p.roll += (steering.bank * 0.78 - p.roll) * Math.min(1, seconds * 5.5);
  p.pitch += (steering.pitch * 0.42 - p.pitch) * Math.min(1, seconds * 3.8);

  const targetAirspeed = MIN_AIRSPEED + p.throttle * (MAX_AIRSPEED - MIN_AIRSPEED);
  p.airspeed += (targetAirspeed - p.airspeed) * Math.min(1, seconds * 2.4);
  const stalled = p.airspeed < STALL_SPEED;
  const liftRatio = stalled ? p.airspeed / STALL_SPEED : 1;
  const lift = GRAVITY * liftRatio * Math.cos(p.roll) * (1 + p.pitch * 0.35);
  const verticalAcceleration = lift - GRAVITY + p.pitch * p.airspeed * 0.42;

  p.verticalSpeed += verticalAcceleration * seconds;
  p.verticalSpeed *= Math.max(0, 1 - seconds * 0.7);
  p.y += (p.verticalSpeed + wind.vertical) * seconds;
  p.x += (p.airspeed * Math.sin(p.roll) * 0.72 + wind.horizontal) * seconds;
  p.z += Math.max(8, p.airspeed * Math.cos(p.roll) * (0.72 + p.throttle * 0.3)) * seconds;
  p.heading = normalizeHeading(p.heading + p.roll * p.airspeed * seconds * 0.055 + wind.heading * seconds);
  p.yaw = p.heading;
  p.x = clamp(p.x, -1400, 1400);
  p.y = Math.max(-20, p.y);
  p.touchdown = Math.max(0, (p.touchdown || 0) - seconds * 2.8);

  state.fuel = Math.max(0, (state.fuel ?? 100) - (0.75 + p.throttle * 2.6 + (state.level || 1) * 0.12) * seconds);
  updateSmoke(state, p, seconds);

  const ground = sampleGround(terrain, p.x, p.z);
  if (p.y <= ground + TERRAIN_CLEARANCE) {
    p.y = ground + TERRAIN_CLEARANCE;
    triggerExplosion(state, p);
    return 'crash';
  }
  if (state.fuel <= 0) {
    state.eventMessage = 'FUEL DEPLETED';
    return 'fuel';
  }
  return stalled ? 'stall' : '';
}

export function damagePlane(state, amount = 10) {
  const p = ensurePlaneState(state);
  state.damage = Math.min(100, (state.damage || 0) + Math.max(0, amount));
  p.airspeed = Math.max(MIN_AIRSPEED, p.airspeed * 0.82);
  p.throttle = Math.max(0.08, p.throttle - 0.12);
  if (state.damage >= 100) triggerExplosion(state, p);
}

export function triggerExplosion(state, plane = ensurePlaneState(state)) {
  state.explosion = {
    active: true,
    x: plane.x,
    y: plane.y,
    z: plane.z,
    age: 0,
    duration: 2.2,
  };
  state.smoke = state.smoke || [];
  state.smoke.push({ x: plane.x, y: plane.y, z: plane.z, life: 1.4, size: 12 });
  state.damage = Math.max(100, state.damage || 0);
}

export function isStalled(plane) {
  return (plane.airspeed ?? MIN_AIRSPEED) < STALL_SPEED;
}

function ensurePlaneState(state) {
  const plane = state.plane;
  plane.throttle = plane.throttle ?? 0.62;
  plane.airspeed = plane.airspeed ?? 115;
  plane.verticalSpeed = plane.verticalSpeed ?? 0;
  plane.touchdown = plane.touchdown ?? 0;
  state.smoke = state.smoke || [];
  state.explosion = state.explosion || { active: false, age: 0, duration: 0 };
  return plane;
}

function readSteering(input) {
  const pointer = input.pointer || { x: 0, y: 0 };
  return {
    bank: clamp((input.steerX ?? input.roll ?? 0) + pointer.x * 0.55, -1, 1),
    pitch: clamp((input.steerY ?? input.pitch ?? 0) + pointer.y * 0.32, -1, 1),
  };
}

function getWind(state, plane, dt) {
  const level = state.level || 1;
  const strength = Math.max(0, level - 1) * 4.5;
  const time = (state.time || 0) + plane.z * 0.002;
  return {
    horizontal: Math.sin(time * 0.7) * strength,
    vertical: Math.cos(time * 0.43) * strength * 0.35,
    heading: Math.sin(time * 0.31) * strength * dt,
  };
}

function updateSmoke(state, plane, dt) {
  if ((state.damage || 0) > 0 && Math.random() < dt * 12) {
    state.smoke.push({ x: plane.x, y: plane.y, z: plane.z, life: 1.2, size: 8 + state.damage * 0.08 });
  }
  for (let index = state.smoke.length - 1; index >= 0; index -= 1) {
    const puff = state.smoke[index];
    puff.life -= dt * 0.55;
    puff.y += dt * 4;
    puff.size = (puff.size || 8) + dt * 6;
    if (puff.life <= 0) state.smoke.splice(index, 1);
  }
  if (state.explosion?.active) {
    state.explosion.age += dt;
    if (state.explosion.age >= state.explosion.duration) state.explosion.active = false;
  }
}

function sampleGround(terrain, x, z) {
  if (!terrain) return 0;
  const sample = terrain.sampleHeight || terrain.height;
  return typeof sample === 'function' ? sample(x, z + 18) : 0;
}

function normalizeHeading(value) {
  return (value % 360 + 360) % 360;
}

function clamp(value, minimum, maximum) {
  return Math.max(minimum, Math.min(maximum, value));
}

export { STALL_SPEED };
