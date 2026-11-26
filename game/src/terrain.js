const GRID = 180;
const STEP = 80;

const TERRAIN_PALETTE = [
  { elevation: -4, color: [36, 91, 66] },
  { elevation: 0, color: [42, 108, 72] },
  { elevation: 8, color: [58, 135, 80] },
  { elevation: 16, color: [73, 123, 73] },
  { elevation: 24, color: [98, 105, 65] },
  { elevation: 32, color: [118, 84, 65] },
  { elevation: 40, color: [150, 130, 105] },
  { elevation: 48, color: [185, 175, 160] },
  { elevation: 56, color: [220, 225, 215] },
  { elevation: 64, color: [241, 245, 240] },
];

const RUNWAY_THRESHOLD_COLOR = [48, 59, 66];
const RUNWAY_MARKING_COLOR = [249, 233, 165];
const RUNWAY_THRESHOLD_LINE_WIDTH = 4;

function interpolateColor(elevation) {
  for (let i = 1; i < TERRAIN_PALETTE.length; i++) {
    if (elevation <= TERRAIN_PALETTE[i].elevation) {
      const a = TERRAIN_PALETTE[i - 1];
      const b = TERRAIN_PALETTE[i];
      const t = (elevation - a.elevation) / (b.elevation - a.elevation);
      return [
        Math.round(a.color[0] + (b.color[0] - a.color[0]) * t),
        Math.round(a.color[1] + (b.color[1] - a.color[1]) * t),
        Math.round(a.color[2] + (b.color[2] - a.color[2]) * t),
      ];
    }
  }
  const last = TERRAIN_PALETTE[TERRAIN_PALETTE.length - 1];
  return [...last.color];
}

function ditherHash(ix, iz, seed) {
  const hash = (Math.imul(ix * 374761393, 1) ^ Math.imul(iz * 668265263, 1) ^ seed) >>> 0;
  const val = (hash ^ (hash >>> 13)) * 1274126177;
  return ((val ^ (val >>> 16)) >>> 0) / 4294967295 - 0.5;
}

function ditherNoise(x, z, seed, scale = 0.003) {
  const fx = x * scale;
  const fz = z * scale;
  const x0 = Math.floor(fx);
  const z0 = Math.floor(fz);
  const tx = fx - x0;
  const tz = fz - z0;
  const sx = tx * tx * (3 - 2 * tx);
  const sz = tz * tz * (3 - 2 * tz);
  const a = ditherHash(x0, z0, seed);
  const b = ditherHash(x0 + 1, z0, seed);
  const c = ditherHash(x0, z0 + 1, seed);
  const d = ditherHash(x0 + 1, z0 + 1, seed);
  return (a + (b - a) * sx) * (1 - sz) + (c + (d - c) * sx) * sz;
}

export function createTerrain(seed = 1) {
  function naturalHeight(x, z) {
    const lowlands = 8 + valueNoise(x * 0.0013, z * 0.0013, terrainSeed) * 9;
    const hills = valueNoise(x * 0.0031 + 17, z * 0.0031 - 11, terrainSeed + 31) * 24;
    const ridges = ridgeNoise(x * 0.0018 - 23, z * 0.0018 + 9, terrainSeed + 71) * 42;
    const riverCenter = Math.sin(z * 0.002 + seed * 1.7) * 280 + Math.sin(z * 0.0007 + seed) * 130;
    const riverDistance = Math.abs(x - riverCenter);
    const riverDepth = Math.max(0, 18 - riverDistance * 0.065);
    const variation = (valueNoise(x * 0.0022, z * 0.0022, terrainSeed + 101) - 0.5) * 5;
    return Math.max(-4, lowlands + hills + ridges - riverDepth + variation);
  }

  const runway = { x: 0, z: 2500, width: 120, length: 820, elevation: 3 };
  const terrainSeed = Math.floor(seed * 1000003) >>> 0;

  function height(x, z) {
    const natural = naturalHeight(x, z);
    if (isOnRunway(x, z, runway)) {
      // blend runway plateau smoothly into surrounding terrain (no cliffs)
      const edge = Math.max(
        Math.abs(x - runway.x) - runway.width / 2,
        Math.abs(z - (runway.z + runway.length / 2)) - runway.length / 2
      );
      const blend = Math.min(1, Math.max(0, edge / 220));
      const sB = blend * blend * (3 - 2 * blend);
      return runway.elevation * (1 - sB) + natural * sB;
    }
    return natural;


  }

  function color(x, z) {
    const elevation = height(x, z);
    if (isOnRunway(x, z, runway)) {
      const dither = ditherNoise(x, z, terrainSeed + 7) * 8;
      return `rgb(${Math.round(RUNWAY_THRESHOLD_COLOR[0] + dither)}, ${Math.round(RUNWAY_THRESHOLD_COLOR[1] + dither)}, ${Math.round(RUNWAY_THRESHOLD_COLOR[2] + dither)})`;
    }
    const rgb = interpolateColor(elevation);
    const dither = ditherNoise(x, z, terrainSeed + 3) * 1.2;
    return `rgb(${Math.round(Math.max(0, Math.min(255, rgb[0] + dither)))}, ${Math.round(Math.max(0, Math.min(255, rgb[1] + dither)))}, ${Math.round(Math.max(0, Math.min(255, rgb[2] + dither)))})`;
  }

  return { height, sampleHeight: height, color, runway, grid: GRID, step: STEP };
}

function isOnRunway(x, z, runway) {
  return Math.abs(x - runway.x) < runway.width * 0.62
    && z > runway.z - 80
    && z < runway.z + runway.length;
}

function valueNoise(x, z, seed) {
  const x0 = Math.floor(x);
  const z0 = Math.floor(z);
  const tx = smooth(x - x0);
  const tz = smooth(z - z0);
  const a = randomValue(x0, z0, seed);
  const b = randomValue(x0 + 1, z0, seed);
  const c = randomValue(x0, z0 + 1, seed);
  const d = randomValue(x0 + 1, z0 + 1, seed);
  return lerp(lerp(a, b, tx), lerp(c, d, tx), tz);
}

function ridgeNoise(x, z, seed) {
  return 1 - Math.abs(valueNoise(x, z, seed) * 2 - 1);
}

function randomValue(x, z, seed) {
  let value = Math.imul(x, 374761393) ^ Math.imul(z, 668265263) ^ seed;
  value = Math.imul(value ^ (value >>> 13), 1274126177);
  return ((value ^ (value >>> 16)) >>> 0) / 4294967295;
}

function smooth(value) {
  return value * value * (3 - value * 2);
}

function lerp(start, end, amount) {
  return start + (end - start) * amount;
}

export { GRID, STEP };