// 来点刺激的 · 玩家主页动画（GSAP，vendor/gsap.min.js）
// account.js 每次 render() 整页重画；只在「刚打开主页」和「刚改完昵称」时播一次。
// 系统开了「减弱动态效果」就全部不播。
(() => {
'use strict';
const gsap = window.gsap;
const reduce = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
const on = () => !!gsap && !reduce.matches;
const $$ = (root, s) => (root ? [...root.querySelectorAll(s)] : []);
const $1 = (root, s) => (root ? root.querySelector(s) : null);
const CLEAR = 'opacity,transform';

// 数字从 0 跳到最终值
function countUp(tl, el, at) {
  const text = el.textContent.trim(), m = /^(-?)(\d+)$/.exec(text);
  if (!m) return;
  const to = +m[2], o = { v: 0 };
  el.textContent = '0';
  tl.to(o, { v: to, duration: .8, ease: 'power2.out', onUpdate: () => { const v = Math.round(o.v); el.textContent = (v ? m[1] : '') + v; },
    onComplete: () => { el.textContent = text; } }, at);
}

// 打开主页：头像弹出 → 昵称 → 三个数字跳 → 下面的卡片依次浮上来，积分记录从左边滑进来
function profileIn(page) {
  if (!on()) return;
  const avatar = $1(page, '.account-avatar'), name = $1(page, '.account-name h1');
  const stats = $$(page, '.account-stats span'), cards = $$(page, ':scope > .qcard, :scope > .account-actions');
  const entries = $$(page, '.account-entry'), marks = $$(page, '.account-entry summary b');
  const tl = gsap.timeline({ defaults: { ease: 'power3.out', clearProps: CLEAR } });
  tl.from(avatar, { scale: 0, rotation: -120, duration: .55, ease: 'back.out(2.4)' })
    .from(name, { opacity: 0, x: -14, duration: .4 }, '-=.3')
    .from(stats, { opacity: 0, y: 14, duration: .35, stagger: .07 }, '-=.2');
  $$(page, '.account-stats b').forEach(b => countUp(tl, b, '<'));
  tl.from(cards, { opacity: 0, y: 18, duration: .4, stagger: .08 }, '-=.5')
    .from(entries, { opacity: 0, x: -22, duration: .3, stagger: .06 }, '-=.3')
    .from(marks, { scale: 1.6, duration: .35, stagger: .06, ease: 'back.out(3)', clearProps: 'transform' }, '<.1');
}

// 改完昵称：头像里的字翻一圈换成新字，昵称跟着换
function renamed(page, oldName) {
  if (!on() || !oldName) return;
  const avatar = $1(page, '.account-avatar'), name = $1(page, '.account-name h1');
  if (!avatar || !name) return;
  const newChar = avatar.textContent, newName = name.textContent;
  const letter = !avatar.matches('.av-pic,.av-emo');   // 换过头像的，改名字时头像不变
  if (letter) avatar.textContent = [...oldName][0] || '';
  name.textContent = oldName;
  gsap.timeline()
    .to(avatar, { rotationY: 90, duration: .2, ease: 'power1.in', transformPerspective: 400 })
    .add(() => { if (letter) avatar.textContent = newChar; })
    .to(avatar, { rotationY: 360, duration: .45, ease: 'back.out(2)' })
    .set(avatar, { clearProps: 'transform' })
    .to(name, { opacity: 0, y: -10, duration: .18, ease: 'power1.in' }, .05)
    .add(() => { name.textContent = newName; }, '>')
    .fromTo(name, { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: .35, ease: 'back.out(2)', clearProps: CLEAR })
    .fromTo(avatar, { boxShadow: '0 0 0 0 rgba(0,0,0,0)' }, { boxShadow: '0 0 0 6px var(--a1)', duration: .2, yoyo: true, repeat: 1, clearProps: 'boxShadow' }, '-=.2');
}

// 积分记录：点开 / 收起时平滑展开，不是一下跳出来
function smoothDetails(page) {
  page.addEventListener('click', e => {
    const summary = e.target.closest('details.account-entry > summary');
    if (!summary || !on()) return;
    const box = summary.parentElement, body = $1(box, 'dl');
    if (!body) return;
    e.preventDefault();
    gsap.killTweensOf(body);
    if (!box.open) {
      box.open = true;
      gsap.fromTo(body, { height: 0, opacity: 0, overflow: 'hidden' }, { height: 'auto', opacity: 1, duration: .28, ease: 'power2.out', clearProps: 'height,opacity,overflow' });
    } else {
      gsap.to(body, { height: 0, opacity: 0, overflow: 'hidden', duration: .22, ease: 'power2.in',
        onComplete: () => { box.open = false; gsap.set(body, { clearProps: 'height,opacity,overflow' }); } });
    }
  });
}

window.LdcAccountMotion = { profileIn, renamed, smoothDetails };
})();
