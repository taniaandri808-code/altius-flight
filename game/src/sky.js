const MOUNTAIN_HAZE_STOPS = [
  { elevation: 0, color: [211, 226, 205], opacity: 0.35 },
  { elevation: 0.3, color: [200, 215, 195], opacity: 0.25 },
  { elevation: 0.6, color: [185, 205, 185], opacity: 0.15 },
  { elevation: 1, color: [170, 195, 175], opacity: 0.05 },
];

function generateCloudPositions(seed = 1) {
  const positions = [];
  const CLOUD_LAYERS = [
    { count: 8, depth: 0.2, speed: 0.008, baseY: 0.15, sizeRange: [0.7, 1.4], opacity: 0.18 },
    { count: 12, depth: 0.5, speed: 0.015, baseY: 0.25, sizeRange: [0.5, 1.0], opacity: 0.12 },
    { count: 16, depth: 0.8, speed: 0.025, baseY: 0.35, sizeRange: [0.3, 0.7], opacity: 0.08 },
  ];
  for (const layer of CLOUD_LAYERS) {
    for (let i = 0; i < layer.count; i++) {
      const hash = (Math.imul(i * 374761393, 1) ^ Math.imul(layer.depth * 668265263, 1) ^ seed) >>> 0;
      const val = (hash ^ (hash >>> 13)) * 1274126177;
      const rand = ((val ^ (val >>> 16)) >>> 0) / 4294967295;
      const hash2 = (Math.imul(i * 1103515245, 1) ^ Math.imul(layer.depth * 12345, 1) ^ seed + 97) >>> 0;
      const val2 = (hash2 ^ (hash2 >>> 13)) * 1274126177;
      const rand2 = ((val2 ^ (val2 >>> 16)) >>> 0) / 4294967295;
      const size = layer.sizeRange[0] + rand * (layer.sizeRange[1] - layer.sizeRange[0]);
      positions.push({
        x: rand,
        y: layer.baseY + rand2 * 0.12,
        size,
        depth: layer.depth,
        speed: layer.speed,
        opacity: layer.opacity,
      });
    }
  }
  return positions;
}

const CLOUD_POSITIONS = generateCloudPositions(1);

export function drawSky(ctx, width, height, time, altitude = 100) {
  const horizon = height * 0.45;
  const altitudeRatio = clamp(altitude / 480, 0, 1);
  const sky = ctx.createLinearGradient(0, 0, 0, horizon + 60);
  sky.addColorStop(0, mixColor('#2b2a5e', '#141638', altitudeRatio));
  sky.addColorStop(0.18, mixColor('#5a4a8f', '#3a3a6e', altitudeRatio));
  sky.addColorStop(0.38, mixColor('#a75f8a', '#7a5480', altitudeRatio));
  sky.addColorStop(0.55, mixColor('#e0795f', '#a8645f', altitudeRatio));
  sky.addColorStop(0.72, mixColor('#f2a34e', '#d08a5a', altitudeRatio));
  sky.addColorStop(0.87, mixColor('#f7c96f', '#e0aa6a', altitudeRatio));
  sky.addColorStop(1, mixColor('#ffe9a8', '#f2d290', altitudeRatio));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, horizon + 60);

  drawSun(ctx, width, height, altitudeRatio, time);
  drawHorizonHaze(ctx, width, height, horizon, altitudeRatio);
  drawMountainHaze(ctx, width, height, horizon, altitudeRatio, time);
  drawCloudsLegacy(ctx, width, height, time, altitudeRatio);
}

function drawSun(ctx, width, height, altitudeRatio, time) {
  const sunX = width * 0.78;
  const sunY = height * (0.17 - altitudeRatio * 0.035);
  const pulse = Math.sin(time * 2) * 0.05 + 1;

  const outerGlow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 160 * pulse);
  outerGlow.addColorStop(0, 'rgba(255, 250, 210, 0.35)');
  outerGlow.addColorStop(0.15, 'rgba(255, 235, 160, 0.22)');
  outerGlow.addColorStop(0.4, 'rgba(255, 210, 110, 0.1)');
  outerGlow.addColorStop(1, 'rgba(255, 180, 70, 0)');
  ctx.fillStyle = outerGlow;
  ctx.fillRect(sunX - 180, sunY - 180, 360, 360);

  const innerGlow = ctx.createRadialGradient(sunX, sunY, 6, sunX, sunY, 70 * pulse);
  innerGlow.addColorStop(0, 'rgba(255, 255, 230, 0.95)');
  innerGlow.addColorStop(0.3, 'rgba(255, 230, 140, 0.65)');
  innerGlow.addColorStop(1, 'rgba(255, 190, 80, 0)');
  ctx.fillStyle = innerGlow;
  ctx.fillRect(sunX - 90, sunY - 90, 180, 180);

  ctx.fillStyle = '#fff8d0';
  ctx.beginPath();
  ctx.arc(sunX, sunY, Math.max(14, (20 - altitudeRatio * 4) * pulse), 0, Math.PI * 2);
  ctx.fill();

  const coronaRays = 12;
  ctx.strokeStyle = 'rgba(255, 245, 200, 0.18)';
  ctx.lineWidth = 2;
  for (let i = 0; i < coronaRays; i++) {
    const angle = (i / coronaRays) * Math.PI * 2 + time * 0.15;
    const innerR = 28 + Math.sin(time * 3 + i) * 4;
    const outerR = 50 + Math.sin(time * 2.5 + i) * 6;
    ctx.beginPath();
    ctx.moveTo(sunX + Math.cos(angle) * innerR, sunY + Math.sin(angle) * innerR);
    ctx.lineTo(sunX + Math.cos(angle) * outerR, sunY + Math.sin(angle) * outerR);
    ctx.stroke();
  }
}

function drawHorizonHaze(ctx, width, height, horizon, altitudeRatio) {
  const haze = ctx.createLinearGradient(0, horizon - 80, 0, horizon + 60);
  haze.addColorStop(0, `rgba(248, 235, 200, ${0.08 + altitudeRatio * 0.06})`);
  haze.addColorStop(0.3, `rgba(238, 224, 185, ${0.22 - altitudeRatio * 0.08})`);
  haze.addColorStop(0.6, `rgba(220, 220, 195, ${0.38 - altitudeRatio * 0.12})`);
  haze.addColorStop(1, `rgba(211, 226, 205, ${0.15 - altitudeRatio * 0.08})`);
  ctx.fillStyle = haze;
  ctx.fillRect(0, horizon - 80, width, 140);
}

function drawMountainHaze(ctx, width, height, horizon, altitudeRatio, time) {
  const hazeHeight = 80 + altitudeRatio * 40;
  const haze = ctx.createLinearGradient(0, horizon - hazeHeight, 0, horizon);
  for (const stop of MOUNTAIN_HAZE_STOPS) {
    const adjustedOpacity = stop.opacity * (1 - altitudeRatio * 0.5);
    haze.addColorStop(stop.elevation, `rgba(${stop.color.join(',')}, ${adjustedOpacity})`);
  }
  ctx.fillStyle = haze;
  ctx.fillRect(0, horizon - hazeHeight, width, hazeHeight);

  ctx.strokeStyle = `rgba(170, 195, 175, ${0.12 * (1 - altitudeRatio * 0.5)})`;
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 5; i++) {
    const y = horizon - hazeHeight + (hazeHeight / 6) * (i + 1) + Math.sin(time * 0.3 + i) * 4;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= width; x += 20) {
      const wave = Math.sin(x * 0.01 + time * 0.5 + i) * 3 * (1 - altitudeRatio * 0.4);
      ctx.lineTo(x, y + wave);
    }
    ctx.stroke();
  }
}

function drawCloudsLegacy(ctx, width, height, time, altitudeRatio) {
  const cloudVisibility = 1 - altitudeRatio * 0.62;
  const horizon = height * 0.45;

  for (const cloud of CLOUD_POSITIONS) {
    const drift = (time * cloud.speed * width) % (width + 400);
    const centerX = ((cloud.x * width + drift + 200) % (width + 400)) - 200;
    const centerY = cloud.y * height - altitudeRatio * height * 0.08;
    const depthParallax = (1 - cloud.depth) * 0.3 + 0.7;
    drawCloud(ctx, centerX, centerY, cloud.size * depthParallax, cloud.opacity * cloudVisibility * (1 - altitudeRatio * 0.3));
  }
}

function drawCloud(ctx, x, y, size, opacity) {
  if (opacity <= 0) return;
  ctx.save();
  const baseAlpha = 0.15 * opacity;
  const highlightAlpha = 0.08 * opacity;

  ctx.fillStyle = `rgba(239, 248, 244, ${baseAlpha})`;
  ctx.beginPath();
  const w = 78 * size;
  const h = 22 * size;
  ctx.ellipse(x, y + 7 * size, w, h, 0, 0, Math.PI * 2);
  ctx.ellipse(x - 43 * size, y + 10 * size, 39 * size, 17 * size, 0, 0, Math.PI * 2);
  ctx.ellipse(x - 5 * size, y - 5 * size, 48 * size, 28 * size, 0, 0, Math.PI * 2);
  ctx.ellipse(x + 39 * size, y + 6 * size, 45 * size, 20 * size, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = `rgba(183, 220, 225, ${highlightAlpha})`;
  ctx.beginPath();
  ctx.ellipse(x + 7 * size, y + 18 * size, 70 * size, 13 * size, 0, 0, Math.PI * 2);
  ctx.ellipse(x - 15 * size, y + 2 * size, 35 * size, 12 * size, 0, 0, Math.PI * 2);
  ctx.ellipse(x + 25 * size, y - 8 * size, 30 * size, 10 * size, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = `rgba(255, 255, 255, ${0.03 * opacity})`;
  ctx.beginPath();
  ctx.ellipse(x + 2 * size, y - 2 * size, w * 0.6, h * 0.5, 0, 0, Math.PI * 2);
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