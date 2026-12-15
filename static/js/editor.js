import * as F from '/static/vendor/fabric.mjs';
import {$,toast} from './common.js';
import {Store} from './save.js';
import {get,del} from './db.js';
import {exportFile,shareFile} from './export.js';

F.FabricObject.customProperties=['gaiaName','gaiaBase','gaiaBorder','gaiaLocked'];
F.FabricObject.ownDefaults.cornerColor='#245b45';F.FabricObject.ownDefaults.borderColor='#245b45';
F.FabricObject.ownDefaults.cornerStyle='circle';F.FabricObject.ownDefaults.transparentCorners=false;
F.FabricObject.ownDefaults.cornerSize=11;F.FabricObject.ownDefaults.touchCornerSize=28;
// Use the 2D filter backend on low-power and mobile devices.
F.setFilterBackend(new F.Canvas2dFilterBackend());
const cv=new F.Canvas('canvas',{width:800,height:800,preserveObjectStacking:true,selectionColor:'#245b4522',selectionBorderColor:'#245b45',enableRetinaScaling:true});
let w=800,h=800,zoom=1,fit=1,loading=false,ready=false,tool='select',guides=[],hist=[],hi=-1,erase=null,eraseTarget=null;
const wrap=$('#canvas-wrap'),stage=$('#stage');
const store=new Store(snapshot,load);
const safe=fn=>async(...args)=>{try{await fn(...args);}catch(e){console.error(e);toast(e.message||'That did not work. Try again.');}};
const on=(sel,ev,fn)=>$(sel)?.addEventListener(ev,safe(fn));
const selected=()=>cv.getActiveObject();
const editable=()=>{const o=selected();if(!o){toast('Select a layer first.');return null;}if(o.gaiaLocked){toast('Unlock this layer in the Layers panel first.');return null;}return o;};
function snapshot(){return {name:$('#project-name').value.trim()||'Untitled sticker',data:{schema:1,width:w,height:h,canvas:cv.toJSON()},thumb:cv.toDataURL({format:'png',multiplier:Math.min(1,240/Math.max(w,h)),enableRetinaScaling:false})};}
function state(){return JSON.stringify({width:w,height:h,canvas:cv.toJSON()});}
function changed(){if(loading)return;refresh();const s=state();if(hist[hi]!==s){hist=hist.slice(0,hi+1);hist.push(s);if(hist.length>35)hist.shift();hi=hist.length-1;}historyButtons();if(ready)store.schedule();}
function historyButtons(){$('#undo').disabled=hi<=0;$('#redo').disabled=hi>=hist.length-1;}
async function restore(s){loading=true;try{w=s.width;h=s.height;await cv.loadFromJSON(s.canvas);dimensions(w,h);refresh();}finally{loading=false;}}
async function load(p){$('#project-name').value=p.name||'Untitled sticker';await restore(p.data);hist=[state()];hi=0;historyButtons();}
async function undo(dir){const i=hi+dir;if(i<0||i>=hist.length)return;hi=i;await restore(JSON.parse(hist[hi]));historyButtons();store.schedule();}
on('#undo','click',()=>undo(-1));on('#redo','click',()=>undo(1));
on('#project-name','input',()=>store.schedule());
function resize(){
  const r=stage.getBoundingClientRect();fit=Math.min((r.width-20)/w,(r.height-20)/h,1);fit=Math.max(.04,fit);
  const k=fit*zoom;cv.setDimensions({width:Math.round(w*k),height:Math.round(h*k)},{cssOnly:true});
  wrap.style.width=Math.round(w*k)+'px';wrap.style.height=Math.round(h*k)+'px';
  $('#zoom-fit').textContent=Math.round(k*100)+'%';$('#canvas-size').textContent=w+' × '+h+' px⌄';
  cv.calcOffset();cv.requestRenderAll();
}
function dimensions(nw,nh){w=nw;h=nh;cv.setDimensions({width:w,height:h});resize();}
new ResizeObserver(resize).observe(stage);
on('#zoom-in','click',()=>{zoom=Math.min(4,zoom*1.2);resize();});on('#zoom-out','click',()=>{zoom=Math.max(.3,zoom/1.2);resize();});on('#zoom-fit','click',()=>{zoom=1;resize();});
on('#canvas-size','click',()=>{$('#size-w').value=w;$('#size-h').value=h;$('#size-dialog').showModal();});
on('#size-apply','click',()=>{const nw=Number($('#size-w').value),nh=Number($('#size-h').value);if(!Number.isInteger(nw)||!Number.isInteger(nh)||nw<64||nh<64||nw>4096||nh>4096)throw Error('Use whole dimensions from 64 to 4096 pixels.');dimensions(nw,nh);changed();$('#size-dialog').close();});
function add(o,name,scale=true){if(cv.getObjects().length>=500)throw Error('Use 500 layers or fewer.');o.gaiaName=name;o.set({left:w/2,top:h/2,originX:'center',originY:'center'});if(scale&&Math.max(o.width,o.height)>w*.7)o.scaleToWidth(w*.65);cv.add(o);cv.setActiveObject(o);cv.requestRenderAll();changed();return o;}
function refresh(){
  const objs=cv.getObjects();$('#empty').hidden=objs.length>0;$('#layer-count').textContent=objs.length;
  const el=$('#layers');el.replaceChildren();
  if(!objs.length){const p=document.createElement('p');p.className='hint';p.textContent='Your layers will grow here.';el.append(p);}
  for(const o of [...objs].reverse()){
    const row=document.createElement('div');row.className='layer'+(o===selected()?' selected':'');
    const b=document.createElement('button');b.className='layer-select';b.textContent=(o.type==='image'?'▧ ':o.text?'T ':'◇ ')+(o.gaiaName||o.text||o.type);b.onclick=()=>{cv.isDrawingMode=false;tool='select';cv.setActiveObject(o);cv.requestRenderAll();refresh();if(innerWidth<981)document.querySelector('.studio').classList.add('has-properties');};
    const lock=document.createElement('button');lock.className='icon-btn';lock.textContent=o.gaiaLocked?'▣':'♧';lock.setAttribute('aria-label',(o.gaiaLocked?'Unlock ':'Lock ')+(o.gaiaName||'layer'));lock.onclick=()=>{o.gaiaLocked=!o.gaiaLocked;o.set({lockMovementX:o.gaiaLocked,lockMovementY:o.gaiaLocked,lockScalingX:o.gaiaLocked,lockScalingY:o.gaiaLocked,lockRotation:o.gaiaLocked,hasControls:!o.gaiaLocked,selectable:!o.gaiaLocked});changed();};
    row.append(b,lock);el.append(row);
  }
  const o=selected();$('#selection-label').textContent=o?(o.gaiaName||'Selected layer'):'Select a layer to make it shine.';
  if(o){$('#opacity').value=Math.round(o.opacity*100);$('#opacity-value').textContent=Math.round(o.opacity*100)+'%';}
}
for(const ev of ['selection:created','selection:updated','selection:cleared'])cv.on(ev,()=>{refresh();if(innerWidth<981&&selected()&&tool==='select')document.querySelector('.studio').classList.add('has-properties');});
cv.on('object:modified',changed);cv.on('path:created',({path})=>{path.gaiaName='Doodle';changed();});
// Draw snap lines on the top context so they never enter exports or saved JSON.
cv.on('object:moving',({target:o})=>{guides=[];if(o.gaiaLocked)return;const c=o.getCenterPoint(),k=7/(fit*zoom);let x=c.x,y=c.y;if(Math.abs(c.x-w/2)<k){x=w/2;guides.push(['x',x]);}if(Math.abs(c.y-h/2)<k){y=h/2;guides.push(['y',y]);}o.setPositionByOrigin(new F.Point(x,y),'center','center');});
cv.on('after:render',()=>{if(!guides.length)return;const ctx=cv.contextTop;ctx.save();ctx.strokeStyle='#bd805c';ctx.lineWidth=1;ctx.setLineDash([6,5]);for(const [axis,v] of guides){ctx.beginPath();if(axis==='x'){ctx.moveTo(v,0);ctx.lineTo(v,h);}else{ctx.moveTo(0,v);ctx.lineTo(w,v);}ctx.stroke();}ctx.restore();});
cv.on('mouse:up',()=>{guides=[];cv.clearContext(cv.contextTop);});

async function imageFile(file){
  if(!file||!/^image\/(png|jpeg|webp)$/.test(file.type))throw Error('Choose a PNG, JPEG or WebP image.');
  if(file.size>10*1024*1024)throw Error('Images must be 10 MB or smaller.');
  const bitmap=await createImageBitmap(file,{imageOrientation:'from-image'});
  if(bitmap.width*bitmap.height>40_000_000){bitmap.close();throw Error('This photo is too large. Resize it to 40 megapixels or fewer.');}
  const k=Math.min(1,1600/Math.max(bitmap.width,bitmap.height));
  const el=document.createElement('canvas');el.width=Math.round(bitmap.width*k);el.height=Math.round(bitmap.height*k);el.getContext('2d').drawImage(bitmap,0,0,el.width,el.height);bitmap.close();
  // Re-encode locally, stripping metadata and bounding memory before adding to Fabric.
  const src=el.toDataURL('image/png'),o=await F.FabricImage.fromURL(src);
  add(o,file.name?.replace(/\.[^.]+$/,'')||'My photo');o.scaleToWidth(Math.min(w*.65,o.width));o.setCoords();await border();changed();closePanels();
}
for(const id of ['#upload','#camera'])on(id,'change',async e=>{for(const f of e.target.files)await imageFile(f);e.target.value='';});
on('#empty-upload','click',()=>$('#upload').click());
on('#browse-upload','click',()=>$('#upload').click());on('#camera-open','click',()=>$('#camera').click());on('#import-json-open','click',()=>$('#import-json').click());
document.addEventListener('paste',safe(async e=>{if(/INPUT|TEXTAREA/.test(e.target.tagName)||selected()?.isEditing)return;const f=[...e.clipboardData.items].find(x=>x.type.startsWith('image/'))?.getAsFile();if(f){e.preventDefault();await imageFile(f);}}));
for(const ev of ['dragenter','dragover'])stage.addEventListener(ev,e=>{e.preventDefault();stage.classList.add('drop-active');});
for(const ev of ['dragleave','drop'])stage.addEventListener(ev,e=>{e.preventDefault();stage.classList.remove('drop-active');});
stage.addEventListener('drop',safe(async e=>{for(const f of e.dataTransfer.files)await imageFile(f);}));
function closePanels(){$('#asset-panel').classList.remove('open');document.querySelector('.studio').classList.remove('has-properties');}
function modeSelect(){tool='select';cv.isDrawingMode=false;cv.selection=true;cv.skipTargetFind=false;cv.defaultCursor='default';}
const titles={add:'Make it yours',text:'Words worth sticking',stickers:'Little things, big mood',shapes:'Back to the basics',draw:'A little free spirit',templates:'A head start',layers:'Your layers'};
for(const b of document.querySelectorAll('[data-panel]'))b.addEventListener('click',()=>{
  const p=b.dataset.panel;modeSelect();document.querySelector('.studio').classList.remove('has-properties');
  const was=b.classList.contains('active')&&$('#asset-panel').classList.contains('open');
  for(const t of document.querySelectorAll('[data-panel]')){t.classList.toggle('active',t===b);t.setAttribute('aria-pressed',String(t===b));}
  for(const el of document.querySelectorAll('[data-content]'))el.hidden=el.dataset.content!==p;
  $('#panel-title').textContent=titles[p];$('#asset-panel').classList.toggle('open',!was);
  const slot=p==='layers'?$('#mobile-layer-slot'):$('#desktop-layer-slot');slot.append($('#layer-panel'));
});
on('#panel-close','click',closePanels);
on('#help-open','click',e=>{e.preventDefault();$('#help').showModal();});
function makeText(){
  const value=$('#text-value').value.trim();if(!value)throw Error('Write a little something first.');
  const o=new F.IText(value,{fontFamily:$('#font').value,fontSize:58,fill:$('#text-color').value,stroke:$('#text-stroke-color').value,strokeWidth:Number($('#text-stroke').value),paintFirst:'stroke',textAlign:'center'});
  if($('#curve').checked)o.set({path:new F.Path('M -240 50 Q 0 -160 240 50',{fill:null,stroke:null}),pathAlign:'center',pathSide:'left'});
  return o;
}
on('#add-text','click',()=>{add(makeText(),'My words');closePanels();});
on('#update-text','click',()=>{const o=editable();if(!o)return;if(!('text' in o))throw Error('Select a text layer first.');const t=makeText();o.set({text:t.text,fontFamily:t.fontFamily,fill:t.fill,stroke:t.stroke,strokeWidth:t.strokeWidth,path:t.path});o.initDimensions();o.setCoords();changed();cv.requestRenderAll();});
function polygon(points,opts){return new F.Polygon(points,opts);}
function shape(kind,color){
  const opts={fill:color,strokeWidth:0};
  if(kind==='circle')return new F.Circle({...opts,radius:110});
  if(kind==='rect')return new F.Rect({...opts,width:220,height:220,rx:22,ry:22});
  if(kind==='triangle')return new F.Triangle({...opts,width:240,height:220});
  if(kind==='star'){const pts=[];for(let i=0;i<10;i++){const a=(i*36-90)*Math.PI/180,r=i%2?49:112;pts.push({x:Math.cos(a)*r,y:Math.sin(a)*r});}return polygon(pts,opts);}
  if(kind==='heart')return new F.Path('M 0 65 C -150 -30 -80 -125 0 -55 C 80 -125 150 -30 0 65 Z',opts);
  return new F.Path('M -95 80 Q -120 -110 95 -80 Q 120 110 -95 80 Z M -95 80 Q -10 10 70 -65',{...opts,stroke:color,strokeWidth:2});
}
for(const b of document.querySelectorAll('[data-shape]'))on('[data-shape="'+b.dataset.shape+'"]','click',()=>{add(shape(b.dataset.shape,$('#shape-color').value),b.dataset.shape);closePanels();});
// Original vector motifs, no third-party stock images or remote asset requests.
function flower(){const petals=[];for(let i=0;i<8;i++){const a=i*Math.PI/4;petals.push(new F.Ellipse({left:Math.cos(a)*66,top:Math.sin(a)*66,originX:'center',originY:'center',rx:33,ry:58,angle:i*45+90,fill:'#dba37b',stroke:'#fff',strokeWidth:3}));}petals.push(new F.Circle({radius:35,originX:'center',originY:'center',fill:'#f4dc91'}));return new F.Group(petals);}
function sun(){const parts=[new F.Circle({radius:65,originX:'center',originY:'center',fill:'#e5be65'})];for(let i=0;i<12;i++){const a=i*Math.PI/6;parts.push(new F.Rect({left:Math.cos(a)*88,top:Math.sin(a)*88,width:11,height:25,rx:6,ry:6,originX:'center',originY:'center',angle:i*30+90,fill:'#e5be65'}));}return new F.Group(parts);}
function sprig(){return new F.Group([new F.Path('M 0 110 Q -10 0 30 -120',{fill:null,stroke:'#416c4c',strokeWidth:8,strokeLineCap:'round'}),...[-1,1,-1,1,-1].map((side,i)=>new F.Ellipse({left:side*27+10,top:80-i*42,rx:19,ry:38,angle:side*50,originX:'center',originY:'center',fill:i%2?'#8da77a':'#5c875c'}))]);}
const icons=[['Bloom',flower],['Sunshine',sun],['Sprig',sprig],['Heart',()=>shape('heart','#d99b87')],['Star',()=>shape('star','#d6be76')],['Leaf',()=>shape('leaf','#7d9f73')]];
for(const [name,fn] of icons){const b=document.createElement('button');b.setAttribute('aria-label','Add '+name);b.textContent={Bloom:'✿',Sunshine:'☀',Sprig:'❧',Heart:'♥',Star:'★',Leaf:'❦'}[name];b.style.color={Bloom:'#c8906b',Sunshine:'#bd9236',Sprig:'#5c875c',Heart:'#bb786a',Star:'#a3863d',Leaf:'#7d9f73'}[name];b.onclick=safe(()=>{add(fn(),name);closePanels();});$('#sticker-grid').append(b);}
for(const emoji of ['🌿','🌈','🍄','🐝','🦋','🌻','🍋','✨','🌎']){const b=document.createElement('button');b.textContent=emoji;b.setAttribute('aria-label','Add '+emoji);b.onclick=()=>{add(new F.FabricText(emoji,{fontSize:130}),emoji);closePanels();};$('#sticker-grid').append(b);}
on('#add-emoji','click',()=>{const s=$('#emoji-value').value.trim();if(s)add(new F.FabricText(s,{fontSize:130}),s);closePanels();});
async function template(name){
  if(cv.getObjects().length&&!confirm('Replace this canvas with a template? You can undo this.'))return;
  loading=true;cv.clear();dimensions(800,800);
  const parts=[];
  if(name==='bloom'){
    const f=flower();f.set({left:-80,top:-110,angle:-12,scaleX:1.1,scaleY:1.1,originX:'center',originY:'center'});
    const leaf=sprig();leaf.set({left:115,top:-20,angle:17,originX:'center',originY:'center'});
    const text=new F.FabricText('stay\ngrowing.',{left:0,top:150,originX:'center',originY:'center',fontFamily:'DM Serif Display',fontSize:100,lineHeight:.85,fill:'#365c41',stroke:'#fff',strokeWidth:10,paintFirst:'stroke',angle:-7,textAlign:'center'});parts.push(f,leaf,text);
  }else if(name==='kind'){
    const s=sun();s.set({left:0,top:-90,originX:'center',originY:'center'});
    const t=new F.FabricText('be kind.',{left:0,top:100,originX:'center',originY:'center',fontFamily:'DM Serif Display',fontSize:110,fill:'#55714a',stroke:'#fff',strokeWidth:10,paintFirst:'stroke',angle:-7});parts.push(s,t);
  }else{
    parts.push(new F.Circle({radius:150,fill:'#87b4b4',originX:'center',originY:'center',top:-60,stroke:'#fff',strokeWidth:10}),new F.Path('M -100 -120 Q -30 -180 20 -95 L -15 -20 Q 40 30 -30 70 L -70 5 Z',{fill:'#5b805d',top:-125,left:-90}),new F.FabricText('our little\nblue home.',{fontFamily:'DM Serif Display',fontSize:80,fill:'#305b60',stroke:'#fff',strokeWidth:8,paintFirst:'stroke',textAlign:'center',originX:'center',originY:'center',top:160,angle:-6}));
  }
  const group=new F.Group(parts);add(group,name==='bloom'?'Stay growing':name==='kind'?'Be kind':'Our little blue home');group.scaleToWidth(560);group.setCoords();loading=false;$('#project-name').value=group.gaiaName;changed();closePanels();
}
for(const b of document.querySelectorAll('[data-template]'))b.addEventListener('click',safe(()=>template(b.dataset.template)));

async function duplicate(){const o=editable();if(!o)return;const q=await o.clone();q.set({left:o.left+25,top:o.top+25});cv.add(q);cv.setActiveObject(q);changed();cv.requestRenderAll();}
on('#duplicate','click',duplicate);
on('#delete','click',()=>{const o=editable();if(!o)return;const objs=o instanceof F.ActiveSelection?o.getObjects():[o];cv.discardActiveObject();for(const q of objs)if(!q.gaiaLocked)cv.remove(q);changed();cv.requestRenderAll();});
on('#layer-up','click',()=>{const o=editable();if(o){cv.bringObjectForward(o);changed();cv.requestRenderAll();}});on('#layer-down','click',()=>{const o=editable();if(o){cv.sendObjectBackwards(o);changed();cv.requestRenderAll();}});
for(const b of document.querySelectorAll('[data-transform]'))b.addEventListener('click',()=>{const o=editable();if(!o)return;const k=b.dataset.transform;if(k==='rotate')o.rotate((o.angle+90)%360);else o.set(k,!o[k]);o.setCoords();changed();cv.requestRenderAll();});
on('#opacity','input',()=>{const o=editable();if(o){o.set('opacity',Number($('#opacity').value)/100);$('#opacity-value').textContent=$('#opacity').value+'%';cv.requestRenderAll();}});on('#opacity','change',changed);
function filters(){const o=editable();if(!(o instanceof F.FabricImage))throw Error('Select an image for image adjustments.');o.filters=[new F.filters.Brightness({brightness:Number($('#brightness').value)/100}),new F.filters.Contrast({contrast:Number($('#contrast').value)/100})];const type=$('#filter').value;if(type!=='none')o.filters.push(new F.filters[type]());o.applyFilters();changed();cv.requestRenderAll();}
for(const id of ['#brightness','#contrast','#filter'])on(id,'change',filters);
for(const b of document.querySelectorAll('[data-border]'))b.onclick=()=>{$('#border-color').value=b.dataset.border;};
on('#border-size','input',()=>{$('#border-value').textContent=$('#border-size').value+' px';});
async function raster(o){const src=o.toDataURL({format:'png',multiplier:1,enableRetinaScaling:false});const q=await F.FabricImage.fromURL(src);const c=o.getCenterPoint();q.set({left:c.x,top:c.y,originX:'center',originY:'center',gaiaName:o.gaiaName||'Sticker image'});const i=cv.getObjects().indexOf(o);cv.remove(o);cv.insertAt(i,q);cv.setActiveObject(q);return q;}
on('#rasterize','click',async()=>{const o=editable();if(!o)return;await raster(o);changed();cv.requestRenderAll();});
async function border(){
  let o=editable();if(!o)return;if(!(o instanceof F.FabricImage))o=await raster(o);
  const base=o.gaiaBase||o.getSrc(),img=await loadImage(base),n=$('#outline-on').checked?Number($('#border-size').value):0;
  const pad=n+3,el=document.createElement('canvas');el.width=img.width+pad*2;el.height=img.height+pad*2;const ctx=el.getContext('2d');
  if(n){for(let r=1;r<=n;r+=Math.max(1,n/5)){for(let i=0;i<48;i++){const a=i*Math.PI/24;ctx.drawImage(img,pad+Math.cos(a)*r,pad+Math.sin(a)*r);}}ctx.globalCompositeOperation='source-in';ctx.fillStyle=$('#border-color').value;ctx.fillRect(0,0,el.width,el.height);ctx.globalCompositeOperation='source-over';}
  ctx.drawImage(img,pad,pad);const c=o.getCenterPoint();await o.setSrc(el.toDataURL('image/png'));o.gaiaBase=base;o.gaiaBorder={n,color:$('#border-color').value};o.set({shadow:$('#shadow').checked?new F.Shadow({color:'rgba(24,48,32,0.20)',blur:12,offsetX:0,offsetY:6}):null});o.setPositionByOrigin(c,'center','center');o.setCoords();changed();cv.requestRenderAll();
}
on('#apply-border','click',border);
function loadImage(src){return new Promise((ok,no)=>{const im=new Image();im.onload=()=>ok(im);im.onerror=()=>no(Error('Could not read this image.'));im.src=src;});}
on('#remove-bg','click',async()=>{
  const o=editable();if(!(o instanceof F.FabricImage))throw Error('Select a photo to remove its background.');
  const b=$('#remove-bg');b.disabled=true;b.textContent='Loading private AI…';
  try{const {removeBackground}=await import('/static/vendor/bg.mjs');const blob=await removeBackground(o.gaiaBase||o.getSrc(),{model:'isnet_quint8',device:'cpu',proxyToWorker:false,progress:(key,cur,total)=>{b.textContent=key.startsWith('fetch')?'Downloading AI · '+Math.round(cur/total*100)+'%':'Removing background…';}});const url=URL.createObjectURL(blob);try{await o.setSrc(url);const el=o.getElement();const can=document.createElement('canvas');can.width=el.width;can.height=el.height;can.getContext('2d').drawImage(el,0,0);await o.setSrc(can.toDataURL('image/png'));o.gaiaBase=null;o.gaiaBorder=null;o.setCoords();await border();changed();cv.requestRenderAll();toast('Background removed. Your sticker is ready.');}finally{URL.revokeObjectURL(url);}}
  finally{b.disabled=false;b.textContent='✧ Remove background';}
});
// Crop a percentage inset, preserving editable image transforms.
on('#crop','click',async()=>{const o=editable();if(!(o instanceof F.FabricImage))throw Error('Select an image to crop.');const val=prompt('Crop equally from each edge (0–45 percent):','10');if(val===null)return;const p=Number(val)/100;if(!Number.isFinite(p)||p<0||p>.45)throw Error('Use a crop from 0 to 45 percent.');const c=o.getCenterPoint(),nw=Math.round(o.width*(1-2*p)),nh=Math.round(o.height*(1-2*p));const el=document.createElement('canvas');el.width=nw;el.height=nh;el.getContext('2d').drawImage(o.getElement(),o.cropX+o.width*p,o.cropY+o.height*p,nw,nh,0,0,nw,nh);await o.setSrc(el.toDataURL('image/png'));o.set({cropX:0,cropY:0});o.gaiaBase=null;o.gaiaBorder=null;o.setPositionByOrigin(c,'center','center');o.setCoords();changed();cv.requestRenderAll();});
on('#brush','click',()=>{modeSelect();cv.isDrawingMode=true;tool='brush';cv.freeDrawingBrush=new F.PencilBrush(cv);brushSettings();closePanels();});
function brushSettings(){if(cv.freeDrawingBrush){cv.freeDrawingBrush.color=$('#brush-color').value;cv.freeDrawingBrush.width=Number($('#brush-size').value);}}
on('#brush-color','input',brushSettings);on('#brush-size','input',brushSettings);
on('#draw-done','click',()=>{modeSelect();closePanels();});
on('#eraser','click',()=>{const o=editable();if(!(o instanceof F.FabricImage))throw Error('Select an image first. Use “Turn selection into image” for text or shapes.');modeSelect();tool='eraser';eraseTarget=o;cv.selection=false;cv.skipTargetFind=true;cv.defaultCursor='crosshair';closePanels();toast('Drag over the selected image to erase. Choose another tool when done.');});
cv.on('mouse:down',({e})=>{if(tool!=='eraser'||e.touches?.length>1)return;const o=eraseTarget;if(!(o instanceof F.FabricImage)||o.gaiaLocked)return;const el=document.createElement('canvas');el.width=o.getElement().width;el.height=o.getElement().height;el.getContext('2d').drawImage(o.getElement(),0,0);erase={o,el,last:null};erasePoint(e);});
function erasePoint(e){if(!erase)return;const {o,el}=erase;const pt=F.util.transformPoint(cv.getScenePoint(e),F.util.invertTransform(o.calcTransformMatrix()));const x=pt.x+o.width/2+o.cropX,y=pt.y+o.height/2+o.cropY,ctx=el.getContext('2d');ctx.globalCompositeOperation='destination-out';ctx.lineWidth=Number($('#brush-size').value)/Math.max(.01,Math.abs(o.scaleX));ctx.lineCap='round';ctx.beginPath();ctx.moveTo(erase.last?.x??x,erase.last?.y??y);ctx.lineTo(x+.01,y+.01);ctx.stroke();erase.last={x,y};o.setElement(el,{width:o.width,height:o.height});cv.requestRenderAll();}
cv.on('mouse:move',({e})=>erasePoint(e));cv.on('mouse:up',safe(async()=>{if(!erase)return;const {o,el}=erase;erase=null;await o.setSrc(el.toDataURL('image/png'));o.gaiaBase=null;o.gaiaBorder=null;cv.setActiveObject(o);changed();cv.requestRenderAll();}));
// CSS scaling keeps export pixels independent of device size. Touch rotation is explicit.
const touches=new Map();let gesture;
cv.upperCanvasEl.addEventListener('pointerdown',e=>{if(e.pointerType!=='touch')return;touches.set(e.pointerId,e);if(touches.size===2){const [a,b]=[...touches.values()];gesture={dist:Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY),angle:Math.atan2(b.clientY-a.clientY,b.clientX-a.clientX),zoom,rotation:selected()?.angle||0,obj:selected()};cv.isDrawingMode=false;cv.selection=false;cv._currentTransform=null;}},{passive:true});
cv.upperCanvasEl.addEventListener('pointermove',e=>{if(!touches.has(e.pointerId))return;touches.set(e.pointerId,e);if(touches.size!==2||!gesture)return;e.preventDefault();const [a,b]=[...touches.values()];zoom=Math.max(.3,Math.min(4,gesture.zoom*Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)/gesture.dist));if(gesture.obj&&!gesture.obj.gaiaLocked){gesture.obj.rotate(gesture.rotation+(Math.atan2(b.clientY-a.clientY,b.clientX-a.clientX)-gesture.angle)*180/Math.PI);gesture.obj.setCoords();}resize();},{passive:false});
for(const type of ['pointerup','pointercancel'])window.addEventListener(type,e=>{touches.delete(e.pointerId);if(gesture&&touches.size<2){gesture=null;cv.selection=true;changed();}});

on('#new','click',async()=>{if(cv.getObjects().length&&!confirm('Start a new sticker? Your current work will be saved first.'))return;await store.fresh();loading=true;cv.clear();dimensions(800,800);$('#project-name').value='Untitled sticker';loading=false;hist=[];hi=-1;modeSelect();changed();});
on('#sheet','click',async()=>{if(!cv.getObjects().length)throw Error('Create a sticker before making a sheet.');const src=cv.toDataURL({format:'png',multiplier:Math.min(1,1000/Math.max(w,h)),enableRetinaScaling:false});loading=true;cv.clear();dimensions(2480,3508);for(let y=0;y<4;y++)for(let x=0;x<3;x++){const o=await F.FabricImage.fromURL(src);const k=Math.min(650/o.width,700/o.height);o.set({left:240+x*720,top:260+y*780,scaleX:k,scaleY:k,gaiaName:'Sheet sticker '+(y*3+x+1)});cv.add(o);}loading=false;$('#project-name').value='My sticker sheet';zoom=1;changed();closePanels();});
on('#export-open','click',()=>$('#export-dialog').showModal());
on('#download','click',async()=>{const b=$('#download');b.disabled=true;try{await exportFile(cv,w,h,$('#export-format').value,$('#project-name').value);}finally{b.disabled=false;}});
on('#share','click',()=>shareFile(cv,w,h,$('#project-name').value));
on('#import-json','change',async e=>{const f=e.target.files[0];if(!f)return;if(f.size>24*1024*1024)throw Error('Project files must be under 24 MB.');const p=JSON.parse(await f.text());validateProject(p);if(cv.getObjects().length&&!confirm('Open this project and replace the canvas?'))return;await store.fresh();await load(p);store.schedule();$('#export-dialog').close();e.target.value='';});
function validateProject(p){
  if(p?.data?.schema!==1||!Number.isInteger(p.data.width)||!Number.isInteger(p.data.height)||Math.min(p.data.width,p.data.height)<64||Math.max(p.data.width,p.data.height)>4096||!Array.isArray(p.data.canvas?.objects))throw Error('This is not a supported Gaia Stickers project.');
  let count=0;const walk=(v,depth=0)=>{if(depth>30)throw Error('Project is too complex.');if(v&&typeof v==='object'){if(Array.isArray(v)){if(v.length>100000)throw Error('Project is too complex.');}else if(v.type&&++count>1000)throw Error('Project has too many objects.');for(const [k,n] of Object.entries(v)){if(['src','gaiaBase'].includes(k)&&n&&!/^data:image\/(png|jpeg|webp);base64,/.test(n))throw Error('Projects may only contain embedded images.');if(['href','url','source','backgroundImage','overlayImage'].includes(k))throw Error('Remote resources are not allowed.');walk(n,depth+1);}}};walk(p.data.canvas);
}
document.addEventListener('keydown',safe(async e=>{if(/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)||selected()?.isEditing||document.querySelector('dialog[open]'))return;const mod=e.ctrlKey||e.metaKey;if(mod&&e.key.toLowerCase()==='z'){e.preventDefault();await undo(e.shiftKey?1:-1);}else if(mod&&e.key.toLowerCase()==='d'){e.preventDefault();await duplicate();}else if(mod&&e.key.toLowerCase()==='s'){e.preventDefault();await store.save();toast('Project saved.');}else if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();$('#delete').click();}else if(e.key.startsWith('Arrow')){const o=editable();if(!o)return;e.preventDefault();const n=e.shiftKey?10:1;o.set({left:o.left+(e.key==='ArrowRight'?n:e.key==='ArrowLeft'?-n:0),top:o.top+(e.key==='ArrowDown'?n:e.key==='ArrowUp'?-n:0)});o.setCoords();changed();cv.requestRenderAll();}else if(e.key==='Escape'){modeSelect();closePanels();cv.discardActiveObject();cv.requestRenderAll();}}));
await document.fonts.ready;
try{await store.init();}catch(e){toast('Browser storage is unavailable. Export your project before closing this page.');console.error(e);}
ready=true;if(!hist.length)changed();resize();refresh();
// Installed Share Target requests are intercepted by the service worker and stay local.
if(new URLSearchParams(location.search).has('shared')){const files=await get('share-target');if(files){await del('share-target');for(const f of files)await imageFile(f);}history.replaceState({},'', '/');}
// A read-only debug handle also makes deterministic browser integration checks possible.
window.gaia={canvas:cv,snapshot,save:()=>store.save()};
