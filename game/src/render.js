import { drawSky } from './sky.js';
import { drawHud } from './hud.js';
import { MISSIONS, missionStatus } from './missions.js';
import { SCREEN_FLYING, SCREEN_GAMEOVER, SCREEN_MENU } from './state.js';

export function createRenderer(canvas, terrain) {
  const context = canvas.getContext('2d');
  let view = { width: 1, height: 1, scale: 1 };

  function resize() {
    const scale = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.floor(window.innerWidth * scale);
    canvas.height = Math.floor(window.innerHeight * scale);
    view = { width: canvas.width / scale, height: canvas.height / scale, scale };
  }

  function draw(state) {
    const { width, height, scale } = view;
    context.setTransform(scale, 0, 0, scale, 0, 0);
    context.clearRect(0, 0, width, height);

    const plane = state.plane || {};
    const time = state.time || 0;

    drawSky(context, width, height, time, plane.y || 100);
    drawPerspectiveGround(context, terrain, plane, width, height, time);
    drawMountains(context, width, height, plane, time);
    drawWater(context, width, height, plane, time);
    drawScenery(context, terrain, plane, width, height, time);
    drawClouds(context, width, height, time, plane.y || 100);
    drawRings(context, state, width, height);
    drawSmoke(context, state, width, height);
    drawJet(context, state, width, height);
    if (state.explosion?.active || state.crashTimer > 0) drawExplosion(context, state, width, height);
    drawHud(context, state, width, height, getMissionText(state));
    if (state.screen === SCREEN_MENU || state.screen === 'title') drawMenu(context, state, width, height);
    if (state.screen === SCREEN_GAMEOVER || state.screen === 'over') drawGameOver(context, state, width, height);
    if (state.screen === 'paused') drawPanel(context, width, height, 'FLIGHT PAUSED', ['AUTOPILOT HOLDING ALTITUDE'], 'PRESS P TO RESUME');
    if (state.eventTimer > 0 || state.eventMessage) drawEvent(context, state, width, height);
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, resize };
}

function getMissionText(state) {
  const mission = MISSIONS[state.missionIndex ?? state.missionSelection ?? 0] || MISSIONS[0];
  return `${mission.name} // ${missionStatus(state)}`;
}

const HORIZON_RATIO = 0.45;
const GROUND_ROWS = 60;
const FAR_PLANE = 4000;

function project(planeX, planeY, planeZ, worldX, worldY, worldZ, width, height) {
  const dz = worldZ - planeZ;
  if (dz <= 0.5) return { x: width / 2, y: height * 0.85, scale: 10, visible: false };
  const horizonY = height * HORIZON_RATIO;
  const depth = Math.min(1, dz / FAR_PLANE);
  const scale = 1 / (0.08 + depth * 1.8);
  const screenX = width / 2 + (worldX - planeX) * scale;
  const screenY = horizonY + (planeY - worldY) * scale * 0.45;
  return { x: screenX, y: screenY, scale, depth, visible: screenY > horizonY - 50 && screenY < height + 50 };
}

function drawPerspectiveGround(ctx, terrain, plane, width, height, time) {
  const horizonY = height * HORIZON_RATIO;
  const focal = width * 0.9;
  const zNear = 60, zFar = 3400;
  const rows = 46;
  const hazeColor = [206, 214, 196];

  const yFor = (dz) => horizonY + (height - horizonY) * (130 / (dz + 130));
  const xFor = (worldX, dz) => width / 2 + ((worldX - plane.x) * focal) / (dz + 90);
  const worldFor = (sx, dz) => plane.x + ((sx - width / 2) * (dz + 90)) / focal;
  const hazeAt = (depth) => Math.pow(depth, 1.9);

  const groundGrad = ctx.createLinearGradient(0, horizonY, 0, height);
  for (let i = 0; i <= rows; i++) {
    const t = i / rows;
    const dz = zNear * Math.pow(zFar / zNear, t);
    const z = plane.z + dz;
    const depth = Math.min(1, dz / zFar);
    const haze = hazeAt(depth);
    const shade = 1.04 - t * 0.16;
    const spanX = 700 + t * 1500;
    let r = 0, g = 0, b = 0, n = 0;
    for (let s = 0; s < 4; s++) {
      const zz = plane.z + dz + s * 55;
      const c = parseColor(terrain.color(plane.x + 320, zz));
      r += c[0]; g += c[1]; b += c[2]; n++;
    }
    const green = [92, 146, 74];
    const col0 = [r / n, g / n, b / n].map((c, k) => c * (1 - 0.45) + green[k] * 0.45);
    const col = col0.map((c, k) => Math.round((c + (hazeColor[k] - c) * haze) * shade));
    groundGrad.addColorStop(Math.min(1, t), `rgb(${col.join(',')})`);
  }
  ctx.fillStyle = groundGrad;
  ctx.fillRect(0, horizonY, width, height - horizonY);

  // soft grass variation patches (lit + shaded, sunset-tinted)
  for (let i = 0; i < 26; i++) {
    const hx = hash32(i * 73856093 + 41);
    const hz = hash32(i * 19349663 + 59);
    const t = (hz % 1000) / 1000;
    const dz = 90 + Math.pow(zFar / zNear, t) * (zFar / 3400) * 0 + t * 2600;
    const py = yFor(dz);
    const px = width / 2 + (((hx % 1000) / 1000 - 0.5) * 2 * (dz + 90) * width * 0.45) / focal;
    const pw = Math.max(6, (26 + 44 * (1 - t)) * (0.65 + 0.75 * Math.abs(Math.sin(i * 3.3))));
    const ph = pw * 0.42;
    const lit = (hx % 2) === 0;
    const g = ctx.createRadialGradient(px, py, 1, px, py, pw);
    const a = 0.16 * (1 - t * 0.4);
    if (lit) {
      g.addColorStop(0, `rgba(196,182,96,${a})`);
      g.addColorStop(1, 'rgba(196,182,96,0)');
    } else {
      g.addColorStop(0, `rgba(30,54,30,${a * 0.9})`);
      g.addColorStop(1, 'rgba(30,54,30,0)');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(px, py, pw, ph, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // rolling hill shading bands (subtle, moving with plane)
  for (let i = 0; i < 7; i++) {
    const phase = Math.sin(plane.z * 0.0009 + i * 2.1) * 0.5 + 0.5;
    const y = horizonY + (height - horizonY) * (0.12 + phase * 0.8);
    const h = 10 + 26 * (1 - phase);
    const sg = ctx.createLinearGradient(0, y - h, 0, y + h);
    sg.addColorStop(0, 'rgba(0,0,0,0)');
    sg.addColorStop(0.5, 'rgba(20,40,24,0.10)');
    sg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sg;
    ctx.fillRect(0, y - h, width, h * 2);
  }

  // water spans (perspective bands)
  for (let i = 0; i < rows; i += 2) {
    const t = i / rows;
    const dz = zNear * Math.pow(zFar / zNear, t);
    const z = plane.z + dz;
    const depth = Math.min(1, dz / zFar);
    const haze = hazeAt(depth);
    const topY = yFor(zNear * Math.pow(zFar / zNear, (i + 2) / rows));
    const botY = yFor(dz);
    const steps = 36;
    let spanStart = -1;
    for (let s = 0; s <= steps; s++) {
      const wx = worldFor((s / steps) * width, dz);
      const isWater = terrain.height(wx, z) < -2;
      if (isWater && spanStart < 0) spanStart = s;
      if ((!isWater || s === steps) && spanStart >= 0) {
        const x0 = xFor(worldFor((spanStart / steps) * width, dz), dz);
        const x1 = xFor(wx, dz);
        const wl = ctx.createLinearGradient(0, topY, 0, botY);
        const rf = 1 - haze * 0.35;
        wl.addColorStop(0, `rgba(${Math.round(172 * rf + 60 * haze)},${Math.round(198 * rf)},${Math.round(216 * rf)},0.88)`);
        wl.addColorStop(1, `rgba(${Math.round(96 * rf)},${Math.round(152 * rf)},${Math.round(178 * rf)},0.92)`);
        ctx.fillStyle = wl;
        ctx.fillRect(Math.min(x0, x1), topY, Math.abs(x1 - x0) + 1, botY - topY);
        const glintX = width * 0.72;
        if (glintX > Math.min(x0, x1) && glintX < Math.max(x0, x1) && depth < 0.85) {
          const gw = Math.max(3, (width / steps) * 1.8);
          const gg = ctx.createLinearGradient(glintX - gw, 0, glintX + gw, 0);
          gg.addColorStop(0, 'rgba(255,236,170,0)');
          gg.addColorStop(0.5, `rgba(255,236,170,${0.45 * (1 - haze)})`);
          gg.addColorStop(1, 'rgba(255,236,170,0)');
          ctx.fillStyle = gg;
          ctx.fillRect(glintX - gw, topY, gw * 2, botY - topY);
        }
        spanStart = -1;
      }
    }
  }

  // runway
  const rw = terrain.runway || { x: 0, z: 1420, width: 150, length: 900 };
  const nearZ = Math.max(rw.z, plane.z + 20);
  const farZ = rw.z + rw.length;
  if (farZ > plane.z + 30) {
    const x1a = xFor(rw.x - rw.width / 2, nearZ - plane.z), x1b = xFor(rw.x + rw.width / 2, nearZ - plane.z);
    const y1 = yFor(nearZ - plane.z);
    const x2a = xFor(rw.x - rw.width / 2, farZ - plane.z), x2b = xFor(rw.x + rw.width / 2, farZ - plane.z);
    const y2 = yFor(farZ - plane.z);
    if (y1 > horizonY) {
      ctx.fillStyle = '#3d454b';
      ctx.beginPath();
      ctx.moveTo(x1a, y1); ctx.lineTo(x1b, y1); ctx.lineTo(x2b, y2); ctx.lineTo(x2a, y2);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(249,233,165,0.9)';
      const dashes = 8;
      for (let d = 0; d < dashes; d++) {
        const f0 = d / dashes, f1 = f0 + 0.35 / dashes;
        const zA = nearZ + (farZ - nearZ) * f0, zB = nearZ + (farZ - nearZ) * f1;
        const dx0 = xFor(rw.x, zA - plane.z), dx1 = xFor(rw.x, zB - plane.z);
        const dy0 = yFor(zA - plane.z), dy1 = yFor(zB - plane.z);
        const w0 = Math.max(1, (x1b - x1a) * 0.03 * (1 - f0));
        ctx.fillRect(dx0 - w0 / 2, dy0, w0, dy1 - dy0);
      }
    }
  }
}

function drawMountains(ctx, width, height, plane, time) {
  const horizonY = height * HORIZON_RATIO;
  const layers = [
    { h: 0.13, col: [122, 108, 150], op: 0.55, freq: 3.1, seed: 11, par: 0.04 },
    { h: 0.09, col: [96, 100, 134], op: 0.68, freq: 4.3, seed: 71, par: 0.08 },
    { h: 0.055, col: [70, 92, 108], op: 0.8, freq: 5.7, seed: 131, par: 0.15 },
  ];
  for (const L of layers) {
    ctx.beginPath();
    ctx.moveTo(0, horizonY + 2);
    const shift = plane.x * L.par;
    for (let x = 0; x <= width; x += 6) {
      const u = (x + shift * width) * 0.004 * L.freq;
      const n = Math.sin(u + L.seed) * 0.6 + Math.sin(u * 2.17 + L.seed * 1.7) * 0.28 + Math.sin(u * 4.9 + L.seed * 2.3) * 0.12;
      const y = horizonY - (0.45 + 0.55 * (n * 0.5 + 0.5)) * height * L.h;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(width, horizonY + 2);
    ctx.closePath();
    ctx.fillStyle = `rgba(${L.col.join(',')},${L.op})`;
    ctx.fill();
  }
}

function drawWater(ctx, width, height, plane, time) {
  // integrated into drawPerspectiveGround
}

function drawScenery(ctx, terrain, plane, width, height, time) {
  const objects = [];
  const numWindmills = 8;
  const numTrees = 24;
  const numBuildings = 4;

  for (let i = 0; i < numWindmills; i++) {
    const hash = hash32(i * 73856093 + 19349663);
    const x = (hash / 4294967296 - 0.5) * 2200;
    const z = 500 + (hash32(i * 19349663 + 83492791) / 4294967296) * 3000;
    const y = terrain.height(x, z);
    objects.push({ type: 'windmill', x, y, z, phase: hash / 4294967296 * Math.PI * 2 });
  }

  for (let i = 0; i < numTrees; i++) {
    const hash = hash32(i * 83492791 + 73856093);
    const x = (hash / 4294967296 - 0.5) * 1800;
    const z = 300 + (hash32(i * 73856093 + 19349663) / 4294967296) * 3500;
    const y = terrain.height(x, z);
    objects.push({ type: 'tree', x, y, z, variant: Math.floor(hash / 4294967296 * 3) });
  }

  for (let i = 0; i < numBuildings; i++) {
    const hash = hash32(i * 19349663 + 83492791);
    const x = (hash / 4294967296 - 0.5) * 600;
    const z = 1200 + (hash32(i * 83492791 + 73856093) / 4294967296) * 800;
    const y = terrain.height(x, z);
    objects.push({ type: 'building', x, y, z, variant: Math.floor(hash / 4294967296 * 2) });
  }

  objects.sort((a, b) => b.z - a.z);

  for (const obj of objects) {
    const proj = project(plane.x, plane.y, plane.z, obj.x, obj.y, obj.z, width, height);
    if (!proj.visible) continue;

    ctx.save();
    ctx.translate(proj.x, proj.y);
    ctx.scale(proj.scale, proj.scale);

    try {
      if (obj.type === 'windmill') drawWindmill(ctx, obj, time);
      else if (obj.type === 'tree') drawTree(ctx, obj);
      else if (obj.type === 'building') drawBuilding(ctx, obj);
    } catch (e) { /* skip one object, never kill the frame */ }

    ctx.restore();
  }
}

function drawWindmill(ctx, obj, time) {
  const bladeAngle = time * 3 + obj.phase;

  ctx.fillStyle = '#2a2a2a';
  ctx.beginPath();
  ctx.moveTo(-3, 0);
  ctx.lineTo(3, 0);
  ctx.lineTo(1, -80);
  ctx.lineTo(-1, -80);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#3a3a3a';
  ctx.beginPath();
  ctx.moveTo(-1, 0);
  ctx.lineTo(1, 0);
  ctx.lineTo(0.5, -80);
  ctx.lineTo(-0.5, -80);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#1a1a1a';
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    const a = bladeAngle + i * Math.PI * 2 / 3;
    ctx.beginPath();
    ctx.moveTo(0, -76);
    ctx.lineTo(Math.sin(a) * 35, -76 - Math.cos(a) * 35);
    ctx.stroke();
  }

  ctx.fillStyle = '#444';
  ctx.beginPath();
  ctx.arc(0, -76, 4, 0, Math.PI * 2);
  ctx.fill();
}

function drawTree(ctx, obj) {
  const variant = (typeof obj.variant === 'number' && isFinite(obj.variant)) ? obj.variant : 0;
  const h = 25 + variant * 8;
  const w = 12 + variant * 3;

  ctx.fillStyle = '#3a2a18';
  ctx.fillRect(-2, -8, 4, 8);

  const v = (obj.variant || 0) % 3;
  const dark = ['#14380f', '#173f12', '#1b4a16'];
  const light = ['#2e6b22', '#357a28', '#3f8a30'];
  const layers = 3;
  for (let layer = 0; layer < layers; layer++) {
    const ly = -8 - (h - 8) * (layer / layers);
    const lw = w * (1 - layer * 0.26);
    const lh = (h - 8) / layers + 4;
    ctx.fillStyle = layer === 0 ? light[v] : dark[v];
    ctx.beginPath();
    ctx.moveTo(0, ly - lh);
    ctx.lineTo(-lw, ly);
    ctx.lineTo(lw, ly);
    ctx.closePath();
    ctx.fill();
  }
}

function drawBuilding(ctx, obj) {
  const variant = (typeof obj.variant === 'number' && isFinite(obj.variant)) ? obj.variant : 0;
  const h = 30 + variant * 15;
  const w = 20 + variant * 8;
  const wall = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
  wall.addColorStop(0, '#e8d9c0');
  wall.addColorStop(1, '#b8a389');
  ctx.fillStyle = wall;
  ctx.fillRect(-w / 2, -h, w, h);
  ctx.fillStyle = '#8a5a3c';
  ctx.beginPath();
  ctx.moveTo(-w / 2 - 2, -h);
  ctx.lineTo(w / 2 + 2, -h);
  ctx.lineTo(w / 2 - 2, -h - 7);
  ctx.lineTo(-w / 2 + 2, -h - 7);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(70,50,30,0.55)';
  for (let wy = -h + 7; wy < -8; wy += 11) {
    ctx.fillRect(-w / 2 + 6, wy, 5, 4);
    ctx.fillRect(w / 2 - 11, wy, 5, 4);
  }
}

function drawClouds(ctx, width, height, time, altitude) {
  const cloudCount = 18;
  const horizonY = height * HORIZON_RATIO;

  for (let i = 0; i < cloudCount; i++) {
    const hash = hash32(i * 73856093 + 19349663 + 83492791);
    const baseX = (hash / 4294967296) * width * 1.5 - width * 0.25;
    const baseY = horizonY * 0.15 + (hash32(i * 19349663 + 83492791 + 73856093) / 4294967296) * horizonY * 0.5;
    const depth = 0.2 + (hash32(i * 83492791 + 73856093 + 19349663) / 4294967296) * 0.8;
    const size = 40 + (hash / 4294967296) * 80;
    const speed = 0.005 + depth * 0.02;

    const drift = (time * speed * width) % (width + 400);
    const x = (baseX + drift) % (width + 400) - 200;
    const y = baseY - altitude * 0.05;

    if (x < -size * 2 || x > width + size * 2) continue;

    const shadowAlpha = 0.08 * (1 - depth * 0.5);
    ctx.fillStyle = `rgba(20, 30, 40, ${shadowAlpha})`;
    drawCloudBlob(ctx, x + 3, y + 3, size * (0.7 + depth * 0.5));

    const cloudAlpha = 0.25 * (1 - depth * 0.3) * (1 - altitude / 800);
    ctx.fillStyle = `rgba(240, 248, 250, ${cloudAlpha})`;
    drawCloudBlob(ctx, x, y, size * (0.7 + depth * 0.5));

    const highlightAlpha = 0.12 * (1 - depth * 0.4) * (1 - altitude / 800);
    ctx.fillStyle = `rgba(255, 255, 255, ${highlightAlpha})`;
    drawCloudBlob(ctx, x - size * 0.1, y - size * 0.15, size * 0.5);
  }
}

function drawCloudBlob(ctx, x, y, size) {
  const blobs = [
    { dx: 0, dy: 0, rx: 1, ry: 0.5 },
    { dx: -0.5, dy: 0.2, rx: 0.7, ry: 0.4 },
    { dx: 0.5, dy: 0.1, rx: 0.8, ry: 0.45 },
    { dx: 0, dy: -0.4, rx: 0.6, ry: 0.35 },
    { dx: -0.7, dy: -0.1, rx: 0.5, ry: 0.3 },
    { dx: 0.7, dy: -0.1, rx: 0.5, ry: 0.3 },
  ];

  ctx.beginPath();
  for (const b of blobs) {
    ctx.ellipse(x + b.dx * size, y + b.dy * size, b.rx * size, b.ry * size, 0, 0, Math.PI * 2);
  }
  ctx.fill();
}

function drawRings(ctx, state, width, height) {
  for (const ring of state.rings || []) {
    if (ring.hit || ring.z < state.plane.z - 70 || ring.z > state.plane.z + 3000) continue;
    const proj = project(state.plane.x, state.plane.y, state.plane.z, ring.x, ring.y, ring.z, width, height);
    if (!proj.visible) continue;

    const radius = ring.radius * proj.scale * 0.5;

    const lw = Math.max(2, 5 * proj.scale);
    const rg = ctx.createLinearGradient(proj.x - radius, proj.y - radius, proj.x + radius, proj.y + radius);
    rg.addColorStop(0, '#fff3b0');
    rg.addColorStop(0.5, '#ffb843');
    rg.addColorStop(1, '#ff8a3c');
    ctx.strokeStyle = rg;
    ctx.lineWidth = lw;
    ctx.shadowColor = 'rgba(255,170,60,0.75)';
    ctx.shadowBlur = 10;

    ctx.beginPath();
    ctx.ellipse(proj.x, proj.y, radius, radius * 0.52, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;
    // inner shimmer ring
    ctx.strokeStyle = `rgba(255,238,170,${0.25 + 0.2 * Math.sin((state.time || 0) * 3 + ring.z)})`;
    ctx.lineWidth = Math.max(1, lw * 0.4);
    ctx.beginPath();
    ctx.ellipse(proj.x, proj.y, radius * 0.86, radius * 0.44, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#fff1a9';
    ctx.font = `${Math.max(9, 14 * proj.scale)}px monospace`;
    ctx.textAlign = 'center';
    ctx.fillText('GATE', proj.x, proj.y - radius - 6);
  }
}

function drawSmoke(ctx, state, width, height) {
  for (const puff of state.smoke || []) {
    const proj = project(state.plane.x, state.plane.y, state.plane.z, puff.x, puff.y, puff.z, width, height);
    if (!proj.visible) continue;

    const life = puff.life || 0;
    const baseAlpha = Math.max(0, Math.min(0.4, life * 0.4));
    const size = (6 + (1 - life) * 18) * proj.scale;

    const gradient = ctx.createRadialGradient(proj.x, proj.y, 0, proj.x, proj.y, size);
    gradient.addColorStop(0, `rgba(210, 220, 225, ${baseAlpha})`);
    gradient.addColorStop(0.5, `rgba(180, 200, 210, ${baseAlpha * 0.5})`);
    gradient.addColorStop(1, `rgba(150, 180, 195, 0)`);
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(proj.x, proj.y, size, 0, Math.PI * 2);
    ctx.fill();

    if (life > 0.5) {
      ctx.fillStyle = `rgba(230, 240, 245, ${baseAlpha * 0.25})`;
      ctx.beginPath();
      ctx.arc(proj.x + size * 0.12, proj.y - size * 0.08, size * 0.35, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawJet(ctx, state, width, height) {
  const plane = state.plane || {};
  const centerX = width / 2;
  const centerY = height * 0.74 + (plane.touchdown || 0) * 10;
  const roll = plane.roll || 0;
  const throttle = plane.throttle || 0;
  const time = state.time || 0;
  const S = 1.7;

  if (typeof drawJet.currentRoll === 'undefined') drawJet.currentRoll = 0;
  drawJet.currentRoll += (roll * 0.55 - drawJet.currentRoll) * 0.15;

  ctx.save();
  ctx.translate(centerX, centerY);
  ctx.rotate(drawJet.currentRoll);
  ctx.scale(S, S);

  // exhaust flame
  const fl = 14 + throttle * 30 + Math.sin(time * 30) * 4;
  const fg = ctx.createLinearGradient(0, 26, 0, 26 + fl);
  fg.addColorStop(0, 'rgba(190,235,255,0.95)');
  fg.addColorStop(0.25, `rgba(120,190,255,${0.55 + throttle * 0.3})`);
  fg.addColorStop(1, 'rgba(90,120,255,0)');
  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.moveTo(-7, 26); ctx.lineTo(7, 26); ctx.lineTo(0, 26 + fl);
  ctx.closePath(); ctx.fill();

  // wings (behind fuselage) with top-lit gradient
  const wl = ctx.createLinearGradient(-58, 2, -50, 18);
  wl.addColorStop(0, '#54718f'); wl.addColorStop(0.5, '#3a5270'); wl.addColorStop(1, '#243650');
  ctx.fillStyle = wl;
  ctx.beginPath();
  ctx.moveTo(-58, 8); ctx.lineTo(-6, 2); ctx.lineTo(-4, 12); ctx.lineTo(-50, 18);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(10,20,34,0.8)'; ctx.lineWidth = 1.2; ctx.stroke();
  const wr = ctx.createLinearGradient(58, 2, 50, 18);
  wr.addColorStop(0, '#31435a'); wr.addColorStop(0.6, '#2a3c56'); wr.addColorStop(1, '#1d2c44');
  ctx.fillStyle = wr;
  ctx.beginPath();
  ctx.moveTo(58, 8); ctx.lineTo(6, 2); ctx.lineTo(4, 12); ctx.lineTo(50, 18);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  // wingtip lights
  ctx.fillStyle = '#ff5d5d';
  ctx.beginPath(); ctx.arc(-57, 9, 2.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#65ff8f';
  ctx.beginPath(); ctx.arc(57, 9, 2.4, 0, Math.PI * 2); ctx.fill();

  // tail fins
  ctx.fillStyle = '#28374a';
  ctx.beginPath(); ctx.moveTo(-4, -18); ctx.lineTo(-16, 2); ctx.lineTo(-2, 6); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(4, -18); ctx.lineTo(16, 2); ctx.lineTo(2, 6); ctx.closePath(); ctx.fill();

  // fuselage
  const body = ctx.createLinearGradient(-14, -10, 14, 10);
  body.addColorStop(0, '#9fb4c6');
  body.addColorStop(0.22, '#e6eef6');
  body.addColorStop(0.5, '#ffffff');
  body.addColorStop(0.78, '#c6d5e2');
  body.addColorStop(1, '#8ba0b4');
  const bodyStroke = 'rgba(40,58,80,0.85)';
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(0, -34);
  ctx.bezierCurveTo(11, -22, 13, 4, 8, 24);
  ctx.lineTo(-8, 24);
  ctx.bezierCurveTo(-13, 4, -11, -22, 0, -34);
  ctx.closePath(); ctx.fill(); ctx.stroke();

  // canopy
  const cp = ctx.createLinearGradient(0, -26, 0, -6);
  cp.addColorStop(0, 'rgba(140,220,235,0.95)');
  cp.addColorStop(1, 'rgba(70,140,170,0.9)');
  ctx.fillStyle = cp;
  ctx.beginPath();
  ctx.ellipse(0, -14, 5.5, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath();
  ctx.ellipse(-1.6, -19, 1.6, 3.6, -0.3, 0, Math.PI * 2);
  ctx.fill();

  // engine glow
  ctx.fillStyle = `rgba(255,214,120,${0.35 + throttle * 0.4})`;
  ctx.beginPath(); ctx.ellipse(0, 26, 7, 3.5, 0, 0, Math.PI * 2); ctx.fill();

  ctx.restore();
}

function drawExplosion(ctx, state, width, height) {
  const explosion = state.explosion || {};
  const progress = clamp((explosion.age || 0) / (explosion.duration || 2), 0, 1);
  const radius = 45 + (1 - progress) * 150;
  const centerX = width / 2;
  const centerY = height * 0.72;
  const gradient = ctx.createRadialGradient(centerX, centerY, 5, centerX, centerY, radius);
  gradient.addColorStop(0, 'rgba(255, 245, 170, .95)');
  gradient.addColorStop(0.35, 'rgba(255, 142, 48, .8)');
  gradient.addColorStop(1, 'rgba(255, 52, 35, 0)');
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
  ctx.fill();
}

function drawMenu(ctx, state, width, height) {
  const selected = state.missionSelection ?? state.missionIndex ?? 0;
  drawPanel(ctx, width, height, 'ALTIUS', [
    'FLIGHT OPERATIONS ONLINE',
    'ARROWS / WASD  STEER     SHIFT / CTRL  THROTTLE',
    'MOUSE  OPTIONAL STEERING     P  PAUSE',
  ], 'PRESS SPACE OR CLICK TO LAUNCH');
  ctx.fillStyle = '#f4d35e';
  ctx.font = '700 15px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('MISSION SELECT', width / 2, height * 0.69);
  MISSIONS.forEach((mission, index) => {
    const x = width / 2 + (index - 1) * Math.min(190, width * 0.22);
    ctx.fillStyle = index === selected ? '#f4d35e' : '#89cbd2';
    ctx.fillText(`${index === selected ? '▶ ' : ''}${mission.name}`, x, height * 0.74);
  });
}

function drawGameOver(ctx, state, width, height) {
  drawPanel(ctx, width, height, 'MISSION FAILED', [
    `SCORE  ${state.score ?? 0}`,
    `BEST   ${state.bestScore ?? state.best ?? 0}`,
    'AIRCRAFT SYSTEMS OFFLINE',
  ], 'PRESS SPACE TO RESTART');
}

function drawPanel(ctx, width, height, title, lines, prompt) {
  const panelWidth = Math.min(width * 0.78, 760);
  const panelHeight = Math.min(height * 0.58, 390);
  const panelX = (width - panelWidth) / 2;
  const panelY = height * 0.14;
  ctx.fillStyle = 'rgba(3, 13, 24, .92)';
  ctx.fillRect(panelX, panelY, panelWidth, panelHeight);
  ctx.strokeStyle = 'rgba(95, 222, 230, .85)';
  ctx.lineWidth = 2;
  ctx.strokeRect(panelX, panelY, panelWidth, panelHeight);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#e9fbff';
  ctx.font = '700 48px monospace';
  ctx.fillText(title, width / 2, height * 0.31);
  ctx.fillStyle = '#89cbd2';
  ctx.font = '15px monospace';
  lines.forEach((line, index) => ctx.fillText(line, width / 2, height * 0.43 + index * 28));
  ctx.fillStyle = '#f4d35e';
  ctx.font = '700 16px monospace';
  ctx.fillText(prompt, width / 2, height * 0.62);
}

function drawEvent(ctx, state, width, height) {
  if (!state.eventMessage) return;
  ctx.fillStyle = '#ffe8a3';
  ctx.font = '700 20px monospace';
  ctx.textAlign = 'center';
  ctx.shadowColor = '#ffbc3e';
  ctx.shadowBlur = 10;
  ctx.fillText(state.eventMessage, width / 2, height * 0.25);
  ctx.shadowBlur = 0;
}

function parseColor(rgbString) {
  const m = rgbString.match(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/);
  if (!m) return [100, 100, 100];
  return [parseInt(m[1], 10), parseInt(m[2], 10), parseInt(m[3], 10)];
}

function hash32(x) {
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
  return x ^ (x >>> 16);
}

function clamp(value, minimum, maximum) {
  return Math.max(minimum, Math.min(maximum, value));
}