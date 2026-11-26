const INK = '#dff8ff';
const MUTED = '#7ac6d1';
const PANEL = 'rgba(3, 17, 28, 0.78)';
const PANEL_BORDER = 'rgba(84, 183, 194, 0.4)';
const PANEL_GLASS = 'rgba(20, 40, 50, 0.55)';
const CYAN = '#54d7c2';
const GOLD = '#f4d35e';

export function drawHud(ctx, state, width, height, missionText = '') {
  const plane = state.plane || {};
  const speed = plane.airspeed ?? plane.vz ?? 0;
  const heading = normalizeHeading(plane.heading ?? plane.yaw ?? 0);
  const throttle = clamp(plane.throttle ?? state.throttle ?? 0.62, 0, 1);
  const fuel = clamp((state.fuel ?? 100) / 100, 0, 1);
  const damage = clamp((state.damage ?? 0) / 100, 0, 1);

  ctx.save();
  ctx.textBaseline = 'middle';
  ctx.font = '700 13px monospace';
  ctx.shadowColor = '#39dce9';
  ctx.shadowBlur = 8;

  drawGlassPanel(ctx, 16, 16, 180, 120, () => {
    drawReadout(ctx, 'ALTITUDE', `${Math.max(0, Math.round(plane.y ?? 0))} FT`, 10, 22, 160);
    drawReadout(ctx, 'SPEED', `${Math.round(speed)} KTS`, 10, 62, 160);
    drawReadout(ctx, 'HEADING', `${String(Math.round(heading)).padStart(3, '0')}°`, 10, 102, 160);
  });

  drawGlassPanel(ctx, width / 2 - 150, 16, 300, 40, () => {
    drawCompassTape(ctx, heading, 150, 20, 280);
  });

  drawGlassPanel(ctx, width - 196, 16, 180, 120, () => {
    drawVerticalBar(ctx, 'THROTTLE', throttle, 10, 22, 160, CYAN, '#1a5a58');
    drawVerticalBar(ctx, 'FUEL', fuel, 10, 62, 160, GOLD, '#5a4a18');
    const dmgColor = damage > 0.65 ? '#ff5c62' : '#f28b54';
    const dmgBg = damage > 0.65 ? '#5a1a1a' : '#5a3a18';
    drawVerticalBar(ctx, 'DAMAGE', damage, 10, 102, 160, dmgColor, dmgBg);
  });

  drawGlassPanel(ctx, 16, height - 110, 240, 90, () => {
    drawMissionPanel(ctx, state, 10, 10, 220);
  });

  drawGlassPanel(ctx, width - 216, height - 210, 200, 190, () => {
    drawMinimap(ctx, state, width, height, 10, 10, 180, 170);
  });

  drawTargetArrow(ctx, state, width, height);
  drawGateCounter(ctx, state, width, height);

  ctx.fillStyle = '#f5e6af';
  ctx.font = '700 15px monospace';
  ctx.textAlign = 'center';
  ctx.shadowBlur = 0;
  ctx.fillText(missionText || state.message || 'FLIGHT OPERATIONS', width / 2, height - 32);
  ctx.font = '700 13px monospace';
  ctx.fillStyle = INK;
  ctx.textAlign = 'left';
  ctx.fillText(`SCORE ${String(state.score ?? 0).padStart(6, '0')}`, 16, height - 32);
  ctx.textAlign = 'right';
  ctx.fillText(`BEST ${String(state.bestScore ?? state.best ?? 0).padStart(6, '0')}  //  LVL ${state.level ?? 1}`, width - 16, height - 32);
  ctx.restore();
}

function drawGlassPanel(ctx, x, y, w, h, drawContent) {
  ctx.save();
  ctx.beginPath();
  const radius = 8;
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
  ctx.clip();

  const glassGradient = ctx.createLinearGradient(x, y, x, y + h);
  glassGradient.addColorStop(0, 'rgba(30, 55, 65, 0.7)');
  glassGradient.addColorStop(0.3, 'rgba(15, 35, 45, 0.55)');
  glassGradient.addColorStop(0.7, 'rgba(10, 25, 35, 0.5)');
  glassGradient.addColorStop(1, 'rgba(15, 35, 45, 0.65)');
  ctx.fillStyle = glassGradient;
  ctx.fillRect(x, y, w, h);

  const borderGradient = ctx.createLinearGradient(x, y, x + w, y);
  borderGradient.addColorStop(0, 'rgba(84, 183, 194, 0.6)');
  borderGradient.addColorStop(0.5, 'rgba(84, 183, 194, 0.2)');
  borderGradient.addColorStop(1, 'rgba(84, 183, 194, 0.6)');
  ctx.strokeStyle = borderGradient;
  ctx.lineWidth = 1;
  ctx.stroke();

  const highlight = ctx.createLinearGradient(x, y, x, y + h * 0.15);
  highlight.addColorStop(0, 'rgba(255, 255, 255, 0.08)');
  highlight.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = highlight;
  ctx.fillRect(x + 1, y + 1, w - 2, h * 0.15);

  ctx.translate(x, y);
  drawContent();
  ctx.restore();
}

function drawReadout(ctx, label, value, x, y, width) {
  ctx.fillStyle = MUTED;
  ctx.textAlign = 'left';
  ctx.fillText(label, x, y - 5);
  ctx.fillStyle = INK;
  ctx.fillText(value, x, y + 11);

  const accentX = x + width - 4;
  const accentGradient = ctx.createLinearGradient(accentX, y - 14, accentX, y + 18);
  accentGradient.addColorStop(0, 'rgba(84, 183, 194, 0.4)');
  accentGradient.addColorStop(1, 'rgba(84, 183, 194, 0)');
  ctx.fillStyle = accentGradient;
  ctx.fillRect(accentX, y - 14, 3, 32);
}

function drawCompassTape(ctx, heading, cx, cy, width) {
  ctx.save();
  ctx.translate(cx, cy);

  const tickSpacing = 24;
  const visibleTicks = Math.floor(width / tickSpacing) + 2;
  const centerBearing = Math.round(heading / 15) * 15;

  ctx.strokeStyle = 'rgba(84, 183, 194, 0.5)';
  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  ctx.font = '700 11px monospace';

  for (let offset = -visibleTicks; offset <= visibleTicks; offset++) {
    const bearing = normalizeHeading(centerBearing + offset * 15);
    const tickX = (bearingDifference(bearing, heading) / 15) * tickSpacing;

    if (tickX < -width / 2 - 10 || tickX > width / 2 + 10) continue;

    const major = bearing % 45 === 0;
    const minor = bearing % 15 === 0 && !major;

    ctx.beginPath();
    ctx.moveTo(tickX, major ? 2 : minor ? 6 : 10);
    ctx.lineTo(tickX, 18);
    ctx.stroke();

    if (major) {
      ctx.fillStyle = GOLD;
      ctx.fillText(compassLabel(bearing), tickX, 30);
      ctx.fillStyle = INK;
    } else if (minor) {
      ctx.fillStyle = MUTED;
      ctx.font = '500 9px monospace';
      ctx.fillText(String(bearing).padStart(3, '0'), tickX, 30);
      ctx.font = '700 11px monospace';
      ctx.fillStyle = INK;
    }
  }

  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, 18);
  ctx.stroke();

  const lubberGradient = ctx.createLinearGradient(-8, 0, 8, 0);
  lubberGradient.addColorStop(0, GOLD);
  lubberGradient.addColorStop(0.5, '#ffe8a3');
  lubberGradient.addColorStop(1, GOLD);
  ctx.fillStyle = lubberGradient;
  ctx.beginPath();
  ctx.moveTo(0, -2);
  ctx.lineTo(-6, 6);
  ctx.lineTo(6, 6);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

function drawVerticalBar(ctx, label, amount, x, y, width, color, bgColor) {
  ctx.fillStyle = MUTED;
  ctx.textAlign = 'left';
  ctx.fillText(label, x, y);

  const barX = x;
  const barY = y + 10;
  const barWidth = 14;
  const barHeight = 28;

  const bgGradient = ctx.createLinearGradient(barX, barY, barX, barY + barHeight);
  bgGradient.addColorStop(0, 'rgba(20, 40, 50, 0.7)');
  bgGradient.addColorStop(1, 'rgba(10, 20, 30, 0.5)');
  ctx.fillStyle = bgGradient;
  ctx.fillRect(barX, barY, barWidth, barHeight);

  ctx.strokeStyle = 'rgba(84, 183, 194, 0.3)';
  ctx.lineWidth = 1;
  ctx.strokeRect(barX + 0.5, barY + 0.5, barWidth - 1, barHeight - 1);

  const fillHeight = (barHeight - 4) * amount;
  if (fillHeight > 0) {
    const fillGradient = ctx.createLinearGradient(barX + 2, barY + barHeight - fillHeight, barX + 2 + barWidth - 4, barY + barHeight);
    fillGradient.addColorStop(0, color);
    fillGradient.addColorStop(0.5, lightenColor(color, 0.2));
    fillGradient.addColorStop(1, color);
    ctx.fillStyle = fillGradient;
    ctx.fillRect(barX + 2, barY + barHeight - fillHeight - 2, barWidth - 4, fillHeight);

    if (amount > 0.3) {
      ctx.fillStyle = `rgba(255, 255, 255, ${0.15 * amount})`;
      ctx.fillRect(barX + 2, barY + barHeight - fillHeight - 2, barWidth - 4, Math.max(1, fillHeight * 0.35));
    }
  }

  const tickCount = 5;
  ctx.strokeStyle = 'rgba(84, 183, 194, 0.2)';
  ctx.lineWidth = 1;
  for (let i = 1; i < tickCount; i++) {
    const tickY = barY + 2 + (barHeight - 4) * (i / tickCount);
    ctx.beginPath();
    ctx.moveTo(barX + 2, tickY);
    ctx.lineTo(barX + barWidth - 2, tickY);
    ctx.stroke();
  }
}

function drawMissionPanel(ctx, state, x, y, width) {
  const plane = state.plane || {};
  const mission = state.missionType || 'ring-run';

  ctx.fillStyle = MUTED;
  ctx.font = '700 11px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('MISSION', x, y);
  ctx.fillStyle = GOLD;
  ctx.font = '700 13px monospace';
  ctx.fillText(mission === 'rings' ? 'RING RUN' : mission === 'runway' ? 'LANDING' : 'FREE FLIGHT', x, y + 20);

  const target = state.missionTarget;
  if (target) {
    const dx = target.x - (plane.x ?? 0);
    const dz = target.z - (plane.z ?? 0);
    const dist = Math.hypot(dx, dz);
    const relative = normalizeSignedAngle(Math.atan2(dx, Math.max(1, dz)) * 180 / Math.PI - (plane.heading ?? 0));

    ctx.fillStyle = MUTED;
    ctx.font = '700 11px monospace';
    ctx.fillText('TARGET', x, y + 42);
    ctx.fillStyle = INK;
    ctx.font = '700 13px monospace';
    ctx.fillText(`${Math.round(dist)}M  ${relative > 0 ? 'R' : 'L'}${Math.abs(Math.round(relative))}°`, x, y + 58);
  }
}

function drawMinimap(ctx, state, width, height, x, y, mapW, mapH) {
  const plane = state.plane || {};
  const rings = state.rings || [];

  const centerX = x + mapW / 2;
  const centerY = y + mapH / 2;
  const radarRadius = Math.min(mapW, mapH) / 2 - 6;

  ctx.strokeStyle = 'rgba(84, 183, 194, 0.5)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(centerX, centerY, radarRadius, 0, Math.PI * 2);
  ctx.stroke();

  const heading = plane.heading ?? 0;
  const compassR = radarRadius * 0.9;
  for (let b = 0; b < 360; b += 45) {
    const angle = (b - heading) * Math.PI / 180;
    const lx = centerX + Math.sin(angle) * compassR;
    const ly = centerY - Math.cos(angle) * compassR;
    ctx.strokeStyle = 'rgba(84, 183, 194, 0.2)';
    ctx.beginPath();
    ctx.moveTo(centerX, centerY);
    ctx.lineTo(lx, ly);
    ctx.stroke();
  }

  const runway = { x: 0, z: 1420 };
  const maxRange = 3000;
  const scale = radarRadius / maxRange;

  const rx = centerX + (runway.x - (plane.x ?? 0)) * scale;
  const ry = centerY - (runway.z - (plane.z ?? 0)) * scale;
  if (Math.hypot(rx - centerX, ry - centerY) <= radarRadius) {
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.rect(rx - 3, ry - 10, 6, 20);
    ctx.fill();
  }

  for (const ring of rings) {
    if (ring.hit) continue;
    const rgx = centerX + (ring.x - (plane.x ?? 0)) * scale;
    const rgy = centerY - (ring.z - (plane.z ?? 0)) * scale;
    if (Math.hypot(rgx - centerX, rgy - centerY) <= radarRadius) {
      ctx.fillStyle = '#f6d66a';
      ctx.shadowColor = '#ffbc3e';
      ctx.shadowBlur = 6;
      ctx.beginPath();
      ctx.arc(rgx, rgy, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }
  }

  ctx.fillStyle = '#54d7c2';
  ctx.shadowColor = '#54d7c2';
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.moveTo(centerX, centerY - 6);
  ctx.lineTo(centerX - 4, centerY + 2);
  ctx.lineTo(centerX + 4, centerY + 2);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;

  ctx.fillStyle = MUTED;
  ctx.font = '500 9px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('RADAR', centerX, y + mapH - 8);
}

function drawGateCounter(ctx, state, width, height) {
  const rings = state.rings || [];
  const passed = rings.filter(r => r.hit).length;
  const total = rings.length;
  if (total === 0) return;

  const x = width / 2;
  const y = height - 60;

  ctx.fillStyle = GOLD;
  ctx.font = '700 18px monospace';
  ctx.textAlign = 'center';
  ctx.shadowColor = '#ffbc3e';
  ctx.shadowBlur = 10;
  ctx.fillText(`GATE ${passed + 1}/${total}`, x, y);
  ctx.shadowBlur = 0;
}

function drawTargetArrow(ctx, state, width, height) {
  const target = state.missionTarget;
  if (!target || !state.plane) return;
  const dx = target.x - (state.plane.x ?? 0);
  const dz = target.z - (state.plane.z ?? 0);
  const relative = normalizeSignedAngle(Math.atan2(dx, Math.max(1, dz)) * 180 / Math.PI - (state.plane.heading ?? 0));
  const x = width / 2 + clamp(relative * 2.1, -width * 0.36, width * 0.36);
  const y = height * 0.64;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(relative * Math.PI / 180);

  const arrowGradient = ctx.createLinearGradient(-12, -11, 22, 11);
  arrowGradient.addColorStop(0, GOLD);
  arrowGradient.addColorStop(0.5, '#ffe8a3');
  arrowGradient.addColorStop(1, GOLD);
  ctx.fillStyle = arrowGradient;
  ctx.shadowColor = '#ffbc3e';
  ctx.shadowBlur = 12;

  ctx.beginPath();
  ctx.moveTo(22, 0);
  ctx.lineTo(-12, -11);
  ctx.lineTo(-6, 0);
  ctx.lineTo(-12, 11);
  ctx.closePath();
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.restore();

  ctx.fillStyle = GOLD;
  ctx.textAlign = 'center';
  ctx.font = '700 11px monospace';
  ctx.fillText(target.type || 'TARGET', x, y + 24);
}

function compassLabel(bearing) {
  return bearing === 0 ? 'N' : bearing === 90 ? 'E' : bearing === 180 ? 'S' : bearing === 270 ? 'W' : String(bearing);
}

function bearingDifference(value, reference) {
  return normalizeSignedAngle(value - reference);
}

function normalizeHeading(value) {
  return (value % 360 + 360) % 360;
}

function normalizeSignedAngle(value) {
  return ((value + 180) % 360 + 360) % 360 - 180;
}

function clamp(value, minimum, maximum) {
  return Math.max(minimum, Math.min(maximum, value));
}

function lightenColor(color, amount) {
  const rgb = parseColor(color);
  return `rgb(${Math.min(255, Math.round(rgb[0] + (255 - rgb[0]) * amount))}, ${Math.min(255, Math.round(rgb[1] + (255 - rgb[1]) * amount))}, ${Math.min(255, Math.round(rgb[2] + (255 - rgb[2]) * amount))})`;
}

function parseColor(color) {
  if (color.startsWith('#')) {
    return [
      Number.parseInt(color.slice(1, 3), 16),
      Number.parseInt(color.slice(3, 5), 16),
      Number.parseInt(color.slice(5, 7), 16),
    ];
  }
  if (color.startsWith('rgb')) {
    return color.match(/\d+/g).map(Number);
  }
  return [0, 0, 0];
}