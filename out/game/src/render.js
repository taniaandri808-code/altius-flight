import { drawTerrain } from './terrain.js';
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
    drawSky(context, width, height, state.time || 0, state.plane?.y || 100);
    drawTerrain(context, terrain, { x: state.plane?.x || 0, z: (state.plane?.z || 0) - 120 }, width, height);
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

function project(x, y, z, plane, width, height) {
  const relativeZ = z - plane.z;
  const depth = clamp(relativeZ / 2600, 0.06, 1);
  const scale = 1 / (0.22 + depth * 1.45);
  return {
    x: width / 2 + (x - plane.x) * scale * 0.65,
    y: height * 0.48 + (height * 0.4 - y * 1.6) * scale,
    scale,
  };
}

function drawRings(ctx, state, width, height) {
  for (const ring of state.rings || []) {
    if (ring.hit || ring.z < state.plane.z - 70 || ring.z > state.plane.z + 2800) continue;
    const point = project(ring.x, ring.y, ring.z, state.plane, width, height);
    const radius = ring.radius * point.scale * 0.65;
    ctx.strokeStyle = '#f6d66a';
    ctx.lineWidth = Math.max(2, 7 * point.scale);
    ctx.shadowColor = '#ffbc3e';
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.ellipse(point.x, point.y, radius, radius * 0.7, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#fff1a9';
    ctx.font = `${Math.max(10, 16 * point.scale)}px monospace`;
    ctx.textAlign = 'center';
    ctx.fillText('GATE', point.x, point.y - radius - 8);
  }
}

function drawSmoke(ctx, state, width, height) {
  for (const puff of state.smoke || []) {
    const point = project(puff.x, puff.y, puff.z, state.plane, width, height);
    ctx.fillStyle = `rgba(210, 220, 220, ${clamp((puff.life || 0) * 0.34, 0, 0.34)})`;
    ctx.beginPath();
    ctx.arc(point.x, point.y, (10 + (1 - puff.life) * 18) * point.scale, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawJet(ctx, state, width, height) {
  const plane = state.plane || {};
  const centerX = width / 2;
  const centerY = height * 0.72 + (plane.touchdown || 0) * 10;
  ctx.save();
  ctx.translate(centerX, centerY);
  ctx.rotate((plane.roll || 0) * 0.22);
  ctx.shadowColor = '#52d9ef';
  ctx.shadowBlur = 16;
  ctx.fillStyle = '#dceef1';
  ctx.strokeStyle = '#102938';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -62);
  ctx.lineTo(13, -14);
  ctx.lineTo(62, 28);
  ctx.lineTo(15, 22);
  ctx.lineTo(0, 58);
  ctx.lineTo(-15, 22);
  ctx.lineTo(-62, 28);
  ctx.lineTo(-13, -14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#46bfd6';
  ctx.beginPath();
  ctx.moveTo(0, -50);
  ctx.lineTo(9, 7);
  ctx.lineTo(0, 38);
  ctx.lineTo(-9, 7);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ff9f43';
  ctx.beginPath();
  ctx.arc(0, 38, 8 + (plane.throttle || 0) * 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  if ((state.damage || 0) > 0) {
    ctx.strokeStyle = '#ff5c62';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(centerX, centerY, 73, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawExplosion(ctx, state, width, height) {
  const explosion = state.explosion || {};
  const progress = clamp((explosion.age || 0) / (explosion.duration || 2), 0, 1);
  const radius = 38 + (1 - progress) * 120;
  const centerX = width / 2;
  const centerY = height * 0.72;
  const gradient = ctx.createRadialGradient(centerX, centerY, 4, centerX, centerY, radius);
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
  ctx.fillStyle = 'rgba(3, 13, 24, .88)';
  ctx.fillRect(panelX, panelY, panelWidth, panelHeight);
  ctx.strokeStyle = 'rgba(95, 222, 230, .75)';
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

function clamp(value, minimum, maximum) {
  return Math.max(minimum, Math.min(maximum, value));
}
