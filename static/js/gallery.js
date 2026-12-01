import {$,api,session,toast} from './common.js';
const box=$('#gallery');
const ss=await session;
if(!ss.user){box.innerHTML='<div class="gallery-empty"><span>❧</span><h2>A home for your little creations.</h2><p>Log in to save stickers across devices.<br>The studio is always open to guests.</p><a class="primary" href="/auth/login">Log in to save ↗</a></div>';}else await render();
async function render(){try{
  const {projects}=await api('/projects');box.replaceChildren();
  if(!projects.length){box.innerHTML='<div class="gallery-empty"><span>✿</span><h2>Your collection starts here.</h2><p>A photo, a doodle, a few words. What will you make?</p><a class="primary" href="/">Make your first sticker +</a></div>';return;}
  for(const p of projects){
    const card=document.createElement('article');card.className='gallery-card';
    const a=document.createElement('a');a.href='/?project='+p.id;
    const img=document.createElement('img');img.src=p.thumb||'/static/icons/icon-192.png';img.alt='';img.loading='lazy';a.append(img);
    const h=document.createElement('h2');h.textContent=p.name;a.append(h);card.append(a);
    const actions=document.createElement('div');actions.className='card-actions';
    for(const [txt,fn] of [['Rename',()=>rename(p)],['Duplicate',async()=>{await api('/projects/'+p.id+'/duplicate',{method:'POST'});await render();}],['Delete',async()=>{if(!confirm('Delete “'+p.name+'”? This cannot be undone.'))return;await api('/projects/'+p.id,{method:'DELETE'});await render();}]]){
      const b=document.createElement('button');b.className='quiet';b.textContent=txt;b.onclick=()=>Promise.resolve(fn()).catch(e=>toast(e.message));actions.append(b);
    }card.append(actions);box.append(card);
  }
}catch(e){box.textContent=e.message;}}
function rename(p){$('#rename-value').value=p.name;$('#rename-dialog').showModal();$('#rename-cancel').onclick=()=>$('#rename-dialog').close();$('#rename-save').onclick=async()=>{try{await api('/projects/'+p.id,{method:'PUT',body:JSON.stringify({name:$('#rename-value').value,rev:p.rev})});$('#rename-dialog').close();await render();}catch(e){toast(e.message);}};}
