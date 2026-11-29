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

function layer(css) {
  const el = document.createElement('div');
  el.setAttribute('aria-hidden', 'true');
  el.style.cssText = 'position:fixed;inset:0;z-index:60;pointer-events:none;' + (css || '');
  document.body.appendChild(el);
  return el;
}
const drop = el => { if (el.parentNode) el.parentNode.removeChild(el); };
const COUNT = 2.4;
function countdown() {
  const el = layer('display:grid;place-items:center;background:color-mix(in srgb,var(--bg-solid) 78%,transparent)');
  el.innerHTML = ['3', '2', '1', '开始！'].map((t, i) => `<b style="grid-area:1/1;opacity:0;line-height:1;font-family:var(--disp);font-weight:var(--disp-w);font-size:${i === 3 ? 64 : 120}px;color:var(${i === 3 ? '--a1' : '--a2'})">${t}</b>`).join('');
  const nums = $$(el, 'b');
  const tl = gsap.timeline({ onComplete: () => drop(el) });
  nums.forEach((n, i) => {
    const last = i === nums.length - 1;
    tl.fromTo(n, { scale: 2.4, opacity: 0 }, { scale: 1, opacity: 1, duration: .28, ease: 'back.out(2.4)' }, i ? '>' : 0)
      .to(n, { scale: last ? 1.5 : .6, opacity: 0, duration: last ? .35 : .22, ease: 'power2.in' }, '+=.25');
  });
  tl.to(el, { opacity: 0, duration: .2 }, '-=.2');
  return tl;
}
function confetti(delay = 0) {
  const el = layer('overflow:hidden');
  const colors = ['--a1', '--a2', '--a3'].map(v => cssColor(v, 1)).concat(['#FFD25A', '#ffffff']);
  const W = window.innerWidth, H = window.innerHeight, n = Math.round(Math.min(90, Math.max(50, W / 6)));
  const tl = gsap.timeline({ delay, onComplete: () => drop(el) });
  for (let i = 0; i < n; i++) {
    const p = document.createElement('i'), w = 6 + Math.random() * 6;
    p.style.cssText = `position:absolute;top:0;left:${Math.random() * W}px;width:${w}px;height:${w * (1.3 + Math.random())}px;background:${colors[i % colors.length]};border-radius:${Math.random() < .3 ? '50%' : '2px'}`;
    el.appendChild(p);
    tl.fromTo(p, { y: -30 - Math.random() * 120, rotation: Math.random() * 360 },
      { y: H + 40, x: (Math.random() - .5) * 160, rotation: '+=' + (360 + Math.random() * 540), rotationX: 720 * Math.random(), duration: 1.6 + Math.random() * 1.2, ease: 'power1.in' }, Math.random() * .5);
  }
}
// 惩罚抽签：高亮在名字之间跳，越跳越慢，停在 target 上
function spin(chips, target) {
  return new Promise(res => {
    const mark = i => chips.forEach((c, j) => c.classList.toggle('on', j === i));
    if (!on() || chips.length < 2) { mark(target); res(); return; }
    const steps = chips.length * 3 + target;
    let i = 0;
    const next = () => {
      mark(i % chips.length);
      if (i >= steps) {
        gsap.fromTo(chips[target], { scale: 1.35 }, { scale: 1, duration: .45, ease: 'back.out(3)', clearProps: 'transform' });
        res(); return;
      }
      const t = i / steps;
      i++;
      setTimeout(next, 50 + 380 * t * t * t);
    };
    next();
  });
}

function myTurn(page) {
  const title = $1(page, '.draw-title'), board = $1(page, '#draw-board');
  gsap.timeline()
    .from(title, { scale: .6, opacity: 0, duration: .45, ease: 'back.out(2.6)', transformOrigin: 'left center', clearProps: CLEAR })
    .add(() => ring(board, '--a1', 2), '-=.1');
}
// 揭晓：先压暗整页，聚光灯在名单上一个个扫过，最后停在空白画家身上
function spotlight(page, blankId, then) {
  const rows = $$(page, '.draw-roster .row[data-pid]');
  const blank = rows.find(r => r.dataset.pid === blankId);
  if (!blank || rows.length < 2) { then(); return; }
  blank.scrollIntoView({ block: 'center', behavior: 'instant' });
  const el = document.createElement('div');
  el.setAttribute('aria-hidden', 'true');
  el.style.cssText = 'position:fixed;inset:0;z-index:60;pointer-events:none;opacity:0';
  document.body.appendChild(el);
  // 光圈是一条横向的椭圆，刚好罩住一整行
  const pos = r => { const b = r.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2, rx: b.width / 2 + 14, ry: b.height * .8 }; };
  const light = pos(rows[0]);
  const paint = () => { el.style.background = `radial-gradient(${light.rx}px ${light.ry}px at ${light.x}px ${light.y}px, transparent 72%, rgba(5,3,12,.82) 100%)`; };
  paint();
  const tl = gsap.timeline({ onUpdate: paint, onComplete: () => { if (el.parentNode) el.parentNode.removeChild(el); } });
  tl.to(el, { opacity: 1, duration: .35 });
  // 来回扫一遍（多扫几个人，制造悬念），最后落到空白画家
  const path = rows.concat(rows.slice(0, -1).reverse()).slice(0, Math.min(rows.length * 2 - 1, 7));
  path.forEach(r => { const q = pos(r); tl.to(light, { x: q.x, y: q.y, duration: .22, ease: 'sine.inOut' }); });
  const q = pos(blank);
  tl.to(light, { x: q.x, y: q.y, duration: .35, ease: 'power2.out' })
    .to(light, { rx: q.rx + 18, ry: q.ry * 1.25, duration: .3, ease: 'back.out(2)' }, '+=.15')
    .to(blank, { scale: 1.06, duration: .18, yoyo: true, repeat: 3, ease: 'sine.inOut', clearProps: 'transform' }, '<')
    .to(el, { opacity: 0, duration: .4 }, '+=.5')
    .call(then);
}
function voteStamp(name) {
  if (!on() || !name) return;
  const el = document.createElement('div');
  el.setAttribute('aria-hidden', 'true');
  el.style.cssText = 'position:fixed;inset:0;z-index:60;pointer-events:none;display:grid;place-items:center;padding:24px';
  const card = document.createElement('div');
  card.style.cssText = 'border:4px double var(--a1);border-radius:14px;padding:10px 26px 12px;text-align:center;color:var(--a1);background:color-mix(in srgb,var(--bg-solid) 82%,transparent);box-shadow:0 12px 40px #0004;max-width:100%';
  card.innerHTML = '<small style="display:block;font-size:14px;letter-spacing:.4em;padding-left:.4em;font-weight:700">投给</small><b style="display:block;font-family:var(--disp);font-weight:var(--disp-w);font-size:40px;line-height:1.15;overflow-wrap:anywhere"></b>';
  card.querySelector('b').textContent = name;
  el.appendChild(card); document.body.appendChild(el);
  gsap.timeline({ onComplete: () => { if (el.parentNode) el.parentNode.removeChild(el); } })
    .fromTo(card, { scale: 2.6, rotation: -2, opacity: 0 }, { scale: 1, rotation: -9, opacity: 1, duration: .32, ease: 'power4.in' })
    .to(card, { opacity: 0, scale: .92, duration: .35, ease: 'power2.in' }, '+=.6');
}
function result(page, blankId, live) {
  if (live) {
    // 名单、题目先藏起来（题目那行写着空白画家是谁），聚光灯落定后再揭晓
    const hide = $$(page, ':scope > *');
    gsap.set(hide, { opacity: 0 });
    // 揭晓完撒彩带
    gsap.set($1(page, '.draw-roster'), { opacity: 1 });
    gsap.set($$(page, '.draw-roster .st'), { opacity: 0 });
    spotlight(page, blankId, () => { gsap.set(hide, { clearProps: 'opacity' }); gsap.set($$(page, '.draw-roster .st'), { clearProps: 'opacity' }); result(page, blankId, false); confetti(.3); });
    return;
  }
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

// 开局按钮从灰变亮：弹一下，外圈闪两次光，告诉大家可以开始了
let startPrev = {};
function readyPop(b) {
  gsap.timeline()
    .fromTo(b, { scale: 1 }, { scale: 1.08, duration: .18, ease: 'power2.out', yoyo: true, repeat: 1, clearProps: 'transform' })
    .fromTo(b, { boxShadow: `0 0 0 0 ${cssColor('--a2', .75)}` }, { boxShadow: `0 0 0 16px ${cssColor('--a2', 0)}`, duration: .7, ease: 'power2.out', repeat: 1, clearProps: 'boxShadow' }, 0);
}
function startWatch(root, sel, same) {
  const now = {};
  $$(root, sel).forEach(b => {
    const k = (b.dataset.act || b.dataset.draw) + (b.dataset.mode || '');
    now[k] = b.disabled;
    if (same && on() && startPrev[k] === true && !b.disabled) readyPop(b);
  });
  startPrev = now;
}
function after(page, info) {
  const d = info && info.data;
  const c = d ? {
    landing: false, game: d.game, phase: d.phase, ballot: d.ballot, turn: d.turn,
    page: JSON.stringify([d.game, d.phase, d.ballot, info.history && info.history.game, !!info.settingForm, d.member]),
    players: d.players.map(p => p.id), voted: (d.voted || []).length, mine: !!info.mine, st: statuses(page)
  } : { landing: true, page: 'landing', players: [], st: {} };
  const p = prev; prev = c;
  if (page) startWatch(page, 'button[data-draw="start"]', p && !p.landing && !c.landing && p.game === c.game);
  if (!on() || !page) return;
  if (!p || p.page !== c.page) {
    if (c.landing || !d) { enter(page); return; }
    if (info.history) { result(page, info.history.blank); return; }
    if (c.phase === 'result' && d.result && p && p.game === c.game) { result(page, d.result.blank, true); return; }
    if (c.phase === 'roles') {
      const card = $1(page, ':scope > .qcard');
      // 刚从大厅开局：先倒数 3 2 1，再发身份
      const fresh = p && p.phase === 'lobby', wait = fresh ? COUNT - .2 : .1;
      if (fresh) { const items = $$(page, ':scope > *'); gsap.set(items, { opacity: 0 }); countdown(); gsap.delayedCall(wait - .1, () => gsap.set(items.filter(x => x !== card), { clearProps: 'opacity' })); }
      gsap.delayedCall(wait - .1, () => enter(page, [card]));
      // 发身份：和主站一样，卡片从右上角转着飞进来，落定后翻一下面
      if (card) gsap.timeline({ delay: wait })
        .fromTo(card, { x: () => window.innerWidth * .7, y: () => -window.innerHeight * .6, rotation: 38, scale: .7, opacity: 0 },
          { x: 0, y: 0, rotation: 0, scale: 1, opacity: 1, duration: .6, ease: 'power3.out' })
        .to(card, { scaleX: 0, duration: .13, ease: 'power1.in' })
        .to(card, { scaleX: 1, duration: .2, ease: 'back.out(2)', clearProps: CLEAR });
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

window.LdcDrawMotion = { after, toast, dialog, timer, voteStamp, spin };
})();
