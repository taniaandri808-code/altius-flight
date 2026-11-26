const INK = '#dff8ff';
const MUTED = '#7ac6d1';
const PANEL = 'rgba(3, 17, 28, 0.78)';
const PANEL_BORDER = 'rgba(84, 183, 194, 0.4)';
const PANEL_GLASS = 'rgba(20, 40, 50, 0.55)';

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
  drawReadout(ctx, 'ALTITUDE', `${Math.max(0, Math.round(plane.y ?? 0))} FT`, 24, 32, 154);
  drawReadout(ctx, 'SPEED', `${Math.round(speed)} KTS`, 24, 86, 154);
  drawReadout(ctx, 'HEADING', `${String(Math.round(heading)).padStart(3, '0')}°`, 24, 140, 154);
  ctx.shadowBlur = 0;

  drawCompass(ctx, heading, width / 2, 30, Math.min(380, width * 0.42));
  drawBar(ctx, 'THROTTLE', throttle, width - 184, 28, '#42d7d0', '#1a5a58');
  drawBar(ctx, 'FUEL', fuel, width - 184, 76, '#f4d35e', '#5a4a18');
  drawBar(ctx, 'DAMAGE', damage, width - 184, 124, damage > 0.65 ? '#ff5c62' : '#f28b54', damage > 0.65 ? '#5a1a1a' : '#5a3a18');
  drawTargetArrow(ctx, state, width, height);

  ctx.fillStyle = '#f5e6af';
  ctx.font = '700 15px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(missionText || state.message || 'FLIGHT OPERATIONS', width / 2, height - 32);
  ctx.font = '700 13px monospace';
  ctx.fillStyle = INK;
  ctx.textAlign = 'left';
  ctx.fillText(`SCORE ${String(state.score ?? 0).padStart(6, '0')}`, 24, height - 32);
  ctx.textAlign = 'right';
  ctx.fillText(`BEST ${String(state.bestScore ?? state.best ?? 0).padStart(6, '0')}  //  LVL ${state.level ?? 1}`, width - 24, height - 32);
  ctx.restore();
}

function drawReadout(ctx, label, value, x, y, width) {
  const panelX = x - 10;
  const panelY = y - 18;

  const glassGradient = ctx.createLinearGradient(panelX, panelY, panelX, panelY + 38);
  glassGradient.addColorStop(0, 'rgba(30, 55, 65, 0.65)');
  glassGradient.addColorStop(0.5, 'rgba(15, 35, 45, 0.5)');
  glassGradient.addColorStop(1, 'rgba(10, 25, 35, 0.6)');
  ctx.fillStyle = glassGradient;
  ctx.fillRect(panelX, panelY, width, 38);

  const borderGradient = ctx.createLinearGradient(panelX, panelY, panelX + width, panelY);
  borderGradient.addColorStop(0, 'rgba(84, 183, 194, 0.5)');
  borderGradient.addColorStop(0.5, 'rgba(84, 183, 194, 0.2)');
  borderGradient.addColorStop(1, 'rgba(84, 183, 194, 0.5)');
  ctx.strokeStyle = borderGradient;
  ctx.lineWidth = 1;
  ctx.strokeRect(panelX + 0.5, panelY + 0.5, width - 1, 37);

  ctx.fillStyle = MUTED;
  ctx.textAlign = 'left';
  ctx.fillText(label, x, y - 5);
  ctx.fillStyle = INK;
  ctx.fillText(value, x, y + 11);

  const accentX = panelX + width - 4;
  const accentGradient = ctx.createLinearGradient(accentX, panelY + 4, accentX, panelY + 34);
  accentGradient.addColorStop(0, 'rgba(84, 183, 194, 0.4)');
  accentGradient.addColorStop(1, 'rgba(84, 183, 194, 0)');
  ctx.fillStyle = accentGradient;
  ctx.fillRect(accentX, panelY + 4, 3, 30);
}

function drawCompass(ctx, heading, x, y, width) {
  const panelX = x - width / 2;
  const panelY = y - 16;

  const glassGradient = ctx.createLinearGradient(panelX, panelY, panelX, panelY + 32);
  glassGradient.addColorStop(0, 'rgba(25, 50, 60, 0.7)');
  glassGradient.addColorStop(0.5, 'rgba(15, 35, 45, 0.55)');
  glassGradient.addColorStop(1, 'rgba(10, 25, 35, 0.65)');
  ctx.fillStyle = glassGradient;
  ctx.fillRect(panelX, panelY, width, 32);

  const borderGradient = ctx.createLinearGradient(panelX, panelY, panelX + width, panelY);
  borderGradient.addColorStop(0, 'rgba(84, 183, 194, 0.45)');
  borderGradient.addColorStop(0.5, 'rgba(84, 183, 194, 0.15)');
  borderGradient.addColorStop(1, 'rgba(84, 183, 194, 0.45)');
  ctx.strokeStyle = borderGradient;
  ctx.lineWidth = 1;
  ctx.strokeRect(panelX + 0.5, panelY + 0.5, width - 1, 31);

  ctx.save();
  ctx.beginPath();
  ctx.rect(panelX, panelY, width, 32);
  ctx.clip();

  ctx.strokeStyle = 'rgba(84, 183, 194, 0.6)';
  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  const centerBearing = Math.round(heading / 15) * 15;
  for (let offset = -12; offset <= 12; offset += 1) {
    const bearing = normalizeHeading(centerBearing + offset * 15);
    const tickX = x + (bearingDifference(bearing, heading) / 15) * 24;
    if (tickX < panelX - 4 || tickX > panelX + width + 4) continue;
    const major = bearing % 45 === 0;
    const minor = bearing % 15 === 0 && !major;
    ctx.beginPath();
    ctx.moveTo(tickX, panelY + 2);
    ctx.lineTo(tickX, panelY + (major ? 16 : minor ? 10 : 6));
    ctx.stroke();
    if (major) {
      ctx.fillStyle = '#f4d35e';
      ctx.fillText(compassLabel(bearing), tickX, panelY + 26);
      ctx.fillStyle = INK;
    } else if (minor) {
      ctx.fillStyle = MUTED;
      ctx.font = '500 9px monospace';
      ctx.fillText(String(bearing).padStart(3, '0'), tickX, panelY + 26);
      ctx.font = '700 13px monospace';
      ctx.fillStyle = INK;
    }
  }
  ctx.restore();

  ctx.strokeStyle = '#f4d35e';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, panelY);
  ctx.lineTo(x, panelY + 32);
  ctx.stroke();

  const lubberGradient = ctx.createLinearGradient(x - 8, panelY, x + 8, panelY);
  lubberGradient.addColorStop(0, '#f4d35e');
  lubberGradient.addColorStop(0.5, '#ffe8a3');
  lubberGradient.addColorStop(1, '#f4d35e');
  ctx.fillStyle = lubberGradient;
  ctx.beginPath();
  ctx.moveTo(x, panelY - 2);
  ctx.lineTo(x - 6, panelY + 6);
  ctx.lineTo(x + 6, panelY + 6);
  ctx.closePath();
  ctx.fill();
}

function drawBar(ctx, label, amount, x, y, color, bgColor) {
  ctx.fillStyle = MUTED;
  ctx.textAlign = 'left';
  ctx.fillText(label, x, y);

  const barX = x;
  const barY = y + 8;
  const barWidth = 154;
  const barHeight = 10;

  const bgGradient = ctx.createLinearGradient(barX, barY, barX, barY + barHeight);
  bgGradient.addColorStop(0, 'rgba(20, 40, 50, 0.7)');
  bgGradient.addColorStop(1, 'rgba(10, 20, 30, 0.5)');
  ctx.fillStyle = bgGradient;
  ctx.fillRect(barX, barY, barWidth, barHeight);

  ctx.strokeStyle = 'rgba(84, 183, 194, 0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(barX + 0.5, barY + 0.5, barWidth - 1, barHeight - 1);

  const fillWidth = (barWidth - 4) * amount;
  if (fillWidth > 0) {
    const fillGradient = ctx.createLinearGradient(barX + 2, barY, barX + 2 + fillWidth, barY + barHeight);
    fillGradient.addColorStop(0, color);
    fillGradient.addColorStop(0.5, lightenColor(color, 0.2));
    fillGradient.addColorStop(1, color);
    ctx.fillStyle = fillGradient;
    ctx.fillRect(barX + 2, barY + 2, fillWidth, barHeight - 4);

    if (amount > 0.3) {
      ctx.fillStyle = `rgba(255, 255, 255, ${0.15 * amount})`;
      ctx.fillRect(barX + 2, barY + 2, fillWidth, Math.max(1, (barHeight - 4) * 0.35));
    }
  }

  const tickCount = 5;
  ctx.strokeStyle = 'rgba(84, 183, 194, 0.2)';
  ctx.lineWidth = 1;
  for (let i = 1; i < tickCount; i++) {
    const tickX = barX + 2 + (barWidth - 4) * (i / tickCount);
    ctx.beginPath();
    ctx.moveTo(tickX, barY + 2);
    ctx.lineTo(tickX, barY + barHeight - 2);
    ctx.stroke();
  }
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
  arrowGradient.addColorStop(0, '#f4d35e');
  arrowGradient.addColorStop(0.5, '#ffe8a3');
  arrowGradient.addColorStop(1, '#f4d35e');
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
  ctx.shadowBlur = 0;

  ctx.fillStyle = '#f4d35e';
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
