const INK = '#dff8ff';
const MUTED = '#7ac6d1';
const PANEL = 'rgba(3, 17, 28, 0.78)';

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
  drawBar(ctx, 'THROTTLE', throttle, width - 184, 28, '#42d7d0');
  drawBar(ctx, 'FUEL', fuel, width - 184, 76, '#f4d35e');
  drawBar(ctx, 'DAMAGE', damage, width - 184, 124, damage > 0.65 ? '#ff5c62' : '#f28b54');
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
  ctx.fillStyle = PANEL;
  ctx.fillRect(x - 10, y - 18, width, 38);
  ctx.fillStyle = MUTED;
  ctx.textAlign = 'left';
  ctx.fillText(label, x, y - 5);
  ctx.fillStyle = INK;
  ctx.fillText(value, x, y + 11);
}

function drawCompass(ctx, heading, x, y, width) {
  ctx.fillStyle = PANEL;
  ctx.fillRect(x - width / 2, y - 16, width, 32);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x - width / 2, y - 16, width, 32);
  ctx.clip();
  ctx.strokeStyle = 'rgba(84, 183, 194, 0.8)';
  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  const centerBearing = Math.round(heading / 15) * 15;
  for (let offset = -8; offset <= 8; offset += 1) {
    const bearing = normalizeHeading(centerBearing + offset * 15);
    const tickX = x + (bearingDifference(bearing, heading) / 15) * 24;
    const major = bearing % 45 === 0;
    ctx.beginPath();
    ctx.moveTo(tickX, y - 14);
    ctx.lineTo(tickX, y - (major ? 5 : 9));
    ctx.stroke();
    if (major) ctx.fillText(compassLabel(bearing), tickX, y + 8);
  }
  ctx.restore();
  ctx.strokeStyle = '#f4d35e';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, y - 18);
  ctx.lineTo(x, y + 18);
  ctx.stroke();
}

function drawBar(ctx, label, amount, x, y, color) {
  ctx.fillStyle = MUTED;
  ctx.textAlign = 'left';
  ctx.fillText(label, x, y);
  ctx.strokeStyle = 'rgba(180, 240, 245, 0.65)';
  ctx.strokeRect(x, y + 8, 154, 10);
  ctx.fillStyle = color;
  ctx.fillRect(x + 2, y + 10, 150 * amount, 6);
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
  ctx.fillStyle = '#f4d35e';
  ctx.shadowColor = '#ffbc3e';
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.moveTo(22, 0);
  ctx.lineTo(-12, -11);
  ctx.lineTo(-6, 0);
  ctx.lineTo(-12, 11);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#f4d35e';
  ctx.textAlign = 'center';
  ctx.fillText(target.type || 'TARGET', x, y + 28);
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
