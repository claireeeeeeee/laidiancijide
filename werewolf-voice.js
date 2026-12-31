// 上帝设备的声音：主持语音按顺序一句一句播，夜晚音乐和音效另外两路，三个音量分开调。
(() => {
'use strict';
const base = document.currentScript.src;
const PREF = 'ldc_wolf_volume';
let vol = { voice:1, music:.4, fx:.6 };
try { vol = { ...vol, ...JSON.parse(localStorage.getItem(PREF) || '{}') }; } catch (e) {}
let ctx, gain = {}, clips, buffer, night, nightSource, wantNight = false, chain = Promise.resolve(), generation = 0;

const num = n => ['n' + n];
// 每个人都报全「N 号玩家」：单念「四号」容易听成「十四号」
const list = a => a.map(n => 'n' + n);
const LINES = {
  start:() => ['start'], dusk:() => ['dusk'], guard:() => ['guard'], wolves:() => ['wolves'], seer:() => ['seer'], witch:() => ['witch'], hunter:() => ['hunter'],
  dawn:a => ['dawn', ...LINES.dead(a)], dead:a => a.length ? ['died', ...list(a)] : ['safe'],
  skill:a => [...list(a || []), 'skill'], badge:a => [...num(a[0]), 'badge'], badge_to:a => [...num(a[0]), 'badge_to'], torn:() => ['torn'],
  words:a => [...num(a[0]), 'words'], order:() => ['order'], free:() => ['free'],
  speak_speech:a => [...num(a[0]), 'speak'], speak_pk_speech:a => [...num(a[0]), 'speak'],
  speak_run_speech:a => [...num(a[0]), 'runspeak'], speak_run_pk_speech:a => [...num(a[0]), 'runspeak'],
  vote:() => ['vote'], pk_vote:() => ['pkvote'], run_vote:() => ['runvote'], run_pk_vote:() => ['runvote'],
  sign:() => ['sign'], ran:a => ['ran', ...list(a)], quit:() => ['quit'], sheriff:a => [...num(a[0]), 'sheriff'], no_sheriff:() => ['no_sheriff'],
  pk:a => ['voteend', ...list(a), 'pk'], exile:a => ['voteend', ...num(a[0]), 'exile'], nobody:() => ['voteend', 'nobody'],
  boom:a => [...num(a[0]), 'boom'], shot:a => [...num(a[1]), 'shot'],
  win_good:() => ['win_good'], win_wolves:() => ['win_wolves'], win_draw:() => ['win_draw'], win_stopped:() => ['win_stopped'],
  left15:() => ['left15'], test:() => ['test']
};

async function load(name) {
  const res = await fetch(new URL(name, base));
  if (!res.ok) throw Error('load');
  const raw = await res.arrayBuffer();
  return new Promise((ok, no) => ctx.decodeAudioData(raw, ok, no));   // 老 Safari 只认回调
}
// 必须在点按里调用，浏览器才准出声
async function enable() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) throw Error('audio');
  if (!ctx || ctx.state === 'closed') {
    ctx = new Audio(); buffer = night = null;
    for (const k of ['voice', 'music', 'fx']) { gain[k] = ctx.createGain(); gain[k].gain.value = vol[k]; gain[k].connect(ctx.destination); }
  }
  await ctx.resume();
  if (!clips) clips = await (await fetch(new URL('werewolf-voice.json?v=2', base))).json();
  if (!buffer) buffer = await load('werewolf-voice.m4a?v=2');
  if (!night) load('night.m4a?v=1').then(b => { night = b; music(wantNight); }).catch(() => {});
  if (ctx.state !== 'running') throw Error('blocked');
}
const ready = () => Boolean(ctx && buffer && ctx.state === 'running');

function speak(parts) {
  return new Promise((ok, no) => {
    if (!ready()) return no(Error('blocked'));
    let at = ctx.currentTime + .06, last;
    for (const p of parts) {
      const c = clips[p]; if (!c) return no(Error('missing ' + p));
      const s = ctx.createBufferSource(); s.buffer = buffer; s.connect(gain.voice);
      s.start(at, Math.max(0, c[0] - .02), c[1] + .14); at += c[1] + .1; last = s;
    }
    gain.music.gain.setTargetAtTime(vol.music * .25, ctx.currentTime, .15);
    const done = f => { clearTimeout(guard); gain.music.gain.setTargetAtTime(vol.music, ctx.currentTime, .4); f(); };
    // 正常会收到播完通知；收不到说明声音卡住了，当失败报出来，不悄悄跳过
    const guard = setTimeout(() => done(() => no(Error('stuck'))), (at - ctx.currentTime) * 1000 + 3000);
    last.onended = () => done(ok);
  });
}
// 一条一条排队，不重叠
function say(key, nums = []) {
  const mine = generation;
  const job = chain.then(() => mine === generation ? speak(LINES[key](nums)) : Promise.reject(Error('skipped')));
  chain = job.catch(() => {});
  return job;
}
const drop = () => { generation++; };
function music(on) {
  wantNight = on;
  if (on && night && !nightSource && ready()) { nightSource = ctx.createBufferSource(); nightSource.buffer = night; nightSource.loop = true; nightSource.connect(gain.music); nightSource.start(); }
  if (!on && nightSource) { nightSource.stop(); nightSource.disconnect(); nightSource = null; }
}
// 只跟公开的事走：天黑一声钟，天亮两声，投票三下
function chime(kind) {
  if (!ready()) return;
  const notes = { dusk:[196], dawn:[523, 784], vote:[660, 660, 880], boom:[98, 73], end:[523, 659, 784, 1047] }[kind] || [];
  notes.forEach((f, i) => {
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + i * .16;
    o.type = kind === 'boom' ? 'sawtooth' : 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.5, t + .01); g.gain.exponentialRampToValueAtTime(.001, t + (kind === 'dusk' ? 1.8 : .7));
    o.connect(g).connect(gain.fx); o.start(t); o.stop(t + 2);
  });
}
function setVolume(kind, value) {
  vol[kind] = value; if (gain[kind]) gain[kind].gain.value = value;
  try { localStorage.setItem(PREF, JSON.stringify(vol)); } catch (e) {}
}
window.LdcWolfVoice = { enable, ready, say, drop, music, chime, setVolume, volume:() => ({ ...vol }), lines:LINES };
})();
