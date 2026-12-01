import {get,put,del,entries} from './db.js';
// Same lock in the page and worker prevents a background save racing a foreground save.
export async function flush(){
  const run=async()=>{
    const res=await fetch('/api/session',{cache:'no-store'});if(!res.ok)throw Error('Session unavailable');
    const ss=await res.json();if(!ss.user)return;
    for(const [key,q] of await entries()){
      if(!String(key).startsWith('pending:')||q.uid!==ss.user.id||q.blocked)continue;
      const meta=await get('remote:'+q.id);
      const rev=meta?.rev??q.rev;
      let r=await fetch(rev?'/api/projects/'+q.id:'/api/projects',{
        method:rev?'PUT':'POST',headers:{'Content-Type':'application/json','X-CSRFToken':ss.csrf},
        body:JSON.stringify({id:q.id,name:q.name,data:q.data,thumb:q.thumb,rev})});
      let val=await r.json();
      // A repeated create confirms the ID first, then saves the newest queued draft.
      if(!rev&&r.status===200){
        r=await fetch('/api/projects/'+q.id,{method:'PUT',headers:{'Content-Type':'application/json','X-CSRFToken':ss.csrf},body:JSON.stringify({name:q.name,data:q.data,thumb:q.thumb,rev:val.rev})});
        val=await r.json();
      }
      if(!r.ok){
        if(r.status===401||r.status===429||r.status>=500)throw Error(val.error||'Cloud unavailable');
        q.blocked=val.error||'Save failed';q.conflict=!!val.conflict;await put(key,q);continue;
      }
      await put('remote:'+q.id,{rev:val.rev,uid:q.uid});
      const next=await get(key);
      if(next?.stamp===q.stamp)await del(key);
    }
  };
  if(globalThis.navigator?.locks)return navigator.locks.request('gaia-cloud-save',run);
  return run();
}
