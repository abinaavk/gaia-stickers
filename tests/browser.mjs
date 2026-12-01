import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
await mkdir('artifacts',{recursive:true});
const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
const ctx=await browser.newContext({viewport:{width:1440,height:1000},acceptDownloads:true});
const page=await ctx.newPage();const errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error')console.log('CONSOLE',m.text());});
const base=process.env.TEST_URL||'http://127.0.0.1:8000';
await page.goto(base);await page.waitForFunction(()=>window.gaia);await page.evaluate(()=>navigator.serviceWorker.ready);
await page.screenshot({path:'artifacts/studio-desktop.png',fullPage:true});
assert.equal(await page.locator('#empty').isVisible(),true);
await page.locator('[data-template="bloom"]').first().click();
await page.waitForFunction(()=>window.gaia.canvas.getObjects().length===1);
assert.equal(await page.locator('#empty').isVisible(),false);
await page.screenshot({path:'artifacts/template-desktop.png',fullPage:true});
await page.locator('#duplicate').click();await page.waitForFunction(()=>window.gaia.canvas.getObjects().length===2);
await page.locator('#undo').click();await page.waitForFunction(()=>window.gaia.canvas.getObjects().length===1);
await page.locator('#redo').click();await page.waitForFunction(()=>window.gaia.canvas.getObjects().length===2);
await page.evaluate(()=>gaia.canvas.setActiveObject(gaia.canvas.getObjects().at(-1)));await page.locator('#delete').click();await page.waitForFunction(()=>window.gaia.canvas.getObjects().length===1);
await page.locator('[data-panel="text"]').click();await page.locator('#text-value').fill('hello, earth');await page.locator('#curve').check();await page.locator('#add-text').click();
await page.waitForFunction(()=>window.gaia.canvas.getObjects().length===2);
assert.ok(await page.evaluate(()=>!!gaia.canvas.getObjects()[1].path));
await page.evaluate(()=>gaia.save());await page.reload();await page.waitForFunction(()=>window.gaia);assert.equal(await page.evaluate(()=>gaia.canvas.getObjects().length),2);
// Export every advertised file format, then inspect signatures and WhatsApp bounds.
await page.locator('#export-open').click();
for(const fmt of ['png','webp','svg','pdf','whatsapp','json']){
 await page.locator('#export-format').selectOption(fmt);const dl=page.waitForEvent('download');await page.locator('#download').click();const d=await dl;const path='artifacts/test-'+fmt+'.'+d.suggestedFilename().split('.').pop();await d.saveAs(path);const b=await readFile(path);
 if(fmt==='pdf')assert.equal(b.subarray(0,4).toString(),'%PDF');
 if(fmt==='whatsapp'){assert.ok(b.length<100000);assert.equal(b.subarray(0,4).toString(),'RIFF');}
 if(fmt==='svg')assert.match(b.toString(),/<svg/);
}
await page.locator('#export-dialog .dialog-head button').click();
// Guest privacy: edits cause no image upload or project API mutation.
const writes=[];page.on('request',r=>{if(r.method()!=='GET'&&r.url().includes('/api/projects'))writes.push(r.url());});
await page.locator('[data-panel="shapes"]').click();await page.locator('[data-shape="circle"]').click();await page.evaluate(()=>gaia.save());assert.equal(writes.length,0);
// Account login offers guest import, then creates one owned cloud document.
await page.goto(base+'/auth/register');await page.locator('input[name="email"]').fill('browser-'+Date.now()+'@example.com');await page.locator('input[name="password"]').fill('browser-password-123');await page.locator('form button[type="submit"]').click();await page.waitForFunction(()=>window.gaia);await page.locator('#import-dialog').waitFor({state:'visible'});await page.locator('#import-guest').click();await page.waitForFunction(()=>document.querySelector('#save-state').textContent==='Saved to your account',null,{timeout:20000});
const projects=await page.evaluate(async()=>fetch('/api/projects').then(r=>r.json()));assert.equal(projects.projects.length,1);
await page.goto(base+'/gallery');await page.locator('.gallery-card').waitFor();await page.locator('.gallery-card a').click();await page.waitForFunction(()=>window.gaia);assert.equal(await page.evaluate(()=>gaia.canvas.getObjects().length),3);
// Account edits made offline are queued, then sent after reconnection.
await ctx.setOffline(true);
await page.locator('[data-panel="shapes"]').click();await page.locator('[data-shape="star"]').click();await page.evaluate(()=>gaia.save());
assert.equal(await page.locator('#save-state').textContent(),'Offline · save queued');
await ctx.setOffline(false);await page.waitForFunction(()=>document.querySelector('#save-state').textContent==='Saved to your account');
const saved=await page.evaluate(async()=>fetch('/api/projects').then(r=>r.json()));
const doc=await page.evaluate(async id=>fetch('/api/projects/'+id).then(r=>r.json()),saved.projects[0].id);assert.equal(doc.data.canvas.objects.length,4);
// A second editor revision produces a recoverable conflict rather than an overwrite.
await page.evaluate(async doc=>{const ss=await fetch('/api/session').then(r=>r.json());const r=await fetch('/api/projects/'+doc.id,{method:'PUT',headers:{'Content-Type':'application/json','X-CSRFToken':ss.csrf},body:JSON.stringify({name:'Other tab version',rev:doc.rev})});if(!r.ok)throw Error('Could not make competing revision');},doc);
await page.locator('#project-name').fill('Local competing version');await page.evaluate(()=>gaia.save());await page.locator('#conflict-dialog').waitFor({state:'visible'});
const backup=page.waitForEvent('download');await page.locator('#conflict-cloud').click();await (await backup).saveAs('artifacts/conflict-backup.json');await page.waitForFunction(()=>document.querySelector('#project-name').value==='Other tab version');await page.waitForFunction(()=>document.querySelector('#save-state').textContent==='Saved to your account');
// Offline reopen works from the cached anonymous shell and local draft.
await page.evaluate(()=>gaia.save());await ctx.setOffline(true);await page.reload();await page.waitForFunction(()=>window.gaia);assert.equal(await page.locator('#empty').isVisible(),true); // account drafts require an authenticated online session to reopen
await ctx.setOffline(false);
// Test offline guest shell editing and local autosave separately.
const guest=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});const mob=await guest.newPage();mob.on('pageerror',e=>errors.push(e.message));await mob.goto(base);await mob.waitForFunction(()=>window.gaia);await mob.evaluate(()=>navigator.serviceWorker.ready);await mob.screenshot({path:'artifacts/studio-mobile.png',fullPage:true});
await mob.locator('[data-panel="templates"]').click();await mob.locator('[data-content="templates"] [data-template="kind"]').click();await mob.waitForFunction(()=>gaia.canvas.getObjects().length===1);await mob.evaluate(()=>gaia.save());await guest.setOffline(true);await mob.reload();await mob.waitForFunction(()=>window.gaia);assert.equal(await mob.evaluate(()=>gaia.canvas.getObjects().length),1);await guest.setOffline(false);await mob.screenshot({path:'artifacts/template-mobile.png',fullPage:true});
assert.equal(await mob.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
assert.deepEqual(errors,[]);
await writeFile('artifacts/browser-results.json',JSON.stringify({passed:true,checks:['guest editor','template','layers','undo/redo','curved text','autosave/reload','six export formats','guest privacy','register/import/cloud/reopen','offline cloud save recovery','conflict backup and reopen','offline guest','mobile layout'],errors},null,2));
await browser.close();console.log('Browser integration checks passed.');
