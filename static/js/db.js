// A tiny shared IndexedDB store used by the page and service worker.
const dbp = new Promise((ok,no)=>{
  const r=indexedDB.open('gaia-stickers',1);
  r.onupgradeneeded=()=>r.result.createObjectStore('kv');
  r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);
});
export async function get(k){const db=await dbp;return new Promise((ok,no)=>{const r=db.transaction('kv').objectStore('kv').get(k);r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});}
export async function put(k,v){const db=await dbp;return new Promise((ok,no)=>{const tx=db.transaction('kv','readwrite');tx.objectStore('kv').put(v,k);tx.oncomplete=()=>ok(v);tx.onerror=()=>no(tx.error);});}
export async function del(k){const db=await dbp;return new Promise((ok,no)=>{const tx=db.transaction('kv','readwrite');tx.objectStore('kv').delete(k);tx.oncomplete=()=>ok();tx.onerror=()=>no(tx.error);});}
export async function entries(){const db=await dbp;return new Promise((ok,no)=>{const out=[];const r=db.transaction('kv').objectStore('kv').openCursor();r.onsuccess=()=>{const c=r.result;if(!c)return ok(out);out.push([c.key,c.value]);c.continue();};r.onerror=()=>no(r.error);});}
