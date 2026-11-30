// 来点刺激的 · 中英切换
// 页面照常用中文渲染；选了 English 时，这里把页面上出现的中文（文字、placeholder、aria-label、title、弹窗）换成英文。
// 词典：i18n-en.js（界面）+ i18n-content.js（题目）。整句优先，其次规则（带数字/名字的句子），最后按词组替换。
// 名字、输入框内容不翻。玩家昵称里的中文保持原样。
(() => {
'use strict';
const KEY = 'ldc_lang';
const CJK = /[㐀-鿿]/;
let lang = 'zh';
try {
  const q = new URLSearchParams(location.search).get('lang');
  if (q === 'en' || q === 'zh') localStorage.setItem(KEY, q);
  lang = localStorage.getItem(KEY) === 'en' ? 'en' : 'zh';
} catch (e) {}
const audit = /[?&]i18naudit=1/.test(location.search);

const D = Object.create(null);   // 整句
const P = [];                    // [正则, 替换]
let SEG = [];                    // 词组（长的先换）
function add(dict, rules) {
  if (dict) for (const k in dict) D[k] = dict[k];
  if (rules) P.push(...rules);
  SEG = Object.keys(D).filter(k => k.length >= 2 && CJK.test(k)).sort((a, b) => b.length - a.length);
}

// 翻一段文字；翻不了的部分原样返回
function tr(text) {
  if (!text || !CJK.test(text)) return text;
  const lead = text.match(/^\s*/)[0], tail = text.match(/\s*$/)[0];
  const core = text.slice(lead.length, text.length - tail.length);
  return lead + core1(core) + tail;
}
function core1(s) {
  if (D[s] !== undefined) return D[s];
  for (const [re, to] of P) {
    re.lastIndex = 0;
    const m = re.exec(s);
    if (m && m[0] === s) return typeof to === 'function' ? to(...m.slice(1).map(x => x === undefined ? '' : x)) : s.replace(re, to);
  }
  // 按词组替换（例如「阿杰已出局。」→「阿杰 is out.」）
  let out = s;
  for (const k of SEG) {
    if (!CJK.test(out)) break;
    if (out.includes(k)) out = out.split(k).join('\u0001' + D[k] + '\u0002');
  }
  // 中文和英文之间补空格，去掉占位符
  return out.replace(/([^\s(（「\u0001])\u0001/g, '$1 ').replace(/\u0002(?=[^\s.,!?:;)）」\u0001\u0002])/g, ' ').replace(/[\u0001\u0002]/g, '')
    .replace(/，/g, ', ').replace(/。/g, '. ').replace(/：/g, ': ').replace(/？/g, '? ').replace(/！/g, '! ').replace(/、/g, ', ')
    .replace(/（/g, ' (').replace(/）/g, ')').replace(/ +/g, ' ').replace(/ ([,.!?:)])/g, '$1').trim();
}

// ---------- 页面 ----------
const SKIP = 'script,style,textarea,[data-i18n-skip],[contenteditable="true"]';
const ATTRS = ['placeholder', 'aria-label', 'title', 'alt'];
const miss = new Set();
try { if (audit) JSON.parse(sessionStorage.getItem('ldc_i18n_miss') || '[]').forEach(x => miss.add(x)); } catch (e) {}
function note(before, after) {
  if (!audit || !CJK.test(after) || miss.has(before.trim())) return;
  miss.add(before.trim());
  try { sessionStorage.setItem('ldc_i18n_miss', JSON.stringify([...miss])); } catch (e) {}
}
function fixText(n) {
  const v = n.nodeValue;
  if (!v || !CJK.test(v)) return;
  const p = n.parentElement;
  if (!p || p.closest(SKIP)) return;
  const t = tr(v);
  note(v, t);
  if (!audit && t !== v) n.nodeValue = t;
}
function fixAttrs(el) {
  if (el.closest && el.closest('[data-i18n-skip]')) return;
  for (const a of ATTRS) {
    const v = el.getAttribute && el.getAttribute(a);
    if (v && CJK.test(v)) { const t = tr(v); note(v, t); if (!audit && t !== v) el.setAttribute(a, t); }
  }
}
function walk(root) {
  if (root.nodeType === 3) { fixText(root); return; }
  if (root.nodeType !== 1 && root.nodeType !== 9 && root.nodeType !== 11) return;
  if (root.nodeType === 1) { if (root.matches(SKIP)) return; fixAttrs(root); }
  const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) n.nodeType === 3 ? fixText(n) : fixAttrs(n);
}
function start() {
  document.documentElement.lang = 'en';
  walk(document.documentElement);
  new MutationObserver(list => {
    for (const m of list) {
      if (m.type === 'characterData') fixText(m.target);
      else if (m.type === 'attributes') fixAttrs(m.target);
      else m.addedNodes.forEach(walk);
    }
  }).observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  for (const f of ['alert', 'confirm', 'prompt']) {
    const orig = window[f].bind(window);
    window[f] = (msg, ...rest) => orig(tr(String(msg ?? '')), ...rest);
  }
}
if (lang === 'en' || audit) {
  start(); // 在 <head> 里同步加载：页面一边解析一边翻，不会先闪一下中文
  // 词典脚本比 DOMContentLoaded 早加载完；保险起见，词典到了以后再扫一遍
  window.addEventListener('load', () => walk(document.documentElement));
}

const still = () => !document.body || !document.body.animate || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
const pageParts = () => [...document.body.children].filter(el => {
  if (/^(SCRIPT|STYLE|TEMPLATE)$/.test(el.tagName) || el.id === 'fx') return false;
  const cs = getComputedStyle(el);
  return cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity > 0;
});
const FLIP = 'perspective(1000px) rotateY(';
function set(l) {
  try { localStorage.setItem(KEY, l === 'en' ? 'en' : 'zh'); } catch (e) {}
  const u = new URL(location.href); u.searchParams.delete('lang');
  const go = () => location.replace(u.href);
  if (still()) { go(); return; }
  try { sessionStorage.setItem('ldc_lang_fx', '1'); } catch (e) {}
  let done = false; const once = () => { if (!done) { done = true; go(); } };
  pageParts().forEach((el, i, all) => {
    const a = el.animate([{ transform: FLIP + '0deg)' }, { transform: FLIP + '90deg)' }],
      { duration: 260, easing: 'cubic-bezier(.55,0,.8,.2)', fill: 'forwards' });
    if (i === all.length - 1) a.onfinish = once;
  });
  setTimeout(once, 500);
}
// 刚切完语言：先藏起来，页面好了再从另一边翻回来
let flipIn = false;
try { flipIn = sessionStorage.getItem('ldc_lang_fx') === '1'; sessionStorage.removeItem('ldc_lang_fx'); } catch (e) {}
if (flipIn && !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) {
  const hide = document.createElement('style');
  hide.textContent = 'body>*:not(script):not(style):not(#fx){transform:perspective(1000px) rotateY(-90deg)}';
  document.head.appendChild(hide);
  window.addEventListener('DOMContentLoaded', () => requestAnimationFrame(() => {
    pageParts().forEach(el => el.animate([{ transform: FLIP + '-90deg)' }, { transform: FLIP + '0deg)' }],
      { duration: 420, easing: 'cubic-bezier(.2,.9,.3,1.15)' }));
    hide.remove();
  }), { once: true });
  setTimeout(() => hide.remove(), 1500);
}
// 切换按钮的文字：中文界面显示 English，英文界面显示 中文（不被翻译）
const switchLabel = () => (lang === 'en' ? '中文' : 'English');

// 页面里的切换按钮：<button data-lang-switch data-i18n-skip>
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-lang-switch]');
  if (b) { e.preventDefault(); set(lang === 'en' ? 'zh' : 'en'); }
});
document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('[data-lang-switch]').forEach(b => { b.textContent = switchLabel(); });
});

window.LdcI18n = {
  get lang() { return lang; }, add, tr: s => (lang === 'en' ? tr(s) : s), set, switchLabel,
  misses: () => [...miss]
};
})();
