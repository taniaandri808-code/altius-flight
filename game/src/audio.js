export function createAudio() {
  let context = null;
  let master = null;
  let engineOscillator = null;
  let engineGain = null;
  let windSource = null;
  let windFilter = null;
  let windGain = null;

  function start() {
    if (context) {
      context.resume();
      return true;
    }
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return false;
    context = new AudioContextClass();
    master = context.createGain();
    master.gain.value = 0.32;
    master.connect(context.destination);

    engineOscillator = context.createOscillator();
    engineGain = context.createGain();
    engineOscillator.type = 'sawtooth';
    engineOscillator.frequency.value = 100;
    engineGain.gain.value = 0.0001;
    engineOscillator.connect(engineGain).connect(master);
    engineOscillator.start();

    windSource = context.createBufferSource();
    windSource.buffer = createNoiseBuffer(context, 2);
    windSource.loop = true;
    windFilter = context.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 850;
    windFilter.Q.value = 0.7;
    windGain = context.createGain();
    windGain.gain.value = 0.0001;
    windSource.connect(windFilter).connect(windGain).connect(master);
    windSource.start();
    return true;
  }

  function update(throttle = 0.62, damaged = false, speed = 0) {
    if (!context || !engineOscillator || !engineGain) return;
    const now = context.currentTime;
    const normalizedThrottle = clamp(throttle, 0, 1);
    engineOscillator.frequency.setTargetAtTime(72 + normalizedThrottle * 170, now, 0.08);
    engineGain.gain.setTargetAtTime(0.012 + normalizedThrottle * 0.025 + (damaged ? 0.008 : 0), now, 0.08);
    if (windGain) windGain.gain.setTargetAtTime(0.004 + clamp(speed / 260, 0, 1) * 0.035, now, 0.12);
    if (windFilter) windFilter.frequency.setTargetAtTime(500 + clamp(speed / 260, 0, 1) * 1800, now, 0.12);
  }

  function pulse(frequency = 440, duration = 0.22, volume = 0.04) {
    if (!context || !master) return;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const now = context.currentTime;
    oscillator.type = 'triangle';
    oscillator.frequency.setValueAtTime(frequency, now);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    oscillator.connect(gain).connect(master);
    oscillator.start(now);
    oscillator.stop(now + duration + 0.02);
  }

  function ringPass() {
    pulse(660, 0.14, 0.045);
    pulse(990, 0.22, 0.032);
  }

  function touchdown() {
    if (!context || !master) return;
    const now = context.currentTime;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(105, now);
    oscillator.frequency.exponentialRampToValueAtTime(48, now + 0.18);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    oscillator.connect(gain).connect(master);
    oscillator.start(now);
    oscillator.stop(now + 0.25);
  }

  function crash() {
    if (!context || !master) return;
    const source = context.createBufferSource();
    const gain = context.createGain();
    const filter = context.createBiquadFilter();
    source.buffer = createNoiseBuffer(context, 1.2);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1800, context.currentTime);
    filter.frequency.exponentialRampToValueAtTime(90, context.currentTime + 1.1);
    gain.gain.setValueAtTime(0.34, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 1.15);
    source.connect(filter).connect(gain).connect(master);
    source.start();
    source.stop(context.currentTime + 1.2);
    pulse(58, 0.55, 0.12);
  }

  return { start, update, pulse, ringPass, touchdown, crash };
}

function createNoiseBuffer(context, seconds) {
  const buffer = context.createBuffer(1, context.sampleRate * seconds, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let index = 0; index < data.length; index += 1) {
    data[index] = Math.random() * 2 - 1;
  }
  return buffer;
}

function clamp(value, minimum, maximum) {
  return Math.max(minimum, Math.min(maximum, value));
}
