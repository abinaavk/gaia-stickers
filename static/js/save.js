import {get,put,del} from './db.js';
import {flush} from './sync.js';
import {$,toast,session} from './common.js';
let sid;
try{sid=sessionStorage.getItem('gaia-session');if(!sid){sid=crypto.randomUUID();sessionStorage.setItem('gaia-session',sid);}}catch{sid='local';}
export const guestKey='guest:'+sid;
export class Store{
  constructor(snapshot,load){this.snapshot=snapshot;this.load=load;this.id=crypto.randomUUID();this.cloud=false;this.ss={user:null};this.timer=null;this.busy=Promise.resolve();}
  async init(){
    this.ss=await session;
    const pid=new URLSearchParams(location.search).get('project');
    const local=await get(guestKey);
    if(pid&&this.ss.user){
      try{
        const draft=await get('draft:'+this.ss.user.id+':'+pid);
        const r=await fetch('/api/projects/'+encodeURIComponent(pid),{cache:'no-store'});
        if(!r.ok)throw Error('Could not open this cloud project.');
        const p=await r.json();this.id=p.id;this.cloud=true;
        await put('remote:'+p.id,{rev:p.rev,uid:this.ss.user.id});
        const q=await get('pending:'+p.id);
        await this.load(q?.uid===this.ss.user.id?draft||p:p);this.banner();
      }catch(e){toast(e.message);if(local)await this.load(local);}
    }else if(local){
      await this.load(local);
      if(this.ss.user){$('#import-dialog').showModal();this.banner();}
    }else this.cloud=!!this.ss.user;
    this.banner();
    $('#import-later').onclick=()=>{$('#import-dialog').close();this.banner();};
    $('#import-guest').onclick=async()=>{this.cloud=true;this.id=crypto.randomUUID();this.banner();$('#import-dialog').close();await this.save();await del(guestKey);};
    $('#conflict-local').onclick=()=>$('#conflict-dialog').close();
    $('#conflict-cloud').onclick=()=>this.reopen().catch(e=>toast(e.message));
    window.addEventListener('online',()=>this.sync());
    document.addEventListener('visibilitychange',()=>{if(document.hidden)this.save();});
    navigator.serviceWorker?.addEventListener('message',e=>{if(e.data?.type==='synced')this.status();});
    await this.sync();
  }
  banner(){
    const el=$('#guest-banner');
    if(!this.ss.user)return;
    if(this.cloud){el.hidden=true;return;}
    el.hidden=false;el.replaceChildren(document.createTextNode('This project is saved only on this device. '));
    const b=document.createElement('button');b.className='quiet';b.textContent='Import to my account ↗';b.onclick=()=>$('#import-dialog').showModal();el.append(b);
  }
  schedule(){clearTimeout(this.timer);$('#save-state').textContent='Saving…';this.timer=setTimeout(()=>this.save(),750);}
  async save(){
    clearTimeout(this.timer);
    const p=this.snapshot();
    this.busy=this.busy.catch(()=>{}).then(async()=>{
      if(this.cloud&&this.ss.user){
        const meta=await get('remote:'+this.id);
        const q={...p,id:this.id,uid:this.ss.user.id,rev:meta?.rev??null,stamp:crypto.randomUUID()};
        // A conflict needs explicit recovery, never silently overwrite another tab.
        const old=await get('pending:'+this.id);if(old?.blocked){q.blocked=old.blocked;q.conflict=old.conflict;}
        await put('draft:'+this.ss.user.id+':'+this.id,q);await put('pending:'+this.id,q);
        const reg=await navigator.serviceWorker?.getRegistration();reg?.sync?.register('gaia-save').catch(()=>{});
        await this.sync();
      }else{await put(guestKey,p);$('#save-state').textContent='Saved on this device';}
    }).catch(e=>{toast('Local save failed: '+e.message);$('#save-state').textContent='Save failed · export a project backup';});
    return this.busy;
  }
  async sync(){try{await flush();}catch{}await this.status();}
  async status(){if(!this.cloud)return;const q=await get('pending:'+this.id);$('#save-state').textContent=q?.blocked?'Save needs attention':q?'Offline · save queued':'Saved to your account';if(q?.blocked)toast(q.blocked+' Your local draft is safe.');if(q?.conflict&&this.warned!==this.id){this.warned=this.id;$('#conflict-dialog').showModal();}}
  async reopen(){
    const p=this.snapshot(),blob=new Blob([JSON.stringify(p,null,2)],{type:'application/json'});
    const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='gaia-local-draft-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
    const r=await fetch('/api/projects/'+this.id,{cache:'no-store'});if(!r.ok)throw Error('Reconnect to reopen the cloud version. Your backup is downloaded.');
    const doc=await r.json();await del('pending:'+this.id);await put('remote:'+this.id,{uid:this.ss.user.id,rev:doc.rev});await put('draft:'+this.ss.user.id+':'+this.id,doc);await this.load(doc);this.warned=null;$('#conflict-dialog').close();await this.status();
  }
  async fresh(){await this.save();this.id=crypto.randomUUID();this.cloud=!!this.ss.user;this.banner();history.replaceState({},'', '/');}
}
