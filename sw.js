import {put} from '/static/js/db.js';
import {flush} from '/static/js/sync.js';
// Renamed from the old 'gaia-shell-' prefix for Gaia Stickers; activate deletes both prefixes.
const CACHE='gaia-stickers-shell-v1.0.1';
const SHELL=['/','/gallery','/manifest.json','/static/css/style.css','/static/js/common.js','/static/js/db.js','/static/js/sync.js','/static/js/save.js','/static/js/editor.js','/static/js/export.js','/static/js/gallery.js','/static/vendor/fabric.mjs','/static/vendor/dm-sans.woff2','/static/vendor/dm-serif.woff2','/static/icons/logo.svg','/static/icons/icon-192.png','/static/icons/icon-512.png','/static/icons/maskable-512.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)));});
self.addEventListener('activate',e=>{e.waitUntil((async()=>{for(const k of await caches.keys())if((k.startsWith('gaia-shell-')||k.startsWith('gaia-stickers-shell-'))&&k!==CACHE)await caches.delete(k);await self.clients.claim();})());});
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  // Android installed PWA share target: do not send the shared files over the network.
  if(u.origin===self.location.origin&&u.pathname==='/share-target'&&e.request.method==='POST'){
    e.respondWith((async()=>{const form=await e.request.formData();const files=form.getAll('images');if(files.length>12||files.some(f=>f.size>10*1024*1024||!/^image\/(png|jpeg|webp)$/.test(f.type)))return new Response('Choose up to 12 PNG, JPEG or WebP files under 10 MB.',{status:400});await put('share-target',files);return Response.redirect(new URL('/?shared=1',self.location.origin).href,303);})());return;
  }
  // Never cache account pages, CSRF tokens, API responses, or mutations.
  if(e.request.method!=='GET'||u.origin!==self.location.origin)return;
  if(u.pathname.startsWith('/api/')||u.pathname.startsWith('/auth/')||u.pathname==='/health')return;
  if(e.request.mode==='navigate'){
    if(!['/','/gallery'].includes(u.pathname))return;
    e.respondWith(fetch(e.request).catch(()=>caches.match(u.pathname)));return;
  }
  if(u.pathname.startsWith('/static/')||u.pathname==='/manifest.json')e.respondWith((async()=>{const c=await caches.open(CACHE);const hit=await c.match(e.request);if(hit)return hit;const res=await fetch(e.request);if(res.ok)await c.put(e.request,res.clone());return res;})());
});
self.addEventListener('sync',e=>{if(e.tag==='gaia-save')e.waitUntil(flush().then(async()=>{for(const c of await self.clients.matchAll())c.postMessage({type:'synced'});}));});
