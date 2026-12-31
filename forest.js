// 森林进化论：每人一台手机，不要上帝。规则全在服务器（SQL），这里只画服务器给这台手机看的内容。
(() => {
'use strict';
const cfg = window.LDC_CONFIG || {}, Account = window.LdcAccount, url = new URL(location.href), $ = s => document.querySelector(s);
const page = $('#fr-page'), over = $('#fr-over'), pushEl = $('#fr-push'), modal = $('#fr-dialog');
const mock = url.searchParams.has('mock'), localBackend = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && cfg.supabaseUrl === location.origin;
const PS = mock && url.searchParams.get('p') ? '_p' + url.searchParams.get('p') : '';
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };
const skin = store.get('ldc_skin'); if (['night', 'oc', 'sakura', 'mist', 'frost', 'ink'].includes(skin)) document.documentElement.dataset.skin = skin;
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
const hex = (n = 32) => [...crypto.getRandomValues(new Uint8Array(n))].map(v => v.toString(16).padStart(2, '0')).join('');
const session = hex(), code = /^[0-9]{6}$/.test(url.searchParams.get('r') || '') ? url.searchParams.get('r') : '';
const SUIT = { s:'♠', h:'♥', c:'♣', d:'♦' };
const EVO = {
  eagle:['鹰眼', '任何时候都能看一个人的身份，只能用一次'], thorn:['尖刺', '别人捕食你，要先损失 1 滴血'], immune:['百毒不侵', '别人的能力对你没用，也不能再买别的进化卡'], mutate:['基因突变', '之后拍到进化卡少付 3 滴，最少付 1 滴'], bloody:['嗜血', '捕食赢了，多拿 2 滴'],
  amphibian:['两栖', '遇到同字母的人，不看花色，直接赢'], parasite:['寄生', '选一个宿主，TA 捕食赢多少，你就得多少，选了不能换'], glutton:['大胃王', '每个捕食阶段结束后，再捕食一次'], dodge:['闪避', '被捕食时换成下一位，每个捕食阶段一次'], doom:['种族灭绝', '选一种花色，公布这些人的号码，每人扣 5 滴，只能用一次'],
  giant:['巨大化', '输了少付 2 滴，赢了多拿 2 滴'], scavenge:['食腐', '每有一个人淘汰，你得 5 滴'], hydra:['三头犬', '一次最多捕食 3 个人'], wolfking:['狼王号召', '选最多 2 只小狼。你捕食谁，小狼也捕食谁，赢了分你 3 滴'], goat:['替罪羊', '别人捕食别人时，换成捕食你，只能用一次']
};
const TITLE = { king:'森林之王', killer:'终结者', evolved:'究极进化', doomer:'末日使者', fossil:'史前化石', predator:'终极捕食者', schemer:'幕后操盘手', survivor:'幸存者', tribute:'森林祭品' };
const ERR = {
  not_found:'找不到这个房间。', not_member:'你不在这一局里。', in_progress:'这一局已经开始了，等下一局再来。', full:'13 个人坐满了。', network:'连接断了，正在重试。', server:'服务器暂时没反应。', not_installed:'森林进化论还没有开放。', session_changed:'这个座位在另一台设备打开了。', account_changed:'账号换了，请刷新。', bad_name:'名字不对。',
  phase:'已经到下一步了。', not_yours:'现在轮不到你。', dead:'你已经淘汰。', bad_target:'不能选这个人。', paused:'游戏暂停了。', too_few:'至少 6 个人在线才能开始。', count_changed:'有人离线了，看一下人数再开始。',
  poor:'血不够。', keep_one:'至少给自己留 1 滴。', full_purse:'对方收不了这么多。', no_card:'你没有这张捕食卡。', not_free:'自由阶段才能用。', no_evo:'这张进化卡用过了。', immune:'对方百毒不侵。', immune_self:'百毒不侵不能再买进化卡。', own_king:'不能捕食自己的狼王。', extra_void:'额外捕食不能选有百毒不侵或闪避的人。', top_bid:'现在就是你最高。', outbid:'有人先加价了。'
};
const RED = r => r[1] === 'h' || r[1] === 'd';
let data = null, screen = 'load', token = 'account', offset = 0, timer, busy = false, held = false, dirty = false, shown = '', shownOver = '', lost = false, why = '';
let ui = {}, idOpen = false, receipt = null, seenNews = null, seenMail = null, pushes = [], pushing = false, buzzed = 0, retry = null;
const fresh = () => ({ pick:[], view:null, to:null, amt:'0', kind:0, card:null, book:'t', flip:false });

// ---------- 联网 ----------
const api = (action, args = {}) => {
  const a = { ...args, session };
  if (!mock) return Account.scoped('forest', code, action, a);
  if (!localBackend) return Promise.resolve({ ok:false, error:'not_installed' });
  return fetch(cfg.supabaseUrl + '/rest/v1/rpc/ldc_forest_play', { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ p_code:code, p_token:token, p_action:action, p_args:a }), signal:AbortSignal.timeout(8000) })
    .then(r => r.ok ? r.json() : { ok:false, error:'server' }, () => ({ ok:false, error:'network' }));
};
function notify(e) { const el = $('#fr-notice'); el.textContent = ERR[e] || e; el.classList.remove('hide'); clearTimeout(notify.t); notify.t = setTimeout(() => el.classList.add('hide'), 2600); }
function accept(out) {
  if (!out || out.phase === undefined || (data && out.now < data.now)) return;
  if (!data || out.step !== data.step || out.game !== data.game) { ui = fresh(); if (modal.open && modal.dataset.step) modal.close(); }
  if (data && out.game !== data.game) { seenNews = seenMail = null; receipt = null; idOpen = false; }
  data = out; offset = out.now - Date.now(); screen = 'room'; lost = false;
  collect(); render();
}
async function command(action, args) {
  if (busy) return null;
  busy = true;
  try { const out = await api(action, args); accept(out); if (!out.ok) out.error === 'session_changed' ? stop(out.error) : notify(out.error); return out; } finally { busy = false; }
}
function stop(e) { clearTimeout(timer); screen = 'stopped'; why = e; idOpen = false; receipt = null; render(); }
async function poll() {
  clearTimeout(timer);
  if (screen !== 'room' || document.hidden) return;
  if (!busy) {
    const out = await api('poll');
    if (out.ok) accept(out);
    else if (['network', 'server'].includes(out.error)) { if (!lost) { lost = true; render(); } }
    else if (['session_changed', 'not_member', 'not_found', 'account_changed'].includes(out.error)) return stop(out.error);
  }
  timer = setTimeout(poll, 1000);
}
// 转账：同一笔带同一个编号，断线重发也不会扣两次
async function transfer(action, args) {
  if (busy) return;
  const key = action + JSON.stringify(args);
  if (!retry || retry.key !== key) retry = { key, tx:hex(16) };
  busy = true; render();
  try {
    let out;
    for (let i = 0; i < 4; i++) { out = await api(action, { ...args, tx:retry.tx }); if (!['network', 'server'].includes(out.error)) break; await new Promise(r => setTimeout(r, 700)); }
    if (out.ok && out.receipt) { retry = null; receipt = out.receipt; ui.view = null; ui.amt = '0'; ui.card = null; }
    accept(out);
    if (!out.ok) { if (!['network', 'server'].includes(out.error)) retry = null; notify(out.error); }
  } finally { busy = false; render(); }
}

// ---------- 消息 ----------
const nm = n => n + ' 号', nms = a => a.map(nm).join('、'), evo = k => EVO[k][0];
function newsText(x) {
  const a = x.n;
  return { out:() => `${nms(a)}淘汰`, scavenge:() => `${nm(a[0])}食腐，得 ${a[1]} 滴`, eagle:() => `${nm(a[0])}用了鹰眼`, parasite:() => `${nm(a[0])}寄生在 ${nm(a[1])}身上`, wolfking:() => `${nm(a[0])}的小狼是 ${nms(a[1])}`,
    doom:() => `种族灭绝：${SUIT[a[1]]}\uFE0E 是 ${nms(a[2])}`, skip:() => `${nm(a[0])}不捕食`, sold:() => `${nm(a[0])}拍下${evo(a[1])}，${a[2]} 滴`, unsold:() => `${evo(a[0])}没人要`, dodge:() => `${nm(a[0])}闪避，换成 ${nm(a[1])}`, goat:() => `${nm(a[0])}当替罪羊`, hungry:() => `${nms(a)}饿了` }[x.k]?.() || '';
}
function collect() {
  const m = data.me; if (!m || data.phase === 'lobby') return;
  const news = data.news || [], mail = m.mail || [];
  if (seenNews === null) seenNews = news.length ? news.at(-1).i : 0; if (seenMail === null) seenMail = mail.length;
  for (const x of mail.slice(seenMail)) pushes.push({ html:`<div class="pu cash"><span>${nm(x.from)}转给你${x.card ? '捕食卡' : ''}</span><b>${x.card ? x.card : '+' + x.n}</b></div>`, ms:3800 });
  seenMail = Math.max(seenMail, mail.length);
  // 成交、闪避、饥饿有自己的整页，不再弹
  for (const x of news) if (x.i > seenNews) { seenNews = x.i; if (['out', 'scavenge', 'eagle', 'parasite', 'wolfking', 'doom', 'skip'].includes(x.k)) pushes.push({ html:`<div class="pu"><span>${newsText(x)}</span></div>`, ms:x.k === 'skip' ? 1300 : x.k === 'doom' ? 6000 : 3000 }); }
  if (data.phase === 'over') pushes = [];
  if (data.phase !== 'over') { const mine = (data.phase === 'hunt' && data.turn === m.n) || data.react; if (mine && buzzed !== data.step) { buzzed = data.step; navigator.vibrate?.([120, 60, 120]); } }
  pump();
}
function pump() {
  if (pushing || !pushes.length) return;
  pushing = true; const x = pushes.shift(); pushEl.innerHTML = x.html;
  setTimeout(() => { pushEl.innerHTML = ''; pushing = false; pump(); }, x.ms);
}

// ---------- 小零件 ----------
const DROP = 'M50 6C50 6 14 50 14 74a36 36 0 0 0 72 0C86 50 50 6 50 6Z';
const mini = (n, t) => `<span class="mini"><svg width="15" height="18" viewBox="10 2 80 112" aria-hidden="true"><path d="${DROP}" fill="var(${t ? '--trade' : '--blood'})"/></svg>${n}</span>`;
const sg = d => d > 0 ? '+' + d : d < 0 ? '−' + -d : '0';
const btn = (act, label, kind = 'b1', off = false, extra = '') => `<button class="btn ${kind}" data-f="${act}" ${off ? 'disabled' : ''} ${extra}>${label}</button>`;
const chip = (act, label, on, extra = '') => `<button class="chip ${on ? 'on' : ''}" data-f="${act}" aria-pressed="${Boolean(on)}" ${extra}>${label}</button>`;
const hd = (t, r = '') => `<div class="hd"><h2 class="disp">${t}</h2>${r}</div>`;
const clock = '<time data-clock></time>';
const roleTxt = r => r === 'X' ? 'Joker' : `<span class="${RED(r) ? 'red' : ''}">${SUIT[r[1]]}\uFE0E${r[0]}</span>`;
const front = () => { const r = data.me.role, c = r !== 'X' && RED(r) ? ' red' : ''; return r === 'X' ? `<span class="r jk">Joker</span><span class="n">${nm(data.me.n)}</span>` : `<span class="r${c}">${r[0]}</span><span class="s${c}">${SUIT[r[1]]}\uFE0E</span><span class="n">${nm(data.me.n)}</span>`; };
const tab = (left = '') => `<div class="tabrow">${left}<button class="tab" data-f="id" aria-label="我的身份">身<br>份</button></div>`;
const life = () => `<div class="life">${mini('')}<span>初始血量</span><b>${data.me.life}</b></div>`;
const acct = () => `<div class="acct"><div><span>交易血量</span><span>${nm(data.me.n)}</span></div><strong>${data.me.trade}</strong><div><span>本局还能收 ${data.me.room}</span></div></div>`;
const usable = k => ['eagle', 'parasite', 'wolfking', 'doom'].includes(k) && !data.me.spent.includes(k) && (k === 'eagle' || data.phase === 'free');
const evos = () => data.me.evo.length ? `<div class="sec"><span>进化卡</span><div class="evo">${data.me.evo.map(k => `<button data-f="evo" data-k="${k}" class="${usable(k) ? 'new' : data.me.spent.includes(k) && ['eagle', 'goat', 'doom'].includes(k) ? 'used' : ''}">${evo(k)}</button>`).join('')}</div></div>` : '';
const seat = n => data.seats[n - 1];
const name = n => `<small data-i18n-skip>${esc(seat(n)?.name)}</small>`;
const need = n => data.me.cards.includes(n);
const others = () => data.seats.map((s, i) => ({ ...s, n:i + 1 })).filter(s => s.n !== data.me.n);

// ---------- 每一页 ----------
function lobbyHTML() {
  const n = data.seats.length, deck = n >= 12 ? 'shcd' : n >= 9 ? 'shc' : 'sh', jk = [8, 11].includes(n) ? 2 : [7, 10, 13].includes(n) ? 1 : 0;
  return hd('森林进化论', `<span class="cnt">${n} 人</span>`) + `<div class="pad many">${data.seats.map((s, i) => `<button data-f="swap" data-n="${i + 1}" class="${i + 1 === data.me.n ? 'me' : ''} ${s.online ? '' : 'off'}" aria-label="${i + 1} 号"><b>${i + 1}</b>${name(i + 1)}</button>`).join('')}</div>
    ${n >= 6 ? `<div class="sec"><span>身份牌</span><div class="evo">${[...deck].map(s => `<i class="${s === 'h' || s === 'd' ? 'red' : ''}">${SUIT[s]}\uFE0E K Q J</i>`).join('')}${jk ? `<i>Joker${jk > 1 ? ' × 2' : ''}</i>` : ''}</div></div>` : ''}
    <div class="sec"><span>自由阶段</span><div class="seg">${[5, 8, 10, 15].map(m => chip('minutes', m + ' 分钟', data.minutes === m, `data-m="${m}"`)).join('')}</div></div>
    <div class="foot">${btn('start', n < 6 ? `还差 ${6 - n} 个人` : '开始', 'b1', n < 6)}</div>`;
}
function beatRows() {
  const r = data.me.role, n = data.seats.length, jk = [7, 8, 10, 11, 13].includes(n);
  const row = (a, b) => b.length ? `<div><span>${a}</span><b>${b.join('，')}</b></div>` : '';
  if (r === 'X') return `<div class="beat">${row('捕食别人', ['赢'])}${row('被捕食', ['输'])}${[8, 11].includes(n) ? row('遇到另一个 Joker', ['平']) : ''}</div>`;
  const next = { K:'Q', Q:'J', J:'K' }, prev = { Q:'K', J:'Q', K:'J' }, S = n >= 12 ? { s:'h', h:'c', c:'d', d:'s' } : n >= 9 ? { s:'h', h:'c', c:'s' } : {}, same = n >= 12 ? { s:'c', c:'s', h:'d', d:'h' }[r[1]] : n <= 8 ? { s:'h', h:'s' }[r[1]] : null, lose = Object.keys(S).find(k => S[k] === r[1]);
  return `<div class="beat">${row('赢', ['所有 ' + next[r[0]], ...(S[r[1]] ? [roleTxt(r[0] + S[r[1]])] : [])])}${row('输', ['所有 ' + prev[r[0]], ...(lose ? [roleTxt(r[0] + lose)] : [])])}${same ? row('平', [roleTxt(r[0] + same)]) : ''}${jk ? row('Joker', ['捕食 TA 赢', '被 TA 捕食输']) : ''}</div>`;
}
function revealHTML() {
  const m = data.me;
  return hd('我的身份', clock) + `<button class="idc" data-f="flip">${ui.flip ? front() : '<span class="bk">点一下<br>翻开</span>'}</button>${ui.flip ? beatRows() : ''}
    <div class="foot">${m.ok ? btn('x', `等大家看完 ${data.seen}/${data.seats.length}`, 'b3', true) : btn('seen', '记住了', 'b1', !ui.known)}</div>`;
}
function freeHTML() {
  if (ui.view === 'pay') return payHTML();
  if (ui.view === 'book') return bookHTML();
  return hd(`第 ${data.round} 轮 自由`, clock) + acct() + life() + `<div class="two">${btn('pay-open', '转账')}${btn('book', '账单', 'b3')}</div>
    ${tab(`<div class="sec"><span>捕食卡</span><div class="hand">${data.me.cards.map(c => `<span class="hc">${c}</span>`).join('')}</div></div>${evos()}`)}
    <div class="foot">${btn('done', `${data.me.ok ? '还要聊' : '聊完了'} ${data.done.length}/${data.living}`, data.me.ok ? 'b3' : 'b2')}</div>`;
}
function payHTML() {
  const m = data.me, v = +ui.amt, most = Math.min(m.trade, m.life + m.trade - 1), bad = v > most, t = ui.to;
  return hd('转账', `<div class="seg">${['血', '捕食卡'].map((x, i) => chip('kind', x, ui.kind === i, `data-i="${i}"`)).join('')}</div>`) + `<div class="whos">${others().map(s => `<button data-f="to" data-n="${s.n}" class="${t === s.n ? 'on' : ''}" ${s.alive ? '' : 'disabled'} aria-label="${s.n} 号"><b>${s.n}</b>${name(s.n)}</button>`).join('')}</div>` +
    (ui.kind === 0 ? `<div class="amt ${bad ? 'bad' : ''}"><b>${ui.amt}</b><span class="mut">${bad ? (v > m.trade ? `余额只有 ${m.trade}` : '至少给自己留 1 滴') : `余额 ${m.trade}，转完剩 ${m.trade - v}`}</span></div>
      <div class="keys">${[1, 2, 3, 4, 5, 6, 7, 8, 9, '清空', 0, '删除'].map(k => `<button data-f="key" data-k="${k}" class="${isNaN(k) ? 'w' : ''}">${k}</button>`).join('')}</div>`
    : `<div class="big4">${m.cards.map((c, i) => `<button class="hc ${ui.card === i ? 'on' : ''}" data-f="card" data-i="${i}">${c}</button>`).join('')}</div>`) +
    `<div class="foot">${btn('pay', busy ? '转账中' : t ? `转给 ${nm(t)}` : '选一个人', 'b1', busy || !t || (ui.kind === 0 ? bad || !v : ui.card === null))}${btn('home', '返回', 'b3')}</div>`;
}
const LINE = { open:'开局', thorn:'尖刺', hungry:'饥饿', parasite:'寄生', scavenge:'食腐', doom:'种族灭绝', share:'狼王分血' };
const lineTxt = x => x.k === 'pay' ? `转给 ${nm(x.o)}` : x.k === 'recv' ? `${nm(x.o)}转来` : x.k === 'hunt' ? `捕食 ${nm(x.o)}` : x.k === 'hunted' ? `被 ${nm(x.o)}捕食` : x.k.startsWith('evo_') ? `拍下${evo(x.k.slice(4))}` : LINE[x.k] || '';
const statement = (book, w) => `<div class="box"><ul class="fr-list stm">${book.filter(x => x.w === w).reverse().map(x => `<li><span class="mut">第 ${x.r} 轮</span><span>${lineTxt(x)}</span><em>${sg(x.d)}</em><span class="bal">${x.b}</span></li>`).join('')}</ul></div>`;
function bookHTML() {
  return hd('账单', `<div class="seg">${chip('book-w', '交易血量', ui.book === 't', 'data-w="t"')}${chip('book-w', '初始血量', ui.book === 'l', 'data-w="l"')}</div>`) + (ui.book === 't' ? acct() : life()) + statement(data.me.book, ui.book) + `<div class="foot">${btn('home', '返回', 'b3')}</div>`;
}
function huntHTML() {
  const m = data.me, max = m.evo.includes('hydra') ? 3 : 1, p = ui.pick, noCard = data.free_hunt;
  const why = s => s.n === m.n ? '你' : !s.alive ? '淘汰' : s.shield ? '保护区' : m.king === s.n ? '狼王' : data.extra && (s.evo.includes('immune') || s.evo.includes('dodge')) ? '不能选' : !noCard && !need(s.n) ? '没有卡' : '';
  return hd(data.extra ? '大胃王，再捕食一次' : data.again ? '最后一次机会' : '你要捕食谁', clock) + `<div class="pad ${data.seats.length > 9 ? 'many' : ''}">${data.seats.map((s, i) => { const o = { ...s, n:i + 1 }, w = why(o); return `<button data-f="pick" data-n="${o.n}" data-max="${max}" class="${p.includes(o.n) ? 'on' : ''}" ${w ? 'disabled' : ''} aria-label="${o.n} 号"><b>${o.n}</b>${w ? `<small>${w}</small>` : name(o.n)}</button>`; }).join('')}</div>
    ${tab(`<div class="sec"><div class="seg" style="gap:20px"><span>赢 ${mini('+' + data.n)}</span><span>输 ${mini('−' + data.n)}</span></div></div>` + evos())}
    <div class="foot">${btn('hunt', p.length ? `捕食 ${nms(p)}` : '选一个人', 'b1', !p.length)}${btn('skip', '不捕食', 'b3')}</div>`;
}
const stageName = () => `第 ${data.round} 轮 捕食`;
const waitBox = (label, n, sub = '') => `<div class="wait"><span class="mut">${label}</span><b>${n}</b><span data-i18n-skip>${esc(seat(n)?.name)}</span>${sub}</div>`;
const duel = (a, t, mid = '捕食', la = '', lt = '', ca = '', ct = '') => `<div class="duel"><div class="${ca}"><b>${a}</b>${name(a)}${la}</div><em>${mid}</em><div class="${ct}"><b>${t}</b>${name(t)}${lt}</div></div>`;
function reactHTML() {
  const f = data.fight, k = data.react;
  if (!k) return hd(stageName(), clock) + duel(f.a, f.t) + tab();
  return hd(f.t === data.me.n ? `${nm(f.a)}捕食你` : `${nm(f.a)}捕食 ${nm(f.t)}`, clock) + duel(f.a, f.t) + `<div class="lot"><h3 class="disp">${evo(k)}</h3><p>${k === 'dodge' ? `换成 ${nm(data.to)}被捕食` : '换成捕食你'}</p></div><div class="foot">${btn('react', '用', 'b1', false, 'data-use="1"')}${btn('react', '不用', 'b3')}</div>`;
}
const FX = { thorn:'尖刺', share:'狼王分血', parasite:'寄生' };
function resultHTML() {
  const r = data.result, d = n => r.fx.filter(f => f.n === n && ['win', 'lose'].includes(f.k)).map(f => mini(sg(f.d))).join(''), extra = r.fx.filter(f => FX[f.k]);
  const via = r.via === 'dodge' ? `${nm(r.from)}闪避` : r.via === 'goat' ? `${nm(r.t)}当替罪羊` : r.king ? `${nm(r.king)}的小狼` : '';
  return hd(stageName()) + (via ? `<div class="ctr mut">${via}</div>` : '') + duel(r.a, r.t, '捕食', d(r.a), d(r.t), r.lose === r.a ? 'lose' : '', r.lose === r.t ? 'lose' : '') + `<div class="big">${r.win ? nm(r.win) + '赢' : '平手'}</div>
    ${extra.length ? `<div class="fxs">${extra.map(f => `<span>${nm(f.n)}${FX[f.k]} ${mini(sg(f.d))}</span>`).join('')}</div>` : ''}<div class="ctr mut">${r.out.length ? nms(r.out) + '淘汰' : r.shield ? `${nm(r.lose)}进入保护区` : ''}</div>${tab()}`;
}
function bidHTML() {
  const d = data, m = d.me, mine = d.bidder === m.n;
  const head = hd(`第 ${d.round} 轮 进化`, `<span class="mut">第 ${d.lot} 张，共 ${d.lots} 张</span>`) + `<div class="lot"><h3 class="disp">${evo(d.card)}</h3><p>${EVO[d.card][1]}</p></div>`;
  if (d.phase === 'sold') return head + `<div class="wait">${d.bidder ? `<b>${d.bidder}</b><span class="big">拍下，${d.paid} 滴</span>` : '<span class="big">没人要</span>'}</div>`;
  const buy = d.can_bid && !mine;
  return head + `<div class="price"><b>${d.price}</b><span>${mine ? '你最高' : d.bidder ? `${nm(d.bidder)}出价` : '还没人出价'}</span></div><div class="pbar"><i data-bar></i></div>${tab(evos())}
    <div class="foot"><div class="purses">${mini(m.life)}${mini(m.trade, 1)}</div>${m.alive ? (buy ? `<div class="three">${[1, 2, 3].map(n => btn('bid', '+' + n, 'b1', d.price + n > d.max_bid, `data-n="${n}"`)).join('')}</div>${btn('pass', '不要', 'b3')}` : btn('x', mine ? '等别人加价' : d.passed ? '这张不要' : m.evo.includes('immune') ? '百毒不侵不能买' : '血不够', 'b3', true)) : ''}</div>`;
}
function overHTML() {
  const top = data.rank.filter(x => x.place === 1);
  return hd(data.early ? '提前结束' : '森林之王') + `<div class="big" style="font-size:56px;line-height:1.1">${nms(top.map(x => x.n))}</div>
    <div class="box"><ul class="fr-list">${data.rank.map(x => `<li class="${x.alive ? '' : 'gone'}"><span class="no">${x.n}</span><span>${roleTxt(x.role)}${name(x.n)}<small>${x.titles.filter(t => t !== 'king').slice(0, 2).map(t => TITLE[t]).join('、')}</small></span>${x.alive ? mini(x.total) : '<span class="mut">淘汰</span>'}</li>`).join('')}</ul></div>
    <div class="foot two">${btn('books', '全部账单', 'b3')}${btn('again', '再来一局')}</div>`;
}
function playHTML() {
  const d = data, m = d.me, out = m.alive ? '' : '<div class="ctr mut">你淘汰了，可以继续看</div>';
  switch (d.phase) {
    case 'free': return m.alive ? freeHTML() : ui.view === 'book' ? bookHTML() : hd(`第 ${d.round} 轮 自由`, clock) + `<div class="wait"><span class="big">你淘汰了</span></div>` + tab() + `<div class="foot">${btn('book', '账单', 'b3')}</div>`;
    case 'dice': return hd(stageName(), `<span>${mini('±' + d.n)}</span>`) + waitBox('骰子选中，从这里开始', d.turn) + tab() + out;
    case 'hunt': return d.turn === m.n ? huntHTML() : hd(stageName(), clock) + waitBox(d.extra ? '大胃王再捕食一次' : d.again ? '最后一次机会' : '正在选', d.turn) + tab(m.alive ? evos() : '') + out;
    case 'react': return reactHTML() + out;
    case 'result': return resultHTML() + out;
    case 'hungry': return hd(stageName()) + `<div class="wait"><span class="big">${nms(d.hungry)}饿了</span>${mini('−' + d.n)}</div>` + tab() + out;
    default: return bidHTML() + out;
  }
}
const TICK = '<svg class="ok" viewBox="0 0 54 54" aria-hidden="true"><circle cx="27" cy="27" r="27" fill="#1fa463"/><path d="M15 28l8 8 16-18" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
function overlayHTML() {
  if (idOpen && data?.me?.role) return `<div class="pop"><button class="idc" data-f="id-close" aria-label="收起身份">${front()}</button></div>`;
  if (receipt) { const r = receipt, t = new Date(r.at).toTimeString().slice(0, 8); return `<div class="ok-pop"><div class="rcpt" role="dialog" aria-label="转账成功">${TICK}<h2 class="disp">转账成功</h2><div class="what">${r.card ? `<span class="hc on"><strong>${r.card}</strong></span>` : mini(`<strong>${r.n}</strong>`, 1)}</div>
    <ul class="fr-list"><li><span class="mut">付款</span><span></span><em>${nm(r.from)}</em></li><li><span class="mut">收款</span><span></span><em>${nm(r.to)}</em></li><li><span class="mut">时间</span><span></span><em>第 ${r.r} 轮 ${t}</em></li></ul>${btn('receipt', '完成')}</div></div>`; }
  if (data?.paused && screen === 'room') return `<div class="ok-pop"><div class="rcpt"><h2 class="disp">暂停</h2><span class="mut">${nm(data.paused.by)}点了暂停</span>${btn('resume', '继续')}</div></div>`;
  return '';
}
function render() {
  if (held) { dirty = true; return; }
  dirty = false;
  const d = data; let html = '';
  if (screen === 'enter') html = `<div class="wait"><span class="big">森林进化论</span><span class="mut">${ERR[why] || ''}</span></div><div class="foot">${btn('join', '进入')}</div>`;
  else if (screen === 'stopped') html = `<div class="wait"><span>${ERR[why] || ''}</span></div><div class="foot">${btn('reload', '在这台设备继续')}</div>`;
  else if (screen === 'room') html = d.phase === 'lobby' ? lobbyHTML() : d.phase === 'over' ? overHTML() : d.phase === 'reveal' ? revealHTML() : playHTML();
  if (lost && screen === 'room') html = `<div class="ctr mut">连接断了，正在重试</div>` + html;
  $('#fr-all').hidden = screen !== 'room' || !d || ['lobby', 'over'].includes(d.phase);
  if (html !== shown) { shown = html; page.innerHTML = html; }
  const o = overlayHTML(); if (o !== shownOver) { shownOver = o; over.innerHTML = o; }
  tick();
}
function tick() {
  if (!data) return;
  const left = data.deadline ? Math.max(0, data.deadline - Date.now() - offset) : data.paused?.left ?? 0, s = Math.ceil(left / 1000), t = data.dur >= 60000 ? Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') : String(s);
  document.querySelectorAll('[data-clock]').forEach(e => { if (e.textContent !== t) e.textContent = t; });
  document.querySelectorAll('[data-bar]').forEach(e => { e.style.transform = `scaleX(${data.dur ? Math.min(1, left / data.dur) : 0})`; });
}

// ---------- 弹窗 ----------
function dialog(html, bound) { modal.innerHTML = `<div class="in">${html}${btn('close', '关闭', 'b3')}</div>`; if (bound) modal.dataset.step = '1'; else delete modal.dataset.step; if (!modal.open) modal.showModal(); modal.scrollTop = 0; }
function evoDialog(k) {
  const m = data.me; let act = '';
  if (usable(k)) {
    if (k === 'doom') { const n = data.seats.length; act = `<div class="seg">${[...(n >= 12 ? 'shcd' : 'shc')].map(s => chip('evo-suit', SUIT[s] + '\uFE0E', ui.suit === s, `data-s="${s}"`)).join('')}</div>${btn('evo-use', '用', 'b1', !ui.suit, `data-k="${k}"`)}`; }
    else act = `<div class="whos">${others().filter(s => s.alive || k === 'eagle').map(s => `<button data-f="evo-to" data-k="${k}" data-n="${s.n}" class="${(ui.aim || []).includes(s.n) ? 'on' : ''}" ${s.alive && s.evo.includes('immune') ? 'disabled' : ''} aria-label="${s.n} 号"><b>${s.n}</b>${name(s.n)}</button>`).join('')}</div>${btn('evo-use', '用', 'b1', !(ui.aim || []).length, `data-k="${k}"`)}`;
  }
  const got = k === 'eagle' && m.eye ? `<div class="big">${nm(m.eye.n)} ${roleTxt(m.eye.role)}</div>` : k === 'parasite' && m.host ? `<div class="big">宿主 ${nm(m.host)}</div>` : k === 'wolfking' && m.cubs?.length ? `<div class="big">小狼 ${nms(m.cubs)}</div>` : '';
  dialog(`<h2 class="disp">${evo(k)}</h2><p>${EVO[k][1]}</p>${got}${act}`, true);
}
function allDialog() {
  const have = [...new Set(data.seats.flatMap(s => s.evo))], news = [...(data.news || [])].reverse();
  dialog(`<h2 class="disp">全场</h2><ul class="fr-list">${data.seats.map((s, i) => `<li class="${s.alive ? '' : 'gone'}"><span class="no">${i + 1}</span><span><span data-i18n-skip>${esc(s.name)}</span>${s.online ? '' : '<small>离线</small>'}</span><span class="mut">${s.alive ? s.evo.map(evo).join('、') : '淘汰'}</span></li>`).join('')}</ul>
    ${have.length ? `<dl>${have.map(k => `<dt>${evo(k)}</dt><dd>${EVO[k][1]}</dd>`).join('')}</dl>` : ''}${news.length ? `<h3 class="disp">发生过</h3><ul class="fr-list">${news.map(x => `<li><span class="mut">第 ${x.r} 轮</span><span>${newsText(x)}</span></li>`).join('')}</ul>` : ''}`);
}
function rulesDialog() {
  dialog(`<h2 class="disp">规则</h2><ul class="rl"><li>K 赢 Q，Q 赢 J，J 赢 K</li><li>12 人以上，同字母：♠\uFE0E 赢 ♥\uFE0E，♥\uFE0E 赢 ♣\uFE0E，♣\uFE0E 赢 ♦\uFE0E，♦\uFE0E 赢 ♠\uFE0E，同颜色平手</li><li>9 到 11 人，同字母：♠\uFE0E 赢 ♥\uFE0E，♥\uFE0E 赢 ♣\uFE0E，♣\uFE0E 赢 ♠\uFE0E</li><li>8 人以下，同字母平手，前两轮捕食不用捕食卡</li><li>Joker 捕食谁都赢，被捕食就输，两个 Joker 平手</li></ul>
    <h3 class="disp">捕食</h3><ul class="rl"><li>每次输赢：第 1 轮 2 滴，第 2 轮 3 滴，第 3 轮 4、5 滴，第 4 轮 6、7 滴</li><li>输了先扣初始血量，不够再扣交易血量，两个都空就淘汰</li><li>没捕食也没被捕食，就会饿，扣一样多</li><li>第 1、2 轮输的人进保护区，这一轮不能再被捕食</li></ul>
    <h3 class="disp">交易血量</h3><ul class="rl"><li>自由阶段才能转，马上到账，不能撤回</li><li>整局最多从别人那里收 10 滴</li></ul>
    <h3 class="disp">进化卡</h3><dl>${Object.values(EVO).map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>`);
}
function menuDialog() {
  const on = screen === 'room' && data && !['lobby', 'over'].includes(data.phase);
  dialog(`<h2 class="disp">菜单</h2>${btn('rules', '规则', 'b3')}${on ? btn('pause', '暂停', 'b3') + btn('end', ui.ending ? '再点一次，结束这一局' : '结束这一局', 'b3') : ''}${screen === 'room' && data && ['lobby', 'over'].includes(data.phase) ? btn('leave', '离开座位', 'b3') : ''}<button class="btn b3" data-lang-switch data-i18n-skip>${window.LdcI18n?.switchLabel() || 'English'}</button>`);
}

// ---------- 操作 ----------
async function join() { why = ''; const out = await api('join', mock ? { name:store.get('ldc_name' + PS) || '玩家' } : {}); if (!out.ok) { screen = 'enter'; why = out.error; return render(); } accept(out); poll(); }
async function act(k, b) {
  const D = b.dataset, n = Number(D.n);
  switch (k) {
    case 'join': return join();
    case 'reload': return location.reload();
    case 'x': return;
    case 'close': return modal.close();
    case 'menu': ui.ending = false; return menuDialog();
    case 'rules': return rulesDialog();
    case 'all': return allDialog();
    case 'pause': modal.close(); return command('pause');
    case 'end': if (!ui.ending) { ui.ending = true; return menuDialog(); } modal.close(); return command('end');
    case 'leave': { modal.close(); const out = await api('leave'); if (out.ok) location.href = $('#fr-back').href; else notify(out.error); return; }
    case 'swap': return n === data.me.n ? null : command('swap', { to:n });
    case 'minutes': return command('minutes', { m:Number(D.m) });
    case 'start': return command('start', { n:data.seats.length });
    case 'flip': ui.flip = !ui.flip; ui.known = true; return render();
    case 'id': idOpen = true; return render();
    case 'id-close': idOpen = false; return render();
    case 'receipt': receipt = null; return render();
    case 'pay-open': ui.view = 'pay'; return render();
    case 'home': ui.view = null; return render();
    case 'book': ui.view = 'book'; return render();
    case 'book-w': ui.book = D.w; return render();
    case 'kind': ui.kind = Number(D.i); return render();
    case 'to': ui.to = n; return render();
    case 'card': ui.card = Number(D.i); return render();
    case 'key': ui.amt = D.k === '清空' ? '0' : D.k === '删除' ? ui.amt.slice(0, -1) || '0' : (ui.amt + D.k).replace(/^0+(?=\d)/, '').slice(0, 2); return render();
    case 'pay': return ui.kind === 0 ? transfer('pay', { to:ui.to, n:+ui.amt }) : transfer('card', { to:ui.to, card:data.me.cards[ui.card] });
    case 'pick': { const max = Number(D.max), p = ui.pick; ui.pick = p.includes(n) ? p.filter(x => x !== n) : max === 1 ? [n] : p.length < max ? [...p, n] : p; return render(); }
    case 'hunt': return command('hunt', { list:ui.pick });
    case 'react': return command('react', { use:Boolean(D.use), step:data.step });
    case 'bid': return command('bid', { add:n, price:data.price });
    case 'evo': ui.aim = []; ui.suit = null; return evoDialog(D.k);
    case 'evo-to': { const max = D.k === 'wolfking' ? 2 : 1, p = ui.aim; ui.aim = p.includes(n) ? p.filter(x => x !== n) : max === 1 ? [n] : p.length < max ? [...p, n] : p; return evoDialog(D.k); }
    case 'evo-suit': ui.suit = D.s; return evoDialog('doom');
    case 'evo-use': {
      const out = await command({ eagle:'eye', parasite:'host', doom:'doom', wolfking:'cubs' }[D.k], { to:ui.aim?.[0], list:ui.aim, suit:ui.suit });
      if (out?.ok) { ui.aim = []; D.k === 'doom' ? modal.close() : evoDialog(D.k); } return;
    }
    case 'books': return dialog(`<h2 class="disp">全部账单</h2>${data.books.map((bk, i) => `<details><summary>${nm(i + 1)} <span data-i18n-skip>${esc(seat(i + 1).name)}</span></summary><h3 class="disp">交易血量</h3>${statement(bk, 't')}<h3 class="disp">初始血量</h3>${statement(bk, 'l')}</details>`).join('')}`);
    default: return command(k);   // seen、done、skip、pass、resume、again
  }
}
document.addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (b && !b.disabled) act(b.dataset.f, b); });
const release = () => { held = false; if (dirty) setTimeout(() => { if (!held) render(); }, 0); };
document.addEventListener('pointerdown', e => { held = Boolean(e.target.closest('button')); });
document.addEventListener('pointerup', release); document.addEventListener('pointercancel', release);
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (ui.flip) { ui.flip = false; render(); } if (idOpen) { idOpen = false; render(); } } else if (screen === 'room') poll(); });
setInterval(tick, 200);

(async () => {
  const back = new URL('index.html', location.href);
  if (code) back.searchParams.set('r', code);
  if (mock) { back.searchParams.set('mock', '1'); if (url.searchParams.get('p')) back.searchParams.set('p', url.searchParams.get('p')); }
  $('#fr-back').href = back.href;
  if (!code) return location.replace(back.href);
  if (mock) { const key = 'ldc_forest_token_' + code + PS; token = store.get(key); if (!token) store.set(key, token = hex()); }
  else {
    const me = await Account.load();
    if (!me.ok) { if (me.error === 'account_required') return Account.requireLogin(); screen = 'enter'; why = me.error; return render(); }
    const out = await api('lobby'); if (!out.ok) { screen = 'enter'; why = out.error; return render(); }
  }
  join();
})();
})();
