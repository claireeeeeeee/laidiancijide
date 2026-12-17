// 轻量游戏音效。音频只在当前设备生成，音量设置保留在浏览器。
(() => {
'use strict';

const preference = 'ldc_sound';
const volume = 0.25;
let enabled = true;
try { enabled = localStorage.getItem(preference) !== 'off'; } catch (e) {}
let context, master, noise;
let nightWanted = false, nightSource, nightGain, nightBuffer, nightLoading;
const nightUrl = new URL('night.m4a?v=1', document.currentScript.src);

async function unlock() {
  if (!enabled) return;
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  try {
    if (!context || context.state === 'closed') {
      context = new Audio();
      master = context.createGain();
      master.gain.value = volume;
      master.connect(context.destination);
      noise = null;
    }
    if (context.state !== 'running') await context.resume();
    syncNight();
  } catch (e) { /* 被浏览器限制时，保留静音的游戏体验。 */ }
}

function voice(source, when, length, amplitude, output = source) {
  const envelope = context.createGain();
  envelope.gain.setValueAtTime(0, when);
  envelope.gain.linearRampToValueAtTime(amplitude, when + 0.005);
  envelope.gain.exponentialRampToValueAtTime(0.001, when + length);
  output.connect(envelope);
  envelope.connect(master);
  source.onended = () => {
    source.disconnect();
    if (output !== source) output.disconnect();
    envelope.disconnect();
  };
  source.start(when);
  source.stop(when + length + 0.01);
}

function tone(when, frequency, length, amplitude, type = 'sine') {
  const oscillator = context.createOscillator();
  oscillator.type = type;
  oscillator.frequency.value = frequency;
  voice(oscillator, when, length, amplitude);
}

function rattle(when, frequency, amplitude) {
  if (!noise) {
    noise = context.createBuffer(1, Math.ceil(context.sampleRate * 0.08), context.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  }
  const source = context.createBufferSource();
  source.buffer = noise;
  const filter = context.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = frequency;
  filter.Q.value = 0.9;
  source.connect(filter);
  voice(source, when, 0.065, amplitude, filter);
}

// 带滤波、滑音、颤音的音：赢输音效用
function synth(when, frequency, length, amplitude, type, o = {}) {
  const oscillator = context.createOscillator();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, when);
  if (o.to) oscillator.frequency.exponentialRampToValueAtTime(o.to, when + (o.glide || length));
  let lfo;
  if (o.vib) {
    lfo = context.createOscillator();
    const depth = context.createGain();
    lfo.frequency.value = o.vib; depth.gain.value = o.depth || 8;
    lfo.connect(depth); depth.connect(oscillator.frequency);
    lfo.start(when); lfo.stop(when + length + 0.01);
    lfo.onended = () => { lfo.disconnect(); depth.disconnect(); };
  }
  let output = oscillator;
  if (o.lp) {
    output = context.createBiquadFilter();
    output.type = 'lowpass'; output.frequency.value = o.lp;
    oscillator.connect(output);
  }
  voice(oscillator, when, length, amplitude, output);
}
const midi = n => 440 * Math.pow(2, (n - 69) / 12);

const cues = {
  // 赢了：8-bit 通关小旋律
  win(at) {
    let t = at;
    [[67, 0.1], [72, 0.1], [76, 0.1], [79, 0.18], [76, 0.1], [79, 0.45]].forEach(([n, d]) => {
      synth(t, midi(n + 12), d * 0.95, 0.14, 'square', { lp: 6000 });
      synth(t, midi(n), d * 0.95, 0.08, 'triangle');
      t += d;
    });
  },
  // 输了：卡通弹簧往下掉，落地咚一声
  lose(at) {
    synth(at, 520, 0.55, 0.22, 'sine', { to: 90, glide: 0.5, vib: 18, depth: 40 });
    synth(at + 0.45, 70, 0.25, 0.25, 'sine', { to: 40 });
    rattle(at + 0.45, 400, 0.15);
  },
  roll(at) {
    [0, 0.07, 0.14, 0.235, 0.36, 0.5].forEach((delay, i) => {
      rattle(at + delay, 1800 - i * 200, 0.28 - i * 0.022);
    });
    tone(at + 0.5, 167, 0.1, 0.15, 'triangle');
  },
  draw(at) {
    rattle(at, 2400, 0.16);
    tone(at + 0.025, 740, 0.08, 0.13, 'triangle');
    tone(at + 0.075, 988, 0.095, 0.1);
  },
  turn(at) {
    tone(at, 523, 0.095, 0.13, 'triangle');
    tone(at + 0.07, 659, 0.13, 0.11, 'triangle');
  },
  // 转盘咔哒
  tick(at) {
    rattle(at, 3200, 0.09);
  },
  // 拍黄牌：一声闷响加一下脆的
  slam(at) {
    synth(at, 150, 0.22, 0.32, 'sine', { to: 42, glide: 0.18 });
    rattle(at, 900, 0.34);
    rattle(at + 0.012, 2600, 0.2);
  },
  reveal(at) {
    tone(at, 392, 0.14, 0.13, 'triangle');
    tone(at + 0.065, 523, 0.16, 0.14, 'triangle');
    tone(at + 0.15, 659, 0.23, 0.13);
    tone(at + 0.15, 784, 0.23, 0.10);
  }
};

function play(name, delay = 0) {
  if (!enabled || document.hidden || context?.state !== 'running' || !cues[name]) return;
  cues[name](context.currentTime + 0.01 + delay);
}

function stopNight() {
  if (!nightSource) return;
  const now = context.currentTime;
  nightGain.gain.cancelScheduledValues(now);
  nightGain.gain.setTargetAtTime(0, now, 0.02);
  nightSource.stop(now + 0.075);
  nightSource = null;
  nightGain = null;
}

function syncNight() {
  if (!nightWanted || !enabled || document.hidden || context?.state !== 'running') {
    stopNight();
    return;
  }
  if (nightSource) return;
  if (!nightBuffer) {
    if (nightLoading) return;
    nightLoading = fetch(nightUrl).then(response => {
      if (!response.ok) throw new Error('音频无法载入');
      return response.arrayBuffer();
    }).then(data => context.decodeAudioData(data)).then(buffer => {
      nightBuffer = buffer;
    }).catch(() => {}).finally(() => {
      nightLoading = null;
      if (nightBuffer) syncNight();
    });
    return;
  }
  const source = context.createBufferSource();
  const gain = context.createGain();
  const now = context.currentTime;
  source.buffer = nightBuffer;
  source.loop = true;
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(0.8, now + 0.09);
  source.connect(gain);
  gain.connect(master);
  source.onended = () => { source.disconnect(); gain.disconnect(); };
  source.start(now);
  nightSource = source;
  nightGain = gain;
}

function setNight(active) {
  if (nightWanted === active) return;
  nightWanted = active;
  syncNight();
}

function toggle() {
  enabled = !enabled;
  try { localStorage.setItem(preference, enabled ? 'on' : 'off'); } catch (e) {}
  if (master) master.gain.setValueAtTime(enabled ? volume : 0, context.currentTime);
  if (enabled) unlock().then(() => { if (!nightWanted) play('turn'); });
  else syncNight();
}

document.addEventListener('click', unlock, { capture: true });
document.addEventListener('visibilitychange', syncNight);
window.LdcSound = { play, toggle, setNight, get enabled() { return enabled; } };
})();
