const CLOUDS = [
  { x: 0.08, y: 0.2, size: 0.9, depth: 0.45 },
  { x: 0.34, y: 0.3, size: 0.68, depth: 0.75 },
  { x: 0.64, y: 0.13, size: 1.2, depth: 0.35 },
  { x: 0.92, y: 0.34, size: 0.58, depth: 0.9 },
];

export function drawSky(ctx, width, height, time, altitude = 100) {
  const horizon = height * 0.48;
  const altitudeRatio = clamp(altitude / 480, 0, 1);
  const sky = ctx.createLinearGradient(0, 0, 0, horizon + 45);
  sky.addColorStop(0, mixColor('#143b62', '#07152d', altitudeRatio));
  sky.addColorStop(0.52, mixColor('#56abc5', '#3184ad', altitudeRatio));
  sky.addColorStop(1, mixColor('#e5b47f', '#a9c8ca', altitudeRatio));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, horizon + 45);

  drawSun(ctx, width, height, altitudeRatio);
  drawHorizonHaze(ctx, width, height, horizon, altitudeRatio);
  drawClouds(ctx, width, height, time, altitudeRatio);
}

function drawSun(ctx, width, height, altitudeRatio) {
  const sunX = width * 0.78;
  const sunY = height * (0.17 - altitudeRatio * 0.035);
  const glow = ctx.createRadialGradient(sunX, sunY, 7, sunX, sunY, 86);
  glow.addColorStop(0, 'rgba(255,249,198,.98)');
  glow.addColorStop(0.25, 'rgba(255,224,134,.62)');
  glow.addColorStop(1, 'rgba(255,206,103,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sunX - 100, sunY - 100, 200, 200);

  ctx.fillStyle = '#fff4bb';
  ctx.beginPath();
  ctx.arc(sunX, sunY, Math.max(13, 19 - altitudeRatio * 3), 0, Math.PI * 2);
  ctx.fill();
}

function drawHorizonHaze(ctx, width, height, horizon, altitudeRatio) {
  const haze = ctx.createLinearGradient(0, horizon - 70, 0, horizon + 55);
  haze.addColorStop(0, `rgba(238,217,180,${0.12 + altitudeRatio * 0.08})`);
  haze.addColorStop(0.5, `rgba(226,226,198,${0.36 - altitudeRatio * 0.12})`);
  haze.addColorStop(1, 'rgba(211,226,205,0)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, horizon - 70, width, 125);
}

function drawClouds(ctx, width, height, time, altitudeRatio) {
  const cloudVisibility = 1 - altitudeRatio * 0.62;
  for (const cloud of CLOUDS) {
    const drift = (time * (5 + cloud.depth * 4) * (0.75 + altitudeRatio * 0.4)) % (width + 240);
    const centerX = ((cloud.x * width + drift + 120) % (width + 240)) - 120;
    const centerY = cloud.y * height - altitudeRatio * height * 0.08;
    drawCloud(ctx, centerX, centerY, cloud.size, cloudVisibility);
  }
}

function drawCloud(ctx, x, y, size, opacity) {
  ctx.save();
  ctx.fillStyle = `rgba(239,248,244,${0.17 * opacity})`;
  ctx.beginPath();
  ctx.ellipse(x, y + 7 * size, 78 * size, 22 * size, 0, 0, Math.PI * 2);
  ctx.ellipse(x - 43 * size, y + 10 * size, 39 * size, 17 * size, 0, 0, Math.PI * 2);
  ctx.ellipse(x - 5 * size, y - 5 * size, 48 * size, 28 * size, 0, 0, Math.PI * 2);
  ctx.ellipse(x + 39 * size, y + 6 * size, 45 * size, 20 * size, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = `rgba(183,220,225,${0.1 * opacity})`;
  ctx.beginPath();
  ctx.ellipse(x + 7 * size, y + 18 * size, 70 * size, 13 * size, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function clamp(value, minimum, maximum) {
  return Math.max(minimum, Math.min(maximum, value));
}

function mixColor(low, high, amount) {
  const lowRgb = parseColor(low);
  const highRgb = parseColor(high);
  const red = Math.round(lowRgb[0] + (highRgb[0] - lowRgb[0]) * amount);
  const green = Math.round(lowRgb[1] + (highRgb[1] - lowRgb[1]) * amount);
  const blue = Math.round(lowRgb[2] + (highRgb[2] - lowRgb[2]) * amount);
  return `rgb(${red}, ${green}, ${blue})`;
}

function parseColor(color) {
  return [
    Number.parseInt(color.slice(1, 3), 16),
    Number.parseInt(color.slice(3, 5), 16),
    Number.parseInt(color.slice(5, 7), 16),
  ];
}
