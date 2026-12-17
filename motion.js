// 来点刺激的 · 动画（GSAP，vendor/gsap.min.js）
// 页面每次收到新数据都会整页重画，所以动画只在「状态刚变的那一下」播一次：
// render() 之后调用 LdcMotion.run()，和上一次画出来的状态比，变了什么就播什么。
// 用 opacity 而不是 visibility，保证动画中途文字照样读得到；系统开了「减弱动态效果」就全部不播。
(() => {
'use strict';
const gsap = window.gsap;
const reduce = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
const on = () => !!gsap && !reduce.matches;
const $$ = (root, s) => (root ? [...root.querySelectorAll(s)] : []);
const $1 = (root, s) => (root ? root.querySelector(s) : null);
const CLEAR = 'opacity,transform';
// 模拟模式（?mock=1&p=B）下一个标签页里可能并排放好几个玩家（多人测试页），它们共用同一份 sessionStorage，按玩家分开存
const SS = (() => { const q = new URLSearchParams(location.search); return q.has('mock') && q.get('p') ? '_p' + q.get('p') : ''; })();
let helpers = { pname: id => id };
let prev = null, prevOverlay = { sheet: null, menu: false }, lastLen = 0, prevModal = false;

const MOON = '<svg viewBox="0 0 60 60" aria-hidden="true"><path d="M38 4a27 27 0 1 0 18 42A23 23 0 0 1 38 4z" fill="#FFD25A"/></svg>';
const SUN = '<svg viewBox="0 0 60 60" aria-hidden="true"><circle cx="30" cy="30" r="12" fill="#FFD25A"/><g stroke="#FFD25A" stroke-width="4" stroke-linecap="round">'
  + [0, 45, 90, 135, 180, 225, 270, 315].map(a => { const r = a * Math.PI / 180; return `<line x1="${30 + 19 * Math.cos(r)}" y1="${30 + 19 * Math.sin(r)}" x2="${30 + 26 * Math.cos(r)}" y2="${30 + 26 * Math.sin(r)}"/>`; }).join('')
  + '</g></svg>';

function fxLayer() {
  let el = document.getElementById('fx');
  if (!el) { el = document.createElement('div'); el.id = 'fx'; el.setAttribute('aria-hidden', 'true'); document.body.appendChild(el); }
  return el;
}
function cssColor(name, alpha) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const m = /^#([0-9a-f]{6})/i.exec(v);
  if (!m) return `rgba(255,255,255,${alpha})`;
  const n = parseInt(m[1], 16);
  return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${alpha})`;
}
const shake = (el, at, tl) => (tl || gsap).to(el, { keyframes: { x: [0, -7, 7, -5, 5, -2, 0] }, duration: .45, ease: 'none', clearProps: 'transform' }, at);
const flash = (tl, el, color, at) => {
  el.classList.add('fx-glow');
  tl.fromTo(el, { backgroundColor: cssColor(color, 0) }, { backgroundColor: cssColor(color, .22), duration: .25, yoyo: true, repeat: 1, clearProps: 'backgroundColor' }, at);
};
// 数字从 0 跳到最终值（保留原来的正负号写法）
function countUp(tl, el, at, dur = .6) {
  const text = el.textContent.trim(), m = /^([+\-−]?)(\d+)$/.exec(text);
  if (!m) return;
  const to = +m[2], o = { v: 0 };
  const show = v => { el.textContent = (v ? m[1] : '') + v; };
  show(0);
  tl.to(o, { v: to, duration: dur, ease: 'power1.out', onUpdate: () => show(Math.round(o.v)), onComplete: () => { el.textContent = text; } }, at);
}

// ---------- 状态快照 ----------
function snap(S) {
  const d = S.data, s = (d && d.state) || {}, me = d && d.me;
  const g = S.view === 'room' ? ((s.where || {})[me] || null) : null;
  const dc = s.dice || {}, t = s.truth || {}, k = s.king || {}, b = s.bluff || {}, u = s.undercover || {}, w = s.werewolf || {};
  let phase = null;
  if (g === 'dice') phase = [dc.phase, dc.round];
  else if (g === 'truth') phase = [t.phase, t.q && (t.q.id || t.q.text)];
  else if (g === 'king') phase = [k.phase, k.round, k.key, k.king];
  else if (g === 'bluff') phase = [b.phase, b.round];
  else if (g === 'undercover') phase = [u.phase, u.round, u.runoff];
  else if (g === 'werewolf') phase = [w.phase, w.game_no, w.night_no, w.step, w.runoff];
  return {
    me: !!S.me, view: S.view, code: S.code, game: g, page: JSON.stringify([S.view, S.code, g, phase, !!S.me]),
    players: ((d && d.players) || []).map(p => p.id),
    diceDone: dc.done || [], dicePhase: dc.phase,
    truthQ: t.phase === 'question' && t.q ? (t.q.id || t.q.text) : null,
    king: k.king, kingRound: k.round, kingPhase: k.phase,
    kingIds: k.phase === 'command' && k.king ? ((d && d.players) || []).map(p => p.id).filter(id => id === k.king || (k.numbers || {})[id] || (s.where || {})[id] === 'king') : [],
    kingMyNum: (k.numbers || {})[me] || null, kingNums: k.numbers || {}, meId: me, kingMode: k.mode,
    bPhase: b.phase, bRound: b.round, bVoid: !!b.void, warned: b.warned || [], bScores: b.scores || {},
    uPrev: u.phase,
    uPhase: u.phase, uRound: u.round, uAlive: u.alive || [],
    wPhase: w.phase, wGame: w.game_no, wNight: w.night_no, wAlive: w.alive || [],
    invite: s.invite && s.invite.at,
    paused: !!s.paused && !!g && s.paused_game === g
  };
}

// ---------- 通用进场 ----------
function enter(root, skip) {
  const items = $$(root, 'main.screen > *').filter(el => !skip || !skip.some(s => el === s || el.contains(s)));
  if (!items.length) return;
  gsap.from(items, { opacity: 0, y: 14, duration: .35, stagger: .04, ease: 'power2.out', clearProps: CLEAR });
}
function homeIn(root) {
  const tl = gsap.timeline({ defaults: { ease: 'power3.out', clearProps: CLEAR } });
  tl.from($$(root, '.home-title'), { opacity: 0, y: -18, scale: .94, duration: .6 })
    .from($$(root, '.home-sub'), { opacity: 0, y: 8, duration: .4 }, '-=.3')
    .from($$(root, 'main.screen > .push > *, main.screen > :not(.home-title):not(.home-sub):not(.push)'), { opacity: 0, y: 16, duration: .4, stagger: .05 }, '-=.2');
}
function lobbyIn(root, opts = {}) {
  const tl = gsap.timeline({ paused: !!opts.paused, defaults: { ease: 'power3.out', clearProps: CLEAR } });
  if (!opts.skipNo) tl.from($$(root, '.room-no'), { opacity: 0, y: 18, scale: .92, duration: .55 });
  tl.from($$(root, '.share .chip'), { opacity: 0, y: 10, stagger: .06, duration: .3 }, '-=.3')
    .from($$(root, '.people .p'), { scale: 0, duration: .45, ease: 'back.out(2.2)', stagger: { each: .06, amount: .5 } }, '-=.2')
    .from($$(root, '.games > *'), { opacity: 0, y: 26, duration: .45, stagger: .05 }, '-=.3')
    .from($$(root, '.foot, .install-guide-tip, .install-guide-short'), { opacity: 0, duration: .3 }, '-=.2');
  return tl;
}

// ---------- 个人中心：顶栏的小头像飞出来变成大头像，其余内容依次进场 ----------
let meFromRect = null;
function meFrom(el) { const r = el && el.getBoundingClientRect(); meFromRect = r && r.width ? r : null; }
function meIn(root) {
  const from = meFromRect; meFromRect = null;
  const av = $1(root, '.me-av > i'), tl = gsap.timeline({ defaults: { ease: 'power3.out', clearProps: CLEAR } });
  tl.from($$(root, '.topbar > *'), { opacity: 0, x: -14, duration: .3 }, 0);
  if (av && from) {
    const to = av.getBoundingClientRect();
    tl.fromTo(av, { x: from.left + from.width / 2 - (to.left + to.width / 2), y: from.top + from.height / 2 - (to.top + to.height / 2), scale: from.width / to.width },
      { x: 0, y: 0, scale: 1, duration: .6, ease: 'expo.inOut' }, 0)
      .to(av, { scale: 1.12, duration: .12, yoyo: true, repeat: 1, ease: 'power1.out', clearProps: 'transform' }, .6);
  } else if (av) tl.from(av, { scale: 0, duration: .5, ease: 'back.out(2.2)' }, 0);
  tl.from($$(root, '.me-id h1, .me-head .chip, .me-av > span'), { opacity: 0, x: 24, duration: .45, stagger: .06 }, .3);
  const stats = $$(root, '.me-stats > div');
  tl.from(stats, { opacity: 0, y: 22, scale: .9, duration: .45, stagger: .07, ease: 'back.out(1.8)' }, .45);
  stats.forEach((s, i) => { const b = $1(s, 'b'); if (b) countUp(tl, b, .5 + i * .07, .7); });
  tl.from($$(root, '.me-page > section > .me-cap'), { opacity: 0, x: -12, duration: .35, stagger: .08 }, .55);
  const end = Math.min(podiumIn(tl, $1(root, '.me-page .board'), .55), 1);
  tl.from($$(root, '.me-skins button'), { opacity: 0, scale: .6, rotation: -8, duration: .45, stagger: .04, ease: 'back.out(2.4)' }, end)
    .from($$(root, '.me-rows > *, .me-leave'), { opacity: 0, y: 14, duration: .35, stagger: .05 }, end + .15);
}
// 结算页「你赢了」像盖章一样砸下来；「你输了」掉下来晃一下
function mineIn(el) {
  if (!el) return;
  if (el.classList.contains('win')) gsap.timeline({ delay: .25 })
    .from(el, { opacity: 0, scale: 2.6, rotation: -14, duration: .3, ease: 'power4.in', clearProps: CLEAR })
    .to(el, { scale: 1.08, duration: .1, yoyo: true, repeat: 1, ease: 'power1.out', clearProps: 'transform' });
  else gsap.timeline({ delay: .25 })
    .from(el, { opacity: 0, y: -40, duration: .45, ease: 'bounce.out', clearProps: CLEAR })
    .to(el, { rotation: -4, duration: .12, yoyo: true, repeat: 3, ease: 'sine.inOut', clearProps: 'transform' });
}
// 换了头像：翻一圈换上新的
function avSwap(el) {
  if (!on() || !el) return;
  gsap.fromTo(el, { rotationY: -180, scale: .7 }, { rotationY: 0, scale: 1, duration: .6, ease: 'back.out(1.8)', transformPerspective: 400, clearProps: 'transform' });
}
// 从个人中心返回：页面从左边滑回来，个人中心按钮弹一下
function meOut(root) {
  backIn(root);
  gsap.from($$(root, '[data-act="me"]'), { scale: 1.25, duration: .45, ease: 'back.out(3)', clearProps: 'transform' });
}
// 回到上一页（大厅 / 游戏）：整页一起从左边快速滑回来
function backIn(root) {
  gsap.fromTo($$(root, 'main.screen'), { opacity: 0, x: -36 }, { opacity: 1, x: 0, duration: .3, ease: 'power3.out', clearProps: CLEAR });
}

// ---------- 胜负揭晓：从上面撒彩带 ----------
function confetti(delay = 0, count = 0) {
  const el = document.createElement('div');
  el.className = 'fx-confetti';
  fxLayer().appendChild(el);
  const colors = ['--a1', '--a2', '--a3'].map(v => cssColor(v, 1)).concat(['#FFD25A', '#ffffff']);
  const W = window.innerWidth, H = window.innerHeight, n = count || Math.round(Math.min(90, Math.max(50, W / 6)));
  const tl = gsap.timeline({ delay, onComplete: () => { if (el.parentNode) el.parentNode.removeChild(el); } });
  for (let i = 0; i < n; i++) {
    const p = document.createElement('i');
    const w = 6 + Math.random() * 6;
    p.style.cssText = `left:${Math.random() * W}px;width:${w}px;height:${w * (1.3 + Math.random())}px;background:${colors[i % colors.length]};border-radius:${Math.random() < .3 ? '50%' : '2px'}`;
    el.appendChild(p);
    tl.fromTo(p, { y: -30 - Math.random() * 120, rotation: Math.random() * 360, rotationX: 0 },
      { y: H + 40, x: (Math.random() - .5) * 160, rotation: '+=' + (360 + Math.random() * 540), rotationX: 720 * Math.random(),
        duration: 1.6 + Math.random() * 1.2, ease: 'power1.in' }, Math.random() * .5);
  }
}

// 赢了的人（谁是卧底、狼人杀、瞎掰王每轮加分的人和最终第一名）：结算页停着的时候彩带一直往下飘；离开结算页、或者输了就没有
let rainTimer = null;
function rain(root) {
  if (rainTimer || !on() || !$1(root, '[data-win]')) return;
  const W = window.innerWidth, n = Math.round(Math.min(18, Math.max(10, W / 30)));
  rainTimer = setInterval(() => {
    if (!document.querySelector('#app [data-win]')) { clearInterval(rainTimer); rainTimer = null; return; }
    if (document.visibilityState === 'visible') confetti(0, n);
  }, 900);
}

// ---------- 警告牌：一张黄牌飞到被警告的人身上 ----------
function yellowCard(name, target) {
  const el = document.createElement('div');
  el.className = 'fx-yellow';
  el.innerHTML = '<i></i><span></span>';
  $1(el, 'span').textContent = '警告 · ' + name;
  fxLayer().appendChild(el);
  const card = $1(el, 'i'), label = $1(el, 'span');
  const W = window.innerWidth, H = window.innerHeight;
  let tx = W / 2, ty = H / 2;
  if (target) { const r = target.getBoundingClientRect(); if (r.bottom > 0 && r.top < H) { tx = r.left + r.width / 2; ty = r.top + r.height / 2; } }
  gsap.set(card, { left: tx - 17, top: ty - 23 });
  gsap.set(label, { left: tx, top: ty + 34, xPercent: -50 });
  const tl = gsap.timeline({ onComplete: () => { if (el.parentNode) el.parentNode.removeChild(el); } });
  tl.fromTo(card, { x: W / 2 - tx, y: H - ty + 60, rotation: 540, scale: 1.4 }, { x: 0, y: 0, rotation: -10, scale: 1, duration: .55, ease: 'power3.out' })
    .to(card, { scale: 1.25, duration: .08, yoyo: true, repeat: 1 })
    .fromTo(label, { opacity: 0, y: -6 }, { opacity: 1, y: 0, duration: .2 }, '<')
    .to([card, label], { opacity: 0, duration: .35 }, '+=.7');
  return tl;
}

// ---------- 瞎掰王：大聪明点人 / 发警告牌（只在大聪明自己手机上） ----------
let localWarn = null;   // 自己刚发出的那张：{ id, at }，用来让状态更新时不再重复播全屏黄牌
// 那张黄牌现在在哪：停在某人身边，或者牌堆最上面
const warnCard = root => $1(root, '.wpark') || $$(root, '.wdeck i:not(.empty)').pop();
const warnRect = root => { const el = warnCard(root); return el ? el.getBoundingClientRect() : null; };
// 页面重画后，把黄牌从原来的位置（from）挪到新位置：停到选中的人身边，或者回到牌堆
function warnMove(root, from, how) {
  if (!on() || !from) return;
  const el = warnCard(root);
  if (!el) return;
  const to = el.getBoundingClientRect();
  const dx = from.left + from.width / 2 - (to.left + to.width / 2), dy = from.top + from.height / 2 - (to.top + to.height / 2);
  const far = Math.hypot(dx, dy) > 30;
  gsap.from(el, { x: dx, y: dy, scale: from.width / to.width, rotation: far ? '-=200' : '+=0', duration: far ? .5 : .3,
    ease: how === 'drop' ? 'back.out(2.2)' : 'power3.out', clearProps: 'transform' });
  const chip = el.closest('.wchip');
  if (chip) {   // 落到某人身边：TA 弹一下，一圈黄光
    gsap.from(chip, { scale: .9, duration: .45, delay: far ? .25 : 0, ease: 'back.out(3)', clearProps: 'scale' });
    gsap.fromTo(chip, { boxShadow: '0 0 0 0 rgba(255,210,90,.85)' }, { boxShadow: '0 0 0 12px rgba(255,210,90,0)', delay: far ? .25 : 0, duration: .55, ease: 'power2.out', clearProps: 'boxShadow' });
    const btn = $1(root, '.wbtn');
    if (btn) gsap.fromTo(btn, { scale: .96 }, { scale: 1, duration: .4, ease: 'back.out(3)', clearProps: 'scale' });
  }
}
function warnSend(root, id) {
  if (!on()) return;
  const chip = $1(root, `.wchip[data-pid="${CSS.escape(id)}"]`), src = warnCard(root);
  if (!chip || !src) return;
  const a = src.getBoundingClientRect();
  const card = document.createElement('div');
  card.className = 'fx-wfly';
  fxLayer().appendChild(card);
  gsap.set(card, { left: a.left, top: a.top, width: a.width, height: a.height, rotation: 14 });
  gsap.set(src, { opacity: 0 });
  const land = .5;
  localWarn = { id, at: performance.now() + land * 1000 };
  const tl = gsap.timeline({ onComplete: () => card.remove() });
  // 举起来，再重重拍到那个人身上
  tl.to(card, { scale: 1.9, y: -34, rotation: -12, duration: .26, ease: 'power2.out' })
    .to(card, { scale: .9, y: 4, rotation: 16, duration: land - .26, ease: 'power4.in' })
    .add(() => {
      const el = $1(root, `.wchip[data-pid="${CSS.escape(id)}"]`) || chip;
      shake(el);
      gsap.fromTo(el, { backgroundColor: 'rgba(255,210,90,.7)' }, { backgroundColor: 'rgba(255,210,90,0)', duration: .6, ease: 'power2.out', clearProps: 'backgroundColor' });
      ring(el);
    }, land)
    .to(card, { scale: .5, opacity: 0, duration: .18 }, land);
}
// 被瞄准的人：一张大黄牌「啪」地拍到屏幕上，屏幕一震，再缩进提示条里
function aimIn(el) {
  if (!el) return;
  const tag = $1(el, '.wtag');
  if (!on() || !tag) { if (window.LdcSound) LdcSound.play('slam'); return; }
  const W = window.innerWidth, H = window.innerHeight;
  const box = document.createElement('div');
  box.className = 'fx-slam';
  box.innerHTML = '<b></b><i>?</i>';
  fxLayer().appendChild(box);
  const flash = $1(box, 'b'), card = $1(box, 'i');
  const cw = Math.min(150, W * .36), ch = cw * 1.4;
  gsap.set(card, { left: W / 2 - cw / 2, top: H * .42 - ch / 2, width: cw, height: ch, fontSize: cw * .62 });
  gsap.set(tag, { opacity: 0 });
  const t = tag.getBoundingClientRect(), app = document.getElementById('app');
  const tl = gsap.timeline({ onComplete: () => { box.remove(); gsap.set(tag, { clearProps: 'opacity' }); } });
  // 从镜头前砸下来
  tl.fromTo(card, { scale: 3.4, rotation: -32, opacity: 0 }, { scale: 1, rotation: -9, opacity: 1, duration: .2, ease: 'power4.in' })
    .add(() => {
      if (window.LdcSound) LdcSound.play('slam');
      if (navigator.vibrate) try { navigator.vibrate(60); } catch (e) {}
      if (app) gsap.to(app, { keyframes: { x: [0, -14, 12, -9, 7, -4, 2, 0], y: [0, 6, -5, 4, -2, 1, 0, 0] }, duration: .42, ease: 'none', onComplete: () => gsap.set(app, { clearProps: 'transform' }) });
    })
    .fromTo(flash, { opacity: .85 }, { opacity: 0, duration: .5, ease: 'power2.out' }, '<')
    .to(card, { scale: 1.12, duration: .07, yoyo: true, repeat: 1, ease: 'power1.out' }, '<')
    .add(() => ring(card), '<')
    // 停一下，晃两下
    .to(card, { keyframes: { rotation: [-9, 4, -6, 2, -4] }, duration: .55, ease: 'none' })
    // 缩进提示条里那张小黄牌
    .to(card, { x: t.left + t.width / 2 - W / 2, y: t.top + t.height / 2 - H * .42,
      scale: t.width / cw, rotation: -12, duration: .38, ease: 'power3.in' })
    .add(() => {
      gsap.set(tag, { opacity: 1 });
      gsap.fromTo(el, { scale: 1.04 }, { scale: 1, duration: .35, ease: 'back.out(3)', clearProps: 'scale' });
      gsap.fromTo(el, { boxShadow: '0 0 0 0 rgba(255,210,90,.9)' }, { boxShadow: '0 0 0 14px rgba(255,210,90,0)', duration: .6, ease: 'power2.out', clearProps: 'boxShadow' });
    })
    .set(card, { opacity: 0 });
}
// 落点一圈黄色冲击波
function ring(el) {
  const r = el.getBoundingClientRect(), o = document.createElement('div');
  o.className = 'fx-wfly';
  Object.assign(o.style, { background: 'none', borderRadius: '999px', borderWidth: '3px', boxShadow: 'none' });
  fxLayer().appendChild(o);
  gsap.set(o, { left: r.left, top: r.top, width: r.width, height: r.height });
  gsap.fromTo(o, { scale: 1, opacity: .9 }, { scale: 1.25, opacity: 0, duration: .45, ease: 'power2.out', onComplete: () => o.remove() });
}

// ---------- 真心话大冒险：几张牌洗一下，再抽出最上面一张 ----------
function shuffleDraw(card) {
  if (!card) return;
  const r = card.getBoundingClientRect();
  const el = document.createElement('div');
  el.className = 'fx-deck';
  fxLayer().appendChild(el);
  const ghosts = [0, 1, 2].map(i => {
    const g = document.createElement('i');
    g.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${Math.min(r.height, 220)}px`;
    el.appendChild(g); return g;
  });
  gsap.set(card, { opacity: 0 });
  const tl = gsap.timeline({ onComplete: () => { if (el.parentNode) el.parentNode.removeChild(el); } });
  tl.from(ghosts, { y: -40, opacity: 0, duration: .25, stagger: .05, ease: 'power2.out' });
  [[-70, 70, 0], [70, -70, 0]].forEach(xs => {
    tl.to(ghosts, { x: i => xs[i], rotation: i => xs[i] / 10, duration: .14, ease: 'power1.inOut' })
      .to(ghosts, { x: 0, rotation: 0, duration: .14, ease: 'power1.inOut' });
  });
  tl.to(ghosts[2], { y: -26, duration: .12 })
    .to(ghosts, { opacity: 0, duration: .15 })
    .fromTo(card, { rotationY: -90, opacity: 0, transformPerspective: 900 },
      { rotationY: 0, opacity: 1, duration: .45, ease: 'back.out(1.6)', clearProps: CLEAR }, '<');
}

// ---------- 分数：从旧分跳到新分，旁边飘一个 +1 / −1 ----------
function scoreFloat(root, tl, before, at) {
  $$(root, '.bscore[data-pid]').forEach(row => {
    const n = $1(row, '.n'); if (!n) return;
    const to = +n.textContent.replace('−', '-'), from = +(before[row.dataset.pid] || 0), d = to - from;
    if (!d || isNaN(to)) return;
    const o = { v: from };
    n.textContent = String(from);
    tl.to(o, { v: to, duration: .6, ease: 'power1.out', onUpdate: () => { n.textContent = String(Math.round(o.v)); }, onComplete: () => { n.textContent = String(to); } }, at);
    const tag = document.createElement('span');
    tag.className = 'fx-delta ' + (d > 0 ? 'up' : 'down');
    tag.textContent = (d > 0 ? '+' : '−') + Math.abs(d);
    row.style.position = 'relative';
    row.appendChild(tag);
    tl.fromTo(tag, { opacity: 0, y: 6 }, { opacity: 1, y: -6, duration: .25 }, at)
      .to(tag, { opacity: 0, y: -30, duration: .6, ease: 'power1.in', onComplete: () => tag.remove() }, at + .9);
  });
}

// ---------- 大厅 → 游戏：点的那张游戏卡放大铺满屏幕，再淡出露出游戏页 ----------
let zoomFrom = null;
function markGame(card) {
  if (!card) { zoomFrom = null; return; }
  const cs = getComputedStyle(card), k = card.querySelector('.k');
  zoomFrom = { t: Date.now(), rect: card.getBoundingClientRect(), bg: cs.backgroundColor, radius: cs.borderRadius,
    border: cs.borderColor, glyph: k ? k.textContent : '', glyphColor: k ? getComputedStyle(k).color : '' };
}
function cardZoom(root) {
  const z = zoomFrom; zoomFrom = null;
  const el = document.createElement('div');
  el.className = 'fx-zoom';
  el.innerHTML = `<b>${z.glyph.replace(/[<>&"]/g, '')}</b>`;
  // 卡片本身可能半透明，底下垫一层页面底色
  el.style.cssText = `left:${z.rect.left}px;top:${z.rect.top}px;width:${z.rect.width}px;height:${z.rect.height}px;border-radius:${z.radius};border-color:${z.border}`;
  el.style.setProperty('--zbg', z.bg);
  $1(el, 'b').style.color = z.glyphColor;
  fxLayer().appendChild(el);
  const items = $$(root, 'main.screen > *');
  gsap.timeline({ onComplete: () => { if (el.parentNode) el.parentNode.removeChild(el); } })
    .to(el, { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight, borderRadius: 0, duration: .45, ease: 'power3.inOut' })
    .to($1(el, 'b'), { scale: 3.2, duration: .45, ease: 'power3.inOut' }, 0)
    .to($1(el, 'b'), { scale: 4, opacity: 0, duration: .3, ease: 'power2.in' })
    .to(el, { opacity: 0, duration: .35, ease: 'power2.out' }, '<.05')
    .fromTo(items, { y: 14, opacity: 0 }, { y: 0, opacity: 1, duration: .35, stagger: .04, ease: 'power2.out', clearProps: CLEAR, immediateRender: true }, '<');
}

// ---------- 投票：屏幕中间盖一个章 ----------
function voteStamp(name) {
  if (!on() || !name) return;
  const el = document.createElement('div');
  el.className = 'fx-stamp';
  el.innerHTML = '<div><small>投给</small><b></b></div>';
  $1(el, 'b').textContent = name;
  fxLayer().appendChild(el);
  const card = $1(el, 'div'), app = document.getElementById('app');
  const tl = gsap.timeline({ onComplete: () => { if (el.parentNode) el.parentNode.removeChild(el); } });
  tl.fromTo(card, { scale: 2.6, rotation: -2, opacity: 0 }, { scale: 1, rotation: -9, opacity: 1, duration: .32, ease: 'power4.in' });
  if (app) tl.to(app, { keyframes: { y: [0, 7, -3, 1, 0] }, duration: .28, ease: 'none', clearProps: 'transform' });
  tl.to(card, { opacity: 0, scale: .92, duration: .35, ease: 'power2.in' }, '+=.55');
}

// ---------- 离开房间：门关上，换到首页后再拉开 ----------
function doorHalves(text) {
  const el = document.createElement('div');
  el.className = 'fx-door';
  el.innerHTML = '<i class="fx-door-l"></i><i class="fx-door-r"></i><div class="fx-door-no"><small></small></div>';
  $1(el, 'small').textContent = text || '';
  fxLayer().appendChild(el);
  return el;
}
let closing = null;
function doorClose() {
  if (!on()) return Promise.resolve();
  const el = closing = doorHalves('下次见');
  return new Promise(res => {
    gsap.timeline({ onComplete: res })
      .fromTo($1(el, '.fx-door-l'), { xPercent: -100 }, { xPercent: 0, duration: .5, ease: 'power3.inOut' })
      .fromTo($1(el, '.fx-door-r'), { xPercent: 100 }, { xPercent: 0, duration: .5, ease: 'power3.inOut' }, 0)
      .from($1(el, 'small'), { opacity: 0, y: 8, duration: .3 }, '-=.15')
      .to({}, { duration: .25 });
  });
}
function doorOpen() {
  const el = closing; closing = null;
  if (!el) return;
  if (!on()) { if (el.parentNode) el.parentNode.removeChild(el); return; }
  gsap.timeline({ onComplete: () => { if (el.parentNode) el.parentNode.removeChild(el); } })
    .to($1(el, 'small'), { opacity: 0, duration: .15 })
    .to($1(el, '.fx-door-l'), { xPercent: -100, duration: .55, ease: 'power3.inOut' }, '<.05')
    .to($1(el, '.fx-door-r'), { xPercent: 100, duration: .55, ease: 'power3.inOut' }, '<');
}

// ---------- 进入房间 ----------
// 只在「刚进这个房间」时播：app.js 进房前会记 ldc_enter_fx；同一个标签页里刷新不重播
// 从首页输入房间号进来：输入的数字飞上去变成房间号，再从房间号开一个光圈露出大厅（morphIn）
// 其他方式进来（分享链接、填完名字）：房间号在中间出现，光圈扩开（roomDoor）
function shouldDoor(code) {
  try {
    const flag = sessionStorage.getItem('ldc_enter_fx' + SS), seen = sessionStorage.getItem('ldc_seen_room' + SS);
    sessionStorage.removeItem('ldc_enter_fx' + SS);
    sessionStorage.setItem('ldc_seen_room' + SS, code);
    return flag === code || seen !== code;
  } catch (e) { return false; }
}
// 进房前（app.js 的 cleanEnter 会整页刷新）记下刚才输入的每一位数字在屏幕上的位置
function captureFrom(code) {
  try {
    const boxes = $$(document, '#boxes b');
    if (!boxes.length || boxes.map(x => x.textContent).join('') !== String(code)) return;   // 只有首页输入格子进房才用
    // 按点「加入」那一刻屏幕上看到的位置记（正在跳一下也照记），刷新后原样画回来就不会跳
    const cs0 = getComputedStyle(boxes[0]);
    sessionStorage.setItem('ldc_enter_from' + SS, JSON.stringify({
      code: String(code), t: Date.now(),
      text: { fontFamily: cs0.fontFamily, fontSize: cs0.fontSize, fontWeight: cs0.fontWeight, color: cs0.color, textShadow: cs0.textShadow },
      boxes: boxes.map(x => {
        const cs = getComputedStyle(x);
        const r = x.getBoundingClientRect();
        return { x: r.left, y: r.top, w: r.width, h: r.height,
          bg: cs.backgroundColor, bd: cs.borderTopColor, bw: cs.borderTopWidth, br: cs.borderTopLeftRadius, sh: cs.boxShadow };
      })
    }));
  } catch (e) {}
}
let fromLayer = null, fromData = null;
// 刷新后马上把输入的格子和数字原样画回来（同样的字体、颜色、边框、位置），看起来就像页面没换过
function drawFrom() {
  const pre = window.__ldcFrom;
  if (pre) {
    window.__ldcFrom = null;
    if (!on()) { pre.layer.remove(); return; }
    fromData = pre.f; fromLayer = pre.layer;
    setTimeout(() => { if (fromLayer && !fromLayer.dataset.used) { fromLayer.remove(); fromLayer = null; } }, 6000);
    return;
  }
  try {
    const raw = sessionStorage.getItem('ldc_enter_from' + SS);
    sessionStorage.removeItem('ldc_enter_from' + SS);
    const f = raw && JSON.parse(raw);
    if (!f || !f.boxes || Date.now() - f.t > 15000 || !on()) return;
    if (new URLSearchParams(location.search).get('r') !== f.code) return;
    const t = f.text;
    f.fs = parseFloat(t.fontSize);
    f.rects = f.boxes;
    fromData = f;
    fromLayer = document.createElement('div');
    fromLayer.className = 'fx-morph';
    const pos = r => `left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px;`;
    fromLayer.innerHTML = f.boxes.map((r, i) =>
      `<i class="fx-box" style="${pos(r)}background:${r.bg};border:${r.bw} solid ${r.bd};border-radius:${r.br};box-shadow:${r.sh}"></i>`
      + `<em class="fx-src" style="${pos(r)}font-family:${t.fontFamily.replace(/"/g, "'")};font-size:${t.fontSize};font-weight:${t.fontWeight};color:${t.color};text-shadow:${t.textShadow}">${f.code[i]}</em>`).join('');
    fxLayer().appendChild(fromLayer);
    setTimeout(() => { if (fromLayer && !fromLayer.dataset.used) { fromLayer.remove(); fromLayer = null; } }, 6000);
  } catch (e) {}
}
// 输入的数字一位一位飞起来，变成大厅顶上的房间号
function morphIn(root, code) {
  const layer = fromLayer, f = fromData, target = $1(root, '.room-no');
  fromLayer = fromData = null;
  if (!layer || !f || f.code !== String(code) || !target) { if (layer) layer.remove(); return false; }
  layer.dataset.used = '1';
  target.classList.remove('flick');
  target.innerHTML = [...String(code)].map(ch => '<span class="fx-dg">' + ch.replace(/[<>&"]/g, '') + '</span>').join('');
  const spans = $$(target, '.fx-dg'), tfs = parseFloat(getComputedStyle(target).fontSize);
  const rest = lobbyIn(root, { paused: true, skipNo: true });
  gsap.set(target, { opacity: 0 });
  const boxes = $$(layer, '.fx-box'), srcs = $$(layer, '.fx-src');
  let iris = null;
  const done = () => {
    layer.remove();
    if (iris) iris.remove();
    root.style.clipPath = '';
    gsap.set(target, { clearProps: 'opacity' });
    if (target.isConnected) target.textContent = code;
    if (rest.progress() < 1 && !rest.isActive()) rest.play();
  };
  const tl = gsap.timeline({ onComplete: done });
  // 先让格子边框收起来，只剩数字
  if (boxes.length && !boxes[0].classList.contains('fold')) tl.to(boxes, { opacity: 0, scale: .7, duration: .3, stagger: .04, ease: 'power2.in' }, .05);
  spans.forEach((sp, i) => {
    const src = srcs[i], r = f.rects[i]; if (!src || !r) return;
    const tr = sp.getBoundingClientRect();
    const fly = document.createElement('b');
    fly.className = 'fx-fly disp hl2';
    fly.textContent = String(code)[i];
    fly.style.cssText = `left:${tr.left}px;top:${tr.top}px;font-size:${tfs}px`;
    layer.appendChild(fly);
    const dx = (r.x + r.w / 2) - (tr.left + tr.width / 2), dy = (r.y + r.h / 2) - (tr.top + tr.height / 2);
    const k = f.fs / tfs, at = .04 + i * .06, dur = .75;
    gsap.set(fly, { x: dx, y: dy, scale: k, opacity: 0 });
    // 飞的路上：原来的小数字淡出、霓虹大数字淡入，略微往上拱一点
    tl.to(fly, { x: 0, scale: 1, duration: dur, ease: 'power3.inOut' }, at)
      .to(fly, { keyframes: { y: [dy, dy * .45 - 30, 0], easeEach: 'sine.inOut' }, duration: dur, ease: 'power2.inOut' }, at)
      .to(fly, { opacity: 1, duration: .25, ease: 'none' }, at)
      .to(src, { x: -dx, scale: 1 / k, duration: dur, ease: 'power3.inOut' }, at)
      .to(src, { keyframes: { y: [0, -dy * .55 - 30, -dy], easeEach: 'sine.inOut' }, duration: dur, ease: 'power2.inOut' }, at)
      .to(src, { opacity: 0, duration: .25, ease: 'none' }, at);
  });
  {
    const tr = target.getBoundingClientRect();
    const cx = tr.left + tr.width / 2, cy = tr.top + tr.height / 2;
    const max = Math.hypot(Math.max(cx, innerWidth - cx), Math.max(cy, innerHeight - cy)) + 40;
    const r1 = tr.width / 2 + 26;
    // 大厅先整个藏起来（裁成半径 0 的圆），外面露出的就是原本的页面底色
    const ox = cx - root.getBoundingClientRect().left, oy = cy - root.getBoundingClientRect().top;
    const o = { r: 0 };
    const clip = () => { root.style.clipPath = 'circle(' + o.r.toFixed(1) + 'px at ' + ox + 'px ' + oy + 'px)'; };
    clip();
    iris = document.createElement('div');
    iris.className = 'fx-ring';
    iris.style.cssText = 'left:' + (cx - r1) + 'px;top:' + (cy - r1) + 'px;width:' + (2 * r1) + 'px;height:' + (2 * r1) + 'px';
    layer.parentNode.insertBefore(iris, layer);   // 在飞的数字下面
    gsap.set(iris, { scale: 0, opacity: 0 });
    // 最后一位快落定时，光圈从房间号中间撑开、把号码圈住，停一下再往外扩，大厅跟着出来
    tl.addLabel('ring', '-=.15')
      .to(iris, { scale: 1, opacity: 1, duration: .45, ease: 'back.out(1.6)' }, 'ring')
      .to(o, { r: r1, duration: .45, ease: 'back.out(1.6)', onUpdate: clip }, 'ring')
      .call(() => { gsap.set(target, { opacity: 1 }); $$(layer, '.fx-fly').forEach(x => x.style.opacity = 0); }, null, 'ring+=.4')
      .to(o, { r: max, duration: .6, ease: 'power2.in', onUpdate: clip }, 'ring+=.55')
      .to(iris, { scale: max / r1, duration: .6, ease: 'power2.in' }, 'ring+=.55')
      .to(iris, { opacity: 0, duration: .3, ease: 'none' }, 'ring+=.8')
      .call(() => rest.play(), null, 'ring+=.75');
    layer.addEventListener('pointerdown', () => tl.progress(1), { once: true });
    layer.style.pointerEvents = 'auto';
    return true;
  }
}
// 房间号拆成一位一位的 span；不在大厅（直接回到游戏里）就临时在屏幕中间放一个
function enterNumber(root, code, inLobby) {
  let host = inLobby ? $1(root, '.room-no') : null, cover = null;
  if (!host) {
    cover = document.createElement('div');
    cover.className = 'fx-enter';
    cover.innerHTML = '<div class="room-no disp hl2"></div>';
    fxLayer().appendChild(cover);
    host = $1(cover, '.room-no');
  }
  host.classList.remove('flick');
  host.innerHTML = [...String(code)].map(ch => '<span class="fx-dg">' + ch.replace(/[<>&"]/g, '') + '</span>').join('');
  const restore = () => { if (host.isConnected && !cover) host.textContent = code; };
  return { host, cover, digits: $$(host, '.fx-dg'), restore };
}
function roomDoor(root, code, inLobby) {
  if (inLobby && morphIn(root, code)) return;
  if (fromLayer) { fromLayer.remove(); fromLayer = fromData = null; }
  const num = enterNumber(root, code, inLobby);
  const rest = inLobby ? lobbyIn(root, { paused: true, skipNo: true }) : null;
  const host = num.host, r = host.getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  const max = Math.hypot(Math.max(cx, innerWidth - cx), Math.max(cy, innerHeight - cy)) + 40;
  const r1 = r.width / 2 + 26;
  // 在大厅里：大厅裁成圆形慢慢放大（只画圆里面，不会卡）；不在大厅（回到游戏中）：房间号盖在上面，光圈过后淡出
  const clipEl = num.cover ? null : root;
  const ox = clipEl ? cx - root.getBoundingClientRect().left : 0, oy = clipEl ? cy - root.getBoundingClientRect().top : 0;
  const o = { r: 0 };
  const clip = () => { if (clipEl) clipEl.style.clipPath = 'circle(' + o.r.toFixed(1) + 'px at ' + ox + 'px ' + oy + 'px)'; };
  clip();
  const ring = document.createElement('div');
  ring.className = 'fx-ring';
  ring.style.cssText = 'left:' + (cx - r1) + 'px;top:' + (cy - r1) + 'px;width:' + (2 * r1) + 'px;height:' + (2 * r1) + 'px';
  fxLayer().appendChild(ring);
  gsap.set(ring, { scale: 0, opacity: 0 });
  const done = () => {
    num.restore();
    if (clipEl) clipEl.style.clipPath = '';
    if (num.cover && num.cover.parentNode) num.cover.parentNode.removeChild(num.cover);
    ring.remove();
    if (rest && rest.progress() < 1 && !rest.isActive()) rest.play();
    if (!inLobby) enter(root);
  };
  const tl = gsap.timeline({ onComplete: done });
  gsap.set(num.digits, { opacity: 0, y: 10 });
  tl.to(ring, { scale: 1, opacity: 1, duration: .45, ease: 'back.out(1.6)' })
    .to(o, { r: r1, duration: .45, ease: 'back.out(1.6)', onUpdate: clip }, 0)
    .to(num.digits, { opacity: 1, y: 0, duration: .3, stagger: .05, ease: 'power2.out', clearProps: CLEAR }, .1)
    .addLabel('open', .75)
    .to(o, { r: max, duration: .6, ease: 'power2.in', onUpdate: clip }, 'open')
    .to(ring, { scale: max / r1, duration: .6, ease: 'power2.in' }, 'open')
    .to(ring, { opacity: 0, duration: .3, ease: 'none' }, 'open+=.25');
  if (rest) tl.call(() => rest.play(), null, 'open+=.2');
  if (num.cover) tl.to(num.cover, { opacity: 0, duration: .3 }, 'open+=.2');
  // 点一下跳过
  const skip = () => tl.progress(1);
  (num.cover || document).addEventListener('pointerdown', skip, { once: true });
}

// ---------- 各游戏的关键一刻 ----------
function diceReveal(root) {
  const rows = $$(root, '.list.reveal .row'), tags = $$(root, '.list.reveal .tag'), verdict = $$(root, '.verdict');
  const tl = gsap.timeline();
  enter(root, [$1(root, '.list.reveal'), ...verdict]);
  gsap.set(tags, { opacity: 0 }); gsap.set(verdict, { opacity: 0 });
  const gap = Math.min(.42, 1.8 / Math.max(rows.length, 1));
  rows.forEach((r, i) => {
    const n = $1(r, '.n'), at = .25 + i * gap, final = n ? n.textContent : '';
    tl.from(r, { opacity: 0, x: -24, duration: .3, ease: 'power2.out', clearProps: CLEAR }, at);
    if (n) {
      tl.to({}, { duration: .4, onUpdate: () => { n.textContent = 1 + Math.floor(Math.random() * 6); }, onComplete: () => { n.textContent = final; } }, at)
        .fromTo(n, { scale: 1.5 }, { scale: 1, duration: .3, ease: 'back.out(3)', clearProps: 'transform' }, at + .4);
    }
  });
  tl.addLabel('verdict', '+=.2');
  tags.forEach((tag, i) => {
    const row = tag.closest('.row'), ask = tag.classList.contains('hl1'), at = `verdict+=${i * .12}`;
    tl.to(tag, { opacity: 1, duration: .01 }, at)
      .from(tag, { scale: 2.2, duration: .35, ease: 'power4.in', clearProps: 'transform' }, at);
    if (ask) flash(tl, row, '--a1', `verdict+=${.3 + i * .12}`);
    else shake(row, `verdict+=${.4 + i * .12}`, tl);
  });
  tl.to(verdict, { opacity: 1, duration: .4, clearProps: 'opacity' }, '+=.1')
    .from(verdict, { y: 8, duration: .4, clearProps: 'transform' }, '<');
}
function cardDraw(card, delay = 0) {
  if (!card) return;
  gsap.fromTo(card, { rotationY: -90, opacity: 0, y: -24, transformPerspective: 900 },
    { rotationY: 0, opacity: 1, y: 0, duration: .6, delay, ease: 'back.out(1.6)', clearProps: CLEAR });
}
function kingNew(root) {
  const crown = $1(root, '.king-title .crown'), num = $$(root, '.my-num'), chips = $$(root, '.king-numbers .chip');
  enter(root);
  const tl = gsap.timeline({ delay: .15 });
  if (crown) {
    tl.from(crown, { y: -140, rotation: -25, opacity: 0, duration: .9, ease: 'bounce.out', clearProps: CLEAR })
      .to(crown, { rotation: 10, duration: .12, yoyo: true, repeat: 1, clearProps: 'transform' }, '-=.05');
  }
  if (num.length) tl.fromTo(num, { rotationX: 90, scale: 1.4, transformPerspective: 500 }, { rotationX: 0, scale: 1, duration: .5, ease: 'back.out(2)', clearProps: 'transform' }, '+=.05');
  if (chips.length) tl.from(chips, { scale: 0, duration: .35, ease: 'back.out(2.5)', stagger: .05, clearProps: 'transform' }, '-=.2');
}
// 国王游戏开局：先亮出自己的编号，再转盘抽国王
function kingWheel(root, c) {
  const ids = c.kingIds, N = ids.length, step = 360 / N, win = Math.max(0, ids.indexOf(c.king)), R = 120;
  const pt = a => [R * Math.sin(a * Math.PI / 180), -R * Math.cos(a * Math.PI / 180)].map(v => v.toFixed(2)).join(' ');
  const short = id => { const n = [...String(helpers.pname(id) || '?')]; return n.length > 4 ? n.slice(0, 3).join('') + '…' : n.join(''); };
  const sectors = ids.map((id, i) => {
    const mid = (i + .5) * step;
    return `<path d="M0 0L${pt(i * step)}A${R} ${R} 0 0 1 ${pt((i + 1) * step)}Z" class="kw-s s${N % 3 === 1 && i === N - 1 ? 1 : i % 3}${i === win ? ' win' : ''}"/>`
      + `<text transform="rotate(${mid.toFixed(2)}) translate(0 ${-R * .64})" class="kw-t"></text>`;
  }).join('');
  const isKing = c.king === c.meId, mine = c.kingMyNum;
  const el = document.createElement('div');
  el.className = 'fx-wheel';
  el.innerHTML = `<div class="kw-num"><small>你的编号</small><b>${mine ? mine + '号' : '？'}</b></div>
    <div class="kw-stage">
      <div class="kw-cards">${ids.map(id => `<div class="kw-card${id === c.meId ? ' me' : ''}"><div class="kw-in"><div class="kw-back"></div><div class="kw-front"><b>${id === c.meId ? (mine || '？') : (c.kingNums[id] || '')}</b></div></div><small></small></div>`).join('')}</div>
      <div class="kw-wheel"><i class="kw-pin"></i><svg viewBox="-128 -128 256 256"><g class="kw-rot">${sectors}</g><circle r="15" class="kw-hub"/></svg></div>
    </div>
    <div class="kw-foot"><button class="btn b1 kw-go" type="button">点一下，转出国王</button>
    <p class="kw-res"><span class="kw-crown"><svg viewBox="0 0 64 44"><path d="M2 12l14 11L32 3l16 20 14-11-5 30H7z" fill="currentColor"/></svg></span><b></b></p></div>`;
  el.querySelectorAll('.kw-t').forEach((t, i) => { t.textContent = short(ids[i]); });
  el.querySelectorAll('.kw-card small').forEach((t, i) => { t.textContent = ids[i] === c.meId ? '我' : helpers.pname(ids[i]); });
  el.querySelector('.kw-res b').textContent = isKing ? '你是国王' : `${helpers.pname(c.king)}是国王`;
  fxLayer().appendChild(el);
  enter(root);
  const $ = s => el.querySelector(s);
  const num = $('.kw-num'), stage = $('.kw-stage'), wheel = $('.kw-wheel'), rot = $('.kw-rot'), res = $('.kw-res');
  const cards = [...el.querySelectorAll('.kw-card')], myCard = $('.kw-card.me .kw-in');
  const sfx = n => { if (window.LdcSound) LdcSound.play(n); };
  // 发牌起点：舞台正中央（牌堆）
  const sr = stage.getBoundingClientRect(), cx = sr.left + sr.width / 2, cy = sr.top + sr.height / 2;
  const off = cards.map(card => { const r = card.getBoundingClientRect(); return { x: cx - (r.left + r.width / 2), y: cy - (r.top + r.height / 2) }; });
  const end = 360 * 6 + (360 - (win + .5) * step) + (Math.random() - .5) * step * .6;
  let last = 0;
  gsap.set(wheel, { opacity: 0, scale: 0, rotation: -120 }); gsap.set([res, num], { opacity: 0 });
  const go = $('.kw-go');
  gsap.set(go, { opacity: 0 });
  const tl = gsap.timeline();
  // 1. 发编号：从牌堆一张张飞到每个人面前
  cards.forEach((card, i) => {
    tl.fromTo(card, { x: off[i].x, y: off[i].y, rotation: (i % 2 ? 1 : -1) * (8 + i * 3), opacity: 0, scale: .7 },
      { x: 0, y: 0, rotation: 0, opacity: 1, scale: 1, duration: .42, ease: 'power3.out' }, .15 + i * .13)
      .call(() => sfx('draw'), null, .15 + i * .13);
  });
  // 2. 翻开自己的牌
  if (myCard) {
    tl.to(myCard, { rotationY: 180, duration: .5, ease: 'back.out(1.6)' }, '+=.25')
      .call(() => sfx('turn'), null, '<.15')
      .to($('.kw-card.me'), { y: -10, scale: 1.12, duration: .3, ease: 'power2.out' }, '<');
  }
  // 公开编号：翻完自己的，再把别人的也一张张翻开
  const others = [...el.querySelectorAll('.kw-card:not(.me) .kw-in')];
  if (c.kingMode === 'public' && others.length) {
    tl.addLabel('others', '+=.55').to(others, { rotationY: 180, duration: .45, ease: 'back.out(1.6)', stagger: .18 }, 'others');
    others.forEach((_, i) => tl.call(() => sfx('turn'), null, `others+=${(i * .18 + .1).toFixed(2)}`));
  }
  // 3. 编号收成小牌挂在上面，其余牌收进中间，直接变成转盘
  tl.to(num, { opacity: 1, duration: .3 }, '+=.7')
    .from(num, { y: 30, scale: .6, duration: .4, ease: 'back.out(2)' }, '<')
    .to(cards, { x: (i) => off[i].x, y: (i) => off[i].y, scale: .2, rotation: (i) => (i % 2 ? 90 : -90), opacity: 0, duration: .38, ease: 'power2.in', stagger: .03 }, '<')
    .to(wheel, { opacity: 1, scale: 1, rotation: 0, duration: .5, ease: 'back.out(1.6)' }, '-=.12')
  // 4. 每个人都要自己点一下才转：转盘轻轻晃，按钮弹出来
    .fromTo(go, { opacity: 0, y: 16, scale: .8 }, { opacity: 1, y: 0, scale: 1, duration: .4, ease: 'back.out(2)' })
    .call(() => {
      tl.pause();
      el.classList.add('wait');
      idle = gsap.to(rot, { rotation: 6, svgOrigin: '0 0', duration: .5, ease: 'sine.inOut', yoyo: true, repeat: -1 });
    });
  let idle = null, spun = false;
  function spin() {
    if (spun) return; spun = true;
    if (idle) idle.kill();
    el.classList.remove('wait');
    sfx('draw');
    gsap.timeline({ onComplete: () => el.remove() })
      .to(go, { opacity: 0, scale: .8, duration: .2 })
      .to(rot, { rotation: end, svgOrigin: '0 0', duration: 3.6, ease: 'power4.out', onUpdate() {
        const i = Math.floor(gsap.getProperty(rot, 'rotation') / step);
        if (i !== last) { last = i; sfx('tick'); }
      } }, '<')
      .call(() => { $('.kw-s.win').classList.add('lit'); sfx('reveal'); })
      .fromTo(res, { opacity: 0, scale: 2.2 }, { opacity: 1, scale: 1, duration: .4, ease: 'back.out(2)' })
      .from($('.kw-crown'), { y: -50, rotation: -20, duration: .6, ease: 'bounce.out' }, '<')
      .to(el, { opacity: 0, duration: .35 }, '+=1.3')
      .call(() => kingNew(root), null, '<');
  }
  go.addEventListener('click', spin);
  wheel.addEventListener('click', () => { if (el.classList.contains('wait')) spin(); });
}
// 国王拼句子：号码复制一份飞进句子的空位（back = 从句子飞回号码）
function flyCopy(from, to, back) {
  if (!from || !to) return;
  if (window.LdcSound) LdcSound.play(back ? 'turn' : 'draw');
  if (!on()) return;
  const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
  const c = from.cloneNode(true);
  c.removeAttribute('data-act');
  c.className = 'kc-tok fx-fly';
  Object.assign(c.style, { position: 'fixed', left: a.left + 'px', top: a.top + 'px', width: a.width + 'px', height: a.height + 'px', margin: 0, boxSizing: 'border-box', opacity: 1, transform: 'none' });
  fxLayer().appendChild(c);
  if (!back) gsap.set(to, { opacity: 0 });
  const dx = b.left - a.left + (b.width - a.width) / 2, dy = b.top - a.top + (b.height - a.height) / 2;
  gsap.timeline({ onComplete: () => {
    c.remove();
    if (!back) gsap.fromTo(to, { opacity: 1, scale: 1.3 }, { scale: 1, duration: .35, ease: 'back.out(3)', clearProps: 'transform,opacity' });
  } })
    .to(c, { x: dx, duration: .5, ease: 'power2.inOut' })
    .to(c, { y: dy, duration: .5, ease: back ? 'back.in(1.4)' : 'back.out(1.4)' }, 0)
    .to(c, { scale: 1.2, rotation: back ? -6 : 6, duration: .25, ease: 'power1.out', yoyo: true, repeat: 1 }, 0)
    .to(c, { opacity: back ? 0 : 1, duration: .15 }, .38);
}
function stamp(el, tl, at) {
  if (!el) return;
  tl.from(el, { scale: 2.6, rotation: -10, opacity: 0, duration: .4, ease: 'power4.in', transformOrigin: '30% 60%', clearProps: CLEAR }, at);
}
function bluffReveal(root, isVoid, before) {
  if (isVoid) { enter(root); return; }
  const tl = gsap.timeline({ delay: .1 });
  const title = $1(root, 'main.screen > .h-title');
  gsap.set($$(root, 'main.screen > *').filter(el => el !== title && !el.classList.contains('h-cap')), { opacity: 0 });
  stamp(title, tl, 0);
  tl.to(root, { keyframes: { y: [0, 6, -3, 1, 0] }, duration: .3, ease: 'none', clearProps: 'transform' })
    .to($$(root, 'main.screen > *').filter(el => el !== title && !el.classList.contains('h-cap')), { opacity: 1, duration: .3, stagger: .06, clearProps: 'opacity' }, '-=.1')
    .from($$(root, '.list.reveal .row'), { opacity: 0, x: -20, stagger: .1, duration: .35, ease: 'power2.out', clearProps: CLEAR }, '-=.2')
    .from($$(root, '.list.reveal .rtag'), { rotationX: 90, opacity: 0, stagger: .12, duration: .35, ease: 'back.out(2)', transformPerspective: 400, clearProps: CLEAR }, '-=.3');
  $$(root, '.list.reveal .st.ok, .list.reveal .st.neg').forEach(el => countUp(tl, el, '-=.3'));
  tl.from($$(root, '.list.reveal .wtag'), { scale: 0, duration: .3, ease: 'back.out(3)', clearProps: 'transform' }, '<');
  if (before) scoreFloat(root, tl, before, tl.duration() + .1);
}
function finalRank(root) {
  const rows = $$(root, '.frow').reverse(), tl = gsap.timeline({ delay: .1 });
  const title = $1(root, 'main.screen > .h-title');
  if (title) tl.from(title, { opacity: 0, scale: .8, duration: .5, ease: 'back.out(2)', clearProps: CLEAR });
  const gap = Math.min(.35, 1.8 / Math.max(rows.length, 1));
  rows.forEach((r, i) => {
    const at = .5 + i * gap + (i === rows.length - 1 ? .3 : 0);
    tl.from(r, { opacity: 0, y: 30, duration: .4, ease: 'power3.out', clearProps: CLEAR }, at);
    const n = $1(r, '.ftop .n'); if (n) countUp(tl, n, at + .1, .5);
  });
  const first = rows[rows.length - 1];
  if (first) {
    tl.from($1(first, '.frank'), { scale: 0, rotation: -180, duration: .5, ease: 'back.out(2.5)', clearProps: 'transform' }, '-=.3')
      .fromTo(first, { boxShadow: `0 0 0 0 ${cssColor('--a3', 0)}` }, { boxShadow: `0 0 26px 2px ${cssColor('--a3', .45)}`, duration: .5, yoyo: true, repeat: 1, clearProps: 'boxShadow' });
  }
  tl.from($$(root, 'main.screen > .push'), { opacity: 0, duration: .3, clearProps: 'opacity' }, '-=.4');
}
function resultStamp(root) {
  const tl = gsap.timeline({ delay: .1 });
  stamp($1(root, 'main.screen > .h-title'), tl, 0);
  tl.from($$(root, 'main.screen > .qcard, main.screen > .note'), { opacity: 0, y: 10, duration: .3, stagger: .08, clearProps: CLEAR })
    .from($$(root, 'main.screen > .list .row'), { opacity: 0, x: -18, duration: .3, stagger: .07, clearProps: CLEAR }, '-=.1')
    .from($$(root, 'main.screen > .list .tag'), { rotationX: 90, opacity: 0, duration: .3, stagger: .07, transformPerspective: 400, clearProps: CLEAR }, '-=.3')
    .from($$(root, 'main.screen > .push, main.screen > .timer-row'), { opacity: 0, duration: .3, clearProps: 'opacity' });
}
function dealCard(el, delay = 0) {
  if (!el) return;
  gsap.timeline({ delay })
    .fromTo(el, { x: () => window.innerWidth * .7, y: () => -window.innerHeight * .6, rotation: 38, scale: .7, opacity: 0 },
      { x: 0, y: 0, rotation: 0, scale: 1, opacity: 1, duration: .6, ease: 'power3.out' })
    .to(el, { scaleX: 0, duration: .13, ease: 'power1.in' })
    .to(el, { scaleX: 1, duration: .2, ease: 'back.out(2)', clearProps: CLEAR });
}

// ---------- 全屏效果（不挡点击） ----------
function outCard(ids, delay = 0) {
  if (!ids.length) return;
  const el = document.createElement('div');
  el.className = 'fx-out';
  el.innerHTML = `<div class="fx-out-card"><b><span></span><i></i></b><small>出局</small></div>`;
  el.querySelector('span').textContent = ids.map(helpers.pname).join('、');
  fxLayer().appendChild(el);
  const card = el.firstChild;
  gsap.set(el, { opacity: 0 });
  gsap.timeline({ delay, onComplete: () => el.remove() })
    .to(el, { opacity: 1, duration: .01 })
    .from(card, { scale: .7, y: 20, duration: .4, ease: 'back.out(2)' })
    .to(el.querySelector('i'), { scaleX: 1, duration: .45, ease: 'power2.inOut' }, '+=.15')
    .to(el.querySelector('span'), { opacity: .45, duration: .4 }, '<.15')
    .to(card, { y: 6, duration: .4 }, '<')
    .to(el, { opacity: 0, duration: .4 }, '+=.8');
}
function night(text, dark, delay = 0) {
  const el = document.createElement('div');
  el.className = 'fx-night';
  el.innerHTML = `${dark ? MOON : SUN}<p></p>`;
  el.querySelector('p').textContent = text;
  fxLayer().appendChild(el);
  const icon = el.querySelector('svg'), p = el.querySelector('p');
  const tl = gsap.timeline({ delay, onComplete: () => el.remove() });
  if (dark) {
    tl.fromTo(el, { opacity: 0 }, { opacity: .96, duration: .9, ease: 'power2.inOut' })
      .from(icon, { y: 60, opacity: 0, duration: .8, ease: 'power3.out' }, '-=.4')
      .from(p, { opacity: 0, letterSpacing: '.6em', duration: .7 }, '<.15')
      .to(el, { opacity: 0, duration: .8, ease: 'power2.inOut' }, '+=.9');
  } else {
    gsap.set(el, { opacity: .96 });
    tl.from(icon, { y: 60, opacity: 0, rotation: -60, duration: .8, ease: 'power3.out' })
      .from(p, { opacity: 0, letterSpacing: '.6em', duration: .6 }, '<.15')
      .to(el, { opacity: 0, duration: .9, ease: 'power2.inOut' }, '+=.6');
  }
}

// ---------- 主入口 ----------
function special(p, c, root) {
  const same = p && p.view === c.view && p.code === c.code;
  const sameGame = same && p.game === c.game;
  if (c.view === 'home') { homeIn(root); return true; }
  if (c.view === 'room' && !same && shouldDoor(c.code)) { roomDoor(root, c.code, c.game === null); return true; }
  if (c.view === 'room' && same && c.me && !p.me) { meIn(root); return true; }
  if (c.view === 'room' && same && !c.me && p.me) { meOut(root); return true; }
  if (c.view === 'room' && same && c.game === null && p.game) { backIn(root); return true; }
  if (c.view === 'room' && c.game === null) { lobbyIn(root); return true; }
  if (c.view === 'room' && same && p.game === null && c.game && zoomFrom && Date.now() - zoomFrom.t < 5000) { cardZoom(root); return true; }
  // 开局不再倒数 3 2 1，直接进场
  if (c.game === 'dice' && c.dicePhase === 'rolling' && sameGame && p.dicePhase === 'ready') { enter(root); return true; }
  if (c.game === 'bluff' && c.bPhase === 'recruit' && sameGame && p.bPhase === 'setup') { enter(root); return true; }
  if (c.game === 'undercover' && ['discuss', 'vote'].includes(c.uPhase) && sameGame && (p.uPhase === 'setup' || p.uPhase === 'result')) {
    const card = $1(root, 'main.screen > .qcard'); enter(root, [card]); dealCard(card); return true;
  }
  if (c.game === 'dice' && c.dicePhase === 'reveal' && sameGame && p.dicePhase !== 'reveal') { diceReveal(root); return true; }
  if (c.game === 'truth' && c.truthQ && c.truthQ !== (sameGame ? p.truthQ : null)) {
    const card = $1(root, 'main.screen > .qcard'); enter(root, [card]); shuffleDraw(card); return true;
  }
  if (c.game === 'king' && c.kingPhase === 'command' && sameGame && p.kingPhase === 'setup' && c.kingIds.length > 1) { kingWheel(root, c); return true; }
  if (c.game === 'king' && c.kingPhase === 'command' && (!sameGame || p.king !== c.king || p.kingRound !== c.kingRound || p.kingPhase === 'setup')) { kingNew(root); return true; }
  if (c.game === 'king' && c.kingPhase === 'challenge' && sameGame && p.kingPhase !== 'challenge') {
    const card = $1(root, 'main.screen > .qcard'); enter(root, [card]); cardDraw(card, .1); return true;
  }
  if (c.game === 'bluff' && sameGame && p.bPhase !== c.bPhase) {
    if (c.bPhase === 'roles') { const card = $1(root, '.rolecard'); enter(root, [card]); dealCard(card, .1); return true; }
    if (c.bPhase === 'think') {
      const card = $1(root, 'main.screen > .qcard'); enter(root, [card]); cardDraw(card, .1);
      gsap.from($$(card, '.qhint'), { scale: 0, duration: .35, delay: .6, stagger: .08, ease: 'back.out(2.5)', clearProps: 'transform' });
      return true;
    }
    if (c.bPhase === 'reveal') { bluffReveal(root, c.bVoid, p.bScores); if ($1(root, '[data-win]')) confetti(.6); return true; }
    if (c.bPhase === 'final') { finalRank(root); if ($1(root, '[data-win]')) confetti(.6); return true; }
  }
  if (c.game === 'undercover' && sameGame) {
    if (c.uPhase === 'result' && p.uPhase !== 'result') { resultStamp(root); if ($1(root, '[data-win]')) confetti(.35); return true; }
    if (['discuss', 'vote'].includes(c.uPhase) && p.uRound !== c.uRound) { const card = $1(root, 'main.screen > .qcard'); enter(root, [card]); dealCard(card, .1); return true; }
  }
  if (c.game === 'werewolf' && sameGame) {
    if (c.wPhase === 'result' && p.wPhase !== 'result') { resultStamp(root); if ($1(root, '[data-win]')) confetti(.35); return true; }
    if (c.wGame !== p.wGame) { const card = $1(root, '.bluff-word-card'); enter(root, [card]); dealCard(card, .2); return true; }
  }
  return false;
}
function incremental(p, c, root) {
  if (c.game === null && c.view === 'room') {
    c.players.filter(id => !p.players.includes(id)).forEach(id => {
      const el = $1(root, `.people .p[data-pid="${CSS.escape(id)}"]`);
      if (!el) return;
      gsap.timeline().from(el, { scale: 0, duration: .5, ease: 'back.out(2.6)', clearProps: 'transform' })
        .fromTo(el, { boxShadow: `0 0 0 0 ${cssColor('--a2', 0)}` }, { boxShadow: `0 0 0 3px ${cssColor('--a2', .9)}`, duration: .2, yoyo: true, repeat: 1, clearProps: 'boxShadow' });
    });
  }
  if (c.game === 'dice' && c.dicePhase === 'rolling') {
    c.diceDone.filter(id => !p.diceDone.includes(id)).forEach(id => {
      const el = $1(root, `.row[data-pid="${CSS.escape(id)}"] .st.ok`);
      if (el) gsap.from(el, { scale: 1.8, opacity: 0, duration: .35, ease: 'back.out(2)', clearProps: CLEAR });
    });
  }
  if (c.game === 'bluff' && c.warned.length > p.warned.length) {
    c.warned.filter(id => !p.warned.includes(id)).forEach(id => {
      const row = $1(root, `[data-pid="${CSS.escape(id)}"]`), tag = row && $1(row, '.wtag');
      if (localWarn && localWarn.id === id) {   // 自己发的：牌已经飞过去了，到落点时把小黄牌贴上
        const wait = Math.max(0, (localWarn.at - performance.now()) / 1000);
        localWarn = null;
        if (tag) gsap.fromTo(tag, { scale: 0, rotation: -40, opacity: 0 }, { scale: 1, rotation: 12, opacity: 1, delay: wait, duration: .4, ease: 'back.out(3)', clearProps: 'opacity,scale' });
        return;
      }
      if (tag) gsap.set(tag, { opacity: 0 });
      const tl = yellowCard(row && row.classList.contains('wnote') ? '你' : helpers.pname(id), tag || row);
      if (tag) tl.fromTo(tag, { scale: 0, rotation: -20, opacity: 1 }, { scale: 1, rotation: 0, duration: .35, ease: 'back.out(3)', clearProps: CLEAR }, .6);
      if (row) shake(row, .65, tl);
    });
  }
}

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
let people = {};
function ghost(p) {
  const w = document.createElement('div');
  w.className = 'people';
  Object.assign(w.style, { position: 'fixed', left: p.r.left + 'px', top: p.r.top + 'px', width: p.r.width + 'px', margin: 0, padding: 0, display: 'block' });
  w.innerHTML = p.html;
  fxLayer().appendChild(w);
  gsap.timeline({ onComplete: () => w.remove() })
    .to(w, { filter: 'grayscale(1)', opacity: .6, duration: .25 })
    .to(w, { scale: .3, opacity: 0, y: 14, duration: .45, ease: 'back.in(2)' }, '+=.15');
}
function peopleWatch(root, sameLobby) {
  const now = {};
  $$(root, '.people .p[data-pid]').forEach(el => { now[el.dataset.pid] = { el, r: el.getBoundingClientRect() }; });
  if (sameLobby && on()) {
    for (const id in people) {
      if (!now[id]) { ghost(people[id]); continue; }
      const a = people[id].r, b = now[id].r, dx = a.left - b.left, dy = a.top - b.top;
      if (Math.abs(dx) > 1 || Math.abs(dy) > 1) gsap.fromTo(now[id].el, { x: dx, y: dy }, { x: 0, y: 0, duration: .45, delay: .25, ease: 'power3.out', clearProps: 'transform' });
    }
  }
  people = {};
  for (const id in now) people[id] = { r: now[id].r, html: now[id].el.outerHTML };
}

// 积分有变化：积分榜按钮上冒出 +N，按钮闪一下
function scoreBubble(btn, delta) {
  if (!on() || !btn || !delta) return;
  const r = btn.getBoundingClientRect(), b = document.createElement('div');
  b.className = 'fx-bubble ' + (delta > 0 ? 'up' : 'down');
  b.textContent = (delta > 0 ? '+' : '−') + Math.abs(delta);
  Object.assign(b.style, { left: (r.right - 6) + 'px', top: (r.top - 4) + 'px' });
  fxLayer().appendChild(b);
  gsap.timeline({ onComplete: () => b.remove() })
    .fromTo(b, { scale: 0, xPercent: -50, yPercent: -50, rotation: -25 }, { scale: 1, rotation: 0, duration: .45, ease: 'back.out(3)' })
    .to(b, { y: -10, duration: .3, yoyo: true, repeat: 3, ease: 'sine.inOut' })
    .to(b, { y: -34, opacity: 0, duration: .5, ease: 'power2.in' }, '+=.6');
  gsap.fromTo(btn, { boxShadow: `0 0 0 0 ${cssColor(delta > 0 ? '--a2' : '--a1', .8)}` },
    { boxShadow: `0 0 0 10px ${cssColor(delta > 0 ? '--a2' : '--a1', 0)}`, duration: .7, repeat: 2, ease: 'power2.out', clearProps: 'boxShadow' });
}

function run(S, root) {
  const c = snap(S), p = prev;
  prev = c;
  if (root) peopleWatch(root, !!p && p.view === 'room' && c.view === 'room' && p.code === c.code && p.game === null && c.game === null && !p.me && !c.me);
  if (root) startWatch(root, 'button[data-act$="-start"]', p && p.view === c.view && p.code === c.code && p.game === c.game);
  const hasModal = !!$1(root, '.modal-bg'), modalNew = hasModal && !prevModal;
  prevModal = hasModal;
  if (!on() || !root) return;
  if (modalNew) modal($1(root, '.modal-bg'));
  const same = p && p.view === c.view && p.code === c.code;
  const sameGame = same && p.game === c.game;
  if (!p || p.page !== c.page) { if (!special(p, c, root)) enter(root); if (p) mineIn($1(root, '.myres')); }
  else if (same) incremental(p, c, root);
  rain(root);
  if (!same) return;
  if (c.invite && c.invite !== p.invite) gsap.from($$(root, '.ask.invite'), { opacity: 0, y: -36, scale: .96, duration: .5, ease: 'back.out(1.8)', clearProps: CLEAR });
  if (c.paused && !p.paused) {
    gsap.from($$(root, '.paused'), { opacity: 0, duration: .25, clearProps: 'opacity' });
    gsap.from($$(root, '.paused .card'), { scale: .85, y: 20, duration: .4, ease: 'back.out(2)', clearProps: 'transform' });
  }
  if (!sameGame) return;
  // 出局 / 天黑天亮
  if (c.game === 'undercover' && c.uRound === p.uRound) {
    const out = p.uAlive.filter(id => !c.uAlive.includes(id));
    outCard(out);
  }
  if (c.game === 'werewolf' && c.wGame === p.wGame) {
    const out = p.wAlive.filter(id => !c.wAlive.includes(id));
    let t = 0;
    if ((c.wPhase === 'day' || c.wPhase === 'vote') && p.wPhase === 'night') { night('天亮了', false); t = 1.3; }
    if (out.length) { outCard(out, t); t += 2.1; }
    if (c.wPhase === 'night' && p.wPhase !== 'night') night(`第 ${c.wNight} 夜 · 天黑请闭眼`, true, t);
  } else if (c.game === 'werewolf' && c.wPhase === 'night' && c.wGame !== p.wGame) {
    night(`第 ${c.wNight || 1} 夜 · 天黑请闭眼`, true, 1.2);
  }
}

// ---------- 首页输房间号 / 弹层 / 提示 / 倒计时 ----------
function typed(boxes, len) {
  const was = lastLen; lastLen = len;
  if (!on() || len <= was || !boxes.length) return;
  const b = boxes[len - 1];
  if (b) gsap.fromTo(b, { scale: .55, y: 6 }, { scale: 1, y: 0, duration: .35, ease: 'back.out(3)', clearProps: 'transform' });
  if (len === boxes.length) gsap.to(boxes, { y: -8, duration: .16, ease: 'power2.out', stagger: .05, yoyo: true, repeat: 1, delay: .2, clearProps: 'transform' });
}
function overlayRun(S, el) {
  const sheet = S.sheet && S.sheet.type, menu = !!S.menu, p = prevOverlay;
  prevOverlay = { sheet, menu };
  if (!on() || !el) return;
  if (sheet && sheet !== p.sheet) {
    gsap.from($$(el, '.sheet-bg'), { opacity: 0, duration: .25, clearProps: 'opacity' });
    gsap.from($$(el, '.sheet'), { yPercent: 100, duration: .4, ease: 'power3.out', clearProps: 'transform' });
    if (sheet === 'scores') boardIn(el);
  }
  if (menu && !p.menu) gsap.from($$(el, '.menu'), { opacity: 0, scale: .9, y: -8, transformOrigin: 'top right', duration: .25, ease: 'back.out(2)', clearProps: CLEAR });
}
function boardIn(el) { podiumIn(gsap.timeline({ delay: .3 }), $1(el, '.board'), 0); }
// 领奖台：台阶按 3、2、1 从下往上长出来，人落到台上，冠军最后、皇冠盖上去；其余名次一行行升上来。返回大概结束的时间
function podiumIn(tl, board, at) {
  if (!board) return at;
  const pods = $$(board, '.pod');
  let t = at;
  [3, 2, 1].forEach(r => pods.filter(p => p.dataset.rank === String(r)).forEach(p => {
    const one = r === 1;
    tl.from($1(p, '.pstep'), { scaleY: 0, duration: one ? .5 : .4, ease: one ? 'back.out(1.6)' : 'power3.out', clearProps: 'transform' }, t)
      .from($1(p, '.pstep span'), { opacity: 0, y: 10, duration: .25, clearProps: CLEAR }, t + .25)
      .from($1(p, ':scope > i'), { opacity: 0, y: -60, scale: one ? 1.5 : 1.2, duration: .5, ease: 'bounce.out', clearProps: CLEAR }, t + .2)
      .from($$(p, '.pname, .bpts'), { opacity: 0, y: 8, duration: .3, stagger: .05, clearProps: CLEAR }, t + .35);
    const n = $1(p, '.bpts'); if (n) countUp(tl, n, t + .35, .6);
    const c = $1(p, '.crown');
    if (c) tl.from(c, { opacity: 0, y: -40, rotation: -60, scale: 2, duration: .45, ease: 'back.out(2.5)', clearProps: 'opacity' }, t + .65)
      .fromTo(p, { filter: `drop-shadow(0 0 0 ${cssColor('--a3', 0)})` }, { filter: `drop-shadow(0 0 14px ${cssColor('--a3', .6)})`, duration: .4, yoyo: true, repeat: 1, clearProps: 'filter' }, t + .9);
    t += one ? .3 : .18;
  }));
  t += .35;
  const rows = $$(board, '.brow');
  tl.from(rows, { opacity: 0, y: 24, duration: .4, stagger: .06, ease: 'power3.out', clearProps: CLEAR }, t);
  rows.forEach((r, i) => { const n = $1(r, '.bpts'); if (n) countUp(tl, n, t + .05 + i * .06, .6); });
  return t;
}
// 换主题：新配色从点的位置圆形扩散到整页（浏览器不支持就直接换）
let skinVT = null;
function skinSwap(from, swap) {
  if (!on() || !document.startViewTransition || document.visibilityState !== 'visible' || skinVT) { if (skinVT) skinVT.skipTransition(); swap(); return; }
  const r = from && from.getBoundingClientRect();
  const x = r ? r.left + r.width / 2 : innerWidth / 2, y = r ? r.top + r.height / 2 : 0;
  const end = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  const vt = skinVT = document.startViewTransition(swap);
  vt.finished.finally(() => { if (skinVT === vt) skinVT = null; });
  vt.ready.then(() => {
    document.documentElement.animate({ clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${end}px at ${x}px ${y}px)`] },
      { duration: 650, easing: 'cubic-bezier(.65,0,.35,1)', pseudoElement: '::view-transition-new(root)' });
  }).catch(() => {});
}
function toast(el) {
  if (!on() || !el) return;
  gsap.fromTo(el, { xPercent: -50, x: 0, y: -18, opacity: 0 }, { xPercent: -50, y: 0, opacity: 1, duration: .35, ease: 'back.out(2)', clearProps: CLEAR });
}
function pulse(el) {
  if (!on() || !el) return;
  gsap.fromTo(el, { scale: 1.35 }, { scale: 1, duration: .4, ease: 'power2.out', clearProps: 'transform' });
}
function shakeEl(el) { if (on() && el) shake(el); }
function modal(el) {
  if (!on() || !el) return;
  gsap.from(el, { opacity: 0, duration: .25, clearProps: 'opacity' });
  gsap.from($$(el, '.modal'), { scale: .85, y: 20, duration: .4, ease: 'back.out(2)', clearProps: 'transform' });
}

drawFrom();
window.LdcMotion = { flyCopy, meFrom, avSwap, captureFrom, skinSwap, scoreBubble, init(h) { helpers = { ...helpers, ...h }; }, run, typed, overlayRun, toast, pulse, shake: shakeEl, modal,
  markGame, voteStamp, doorClose, doorOpen, warnRect, warnMove, warnSend, aimIn };
})();
