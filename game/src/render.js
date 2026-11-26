import { drawSky } from './sky.js';
import { drawHud } from './hud.js';
import { MISSIONS, missionStatus } from './missions.js';
import { SCREEN_FLYING, SCREEN_GAMEOVER, SCREEN_MENU } from './state.js';

// ---------- 3D camera ----------
const FOG = [236, 190, 140];       // warm dusk fog
const SUN = { x: -0.52, y: -0.42, z: 0.74 };  // low sun direction (normalized-ish)
const HORIZON_RATIO = 0.45;
const Z_NEAR = 55;
const Z_FAR = 3600;
const ROWS = 74;
const COLS = 44;
const HEIGHT_SCALE = 1.35;

function landColor(h, jitter) {
  if (h < -2) return [38, 88, 126];
  if (h < 2) return [214, 192, 132];
  if (h < 16) return [88, 148, 64];
  if (h < 26) return [52, 104, 48];
  if (h < 34) return [96, 112, 62];
  if (h < 44) return [142, 124, 92];
  if (h < 54) return [220, 218, 206];
  return [246, 248, 244];
}

function shadeFace(r, g, b, lit, haze) {
  const f = 0.74 + 0.5 * lit;
  const out = [r * f + 26 * lit, g * f + 10 * lit, b * f];
  for (let k = 0; k < 3; k++) out[k] += (FOG[k] - out[k]) * haze;
  return `rgb(${Math.round(Math.max(0, Math.min(255, out[0])))},${Math.round(Math.max(0, Math.min(255, out[1])))},${Math.round(Math.max(0, Math.min(255, out[2])))})`;
}

export function createRenderer(canvas, terrain) {
  const context = canvas.getContext('2d');
  let view = { width: 1, height: 1, scale: 1 };

  function resize() {
    const scale = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.floor(window.innerWidth * scale);
    canvas.height = Math.floor(window.innerHeight * scale);
    view = { width: canvas.width / scale, height: canvas.height / scale, scale };
  }

  // perspective projection
  function makeProjector(width, height, cam) {
    const focal = width * 0.92;
    const horizonY = height * HORIZON_RATIO;
    return function project(wx, wy, wz) {
      const dz = wz - cam.z;
      const s = focal / Math.max(dz, 12);
      return {
        x: width / 2 + (wx - cam.x) * s,
        y: horizonY + (cam.y - wy) * s,
        s, dz, visible: dz > 10,
      };
    };
  }

  function draw(state) {
    const { width, height, scale } = view;
    context.setTransform(scale, 0, 0, scale, 0, 0);
    context.clearRect(0, 0, width, height);

    const plane = state.plane || {};
    const time = state.time || 0;
    const cam = { x: plane.x || 0, y: (plane.y || 100) + 55, z: plane.z || 0 };
    const project = makeProjector(width, height, cam);
    const horizonY = height * HORIZON_RATIO;

    drawSky(context, width, height, time, plane.y || 100);
    drawGroundMesh(context, terrain, cam, project, width, height, horizonY);
    drawRings(context, state, project, width, height);
    drawSmoke(context, state, project, width, height);
    drawScenery(context, terrain, cam, project, width, height, time);
    drawClouds(context, width, height, time, plane.y || 100);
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

// ---------- the 3D terrain mesh ----------
function drawGroundMesh(ctx, terrain, cam, project, width, height, horizonY) {
  // warm fog band right at the horizon
  const fogBand = ctx.createLinearGradient(0, horizonY - 14, 0, horizonY + 30);
  fogBand.addColorStop(0, 'rgba(236,190,140,0)');
  fogBand.addColorStop(0.55, `rgb(${FOG.join(',')})`);
  fogBand.addColorStop(1, `rgba(${FOG.join(',')},0.4)`);
  ctx.fillStyle = fogBand;
  ctx.fillRect(0, horizonY - 14, width, 44);

  let prevRow = null;
  for (let i = 0; i <= ROWS; i++) {
    const t = i / ROWS;
    const dz = Z_NEAR * Math.pow(Z_FAR / Z_NEAR, t);
    const z = cam.z + dz;
    const halfSpan = (width * 0.5) / (width * 0.92) * dz;
    const row = [];
    for (let j = 0; j <= COLS; j++) {
      const wx = cam.x + ((j / COLS) - 0.5) * 2 * halfSpan;
      const h = terrain.height(wx, z);
      const p = project(wx, h * HEIGHT_SCALE, z);
      row.push({ wx, h, x: p.x, y: p.y, s: p.s, dz: p.dz });
    }
    if (prevRow) {
      for (let j = 0; j < COLS; j++) {
        const a = prevRow[j], b = prevRow[j + 1], c = row[j + 1], d = row[j];
        if (a.dz < 12 || c.dz < 12) continue;
        // per-face normal shading
        const dhx = (b.h - a.h);
        const dhz = (d.h - a.h);
        const nx = -dhx * HEIGHT_SCALE * 2.2, nz = -dhz * HEIGHT_SCALE * 2.2, ny = 1;
        const nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
        const lit = Math.max(0, (nx * SUN.x + ny * SUN.y + nz * SUN.z) / nl);
        const haze = Math.pow(Math.min(1, dz / Z_FAR), 1.5);
        const base = landColor((a.h + b.h + c.h + d.h) / 4);
        if (base === landColor(-3)) {
          // water face: sky-tinted, plus sun glint stripe
          const glint = Math.exp(-Math.pow((a.wx - cam.x + dz * 0.35) / (dz * 0.16), 2));
          const wr = 60 + 150 * glint, wg = 110 + 90 * glint, wb = 150 + 60 * glint;
          ctx.fillStyle = shadeFace(wr, wg, wb, 0.9, haze * 0.85);
        } else {
          const wxMid = (a.wx + c.wx) / 2;
          const biome = 0.5 + 0.5 * Math.sin(wxMid * 0.0016 + z * 0.0011);
          const ochre = biome * 0.22;
          const rr = base[0] * (1 - ochre) + 158 * ochre;
          const gg = base[1] * (1 - ochre) + 138 * ochre;
          const bb = base[2] * (1 - ochre) + 76 * ochre;
          ctx.fillStyle = shadeFace(rr, gg, bb, lit, haze);
        }
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.lineTo(c.x, c.y);
        ctx.lineTo(d.x, d.y);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = ctx.fillStyle;
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
    }
    prevRow = row;
  }

  // runway 3D strip on top of the mesh
  const rw = terrain.runway || { x: 0, z: 1420, width: 150, length: 900 };
  const zA = Math.max(rw.z, cam.z + 60);
  const zB = rw.z + rw.length;
  if (zB > cam.z + 30) {
    const pa = project(rw.x - rw.width / 2, terrain.height(rw.x, zA) * HEIGHT_SCALE + 1, zA);
    const pb = project(rw.x + rw.width / 2, terrain.height(rw.x, zA) * HEIGHT_SCALE + 1, zA);
    const pc = project(rw.x + rw.width / 2, terrain.height(rw.x, zB) * HEIGHT_SCALE + 1, zB);
    const pd = project(rw.x - rw.width / 2, terrain.height(rw.x, zB) * HEIGHT_SCALE + 1, zB);
    if (pa.y > horizonY - 40) {
      const rg = ctx.createLinearGradient(0, pc.y, 0, pb.y);
      rg.addColorStop(0, '#4a5258');
      rg.addColorStop(1, '#323a40');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); ctx.lineTo(pc.x, pc.y); ctx.lineTo(pd.x, pd.y);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(249,233,165,0.92)';
      const dashes = 10;
      for (let k = 0; k < dashes; k++) {
        const f0 = k / dashes, f1 = f0 + 0.32 / dashes;
        const z0 = zA + (zB - zA) * f0, z1 = zA + (zB - zA) * f1;
        const m0 = project(rw.x, terrain.height(rw.x, z0) * HEIGHT_SCALE + 1, z0);
        const m1 = project(rw.x, terrain.height(rw.x, z1) * HEIGHT_SCALE + 1, z1);
        const w0 = Math.max(1, pb.x - pa.x);
        ctx.fillRect(m0.x - w0 * 0.018, m0.y, w0 * 0.036, Math.max(1, m1.y - m0.y));
      }
    }
  }
}

function drawScenery(ctx, terrain, cam, project, width, height, time) {
  const objects = [];
  for (let i = 0; i < 10; i++) {
    const hsh = hash32(i * 73856093 + 19349663);
    const x = (hsh / 4294967296 - 0.5) * 2400;
    const z = 400 + (hash32(i * 19349663 + 83492791) / 4294967296) * 2800;
    objects.push({ type: 'windmill', x, y: terrain.height(x, z), z, phase: hsh / 4294967296 * Math.PI * 2 });
  }
  for (let i = 0; i < 30; i++) {
    const hsh = hash32(i * 83492791 + 73856093);
    const x = (hsh / 4294967296 - 0.5) * 2000;
    const z = 220 + (hash32(i * 73856093 + 19349663) / 4294967296) * 3300;
    objects.push({ type: 'tree', x, y: terrain.height(x, z), z, variant: Math.floor(hsh / 4294967296 * 3) });
  }
  for (let i = 0; i < 5; i++) {
    const hsh = hash32(i * 19349663 + 83492791);
    const x = (hsh / 4294967296 - 0.5) * 700;
    const z = 1200 + (hash32(i * 83492791 + 73856093) / 4294967296) * 900;
    objects.push({ type: 'building', x, y: terrain.height(x, z), z, variant: Math.floor(hsh / 4294967296 * 2) });
  }
  objects.sort((a, b) => b.z - a.z);
  for (const obj of objects) {
    const proj = project(obj.x, obj.y * HEIGHT_SCALE, obj.z);
    if (!proj.visible || proj.y > height + 40 || proj.y < -40) continue;
    const lit = 0.9;
    const haze = Math.pow(Math.min(1, proj.dz / Z_FAR), 1.5);
    ctx.save();
    ctx.translate(proj.x, proj.y);
    const s = Math.min(proj.s, 3);
    ctx.scale(s, s);
    try {
      if (obj.type === 'windmill') drawWindmill(ctx, obj, time, haze);
      else if (obj.type === 'tree') drawTree(ctx, obj, haze);
      else if (obj.type === 'building') drawBuilding(ctx, obj, haze);
    } catch (e) { /* skip object */ }
    ctx.restore();
  }
}

function drawWindmill(ctx, obj, time, haze) {
  const col = (base) => shadeFace(base[0], base[1], base[2], 0.85, haze);
  ctx.fillStyle = col([210, 205, 195]);
  ctx.beginPath();
  ctx.moveTo(-5, 0); ctx.lineTo(5, 0); ctx.lineTo(1.6, -78); ctx.lineTo(-1.6, -78);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = col([150, 145, 135]);
  ctx.beginPath();
  ctx.moveTo(-5, 0); ctx.lineTo(-2, 0); ctx.lineTo(-0.8, -78); ctx.lineTo(-1.6, -78);
  ctx.closePath(); ctx.fill();
  ctx.save();
  ctx.translate(0, -78);
  const blade = shadeFace([235, 235, 230], 1, haze);
  ctx.fillStyle = blade;
  ctx.strokeStyle = 'rgba(60,60,60,0.6)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 3; i++) {
    const a = time * 2.6 + obj.phase + i * Math.PI * 2 / 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * 6, Math.sin(a) * 6);
    ctx.lineTo(Math.cos(a + 0.22) * 44, Math.sin(a + 0.22) * 44);
    ctx.lineTo(Math.cos(a + 0.34) * 40, Math.sin(a + 0.34) * 40);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
  }
  ctx.fillStyle = col([120, 120, 118]);
  ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawTree(ctx, obj, haze) {
  const v = (obj.variant || 0) % 3;
  const trunk = shadeFace([96, 66, 40], 0.8, haze);
  ctx.fillStyle = trunk;
  ctx.fillRect(-2.4, -9, 4.8, 9);
  const darkL = [[22, 58, 18], [26, 66, 20], [30, 76, 24]][v];
  const lightL = [[52, 104, 38], [60, 116, 44], [70, 128, 52]][v];
  for (let layer = 0; layer < 3; layer++) {
    const ly = -9 - (h - 9) * (layer / 3);
    const lw = (13 + v * 3) * (1 - layer * 0.24);
    const lh = (h - 9) / 3 + 4;
    const gl = ctx.createLinearGradient(-lw, 0, lw, 0);
    gl.addColorStop(0, shadeFace(darkL[0], darkL[1], darkL[2], 0.75, haze));
    gl.addColorStop(0.5, shadeFace(lightL[0], lightL[1], lightL[2], 1.0, haze));
    gl.addColorStop(1, shadeFace(darkL[0], darkL[1], darkL[2], 0.6, haze));
    ctx.fillStyle = gl;
    ctx.beginPath();
    ctx.moveTo(0, ly - lh);
    ctx.lineTo(-lw, ly);
    ctx.lineTo(lw, ly);
    ctx.closePath();
    ctx.fill();
  }
  var h = 25 + (obj.variant || 0) * 8;
}

function drawBuilding(ctx, obj, haze) {
  const variant = (typeof obj.variant === 'number' && isFinite(obj.variant)) ? obj.variant : 0;
  const h = 32 + variant * 16;
  const w = 24 + variant * 9;
  const gl = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
  gl.addColorStop(0, shadeFace([232, 218, 192], 0.8, haze));
  gl.addColorStop(1, shadeFace([168, 148, 120], 1.0, haze));
  ctx.fillStyle = gl;
  ctx.fillRect(-w / 2, -h, w, h);
  ctx.fillStyle = shadeFace([140, 92, 60], 0.9, haze);
  ctx.beginPath();
  ctx.moveTo(-w / 2 - 2, -h); ctx.lineTo(w / 2 + 2, -h);
  ctx.lineTo(w / 2 - 2, -h - 8); ctx.lineTo(-w / 2 + 2, -h - 8);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = shadeFace([70, 90, 110], 0.9, haze);
  for (let wy = -h + 8; wy < -9; wy += 11) {
    ctx.fillRect(-w / 2 + 6, wy, 5, 4);
    ctx.fillRect(w / 2 - 11, wy, 5, 4);
  }
}

function drawRings(ctx, state, project, width, height) {
  for (const ring of state.rings || []) {
    if (ring.hit || ring.z < state.plane.z - 70 || ring.z > state.plane.z + 3000) continue;
    const proj = project(ring.x, ring.y * HEIGHT_SCALE * 0.35 + 30, ring.z);
    if (!proj.visible) continue;
    const radius = ring.radius * proj.s * 0.55;
    if (radius < 2) continue;
    const lw = Math.max(2, 5 * proj.s);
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
    ctx.fillStyle = '#fff1a9';
    ctx.font = `${Math.max(9, 14 * proj.s)}px monospace`;
    ctx.textAlign = 'center';
    ctx.fillText('GATE', proj.x, proj.y - radius - 8);
  }
}

function drawSmoke(ctx, state, project, width, height) {
  for (const puff of state.smoke || []) {
    const proj = project(puff.x, puff.y * HEIGHT_SCALE * 0.35 + 20, puff.z);
    if (!proj.visible) continue;
    const life = puff.life || 0;
    const alpha = Math.max(0, Math.min(0.4, life * 0.35));
    ctx.fillStyle = `rgba(226,226,226,${alpha})`;
    ctx.beginPath();
    ctx.arc(proj.x, proj.y, Math.max(2, 7 * proj.s), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawClouds(ctx, width, height, time, altitude) {
  const cloudVisibility = 1 - (altitude / 400) * 0.4;
  const horizon = height * HORIZON_RATIO;
  for (let i = 0; i < 14; i++) {
    const hsh = hash32(i * 91138233 + 42);
    const drift = time * (6 + (hsh % 7));
    const sx = ((hsh % 997) / 997 * width * 1.4 - drift) % (width * 1.4);
    const sy = horizon - height * (0.08 + ((hsh >> 4) % 100) / 100 * 0.3);
    const size = 14 + ((hsh >> 8) % 30);
    drawCloudBlob(ctx, ((sx % (width * 1.4)) + width * 1.4) % (width * 1.4) - width * 0.2, sy, size * cloudVisibility);
  }
}

function drawCloudBlob(ctx, x, y, size) {
  if (size <= 2) return;
  const gl = ctx.createRadialGradient(x, y - size * 0.2, size * 0.2, x, y, size);
  gl.addColorStop(0, 'rgba(255,238,220,0.92)');
  gl.addColorStop(1, 'rgba(255,210,190,0)');
  ctx.fillStyle = gl;
  ctx.beginPath();
  for (const [dx, dy, r] of [[-0.7, 0, 0.55], [0, -0.25, 0.7], [0.7, 0.05, 0.5], [0.2, 0.2, 0.45]]) {
    ctx.ellipse(x + dx * size, y + dy * size, r * size, r * size * 0.7, 0, 0, Math.PI * 2);
  }
  ctx.fill();
}

function drawJet(ctx, state, width, height) {
  const plane = state.plane || {};
  const centerX = width / 2;
  const centerY = height * 0.76 + (plane.touchdown || 0) * 10;
  const roll = plane.roll || 0;
  const throttle = plane.throttle || 0;
  const time = state.time || 0;
  const S = 1.9;

  if (typeof drawJet.currentRoll === 'undefined') drawJet.currentRoll = 0;
  drawJet.currentRoll += (roll * 0.6 - drawJet.currentRoll) * 0.15;

  ctx.save();
  ctx.translate(centerX, centerY);
  ctx.rotate(drawJet.currentRoll);
  ctx.scale(S, S);

  // drop shadow
  ctx.globalAlpha = 0.18;
  ctx.fillStyle = '#1a1208';
  ctx.beginPath();
  ctx.ellipse(0, 40, 70, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  // exhaust flame
  const fl = 16 + throttle * 34 + Math.sin(time * 30) * 4;
  const fg = ctx.createLinearGradient(0, 24, 0, 24 + fl);
  fg.addColorStop(0, 'rgba(210,240,255,0.95)');
  fg.addColorStop(0.3, `rgba(120,190,255,${0.55 + throttle * 0.3})`);
  fg.addColorStop(1, 'rgba(80,110,255,0)');
  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.moveTo(-8, 24); ctx.lineTo(8, 24); ctx.lineTo(0, 24 + fl);
  ctx.closePath(); ctx.fill();

  // engine nacelles under wings
  ctx.fillStyle = '#5e7288';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(side * 30, 14, 7, 5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // wings with light gradient
  const wl = ctx.createLinearGradient(-62, 2, -50, 20);
  wl.addColorStop(0, '#7e95ab'); wl.addColorStop(0.55, '#556d84'); wl.addColorStop(1, '#3c5166');
  ctx.fillStyle = wl;
  ctx.strokeStyle = 'rgba(40,58,80,0.7)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-62, 9); ctx.lineTo(-6, 2); ctx.lineTo(-4, 13); ctx.lineTo(-52, 19);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  const wr = ctx.createLinearGradient(62, 2, 50, 20);
  wr.addColorStop(0, '#667e95'); wr.addColorStop(0.5, '#4c637a'); wr.addColorStop(1, '#394f63');
  ctx.fillStyle = wr;
  ctx.beginPath();
  ctx.moveTo(62, 9); ctx.lineTo(6, 2); ctx.lineTo(4, 13); ctx.lineTo(52, 19);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ff5d5d';
  ctx.beginPath(); ctx.arc(-61, 10, 2.6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#65ff8f';
  ctx.beginPath(); ctx.arc(61, 10, 2.6, 0, Math.PI * 2); ctx.fill();

  // tail
  ctx.fillStyle = '#48607a';
  ctx.strokeStyle = 'rgba(24,36,52,0.8)';
  ctx.beginPath(); ctx.moveTo(-4, -20); ctx.lineTo(-18, 2); ctx.lineTo(-2, 6); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(4, -20); ctx.lineTo(18, 2); ctx.lineTo(2, 6); ctx.closePath(); ctx.fill(); ctx.stroke();

  // fuselage with 3-tone shading
  const body = ctx.createLinearGradient(-15, -8, 15, 12);
  body.addColorStop(0, '#647a90');
  body.addColorStop(0.2, '#a9bccb');
  body.addColorStop(0.45, '#cfdbe6');
  body.addColorStop(0.75, '#93a7b8');
  body.addColorStop(1, '#586e84');
  ctx.fillStyle = body;
  ctx.strokeStyle = 'rgba(40,58,80,0.85)';
  ctx.beginPath();
  ctx.moveTo(0, -38);
  ctx.bezierCurveTo(12, -24, 14, 4, 9, 24);
  ctx.lineTo(-9, 24);
  ctx.bezierCurveTo(-14, 4, -12, -24, 0, -38);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  // belly shading
  ctx.fillStyle = 'rgba(96,116,138,0.5)';
  ctx.beginPath();
  ctx.ellipse(0, 16, 8.5, 8, 0, 0, Math.PI);
  ctx.fill();

  // canopy
  const cp = ctx.createLinearGradient(0, -30, 0, -6);
  cp.addColorStop(0, 'rgba(150,225,240,0.96)');
  cp.addColorStop(1, 'rgba(66,138,170,0.92)');
  ctx.fillStyle = cp;
  ctx.beginPath();
  ctx.ellipse(0, -19, 3.6, 8.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.beginPath();
  ctx.ellipse(-1.2, -22.5, 1.1, 2.6, -0.3, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = `rgba(255,214,120,${0.35 + throttle * 0.4})`;
  ctx.beginPath(); ctx.ellipse(0, 24, 8, 4, 0, 0, Math.PI * 2); ctx.fill();

  ctx.restore();
}

function drawExplosion(ctx, state, width, height) {
  const explosion = state.explosion || {};
  const plane = state.plane || {};
  const progress = clamp((explosion.age || 0) / (explosion.duration || 2), 0, 1);
  const cx = width / 2, cy = height * 0.76;
  const radius = 30 + progress * 120;
  const gl = ctx.createRadialGradient(cx, cy, 4, cx, cy, radius);
  gl.addColorStop(0, `rgba(255,240,180,${0.9 * (1 - progress)})`);
  gl.addColorStop(0.4, `rgba(255,140,50,${0.7 * (1 - progress)})`);
  gl.addColorStop(1, 'rgba(120,40,20,0)');
  ctx.fillStyle = gl;
  ctx.beginPath(); ctx.arc(cx, cy, radius, 0, Math.PI * 2); ctx.fill();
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