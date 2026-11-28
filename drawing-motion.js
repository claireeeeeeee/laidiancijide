// 有内鬼，继续画！· 动画（GSAP，vendor/gsap.min.js）
// 和 motion.js 一样：页面整块重画，每次画完和上一次的状态比，只在刚变化的那一下播动画。
(() => {
'use strict';
const gsap = window.gsap;
const reduce = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
const on = () => !!gsap && !reduce.matches;
const $$ = (root, s) => (root ? [...root.querySelectorAll(s)] : []);
const $1 = (root, s) => (root ? root.querySelector(s) : null);
const CLEAR = 'opacity,transform';
let prev = null, lastSec = null;

function cssColor(name, alpha) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const m = /^#([0-9a-f]{6})/i.exec(v);
  if (!m) return `rgba(255,255,255,${alpha})`;
  const n = parseInt(m[1], 16);
  return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${alpha})`;
}
function statuses(page) {
  const o = {};
  $$(page, '.draw-roster .row[data-pid]').forEach(r => { o[r.dataset.pid] = ($1(r, '.st') || {}).textContent || ''; });
  return o;
}
function enter(page, skip = []) {
  const items = $$(page, ':scope > *').filter(el => !skip.includes(el));
  if (items.length) gsap.from(items, { opacity: 0, y: 14, duration: .35, stagger: .04, ease: 'power2.out', clearProps: CLEAR });
}
function stamp(el, tl, at = 0) {
  if (el) tl.from(el, { scale: 2.4, rotation: -8, opacity: 0, duration: .4, ease: 'power4.in', transformOrigin: '30% 60%', clearProps: CLEAR }, at);
}
function ring(el, color, times = 1) {
  if (!el) return;
  gsap.fromTo(el, { boxShadow: `0 0 0 0 ${cssColor(color, 0)}` },
    { boxShadow: `0 0 0 6px ${cssColor(color, .55)}`, duration: .35, yoyo: true, repeat: times * 2 - 1, ease: 'sine.inOut', clearProps: 'boxShadow' });
}
const shake = (el, at, tl) => (tl || gsap).to(el, { keyframes: { x: [0, -7, 7, -5, 5, -2, 0] }, duration: .45, ease: 'none', clearProps: 'transform' }, at);

function myTurn(page) {
  const title = $1(page, '.draw-title'), board = $1(page, '#draw-board');
  gsap.timeline()
    .from(title, { scale: .6, opacity: 0, duration: .45, ease: 'back.out(2.6)', transformOrigin: 'left center', clearProps: CLEAR })
    .add(() => ring(board, '--a1', 2), '-=.1');
}
function result(page, blankId) {
  const tl = gsap.timeline({ delay: .1 });
  const title = $1(page, '.draw-title'), topic = $1(page, ':scope > .draw-topic'), board = $1(page, '#draw-board');
  const rest = $$(page, ':scope > *').filter(el => ![title, topic, board].includes(el) && !el.classList.contains('draw-kicker'));
  gsap.set(rest, { opacity: 0 });
  stamp(title, tl, 0);
  tl.to(page, { keyframes: { y: [0, 6, -3, 1, 0] }, duration: .3, ease: 'none', clearProps: 'transform' })
    .from(topic, { opacity: 0, scale: .9, y: 10, duration: .4, ease: 'back.out(2)', clearProps: CLEAR }, '-=.1')
    .from(board, { opacity: 0, y: 16, duration: .4, clearProps: CLEAR }, '-=.2')
    .to(rest, { opacity: 1, duration: .3, stagger: .05, clearProps: 'opacity' })
    .from($$(page, '.draw-roster .row'), { opacity: 0, x: -18, duration: .3, stagger: .07, clearProps: CLEAR }, '<');
  const blank = blankId && $1(page, `.draw-roster .row[data-pid="${CSS.escape(blankId)}"]`);
  if (blank) {
    blank.classList.add('fx-glow');
    tl.fromTo(blank, { backgroundColor: cssColor('--a1', 0) }, { backgroundColor: cssColor('--a1', .22), duration: .25, yoyo: true, repeat: 1, clearProps: 'backgroundColor' }, '+=.1');
    shake(blank, '<.1', tl);
  }
}

// render() 之后调用：info = { data, history, settingForm, mine }（落地页 data 为空）
function after(page, info) {
  const d = info && info.data;
  const c = d ? {
    landing: false, game: d.game, phase: d.phase, ballot: d.ballot, turn: d.turn,
    page: JSON.stringify([d.game, d.phase, d.ballot, info.history && info.history.game, !!info.settingForm, d.member]),
    players: d.players.map(p => p.id), voted: (d.voted || []).length, mine: !!info.mine, st: statuses(page)
  } : { landing: true, page: 'landing', players: [], st: {} };
  const p = prev; prev = c;
  if (!on() || !page) return;
  if (!p || p.page !== c.page) {
    if (c.landing || !d) { enter(page); return; }
    if (info.history) { result(page, info.history.blank); return; }
    if (c.phase === 'result' && d.result && p && p.game === c.game) { result(page, d.result.blank); return; }
    if (c.phase === 'roles') {
      const card = $1(page, ':scope > .qcard');
      enter(page, [card]);
      if (card) gsap.fromTo(card, { rotationY: 90, scale: .9, opacity: 0, transformPerspective: 800 }, { rotationY: 0, scale: 1, opacity: 1, duration: .65, delay: .1, ease: 'back.out(1.5)', clearProps: CLEAR });
      return;
    }
    if (c.phase === 'draw' && c.mine) { enter(page); myTurn(page); return; }
    if (c.phase === 'discuss' || c.phase === 'vote') {
      const tl = gsap.timeline(); stamp($1(page, '.draw-title'), tl, 0);
      enter(page, [$1(page, '.draw-title')]);
      return;
    }
    enter(page);
    return;
  }
  // 同一阶段里的小变化
  if (c.phase === 'draw' && c.turn !== p.turn) {
    if (c.mine) myTurn(page);
    else gsap.from($1(page, '.draw-title'), { opacity: 0, x: 16, duration: .3, ease: 'power2.out', clearProps: CLEAR });
  }
  c.players.filter(id => !p.players.includes(id)).forEach(id => {
    const row = $1(page, `.draw-roster .row[data-pid="${CSS.escape(id)}"]`);
    if (row) gsap.from(row, { opacity: 0, x: -20, duration: .4, ease: 'back.out(2)', clearProps: CLEAR });
  });
  Object.keys(c.st).forEach(id => {
    if (p.st[id] === undefined || p.st[id] === c.st[id]) return;
    const el = $1(page, `.draw-roster .row[data-pid="${CSS.escape(id)}"] .st`);
    if (el) gsap.from(el, { scale: 1.6, opacity: 0, duration: .35, ease: 'back.out(2.5)', transformOrigin: 'right center', clearProps: CLEAR });
  });
  if (c.voted > (p.voted || 0)) {
    const notes = $$(page, ':scope > .note');
    const el = notes[notes.length - 1];
    if (el) gsap.from(el, { scale: 1.25, duration: .35, ease: 'back.out(2)', clearProps: 'transform' });
  }
}
function toast(el) {
  if (!on() || !el) return;
  gsap.fromTo(el, { xPercent: -50, x: 0, y: -18, opacity: 0 }, { xPercent: -50, y: 0, opacity: 1, duration: .35, ease: 'back.out(2)', clearProps: CLEAR });
}
function dialog(el) {
  if (!on() || !el) return;
  gsap.from(el, { opacity: 0, scale: .9, y: 20, duration: .35, ease: 'back.out(2)', clearProps: CLEAR });
}
// 倒计时最后 5 秒每秒跳一下
function timer(el, text) {
  const m = /(\d+)/.exec(text || ''), sec = m ? +m[1] : null;
  const changed = sec !== lastSec; lastSec = sec;
  if (!on() || !el || !changed || sec === null || sec < 1 || sec > 5) return;
  gsap.fromTo(el, { scale: 1.35 }, { scale: 1, duration: .4, ease: 'power2.out', clearProps: 'transform' });
}

window.LdcDrawMotion = { after, toast, dialog, timer };
})();
