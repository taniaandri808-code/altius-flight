const GRID = 180;
const STEP = 80;

const TERRAIN_PALETTE = [
  { elevation: -4, color: [36, 91, 66] },     // deep river
  { elevation: 0, color: [42, 108, 72] },     // lowlands
  { elevation: 8, color: [58, 135, 80] },     // grasslands
  { elevation: 16, color: [73, 123, 73] },    // meadow
  { elevation: 24, color: [98, 105, 65] },    // hills base
  { elevation: 32, color: [118, 84, 65] },    // brown hills
  { elevation: 40, color: [150, 130, 105] },  // rocky slopes
  { elevation: 48, color: [185, 175, 160] },  // high ridges
  { elevation: 56, color: [220, 225, 215] },  // snow line
  { elevation: 64, color: [241, 245, 240] },  // peak snow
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
  const runway = { x: 0, z: 1420, width: 150, length: 900, elevation: 3 };
  const terrainSeed = Math.floor(seed * 1000003) >>> 0;

  function height(x, z) {
    if (isOnRunway(x, z, runway)) return runway.elevation;

    const lowlands = 8 + valueNoise(x * 0.0013, z * 0.0013, terrainSeed) * 9;
    const hills = valueNoise(x * 0.0031 + 17, z * 0.0031 - 11, terrainSeed + 31) * 24;
    const ridges = ridgeNoise(x * 0.0018 - 23, z * 0.0018 + 9, terrainSeed + 71) * 42;
    const riverCenter = Math.sin(z * 0.002 + seed * 1.7) * 280 + Math.sin(z * 0.0007 + seed) * 130;
    const riverDistance = Math.abs(x - riverCenter);
    const riverDepth = Math.max(0, 18 - riverDistance * 0.065);
    const variation = (valueNoise(x * 0.0022, z * 0.0022, terrainSeed + 101) - 0.5) * 5;
    return Math.max(-4, lowlands + hills + ridges - riverDepth + variation);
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


function mix(rgbString, target, amount) {
  const m = rgbString.match(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/);
  if (!m) return target;
  const r = parseInt(m[1], 10), g = parseInt(m[2], 10), b = parseInt(m[3], 10);
  return [r + (target[0] - r) * amount, g + (target[1] - g) * amount, b + (target[2] - b) * amount];
}

export function drawTerrain(ctx, terrain, camera, width, height) {
  const horizon = height * 0.48;
  const columns = 48;
  const rows = 22;

  const hazeColor = [211, 226, 205];
  const horizonHazeStart = 0.3;
  const horizonHazeEnd = 1.0;

  for (let row = rows; row >= 1; row -= 1) {
    const z = camera.z + row * 170;
    const depth = row / rows;
    const baseY = horizon + depth * height * 0.57;
    const scale = 1 / (0.45 + depth * 0.8);
    const lift = 1.55 - depth * 0.5;

    const hazeFactor = Math.max(0, Math.min(1, ((1 - depth) - horizonHazeStart) / (horizonHazeEnd - horizonHazeStart)));
    const hazeFactorSmooth = hazeFactor * hazeFactor * (3 - 2 * hazeFactor);

    // sample the hill profile across the screen at fine horizontal resolution
    const samples = 96;
    const pts = [];
    const shades = [];
    for (let i = 0; i <= samples; i += 1) {
      const px = (i / samples) * width;
      const worldX = camera.x + ((px - width / 2) / width) * columns * 2 * 170 * scale;
      const h = terrain.height(worldX, z);
      pts.push([px, baseY - h * lift, h]);
      const prevH = i > 0 ? pts[i - 1][2] : h;
      shades.push(Math.max(0.82, Math.min(1.14, 1 + (prevH - h) * 0.018)));
    }

    // palette colours at this depth, hazed toward the horizon
    const topRGB = mix(terrain.color(camera.x, z), hazeColor, hazeFactorSmooth);
    const lowRGB = mix(terrain.color(camera.x + 400, z), hazeColor, hazeFactorSmooth * 0.85);
    const band = ctx.createLinearGradient(0, baseY - 55 * lift, 0, baseY + 24);
    band.addColorStop(0, `rgb(${Math.round(lowRGB[0] * 1.02)}, ${Math.round(lowRGB[1] * 1.02)}, ${Math.round(lowRGB[2] * 1.02)})`);
    band.addColorStop(1, `rgb(${Math.round(topRGB[0] * 0.86)}, ${Math.round(topRGB[1] * 0.86)}, ${Math.round(topRGB[2] * 0.86)})`);

    // soften profile: moving average over heights
    for (let pass = 0; pass < 2; pass += 1) {
      const sm = pts.map((pt, i) => {
        const a = pts[Math.max(0, i - 3)], b = pts[i], c = pts[Math.min(pts.length - 1, i + 3)];
        return [pt[0], (a[1] + b[1] * 2 + c[1]) / 4, pt[2]];
      });
      for (let i = 0; i < pts.length; i += 1) pts[i][1] = sm[i][1];
    }

    // smooth silhouette (quadratic through midpoints)
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length - 1; i += 1) {
      const mx = (pts[i][0] + pts[i + 1][0]) / 2;
      const my = (pts[i][1] + pts[i + 1][1]) / 2;
      ctx.quadraticCurveTo(pts[i][0], pts[i][1], mx, my);
    }
    ctx.lineTo(width, pts[pts.length - 1][1]);
    ctx.lineTo(width, baseY + 40);
    ctx.lineTo(0, baseY + 40);
    ctx.closePath();
    ctx.fillStyle = band;
    ctx.fill();

  }

  drawRiver(ctx, camera, width, height, horizon);
  drawAirfield(ctx, terrain, camera, width, height, horizon);
}

function drawRiver(ctx, camera, width, height, horizon) {
  ctx.fillStyle = 'rgba(45, 139, 171, .84)';
  ctx.beginPath();
  for (let z = camera.z + 300; z <= camera.z + 3000; z += 120) {
    const depth = Math.min(1, Math.max(0, (z - camera.z) / 2600));
    const y = horizon + depth * height * 0.5;
    const center = Math.sin(z * 0.0021) * width * 0.19 * (1 - depth);
    if (z === camera.z + 300) ctx.moveTo(width / 2 + center - 10, y);
    else ctx.lineTo(width / 2 + center - 10 - depth * 55, y);
  }
  for (let z = camera.z + 3000; z >= camera.z + 300; z -= 120) {
    const depth = Math.min(1, Math.max(0, (z - camera.z) / 2600));
    const y = horizon + depth * height * 0.5;
    const center = Math.sin(z * 0.0021) * width * 0.19 * (1 - depth);
    ctx.lineTo(width / 2 + center + 18 + depth * 100, y);
  }
  ctx.closePath();
  ctx.fill();
}

function drawAirfield(ctx, terrain, camera, width, height, horizon) {
  const relativeZ = terrain.runway.z - camera.z;
  if (relativeZ < 120 || relativeZ > 3000) return;
  const depth = Math.min(1, relativeZ / 2600);
  const centerX = width / 2 + (terrain.runway.x - camera.x) * (0.22 + depth * 0.2);
  const nearY = horizon + depth * height * 0.5;
  const farY = nearY - (90 + depth * 520);
  const nearWidth = 28 + depth * 145;
  const farWidth = nearWidth * 0.36;

  const runwayBaseColor = [48, 59, 66];
  const hazeColor = [211, 226, 205];
  const hazeFactor = Math.max(0, Math.min(1, (depth - 0.3) / 0.7));
  const hazeFactorSmooth = hazeFactor * hazeFactor * (3 - 2 * hazeFactor);

  const runwayColor = `rgb(${Math.round(runwayBaseColor[0] + (hazeColor[0] - runwayBaseColor[0]) * hazeFactorSmooth)}, ${Math.round(runwayBaseColor[1] + (hazeColor[1] - runwayBaseColor[1]) * hazeFactorSmooth)}, ${Math.round(runwayBaseColor[2] + (hazeColor[2] - runwayBaseColor[2]) * hazeFactorSmooth)})`;

  ctx.fillStyle = runwayColor;
  ctx.beginPath();
  ctx.moveTo(centerX - nearWidth, nearY);
  ctx.lineTo(centerX + nearWidth, nearY);
  ctx.lineTo(centerX + farWidth, farY);
  ctx.lineTo(centerX - farWidth, farY);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = `rgba(${RUNWAY_MARKING_COLOR.join(',')}, ${0.9 - depth * 0.3})`;
  ctx.lineWidth = Math.max(2, depth * 7);
  ctx.setLineDash([Math.max(8, depth * 36), Math.max(8, depth * 22)]);
  ctx.beginPath();
  ctx.moveTo(centerX, nearY);
  ctx.lineTo(centerX, farY);
  ctx.stroke();
  ctx.setLineDash([]);

  const thresholdWidth = nearWidth * 0.95;
  const thresholdHeight = Math.max(3, depth * 8);
  ctx.fillStyle = `rgba(${RUNWAY_MARKING_COLOR.join(',')}, ${0.85 - depth * 0.2})`;
  ctx.beginPath();
  ctx.moveTo(centerX - thresholdWidth, nearY);
  ctx.lineTo(centerX + thresholdWidth, nearY);
  ctx.lineTo(centerX + thresholdWidth, nearY - thresholdHeight);
  ctx.lineTo(centerX - thresholdWidth, nearY - thresholdHeight);
  ctx.closePath();
  ctx.fill();

  const farThresholdWidth = farWidth * 0.95;
  ctx.fillStyle = `rgba(${RUNWAY_MARKING_COLOR.join(',')}, ${0.7 - depth * 0.2})`;
  ctx.beginPath();
  ctx.moveTo(centerX - farThresholdWidth, farY);
  ctx.lineTo(centerX + farThresholdWidth, farY);
  ctx.lineTo(centerX + farThresholdWidth, farY + thresholdHeight * 0.6);
  ctx.lineTo(centerX - farThresholdWidth, farY + thresholdHeight * 0.6);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = `rgba(233, 240, 234, ${0.9 - depth * 0.3})`;
  ctx.font = `700 ${Math.max(11, depth * 27)}px monospace`;
  ctx.textAlign = 'center';
  ctx.fillText('A-07', centerX, nearY - (nearY - farY) * 0.53);

  ctx.fillStyle = `rgba(${RUNWAY_MARKING_COLOR.join(',')}, ${0.9 - depth * 0.2})`;
  const lightSize = Math.max(2, depth * 5);
  ctx.fillRect(centerX - nearWidth * 0.82, nearY - 4, lightSize, lightSize);
  ctx.fillRect(centerX + nearWidth * 0.7 - lightSize, nearY - 4, lightSize, lightSize);
  ctx.fillRect(centerX - farWidth * 0.82, farY - 2, lightSize * 0.7, lightSize * 0.7);
  ctx.fillRect(centerX + farWidth * 0.7 - lightSize * 0.7, farY - 2, lightSize * 0.7, lightSize * 0.7);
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

