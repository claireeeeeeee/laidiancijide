// 来点刺激的 · 网页（首页 / 房间大厅 / 摇骰子）
(() => {
'use strict';
const A = window.LdcApi;
const Account = window.LdcAccount;
const sound = window.LdcSound;
const $ = s => document.querySelector(s);
const app = $('#app'), overlay = $('#overlay'), toastEl = $('#toast');
const Q = new URLSearchParams(location.search);
const PS = A.MOCK && Q.get('p') ? '_p' + Q.get('p') : '';          // 模拟模式下用 &p=2 扮演别的玩家
const LS = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
  del(k) { try { localStorage.removeItem(k); } catch (e) {} }
};
const tokKey = code => 'ldc_tok_' + code + PS;
const NAME_KEY = 'ldc_name' + PS;
const SKIN_KEY = 'ldc_skin' + (Q.has('mock') ? PS : '');
const ADMIN_KEY = 'ldc_admin';
const GAMES = [
  { id: 'dice', name: '摇骰子', k: '骰', hl: 'hl1' },
  { id: 'truth', name: '真心话<br>大冒险', plain: '真心话大冒险', k: '题', hl: 'hl2' },
  { id: 'king', name: '国王游戏', k: '王', hl: 'hl3' },
  { id: 'bluff', name: '瞎掰王', k: '掰', hl: 'hl1' },
  { id: 'undercover', name: '谁是卧底', k: '卧', hl: 'hl2' },
  { id: 'werewolf', name: '狼人杀', k: '狼', hl: 'hl2' },
  { id: 'forest', name: '森林进化论', k: '森', hl: 'hl3' }
];
const gameName = id => (GAMES.find(g => g.id === id) || {}).plain || (GAMES.find(g => g.id === id) || {}).name || '';
const SKINS = [['night', '深夜'], ['oc', '蜜橙'], ['sakura', '樱粉'], ['mist', '星雾'], ['frost', '霜蓝'], ['ink', '墨红']];
// 每套皮肤：浏览器顶栏颜色、菜单里的色块
const SKIN_META = {
  night: ['#1E1033', 'linear-gradient(135deg,#FF4FA3 50%,#3EE6E0 50%)'],
  oc: ['#F3F7FC', 'linear-gradient(135deg,#FF9A3C 50%,#104E8B 50%)'],
  sakura: ['#FFEAF3', 'linear-gradient(135deg,#FFCEE3 0 33%,#678EC9 33% 66%,#262277 66%)'],
  mist: ['#ECE5F4', 'linear-gradient(135deg,#ECE5F4 0 33%,#8B7FD3 33% 66%,#C59E55 66%)'],
  frost: ['#F3F8FC', 'linear-gradient(135deg,#E2EEF7 0 33%,#5AA8DC 33% 66%,#2B5A7D 66%)'],
  ink: ['#1A1012', 'linear-gradient(135deg,#0B0708 0 33%,#E02B3E 33% 66%,#C9A04B 66%)']
};
const ERR = {
  scores_unavailable: '积分榜暂时打不开',
  werewolf_people: '正好七位玩家在场才能开局',
  werewolf_in_progress: '这一局已经发牌，下一局可以参加',
  werewolf_guard_repeat: '不能连续两晚守护同一位玩家',
  werewolf_potion: '现在不能使用这瓶药',
  undercover_people: '至少四位玩家进入谁是卧底才能开局',
  already_voted: '这次投票已经提交',
  warnings_pending: '请先发出剩余的警告牌',
  bluff_settings_owner: '由当前负责设置的玩家操作',
  account_required: '请先登录',
  busy: '已经有一个提议在等大家同意', not_ready: '这个游戏还在做，下一版上线', same: '已经在玩这个了', not_paused: '游戏没有暂停',
  bad_target: '现在不能跳过 TA', paused: '游戏暂停中', phase: '已经到下一步了', not_in_round: '正在同步本轮名单，请重试',
  already: '你已经摇过了', stale: '这个提议已经结束了', network: '网络不太好，再试一次', not_member: '你已经不在这个房间了',
  not_found: '没有这个房间，检查一下房间号', forbidden: '管理员钥匙不对', bad_name: '名字要 1 到 12 个字', name_taken: '这个昵称已有座位，请换一个名字', full: '房间满了（最多 16 人）',
  not_yours: '现在不是你来操作', empty: '这个分类没有题了', bad_code: '房间号要 6 位数字', code_taken: '这个房间号已经有了',
  king_people: '至少两位玩家在线才能开始', king_numbers: '请选择有效的挑战号码', king_text: '命令要写 1 到 200 个字',
  king_offline: '有相关玩家离线，可以等 TA 回来或重新安排本轮',
  need3: '至少 3 位玩家入座才能玩', finished: '预设的轮数已经玩完了', no_warns: '警告牌用完了', not_installed: '服务器还没装好', server: '服务器出错了，再试一次', no_game: '现在没有在玩游戏', bad_kind: '操作不对', bad_action: '操作不对'
};
const TTYPES = [{ id: 'truth', name: '真心话', hl: 'hl1' }, { id: 'dare', name: '大冒险', hl: 'hl2' }, { id: 'quiz', name: '智力问答', hl: 'hl3' }];
const TCATS = {
  truth: ['感情隐私', '个人糗事', '友情关系', '秘密心事', '大胆提问'],
  dare: ['搞怪表演', '社交挑战', '互动任务', '动作挑战', '随机整活'],
  quiz: ['明星娱乐', '影视动漫', '生活常识', '脑筋急转弯', '逻辑推理', '朋友默契']
};
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- 状态 ----------
const S = {
  view: 'home', code: null, token: null, data: null, sig: '', offset: 0, lastNotice: null,
  tType: 'truth', tCat: '',
  kingDraft: { key: null, parts: [''], numbers: [] },
  rolling: false, landed: false, menu: false, sheet: null, offline: false, flicked: false, motion: null, avatars: {}
};
let unsub = null, pollTimer = null, tickTimer = null, inflight = false, bumpTimer = null;

// ---------- 工具 ----------
let toastTimer = null;
function toast(msg) {
  toastEl.textContent = msg; toastEl.classList.remove('hide');
  if (window.LdcMotion) LdcMotion.toast(toastEl);
  clearTimeout(toastTimer); toastTimer = setTimeout(() => toastEl.classList.add('hide'), 2600);
}
const me = () => S.data && S.data.me;
const st = () => (S.data && S.data.state) || {};
const players = () => (S.data && S.data.players) || [];
const pname = id => players().find(x => x.id === id)?.name || S.data?.alias_names?.[id] || '离开的人';
const names = ids => ids.map(pname).join('、');
const onlineIds = () => players().filter(p => p.online).map(p => p.id);
const serverNow = () => Date.now() + S.offset;
// 我现在在哪个游戏页面（null = 大厅）。每个人各走各的
const myGame = () => ((st().where || {})[me()]) || null;
const inGameIds = g => players().filter(p => p.online && (st().where || {})[p.id] === g).map(p => p.id);
const gameSeatCount = g => players().filter(p => st().where?.[p.id] === g).length;
// 打过字之后重新加载一次页面再进房间：清掉 iPhone「摇动以撤销」的撤销记录，摇骰子时就不会弹「撤销键入」
// 换页时浏览器自带的过渡（View Transitions）：只给进房这一次用，旧页面淡出、新页面淡入，中间不会闪白
window.addEventListener('pageswap', e => { if (e.viewTransition && !window.__ldcEntering) e.viewTransition.skipTransition(); });
function cleanEnter(code) {
  const u = new URL(location.href); u.hash = '';
  u.searchParams.set('r', code);
  try { sessionStorage.setItem('ldc_enter_fx' + PS, code); } catch (e) {}   // 让 motion.js 播一次进房动画
  if (window.LdcMotion && LdcMotion.captureFrom) LdcMotion.captureFrom(code);
  window.__ldcEntering = true;   // 记下输入的房间号在哪，进房后从那里飞过去
  try { (document.activeElement || {}).blur && document.activeElement.blur(); } catch (e) {}
  location.replace(u.toString());
}
function drawingLink(code) {
  const link = new URL('drawing.html', location.href);
  if (code) {
    link.searchParams.set('r', code);
    link.searchParams.set('from', code);
    link.searchParams.set('lobby', '1');
  }
  if (A.MOCK) { link.searchParams.set('mock', '1'); if (Q.get('p')) link.searchParams.set('p', Q.get('p')); }
  return esc(link.href);
}
function roomLink(code) {
  const u = new URL(location.href); u.search = ''; u.hash = '';
  u.searchParams.set('r', code);
  if (A.MOCK) u.searchParams.set('mock', '1');
  return u.toString();
}
async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch (e) {
    const t = document.createElement('textarea'); t.value = text; t.style.position = 'fixed'; t.style.opacity = '0';
    document.body.appendChild(t); t.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (e2) {}
    t.remove(); return ok;
  }
}
function setSkin(k) {
  document.documentElement.dataset.skin = k; LS.set(SKIN_KEY, k);
  const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = (SKIN_META[k] || SKIN_META.night)[0];
}
const skinBtn = () => `<button class="icon-btn round" data-act="skin" aria-label="皮肤和音效设置" aria-haspopup="true"><span class="skin-dot"></span></button>`;
const profileLink = () => !A.MOCK && Account.state.user
  ? `<a class="icon-btn player-profile-link" href="${esc(Account.pageURL())}" title="${esc(Account.state.user.nickname)}"><span class="player-profile-avatar" aria-hidden="true">${esc([...Account.state.user.nickname][0])}</span>个人中心</a>` : '';
// 头像：跟着名字走。'e:🐱' 是图案，data:image 是照片，没有就用名字第一个字
const AV_PIC = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const AV_EMO = ['🐱', '🐶', '🦊', '🐼', '🐰', '🐻', '🐯', '🐸', '🐧', '🦄', '🐙', '🦖', '🍓', '🍑', '🥑', '🍩', '🌈', '🔥', '⚡', '🌙', '⭐', '🍀', '🎲', '👻'];
function avHTML(name, cls = '', tag = 'i', attrs = '') {
  const a = (S.avatars || {})[name] || '';
  if (AV_PIC.test(a)) return `<${tag} class="${cls} av-pic" style="background-image:url('${a}')"${attrs}></${tag}>`;
  const emo = a.startsWith('e:') && AV_EMO.includes(a.slice(2));
  return `<${tag} class="${cls}${emo ? ' av-emo' : ''}"${attrs}>${esc(emo ? a.slice(2) : [...(name || '')][0] || '?')}</${tag}>`;
}
// 房间里有人进出、或者有人说换了头像：重新拿一次大家的头像
let avKey = '', avBusy = false;
async function loadAvatars(force) {
  const key = S.code + '|' + players().map(p => p.name).sort().join('|');
  if ((!force && key === avKey) || avBusy || !S.code || !A.avatars) return;
  avKey = key; avBusy = true;
  try {
    const r = await A.avatars(S.code, S.token);
    if (r && r.ok !== false && r.avatars && JSON.stringify(r.avatars) !== JSON.stringify(S.avatars)) { S.avatars = r.avatars; S.sig = ''; render(); }
  } catch (e) {} finally { avBusy = false; }
}
// 照片：裁成正方形缩到 128px，存成小 jpeg
function avFromFile(file) {
  return new Promise((ok, no) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const c = document.createElement('canvas'), n = 128, side = Math.min(img.naturalWidth, img.naturalHeight);
      c.width = c.height = n;
      c.getContext('2d').drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, n, n);
      URL.revokeObjectURL(url); ok(c.toDataURL('image/jpeg', .8));
    };
    img.onerror = () => { URL.revokeObjectURL(url); no(new Error('bad_image')); };
    img.src = url;
  });
}
async function saveAvatar(av) {
  const my = players().find(p => p.id === me()); if (!my) return;
  const r = await A.setAvatar(S.code, S.token, av);
  if (!r || r.ok === false) { toast(ERR[r && r.error] || '出错了'); return; }
  S.avatars = { ...S.avatars }; if (av) S.avatars[my.name] = av; else delete S.avatars[my.name];
  A.say(S.code, 'avatar', { name: my.name });
  S.sheet = null; renderOverlay(); render();
  const el = app.querySelector('.me-av > i');
  if (el && window.LdcMotion && LdcMotion.avSwap) LdcMotion.avSwap(el);
}
// 房间里的个人中心：自己的积分、排名、改名字、离开房间
const meBtn = () => {
  const my = players().find(p => p.id === me());
  return `<button class="icon-btn player-profile-link" data-act="me" aria-haspopup="dialog">${avHTML(my ? my.name : '', 'player-profile-avatar', 'span', ' aria-hidden="true"')}个人中心</button>`;
};
const pts = n => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n);
// 积分榜：同分同名次；前三上领奖台（2 1 3 排），其余接在下面
function boardHTML(list) {
  let rank = 0, last = null;
  const rows = list.map((p, i) => { if (p.balance !== last) { rank = i + 1; last = p.balance; } return { ...p, rank, i }; });
  if (!rows.length) return '<p>房间里还没有人</p>';
  const sub = p => `${p.me ? '<em>我</em>' : ''}${p.room_points ? `<small>本房间 ${pts(p.room_points)}</small>` : ''}`;
  const pod = [rows[1], rows[0], rows[2]].filter(Boolean).map(p => `<div class="pod ${p.me ? 'me' : ''}" data-rank="${Math.min(p.rank, 3)}">
      ${p.rank === 1 && p.balance > 0 ? '<s class="crown" aria-hidden="true">👑</s>' : ''}${avHTML(p.name, 'av' + p.i % 3)}
      <span class="pname">${esc(p.name)}${sub(p)}</span><b class="bpts">${p.balance}</b>
      <div class="pstep"><span>${p.rank}</span></div></div>`).join('');
  const rest = rows.slice(3).map(p => `<div class="brow ${p.me ? 'me' : ''}">
      <span class="brank">${p.rank}</span><span class="bname">${esc(p.name)}${sub(p)}</span>
      <b class="bpts">${p.balance}</b></div>`).join('');
  return `<div class="board"><div class="podium">${pod}</div>${rest}</div>`;
}
const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const dieHTML = (v, cls = '') => `<div class="die ${cls}" id="die" role="img" aria-label="${v ? v + ' 点' : '骰子'}">${
  Array.from({ length: 9 }, (_, i) => `<span class="${PIPS[v || 6].includes(i) ? 'on' : ''}"></span>`).join('')}</div>`;
function setDieFace(v) {
  const d = $('#die'); if (!d) return;
  [...d.children].forEach((s, i) => s.className = PIPS[v].includes(i) ? 'on' : '');
}

// ---------- 首页 ----------
function homeHTML() {
  const admin = !!LS.get(ADMIN_KEY);
  return `
  <div class="topbar">${profileLink()}<div class="grow"></div>${skinBtn()}</div>
  <main class="screen">
    <h1 class="home-title disp hl1 big grad ${S.flicked ? '' : 'flick'}">来点刺激的<span class="spark" style="right:-4px;top:-40px;font-size:30px" aria-hidden="true">✦</span><span class="spark" style="left:4px;bottom:-56px;font-size:18px" aria-hidden="true">✦</span></h1>
    <div class="home-sub disp">来都来了</div>
    <div class="push stack">
      ${admin ? `<a class="link" href="account.html?admin=1">账号管理</a><div class="row2" style="display:grid;grid-template-columns:1fr auto;gap:10px">
        <button class="btn b3" data-act="admin-create">创建房间</button>
        <button class="btn b3" style="width:auto;padding:16px" data-act="admin-rooms">我建的</button></div>` : ''}
      <div class="room-cap" style="margin:0">房间号</div>
      <label class="code-wrap" aria-label="房间号">
        <div class="code-boxes" id="boxes">${Array.from({ length: 6 }, () => '<b></b>').join('')}</div>
        <input class="code-input" id="codeInput" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="off" aria-label="输入 6 位房间号">
      </label>
      <div class="err" id="homeErr"></div>
      <button class="btn b1" data-act="join">加入</button>
    </div>
    ${window.LdcInstallGuide.slot()}
  </main>`;
}
function paintBoxes() {
  const v = ($('#codeInput') || {}).value || '';
  const bs = document.querySelectorAll('#boxes b');
  bs.forEach((b, i) => { b.textContent = v[i] || ''; b.classList.toggle('cur', i === Math.min(v.length, 5) && document.activeElement === $('#codeInput')); });
  if (window.LdcMotion) LdcMotion.typed([...bs], v.length);
}

// ---------- 输名字 ----------
function nameHTML() {
  return `
  <div class="topbar"><button class="icon-btn" data-act="home">‹ 首页</button><div class="grow"></div>${skinBtn()}</div>
  <main class="screen">
    <div class="h-cap">房间 ${esc(S.code)}</div>
    <h1 class="h-title disp">你叫什么</h1>
    <div class="stack">
      <input type="text" id="nameInput" class="name-input" maxlength="12" autocomplete="nickname" placeholder="名字" value="${esc(LS.get(NAME_KEY) || '')}"
        style="width:100%;font-size:20px;padding:16px;border-radius:14px;border:1.5px solid var(--line);background:var(--well);color:var(--ink)">
      <div class="err" id="nameErr"></div>
    </div>
    <div class="push"><button class="btn b1" data-act="name-submit">进入</button></div>
  </main>`;
}

// ---------- 房间 ----------
function proposalHTML() {
  const p = st().proposal; if (!p) return '';
  const on = onlineIds(), yes = on.filter(id => p.votes[id]).length;
  const sec = Math.max(0, Math.ceil((p.deadline - serverNow()) / 1000));
  let what = '';
  if (p.kind === 'switch_game') what = p.payload.game ? `想玩${gameName(p.payload.game)}` : '想回大厅';
  else if (p.kind === 'resume') what = '想继续';
  else if (p.kind === 'skip_player') what = `想跳过${esc(pname(p.payload.player))}`;
  else if (p.kind === 'king_start') what = `提议${p.payload.player === 'random' ? '开始国王游戏' : `让${esc(pname(p.payload.player))}当国王`} · ${p.payload.mode === 'public' ? '公开编号' : '秘密编号'}`;
  else if (p.kind === 'king_redeal') what = '想重新发编号';
  else if (p.kind === 'king_skip') what = '想跳过当前命令';
  else if (p.kind === 'bluff_redraw') what = '想换题（身份重新分）';
  else if (p.kind === 'bluff_void') what = '想让这轮作废';
  else if (p.kind === 'restart_round') what = st().game === 'truth' ? '想换个玩法' : st().game === 'bluff' ? '想改设置' : '想重开这一轮';
  const voted = !!p.votes[me()], mine = p.by === me();
  const btns = mine ? `<button class="no" data-act="vote" data-id="${p.id}" data-yes="0">撤回</button>`
    : voted ? '' : `<button class="yes" data-act="vote" data-id="${p.id}" data-yes="1">同意</button><button class="no" data-act="vote" data-id="${p.id}" data-yes="0">不了</button>`;
  return `<div class="ask" role="alert"><p>${mine ? '你' : esc(pname(p.by))}${what}<span>${yes}/${on.length}，<span data-countdown="${p.deadline}">${sec}</span> 秒</span></p>${btns}</div>`;
}
// 有人在别的游戏里准备好 / 开局：提示不在那个页面的人「去看看」
function inviteHTML() {
  const inv = st().invite;
  if (!inv || inv.by === me() || inv.game === myGame() || (S.inviteSeen || 0) >= inv.at || serverNow() - inv.at > 90000) return '';
  const what = inv.what === 'ready' ? '准备好了' : '开局了';
  return `<div class="ask invite" role="alert"><p>${esc(pname(inv.by))}在${gameName(inv.game)}${what}</p>
    <button class="yes" data-act="goto" data-game="${inv.game}">去看看</button><button class="no" data-act="invite-dismiss" data-at="${inv.at}">忽略</button></div>`;
}
function peopleHTML() {
  return `<div class="people">${players().map(p => `<span class="p ${p.online ? '' : 'off'} ${p.id === me() ? 'me' : ''}" data-pid="${esc(p.id)}">
    ${avHTML(p.name, 'av' + p.seat % 3)}${esc(p.name)}${p.id === me() ? '<em>我</em>' : ''}</span>`).join('')}</div>`;
}
function lobbyHTML() {
  return `
    <div class="room-cap">房间号</div>
    <div class="room-no disp hl2 ${S.flicked ? '' : 'flick'}">${esc(S.code)}</div>
    <div class="share"><button class="chip" data-act="copy-link">复制链接</button><button class="chip" data-act="share">二维码</button></div>
    ${peopleHTML()}
    ${window.LdcInstallGuide.slot()}
    <div class="push"></div>
    <div class="games">${GAMES.map(g => {
      const ready = A.GAMES_READY.includes(g.id);
      const n = inGameIds(g.id).length;
      return `<button class="g ${ready ? '' : 'soon'}" data-act="goto" data-game="${g.id}"><span class="k ${g.hl}">${g.k}</span><h3>${g.name}${!ready ? '<small>下一版</small>' : n ? `<small>${n} 人在玩</small>` : ''}</h3></button>`;
    }).join('')}<a class="g draw-home" href="${drawingLink(S.code)}"><span class="k hl3">画</span><h3>有内鬼，继续画！</h3></a></div>`;
}
function diceHTML() {
  const d = st().dice || {}, my = me();
  if (d.phase === 'ready') {
    const on = players().filter(p => inGameIds('dice').includes(p.id));
    const iReady = (d.ready || []).includes(my);
    return `
      <div class="h-cap">摇骰子</div>
      <h1 class="h-title disp">准备</h1>
      <div class="list">${on.map(p => `<div class="row"><span class="who">${esc(p.name)}${p.id === my ? '（我）' : ''}</span>
        <span class="st ${(d.ready || []).includes(p.id) ? 'ok' : ''}">${(d.ready || []).includes(p.id) ? '准备好了' : '还没准备'}</span></div>`).join('')}</div>
      <p class="note">${on.length < 2 ? '至少 2 个人在线才能开始' : '在线的人都准备好就自动开始'}</p>
      <div class="push stack">${iReady ? '<button class="btn b3" data-act="unready">取消准备</button>' : '<button class="btn b1" data-act="ready">准备好了</button>'}</div>`;
  }
  if (d.phase === 'rolling') {
    const inRound = (d.participants || []).includes(my), done = (d.done || []).includes(my);
    const mine = d.results && d.results[my];
    let top = '';
    if (!inRound) top = '<button class="btn b1" data-act="goto" data-game="dice">加入本轮</button>';
    else if (done && !S.rolling) top = `<div class="die-stage">${dieHTML(mine, S.landed ? 'landed' : '')}</div><p class="mine">你摇到了 <b>${mine}</b>，等其他人</p>`;
    else top = `<div class="die-stage">${dieHTML(S.rollFace || 6, S.rolling ? 'rolling' : '')}</div>
      <p class="note">${motionNote()}</p>`;
    const rows = (d.participants || []).map(id => {
      const ok = (d.done || []).includes(id);
      const p = players().find(x => x.id === id);
      return `<div class="row" data-pid="${esc(id)}"><span class="who">${esc(pname(id))}${id === my ? '（我）' : ''}${p && !p.online ? '<span class="st">（离线）</span>' : ''}</span>
        ${ok ? '<span class="st ok">已摇</span>' : `<span class="st">还没摇</span>${id !== my ? `<button class="mini" data-act="skip" data-pid="${id}">跳过</button>` : ''}`}</div>`;
    }).join('');
    const doneN = (d.done || []).length, all = (d.participants || []).length;
    return `
      <div class="h-cap">第 ${d.round} 轮，${doneN}/${all} 已摇${d.roll_deadline ? ' · ' + countdown(d.roll_deadline) : ''}</div>
      <h1 class="h-title disp">摇一摇</h1>
      ${top}
      <div class="list" style="margin-top:14px">${rows}</div>
      <div class="push stack" style="margin-top:16px">
        ${inRound && !done ? `<button class="btn b1" data-act="roll" ${S.rolling ? 'disabled' : ''}>掷骰子</button>` : ''}
      </div>`;
  }
  if (d.phase === 'reveal') {
    const order = [...(d.participants || [])].sort((a, b) => (d.results[b] || 0) - (d.results[a] || 0));
    const rows = order.map(id => {
      const ask = d.askers.includes(id), take = d.takers.includes(id);
      return `<div class="row"><span class="n ${ask ? 'hl1' : take ? 'hl2' : 'dim'}">${d.results[id]}</span><span class="who">${esc(pname(id))}</span>
        ${ask ? '<span class="tag hl1">出题</span>' : take ? '<span class="tag hl2">挑战</span>' : ''}</div>`;
    }).join('');
    const verdict = d.all_same ? '全员一样，再摇一轮吧' : `${esc(names(d.askers))} 出题，${esc(names(d.takers))} 挑战`;
    return `
      <div class="h-cap">第 ${d.round} 轮</div>
      <h1 class="h-title disp">点数揭晓</h1>
      <div class="list reveal">${rows}</div>
      <p class="verdict">${verdict}</p>
      <div class="push stack">
        ${d.all_same ? '<button class="btn b1" data-act="next-round">再摇一轮</button>'
          : '<button class="btn b1" data-act="to-truth">去真心话大冒险</button><button class="btn b2" data-act="next-round">再摇一轮</button>'}
      </div>`;
  }
  return '';
}
// ---------- 真心话大冒险 ----------
const tDoers = t => t.mode === 'turns' && t.order.length ? [t.order[t.turn]] : t.mode === 'dice' ? (t.takers || []) : [];
// 摇骰子并列最大时只让一个人出题：从第（轮数 % 人数）个赢家开始，第一个在线的人；都不在线就谁都可以（和数据库 _ldc_t_can 一致）
function tChooser(t) {
  const on = onlineIds(), a = t.askers || [], n = a.length, r = +t.round || 0;
  for (let k = 0; k < n; k++) { const id = a[(r + k) % n]; if (on.includes(id)) return id; }
  return null;
}
function tCan(t, kind) {
  if (kind === 'chooser' && t.mode === 'dice') { const c = tChooser(t); return !c || c === me(); }
  const on = onlineIds();
  const a = tDoers(t).filter(x => on.includes(x));
  return a.length === 0 || a.includes(me());
}
const tActors = (t, kind) => (kind === 'chooser' && t.mode === 'dice' ? (tChooser(t) ? [tChooser(t)] : t.askers) : tDoers(t));
const typeName = id => (TTYPES.find(x => x.id === id) || {}).name || '';
function truthHTML() {
  const t = st().truth || {}, my = me();
  const youOr = ids => ids.length === 1 && ids[0] === my ? '你' : esc(names(ids));
  if (t.phase === 'setup') {
    return `
      <div class="h-cap">真心话大冒险</div>
      <h1 class="h-title disp">怎么玩</h1>
      <div class="stack">
        <button class="g wide" data-act="t-start" data-mode="free"><span class="k hl1">抽</span><h3>自由抽题<small>抽到什么，大家自己定谁来</small></h3></button>
        <button class="g wide" data-act="t-start" data-mode="turns" data-order="seat"><span class="k hl2">轮</span><h3>轮流挑战<small>按进房间的顺序</small></h3></button>
        <button class="g wide" data-act="t-start" data-mode="turns" data-order="random"><span class="k hl3">乱</span><h3>随机顺序轮流<small>每一圈重新打乱</small></h3></button>
      </div>`;
  }
  if (t.phase === 'choose') {
    const can = tCan(t, 'chooser');
    const doers = tDoers(t), choosers = tActors(t, 'chooser');
    const cap = t.mode === 'turns' ? `第 ${t.lap || 1} 圈` : t.mode === 'dice' ? `第 ${t.round} 轮骰子的惩罚` : '自由抽题';
    const title = t.mode === 'turns' ? `轮到${youOr(doers)}` : t.mode === 'dice' ? `${youOr(doers)}接受挑战` : '抽一题';
    const who = t.mode === 'dice' ? `${(t.askers || []).length > 1 ? '并列最大，' : ''}${youOr(choosers)}来选题` : '';
    const cats = TCATS[S.tType] || [];
    return `
      <div class="h-cap">${cap}</div>
      <h1 class="h-title disp">${title}</h1>
      ${who ? `<p class="note" style="text-align:left;margin:-8px 0 12px">${who}</p>` : ''}
      <div class="types">${TTYPES.map(x => `<button class="type ${S.tType === x.id ? 'on' : ''}" data-act="t-type" data-type="${x.id}" ${can ? '' : 'disabled'}><span class="disp ${x.hl}">${x.name}</span></button>`).join('')}</div>
      <div class="chips">${['', ...cats].map(c => `<button class="chip ${S.tCat === c ? 'on' : ''}" data-act="t-cat" data-cat="${esc(c)}" ${can ? '' : 'disabled'}>${c || '随机'}</button>`).join('')}</div>
      <div class="push stack">
        ${can ? '<button class="btn b1" data-act="t-draw">抽一题</button>' : `<p class="note">等${esc(names(choosers.filter(x => onlineIds().includes(x))))}选题</p>`}
        ${t.mode !== 'dice' ? '<button class="link" data-act="t-restart">换个玩法</button>' : ''}
      </div>`;
  }
  if (t.phase === 'question' && t.q) {
    const q = t.q, canDo = tCan(t, 'doer'), canChoose = tCan(t, 'chooser'), doers = tDoers(t);
    let extra = '';
    if (q.type === 'quiz' && q.has_answer && !t.show_answer) extra += '<button class="btn b3" data-act="t-answer">看答案</button>';
    if (t.show_answer && q.answer) extra += `<div class="answer"><b>答案</b>${esc(q.answer)}${q.explain ? `<small>${esc(q.explain)}</small>` : ''}</div>`;
    if (q.target) {
      const targetOn = onlineIds().includes(q.target);
      if (t.verdict) extra += `<div class="answer"><b>${esc(pname(q.target))}说</b>${t.verdict === 'right' ? '答对了' : '答错了'}</div>`;
      else if (q.target === my || !targetOn) extra += `<p class="note">${q.target === my ? '你来判断' : `${esc(pname(q.target))}不在线，大家来判断`}</p><div class="row2"><button class="btn b3" data-act="t-verdict" data-right="1">答对了</button><button class="btn b3" data-act="t-verdict" data-right="0">答错了</button></div>`;
      else extra += `<p class="note">由${esc(pname(q.target))}判断对不对</p>`;
    }
    return `
      <div class="h-cap">${typeName(q.type)}，${esc(q.cat)}</div>
      <h1 class="h-title disp">${doers.length ? `${youOr(doers)}${q.type === 'dare' ? '来挑战' : '来回答'}` : typeName(q.type)}</h1>
      <div class="qcard"><p>${esc(q.text)}</p></div>
      <div class="stack" style="margin-top:14px">${extra}</div>
      <div class="push stack" style="margin-top:16px">
        ${canDo ? '<button class="btn b1" data-act="t-done">完成</button>' : `<p class="note">等${esc(names(doers))}完成</p>`}
        <div class="row2">
          ${canChoose ? '<button class="btn b3" data-act="t-redraw">换一题</button>' : '<span></span>'}
          ${canDo ? '<button class="btn b3" data-act="t-skip">跳过</button>' : '<span></span>'}
        </div>
      </div>`;
  }
  if (t.phase === 'done') {
    const l = t.last || {};
    return `
      <div class="h-cap">第 ${t.round} 轮骰子的惩罚</div>
      <h1 class="h-title disp">${l.skipped ? '跳过了' : '挑战完成'}</h1>
      ${l.text ? `<div class="qcard dim-card"><p>${esc(l.text)}</p></div>` : ''}
      <div class="push stack">
        <button class="btn b1" data-act="t-back-dice">再摇一轮</button>
        <button class="btn b3" data-act="back-lobby">回大厅</button>
      </div>`;
  }
  return '';
}

const isKingSelf = k => k && k.king === me();
// 国王的命令像拼句子：文字空位和号码交替，parts 比 numbers 多一个
const kcText = d => d.parts.map((t, i) => t + (i < d.numbers.length ? d.numbers[i] + '号' : '')).join('').trim();
const kcWidth = v => Math.max(1.6, [...v].reduce((a, ch) => a + (ch.charCodeAt(0) > 255 ? 1 : .58), 0) + .6);
function kcHTML(d) {
  const only = !d.numbers.length;
  return d.parts.map((t, i) => {
    const last = i === d.parts.length - 1;
    const gap = `<input class="kc-gap${last ? ' last' : ''}" data-gap="${i}" value="${esc(t)}" maxlength="120" enterkeyhint="done"${only ? ' placeholder="写命令，点上面的号码放进句子"' : ''} style="width:${kcWidth(t)}em">`;
    return gap + (i < d.numbers.length ? `<button class="kc-tok" data-act="k-tok" data-i="${i}" data-num="${d.numbers[i]}">${d.numbers[i]}号</button>` : '');
  }).join('');
}
const CROWN = '<span class="crown" aria-hidden="true"><svg viewBox="0 0 64 44"><path d="M2 12l14 11L32 3l16 20 14-11-5 30H7z" fill="currentColor"/><circle cx="2" cy="12" r="3" fill="currentColor"/><circle cx="32" cy="3" r="3" fill="currentColor"/><circle cx="62" cy="12" r="3" fill="currentColor"/></svg></span>';
function kingHTML() {
  const k = st().king;
  if (!k) return '';
  const online = inGameIds('king');            // 只算在国王游戏页面的在线玩家（和服务器一致）
  if (k.phase === 'setup') {
    const joined = players().filter(p => online.includes(p.id));
    const mode = k.mode === 'public' ? 'public' : 'secret';
    return `<div class="h-cap">国王游戏</div><h1 class="h-title disp">准备</h1>
      <div class="people king-joined">${joined.map(p => `<span class="p ${p.id === me() ? 'me' : ''}">${avHTML(p.name, 'av' + p.seat % 3)}${esc(p.name)}${p.id === me() ? '<em>我</em>' : ''}</span>`).join('')}</div>
      <div class="timer-row"><span>编号</span>${[['secret', '秘密'], ['public', '公开']].map(([v, n]) =>
        `<button class="chip ${mode === v ? 'on' : ''}" aria-pressed="${mode === v}" data-act="k-mode" data-v="${v}">${n}</button>`).join('')}</div>
      <p class="note king-mode-tip">${mode === 'public' ? '公开：所有人的编号都摆出来，国王知道几号是谁，可以点名' : '秘密：每人只看到自己的编号，国王不知道几号是谁，只能盲点号码'}</p>
      <div class="push stack">
        ${online.length < 2 ? '<p class="note">至少 2 人</p>' : ''}
        <button class="btn b1" data-act="k-start" ${online.length < 2 ? 'disabled' : ''}>开始</button>
      </div>`;
  }
  const isKing = k.king === me();
  const myNumber = k.numbers[me()];
  const numbers = k.mode === 'public'
    ? `<div class="chips king-numbers">${Object.entries(k.numbers).sort((a, b) => a[1] - b[1])
        .map(([id, n]) => `<span class="chip">${n}号 ${esc(pname(id))}</span>`).join('')}</div>`
    : myNumber ? `<p class="note">只有你能看到自己的编号：<b class="my-num">${myNumber}号</b></p>` : '';
  const head = `<div class="h-cap">国王游戏，第 ${k.round} 轮</div>
    <h1 class="h-title disp king-title">${CROWN}${isKing ? '你是国王' : `${esc(pname(k.king))}是国王`}</h1>${numbers}`;
  const restart = '<button class="link" data-act="k-restart">重新开始</button>';
  if (k.phase === 'command') {
    const draft = S.kingDraft;
    const buttons = Array.from({ length: k.size }, (_, i) => i + 1).map(n =>
      `<button class="chip ${draft.numbers.includes(n) ? 'on' : ''}" aria-pressed="${draft.numbers.includes(n)}" data-act="k-num" data-num="${n}">${n}号</button>`).join('');
    return head + (isKing ? `<div class="stack king-controls">
      <div>选择一个或多个号码<div class="chips">${buttons}</div></div>
      <div class="stack">自写命令<div class="kc-sentence">${kcHTML(draft)}</div></div>
      <button class="btn b1" data-act="k-publish" data-type="custom">发布命令</button>
      <div>或从题库抽一题<div class="chips">${TTYPES.map(x => `<button class="chip" data-act="k-publish" data-type="${x.id}">${x.name}</button>`).join('')}</div></div>
    </div>` : '<p class="note">等国王发布命令</p>') +
      `<div class="push stack"><button class="link" data-act="k-redeal" ${online.length < 2 || !online.includes(k.king) ? 'disabled' : ''}>重新发编号</button>${restart}</div>`;
  }
  const myTask = k.targets.includes(me()), q = k.q;
  const task = `<div class="qcard king-controls"><p>${esc(q.text)}</p></div>
    <div class="chips">${k.targets.map(id => `<span class="chip">${esc(pname(id))}：${k.results[id] === 'done' ? '已完成' : k.results[id] === 'skip' ? '已跳过' : '等待挑战'}</span>`).join('')}</div>
    ${k.show_answer && q.answer ? `<div class="answer"><b>答案</b>${esc(q.answer)}${q.explain ? `<small>${esc(q.explain)}</small>` : ''}</div>` : ''}`;
  if (k.phase === 'challenge') {
    return head + task + `<div class="push stack">
      ${!k.show_answer && q.has_answer && (isKing || myTask) ? '<button class="btn b3" data-act="k-answer">看答案</button>' : ''}
      ${myTask && !k.results[me()] ? '<div class="row2"><button class="btn b1" data-act="k-result" data-result="done">完成挑战</button><button class="btn b3" data-act="k-result" data-result="skip">我跳过</button></div>' : ''}
      <button class="link" data-act="k-skip">跳过这条命令</button>${restart}</div>`;
  }
  const eligible = k.targets.filter(id => k.results[id] === 'done' && online.includes(id));
  const canPick = isKing || (!online.includes(k.king) && Boolean(myNumber));
  return head + task + `<div class="push stack">
    <p class="note">${eligible.length && online.length >= 2 ? canPick ? '从已完成挑战的人中选下一任国王' : '等国王交接' : '等待完成挑战的玩家上线，或重新开始'}</p>
    ${canPick && eligible.length && online.length >= 2 ? `<div class="chips">${eligible.map(id =>
      `<button class="chip" data-act="k-next" data-player="${esc(id)}">${esc(pname(id))}接任</button>`).join('')}</div>
      ${eligible.length > 1 ? '<button class="btn b1" data-act="k-next" data-player="random">随机选下一任</button>' : ''}` : ''}
    ${restart}</div>`;
}

// ---------- 瞎掰王 ----------
// ---------- 瞎掰王 ----------
const BANKS = [['mix', '知识题'], ['story', '故事'], ['en', '英文题'], ['en_story', '英文故事']];
const BROUNDS = [[1, '单轮'], [3, '3 轮'], [5, '5 轮'], [8, '8 轮'], [0, '不限']];
const autoWarns = n => (n <= 8 ? 1 : 2);   // 3–8 人 1 张，9 人以上 2 张
const ROLE_NAME = { smart: '大聪明', honest: '老实人', bluffer: '捣蛋鬼' };
// 兼容正在玩的旧题，隐藏旧版写在题目末尾的领域标记。
const qMain = t => String(t || '').split('｜')[0];
const qBody = q => `<p>${esc(qMain(q.text))}</p>${q.hints?.length
  ? `<div class="q-hints" aria-label="三个提示">${q.hints.map(tag => `<span class="qhint">${esc(tag)}</span>`).join('')}</div>`
  : ''}`;

// 规则卡：设置页默认展开；游戏中点底部「规则」打开
function bluffRules(open, act) {
  return `<div class="rules"><button class="rules-h" data-act="${act}">怎么玩<span>${open ? '收起' : '展开'}</span></button>${!open ? '' : `<div class="rules-b">
    <p><strong>适合 3–16 人。每轮由大聪明听取其他玩家的解释，并从中找出唯一的老实人。</strong></p>
    <h2>角色</h2>
    <ul>
      <li><strong class="t-smart">大聪明（1 人）</strong>：身份公开。负责选题、发出警告牌，并在线下讨论结束后指认老实人。</li>
      <li><strong class="t-honest">老实人（1 人）</strong>：身份保密。知识题中，根据正确解释发言；故事题中，讲述一件真实发生的事。</li>
      <li><strong class="t-bluffer">捣蛋鬼（其余玩家）</strong>：身份保密。知识题中，编出一个可信的解释；故事题中，编出一段符合题意的经历。目标是让大聪明相信你是老实人。</li>
    </ul>
    <h2>回合流程</h2>
    <ol>
      <li><strong>报名与分配身份。</strong>系统从自愿报名的玩家中随机选出大聪明。无人报名时，从本轮玩家中随机选出一人。随后分配老实人和捣蛋鬼。在线玩家确认身份后进入选题，离线玩家保留本轮身份。</li>
      <li><strong>选题与准备。</strong>大聪明从候选题中选一道。知识题附有三个公开提示，其中一条符合题意，两条是干扰项。选定题目后，老实人可随时查看正确解释，揭晓时向全体玩家公布。故事题根据题面准备发言。</li>
      <li><strong>线下讨论。</strong>玩家在线下自由发言。讨论结束后，由大聪明开始指认。</li>
      <li><strong>指认与揭晓。</strong>讨论结束且警告牌全部发出后，大聪明有一次机会指认老实人。确认后立即揭晓身份并结算本轮积分。</li>
    </ol>
    <h2 id="bluff-warning-title">警告牌</h2>
    <p>讨论期间，大聪明可以随时向任意候选玩家发出警告牌。同一轮内，每位玩家最多收到一张。警告牌按本轮人数分配，须在指认前全部发出，分数在本轮结束后结算。</p>
    <table class="bluff-warnings" aria-labelledby="bluff-warning-title">
      <thead><tr><th scope="col">本轮人数</th><th scope="col">警告牌</th></tr></thead>
      <tbody>
        <tr><th scope="row">3–8 人</th><td>1 张</td></tr>
        <tr><th scope="row">9–16 人</th><td>2 张</td></tr>
      </tbody>
    </table>
    <table class="bluff-points">
      <caption>积分</caption>
      <thead><tr><th scope="col">本轮结果</th><th scope="col">大聪明</th><th scope="col">老实人</th><th scope="col">捣蛋鬼</th></tr></thead>
      <tbody>
        <tr><th scope="row">指认正确（3–6 人）</th><td>+1</td><td>+1</td><td>—</td></tr>
        <tr><th scope="row">指认正确（7–16 人）</th><td>+2</td><td>+1</td><td>—</td></tr>
        <tr><th scope="row">指认错误</th><td>0</td><td>—</td><td>被指认者 +1</td></tr>
        <tr><th scope="row">警告捣蛋鬼</th><td>+1</td><td>—</td><td>被警告者 −1</td></tr>
        <tr><th scope="row">警告老实人</th><td>−3</td><td>−1</td><td>—</td></tr>
      </tbody>
    </table>
    <p>同一轮的加减分可以叠加，积分可以为负。作废轮不计分。游戏结束后按总分排名，同分并列。</p>
  </div>`}</div>`;
}
function roleTip(role, mode) {
  if (role === 'smart') return '不知道答案。选题、听发言、发警告牌，最后找出唯一的老实人';
  if (role === 'honest') return mode === 'knowledge' ? '选定题目后可以查看正确解释。讨论时请按真实含义说明。' : '讲一件真实发生过的事，不能编';
  if (role === 'bluffer') return mode === 'knowledge' ? '你看不到答案，现场编一个像真的解释' : '编一件没发生过、但听起来像真的事';
  return '正在同步身份';
}
function bluffScores(b) {
  const sc = b.scores || {}, ids = Object.keys(sc);
  if (!ids.length) return '';
  ids.sort((x, y) => sc[y] - sc[x]);
  return `<div class="h-cap" style="margin-top:18px">总分</div><div class="list">${ids.map(id => `<div class="row bscore" data-pid="${id}"><span class="who">${esc(pname(id))}${id === me() ? '（我）' : ''}</span><span class="n" style="font-size:26px;width:auto">${sc[id]}</span></div>`).join('')}</div>`;
}
const bluffRole = (b, id) => b?.smart === id ? 'smart' : b?.roles?.[id];
function privateRoleCard(visible, badge, detail = '') {
  const open = Boolean(S.roleOpen);
  return `<section class="qcard bluff-word-card" aria-label="本轮卡片">
    ${visible}
    <button type="button" class="bluff-flip" data-act="flip-role" aria-expanded="${open}" aria-controls="private-role-detail">
      <span class="bluff-flip-faces">
        <span class="bluff-flip-face" aria-hidden="${open}">翻开身份</span>
        <span class="bluff-flip-face bluff-flip-back" aria-hidden="${!open}">${badge}<small>翻回隐藏</small></span>
      </span>
    </button>
    <div id="private-role-detail" ${open ? '' : 'hidden'}>${detail}</div>
  </section>`;
}
function bluffCard(b) {
  const role = bluffRole(b, me());
  const q = b.q || {};
  // 第一张：题目 + 提示，所有人固定可见
  const topic = q.text ? `<section class="qcard bluff-topic-card" aria-label="本轮题目">${qBody(q)}</section>` : '';
  if (role === 'smart') return topic;
  if (!role) return topic + `<p class="note">正在同步身份</p>`;
  // 第二张：身份（老实人另有正确解释），默认背面朝上，点一下翻面
  const open = Boolean(S.roleOpen);
  const answer = role === 'honest' && q.answer
    ? `<span class="answer"><b>正确解释</b>${esc(q.answer)}${q.explain ? `<small>${esc(q.explain)}</small>` : ''}</span>` : '';
  return `${topic}
    <button type="button" class="qcard bluff-id-card" data-act="b-toggle-info" aria-pressed="${open}" aria-controls="bluff-private-info" aria-label="${open ? '翻回背面' : '翻开身份'}">
      <span class="bluff-id-back" ${open ? 'hidden' : ''}><span class="bluff-id-mark" aria-hidden="true">?</span>点一下翻开身份</span>
      <span id="bluff-private-info" class="bluff-private-info" ${open ? '' : 'hidden'}>
        <span class="rtag r-${role}">${ROLE_NAME[role]}</span>
        <span class="bluff-id-tip">${esc(roleTip(role, b.mode))}</span>
        ${answer}
        <small class="bluff-id-hint">点一下翻回去</small>
      </span>
    </button>`;
}
function showPrivateRole(open) {
  S.roleOpen = open;
  const toggle = $('[data-act="b-toggle-info"]');
  if (toggle) {
    const swap = () => {
      toggle.setAttribute('aria-pressed', String(open));
      toggle.setAttribute('aria-label', open ? '翻回背面' : '翻开身份');
      $('#bluff-private-info').hidden = !open;
      toggle.querySelector('.bluff-id-back').hidden = open;
    };
    // 翻面：先转到侧面（看不见），换内容，再转回来；卡片高度在翻开前不变，旁人看不出身份
    clearTimeout(toggle._flip);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || toggle.getAttribute('aria-pressed') === String(open)) { swap(); return; }
    toggle.classList.remove('flip-in');
    toggle.classList.add('flip-out');
    toggle._flip = setTimeout(() => {
      swap();
      toggle.classList.remove('flip-out');
      void toggle.offsetWidth;
      toggle.classList.add('flip-in');
    }, 110);
    return;
  }
  const button = $('[data-act="flip-role"]');
  if (!button) return;
  button.setAttribute('aria-expanded', String(open));
  button.querySelector('.bluff-flip-face').setAttribute('aria-hidden', String(open));
  button.querySelector('.bluff-flip-back').setAttribute('aria-hidden', String(!open));
  $('#private-role-detail').hidden = !open;
}
const roundText = b => `第 ${b.round}${b.rounds > 0 ? ' / ' + b.rounds : ''} 轮`;
const warnTag = (b, id) => ((b.warned || []).includes(id) ? '<span class="wtag">警告</span>' : '');
function countdown(deadline) {
  if (typeof deadline !== 'number') return '';
  return `<span data-countdown="${deadline}">${Math.max(0, Math.ceil((deadline - serverNow()) / 1000))}</span> 秒`;
}

function bluffHTML() {
  const b = st().bluff || {}, my = me();
  const inRound = (b.players || []).includes(my), isSmart = b.smart === my;
  const canSmart = isSmart;
  const youOr = id => id === my ? '你' : esc(pname(id));
  const links = (redraw) => `<div class="foot"><button class="link" data-act="b-rules-top">规则</button>${redraw ? '<button class="link" data-act="b-redraw">换题</button>' : ''}<button class="link" data-act="b-void">这轮作废</button></div>`;
  const rulesTop = S.bRulesTop ? bluffRules(true, 'b-rules-top') : '';
  const q = b.q || {};
  // 被大聪明警告了：自己手机上一直显示，直到本轮揭晓
  const myWarn = !isSmart && (b.warned || []).includes(my) ? `<div class="wnote" data-pid="${esc(my)}"><span class="wtag">警告</span><b>你收到了一张警告牌</b></div>`
    : !isSmart && b.phase === 'speak' && aimAtMe(b) ? `<div class="wnote aim"><span class="wtag">警告</span><b>大聪明的黄牌对准了你……</b></div>` : '';

  if (b.phase === 'setup') {
    const on = gameSeatCount('bluff');
    const editor = b.settings_order?.[0];
    const canEdit = editor === my;
    const chips = (list, cur, act) => list.map(([v, n]) => `<button class="chip ${cur === v ? 'on' : ''}" aria-pressed="${cur === v}" data-act="${act}" data-v="${v}" ${canEdit ? '' : 'disabled'}>${n}</button>`).join('');
    const wN = b.warn_on !== false ? autoWarns(on) : 0;
    return `
      <div class="h-cap">瞎掰王</div>
      <h1 class="h-title disp">设置</h1>
      ${bluffRules(S.bRules !== false, 'b-rules')}
      ${canEdit ? '' : `<p class="note">${editor ? `${esc(pname(editor))}正在设置，等 TA 开始游戏。` : '正在确认负责设置的玩家。'}</p>`}
      <div class="timer-row wrap"><span>题库</span>${chips(BANKS, b.bank, 'b-bank')}</div>
      <div class="timer-row"><span>警告牌</span>${chips([[1, '开'], [0, '关']], b.warn_on !== false ? 1 : 0, 'b-warnon')}</div>
      <div class="timer-row wrap"><span>轮数</span>${chips(BROUNDS, [0, 1, 3, 5, 8].includes(b.rounds) ? b.rounds : 5, 'b-rounds')}</div>
      <p class="note" style="text-align:left">已入座 ${on} 人：警告牌 ${wN} 张，指认 1 次</p>
      ${canEdit ? bluffScores(b) : ''}
      <div class="push stack">
        ${on < 3 ? '<p class="note">至少 3 位玩家入座才能开始</p>' : ''}
        <button class="btn b1" data-act="b-start" ${!canEdit || on < 3 ? 'disabled' : ''}>开始游戏</button>
      </div>`;
  }
  if (b.phase === 'recruit') {
    const want = b.want || {};
    const rows = (b.players || []).map(id => `<div class="row"><span class="who">${esc(pname(id))}${id === my ? '（我）' : ''}</span>
      <span class="st ${want[id] === true ? 'ok' : ''}">${want[id] === true ? '想当' : want[id] === false ? '不当' : '还没选'}</span></div>`).join('');
    return `
      <div class="h-cap">${roundText(b)}</div>
      <h1 class="h-title disp">谁当大聪明</h1>
      <p class="tip">大聪明不知道答案，负责选题、听发言、发警告牌，最后找出老实人。有人想当就从里面抽一个，没人想当就随机。</p>
      <div class="list">${rows}</div>
      <div class="push stack">${inRound ? `<div class="row2">
        <button class="btn ${want[my] === true ? 'b1' : 'b3'}" data-act="b-want" data-yes="1">我想当</button>
        <button class="btn ${want[my] === false ? 'b1' : 'b3'}" data-act="b-want" data-yes="0">这轮不当</button></div>` : '<p class="note">正在同步本轮名单</p>'}
</div>`;
  }
  if (b.phase === 'roles') {
    const role = bluffRole(b, my);
    const seen = (b.seen || []).includes(my);
    return `
      ${rulesTop}
      <div class="h-cap">${roundText(b)}${isSmart ? '' : '，大聪明是' + youOr(b.smart)}</div>
      <h1 class="h-title disp">你的身份</h1>
      <div class="rolecard r-${role || 'none'}">
        <div class="disp">${role ? ROLE_NAME[role] : '正在发放身份'}</div>
        <p>${roleTip(role, b.mode)}</p>
      </div>
      <p class="tip">大聪明的身份大家都知道；老实人和捣蛋鬼的身份保密，别说出来。本轮：警告牌 ${b.warns_left || 0} 张，指认 1 次。</p>
      <p class="note">${(b.seen || []).length}/${b.players.length} 已确认</p>
      <div class="push stack">${inRound && !seen ? `<button class="btn b1" data-act="b-seen">我知道了</button>` : '<p class="note">等其他人确认</p>'}</div>
      ${links(false)}`;
  }
  if (b.phase === 'choose') {
    const ch = b.choices || [];
    if (S.bChoice && !ch.some(c => c.id === S.bChoice)) S.bChoice = null;
    if (!ch.length) return `
      <div class="h-cap">${roundText(b)}</div>
      <h1 class="h-title disp">题玩完了</h1>
      <p class="tip">这个房间已经玩过这个题库的所有题，换个题库再玩。</p>
      <div class="push stack"><button class="btn b1" data-act="b-void">这轮作废</button></div>`;
    if (!canSmart) return `
      ${rulesTop}
      <div class="h-cap">${roundText(b)}</div>
      <h1 class="h-title disp">${esc(pname(b.smart))}在选题</h1>
      ${links(false)}`;
    return `
      ${rulesTop}
      <div class="h-cap">${roundText(b)}</div>
      <h1 class="h-title disp">选一道</h1>
      <p class="tip">${b.mode === 'story' ? '选一道大家都能讲的题目。' : '题目和三个提示大家都能看到，只有老实人能看到解释。'}</p>
      <div class="choices">${ch.map(c => `<button class="qcard choice ${S.bChoice === c.id ? 'on' : ''}" data-act="b-choice" data-id="${esc(c.id)}">${qBody(c)}</button>`).join('')}</div>
      <div class="push stack" style="margin-top:14px">
        <button class="btn b1" data-act="b-choose" ${!S.bChoice ? 'disabled' : ''}>${S.bChoice ? '就这道' : '先选一道'}</button>
        ${ch.length > 1 ? `<button class="link" data-act="b-more">换两道</button>` : ''}
      </div>
      ${links(false)}`;
  }
  if (b.phase === 'think') {
    const ready = (b.ready || []).includes(my);
    return `
      ${rulesTop}
      <div class="h-cap">${roundText(b)}</div>
      <h1 class="h-title disp">准备</h1>
      ${bluffCard(b)}
      <div class="push stack" style="margin-top:14px">
        ${inRound && !ready ? `<button class="btn b1" data-act="b-ready">准备完成</button>` : `<p class="note">${(b.ready || []).length}/${b.players.length} 准备好了</p>`}
      </div>
      ${links(true)}`;
  }
  if (b.phase === 'speak') {
    const candidates = b.order || [], warned = b.warned || [];
    const canWarn = isSmart && b.warns_left > 0;
    if (!canWarn || !candidates.includes(S.bWarn) || warned.includes(S.bWarn)) S.bWarn = null;
    const avOf = id => { const p = players().find(x => x.id === id); return avHTML(pname(id), 'av' + (p ? p.seat % 3 : 0)); };
    const rows = isSmart && (b.warns_left > 0 || warned.length) ? candidates.map(id => {
      const info = `${avOf(id)}<span class="nm">${esc(pname(id))}</span>${warned.includes(id) ? '<span class="wtag">警告</span>' : ''}${S.bWarn === id ? '<span class="wpark" aria-hidden="true"></span>' : ''}`;
      return canWarn && !warned.includes(id)
        ? `<button type="button" class="wchip" aria-pressed="${S.bWarn === id}" data-act="b-warn-pick" data-pid="${id}">${info}</button>`
        : `<div class="wchip ${warned.includes(id) ? 'is-warned' : 'is-off'}" data-pid="${id}">${info}</div>`;
    }).join('') : '';
    const left = Math.max(b.warns_left || 0, 0), inDeck = left - (S.bWarn ? 1 : 0);
    const deck = inDeck > 0 ? Array.from({ length: inDeck }, (_, i) => `<i style="--i:${i}"></i>`).join('') : '<i class="empty"></i>';
    return `
      ${isSmart ? rulesTop : ''}
      <div class="h-cap">${roundText(b)}</div>
      <h1 class="h-title disp">线下讨论</h1>
      ${bluffCard(b)}${myWarn}
      ${isSmart ? `<div class="stack discussion-actions">
        ${rows ? `<section class="wbox" aria-label="警告牌">
          <div class="wbox-head"><div class="wdeck" aria-hidden="true">${deck}</div>
            <div class="wbox-t"><b>警告牌</b><small>${left ? `还剩 ${left} 张` : '已发完'}</small></div></div>
          <div class="wgrid">${rows}</div>
          ${canWarn ? `<button class="btn wbtn" data-act="b-warn" ${!S.bWarn ? 'disabled' : ''}><i aria-hidden="true"></i>${S.bWarn ? '给' + esc(pname(S.bWarn)) + '发警告牌' : '发警告牌'}</button>` : ''}
        </section>` : ''}
        <button class="btn b1" data-act="b-discuss-done" ${b.warns_left > 0 ? 'disabled' : ''}>讨论结束，开始指认</button>
      </div>${links(true)}` : ''}`;
  }
  if (b.phase === 'guess') {
    if (!canSmart) return `
      <div class="h-cap">${roundText(b)}</div>
      <h1 class="h-title disp">大聪明正在指认</h1>
      ${bluffCard(b)}${myWarn}`;
    const cands = b.order || [];
    if (S.bPick && !cands.includes(S.bPick)) S.bPick = null;
    return `
      ${rulesTop}
      <div class="h-cap">${roundText(b)}</div>
      <h1 class="h-title disp">谁是老实人</h1>
      ${bluffCard(b)}
      <p class="tip">只有 1 次机会，确认后立即揭晓。</p>
      <div class="cands">${cands.map(id => `<button class="cand ${S.bPick === id ? 'on' : ''}" data-act="b-cand" data-pid="${id}">${esc(pname(id))}${id === my ? '（我）' : ''}${warnTag(b, id)}</button>`).join('')}</div>
      <div class="push stack"><button class="btn b1" data-act="b-pick" ${!S.bPick ? 'disabled' : ''}>${S.bPick ? `确定是${esc(pname(S.bPick))}` : '先选一个人'}</button><p class="note">确定后不能改</p></div>
      ${links(false)}`;
  }
  if (b.phase === 'reveal') {
    const roles = b.roles || {};
    const ids = [b.smart, ...(b.order && b.order.length ? b.order : Object.keys(roles))].filter((x, i, a) => x && a.indexOf(x) === i);
    const rows = ids.map(id => {
      const role = id === b.smart ? 'smart' : roles[id];
      const d = (b.delta || {})[id];
      const mark = (b.wrong || []).includes(id) ? '<span class="st">（被指错）</span>' : id === b.pick && b.correct ? '<span class="st">（被找到）</span>' : '';
      return `<div class="row"><span class="who">${esc(pname(id))}${id === my ? '（我）' : ''}${mark}${warnTag(b, id)}</span>
        <span class="rtag r-${role}">${ROLE_NAME[role] || ''}</span>${d ? `<span class="st ${d > 0 ? 'ok' : 'neg'}">${d > 0 ? '+' : ''}${d}</span>` : ''}</div>`;
    }).join('');
    const title = b.void ? '这轮作废' : b.correct ? '找到了' : '没找到';
    const sub = b.void ? '不计分' : `${b.correct ? `${youOr(b.smart)}找到了老实人${youOr(b.honest)}` : `老实人是${youOr(b.honest)}`}${(b.warned || []).length ? `；警告牌发给了${b.warned.map(youOr).join('、')}` : ''}`;
    const done = b.rounds > 0 && b.round >= b.rounds;
    return `
      <div class="h-cap">${roundText(b)}</div>
      <h1 class="h-title disp ${b.void ? '' : b.correct ? 'hl1' : 'hl2'}"${!b.void && ((b.delta || {})[my] || 0) > 0 ? ' data-win' : ''}>${title}</h1>
      <p class="note" style="text-align:left;margin:-8px 0 12px">${sub}</p>
      ${q.text ? `<div class="answer"><b>${esc(qMain(q.text))}</b>${q.answer ? esc(q.answer) : '老实人讲的是真事'}${q.explain ? `<small>${esc(q.explain)}</small>` : ''}</div>` : ''}
      <div class="list reveal" style="margin-top:12px">${rows}</div>
      ${bluffScores(b)}
      <div class="push stack" style="margin-top:16px">
        ${done ? '<button class="btn b1" data-act="b-final">看最终排名</button>' : `<button class="btn b1" data-act="b-next-round">下一轮</button><button class="link" data-act="b-final">结束，看排名</button>`}
        <button class="link" data-act="b-restart">改设置</button>
      </div>`;
  }
  if (b.phase === 'final') {
    const sc = b.scores || {}, stt = b.stats || {};
    const ids = [...new Set([...Object.keys(sc), ...Object.keys(stt)])].sort((x, y) => (sc[y] || 0) - (sc[x] || 0));
    let rank = 0, prev = null;
    const rows = ids.map((id, i) => {
      const s = stt[id] || {}, v = sc[id] || 0;
      if (v !== prev) { rank = i + 1; prev = v; }
      const rate = s.warn ? `${Math.round((s.warn_hit || 0) / s.warn * 100)}%` : '—';
      return `<div class="frow"><div class="ftop"><span class="frank">${rank}</span><span class="who">${esc(pname(id))}${id === my ? '（我）' : ''}</span><span class="n">${v}</span></div>
        <div class="fstat">大聪明 ${s.smart || 0} 次 · 找到老实人 ${s.found || 0} 次 · 老实人 ${s.honest || 0} 次 · 捣蛋鬼 ${s.bluffer || 0} 次 · 被指错 ${s.picked || 0} 次 · 警告命中 ${rate}</div></div>`;
    }).join('');
    return `
      <div class="h-cap">共 ${b.round} 轮</div>
      <h1 class="h-title disp hl1"${outcomeSound('bluff', {}, b, my) === 'win' ? ' data-win' : ''}>最终排名</h1>
      <div class="list">${rows || '<p class="note">还没有分数</p>'}</div>
      <div class="push stack" style="margin-top:16px"><button class="btn b1" data-act="b-again">再来一局</button></div>`;
  }
  return '';
}

// 结算页上的「你赢了 / 你输了」，没参加这局就不显示
const mineHTML = (res, side) => res ? `<div class="myres ${res}"${res === 'win' ? ' data-win' : ''}><b>${res === 'win' ? '你赢了' : '你输了'}</b><span>你是${side}</span></div>` : '';
function undercoverHTML() {
  const u = st().undercover || { phase: 'setup' };
  const online = inGameIds('undercover'), my = me();
  const seated = gameSeatCount('undercover');
  const hasEnough = seated >= 4;
  const whiteboardSetting = `<div class="timer-row"><span>白板</span>
    <button class="chip ${u.whiteboard_on ? '' : 'on'}" data-act="u-whiteboard" data-v="0" aria-pressed="${!u.whiteboard_on}">关</button>
    <button class="chip ${u.whiteboard_on ? 'on' : ''}" data-act="u-whiteboard" data-v="1" aria-pressed="${!!u.whiteboard_on}">1 位</button></div>`;
  if (u.phase === 'setup') return `
    <h1 class="h-title disp">谁是卧底</h1>
    <details class="rules" open><summary class="rules-h">怎么玩</summary><div class="rules-b">
      <p>4–7 人有 1 名卧底，8 人及以上有 2 名。每个人只看到自己的词，只有卧底拿到不同的词。</p>
      <p>线下描述词语，不能直接说出原词。开局直接投票，在线玩家全部提交后结算。得票最高的人出局。平票重投一次，再平票就本轮无人出局，重新投票。</p>
      <p>找出所有卧底，平民获胜。场上卧底人数追平或超过平民时，卧底获胜。</p>
      <p>开启白板后，一位玩家抽到空白词卡。白板与卧底同阵营，胜负判定只比较平民和卧底的人数。</p>
    </div></details>
    ${whiteboardSetting}
    <p class="note">${seated} 人已进入</p>
    <div class="push stack"><button class="btn b1" data-act="u-start" ${hasEnough ? '' : 'disabled'}>开始发词</button></div>`;

  const title = `<div class="h-cap">谁是卧底 · 第 ${u.round} 局</div>`;
  if (u.phase === 'result') {
    const rows = u.players.map(id => {
      const role = id === u.whiteboard ? '白板' : u.spies.includes(id) ? '卧底' : '平民';
      const tone = role === '白板' ? 'hl3' : role === '卧底' ? 'hl2' : 'hl1';
      return `<div class="row ${id === me() ? 'me' : ''}"><span class="who">${esc(pname(id))}${id === me() ? '（我）' : ''}</span><span class="tag ${tone}">${role}</span></div>`;
    }).join('');
    const mySide = my === u.whiteboard ? '白板' : u.spies.includes(my) ? '卧底' : '平民';
    return `${title}${mineHTML(outcomeSound('undercover', {}, u, my), mySide)}<h1 class="h-title disp">${u.winner === 'spy' ? '卧底获胜' : '平民获胜'}</h1>
      <div class="qcard"><p>平民词 · ${esc(u.civil_word)}</p><p>卧底词 · ${esc(u.spy_word)}</p></div>
      <div class="list">${rows}</div>
      ${whiteboardSetting}
      <div class="push stack"><button class="btn b1" data-act="u-start" ${hasEnough ? '' : 'disabled'}>再来一局</button>
      ${hasEnough ? '' : '<p class="note">至少四位玩家在场才能再开一局</p>'}</div>`;
  }

  const alive = u.alive.includes(my);
  const away = u.alive.filter(id => !online.includes(id));
  const canReset = away.length > 0 && online[0] === my;
  const status = u.no_votes ? '无人投票，继续讨论。' : u.last_tied ? '再次平票，本次无人出局。' : u.last_out ? esc(pname(u.last_out)) + '已出局。' : '';
  const privateCard = u.blank ? privateRoleCard('<p>本局没有词语</p>', '<span class="rtag">白板</span>')
    : u.word ? `<div class="qcard"><div class="h-cap">你的词语</div><p>${esc(u.word)}</p></div>` : '';
  const notice = `${status ? `<p class="note">${status}</p>` : ''}
    ${away.length ? `<p class="note" role="status">有 ${away.length} 位玩家暂时离线，投票继续。</p>` : ''}`;
  const recovery = canReset ? '<button class="link" data-act="u-reset">结束本局，回到设置</button>' : '';
  if (u.phase === 'discuss') return `${title}<h1 class="h-title disp">投票</h1>
    ${privateCard}${notice}
    <div class="push stack">${alive ? '<p class="note">正在打开投票…</p>'
      : '<p class="note">你已出局，可以留在房间看结果。</p>'}${recovery}</div>`;

  const voted = u.voted.includes(my);
  const onlineVoters = u.alive.filter(id => online.includes(id));
  const targets = u.targets.filter(id => id !== my);
  // 只显示台上的人（平票重投时只有平票的几位）；自己在台上就显示但不能投，不在台上就不显示
  const displayed = voted ? [] : u.targets;
  const choices = alive ? displayed.map(id => id === my
    ? `<button type="button" class="cand self" disabled>${esc(pname(my))}（我）</button>`
    : `<button class="cand ${S.uChoice === id ? 'on' : ''}"
      data-act="u-target" data-pid="${esc(id)}" aria-pressed="${S.uChoice === id}">${esc(pname(id))}</button>`).join('') : '';
  return `${title}<h1 class="h-title disp">${u.runoff ? '平票重投' : '投票'}</h1>${privateCard}${notice}
    <p class="note">在线玩家 ${onlineVoters.filter(id => u.voted.includes(id)).length}/${onlineVoters.length} 已投票</p>
    ${choices ? `<div class="cands">${choices}</div>` : ''}
    <div class="push stack">${!alive ? '<p class="note">你已出局，等待投票结果。</p>' : voted ? '<p class="note">已投票，等待其他玩家。</p>'
      : `<button class="btn b1" data-act="u-vote" ${targets.includes(S.uChoice) ? '' : 'disabled'}>确认投票</button>`}${recovery}</div>`;
}

const WEREWOLF_ROLES = {
  villager: ['平民', '好人', '白天参与讨论和投票。'],
  wolf: ['狼人', '狼人', '夜里和狼王共同选择袭击目标。'],
  king: ['狼王', '狼人', '参与夜袭。白天被投票放逐时，可以带走一人。'],
  seer: ['预言家', '好人', '每晚可查验一名其他玩家的阵营。'],
  witch: ['女巫', '好人', '解药和毒药各一瓶，每晚最多用一瓶。仅首夜可以用解药救自己。'],
  hunter: ['猎人', '好人', '被狼袭击或投票放逐出局时，可以开枪带走一人。被毒或被开枪带走时不能开枪。'],
  guard: ['守卫', '好人', '每晚可守护一人，可以守自己。不能连续两晚守同一人。']
};
function werewolfRules() {
  const rows = Object.values(WEREWOLF_ROLES).map(([name, camp, skill]) =>
    `<tr><th scope="row">${name}</th><td>${camp}</td><td>${skill}</td></tr>`).join('');
  return `<details class="rules" open><summary class="rules-h">怎么玩 · 7 人屠边局</summary><div class="rules-b">
    <p>每个身份各 1 人，共 5 名好人和 2 名狼人。</p>
    <table class="bluff-points"><thead><tr><th>身份</th><th>阵营</th><th>能力</th></tr></thead><tbody>${rows}</tbody></table>
    <p><strong>夜间</strong>：守卫 → 狼队 → 预言家 → 女巫。两狼需选同一目标才会落刀。守护抵消狼刀，无法挡毒。同一人当晚既被守又被解药救，仍会出局。夜间每步限时 45 秒，超时视为跳过。</p>
    <p><strong>白天</strong>：公布出局名单，身份暂不公开。线下讨论，网页投票，在线玩家全部提交后结算。平票只在最高票玩家中重投一次，再平票则无人出局并进入下一夜。</p>
    <p><strong>屠边</strong>：两狼全部出局，好人获胜。狼队仍有人存活时，唯一的平民出局，或四位神职全部出局，狼人获胜。先结算开枪或带人，再判断胜负。</p>
  </div></details>`;
}

function werewolfHTML() {
  const w = st().werewolf || { phase: 'setup' }, my = me();
  const online = inGameIds('werewolf'), seated = gameSeatCount('werewolf'), enough = seated === 7;
  if (w.phase === 'setup') return `
    <h1 class="h-title disp">狼人杀 · 7 人</h1>${werewolfRules()}
    <p class="note">当前 ${seated} / 7 人</p>
    <div class="push stack"><button class="btn b1" data-act="w-start" ${enough ? '' : 'disabled'}>开始发身份</button></div>`;

  const role = WEREWOLF_ROLES[w.role];
  const alive = w.alive.includes(my);
  const away = w.alive.filter(id => !online.includes(id));
  const own = role ? privateRoleCard('', `<span class="rtag">${role[0]}</span>`, `<p class="tip">${role[1]}阵营。${role[2]}</p>`) : '';
  const dead = w.last_dead || [];
  const update = w.last_event === 'no_votes' ? '无人投票，无人出局。' : w.last_event === 'tie' ? '再次平票，无人出局。' : dead.length ? esc(names(dead)) + '出局。'
    : w.last_event === 'dawn' ? '昨夜无人出局。' : '';
  const head = `<div class="h-cap">狼人杀 · 第 ${w.game_no} 局</div>`;
  if (w.phase === 'result') return `${head}${mineHTML(outcomeSound('werewolf', {}, w, me()), (WEREWOLF_ROLES[(w.roles || {})[me()]] || [''])[0])}<h1 class="h-title disp">${w.winner === 'good' ? '好人获胜' : '狼人获胜'}</h1>
    ${update ? `<p class="note">${update}</p>` : ''}
    <div class="list">${w.players.map(id => `<div class="row ${id === me() ? 'me' : ''}"><span class="who">${esc(pname(id))}${id === me() ? '（我）' : ''}</span>
      <span class="tag">${WEREWOLF_ROLES[w.roles[id]][0]}</span></div>`).join('')}</div>
    <div class="push stack"><button class="btn b1" data-act="w-start" ${enough ? '' : 'disabled'}>再来一局</button>
    ${enough ? '' : '<p class="note">需要正好 7 人才能开局。</p>'}</div>`;

  const targets = (ids, action, mode = '') => `<div class="cands">${ids.map(id =>
    `<button class="cand" data-act="${action}" data-pid="${esc(id)}" data-mode="${mode}">${esc(pname(id))}${id === my ? '（我）' : ''}</button>`).join('')}</div>`;
  const pass = (action, text = '跳过') => `<button class="link" data-act="${action}" data-mode="pass">${text}</button>`;
  const awayShooter = w.phase === 'shot' && !online.includes(w.shooter);
  const status = `${update ? `<p class="note">${update}</p>` : ''}${away.length || awayShooter ?
    '<p class="note" role="status">有玩家暂时离线，计时继续。</p>' : ''}`;
  const reset = (away.length || awayShooter) && online[0] === my ? '<button class="link" data-act="w-reset">结束本局</button>' : '';
  let title = '', body = '';
  if (w.phase === 'night') {
    title = `第 ${w.night_no} 夜`;
    if (w.step === 'guard') body = `<p class="tip">选择今晚守护的人</p>${targets(w.alive.filter(id => id !== w.last_guard), 'w-night')}${pass('w-night')}`;
    else if (w.step === 'wolves') {
      const agreed = w.wolf_votes || {};
      body = `<p class="tip">狼队选择袭击对象。两人选择一致时确认。</p>
        ${targets(w.alive.filter(id => !w.team.includes(id)), 'w-night')}${pass('w-night','今晚不袭击')}
        <p class="note">${w.team.filter(id => w.alive.includes(id)).map(id => `${esc(pname(id))}：${id in agreed ? agreed[id] ? esc(pname(agreed[id])) : '不袭击' : '未选'}`).join(' · ')}</p>`;
    } else if (w.step === 'seer') body = `<p class="tip">选一名其他玩家查验</p>${targets(w.alive.filter(id => id !== my),'w-night')}${pass('w-night')}`;
    else if (w.step === 'witch') {
      const save = w.antidote && w.bite && (w.bite !== my || w.night_no === 1);
      body = `<p class="tip">${w.antidote ? w.bite ? `今夜被袭击的是 ${esc(pname(w.bite))}` : '今夜无人被袭击' : '解药已用完'}</p>
        ${save ? '<button class="btn b1" data-act="w-night" data-mode="save">使用解药</button>' : ''}
        ${w.poison_available ? `<details class="rules"><summary class="rules-h">使用毒药</summary>
        ${targets(w.alive.filter(id => id !== my),'w-night','poison')}</details>` : ''}
        ${pass('w-night','今晚不用药')}`;
    } else body = `<p class="note">${alive ? '等待夜间行动结束。' : '你已出局，可以继续查看进度。'}</p>`;
  } else if (w.phase === 'day') {
    title = '放逐投票';
    body = alive ? '<p class="note">正在打开投票…</p>' : '<p class="note">你已出局。</p>';
  } else if (w.phase === 'vote') {
    title = w.runoff ? '平票重投' : '放逐投票';
    const onlineVoters = w.alive.filter(id => online.includes(id));
    body = `<p class="note">在线玩家 ${onlineVoters.filter(id => w.voted.includes(id)).length}/${onlineVoters.length} 已投票</p>${!alive ? '<p class="note">你已出局。</p>' :
      w.voted.includes(my) ? '<p class="note">已投票，等待其他玩家。</p>' : targets(w.targets.filter(id => id !== my),'w-vote')}`;
  } else if (w.phase === 'shot') {
    title = '出局技能';
    body = w.shooter === my ? `<p class="tip">选择一名玩家带走</p>${targets(w.alive,'w-shoot')}${pass('w-shoot','放弃发动')}`
      : '<p class="note">等待出局玩家处理技能。</p>';
  }
  const checked = w.checks?.length ? `<div class="list">${w.checks.map(q => `<div class="row"><span class="who">${esc(pname(q.player))}</span><span>${q.wolf ? '狼人' : '好人'}</span></div>`).join('')}</div>` : '';
  return `${head}<h1 class="h-title disp">${title}</h1>${own}${status}${w.phase !== 'vote' && w.action_deadline ? `<p class="note">${countdown(w.action_deadline)}</p>` : ''}${checked}
    ${w.team ? `<p class="note">狼队 · ${esc(names(w.team))}</p>` : ''}
    <div class="push stack">${body}${reset}</div>`;
}

// ---------- 个人中心（房间里的单独一页） ----------
function meHTML() {
  const my = players().find(p => p.id === me()) || { name: '', seat: 0 }, list = S.meList, mine = (list || []).find(p => p.me);
  const acct = !A.MOCK && Account.state.user ? `<a class="link" href="${esc(Account.pageURL())}">积分记录 ›</a>` : '';
  const cur = document.documentElement.dataset.skin;
  const row = (act, label, val) => `<button class="me-row" data-act="${act}"><span>${label}</span><em>${val}</em></button>`;
  return `
  <div class="topbar"><button class="icon-btn" data-act="me-back">‹ ${myGame() ? '返回' : '大厅'}</button><div class="grow"></div></div>
  ${S.offline ? '<div class="offline-bar">网络断了，正在重连…</div>' : ''}
  ${inviteHTML()}
  <main class="screen me-page">
    <div class="me-head"><button class="me-av" data-act="avatar" aria-label="换头像">${avHTML(my.name, 'av' + my.seat % 3)}<span aria-hidden="true">✎</span></button>
      <div class="me-id"><h1 class="disp">${esc(my.name)}</h1>
        <div class="me-acts"><button class="chip" data-act="rename">改名字</button><button class="chip" data-act="avatar">换头像</button></div></div></div>
    ${mine || S.meRooms != null ? `<div class="me-stats">${mine ? `<div><b>${String(mine.balance).replace('-', '−')}</b><span>总积分</span></div><div><b>${pts(mine.room_points || 0)}</b><span>本房间</span></div>` : ''}${
      S.meRooms != null ? `<div><b>${S.meRooms}</b><span>进过的房间</span></div>` : ''}</div>` : ''}
    <section><div class="me-cap"><span>排名</span>${acct}</div>${list ? boardHTML(list) : `<p class="note">${ERR.scores_unavailable}</p>`}</section>
    <section><div class="me-cap"><span>皮肤</span></div>
      <div class="me-skins">${SKINS.map(([k, n]) => `<button data-act="set-skin" data-skin="${k}" aria-pressed="${k === cur}"><i style="background:${SKIN_META[k][1]}"></i>${n}</button>`).join('')}</div></section>
    <section><div class="me-cap"><span>设置</span></div>
      <div class="me-rows">${row('sound-toggle', '音效', sound.enabled ? '开' : '关')}
        ${window.LdcPush && LdcPush.visible() ? row('push-toggle', '消息通知', S.pushOn ? '开' : '关') : ''}
        ${window.LdcI18n ? `<button class="me-row" data-lang-switch data-i18n-skip><span>语言 · Language</span><em>${LdcI18n.switchLabel()}</em></button>` : ''}</div></section>
    <div class="push"></div>
    <button class="btn b3 me-leave" data-act="leave">离开房间</button>
  </main>`;
}

function roomHTML() {
  if (S.me) return meHTML();
  const s = st();
  const g = myGame(), inGame = !!g;
  const pausedHere = !!s.paused && s.paused_game === g && inGame;
  const canPause = inGame && !pausedHere && !['undercover','werewolf'].includes(g) && !(g === 'bluff' && s.bluff?.phase === 'setup');
  const away = g === 'bluff' && s.bluff?.away?.length;
  const body = !inGame ? lobbyHTML() : g === 'dice' ? diceHTML() : g === 'truth' ? truthHTML() : g === 'king' ? kingHTML()
    : g === 'bluff' ? bluffHTML() : g === 'undercover' ? undercoverHTML() : g === 'werewolf' ? werewolfHTML() : '';
  return `
  <div class="topbar">
    ${inGame ? '<button class="icon-btn" data-act="back-lobby">‹ 大厅</button>' : `<span class="st" style="font-size:13px;color:var(--muted)">${players().filter(p => p.online).length} 人在线</span>`}
    <div class="grow"></div>
    ${canPause ? '<button class="icon-btn" data-act="pause">暂停</button>' : ''}
    ${inGame ? '<button class="icon-btn" data-act="share">邀请</button>' : ''}
    ${meBtn()}
  </div>
  ${S.offline ? '<div class="offline-bar">网络断了，正在重连…</div>' : ''}
  ${inviteHTML()}
  <main class="screen">${g === 'truth' && S.drawPenalty ? `<p class="note">接受绘画惩罚：${esc(S.drawPenalty)}</p>` : ''}${away ? '<p class="note" role="status">有玩家暂时离线，本轮继续。</p>' : ''}${body}</main>
  ${pausedHere ? `<div class="paused"><div class="card">
      <h2 class="disp">暂停中</h2>
      <p class="note" style="margin:0">${esc(pname(s.paused_by))}暂停了</p>
      <button class="btn b1" data-act="resume">继续</button>
      <button class="link" data-act="back-lobby">回大厅</button>
    </div></div>` : ''}
  ${motionModalHTML()}`;
}

// ---------- 弹层 ----------
function sheetHTML() {
  const sh = S.sheet; if (!sh) return '';
  let inner = '';
  if (sh.type === 'share') {
    let qr = '';
    try { const q = window.qrcode(0, 'M'); q.addData(roomLink(S.code)); q.make(); qr = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); } catch (e) {}
    inner = `<h2>邀请朋友</h2><div class="big-code disp">${esc(S.code)}</div>
      ${qr ? `<div class="qr">${qr}</div>` : ''}<div class="url">${esc(roomLink(S.code))}</div>
      <button class="btn b1" data-act="copy-link">复制链接</button>${window.LdcPush && LdcPush.visible() ? '<button class="btn b2" data-act="push-invite">通知房间里的人</button>' : ''}<button class="btn b3" data-act="close">关闭</button>`;
  } else if (sh.type === 'create') {
    inner = `<h2>创建房间</h2><input type="text" id="newCode" inputmode="numeric" maxlength="6" placeholder="想要的房间号，不填就随机">
      <div class="row2"><button class="btn b3" data-act="close">取消</button><button class="btn b1" data-act="admin-create-go">创建</button></div>`;
  } else if (sh.type === 'created') {
    inner = `<h2>房间建好了</h2><div class="big-code disp">${esc(sh.code)}</div><p>把房间号或者链接发给朋友。你想玩也要点「进入」，和大家一样。</p>
      <div class="row2"><button class="btn b3" data-act="copy-code-link" data-code="${esc(sh.code)}">复制链接</button><button class="btn b1" data-act="enter" data-code="${esc(sh.code)}">进入</button></div>
      <button class="link" data-act="close">关闭</button>`;
  } else if (sh.type === 'rooms') {
    inner = `<h2>我建的房间</h2>${sh.rooms.length ? `<div class="rooms">${sh.rooms.map(r => `<button data-act="enter" data-code="${esc(r.code)}">
      <b>${esc(r.code)}</b><span>${r.players} 人${r.online ? `，${r.online} 人在线` : ''}${r.game ? `，${gameName(r.game)}` : ''}</span>›</button>`).join('')}</div>` : '<p>还没有建过房间</p>'}
      <button class="btn b3" data-act="close">关闭</button>`;
  } else if (sh.type === 'rename') {
    const my = players().find(p => p.id === me());
    inner = `<h2>改名字</h2><input type="text" id="renameInput" maxlength="12" value="${esc(my ? my.name : '')}">
      <div class="row2"><button class="btn b3" data-act="close">取消</button><button class="btn b1" data-act="rename-save">保存</button></div>`;
  } else if (sh.type === 'avatar') {
    const my = players().find(p => p.id === me()), cur = my ? S.avatars[my.name] || '' : '';
    inner = `<h2>换头像</h2>
      <div class="av-grid">${AV_EMO.map(e => `<button data-act="av-set" data-av="e:${e}" aria-pressed="${cur === 'e:' + e}">${e}</button>`).join('')}</div>
      <div class="row2"><label class="btn b3 av-up">上传照片<input type="file" accept="image/*" id="avFile" hidden></label>
        <button class="btn b3" data-act="av-set" data-av="" aria-pressed="${!cur}">用名字</button></div>
      <button class="btn b3" data-act="close">关闭</button>`;
  } else if (sh.type === 'scores') {
    inner = `<h2>积分榜</h2>${boardHTML(sh.list)}<button class="btn b3" data-act="close">关闭</button>`;
  } else if (sh.type === 'leave') {
    inner = `<h2>离开房间？</h2><p>用这台手机再打开链接，会回到原来的身份。</p>
      <div class="row2"><button class="btn b3" data-act="close">取消</button><button class="btn b1" data-act="leave-yes">离开</button></div>`;
  }
  return `<div class="sheet-bg" data-act="close-bg"><div class="sheet" role="dialog" aria-modal="true">${inner}</div></div>`;
}
function menuHTML() {
  if (!S.menu) return '';
  const cur = document.documentElement.dataset.skin;
  return `<div class="menu" role="menu">${window.LdcI18n ? `<button class="sound-toggle" role="menuitem" data-lang-switch data-i18n-skip>${LdcI18n.switchLabel()}</button>` : ''}${SKINS.map(([k, n]) => `<button role="menuitemradio" aria-checked="${k === cur}" data-act="set-skin" data-skin="${k}">
    <i style="background:${SKIN_META[k][1]}"></i>${n}</button>`).join('')}
    <button class="sound-toggle" role="menuitemcheckbox" aria-checked="${sound.enabled}" data-act="sound-toggle">音效 <span>${sound.enabled ? '开' : '关'}</span></button>
    ${window.LdcPush && LdcPush.visible() ? `<button class="sound-toggle" role="menuitemcheckbox" aria-checked="${!!S.pushOn}" data-act="push-toggle">消息通知 <span>${S.pushOn ? '开' : '关'}</span></button>` : ''}</div>`;
}
function renderOverlay() { overlay.innerHTML = sheetHTML() + menuHTML(); if (window.LdcMotion) LdcMotion.overlayRun(S, overlay); }

// ---------- 渲染 ----------
// 积分变化提醒：进大厅、或者从游戏回到大厅时查一次自己的总积分，和上次比
let balSeen = null, balWhere, balCode = null, balBusy = false;
function watchBalance() {
  const here = S.view === 'room' && S.data ? myGame() : undefined;
  if (S.code !== balCode) { balCode = S.code; balSeen = null; balWhere = undefined; }
  const back = here === null && balWhere !== null;
  balWhere = here;
  if (!back || balBusy || !A.scores) return;
  balBusy = true;
  A.scores(S.code, S.token).then(r => {
    const mine = r && r.ok !== false && (r.players || []).find(p => p.me);
    if (!mine) return;
    if (balSeen !== null && mine.balance !== balSeen && window.LdcMotion) LdcMotion.scoreBubble(app.querySelector('[data-act="me"]'), mine.balance - balSeen);
    balSeen = mine.balance;
  }).catch(() => {}).finally(() => { balBusy = false; });
}
// 谁是卧底 / 狼人杀：线下点名发言，网页直接进投票
let openTimer = null;
function pendingOpen() {
  if (S.view !== 'room') return null;
  const g = myGame(), s = st(), my = me();
  if (g === 'undercover') { const u = s.undercover; return u && u.phase === 'discuss' && u.alive.includes(my) ? ['u_open_vote', {}] : null; }
  if (g === 'werewolf') { const w = s.werewolf; return w && w.phase === 'day' && w.alive.includes(my) ? ['w_open_vote', { game: w.game_no, night: w.night_no }] : null; }
  return null;
}
function autoOpenVote() {
  if (openTimer || !pendingOpen()) return;
  const go = async () => {
    const p = pendingOpen();
    if (p) { try { await act(p[0], p[1], true); } catch (e) {} }
    openTimer = pendingOpen() ? setTimeout(go, 800) : null;
  };
  openTimer = setTimeout(go, 0);
}
function render() {
  if (S.wDrag) { S.wDragLate = true; return; }   // 正在拖黄牌：松手后再刷新
  const keepCode = $('#codeInput') ? $('#codeInput').value : '';
  const ae = document.activeElement;
  const kingSelection = ae && ae.classList.contains('kc-gap') ? [ae.dataset.gap, ae.selectionStart, ae.selectionEnd] : null;
  app.innerHTML = S.view === 'home' ? homeHTML() : S.view === 'name' ? nameHTML() : S.view === 'room' ? roomHTML() : '';
  if (window.LdcMotion) LdcMotion.run(S, app);
  autoOpenVote();
  watchBalance();
  if (S.view === 'home') { const i = $('#codeInput'); if (i) { i.value = keepCode; paintBoxes(); } }
  if (kingSelection) { const g = $(`.kc-gap[data-gap="${kingSelection[0]}"]`); if (g) { g.focus(); g.setSelectionRange(kingSelection[1], kingSelection[2]); } }
  S.flicked = true;
  renderOverlay();
}

// ---------- 房间数据 ----------
// 自己这一局是赢还是输（没参加就不放）
function outcomeSound(game, old, current, me) {
  if (game === 'undercover' && current.phase === 'result' && old.phase !== 'result') {
    if (!(current.players || []).includes(me)) return;
    const side = (current.spies || []).includes(me) || current.whiteboard === me ? 'spy' : 'civil';
    return (current.winner === 'spy') === (side === 'spy') ? 'win' : 'lose';
  }
  if (game === 'werewolf' && current.phase === 'result' && old.phase !== 'result') {
    const role = (current.roles || {})[me];
    if (!role) return;
    return (current.winner !== 'good') === ['wolf', 'king'].includes(role) ? 'win' : 'lose';
  }
  if (game === 'bluff' && current.phase === 'final' && old.phase !== 'final') {
    const sc = current.scores || {};
    if (!(me in sc)) return;
    return (sc[me] || 0) >= Math.max(...Object.values(sc).map(v => v || 0)) ? 'win' : 'lose';
  }
}
// 摇骰子揭晓：出题的人赢，挑战的人输，全员一样不放
function diceOutcome() {
  const d = st().dice || {};
  if (d.phase !== 'reveal' || d.all_same) return;
  if ((d.askers || []).includes(me())) sound.play('win', .45);
  else if ((d.takers || []).includes(me())) sound.play('lose', .45);
}
function roomSound(previous, next) {
  if (!previous || previous.code !== next.code) return;
  const game = next.state?.where?.[next.me];
  if (!game || previous.state?.where?.[previous.me] !== game) return;
  const old = previous.state[game], current = next.state[game];
  if (!old || !current) return;
  const outcome = outcomeSound(game, old, current, next.me);
  if (outcome) return outcome;

  if (game === 'dice') {
    if (current.phase === 'reveal' && old.phase !== 'reveal') return 'reveal';
    if (current.phase === 'rolling' && current.round !== old.round) return 'turn';
  } else if (game === 'truth') {
    if (current.q?.id && current.q.id !== old.q?.id) return 'draw';
  } else if (game === 'bluff') {
    if (current.phase === 'reveal' && old.phase !== 'reveal') return 'reveal';
    if (current.phase === 'think' && current.q?.id !== old.q?.id) return 'draw';
    if (current.phase === 'guess' && old.phase !== 'guess') return 'turn';
  } else if (game === 'king') {
    if (current.phase === 'challenge' && old.phase !== 'challenge') return current.q?.id ? 'draw' : 'turn';
    if (current.phase === 'command' && current.round !== old.round) return 'turn';
  }
}
function setData(d) {
  if (!d || !d.players) return false;
  const tq = d.state && d.state.truth && d.state.truth.q;
  if (tq) { S.tType = tq.type; }
  if (S.data && d.version < S.data.version) return false;
  S.offset = (d.now || Date.now()) - Date.now();
  const sig = JSON.stringify([d.version, d.players, d.state]);
  const first = !S.data;
  const cue = roomSound(S.data, d);
  const previousVote = S.data?.state.undercover;
  const nextVote = d.state.undercover;
  if (previousVote?.round !== nextVote?.round || previousVote?.ballot !== nextVote?.ballot) S.uChoice = null;
  const bluff = d.state.bluff;
  const previousBluff = S.data?.state.bluff;
  const previousWolf = S.data?.state.werewolf;
  if (first || d.me !== S.data.me || myGame() !== (d.state.where?.[d.me] || null) ||
      bluff?.round !== previousBluff?.round || bluff?.phase !== previousBluff?.phase ||
      bluffRole(bluff, d.me) !== bluffRole(previousBluff, d.me) ||
      previousWolf?.game_no !== d.state.werewolf?.game_no || previousVote?.round !== nextVote?.round) S.roleOpen = false;
  S.data = d;
  loadAvatars();
  const night = myGame() === 'bluff' && bluff?.smart === d.me &&
    ['roles', 'think'].includes(bluff.phase) && !bluff.away?.length &&
    !(d.state.paused && d.state.paused_game === 'bluff');
  sound.setNight(night);
  if (cue === 'reveal' && S.rolling && myGame() === 'dice') S.rollRevealCue = true;
  else if (cue) { sound.play(cue); if (cue === 'reveal' && myGame() === 'dice') diceOutcome(); }
  const kingKey = d.state?.king?.key || null;
  if (S.kingDraft.key !== kingKey) S.kingDraft = { key: kingKey, parts: [''], numbers: [] };
  const n = d.state && d.state.notice;
  if (n && n.at !== S.lastNotice) {
    const mine = !n.payload || !n.payload.game || n.payload.game === ((d.state.where || {})[d.me] || null);
    if (!first && S.lastNotice !== null && mine && n.by !== d.me) toast(noticeText(n));
    S.lastNotice = n.at;
  } else if (first) S.lastNotice = n ? n.at : 0;
  if (sig !== S.sig || S.view !== 'room') { S.sig = sig; S.view = 'room'; render(); }
  return true;
}
function noticeText(n) {
  const by = n.by === me() ? '你' : pname(n.by), g = n.payload && n.payload.game;
  switch (n.kind) {
    case 'king_start': return `${by}开始了国王游戏`;
    case 'king_redeal': return `${by}重新发了编号`;
    case 'king_skip': return `${by}跳过了这条命令`;
    case 'pause': return `${by}暂停了游戏`;
    case 'resume': return `${by}继续了游戏`;
    case 'skip_player': return `${by}跳过了${pname(n.payload && n.payload.player)}`;
    case 'bluff_redraw': return `${by}换了题，重新看身份`;
    case 'bluff_void': return `${by}让这轮作废了，不计分`;
    case 'restart_round': return g === 'truth' ? `${by}换了玩法` : g === 'bluff' ? `${by}回到了设置` : `${by}重开了这一轮`;
    default: return '';
  }
}
let pending = false;
async function refresh() {
  if (S.view !== 'room' || !S.code) return;
  if (inflight) { pending = true; return; }       // 正在刷新时又收到通知：这次结束后再刷一次
  inflight = true;
  const code = S.code, token = S.token;
  const r = await A.act(code, token, 'state', {});
  inflight = false;
  if (pending) { pending = false; setTimeout(refresh, 0); }
  if (S.view !== 'room' || S.code !== code || S.token !== token) return;
  if (r && r.error === 'network') { sound.setNight(false); if (!S.offline) { S.offline = true; render(); } return; }
  if (S.offline) { S.offline = false; S.sig = ''; }
  if (r && r.error === 'not_member') {
    if (!A.MOCK) { stopRoom(); await enterRoom(code); return; }
    const saved = LS.get(tokKey(code));
    if (saved && saved !== token) {
      S.token = saved;
      await refresh();
      return;
    }
    sound.setNight(false);
    LS.del(tokKey(code));
    stopRoom();
    S.view = 'name';
    render();
    $('#nameErr').textContent = '此座位的登录已更新，请重新进入。';
    return;
  }
  if (r && r.error === 'not_found') { stopRoom(); goHome('房间不在了'); return; }
  setData(r);
}
async function act(action, args, quiet) {
  const r = await A.act(S.code, S.token, action, args || {});
  if (r && r.players) setData(r);
  if (r && r.ok === false && !quiet) toast(ERR[r.error] || '出错了');
  if (r && r.ok !== false) A.bump(S.code);
  return r;
}
function startRoom() {
  const link = new URL(location.href);
  if (link.searchParams.get('game') === 'truth') {
    S.drawPenalty = (link.searchParams.get('penalty') || '').slice(0, 140);
    link.searchParams.delete('game');
    link.searchParams.delete('penalty');
    history.replaceState(null, '', link);
    if (myGame() !== 'truth') act('goto', { game: 'truth' });
    else { S.sig = ''; render(); }
  }
  const go = link.searchParams.get('go');
  if (go) {
    link.searchParams.delete('go'); history.replaceState(null, '', link);
    if (A.GAMES_READY.includes(go) && myGame() !== go) act('goto', { game: go }, true);
  }
  stopRoom();
  unsub = A.subscribe(S.code, () => { clearTimeout(bumpTimer); bumpTimer = setTimeout(refresh, 120); }, onRoomMsg);
  pollTimer = setInterval(() => { if (!document.hidden) refresh(); }, 3000);
  tickTimer = setInterval(tick, 500);
}
function stopRoom() {
  if (unsub) unsub(); unsub = null;
  clearInterval(pollTimer); clearInterval(tickTimer); pollTimer = tickTimer = null;
}
function tick() {
  let expired = false;
  document.querySelectorAll('[data-countdown]').forEach(el => {
    const left = +el.dataset.countdown - serverNow();
    const sec = String(Math.max(0, Math.ceil(left / 1000)));
    if (sec !== el.textContent && +sec > 0 && +sec <= 5 && window.LdcMotion) LdcMotion.pulse(el);
    el.textContent = sec;
    if (left < -300) expired = true;
  });
  if (expired) refresh();

}

// ---------- 页面跳转 ----------
function goHome(err) {
  sound.setNight(false);
  stopRoom(); S.me = false; S.view = 'home'; S.drawPenalty = null; S.code = null; S.data = null; S.sig = ''; S.sheet = null;
  const u = new URL(location.href); u.searchParams.delete('r'); history.replaceState(null, '', u);
  render();
  if (err) { const e = $('#homeErr'); if (e) e.textContent = err; }
}
async function enterRoom(code) {
  sound.setNight(false);
  S.code = code; S.drawPenalty = null; S.data = null; S.sig = ''; S.lastNotice = null; S.sheet = null;
  const u = new URL(location.href); u.searchParams.set('r', code); history.replaceState(null, '', u);
  if (!A.MOCK) {
    const r = await A.join(code);
    if (r.ok) { S.token = r.token; setData(r); startRoom(); }
    else if (r.error !== 'account_required') goHome(ERR[r.error] || '暂时无法进入房间');
    return;
  }
  const tok = LS.get(tokKey(code));
  if (tok) {
    const r = await A.join(code, '', tok);
    if (r.ok) { S.token = r.token; setData(r); startRoom(); return; }
    if (r.error === 'not_found') { goHome(ERR.not_found); return; }
    if (r.error === 'network') { goHome(ERR.network); return; }
    LS.del(tokKey(code));
  } else {
    // 不带名字调用一次：房间不存在会返回 not_found，存在会返回 bad_name
    const r = await A.join(code, '', null);
    if (r.error === 'not_found') { goHome(ERR.not_found); return; }
    if (r.error === 'network') { goHome(ERR.network); return; }
  }
  S.view = 'name'; render();
  const i = $('#nameInput'); if (i && !i.value) i.focus();
}
async function submitName() {
  const i = $('#nameInput'), e = $('#nameErr'), n = (i.value || '').trim();
  if (!n || [...n].length > 12) { e.textContent = ERR.bad_name; return; }
  const r = await A.join(S.code, n, null);
  if (!r.ok) { e.textContent = ERR[r.error] || '出错了'; if (r.error === 'not_found') goHome(ERR.not_found); return; }
  LS.set(NAME_KEY, n); LS.set(tokKey(S.code), r.token); S.token = r.token;
  cleanEnter(S.code);
}

// ---------- 摇骰子 ----------
let rollAnim = null;
async function doRoll() {
  const d = st().dice || {};
  if (S.rolling || d.phase !== 'rolling' || !(d.participants || []).includes(me()) || (d.done || []).includes(me())) return;
  sound.play('roll');
  S.rollRevealCue = false;
  S.rolling = true; S.landed = false; S.rollFace = 1 + Math.floor(Math.random() * 6); render();
  if (navigator.vibrate) try { navigator.vibrate(30); } catch (e) {}
  rollAnim = setInterval(() => { S.rollFace = 1 + Math.floor(Math.random() * 6); setDieFace(S.rollFace); }, 90);
  const [r] = await Promise.all([A.act(S.code, S.token, 'roll', {}), new Promise(res => setTimeout(res, 800))]);
  clearInterval(rollAnim); S.rolling = false; S.rollFace = null;
  if (r && r.value) { S.landed = true; setTimeout(() => { S.landed = false; }, 500); }
  if (r && r.players) { S.sig = ''; setData(r); } else render();
  if (S.rollRevealCue && myGame() === 'dice') { sound.play('reveal'); diceOutcome(); }
  S.rollRevealCue = false;
  if (r && r.ok === false && r.error !== 'already') toast(ERR[r.error] || '出错了');
  if (r && r.ok !== false) A.bump(S.code);
  if (navigator.vibrate && r && r.value) try { navigator.vibrate([20, 40, 20]); } catch (e) {}
}
// ---------- 摇一摇 ----------
// 摇晃只是触发方式，点数由服务器决定。
// S.motion：checking 检测中 / ask 第一次用、要问权限 / again 以前允许过（点任意按钮时悄悄重新开启）
//          / denied 以前点了不允许 / on 已开启 / none 这台设备不能摇
const MOTION_KEY = 'ldc_motion';
const needsPermission = () => typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function';
let lastAcc = null, shakeHits = [], motionBound = false, probeTimer = null;
function onMotion(e) {
  const a = e.accelerationIncludingGravity; if (!a || a.x == null) return;
  if (S.motion !== 'on') setMotion('on');
  if (lastAcc) {
    const delta = Math.abs(a.x - lastAcc.x) + Math.abs(a.y - lastAcc.y) + Math.abs(a.z - lastAcc.z);
    const now = Date.now();
    if (delta > 24) { shakeHits = shakeHits.filter(t => now - t < 600); shakeHits.push(now); if (shakeHits.length >= 3) { shakeHits = []; doRoll(); } }
  }
  lastAcc = { x: a.x, y: a.y, z: a.z };
}
function setMotion(v) { if (S.motion === v) return; S.motion = v; if (S.view === 'room') { S.sig = ''; render(); } }
// 开始监听，1.5 秒内收到传感器数据才算真的能用（电脑等没有传感器的设备收不到）
function bindMotion() {
  if (!('DeviceMotionEvent' in window)) { setMotion('none'); return; }
  if (!motionBound) { window.addEventListener('devicemotion', onMotion); motionBound = true; }
  clearTimeout(probeTimer);
  probeTimer = setTimeout(() => { if (S.motion !== 'on') setMotion('none'); }, 1500);
}
function initMotion() {
  if (!('DeviceMotionEvent' in window)) { S.motion = 'none'; return; }
  if (!('ontouchstart' in window) && !(navigator.maxTouchPoints > 0)) { S.motion = 'none'; return; }   // 电脑没有动作传感器
  if (!needsPermission()) { S.motion = 'checking'; bindMotion(); return; }       // 安卓等：不用问权限
  const saved = LS.get(MOTION_KEY);
  S.motion = saved === 'granted' ? 'again' : saved === 'denied' ? 'denied' : 'ask';
}
async function askMotion(silent) {
  if (!needsPermission()) { bindMotion(); return; }
  let r = 'denied';
  try { r = await DeviceMotionEvent.requestPermission(); } catch (e) { r = 'error'; }
  if (r === 'granted') {
    LS.set(MOTION_KEY, 'granted'); S.motion = 'checking'; bindMotion();
    if (!silent) toast('摇一摇已开启');
  } else {
    if (r === 'denied') LS.set(MOTION_KEY, 'denied');
    S.motion = 'denied';                       // 没开成也关掉弹窗，改用按钮掷骰
  }
  S.sig = ''; render();
}
// 以前允许过：用户点任何按钮时顺便重新开启（苹果要求必须在点击里请求，已允许过的不会再弹窗）
document.addEventListener('click', () => { if (S.motion === 'again') askMotion(true); }, true);
// 第一次用：进入摇骰子时弹窗，点「允许」之前点不到后面的按钮
function motionModalHTML() {
  const s0 = st(), d = s0.dice || {};
  if (S.motion !== 'ask' || myGame() !== 'dice' || (s0.paused && s0.paused_game === 'dice') || !['ready', 'rolling'].includes(d.phase)) return '';
  return `<div class="modal-bg" role="dialog" aria-modal="true" aria-labelledby="mTitle"><div class="modal">
    <div class="modal-icon" aria-hidden="true">${dieHTML(5, 'mini').replace('id="die"', '')}</div>
    <h2 id="mTitle" class="disp">开启摇一摇</h2>
    <p>摇手机就能掷骰子</p>
    <button class="btn b1" data-act="motion">允许</button>
  </div></div>`;
}
function motionNote() {
  if (S.motion === 'on' || S.motion === 'again' || S.motion === 'checking') return '摇一摇，或者点下面';
  if (S.motion === 'denied') return '摇一摇没开，点下面掷骰子';
  return '点下面掷骰子';
}

// ---------- 事件 ----------
app.addEventListener('input', e => {
  if (e.target.id === 'codeInput') { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6); paintBoxes(); const er = $('#homeErr'); if (er) er.textContent = ''; }
});
app.addEventListener('focusin', e => { if (e.target.id === 'codeInput') paintBoxes(); });
app.addEventListener('focusout', e => { if (e.target.id === 'codeInput') setTimeout(paintBoxes, 0); });
app.addEventListener('keydown', e => {
  if (e.key !== 'Enter') return;
  if (e.target.id === 'codeInput') handle('join');
  if (e.target.id === 'nameInput') handle('name-submit');
});
overlay.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.id === 'renameInput') handle('rename-save');
  if (e.key === 'Enter' && e.target.id === 'newCode') handle('admin-create-go');
});
app.addEventListener('input', e => {
  if (e.target.classList.contains('kc-gap')) {
    S.kingDraft.parts[Number(e.target.dataset.gap)] = e.target.value;
    e.target.style.width = kcWidth(e.target.value) + 'em';
    S.kingCaret = { gap: Number(e.target.dataset.gap), pos: e.target.selectionStart };
  }
});
app.addEventListener('change', e => {
});
['focusin', 'click', 'keyup'].forEach(t => app.addEventListener(t, e => {
  if (e.target.classList && e.target.classList.contains('kc-gap')) S.kingCaret = { gap: Number(e.target.dataset.gap), pos: e.target.selectionStart };
}));
document.addEventListener('change', async e => {
  if (e.target.id !== 'avFile' || !e.target.files || !e.target.files[0]) return;
  try { await saveAvatar(await avFromFile(e.target.files[0])); } catch (err) { toast('这张图打不开'); }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') { S.menu = false; S.sheet = null; renderOverlay(); } });
// 瞎掰王：大聪明选中谁（还没发），通过房间广播告诉大家，被瞄准的人手机上显示「待定」的黄牌
function sendAim() {
  const b = st().bluff || {};
  if (b.smart !== me() || b.phase !== 'speak') return;
  A.say(S.code, 'aim', { id: S.bWarn || null, round: b.round, by: me() });
  S.aimSent = Date.now();
}
function aimAtMe(b) {
  const a = S.aim;
  return !!(a && a.id === me() && a.round === b.round && a.by === b.smart && Date.now() - a.at < 8000 && !(b.warned || []).includes(me()));
}
function onRoomMsg(ev, d) {
  if (ev === 'avatar') { loadAvatars(true); return; }
  if (ev !== 'aim' || !d) return;
  const b = st().bluff || {};
  const before = aimAtMe(b);
  S.aim = { ...d, at: Date.now() };
  const now = aimAtMe(b);
  if (before !== now) { S.sig = ''; render(); if (now && window.LdcMotion && LdcMotion.aimIn) LdcMotion.aimIn(app.querySelector('.wnote.aim')); }
}
setInterval(() => {
  const b = (S.data && st().bluff) || {};
  if (S.bWarn && b.phase === 'speak' && b.smart === me() && Date.now() - (S.aimSent || 0) > 3000) sendAim();
  if (S.aim && S.aim.id === me() && Date.now() - S.aim.at > 8000) { S.aim = null; S.sig = ''; render(); }   // 大聪明掉线了：待定的黄牌自己消失
}, 1000);

// 瞎掰王：按住牌堆最上面的黄牌（或已经停在某人身边的那张）拖到候选人身上
document.addEventListener('pointerdown', e => {
  const src = e.target.closest('.wdeck i:not(.empty):last-child, .wpark');
  if (!src || !app.contains(src) || !app.querySelector('[data-act="b-warn"]') || (e.button || 0) !== 0) return;
  e.preventDefault();
  const r = src.getBoundingClientRect(), offX = e.clientX - r.left, offY = e.clientY - r.top;
  const ghost = document.createElement('div');
  ghost.className = 'fx-wfly fx-wdrag';
  Object.assign(ghost.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
  (document.getElementById('fx') || document.body).appendChild(ghost);
  src.style.visibility = 'hidden';
  S.wDrag = true;
  let over = null, lastX = e.clientX, tilt = -8, moved = false;
  const place = (x, y, s) => { ghost.style.transform = `translate(${x - offX - r.left}px,${y - offY - r.top}px) rotate(${tilt}deg) scale(${s})`; };
  place(e.clientX, e.clientY, 1.2);
  const move = ev => {
    if (Math.abs(ev.clientX - e.clientX) + Math.abs(ev.clientY - e.clientY) > 4) moved = true;
    tilt = Math.max(-28, Math.min(28, tilt * .7 + (ev.clientX - lastX) * 1.2)); lastX = ev.clientX;
    place(ev.clientX, ev.clientY, 1.2);
    const hit = document.elementFromPoint(ev.clientX, ev.clientY), chip = hit && hit.closest('.wchip[data-act="b-warn-pick"]');
    if (chip !== over) { if (over) over.classList.remove('wover'); over = chip; if (chip) chip.classList.add('wover'); }
  };
  const up = () => {
    window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
    if (over) over.classList.remove('wover');
    const from = ghost.getBoundingClientRect(); ghost.remove(); src.style.visibility = '';
    S.wDrag = false; S.wDragEnd = Date.now() + 350;
    const was = S.bWarn;
    // 没怎么动（只是按了一下）：原样不变；拖到某人身上：停在 TA 身边；拖到空白处：回牌堆
    if (moved) S.bWarn = over ? over.dataset.pid : null;
    S.sig = ''; S.wDragLate = false; render();
    if (S.bWarn !== was) sendAim();
    if (window.LdcMotion && LdcMotion.warnMove) LdcMotion.warnMove(app, from, moved && S.bWarn !== was ? 'drop' : '');
  };
  window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
});
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (!b) { if (S.menu) { S.menu = false; renderOverlay(); } return; }
  if (b.dataset.act === 'close-bg' && e.target !== b) return;
  handle(b.dataset.act, b.dataset, b);
});

const busy = new Set();
async function handle(a, ds = {}, el) {
  if (a !== 'skin' && a !== 'sound-toggle' && a !== 'push-toggle' && S.menu) { S.menu = false; renderOverlay(); }
  if (busy.has(a)) return;
  busy.add(a); if (el && el.tagName === 'BUTTON' && !['skin', 'set-skin', 'close', 'close-bg'].includes(a)) el.disabled = true;
  try {
    switch (a) {
      case 'skin': S.menu = !S.menu; renderOverlay(); break;
      case 'push-toggle': {
        if (S.pushOn) { await LdcPush.disable(); S.pushOn = false; toast('已关闭消息通知'); }
        else {
          const r = await LdcPush.enable();
          if (r && r.ok) { S.pushOn = true; toast('已开启消息通知'); }
          else toast({ home: '先添加到手机桌面，再从桌面打开', denied: '通知被关掉了，去系统设置里打开', unsupported: '这个浏览器不支持通知' }[r && r.error] || '暂时开不了通知');
        }
        renderOverlay(); if (S.me) render(); overlay.querySelector('[data-act="push-toggle"]')?.focus();
        break;
      }
      case 'push-invite': {
        const r = await LdcPush.invite(S.code, myGame());
        if (r && r.ok) toast(r.sent ? `已通知 ${r.sent} 人` : '没有可以通知的人');
        else toast(r && r.error === 'too_soon' ? '刚通知过，等一分钟再试' : '暂时发不了通知');
        break;
      }
      case 'sound-toggle': {
        sound.toggle();
        renderOverlay(); if (S.me) render();
        overlay.querySelector('[data-act="sound-toggle"]')?.focus();
        break;
      }
      case 'set-skin': {
        const swap = () => { setSkin(ds.skin); S.menu = false; renderOverlay(); if (S.me) render(); };
        if (window.LdcMotion && LdcMotion.skinSwap) LdcMotion.skinSwap(el, swap); else swap();
        break;
      }
      case 'home': goHome(); break;
      case 'join': {
        const v = ($('#codeInput') || {}).value || '';
        if (!/^\d{6}$/.test(v)) { $('#homeErr').textContent = '房间号是 6 位数字'; break; }
        cleanEnter(v); break;
      }
      case 'name-submit': await submitName(); break;
      case 'admin-create': S.sheet = { type: 'create' }; renderOverlay(); setTimeout(() => { const i = $('#newCode'); if (i) i.focus(); }, 50); break;
      case 'admin-create-go': {
        const want = (($('#newCode') || {}).value || '').trim();
        if (want && !/^\d{6}$/.test(want)) { toast(ERR.bad_code); break; }
        const r = await A.createRoom(LS.get(ADMIN_KEY), want);
        if (!r.ok) { toast(ERR[r.error] || '出错了'); if (r.error === 'forbidden') { LS.del(ADMIN_KEY); render(); } break; }
        S.sheet = { type: 'created', code: r.code }; renderOverlay(); break;
      }
      case 'admin-rooms': {
        const r = await A.adminRooms(LS.get(ADMIN_KEY));
        if (!r.ok) { toast(ERR[r.error] || '出错了'); break; }
        S.sheet = { type: 'rooms', rooms: r.rooms }; renderOverlay(); break;
      }
      case 'enter': S.sheet = null; renderOverlay(); cleanEnter(ds.code); break;
      case 'copy-code-link': toast(await copy(roomLink(ds.code)) ? '链接已复制' : '复制不了，长按房间号自己复制'); break;
      case 'copy-link': toast(await copy(roomLink(S.code)) ? '链接已复制' : '复制不了，长按地址自己复制'); break;
      case 'share': S.sheet = { type: 'share' }; renderOverlay(); break;
      case 'me': {
        const fromAv = el && el.querySelector('.player-profile-avatar');
        if (window.LdcMotion && LdcMotion.meFrom) LdcMotion.meFrom(fromAv && fromAv.offsetWidth ? fromAv : el);
        const [r, u] = await Promise.all([A.scores(S.code, S.token).catch(() => null),
          !A.MOCK && Account.state.user ? Account.account('me').catch(() => null) : null]);
        S.meList = r && r.ok !== false ? r.players || [] : null;
        S.meRooms = A.MOCK ? r && r.rooms : u && u.ok && u.user ? u.user.rooms : Account.state.user && Account.state.user.rooms;
        S.me = true; render(); window.scrollTo(0, 0); break;
      }
      case 'me-back': S.me = false; render(); break;
      case 'avatar': S.sheet = { type: 'avatar' }; renderOverlay(); break;
      case 'av-set': await saveAvatar(ds.av || ''); break;
      case 'scores': {
        const r = await A.scores(S.code, S.token);
        if (!r || r.ok === false) { toast(ERR[r && r.error] || ERR.scores_unavailable); break; }
        S.sheet = { type: 'scores', list: r.players || [] }; renderOverlay(); break;
      }
      case 'close': case 'close-bg': S.sheet = null; renderOverlay(); break;
      case 'goto': {
        if (!A.GAMES_READY.includes(ds.game)) { toast(ERR.not_ready); break; }
        S.inviteSeen = Math.max(S.inviteSeen || 0, (st().invite || {}).at || 0);
        if (window.LdcMotion) LdcMotion.markGame(el);
        const r = await act('goto', { game: ds.game });
        if (window.LdcMotion && (!r || r.ok === false)) LdcMotion.markGame(null);
        break;
      }
      case 'invite-dismiss': S.inviteSeen = +ds.at; S.sig = ''; render(); break;
      case 'pick': {
        if (!A.GAMES_READY.includes(ds.game)) { toast(ERR.not_ready); break; }
        await act('goto', { game: ds.game }); break;
      }
      case 'back-lobby': await act('goto', { game: null }); break;
      case 'vote': await act('vote', { id: ds.id, yes: ds.yes === '1' }); break;
      case 'pause': await act('pause'); break;
      case 'resume': await act('propose', { kind: 'resume' }); break;
      case 'ready': await act('ready'); break;
      case 'unready': await act('unready'); break;
      case 'roll': await doRoll(); break;
      case 'motion': await askMotion(); break;
      case 'next-round': S.landed = false; await act('next_round'); break;
      case 'skip': await act('propose', { kind: 'skip_player', payload: { player: ds.pid } }); break;
      case 'to-truth': await act('to_truth'); break;
      case 't-start': await act('t_start', { mode: ds.mode, order: ds.order || 'seat' }); break;
      case 't-type': S.tType = ds.type; S.tCat = ''; S.sig = ''; render(); break;
      case 't-cat': S.tCat = ds.cat || ''; S.sig = ''; render(); break;
      case 't-draw': await act('t_draw', { type: S.tType, cat: S.tCat }); break;
      case 't-redraw': { const q = (st().truth || {}).q; await act('t_draw', { type: q ? q.type : S.tType, cat: S.tCat && q && q.cat === S.tCat ? S.tCat : '' }); break; }
      case 't-answer': await act('t_answer'); break;
      case 't-verdict': await act('t_verdict', { right: ds.right === '1' }); break;
      case 't-done': await act('t_done', { skipped: false }); break;
      case 't-skip': await act('t_done', { skipped: true }); break;
      case 't-back-dice': await act('t_back_dice'); break;
      case 't-restart': await act('propose', { kind: 'restart_round' }); break;
      case 'k-mode': if (ds.v !== st().king?.mode) await act('k_mode', { mode: ds.v }); break;
      case 'k-start':
        await act('propose', { kind: 'king_start', payload: { mode: st().king?.mode === 'public' ? 'public' : 'secret', player: 'random' } }); break;
      case 'k-num': case 'k-tok': {
        const d = S.kingDraft, n = Number(ds.num), at = d.numbers.indexOf(n);
        const box = $('.kc-sentence');
        if (at >= 0) {                                  // 已经在句子里：飞回去，前后两段文字合并
          const tok = box && box.querySelector(`.kc-tok[data-i="${at}"]`), chip = $(`.chip[data-act="k-num"][data-num="${n}"]`);
          if (window.LdcMotion && tok && chip) LdcMotion.flyCopy(tok, chip, true);
          d.parts.splice(at, 2, d.parts[at] + d.parts[at + 1]);
          d.numbers.splice(at, 1);
          S.kingCaret = { gap: at, pos: d.parts[at].length };
        } else {                                        // 放进光标所在的空位，把那段文字从光标处切开
          const c = S.kingCaret && S.kingCaret.gap < d.parts.length ? S.kingCaret : { gap: d.parts.length - 1, pos: d.parts[d.parts.length - 1].length };
          const t = d.parts[c.gap], pos = Math.min(c.pos ?? t.length, t.length);
          d.parts.splice(c.gap, 1, t.slice(0, pos), t.slice(pos));
          d.numbers.splice(c.gap, 0, n);
          S.kingCaret = { gap: c.gap + 1, pos: 0 };
        }
        if (box) box.innerHTML = kcHTML(d);
        document.querySelectorAll('.chip[data-act="k-num"]').forEach(b => { const on = d.numbers.includes(Number(b.dataset.num)); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
        if (at < 0 && box && window.LdcMotion) LdcMotion.flyCopy(el, box.querySelector(`.kc-tok[data-i="${d.numbers.indexOf(n)}"]`));
        break;
      }
      case 'k-publish': {
        const text = kcText(S.kingDraft);
        const typed = ds.type === 'custom' && !!text;
        const r = await act('k_publish', { key: st().king.key, type: ds.type, numbers: S.kingDraft.numbers, text });
        // 打过字：重新加载一次，避免之后摇骰子时 iPhone 弹出「撤销键入」
        if (typed && r && r.ok !== false) setTimeout(() => cleanEnter(S.code), 400);
        break;
      }
      case 'k-answer': await act('k_answer', { key: st().king.key }); break;
      case 'k-result': await act('k_result', { key: st().king.key, result: ds.result }); break;
      case 'k-next': await act('k_next', { key: st().king.key, player: ds.player }); break;
      case 'k-skip': await act('propose', { kind: 'king_skip', payload: { key: st().king.key } }); break;
      case 'k-redeal': await act('propose', { kind: 'king_redeal', payload: { key: st().king.key } }); break;
      case 'k-restart': await act('propose', { kind: 'restart_round' }); break;
      case 'w-start': await act('w_start'); break;
      case 'w-reset': if (window.confirm('结束本局并返回设置？')) await act('w_reset'); break;
      case 'w-open-vote': case 'w-night': case 'w-vote': case 'w-shoot': {
        const w = st().werewolf;
        if (!w) break;
        const r = await act(a.replaceAll('-', '_'), { game: w.game_no, night: w.night_no, step: w.step,
          ballot: w.ballot, player: ds.pid, mode: ds.mode });
        if (a === 'w-vote' && ds.pid && ds.mode !== 'pass' && r && r.ok !== false && window.LdcMotion) LdcMotion.voteStamp(pname(ds.pid));
        break;
      }
      case 'u-start': await act('u_start'); break;
      case 'u-whiteboard': await act('u_setup', { whiteboard: ds.v === '1' }); break;
      case 'u-open-vote': await act('u_open_vote'); break;
      case 'u-target': S.uChoice = ds.pid; S.sig = ''; render(); break;
      case 'u-vote': {
        const u = st().undercover;
        if (!S.uChoice || !u) break;
        const pick = S.uChoice;
        const r = await act('u_vote', { player: pick, round: u.round, ballot: u.ballot });
        if (r && r.ok !== false && window.LdcMotion) LdcMotion.voteStamp(pname(pick));
        break;
      }
      case 'u-reset': if (window.confirm('结束本局并回到设置？')) await act('u_reset'); break;
      case 'b-toggle-info':
      case 'flip-role': showPrivateRole(!S.roleOpen); break;
      case 'b-bank': await act('b_setup', { bank: ds.v }); break;
      case 'b-warnon': await act('b_setup', { warn_on: ds.v === '1' }); break;
      case 'b-rounds': await act('b_setup', { rounds: +ds.v }); break;
      case 'b-rules': S.bRules = S.bRules === false; S.sig = ''; render(); break;
      case 'b-rules-top': S.bRulesTop = !S.bRulesTop; S.sig = ''; render(); if (S.bRulesTop) window.scrollTo(0, 0); break;
      case 'b-warn-pick': {
        if (Date.now() < (S.wDragEnd || 0)) break;   // 刚拖完松手，不算点击
        const from = window.LdcMotion && LdcMotion.warnRect ? LdcMotion.warnRect(app) : null;
        S.bWarn = S.bWarn === ds.pid ? null : ds.pid; S.sig = ''; render(); sendAim();
        if (window.LdcMotion && LdcMotion.warnMove) LdcMotion.warnMove(app, from);
      } break;
      case 'b-warn': if (S.bWarn) {
        const pid = S.bWarn;
        if (window.LdcMotion && LdcMotion.warnSend) LdcMotion.warnSend(app, pid);
        const r = await act('b_warn', { player: pid }); S.bWarn = null; sendAim();
        if (!r || r.ok === false) { S.sig = ''; render(); }
      } break;
      case 'b-final': await act('b_final'); break;
      case 'b-again': await act('b_again'); break;
      case 'b-ready': await act('b_ready'); break;
      case 'b-start': await act('b_start'); break;
      case 'b-want': await act('b_want', { yes: ds.yes === '1' }); break;
      case 'b-seen': await act('b_seen'); break;
      case 'b-choice': S.bChoice = ds.id; S.sig = ''; render(); break;
      case 'b-choose': if (S.bChoice) { await act('b_choose', { id: S.bChoice }); S.bChoice = null; } break;
      case 'b-more': S.bChoice = null; await act('b_more'); break;
      case 'b-discuss-done': await act('b_discuss_done'); break;
      case 'b-cand': S.bPick = ds.pid; S.sig = ''; render(); break;
      case 'b-pick': if (S.bPick) { await act('b_pick', { player: S.bPick }); S.bPick = null; } break;
      case 'b-next-round': await act('b_next_round'); break;
      case 'b-redraw': await act('propose', { kind: 'bluff_redraw' }); break;
      case 'b-void': await act('propose', { kind: 'bluff_void' }); break;
      case 'b-restart': await act('propose', { kind: 'restart_round' }); break;
      case 'rename':
        if (!A.MOCK) { location.href = Account.pageURL(); break; }
        S.sheet = { type: 'rename' }; renderOverlay(); setTimeout(() => { const i = $('#renameInput'); if (i) i.focus(); }, 50); break;
      case 'rename-save': {
        const n = ($('#renameInput').value || '').trim();
        const r = await A.rename(S.code, S.token, n);
        if (!r.ok) { toast(ERR[r.error] || '出错了'); break; }
        LS.set(NAME_KEY, n); S.sheet = null; renderOverlay(); setData(r); A.bump(S.code); setTimeout(() => cleanEnter(S.code), 300); break;
      }
      case 'leave': S.sheet = { type: 'leave' }; renderOverlay(); break;
      case 'leave-yes': {
        await A.leave(S.code, S.token); A.bump(S.code);
        S.sheet = null; renderOverlay();
        if (window.LdcMotion) await LdcMotion.doorClose();
        goHome();
        if (window.LdcMotion) LdcMotion.doorOpen();
        break;
      }
    }
  } finally {
    busy.delete(a);
    if (el && el.isConnected) el.disabled = false;
  }
}

// ---------- 手机键盘：弹出时页面收紧，输入框和按钮留在键盘上方 ----------
const vv = window.visualViewport;
function fitViewport() {
  const h = vv ? vv.height : window.innerHeight;
  document.documentElement.style.setProperty('--vvh', h + 'px');
  const el = document.activeElement;
  const typing = el && el.tagName === 'INPUT';
  const kb = typing && (vv ? window.innerHeight - vv.height > 120 || window.screen.height - vv.height > 260 : false);
  document.body.classList.toggle('kb', !!(kb || (typing && 'ontouchstart' in window)));
  if (typing) setTimeout(() => {
    const target = el.closest('.sheet') || el.closest('.screen') || el;
    const btn = target.querySelector('.btn.b1') || el;
    window.scrollTo(0, 0);
    btn.scrollIntoView({ block: 'end', behavior: 'smooth' });
  }, 60);
}
if (vv) { vv.addEventListener('resize', fitViewport); vv.addEventListener('scroll', () => { if (document.body.classList.contains('kb')) fitViewport(); }); }
window.addEventListener('resize', fitViewport);
document.addEventListener('focusin', e => { if (e.target.tagName === 'INPUT') setTimeout(fitViewport, 250); });
document.addEventListener('focusout', () => setTimeout(() => { if (!document.activeElement || document.activeElement.tagName !== 'INPUT') { document.body.classList.remove('kb'); document.documentElement.style.removeProperty('--vvh'); } }, 100));

document.addEventListener('visibilitychange', () => {
  if (document.hidden) showPrivateRole(false);
  else refresh();
});
window.addEventListener('pageshow', e => {
  if (!e.persisted) return;
  showPrivateRole(false);
  refresh();
});
window.addEventListener('online', refresh);

// ---------- 启动 ----------
function readAdminHash() {
  const h = new URLSearchParams(location.hash.slice(1));
  if (!h.get('admin')) return false;
  LS.set(ADMIN_KEY, h.get('admin'));
  history.replaceState(null, '', location.pathname + location.search);
  setTimeout(() => toast('这个浏览器已经可以创建房间'), 300);
  return true;
}
window.addEventListener('hashchange', () => { if (readAdminHash() && S.view === 'home') render(); });
(async function boot() {
  readAdminHash();
  if (!A.MOCK) {
    const identity = await Account.load();
    if (!identity.ok) { Account.requireLogin(); return; }
  }
  initMotion();
  if (window.LdcPush) LdcPush.status().then(v => { S.pushOn = v; if (S.menu) renderOverlay(); });
  const r = Q.get('r');
  if (r && /^\d{6}$/.test(r)) enterRoom(r);
  else { S.view = 'home'; render(); }
})();

window.LdcApp = { S, handle, refresh, render, askMotion, setMotion };
if (window.LdcMotion) LdcMotion.init({ pname });
})();
