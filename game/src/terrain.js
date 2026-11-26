const GRID = 180;
const STEP = 80;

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
    const variation = (valueNoise(x * 0.009, z * 0.009, terrainSeed + 101) - 0.5) * 5;
    return Math.max(-4, lowlands + hills + ridges - riverDepth + variation);
  }

  function color(x, z) {
    const elevation = height(x, z);
    if (isOnRunway(x, z, runway)) return '#303b42';
    if (elevation > 47) return '#f1f5f0';
    if (elevation > 35) return '#aeb8b2';
    if (elevation > 21) return '#765441';
    if (elevation > 10) return '#497b49';
    return '#245b42';
  }

  return { height, sampleHeight: height, color, runway, grid: GRID, step: STEP };
}

export function drawTerrain(ctx, terrain, camera, width, height) {
  const horizon = height * 0.48;
  const columns = 30;
  const rows = 16;
  for (let row = rows; row >= 1; row -= 1) {
    const z = camera.z + row * 170;
    const depth = row / rows;
    const baseY = horizon + depth * height * 0.57;
    const scale = 1 / (0.45 + depth * 0.8);
    for (let column = -columns; column <= columns; column += 1) {
      const x = camera.x + column * 170 * scale;
      const nextX = x + 170 * scale;
      const lift = 1.55 - depth * 0.5;
      const y = baseY - terrain.height(x, z) * lift;
      const nextY = baseY - terrain.height(nextX, z) * lift;
      ctx.fillStyle = terrain.color(x, z);
      ctx.beginPath();
      ctx.moveTo(width / 2 + column * width / columns, baseY);
      ctx.lineTo(width / 2 + (column + 1) * width / columns, baseY);
      ctx.lineTo(width / 2 + (column + 1) * width / columns, nextY);
      ctx.lineTo(width / 2 + column * width / columns, y);
      ctx.closePath();
      ctx.fill();
    }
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

  ctx.fillStyle = '#303b42';
  ctx.beginPath();
  ctx.moveTo(centerX - nearWidth, nearY);
  ctx.lineTo(centerX + nearWidth, nearY);
  ctx.lineTo(centerX + farWidth, farY);
  ctx.lineTo(centerX - farWidth, farY);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#f9e9a5';
  ctx.lineWidth = Math.max(2, depth * 7);
  ctx.setLineDash([Math.max(8, depth * 36), Math.max(8, depth * 22)]);
  ctx.beginPath();
  ctx.moveTo(centerX, nearY);
  ctx.lineTo(centerX, farY);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = '#e9f0ea';
  ctx.font = `700 ${Math.max(11, depth * 27)}px monospace`;
  ctx.textAlign = 'center';
  ctx.fillText('A-07', centerX, nearY - (nearY - farY) * 0.53);
  ctx.fillStyle = '#f1d46b';
  ctx.fillRect(centerX - nearWidth * 0.82, nearY - 4, nearWidth * 0.12, 4);
  ctx.fillRect(centerX + nearWidth * 0.7, nearY - 4, nearWidth * 0.12, 4);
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

