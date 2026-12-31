// 狼人杀：玩家手机和上帝设备共用这一页。规则全在服务器（SQL），这里只画服务器给这台设备看的内容。
(() => {
'use strict';
const cfg = window.LDC_CONFIG || {}, Account = window.LdcAccount, Voice = window.LdcWolfVoice;
const url = new URL(location.href), $ = s => document.querySelector(s);
const page = $('#wolf-page'), over = $('#wolf-over'), modal = $('#wolf-dialog');
const mock = url.searchParams.has('mock');
const localBackend = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && cfg.supabaseUrl === location.origin;
const PS = mock && url.searchParams.get('p') ? '_p' + url.searchParams.get('p') : '';   // 测试页：每台手机各自的身份
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch {} }
};
const skin = store.get('ldc_skin');
if (['night', 'oc', 'sakura', 'mist', 'frost', 'ink'].includes(skin)) document.documentElement.dataset.skin = skin;
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
const hex = () => [...crypto.getRandomValues(new Uint8Array(32))].map(v => v.toString(16).padStart(2, '0')).join('');
const session = hex();
const code = /^[0-9]{6}$/.test(url.searchParams.get('r') || '') ? url.searchParams.get('r') : '';
const GOD = 'ldc_wolf_god_' + code + PS;
const ROLE = { wolf:'狼人', villager:'平民', seer:'预言家', witch:'女巫', hunter:'猎人', guard:'守卫' };
const TIP = { wolf:'每晚和队友一起刀一个人', villager:'白天说话和投票', seer:'每晚查一个人，看是好人还是狼人', witch:'解药和毒药各一瓶', hunter:'出局时可以开枪', guard:'每晚守一个人' };
const MARKS = [['wolf', '像狼人'], ['good', '像好人'], ['seer', '预言家'], ['witch', '女巫'], ['guard', '守卫'], ['hunter', '猎人'], ['unknown', '不确定'], ['', '清除']];
// 发身份时那张卡：先说这个身份，再说手机怎么点。跟着这一局的规则变
function howto(role) {
  const r = data.rules, side = r.win === 'side', good = '好人阵营。投票放逐所有狼人就获胜';
  const night = {
    wolf:['听到「狼人请行动」后行动。可以抬头，用手势和队友商量，不要出声', '点座位投票，选今晚要刀的人。意见不同可以各投各的，得票最多的人被刀', '平票时，从票数最高的人里随机刀一个', '没投算弃票。狼人全都没投，就随机刀一个好人', '点「空刀」表示今晚不刀人，同样算一票'],
    villager:['夜里没有行动。请一直看着手机，别让人看出你是平民', '可以点座位给人做记号，只有你看得到'],
    seer:['听到「预言家请行动」后，点一个座位再点「确认」，立刻看到对方是好人还是狼人', '确认后不能改，同一个人不能查两次', '时间到了还没点「确认」，就按选中的人算。没选就是不查', '之前的查验结果都记在「我的身份」里'],
    witch:['听到「女巫请行动」后，手机会显示今晚谁倒下', '用「解药」救下这个人，或者用「毒药」选一个人毒掉，再点「确认」。确认后不能改', '时间到了还没点「确认」，就按选中的算。没选就是不用药', r.two_potions ? '同一晚可以用两瓶药' : '一晚最多用一瓶药', { first:'只有第一夜能救自己', always:'每晚都能救自己', never:'不能救自己' }[r.self_save], ...(r.see_after ? [] : ['解药用掉后，不再显示谁倒下'])],
    hunter:['听到「猎人请确认状态」后，看今晚能不能开枪。被毒死不能开枪', `出局后，手机会问要不要发动技能。点「发动技能」，选一个座位再点「开枪」，带走对方。${r.skill_secs} 秒内没选就是不发动`],
    guard:['听到「守卫请行动」后，点一个座位再点「确认」。确认后不能改', '守护能挡住狼人的刀，挡不住女巫的毒药', r.guard_self ? '可以守自己' : '不能守自己', ...(r.guard_repeat ? [] : ['不能连续两晚守同一个人']), '时间到了还没点「确认」，就按选中的人算。没选就是空守']
  }[role];
  const who = { wolf:side ? '狼人阵营。平民全部出局，或者有技能的好人全部出局，就获胜' : '狼人阵营。好人全部出局就获胜', villager:good, seer:good, witch:good, hunter:good, guard:good }[role];
  const day = [r.talk === 'free' ? '自由讨论，一起找出狼人' : '轮到你时发言，说完点「我说完了」', '投票时点一个座位，再点「确认投票」。不想投就点「弃票」', '时间到了还没点「确认投票」，就按选中的人算', ...(r.roles.hunter > 0 && role !== 'hunter' ? ['出局后，手机会问要不要发动技能，点「不发动」就行'] : []), ...(role === 'wolf' ? ['发言阶段可以自爆：打开「我的身份」点「自爆」，你立刻出局，直接天黑'] : [])];
  const list = (t, a) => `<b>${t}</b>${a.map(x => `<span class="li">${x}</span>`).join('')}`;
  return `<span class="how"><span class="who">${who}</span>${list('夜里', night)}${list('白天', day)}</span>`;
}
const TALKS = ['同意', '不同意', '换一个', '再想想', '先刀神职'];
const SHAPES = { ring:'圆桌', long:'长桌', square:'方桌', half:'半圈' };
const NIGHT = { dusk:'天黑了', guard:'守卫行动', wolves:'狼人行动', seer:'预言家行动', witch:'女巫行动', hunter:'猎人确认' };
const SPEECH = ['speech', 'pk_speech', 'run_speech', 'run_pk_speech', 'words'], VOTE = ['vote', 'pk_vote', 'run_vote', 'run_pk_vote'];
const ERRORS = {
  not_found:'找不到这个房间。', not_member:'你不在这一局里。', in_progress:'这一局已经开始了，等下一局再来。', full:'16 个座位都坐满了。', network:'连接断了，正在重试。',
  server:'服务器暂时没反应。', not_installed:'狼人杀还没有开放。', session_changed:'这个座位在另一台设备打开了。', god_gone:'上帝已经换到另一台设备。', god_refused:'对方没有同意。',
  phase:'已经到下一步了。', not_yours:'现在轮不到你。', dead:'你已经出局。', bad_target:'不能选这个人。', locked:'已经确认，不能改。', potion:'这瓶药现在不能用。', guard_repeat:'不能连着两晚守同一个人。',
  checked:'这个人已经查过了。', no_vote:'这一轮你不能投票。', no_boom:'现在不能自爆。', paused:'游戏暂停了。', no_voice:'先启用主持语音。', not_open:'等上帝设备开放准备。', asking:'还有一个请求没处理完。',
  seats_taken:'座位上有人，减不了。', bad_size:'人数要在 6 到 16 之间。', board_count:'角色数和座位数对不上。', board_camp:'要有狼人，也要有好人。', board_side:'屠边要有平民，也要有神职。', in_game:'这一局还没结束。'
};

let data = null, screen = 'load', isGod = false, godKey = store.get(GOD), token = 'account', offset = 0, lost = false, timer, busy = false, held = false, dirty = false, shownHTML = '';
let ui = {}, view = 'set', voiceError = false, voiceOn = false, heardUp = 0, warned = 0, claimKey = null, lastNight = null;
const fresh = () => ({ step:data?.step, pick:null, opt:null, save:false, poison:null, card:false, shown:false, boom:false, note:false, from:null });

// ---------- 联网 ----------
async function rpc(args) {
  if (!localBackend) return { ok:false, error:'not_installed' };
  try {
    const r = await fetch(cfg.supabaseUrl + '/rest/v1/rpc/ldc_wolf_play', { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify(args), signal:AbortSignal.timeout(8000) });
    return r.ok ? await r.json() : { ok:false, error:'server' };
  } catch { return { ok:false, error:'network' }; }
}
const api = (action, args = {}) => {
  const a = { ...args, session, ...(isGod ? { god_key:godKey } : {}), ...(data ? { game:data.game, step:data.step } : {}) };
  return mock ? rpc({ p_code:code, p_token:token, p_action:action, p_args:a }) : Account.scoped('wolf', code, action, a);
};
function notify(error) {
  const el = $('#wolf-notice'); el.textContent = ERRORS[error] || error; el.classList.remove('hide');
  clearTimeout(notify.t); notify.t = setTimeout(() => el.classList.add('hide'), 2600);
}
function accept(out) {
  if (!out || out.phase === undefined) return;
  if (data && out.now < data.now) return;   // 慢回来的旧消息
  // 换阶段就盖上身份牌、清掉没提交的选择；同一轮里只是换人发言，不打断正在看的牌和笔记
  const same = data && out.game === data.game && out.phase === data.phase && SPEECH.includes(out.phase);
  if (!data || (out.step !== data.step && !same)) { data = out; ui = fresh(); undraft(); } else { if (out.step !== data.step) ui.boom = false; data = out; }
  offset = out.now - Date.now(); screen = 'room'; lost = false;
  if (isGod) host();
  render(); draft();
}
// 选中就先告诉服务器，来不及点确认时按它算。没送到的，下一次更新会再送
let drafted = '', drafting = false, draftFailed = 0;
function draftNow() {
  const a = data?.me?.act, ph = data?.phase, t = ui.pick ? at(ui.pick) : '';
  if (!a || a.done || data.paused) return null;
  if (ph === 'guard' || ph === 'seer') return { t:ui.opt === 1 ? '' : t };
  if (ph === 'witch') return { t:ui.opt === 'poison' ? t : '', save:ui.save };
  if (ph === 'skill') return a.shoot ? { t:ui.fire ? t : '' } : null;
  return (VOTE.includes(ph) && a.can) || (ph === 'badge' && a.mine) ? { t } : null;
}
async function draft() {
  const v = draftNow(), key = JSON.stringify([data?.step, v]);
  if (!v || drafting || key === drafted || Date.now() - draftFailed < 1000) return;
  if (!v.t && !v.save && JSON.parse(drafted || '[]')[0] !== data.step) return;   // 什么都没选过
  drafting = true; const out = await api('draft', v); drafting = false;
  if (out.ok) drafted = key; else draftFailed = Date.now();
  if (screen === 'room') accept(out);
}
// 刷新页面后，把没确认的选择放回来
function undraft() {
  const v = data.me?.draft; if (!v || data.me.act?.done) return;
  if (v.t) ui.pick = num(v.t);
  if (data.phase === 'witch') { ui.save = v.save; if (v.t) ui.opt = 'poison'; }
  if (data.phase === 'skill' && v.t) ui.fire = true;
  drafted = JSON.stringify([data.step, draftNow()]);
}
// 上一下还没回应就点了下一下：排队依次发，不吞点击；同一个按钮连点只算一次
const sending = new Set(); let queue = Promise.resolve();
function command(action, args) {
  const key = JSON.stringify([action, args]);
  if (sending.has(key)) return Promise.resolve(null);
  sending.add(key); busy = true;
  const job = queue.then(async () => {
    if (screen === 'stopped') return null;
    const out = await api(action, args);
    accept(out);
    if (!out.ok) { if (['session_changed', 'god_gone'].includes(out.error)) stop(out.error); else notify(out.error); }
    return out;
  }).finally(() => { sending.delete(key); busy = sending.size > 0; });
  queue = job.catch(() => {});
  return job;
}
function stop(error) { clearTimeout(timer); if (isGod && error === 'god_gone') { store.set(GOD, null); } screen = 'stopped'; stop.why = error; Voice.drop(); Voice.music(false); render(); }
async function poll() {
  clearTimeout(timer);
  if (screen !== 'room' || (document.hidden && !isGod)) return;
  if (!busy) {
    const out = await api('poll');
    if (out.ok) accept(out);
    else if (['network', 'server'].includes(out.error)) { if (!lost) { lost = true; render(); } }
    else if (['session_changed', 'god_gone', 'not_member', 'not_found'].includes(out.error)) return stop(out.error);
  }
  timer = setTimeout(poll, isGod ? 800 : 1100);
}

// ---------- 主持 ----------
// 服务器给每句话编了号。播完才回报，倒计时从那时开始；刷新和重连都不会重播说过的话
function host() {
  const d = data;
  Voice.music(voiceOn && Boolean(NIGHT[d.phase]) && !d.paused);
  if (!voiceOn || d.paused || voiceError || d.phase === 'lobby') return;
  let cues = d.cues.filter(c => c.id > heardUp);
  if (cues.length > 2) cues = cues.slice(-1);
  for (const c of cues) {
    heardUp = c.id;
    const bell = { dusk:'dusk', dawn:'dawn', vote:'vote', pk_vote:'vote', run_vote:'vote', run_pk_vote:'vote', boom:'boom' }[c.k] || (c.k.startsWith('win_') ? 'end' : '');
    if (bell) Voice.chime(bell);
    Voice.say(c.k, c.n).then(() => report(c.id), e => { if (e.message !== 'skipped') { voiceError = true; heardUp = c.id - 1; Voice.drop(); render(); } });
  }
}
async function report(id) {
  for (let i = 0; i < 4; i++) {
    const out = await api('spoken', { id });
    if (out.ok) return accept(out);
    if (!['network', 'server'].includes(out.error)) return;
    await new Promise(r => setTimeout(r, 600));
  }
}
async function awake() {
  try { if (navigator.wakeLock) { awake.lock = await navigator.wakeLock.request('screen'); return true; } } catch {}
  return false;
}
async function startVoice(test) {
  try { await Voice.enable(); voiceError = false; voiceOn = true; if (test) await Voice.say('test'); }
  catch { voiceOn = false; voiceError = true; render(); return false; }
  if (!(await awake())) notify('请把这台设备的自动锁屏关掉。');
  const out = await command('voice');
  return Boolean(out?.ok);
}
async function resume() {
  if (!Voice.ready() || !voiceOn || !data.god.voice) { if (!(await startVoice(false))) return; }
  voiceError = false;
  if (data.cues.length) heardUp = data.cues[0].id - 1;   // 没说完的那句从头说
  if (data.paused) await command('resume'); else host();
}

// ---------- 座位图 ----------
const CAP = { long:[2, 7, 2, 7], square:[4, 6, 4, 6], half:[4, 7, 0, 7] };
const sum = a => a.reduce((x, y) => x + y, 0);
function autoSides(shape, n) {
  if (shape === 'long') { const two = n % 2 === 0, k = (n - (two ? 2 : 1)) / 2; return [1, k, two ? 1 : 0, k]; }
  if (shape === 'square') { const q = Math.floor(n / 4), e = n % 4; return [q + (e > 0), q + (e > 2), q + (e > 1), q]; }
  const t = n % 2 ? (n > 8 ? 3 : 1) : (n > 12 ? 4 : 2); return [t, (n - t) / 2, 0, (n - t) / 2];
}
// 都从上往右顺时针排，换形状不换号码
function layout(shape, n, w, h, z, sides) {
  const m = z / 2 + 5, L = m, R = w - m, T = m, B = h - m, out = [];
  if (shape === 'ring') { for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + i / n * 2 * Math.PI; out.push([w / 2 + Math.cos(a) * (w / 2 - m), h / 2 + Math.sin(a) * (h / 2 - m)]); } return out; }
  const [t, r, b, l] = sides, i = shape === 'long' ? w * .09 : 0;
  const row = (k, x1, x2, y) => { for (let j = 0; j < k; j++) out.push([x1 + (x2 - x1) * (i ? (j + 1) / (k + 1) : (j + .5) / k), y]); };
  const col = (k, x, y1, y2) => { for (let j = 0; j < k; j++) out.push([x, k === 1 ? (y1 + y2) / 2 : y1 + (y2 - y1) * j / (k - 1)]); };
  if (shape === 'half') { const y = t ? T + z * 1.05 : T; col(l, L, B, y); row(t, L + z * .5, R - z * .5, T); col(r, R, y, B); return out; }
  const e = i ? R - i : R - z * .35, f = i ? L + i : L + z * .35, big = Math.max(r, l) > 5, g = i ? (big ? 0 : z * .75) : z * 1.05, y1 = t ? T + g : T + z * .3, y2 = b ? B - g : B - z * .3;
  row(t, f, e, T); col(r, R - i, y1, y2); row(b, e, f, B); col(l, L + i, y2, y1);
  return out;
}
const gap = a => { let m = 1e9; a.forEach((p, i) => a.slice(0, i).forEach(q => m = Math.min(m, Math.hypot(p[0] - q[0], p[1] - q[1])))); return m; };
const sidesOf = () => { const { shape, sides } = data.layout, n = data.seats.length; return shape === 'ring' ? null : sides && sum(sides) === n ? sides : autoSides(shape, n); };
function table({ w, h, z, cls = {}, mk = {}, mid = '', act = '', off = [] }) {
  const n = data.seats.length, shape = data.layout.shape, sides = sidesOf(), d = data;
  let at = layout(shape, n, w, h, z, sides);
  while (z > 36 && gap(at) < z + 3) { z -= 2; at = layout(shape, n, w, h, z, sides); }
  const seats = at.map(([x, y], i) => {
    const k = i + 1, s = d.seats[i], c = [cls[k] || ''], dead = s && !s.alive;
    if (!s) c.push('free'); else { if (dead) c.push('dead'); if (!s.online) c.push('off'); if (d.me && s.id === d.me.id) c.push('me'); if (s.id === d.speaker) c.push('talk'); }
    const star = s && s.id === d.sheriff && d.sheriff ? mark('star', '警长', 'star') : '';
    return `<button class="seat ${c.join(' ')}" style="left:${x.toFixed(1)}px;top:${y.toFixed(1)}px" ${act ? `data-w="${act}" data-seat="${k}"` : ''} ${!act || off.includes(k) || (dead && act !== 'sit') ? 'disabled' : ''} aria-label="${k} 号 ${s ? esc(s.name) : '空'}"><b>${k}</b><small data-i18n-skip>${s ? esc(s.name) : '空'}</small>${star}${mk[k] || ''}</button>`;
  }).join('');
  return `<div class="table sh-${shape}" style="--in:${w * .09}px;width:${w}px;height:${h}px;--z:${z}px;--rim:${z * .55}px">${seats}<div class="mid">${mid}</div></div>`;
}
// 座位上和状态里的小图标，都是一笔画完的剪影，跟着文字颜色走
const PATHS = {
  wolf:'M3 1.5 8.6 6.6h6.8L21 1.5l.8 10.8-4.6 5L12 22.5l-5.200-5.200-4.600-5ZM6.900 11l1 2.600 3 .8Zm10.200 0-1 2.600-3 .8ZM10.400 18.200 12 19.900l1.600-1.700Z',
  good:'M9.300 19.500 2.500 12.700l2.700-2.700 4.100 4.100L18.800 4.500l2.700 2.700Z',
  seer:'M12 4.500C6.500 4.500 2.600 8.700 1 12c1.600 3.300 5.500 7.500 11 7.500S21.400 15.300 23 12c-1.600-3.300-5.500-7.500-11-7.500Zm0 3a4.500 4.500 0 1 1 0 9 4.500 4.500 0 0 1 0-9Zm0 2.500a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z',
  witch:'M8.500 1.500h7v2.800h-1.200v4.200l5.200 9.200c1.200 2.200-.2 4.800-2.700 4.800H7.200c-2.500 0-3.900-2.600-2.700-4.800l5.200-9.200V4.300H8.500ZM9.300 14h5.400l-2-3.700h-1.400Z',
  guard:'M12 1.500 21 5v6.500c0 5.200-3.700 9-9 11-5.300-2-9-5.800-9-11V5Z',
  hunter:'M10.700 1h2.600v3.200a8 8 0 0 1 6.500 6.500H23v2.600h-3.200a8 8 0 0 1-6.500 6.500V23h-2.600v-3.200a8 8 0 0 1-6.500-6.500H1v-2.600h3.200a8 8 0 0 1 6.500-6.500ZM12 6.700a5.300 5.300 0 1 0 0 10.600 5.300 5.300 0 0 0 0-10.600Zm0 3a2.300 2.300 0 1 1 0 4.600 2.300 2.300 0 0 1 0-4.600Z',
  noshoot:'M12 1.500a10.500 10.500 0 1 1 0 21 10.500 10.500 0 0 1 0-21Zm-5.300 7.300a7.500 7.500 0 0 0 8.500 10.500Zm2.100-2.100 8.500 10.500A7.500 7.500 0 0 0 8.800 6.700Z',
  star:'m12 1.500 3.200 6.700 7.300 1-5.300 5.100 1.300 7.300L12 18.100l-6.500 3.500 1.300-7.300L1.500 9.200l7.300-1Z',
  down:'M4 2.500 6.800 2c.6 7-.4 13-3.300 19.500C2.800 15 2.900 8.500 4 2.500Zm7 0 2.800-.5c.6 7.500-.4 14-3.300 20.500-.7-6.500-.6-14 .5-20Zm7 0 2.800-.5c.6 7-.4 13-3.300 19.500-.7-6.500-.6-13 .5-19Z',
  heal:'M9 2.500h6V9h6.500v6H15v6.500H9V15H2.500V9H9Z',
  unknown:'M12 2C8.300 2 5.800 4.200 5.500 7.700h3.400c.2-1.700 1.300-2.700 3-2.700s2.900 1 2.900 2.500c0 1.300-.6 2-2 3-1.800 1.300-2.500 2.500-2.400 4.700v.6h3.300v-.5c0-1.400.5-2.100 2-3.200 1.700-1.200 2.700-2.700 2.700-4.700C18.400 4.200 15.800 2 12 2Zm0 16a2.100 2.100 0 1 0 0 4.200 2.100 2.100 0 0 0 0-4.200Z'
};
const icon = k => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="${PATHS[k]}"/></svg>`;
const mark = (k, label, cls = '') => `<i class="mk im ${cls}" role="img" aria-label="${label}">${icon(k)}</i>`;
const state = (k, text) => `<span class="state">${icon(k)}<span>${text}</span></span>`;
const num = id => data.seats.findIndex(s => s && s.id === id) + 1;
const at = k => data.seats[k - 1]?.id;

// 月亮就是夜里的倒计时：从满月慢慢变缺；白天换成太阳，光芒一根根收
const sky = (kind, size, still) => `<svg class="sky" data-sky="${kind}" ${still ? 'data-still' : ''} width="${size}" height="${size}" viewBox="-50 -50 100 100" aria-hidden="true"></svg>`;
// 身份插画：六张拼在一张图里，进页面就先载好，翻牌时不会慢一拍
const ART = ['wolf', 'villager', 'seer', 'witch', 'hunter', 'guard'];
const art = role => { const k = ART.indexOf(role); return `<i class="art" aria-hidden="true" style="background-position:${k % 3 * 50}% ${k > 2 ? 100 : 0}%"></i>`; };
for (const f of ['roles', 'back', 'results']) new Image().src = `icons/wolf-${f}.webp?v=1`;
function drawSky(el, left) {
  if (el.dataset.sky === 'moon') {
    const r = 42, k = 2 * left - 1, rx = Math.abs(k) * r;
    el.innerHTML = `<circle r="${r}" fill="#ffffff10"/><path d="M0 ${-r}A${r} ${r} 0 0 1 0 ${r}A${rx.toFixed(1)} ${r} 0 0 ${k > 0 ? 1 : 0} 0 ${-r}Z" fill="#f0e2b6"/>`;
  } else {
    const n = 24; let s = '<circle r="25" fill="var(--a3)"/>';
    for (let i = 0; i < n; i++) s += `<rect x="-1.6" y="-46" width="3.2" height="${i % 2 ? 9 : 14}" rx="1.6" transform="rotate(${i / n * 360})" fill="var(--a3)" opacity="${i / n < left ? 1 : .18}"/>`;
    el.innerHTML = s;
  }
}
const remain = () => !data || !data.dur ? null : data.deadline ? Math.max(0, data.deadline - Date.now() - offset) : data.paused && data.paused.left !== null ? data.paused.left : data.dur;
function tick() {
  if (!data) return;
  const left = remain(), part = left === null ? .8 : Math.min(1, left / data.dur);
  document.querySelectorAll('[data-clock]').forEach(t => { const v = String(Math.ceil((left ?? 0) / 1000)); if (t.textContent !== v) t.textContent = v; });
  document.querySelectorAll('[data-sky]').forEach(s => drawSky(s, 'still' in s.dataset ? .8 : part));
  // 发言最后 15 秒提醒一次；加过时间就重新算
  if (isGod && voiceOn && !data.paused && !voiceError && SPEECH.includes(data.phase) && data.deadline && data.dur > 20000) {
    if (left > 16000) warned = 0;
    else if (left > 9000 && warned !== data.step) { warned = data.step; Voice.say('left15').catch(() => {}); }
  }
}

// ---------- 文字 ----------
const nums = a => (a || []).map(n => n + ' 号').join('、');
function newsText(n) {
  if (!n) return '';
  const a = nums(n.n);
  return { dead:n.n.length ? `昨晚倒下的是 ${a}` : '昨晚是平安夜', sheriff:`${a}当选警长`, no_sheriff:'这一局没有警长', ran:`${a}上警`, pk:`${a}平票，再说一轮`, exile:`${a}出局`, nobody:'没有人出局',
    boom:`${a}自爆，是狼人`, torn:'警徽撕掉了', badge_to:`警徽交给 ${a}`, shot:`${n.n[0]} 号开枪，带走 ${n.n[1]} 号` }[n.k] || '';
}
const btn = (act, label, kind = 'b1', disabled = false, extra = '') => `<button class="btn ${kind}" data-w="${act}" ${disabled ? 'disabled' : ''} ${extra}>${label}</button>`;
const chip = (act, label, on, extra = '') => `<button class="chip ${on ? 'on' : ''}" data-w="${act}" ${extra} aria-pressed="${Boolean(on)}">${label}</button>`;
const title = () => data.phase in NIGHT ? `第 ${data.night} 夜` : `第 ${data.night} 天`;

// ---------- 玩家 ----------
function enterHTML() {
  return `<div class="hd"><h2 class="disp">狼人杀</h2><span class="chip">${code}</span></div>
    <div class="mode"><button data-w="play"><b>我来玩</b><span>选座位，拿身份</span></button><button data-w="claim"><b>当上帝</b><span>这台设备放桌上主持</span></button></div>`;
}
function box() { const w = Math.min(page.clientWidth || 350, 420); return { w, h:Math.round(Math.max(w * .92, Math.min(w * 1.32, innerHeight - 350))), z:62 }; }
function lobbyHTML() {
  const d = data, n = d.seats.length, sat = d.seats.filter(Boolean).length, ok = d.seats.filter(s => s?.ready).length, cls = {};
  d.seats.forEach((s, i) => { if (s?.ready) cls[i + 1] = 'ready'; });
  const ask = d.me.swaps.find(s => s.to === d.me.id), mine = d.me.swaps.find(s => s.by === d.me.id);
  const say = !d.god.on ? '还差一台上帝设备' : !d.god.online ? '上帝设备掉线了' : !d.open ? '等上帝设备定规则' : sat < n ? `还差 ${n - sat} 个人` : '点空位换过去，点别人申请换座';
  return `<div class="hd"><h2 class="disp">选座位</h2><button class="icon-btn" data-w="board">${n} 人局规则</button></div>
    ${table({ ...box(), cls, act:'sit', mid:`<time>${sat} / ${n}</time><span>${ok} 人准备好了</span>` })}
    <div class="act">${ask ? `<p class="say">${num(ask.by)} 号想和你换座位</p><div class="two">${btn('swap_yes', '同意', 'b1', false, `data-id="${ask.by}"`)}${btn('swap_no', '不换', 'b3', false, `data-id="${ask.by}"`)}</div>`
      : mine ? `<p class="say">等 ${num(mine.to)} 号同意换座</p>${btn('swap_cancel', '不换了', 'b3')}`
      : `<p class="say">${say}</p>${btn(d.me.ready ? 'unready' : 'ready', d.me.ready ? '取消准备' : '准备', d.me.ready ? 'b3' : 'b1', !d.open)}`}
    ${d.again ? '<button class="link" data-w="last">看上一局</button>' : ''}</div>`;
}
function revealHTML() {
  const m = data.me;
  return `<div class="hd"><h2 class="disp">你的身份</h2><span class="chip">${m.seat} 号</span></div>
    <button class="wcard${ui.shown ? ' open' : ' shut'}" data-w="flip">${ui.shown ? `${art(m.role)}<span class="nm">${ROLE[m.role]}</span><p>${TIP[m.role]}</p>${m.team?.length ? `<p class="mates">${icon('wolf')}队友 ${nums(m.team.map(num).sort((a, b) => a - b))}</p>` : ''}${howto(m.role)}<span class="note">点一下藏起来</span>` : '<span class="note">点一下翻开</span>'}</button>
    ${m.seen ? btn('x', `等大家看完，${data.seen} / ${data.seats.length}`, 'b3', true) : btn('seen', '我看好了', 'b1', !ui.known)}`;
}
// 自己知道的事，每晚一行
function cardRow(c) {
  const t = c.t ? num(c.t) + ' 号' : '';
  switch (data.me.role) {
    case 'seer': return t ? [t, c.wolf ? '狼人' : '好人'] : ['没有查', ''];
    case 'guard': return t ? [t, '守了'] : ['空守', ''];
    case 'wolf': return t ? [t, '刀了'] : ['空刀', ''];
    case 'witch': return [c.saw ? num(c.saw) + ' 号倒下' : c.blind ? '看不到谁倒下' : c.save === null ? '' : '没有人倒下', [c.save && '用了解药', c.poison && `毒了 ${num(c.poison)} 号`].filter(Boolean).join('，') || '没用药'];
    case 'hunter': return ['', c.can ? '你可以开枪' : '你不能开枪'];
    default: return ['你没有夜里的行动', ''];
  }
}
function cardHTML() {
  const m = data.me, row = (a, b, c) => `<li><span>${a}</span><em>${b}</em><b>${c}</b></li>`;
  const now = m.role === 'wolf' && m.team.length ? row('队友', '', nums(m.team.map(num).sort((a, b) => a - b))) : m.role === 'witch' ? row('解药', '', m.antidote ? '还在' : '用掉了') + row('毒药', '', m.poison ? '还在' : '用掉了') : '';
  const face = ui.shown ? `<div class="who1">${art(m.role)}<div><h2 class="disp">${ROLE[m.role]}</h2><p>${TIP[m.role]}</p></div></div><ul>${now}${[...m.card].reverse().map(c => row(`第 ${c.n} 夜`, ...cardRow(c))).join('')}</ul>
    ${m.boom ? `<button class="link" data-w="boom">${ui.boom ? '再点一次，立刻出局进入黑夜' : '自爆'}</button>` : ''}` : `<button class="back" data-w="show"><span>点一下翻开</span></button>`;
  return `<div class="cover"><div class="sheet idc"><div class="idf">${face}</div>${btn('shut', '盖上', 'b3')}</div></div>`;
}
// 做记号和真正的行动用同一个版面，旁边的人看不出差别；行动时标题写角色名
function noteAct() {
  const k = ui.pick, m = data.me;
  const last = m.role === 'seer' && ['witch', 'hunter'].includes(data.phase) && m.card.find(c => c.n === data.night && c.t);   // 刚验的人，到点自动生效的也在这里看结果
  return { act:m.alive ? 'pick' : '', off:[m.seat], picked:'ready', say:!m.alive ? '你已经出局，先别说话' : k ? `给 ${k} 号做记号` : last ? state(last.wolf ? 'wolf' : 'good', `${num(last.t)} 号是${last.wolf ? '狼人' : '好人'}`) : '标记你的猜测',
    opts:MARKS.map(([v, l], i) => chip('opt', (v ? icon(v) : '') + l, ui.opt === i, `data-i="${i}" ${m.alive ? '' : 'disabled'}`)), btns:btn('note', '记下', 'b1', !m.alive || !k || ui.opt === null) };
}
function playAct() {
  const d = data, m = d.me, a = m.act, k = ui.pick, ph = d.phase, say = newsText(d.news), pickSay = t => k ? `已选 ${k} 号` : t;
  const wait = t => ({ say:t || say, btns:'' });
  if (ph in NIGHT) {
    if (!a) return noteAct();
    if (ph === 'hunter') return { ...noteAct(), say:a.can ? state('hunter', '你可以开枪') : state('noshoot', '你不能开枪') };
    if (ph === 'guard') {
      const last = a.last ? num(a.last) : 0, none = ui.opt === 1;
      if (a.done) return { say:a.t ? `今晚守 ${num(a.t)} 号` : '今晚空守', opts:[], btns:btn('x', '已确认', 'b1', true) };
      return { act:'pick', off:[...(last && !d.rules.guard_repeat ? [last] : []), ...(d.rules.guard_self ? [] : [m.seat])], say:none ? '今晚空守' : pickSay('今晚守谁？' + (last ? `昨晚守的是 ${last} 号` : '')), opts:[chip('opt', '守护', !none, 'data-i="0"'), chip('opt', '空守', none, 'data-i="1"')], btns:btn('guard', '确认', 'b1', !none && !k) };
    }
    if (ph === 'seer') {
      const seen = m.card.filter(c => c.t).map(c => num(c.t)), none = ui.opt === 1, mk = Object.fromEntries(m.card.filter(c => c.t).map(c => [num(c.t), c.wolf ? mark('wolf', '狼人', 'bad') : mark('good', '好人', 'ok')]));
      if (a.done) return { mk, say:a.t ? state(a.wolf ? 'wolf' : 'good', `${num(a.t)} 号是${a.wolf ? '狼人' : '好人'}`) : '今晚没有查', opts:[], btns:btn('x', '已确认', 'b1', true) };
      return { act:'pick', mk, off:[m.seat, ...seen], say:none ? '今晚不查' : pickSay('今晚查谁？'), opts:[chip('opt', '查验', !none, 'data-i="0"'), chip('opt', '不查', none, 'data-i="1"')], btns:btn('seer', '确认', 'b1', !none && !k) };
    }
    if (ph === 'witch') {
      if (a.done) return { say:[a.save && '用了解药', a.poisoned && `毒了 ${num(a.poisoned)} 号`].filter(Boolean).join('，') || '今晚不用药', opts:[], btns:btn('x', '已确认', 'b1', true) };
      const down = a.blind ? '解药用完了，看不到谁倒下' : a.saw ? state('down', `今晚倒下的是 ${num(a.saw)} 号`) : '今晚没有人倒下', p = ui.opt === 'poison', mk = !a.blind && a.saw ? { [num(a.saw)]:mark('down', '倒下', 'fell') } : {};
      return { act:p ? 'pick' : '', mk, off:[m.seat], say:p ? pickSay('毒谁？') : down, opts:[chip('witch-save', icon('heal') + '解药', ui.save, a.can_save ? '' : 'disabled'), chip('witch-poison', icon('witch') + '毒药', p, a.can_poison ? '' : 'disabled'), chip('witch-none', '不用药', ui.opt === 'none')],
        btns:btn('witch', '确认', 'b1', !(ui.save || ui.opt === 'none' || (p && k)) || (p && !k)) };
    }
    const mk = {}, votes = {}, my = a.picks[m.id], cls = my?.t ? { [num(my.t)]:'pick' } : {};
    m.team.forEach(id => { mk[num(id)] = mark('wolf', '队友', 'bad'); cls[num(id)] = 'mate'; });
    Object.entries(a.picks).forEach(([id, p]) => { if (p.t && id !== m.id) (votes[num(p.t)] ||= []).push(num(id)); });
    for (const t in votes) mk[t] = `<i class="mk fact">${votes[t].sort((x, y) => x - y).join(' ')}</i>`;
    const last = a.msgs.filter(x => x.by !== m.id).at(-1), other = Object.entries(a.picks).filter(([id]) => id !== m.id).at(-1);
    const heard = last ? `${num(last.by)} 号：${TALKS[last.m] || ''}` : other ? `${num(other[0])} 号选了${other[1].t ? ` ${num(other[1].t)} 号` : '空刀'}` : '今晚选谁？';
    return { act:'wolf', cls, mk, off:[m.seat, ...m.team.map(num)], say:heard, opts:[...TALKS.map((t, i) => chip('talk', t, false, `data-i="${i}"`)), chip('wolf-none', '空刀', my?.t === '')],
      btns:btn('wolf-sure', my?.sure ? '已确认，点别人可以改' : '确认', 'b1', !my || my.sure) };
  }
  if (ph === 'skill') {
    // 倒下的人都看到同样两个按钮，旁边的人看不出谁有技能
    if (!a?.ask) return wait('等倒下的玩家选择');
    if (a.done) return wait('你选了不发动');
    if (!ui.fire) return { say:a.shoot ? state('hunter', '你可以开枪') : '你没有可以发动的技能', btns:`<div class="two">${btn('fire', '发动技能', 'b1', !a.shoot)}${btn('shoot-no', '不发动', 'b3')}</div>` };
    return { act:'pick', say:k ? `带走 ${k} 号，开枪后不能改` : '开枪带走谁？', btns:`<div class="two">${btn('shoot', '开枪', 'b1', !k)}${btn('fire-back', '返回', 'b3')}</div>` };
  }
  if (ph === 'badge') return a?.mine ? { act:'pick', say:k ? `警徽交给 ${k} 号` : '把警徽交给谁？', btns:`<div class="two">${btn('badge', '移交', 'b1', !k)}${btn('badge-no', '撕掉', 'b3')}</div>` } : wait('等警长处理警徽');
  if (ph === 'sign') return !m.alive ? wait('警长竞选') : a.signed === undefined || a.signed === null ? { say:'要竞选警长吗？', btns:`<div class="two">${btn('sign', '上警', 'b1', false, 'data-yes="1"')}${btn('sign', '不上警', 'b3')}</div>` } : wait(a.signed ? '你上警了' : '你没有上警');
  if (ph === 'quit') return !a?.cand ? wait('等候选人决定退不退水') : a.quit || a.keep ? wait(a.quit ? '你退水了' : '你继续竞选') : { say:'要退水吗？退了不能再投票', btns:`<div class="two">${btn('quit', '继续竞选', 'b1')}${btn('quit', '退水', 'b3', false, 'data-yes="1"')}</div>` };
  if (ph === 'order') return a?.mine ? { say:`从 ${num(d.base)} 号旁边开始，往哪边？`, btns:`<div class="two">${btn('order', '顺时针', 'b1', false, 'data-dir="1"')}${btn('order', '逆时针', 'b1', false, 'data-dir="-1"')}</div>` } : wait('等警长选发言方向');
  if (VOTE.includes(ph)) {
    if (!a?.can) return wait(m.alive ? '这一轮你不投票' : '大家在投票');
    if (a.done) return { cls:a.t ? { [num(a.t)]:'pick' } : {}, say:a.t ? `你投了 ${num(a.t)} 号` : '你弃票了', btns:'' };
    const okay = d.targets.length ? d.targets.map(num) : d.seats.map((s, i) => s.alive ? i + 1 : 0);
    return { act:'pick', off:d.seats.map((_, i) => i + 1).filter(i => !okay.includes(i) || i === m.seat), say:k ? `选了 ${k} 号，确认后不能改` : '点一个座位', btns:btn('vote', '确认投票', 'b1', !k) + btn('vote-no', '弃票', 'b3') };
  }
  if (ui.note) return noteAct();
  if (a?.talk) return { say:ph === 'words' ? '说说你的遗言' : say, btns:btn('done', '我说完了') };
  const mine = d.speakers.indexOf(m.id), ahead = mine - d.spk;
  return { say:mine >= 0 && ahead > 0 ? `前面还有 ${ahead} 个人` : say, btns:m.alive && (SPEECH.includes(ph) || ph === 'free') ? btn('note-on', '记笔记', 'b3') : '' };
}
function midText() {
  const d = data, sp = d.speaker && num(d.speaker);
  if (d.phase in NIGHT) return NIGHT[d.phase];
  if (sp) return d.speaker === d.me?.id ? '轮到你了' : `${sp} 号发言中`;
  return { free:'自由讨论', vote:'投谁出局', pk_vote:'平票再投', run_vote:'选警长', run_pk_vote:'平票再投', sign:'警长竞选', quit:'退水', order:'发言方向', badge:'警徽', skill:'发动技能吗？' }[d.phase] || '';
}
const clock = t => `<time data-clock ${t ? `style="--t:${t}px"` : ''}></time>`;
function playHTML() {
  const d = data, x = playAct(), night = d.phase in NIGHT, mk = { ...(x.mk || {}) }, cls = { ...(x.cls || {}) };
  for (const id in d.me.notes) { const k = num(id), l = MARKS.find(v => v[0] === d.me.notes[id]); if (l && !mk[k]) mk[k] = mark(l[0], l[1], 'guess'); }
  if (ui.pick) cls[ui.pick] = x.picked || 'pick';
  const quiet = d.phase === 'notice';
  return `<div class="hd"><h2 class="disp">${title()}</h2><span class="hb">${histBtn()}<button class="icon-btn" data-w="card">我的身份</button></span></div>
    ${table({ ...box(), cls, mk, act:x.act || '', off:x.off || [], mid:sky(night ? 'moon' : 'sun', 104) + (quiet ? '' : clock() + `<span>${midText()}</span>`) })}
    <div class="act"><p class="say">${x.say || ''}</p>${x.opts ? `<div class="opts">${x.opts.join('')}</div>` : ''}${x.btns || ''}${quiet || VOTE.includes(d.phase) ? tallyHTML() : ''}</div>${ui.card ? cardHTML() : ''}`;
}
function tallyHTML() {
  const t = data.tally; if (!t || data.phase !== 'notice') return '';
  const run = t.kind.startsWith('run');
  return `<div class="ballot">${t.rows.map(r => `<div class="bl ${r.t === t.out ? 'out' : ''}"><b>${num(r.t)}</b><span>${r.by.map(id => `<i class="${!run && id === data.sheriff ? 'x' : ''}">${num(id)}</i>`).join('')}</span><em>${r.w / 2} 票</em></div>`).join('')}${t.quiet.length ? `<div class="bl"><b>弃</b><span>${t.quiet.map(id => `<i>${num(id)}</i>`).join('')}</span><em></em></div>` : ''}</div>`;
}

// ---------- 复盘 ----------
const WIN = { good:'好人获胜', wolves:'狼人获胜', draw:'平局', stopped:'提前结束' };
// 按夜、按天分组。对局中的公开记录没有 picks，夜里只写谁倒下
function logGroups(log, seats) {
  const no = id => seats.indexOf(id) + 1 + ' 号', li = (a, b) => `<li>${a}<span>${b}</span></li>`, groups = [];
  const WHY = { wolf:'被刀', poison:'被毒', double:'同守同救' };
  for (const l of log) {
    if (l.t === 'night' && !l.picks) groups.push([`第 ${l.n} 夜`, [li('倒下', !l.dead ? '还没公布' : l.dead.length ? l.dead.map(no).join('、') : '没有人')]], [`第 ${l.n} 天`, []]);
    else if (l.t === 'night') {
      const rows = [], picks = Object.entries(l.picks);
      if (l.guard) rows.push(li('守卫', l.guard.t ? `守 ${no(l.guard.t)}` : '空守'));
      rows.push(li('狼人', (picks.length ? picks.map(([id, p]) => `${no(id)}→${p.t ? no(p.t) : '空刀'}`).join('，') + '；' : '') + (l.kill ? `刀 ${no(l.kill)}${l.tie ? picks.length ? '（平票随机）' : '（没人投，随机）' : ''}` : '空刀')));
      if (l.seer?.t) rows.push(li('预言家', `查 ${no(l.seer.t)}，${l.seer.wolf ? '狼人' : '好人'}`));
      if (l.witch) rows.push(li('女巫', [l.witch.save && `救 ${no(l.kill)}`, l.witch.poison && `毒 ${no(l.witch.poison)}`].filter(Boolean).join('，') || '没用药'));
      rows.push(li('倒下', l.dead.length ? l.dead.map(x => `${no(x.id)}（${x.why.map(w => WHY[w]).join('、')}）`).join('，') : '没有人'));
      groups.push([`第 ${l.n} 夜`, rows], [`第 ${l.n} 天`, []]);
    } else {
      const g = groups.at(-1)[1], by = a => a.map(no).join('、');
      if (l.t === 'vote') {
        g.push(li({ vote:'放逐投票', pk_vote:'平票再投', run_vote:'警长投票', run_pk_vote:'警长再投' }[l.kind], l.out ? `${no(l.out)}${l.kind.startsWith('run') ? '当选' : '出局'}` : '没有结果'));
        l.rows.forEach(x => g.push(li(`${no(x.t)} ${x.w / 2} 票`, by(x.by)))); if (l.quiet.length) g.push(li('弃票', by(l.quiet)));
      }
      if (l.t === 'sign') g.push(li('上警', l.who.length ? by(l.who) : '没有人'));
      if (l.t === 'quit' && l.who.length) g.push(li('退水', by(l.who)));
      if (l.t === 'sheriff') g.push(li('警长', l.id ? no(l.id) : '没有'));
      if (l.t === 'badge') g.push(li('警徽', l.to ? `交给 ${no(l.to)}` : '撕掉'));
      if (l.t === 'shot') g.push(li('猎人', l.to ? `${no(l.by)}带走 ${no(l.to)}` : '没开枪'));
      if (l.t === 'boom') g.push(li('自爆', no(l.id)));
    }
  }
  return groups.filter(g => g[1].length);
}
const groupHTML = ([t, rows], open) => `<details ${open ? 'open' : ''}><summary>${t}</summary><ul>${rows.join('')}</ul></details>`;
// 历史记录：全场公开的事，最近的在最上面
function historyHTML() {
  const g = logGroups(data.history || [], data.seats.map(s => s?.id)).reverse();
  return `<h2 class="disp">历史记录</h2><div class="rv" data-history>${g.map(x => groupHTML(x, true)).join('') || '<p class="note">还没有记录</p>'}</div>`;
}
const histBtn = () => data.history ? '<button class="icon-btn" data-w="history">历史记录</button>' : '';
// 开着的时候有新的事就跟着变，展开的还展开
function freshHistory() {
  const box = modal.open && $('[data-history]', modal); if (!box) return;
  if (!data?.history) return modal.close();
  const html = historyHTML(); if (html === box.dataset.from) return;
  const was = Object.fromEntries([...box.querySelectorAll('details')].map(x => [x.querySelector('summary').textContent, x.open])), top = modal.scrollTop;
  dialog(html); const now = $('[data-history]', modal); now.dataset.from = html;
  now.querySelectorAll('details').forEach(x => { const k = x.querySelector('summary').textContent; if (k in was) x.open = was[k]; }); modal.scrollTop = top;
}
// 结算大图：手机上写自己赢了还是输了，上帝设备写哪边赢
function resultHTML() {
  const d = data, r = d.review, role = d.me && r.roles[d.me.id], side = x => x === 'wolf' ? 'wolves' : 'good', done = d.winner === 'good' || d.winner === 'wolves';
  const won = done && role ? side(role) === d.winner : null;
  // 四格：上排狼人赢、输，下排好人赢、输。上帝设备用获胜那边的图
  const pic = done ? `<i class="pic" aria-hidden="true" style="background-position:${won === false ? 100 : 0}% ${(role ? side(role) : d.winner) === 'good' ? 100 : 0}%"></i>` : '';
  return `<section class="fin ${won === false ? 'lose' : done ? 'win' : ''}">${pic}<div><h2 class="disp${won === null ? ' side' : ''}">${won === null ? WIN[d.winner] : won ? '你赢了' : '你输了'}</h2>${role ? `<p>${done ? `<span>${WIN[d.winner]}</span>` : ''}<span>你是${ROLE[role]}</span></p>` : ''}</div></section>`;
}
function reviewHTML(r) {
  return `<div class="rv"><div class="who9">${r.seats.map((id, i) => `<div class="w9 ${r.roles[id] === 'wolf' ? 'wolf' : ''} ${id === data?.me?.id ? 'self' : ''}"><b>${i + 1}</b><span data-i18n-skip>${esc(r.names[id])}</span><small>${ROLE[r.roles[id]]}</small></div>`).join('')}</div>
    ${logGroups(r.log, r.seats).map((g, i) => groupHTML(g, !i)).join('')}</div>`;
}
const overHTML = () => `${resultHTML()}${reviewHTML(data.review)}<div class="act">${btn('again', '再来一局')}</div>`;

// ---------- 上帝设备 ----------
function godBox() {
  const el = $('.god'), W = innerWidth, H = innerHeight, m = W > H ? (H >= 600 ? 'pl' : 'hl') : (W >= 640 ? 'pp' : 'hp');
  const px = m[0] === 'p' ? 60 : 40, py = m[0] === 'p' ? 48 : 32;
  let w, h, z;
  if (m === 'pl' || m === 'hl') { w = h = Math.min(H - py, (W - px) * (m === 'pl' ? .62 : .46)); z = w * (m === 'pl' ? .14 : .153); }
  else { w = W - px; h = Math.min(w * (m === 'pp' ? .925 : 1.06), H * (m === 'pp' ? .6 : .48)); z = w * (m === 'pp' ? .13 : .165); }
  return { m, w:Math.round(w), h:Math.round(h), z:Math.round(z), sky:Math.min(w, h) * .3, t:Math.min(w, h) * .11 };
}
const ctl = () => {
  const d = data, talk = SPEECH.includes(d.phase) || d.phase === 'free';
  return `<div class="ctl">${d.paused ? btn('resume', '继续') : btn('pause', '暂停')}${btn('replay', '重播上一句', 'b3', !voiceOn || !d.last_cue)}${btn('extend', '加 30 秒', 'b3', !talk || !d.deadline)}${btn('sound', '声音', 'b3')}</div>`;
};
const wrapGod = (m, cls, html) => `<div class="god ${cls}" data-m="${m}">${html}</div>`;
function godSetHTML(g) {
  const d = data, r = d.rules, n = d.seats.length, seg = (key, list) => `<div class="seg">${list.map(([v, l]) => chip('rule', l, r[key] === v, `data-k="${key}" data-v='${JSON.stringify(v)}'`)).join('')}</div>`;
  const secs = (key, label, by) => `<div class="ln"><span>${label}</span><div class="step"><button data-w="secs" data-k="${key}" data-d="-${by}" ${r[key] <= 10 ? 'disabled' : ''} aria-label="减少">−</button><b>${r[key]} 秒</b><button data-w="secs" data-k="${key}" data-d="${by}" aria-label="增加">+</button></div></div>`;
  return wrapGod(g.m, 'set', `<div class="hd"><h2 class="disp">这局怎么玩</h2><div class="seg"><span class="chip">房间 ${code}</span>${chip('god-leave', '不当上帝了')}</div></div>
    <div class="cfg"><section><div class="ln"><span>人数</span><div class="step"><button data-w="size" data-d="-1" ${n <= 6 ? 'disabled' : ''} aria-label="减少">−</button><b>${n}</b><button data-w="size" data-d="1" ${n >= 16 ? 'disabled' : ''} aria-label="增加">+</button></div></div>
      <div class="boardroles"><div class="br">狼人<div class="step"><button data-w="wolves" data-d="-1" ${r.roles.wolf <= 1 ? 'disabled' : ''} aria-label="减少">−</button><b>${r.roles.wolf}</b><button data-w="wolves" data-d="1" ${r.roles.villager < 1 ? 'disabled' : ''} aria-label="增加">+</button></div></div><div class="br">平民<b>${r.roles.villager}</b></div>
      ${['seer', 'witch', 'hunter', 'guard'].map(k => `<button class="br ${r.roles[k] ? '' : 'none'}" data-w="role" data-k="${k}" aria-pressed="${Boolean(r.roles[k])}">${ROLE[k]}<b>${r.roles[k]}</b></button>`).join('')}</div>
      <div class="ln"><span>座位</span><div class="seg"><span class="chip">${SHAPES[d.layout.shape]}</span>${chip('seats', '调整座位')}</div></div>
      <div class="ln"><span>狼人怎么赢</span>${seg('win', [['side', '屠边'], ['all', '屠城']])}</div><div class="ln"><span>警长</span>${seg('sheriff', [[false, '不要'], [true, '要']])}</div></section>
    <section><div class="ln"><span>白天</span>${seg('talk', [['turns', '轮流发言'], ['free', '自由讨论'], ['both', '先轮流再讨论']])}</div>${secs('night_secs', '夜里每个角色', 5)}${secs('speech_secs', '每人发言', 15)}${secs('vote_secs', '投票', 5)}
      <div class="ln"><span>更多规则</span>${chip('more', '改规则')}</div><div class="ln"><span>主持语音</span>${chip('voice', voiceOn ? '已启用，再听一次' : '启用语音', voiceOn)}</div></section></div>
    ${d.board_error ? `<p class="say">${ERRORS[d.board_error]}</p>` : ''}${btn('open', '让大家准备', 'b1 go', Boolean(d.board_error))}`);
}
function godSeatsHTML(g) {
  const d = data, n = d.seats.length, sd = sidesOf(), f = ui.from, y = Math.round(g.z * 1.38), x = Math.round(g.z * 1.32 + (d.layout.shape === 'long' ? g.w * .09 : 0));
  const one = (k, v, css, cls = '') => `<div class="inner" style="${css}"><div class="step ${cls}"><button data-w="side" data-side="${k}" data-d="-1" ${v <= 0 || n <= 6 ? 'disabled' : ''} aria-label="这边少一个">−</button><b>${v}</b><button data-w="side" data-side="${k}" data-d="1" ${n >= 16 || (sd && v >= CAP[d.layout.shape][k]) ? 'disabled' : ''} aria-label="这边多一个">+</button></div></div>`;
  const cx = 'left:50%;transform:translateX(-50%);', cy = 'top:50%;transform:translateY(-50%);';
  const ed = sd ? one(0, sd[0], cx + `top:${y}px`) + one(1, sd[1], cy + `right:${x}px`, 'v') + (d.layout.shape === 'half' ? '' : one(2, sd[2], cx + `bottom:${y}px`)) + one(3, sd[3], cy + `left:${x}px`, 'v') : one(0, n, cx + `top:${g.h / 2 + g.t * .75}px`);
  return wrapGod(g.m, '', `<div class="tb" style="--tz:${g.t}px;width:${g.w}px;height:${g.h}px">${table({ ...g, cls:f ? { [f]:'pick' } : {}, act:'exchange', mid:`<time style="--t:${g.t * (d.layout.shape === 'long' ? .76 : 1.1)}px">${n} 人</time>` })}${ed}</div>
    <aside><h2 class="disp">座位</h2><div class="boardroles">${Object.entries(SHAPES).map(([k, v]) => chip('shape', v, d.layout.shape === k, `data-k="${k}"`)).join('')}</div><p class="big">${f ? `再点一个座位，和 ${f} 号互换` : '点两个座位，互换位置'}</p>
    <div class="ctl duo">${f && d.seats[f - 1] ? btn('unseat', `请 ${f} 号离座`, 'b3') : btn('auto', '自动排', 'b3', !d.layout.sides)}${btn('seats-done', '排好了')}</div></aside>`);
}
function godHTML() {
  const d = data, g = godBox();
  if (d.phase === 'lobby') {
    if (view === 'seats') return godSeatsHTML(g);
    if (!d.open) return godSetHTML(g);
    const cls = {}, sat = d.seats.filter(Boolean).length; d.seats.forEach((s, i) => { if (s?.ready) cls[i + 1] = 'ready'; });
    return wrapGod(g.m, '', `${table({ ...g, cls, mid:`<time style="--t:${g.t * 1.2}px">${d.seats.filter(s => s?.ready).length} / ${d.seats.length}</time><span>准备好了</span>` })}
      <aside><h2 class="disp">${sat < d.seats.length ? `还差 ${d.seats.length - sat} 人` : '等大家准备'}</h2><p class="big">房间 ${code}</p><p class="big soft">所有人准备好就发身份</p>${voiceOn ? '' : btn('voice', '启用语音')}<div class="ctl duo">${btn('seats', '调整座位', 'b3')}${btn('close-ready', '改规则', 'b3')}</div></aside>`);
  }
  if (d.phase === 'over') return wrapGod(g.m, 'set', `${resultHTML()}${reviewHTML(d.review)}${btn('again', '再来一局', 'b1 go')}`);
  const night = d.phase in NIGHT, sp = d.speaker && num(d.speaker), quiet = d.phase === 'notice';
  const h = night ? title() : sp ? (d.phase === 'words' ? `${sp} 号遗言` : `${sp} 号发言`) : quiet && d.tally ? '投票结果' : midText() || (d.phase === 'reveal' ? '看身份' : title());
  const line = night ? (d.phase === 'dusk' ? '' : { guard:'守卫请行动', wolves:'狼人请行动', seer:'预言家请行动', witch:'女巫请行动', hunter:'猎人请确认状态' }[d.phase]) : d.phase === 'reveal' ? `${d.seen} / ${d.seats.length} 人看好了` : d.phase === 'skill' ? `请 ${nums(d.news.n)}在手机上选择` : newsText(d.news);
  const cls = {}; if (d.phase === 'skill') d.news.n.forEach(n => { cls[n] = 'talk'; }); if (quiet && ['exile', 'boom', 'sheriff'].includes(d.news?.k)) cls[d.news.n[0]] = 'talk';
  return wrapGod(g.m, '', `${table({ ...g, cls, mid:sky(night || d.phase === 'reveal' ? 'moon' : 'sun', g.sky, quiet || d.phase === 'reveal') + (quiet || d.phase === 'reveal' ? '' : clock(g.t)) })}
    <aside><div class="hd"><h2 class="disp">${h}</h2>${d.phase === 'reveal' ? '' : histBtn()}</div><p class="big">${line}</p>${night ? '<p class="big soft">所有人低头看手机</p>' : ''}${d.speakers.length > 1 ? `<div class="order">${d.speakers.map((id, i) => `<i class="${i < d.spk ? 'done' : i === d.spk ? 'now' : ''}">${num(id)}</i>`).join('')}</div>` : ''}${tallyHTML()}${ctl()}</aside>`);
}

// ---------- 提示条 ----------
function barHTML() {
  const d = data; if (screen !== 'room' || !d) return '';
  if (lost) return '<div class="bar">连接断了，正在重试</div>';
  if (isGod && voiceError) return `<div class="bar">主持语音没播出来${btn('resume', '再播一次')}</div>`;
  if (d.ask) {
    const k = d.ask.kind, may = k === 'god' ? isGod || d.phase === 'lobby' || d.me?.alive : d.me?.alive;
    const t = k === 'god' ? '有一台新设备想当上帝' : k === 'end' ? '上帝设备想提前结束这一局' : `${num(d.ask.by)} 号想暂停一下`;
    return `<div class="bar">${t}${d.phase === 'lobby' || d.phase === 'over' ? '' : `，${d.ask.yes} / ${d.ask.need} 人同意`}${may && !d.ask.mine ? `<div class="two">${btn('agree', '同意')}${btn('refuse', '不同意', 'b3')}</div>` : ''}</div>`;
  }
  if (d.paused) {
    if (isGod) return voiceOn && d.paused.why !== 'offline' && d.paused.why !== 'voice' ? '' : `<div class="bar">${d.paused.why === 'offline' ? '刚才断线，游戏停在这里' : '点一下，继续主持'}${btn('resume', '继续主持')}</div>`;
    return `<div class="bar">${d.god.online ? '游戏暂停了' : '上帝设备掉线，游戏先停在这里'}</div>`;
  }
  return isGod && !voiceOn && d.phase !== 'lobby' && d.phase !== 'over' ? `<div class="bar">点一下，继续主持${btn('resume', '继续主持')}</div>` : '';
}

// ---------- 画面 ----------
function render() {
  if (held) { dirty = true; return; }   // 手指还按着，等松开再换画面，免得点空
  dirty = false;
  const d = data, night = screen === 'room' && d && (d.phase in NIGHT || d.phase === 'reveal');
  document.body.classList.toggle('dark', Boolean(night));
  let html = '';
  if (screen === 'load') html = '';
  else if (screen === 'enter') html = enterHTML();
  else if (screen === 'waiting') html = `<div class="mode"><h2 class="disp">等对方同意</h2><p class="note">原来的上帝设备点同意，或者过半玩家同意</p>${btn('claim-stop', '不等了', 'b3')}</div>`;
  else if (screen === 'stopped') html = `<div class="mode"><p class="note">${ERRORS[stop.why]}</p>${btn('reload', '在这台设备继续')}</div>`;
  else if (isGod) html = godHTML();
  else if (!d.me?.seat) html = enterHTML();
  else if (d.phase === 'lobby') html = lobbyHTML();
  else if (d.phase === 'reveal') html = revealHTML();
  else if (d.phase === 'over') html = overHTML();
  else html = playHTML();
  const full = html + '\u0000' + barHTML();
  if (full !== shownHTML) {
    shownHTML = full;
    const g = $('.god'), top = g?.scrollTop || 0, open = [...page.querySelectorAll('.rv details')].map(x => x.open);
    page.innerHTML = html; over.innerHTML = barHTML();
    if ($('.god')) $('.god').scrollTop = top;
    const now = page.querySelectorAll('.rv details'); if (now.length === open.length) now.forEach((x, i) => { x.open = open[i]; });
  }
  freshHistory();
  tick();
}
function dialog(html) { modal.innerHTML = html + btn('close', '关闭', 'b3'); if (!modal.open) modal.showModal(); }
function boardText() {
  const r = data.rules, yes = (v, a, b) => v ? a : b;
  return `<p>${Object.entries(r.roles).filter(x => x[1]).map(([k, n]) => `${ROLE[k]} ${n}`).join('，')}</p><p>${yes(r.win === 'side', '屠边：平民或神职全部出局，狼人赢', '屠城：好人全部出局，狼人赢')}</p><p>${yes(r.sheriff, '有警长，警长一票算 1.5 票', '没有警长')}</p>
    <p>夜里每个角色 ${r.night_secs} 秒，发言 ${r.speech_secs} 秒，投票 ${r.vote_secs} 秒</p><p>${{ first:'女巫只有第一夜能救自己', always:'女巫每晚都能救自己', never:'女巫不能救自己' }[r.self_save]}</p><p>${yes(r.double_dies, '同一晚又守又救，还是会倒下', '同一晚又守又救，能活下来')}</p>`;
}
function moreDialog() {
  const r = data.rules, row = (label, key, list) => `<div class="ln"><span>${label}</span><div class="seg">${list.map(([v, l]) => chip('rule', l, r[key] === v, `data-k="${key}" data-v='${JSON.stringify(v)}'`)).join('')}</div></div>`, yn = [[true, '能'], [false, '不能']];
  dialog(`<h2 class="disp">更多规则</h2>${row('女巫自救', 'self_save', [['first', '首夜'], ['always', '每晚'], ['never', '不能']])}${row('一晚两瓶药', 'two_potions', yn)}${row('解药用完看刀口', 'see_after', yn)}${row('同守同救', 'double_dies', [[true, '倒下'], [false, '活着']])}
    ${row('守卫守自己', 'guard_self', yn)}${row('守卫连着守', 'guard_repeat', yn)}${row('投票出局遗言', 'words_exile', [[true, '有'], [false, '没有']])}${row('夜里出局遗言', 'words_night', [['none', '没有'], ['first', '首夜'], ['all', '每晚']])}`);
}
function soundDialog() {
  const v = Voice.volume(), row = (k, l) => `<div class="ln"><span>${l}</span><input type="range" min="0" max="1" step=".05" value="${v[k]}" data-vol="${k}" aria-label="${l}"></div>`;
  dialog(`<h2 class="disp">声音</h2>${row('voice', '主持')}${row('music', '夜晚音乐')}${row('fx', '音效')}${btn('ask_end', '提前结束这一局', 'b3')}`);
}
function rulesDialog() {
  dialog(`<h2 class="disp">狼人杀</h2><p>狼人每晚选一个人出局，好人白天投票找狼人。多一台设备放桌上当上帝，声音和倒计时都由它来。</p>${data?.rules ? boardText() : ''}
    ${data?.me?.alive && !isGod && !['lobby', 'over', 'reveal'].includes(data.phase) ? btn('ask_pause', '申请暂停', 'b3') : ''}${data?.phase === 'lobby' && data.me ? btn('leave', '离开座位', 'b3') : ''}`);
}

// ---------- 进出 ----------
async function play() {
  const out = await api('join', mock ? { name:store.get('ldc_name' + PS) || '玩家' } : {});
  if (!out.ok) { screen = 'enter'; notify(out.error); return render(); }
  accept(out); poll();
}
async function claim(first) {
  if (first) { claimKey = hex(); await Voice.enable().catch(() => {}); }
  const out = await api('god_claim', { key:claimKey });
  if (out.ok) { isGod = true; godKey = claimKey; store.set(GOD, godKey); data = null; view = 'set'; accept(out); return poll(); }
  if (out.error === 'god_waiting' || (['network', 'server'].includes(out.error) && screen === 'waiting')) {
    if (first || screen === 'waiting') { screen = 'waiting'; render(); timer = setTimeout(() => { if (screen === 'waiting') claim(false); }, 1500); }
    return;
  }
  screen = 'enter'; render(); notify(out.error);
}
async function setRules(rules) { await command('rules', { rules }); if (modal.open && modal.querySelector('[data-w=rule]')) moreDialog(); }
const roleRules = (k, v) => { const r = data.rules.roles, d = v - r[k]; return { roles:{ [k]:v, villager:Math.max(0, r.villager - d) } }; };

async function act(name, b) {
  const D = b.dataset, seat = Number(D.seat), d = data;
  switch (name) {
    case 'play': return play();
    case 'claim': return claim(true);
    case 'claim-stop': clearTimeout(timer); screen = 'enter'; return render();
    case 'reload': return location.reload();
    case 'rules': return rulesDialog();
    case 'board': return dialog(`<h2 class="disp">${d.seats.length} 人局</h2>${boardText()}`);
    case 'close': return modal.close();
    case 'last': { const out = await api('review'); if (out.last) dialog(`<h2 class="disp">${WIN[out.last.winner]}</h2>${reviewHTML(out.last)}`); return; }
    // 开局前
    case 'sit': return at(seat) === d.me.id ? null : command('sit', { seat });
    case 'swap_yes': case 'swap_no': return command(name, { t:D.id });
    case 'leave': modal.close(); { const out = await api('leave'); if (out.ok) location.href = $('#wolf-back').href; else notify(out.error); } return;
    case 'flip': ui.shown = !ui.shown; ui.known = true; return render();
    // 身份牌
    case 'history': dialog(historyHTML()); $('[data-history]', modal).dataset.from = historyHTML(); return;
    case 'card': ui.card = true; ui.shown = false; ui.boom = false; return render();
    case 'show': ui.shown = true; return render();
    case 'shut': ui.card = ui.shown = ui.boom = false; return render();
    case 'boom': if (!ui.boom) { ui.boom = true; return render(); } return command('boom');
    // 选人
    case 'pick': ui.pick = ui.pick === seat ? null : seat; if (ui.opt === 1 && ['guard', 'seer'].includes(d.phase) && d.me.act) ui.opt = 0; render(); return draft();
    case 'opt': ui.opt = Number(D.i); if (d.me.act && ui.opt === 1 && ['guard', 'seer'].includes(d.phase)) ui.pick = null; render(); return draft();
    case 'note-on': ui.note = true; return render();
    case 'note': { const out = await command('note', { t:at(ui.pick), mark:MARKS[ui.opt][0] }); if (out?.ok) { ui.pick = ui.opt = null; ui.note = false; render(); } return; }
    case 'guard': case 'seer': return command('act', { t:ui.opt === 1 ? '' : at(ui.pick) });
    case 'wolf': return command('act', { t:at(seat) });
    case 'wolf-none': return command('act', { t:'' });
    case 'wolf-sure': return command('act', { t:d.me.act.picks[d.me.id].t, sure:true });
    case 'talk': return command('act', { m:Number(D.i) });
    case 'witch-save': ui.save = !ui.save; if (ui.opt === 'none' || (ui.save && !d.rules.two_potions)) { ui.opt = null; ui.pick = null; } render(); return draft();
    case 'witch-poison': ui.opt = ui.opt === 'poison' ? null : 'poison'; ui.pick = null; if (ui.opt && !d.rules.two_potions) ui.save = false; render(); return draft();
    case 'witch-none': ui.opt = 'none'; ui.save = false; ui.pick = null; render(); return draft();
    case 'witch': return command('act', { save:ui.save, t:ui.opt === 'poison' ? at(ui.pick) : null });
    case 'shoot': case 'badge': return command(name, { t:at(ui.pick) });
    case 'fire': ui.fire = true; ui.pick = null; return render();
    case 'fire-back': ui.fire = false; ui.pick = null; render(); return draft();
    case 'shoot-no': return command('shoot', { t:null });
    case 'badge-no': return command('badge', { t:null });
    case 'vote': return command('vote', { t:at(ui.pick) });
    case 'vote-no': return command('vote', { t:'' });
    case 'sign': case 'quit': return command(name, { yes:Boolean(D.yes) });
    case 'order': return command('order', { dir:Number(D.dir) });
    // 上帝设备
    case 'size': return command('size', { n:d.seats.length + Number(D.d) });
    case 'wolves': return setRules(roleRules('wolf', d.rules.roles.wolf + Number(D.d)));
    case 'role': { const v = d.rules.roles[D.k] ? 0 : 1; return v && !d.rules.roles.villager ? notify('board_count') : setRules(roleRules(D.k, v)); }
    case 'rule': return setRules({ [D.k]:JSON.parse(D.v) });
    case 'secs': return setRules({ [D.k]:Math.max(10, d.rules[D.k] + Number(D.d)) });
    case 'more': return moreDialog();
    case 'voice': return startVoice(true).then(render);
    case 'open': if (!voiceOn || !d.god.voice) { if (!(await startVoice(true))) return; } return command('open');
    case 'close-ready': return command('shut');
    case 'seats': view = 'seats'; ui.from = null; return render();
    case 'seats-done': view = 'set'; return render();
    case 'shape': return command('layout', { shape:D.k, sides:null });
    case 'auto': return command('layout', { shape:d.layout.shape, sides:null });
    case 'side': {
      const sd = sidesOf(); if (!sd) return command('size', { n:d.seats.length + Number(D.d) });
      const next = [...sd]; next[Number(D.side)] += Number(D.d); return command('layout', { shape:d.layout.shape, sides:next });
    }
    case 'exchange': if (!ui.from) { ui.from = seat; return render(); } { const a = ui.from; ui.from = null; return a === seat ? render() : command('exchange', { a, b:seat }); }
    case 'unseat': { const a = ui.from; ui.from = null; return command('unseat', { a }); }
    case 'god-leave': { const out = await api('leave'); if (out.ok) { store.set(GOD, null); Voice.music(false); location.reload(); } return; }
    case 'resume': return resume();
    case 'replay': { const c = d.last_cue; if (c) Voice.say(c.k, c.n).catch(() => { voiceError = true; render(); }); return; }
    case 'sound': return soundDialog();
    case 'ask_end': case 'ask_pause': modal.close(); return command(name);
    case 'x': return;
    default: return command(name);   // ready、unready、seen、done、pause、extend、again、agree、refuse、swap_cancel
  }
}
document.addEventListener('click', e => { const b = e.target.closest('[data-w]'); if (b && !b.disabled) act(b.dataset.w, b); });
modal.addEventListener('input', e => { if (e.target.dataset.vol) Voice.setVolume(e.target.dataset.vol, Number(e.target.value)); });
const release = () => { held = false; if (dirty) setTimeout(() => { if (!held) render(); }, 0); };
document.addEventListener('pointerdown', e => { held = Boolean(e.target.closest('button')); });
document.addEventListener('pointerup', release); document.addEventListener('pointercancel', release);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if (ui.card && !isGod) { ui.card = false; render(); } if (data?.phase === 'reveal' && ui.shown) { ui.shown = false; render(); } return; }
  if (isGod && voiceOn) { awake(); if (!Voice.ready()) Voice.enable().catch(() => { voiceError = true; render(); }); }
  if (screen === 'room') poll();
});
addEventListener('resize', () => { shownHTML = ''; if (screen !== 'load') render(); });
setInterval(tick, 250);

(async () => {
  const back = new URL('index.html', location.href);
  if (code) back.searchParams.set('r', code);
  if (mock) { back.searchParams.set('mock', '1'); if (url.searchParams.get('p')) back.searchParams.set('p', url.searchParams.get('p')); }
  $('#wolf-back').href = back.href;
  if (!code) return location.replace(back.href);
  let member = false;
  if (mock) {
    const key = 'ldc_wolf_token_' + code + PS; token = store.get(key);
    member = Boolean(token); if (!token) store.set(key, token = hex());
  } else {
    const me = await Account.load();
    if (!me.ok) return Account.requireLogin();
    const out = await api('lobby');
    if (!out.ok) { screen = 'enter'; render(); return notify(out.error); }
    member = out.member;
  }
  if (godKey) {
    isGod = true;
    const out = await api('god_hello');
    if (out.ok) { heardUp = 0; accept(out); return poll(); }
    isGod = false; godKey = null; if (out.error === 'god_gone') store.set(GOD, null);
  }
  if (member) return play();
  screen = 'enter'; render();
})();
})();
