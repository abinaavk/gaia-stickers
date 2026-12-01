export const $=s=>document.querySelector(s);
export function toast(msg){const el=$('#toast');el.textContent=msg;el.classList.add('show');clearTimeout(toast.t);toast.t=setTimeout(()=>el.classList.remove('show'),5500);}
export const session=fetch('/api/session',{cache:'no-store'}).then(r=>r.json()).catch(()=>({user:null,csrf:null}));
export async function api(path,opts={}){
  const ss=await fetch('/api/session',{cache:'no-store'}).then(r=>r.json());
  const res=await fetch('/api'+path,{...opts,headers:{'Content-Type':'application/json','X-CSRFToken':ss.csrf,...opts.headers}});
  if(res.status===204)return null;
  const val=await res.json();if(!res.ok)throw Error(val.error||'Could not complete that request.');return val;
}
try{const mode=localStorage.getItem('gaia-theme');if(mode)document.documentElement.dataset.theme=mode;}catch{}
$('#theme')?.addEventListener('click',()=>{const dark=document.documentElement.dataset.theme==='dark'||(!document.documentElement.dataset.theme&&matchMedia('(prefers-color-scheme:dark)').matches);document.documentElement.dataset.theme=dark?'light':'dark';try{localStorage.setItem('gaia-theme',dark?'light':'dark');}catch{}});
for(const a of document.querySelectorAll('.topbar nav a'))if(a.pathname===location.pathname)a.classList.add('current');
session.then(ss=>{if(ss.user){$('#account').textContent='My account';$('#account').href='/gallery';$('#logout').hidden=false;}});
$('#logout')?.addEventListener('click',async()=>{try{const ss=await fetch('/api/session',{cache:'no-store'}).then(r=>r.json());const r=await fetch('/auth/logout',{method:'POST',headers:{'X-CSRFToken':ss.csrf}});if(!r.ok)throw Error('Logout failed');location.href='/';}catch{toast('Reconnect to log out.');}});
let install;
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();install=e;$('#install').hidden=false;});
$('#install')?.addEventListener('click',async()=>{if(!install)return;await install.prompt();install=null;$('#install').hidden=true;});
if('serviceWorker' in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('/sw.js',{type:'module'}).catch(()=>toast('Offline mode could not be enabled on this browser.')));
