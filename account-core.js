(() => {
'use strict';
const key='ldc_site_session';
const cfg=window.LDC_CONFIG || {};
const read=()=>localStorage.getItem(key);
const state={user:null,avatar:''};
function save(token) {
  if (token) localStorage.setItem(key,token);
  else localStorage.removeItem(key);
}
async function rpc(name,args) {
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),8000);
  try {
    const res=await fetch(cfg.supabaseUrl+'/rest/v1/rpc/'+name,{
      method:'POST',headers:{'Content-Type':'application/json',apikey:cfg.supabaseAnonKey,Authorization:'Bearer '+cfg.supabaseAnonKey},
      body:JSON.stringify(args),signal:controller.signal
    });
    if (!res.ok) return {ok:false,error:res.status===404?'not_installed':'server'};
    return await res.json();
  } catch { return {ok:false,error:'network'}; }
  finally { clearTimeout(timeout); }
}
async function account(action,args={}) {
  const requestedToken=read();
  const out=await rpc('ldc_account',{p_action:action,p_token:requestedToken,p_args:args});
  if (!out.token && requestedToken!==read()) return {ok:false,error:'account_changed'};
  if (out.ok && out.user) state.user=out.user;
  if (out.ok && out.token) save(out.token);
  if ((out.ok && action==='logout') || out.error==='account_required') { save(null); state.user=null; state.avatar=''; }
  return out;
}
function pageURL(redirect=false) {
  const target=new URL('account.html',location.href);
  target.searchParams.set('return',(location.pathname.split('/').pop() || 'index.html')+location.search);
  if (redirect) target.searchParams.set('entry','1');
  return target;
}
function requireLogin() { location.replace(pageURL(true)); }
async function load() {
  if (!read()) return {ok:false,error:'account_required'};
  const [out]=await Promise.all([account('me'),loadAvatar()]);
  return out;
}
// 头像：跟着账号走。'e:🐱' 是图案，data:image 是照片，没有就用名字第一个字
const AV_PIC=/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const AV_EMO=['🐱','🐶','🦊','🐼','🐰','🐻','🐯','🐸','🐧','🦄','🐙','🦖','🍓','🍑','🥑','🍩','🌈','🔥','⚡','🌙','⭐','🍀','🎲','👻'];
const escHTML=v=>String(v ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function avatarHTML(value,name,cls='',tag='i',attrs='') {
  const a=value || '';
  if (AV_PIC.test(a)) return `<${tag} class="${cls} av-pic" style="background-image:url('${a}')"${attrs}></${tag}>`;
  const emo=a.startsWith('e:') && AV_EMO.includes(a.slice(2));
  return `<${tag} class="${cls}${emo?' av-emo':''}"${attrs}>${escHTML(emo?a.slice(2):[...(name || '')][0] || '?')}</${tag}>`;
}
const avatar=(action,args={})=>rpc('ldc_account_avatar',{p_token:read(),p_action:action,p_args:args});
// 自己的头像；拿不到就先用名字第一个字，不影响登录
async function loadAvatar() {
  const requestedToken=read();
  const out=await avatar('me');
  if (requestedToken===read() && out && out.ok) state.avatar=out.avatar || '';
  return state.avatar;
}
function scoped(kind,code,action,args={}) {
  const requestedToken=read();
  return rpc('ldc_account_'+kind,{p_token:requestedToken,p_code:code,p_action:action,p_args:args}).then(out=>{
    if (requestedToken!==read()) return {ok:false,error:'account_changed'};
    if (out.error==='account_required') { save(null); state.user=null; requireLogin(); }
    return out;
  });
}
const admin=(key,action,args={})=>rpc('ldc_account_admin',{p_key:key,p_action:action,p_args:args});
async function question(action,args={}) {
  const requestedToken=read();
  const out=await rpc('ldc_question_submit',{p_token:requestedToken,p_action:action,p_args:args});
  if (requestedToken!==read()) return {ok:false,error:'account_changed'};
  if (out.error==='account_required') { save(null); state.user=null; }
  return out;
}
const review=(key,action,id=null)=>rpc('ldc_question_review',{p_key:key,p_action:action,p_id:id});
window.addEventListener('storage',event=>{
  if (event.key===key && state.user && !document.querySelector('#account-page')) location.reload();
});
window.LdcAccount={state,account,load,requireLogin,pageURL,scoped,admin,question,review,avatar,loadAvatar,avatarHTML,AV_EMO};
})();
