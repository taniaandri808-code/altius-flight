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
    const life = puff.life || 0;
    const baseAlpha = clamp(life * 0.35, 0, 0.35);
    const size = (8 + (1 - life) * 20) * point.scale;

    const gradient = ctx.createRadialGradient(point.x, point.y, 0, point.x, point.y, size);
    gradient.addColorStop(0, `rgba(220, 230, 235, ${baseAlpha})`);
    gradient.addColorStop(0.5, `rgba(190, 210, 220, ${baseAlpha * 0.6})`);
    gradient.addColorStop(1, `rgba(160, 190, 205, 0)`);
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(point.x, point.y, size, 0, Math.PI * 2);
    ctx.fill();

    if (life > 0.5) {
      ctx.fillStyle = `rgba(240, 245, 250, ${baseAlpha * 0.3})`;
      ctx.beginPath();
      ctx.arc(point.x + size * 0.15, point.y - size * 0.1, size * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawJet(ctx, state, width, height) {
  const plane = state.plane || {};
  const centerX = width / 2;
  const centerY = height * 0.72 + (plane.touchdown || 0) * 10;
  const roll = plane.roll || 0;
  const throttle = plane.throttle || 0;
  const damage = state.damage || 0;
  const time = state.time || 0;

  const targetRoll = roll * 0.22;
  if (typeof drawJet.currentRoll === 'undefined') drawJet.currentRoll = 0;
  drawJet.currentRoll += (targetRoll - drawJet.currentRoll) * 0.18;

  const shadowEllipseWidth = 40 + Math.abs(roll) * 25;
  const shadowEllipseHeight = 8 + Math.abs(roll) * 4;
  const shadowAlpha = 0.08 + Math.abs(roll) * 0.06;
  ctx.save();
  ctx.translate(centerX, centerY + 2);
  ctx.rotate(drawJet.currentRoll);
  ctx.globalAlpha = shadowAlpha;
  ctx.fillStyle = '#081820';
  ctx.beginPath();
  ctx.ellipse(0, 18 + Math.abs(roll) * 6, shadowEllipseWidth, shadowEllipseHeight, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(centerX, centerY);
  ctx.rotate(drawJet.currentRoll);

  const exhaustGlowRadius = 6 + throttle * 14 + Math.sin(time * 25) * 2;
  const exhaustGradient = ctx.createRadialGradient(0, 40, 2, 0, 40, exhaustGlowRadius);
  exhaustGradient.addColorStop(0, `rgba(255, 255, 220, ${0.9 * throttle})`);
  exhaustGradient.addColorStop(0.2, `rgba(255, 200, 80, ${0.7 * throttle})`);
  exhaustGradient.addColorStop(0.5, `rgba(255, 140, 40, ${0.5 * throttle})`);
  exhaustGradient.addColorStop(1, 'rgba(255, 100, 20, 0)');
  ctx.fillStyle = exhaustGradient;
  ctx.beginPath();
  ctx.ellipse(0, 40, exhaustGlowRadius * 0.7, exhaustGlowRadius, 0, 0, Math.PI * 2);
  ctx.fill();

  const afterburner = throttle > 0.85;
  if (afterburner) {
    const abRadius = 4 + throttle * 18 + Math.sin(time * 40) * 4;
    const abGradient = ctx.createRadialGradient(0, 44, 1, 0, 44, abRadius);
    abGradient.addColorStop(0, 'rgba(255, 255, 240, 1)');
    abGradient.addColorStop(0.3, 'rgba(255, 180, 40, 0.8)');
    abGradient.addColorStop(0.6, 'rgba(255, 80, 10, 0.4)');
    abGradient.addColorStop(1, 'rgba(255, 40, 0, 0)');
    ctx.fillStyle = abGradient;
    ctx.beginPath();
    ctx.ellipse(0, 44, abRadius * 0.6, abRadius, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.shadowColor = '#52d9ef';
  ctx.shadowBlur = 12;

  const bodyGradient = ctx.createLinearGradient(-50, 0, 50, 0);
  bodyGradient.addColorStop(0, '#c8e0e8');
  bodyGradient.addColorStop(0.3, '#dceef1');
  bodyGradient.addColorStop(0.5, '#e8f4f7');
  bodyGradient.addColorStop(0.7, '#dceef1');
  bodyGradient.addColorStop(1, '#c8e0e8');
  ctx.fillStyle = bodyGradient;
  ctx.strokeStyle = '#0d2838';
  ctx.lineWidth = 2;

  ctx.beginPath();
  ctx.moveTo(0, -70);
  ctx.bezierCurveTo(16, -20, 60, 24, 16, 22);
  ctx.lineTo(0, 62);
  ctx.lineTo(-16, 22);
  ctx.bezierCurveTo(-60, 24, -16, -20, 0, -70);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  const wingGradient = ctx.createLinearGradient(-58, 0, 58, 0);
  wingGradient.addColorStop(0, '#b0d0d8');
  wingGradient.addColorStop(0.5, '#d0e8f0');
  wingGradient.addColorStop(1, '#b0d0d8');
  ctx.fillStyle = wingGradient;
  ctx.beginPath();
  ctx.moveTo(16, 22);
  ctx.lineTo(58, 38);
  ctx.lineTo(12, 20);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-16, 22);
  ctx.lineTo(-58, 38);
  ctx.lineTo(-12, 20);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#e0f0f8';
  ctx.beginPath();
  ctx.ellipse(0, -48, 14, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#80c0d0';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = 'rgba(30, 60, 80, 0.7)';
  ctx.beginPath();
  ctx.ellipse(0, -50, 10, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ff9f43';
  ctx.beginPath();
  ctx.arc(0, 38, 6 + throttle * 6, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  if (damage > 0) {
    const damageAlpha = Math.min(1, damage / 80);
    ctx.strokeStyle = `rgba(255, 92, 98, ${0.5 + damageAlpha * 0.5})`;
    ctx.lineWidth = 2 + damageAlpha * 2;
    ctx.beginPath();
    ctx.arc(centerX, centerY, 73 + damageAlpha * 10, 0, Math.PI * 2);
    ctx.stroke();

    if (damage > 40) {
      ctx.strokeStyle = `rgba(255, 92, 98, ${0.3 * damageAlpha})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(centerX, centerY, 90 + damageAlpha * 15, 0, Math.PI * 2);
      ctx.stroke();
    }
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
