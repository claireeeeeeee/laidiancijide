// 来点刺激的 · 桌面通知：开启 / 关闭本机通知，给房间里的人发邀请
// iPhone 要先「添加到主屏幕」并从桌面打开，才能开通知（iOS 16.4+）。
(() => {
'use strict';
const cfg = window.LDC_CONFIG || {};
const FN = (cfg.supabaseUrl || '') + '/functions/v1/ldc-push';
const HEAD = { 'Content-Type': 'application/json', apikey: cfg.supabaseAnonKey, Authorization: 'Bearer ' + cfg.supabaseAnonKey };
const token = () => { try { return localStorage.getItem('ldc_site_session'); } catch (e) { return null; } };
const ios = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const capable = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const mock = /[?&]mock=1/.test(location.search);

// 菜单里要不要显示「消息通知」：能用，或者是还没加到桌面的 iPhone（点了提示去添加）
const visible = () => !mock && !!cfg.supabaseUrl && (capable() || (ios && !standalone()));

async function call(method, body) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 10000);
  try {
    const res = await fetch(FN, { method, headers: HEAD, body: body ? JSON.stringify(body) : undefined, signal: ctl.signal });
    return await res.json();
  } catch (e) { return { ok: false, error: 'network' }; } finally { clearTimeout(t); }
}
async function rpc(action, args) {
  try {
    const res = await fetch(cfg.supabaseUrl + '/rest/v1/rpc/ldc_push', { method: 'POST', headers: HEAD,
      body: JSON.stringify({ p_token: token(), p_action: action, p_args: args }) });
    return await res.json();
  } catch (e) { return { ok: false, error: 'network' }; }
}
const reg = () => navigator.serviceWorker.register('sw.js');
function keyBytes(b64) {
  const s = atob((b64 + '='.repeat((4 - b64.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(s, c => c.charCodeAt(0));
}
const subArgs = sub => { const j = sub.toJSON(); return { endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth }; };

// 本机现在是否开着
async function status() {
  if (!capable() || mock || Notification.permission !== 'granted' || !token()) return false;
  try {
    const sub = await (await reg()).pushManager.getSubscription();
    if (!sub) return false;
    const r = await rpc('subscribe', subArgs(sub)); // 顺便刷新一下，换账号时也跟着换
    return !!(r && r.ok);
  } catch (e) { return false; }
}
async function enable() {
  if (ios && !standalone()) return { ok: false, error: 'home' };
  if (!capable()) return { ok: false, error: 'unsupported' };
  if (!token()) return { ok: false, error: 'account_required' };
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return { ok: false, error: 'denied' };
  const k = await call('GET');
  if (!k || !k.publicKey) return { ok: false, error: 'server' };
  try {
    const r = await reg();
    await navigator.serviceWorker.ready;
    let sub = await r.pushManager.getSubscription();
    if (!sub) sub = await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(k.publicKey) });
    return await rpc('subscribe', subArgs(sub));
  } catch (e) { return { ok: false, error: 'server' }; }
}
async function disable() {
  try {
    const sub = await (await reg()).pushManager.getSubscription();
    if (sub) { await rpc('unsubscribe', subArgs(sub)); await sub.unsubscribe(); }
  } catch (e) {}
  return { ok: true };
}
// 通知房间里没在线的其他人
const invite = (code, game) => call('POST', { token: token(), code, game: game || null });

window.LdcPush = { visible, status, enable, disable, invite };
})();
