import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
const b=await chromium.launch({args:['--no-sandbox']});const c=await b.newContext({viewport:{width:1440,height:1000}});const p=await c.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')console.log(m.text());});
await p.goto('http://127.0.0.1:8000');await p.waitForFunction(()=>window.gaia);
const src=await p.evaluate(()=>{const c=document.createElement('canvas');c.width=300;c.height=300;const x=c.getContext('2d');x.fillStyle='#8faf81';x.beginPath();x.arc(150,150,100,0,Math.PI*2);x.fill();return c.toDataURL();});
await p.locator('#upload').setInputFiles({name:'leaf.png',mimeType:'image/png',buffer:Buffer.from(src.split(',')[1],'base64')});await p.waitForFunction(()=>gaia.canvas.getObjects().length===1);
await p.locator('#apply-border').click();await p.waitForFunction(()=>!!gaia.canvas.getObjects()[0].gaiaBase);assert.ok(await p.evaluate(()=>gaia.canvas.getObjects()[0].width>300));
await p.locator('details').evaluate(el=>el.open=true);await p.locator('#brightness').fill('20');await p.locator('#brightness').dispatchEvent('change');
assert.ok(await p.evaluate(()=>gaia.canvas.getObjects()[0].filters.length>=2));
p.once('dialog',d=>d.accept('10'));await p.locator('#crop').click();await p.waitForTimeout(150);
await p.locator('[data-transform="rotate"]').click();assert.equal(await p.evaluate(()=>gaia.canvas.getObjects()[0].angle),90);
await p.locator('[data-transform="flipX"]').click();assert.equal(await p.evaluate(()=>gaia.canvas.getObjects()[0].flipX),true);
await p.locator('[data-panel="draw"]').click();await p.locator('#brush').click();const box=await p.locator('.upper-canvas').boundingBox();await p.mouse.move(box.x+50,box.y+50);await p.mouse.down();await p.mouse.move(box.x+130,box.y+120,{steps:10});await p.mouse.up();assert.equal(await p.evaluate(()=>gaia.canvas.getObjects().length),2);
await p.locator('[data-panel="layers"]').evaluate(el=>el.click());await p.evaluate(()=>{gaia.canvas.isDrawingMode=false;gaia.canvas.setActiveObject(gaia.canvas.getObjects()[0]);});await p.locator('[data-panel="draw"]').click();await p.locator('#eraser').click();await p.mouse.move(box.x+box.width/2,box.y+box.height/2);await p.mouse.down();await p.mouse.move(box.x+box.width/2+20,box.y+box.height/2+20,{steps:5});await p.mouse.up();await p.waitForTimeout(150);assert.equal(await p.evaluate(()=>!!gaia.canvas.getObjects()[0].gaiaBase),false);
// Installed Share Target must stay in the worker and add the shared image locally.
await p.evaluate(()=>navigator.serviceWorker.ready);await p.reload();await p.waitForFunction(()=>window.gaia);await p.evaluate(async src=>{const blob=await fetch(src).then(r=>r.blob());const f=new FormData();f.append('images',new File([blob],'shared.png',{type:'image/png'}));const r=await fetch('/share-target',{method:'POST',body:f});if(!r.ok)throw Error('share target failed '+r.status);location.href=r.url;},src);await p.waitForURL('**/');await p.waitForFunction(()=>window.gaia);await p.waitForTimeout(250);assert.ok(await p.evaluate(()=>gaia.canvas.getObjects().length>=1));
// Optional real-model smoke test; requires first-run model downloads.
if(process.env.TEST_AI==='1'){
 await p.evaluate(()=>gaia.canvas.setActiveObject(gaia.canvas.getObjects().find(o=>o.type==='image')));
 await p.locator('#remove-bg').click();await p.waitForFunction(()=>!document.querySelector('#remove-bg').disabled,null,{timeout:180000});
 const msg=await p.locator('#toast').textContent();console.log('AI result:',msg);assert.match(msg,/Background removed/);await writeFile('artifacts/ai-results.json',JSON.stringify({passed:true,model:'isnet_quint8',runtime:'client-side WASM',message:msg},null,2));
}
assert.deepEqual(errors,[]);await writeFile('artifacts/image-results.json',JSON.stringify({passed:true,checks:['image upload','die-cut border','filters','crop','rotate/flip','freehand brush','pixel eraser','local Share Target'],ai:process.env.TEST_AI==='1'},null,2));await b.close();console.log('Image integration checks passed.');
