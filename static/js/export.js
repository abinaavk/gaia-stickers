import {toast} from './common.js';
function blobOf(el,type='image/png',q=1){return new Promise((ok,no)=>el.toBlob(b=>b?ok(b):no(Error('This browser cannot encode that format.')),type,q));}
function render(cv,w,h,max=4096){return cv.toCanvasElement(Math.min(1,max/Math.max(w,h)),{enableRetinaScaling:false});}
function nameOf(s){return (s||'my-sticker').replace(/[^a-z0-9 _-]/gi,'').trim().slice(0,70)||'my-sticker';}
function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);}
export async function whatsapp(cv,w,h){
  const el=document.createElement('canvas');el.width=512;el.height=512;const ctx=el.getContext('2d');const src=render(cv,w,h,1024);const k=Math.min(480/src.width,480/src.height);ctx.drawImage(src,(512-src.width*k)/2,(512-src.height*k)/2,src.width*k,src.height*k);
  for(let q=.95;q>=.05;q-=.05){const blob=await blobOf(el,'image/webp',q);if(blob.type!=='image/webp')throw Error('WebP export is not supported by this browser.');if(blob.size<100000)return blob;}
  // Lower image detail, keeping the required 512px transparent canvas.
  for(const size of [384,256,192,128]){const small=document.createElement('canvas');small.width=size;small.height=size;small.getContext('2d').drawImage(el,0,0,size,size);ctx.clearRect(0,0,512,512);ctx.drawImage(small,0,0,512,512);const b=await blobOf(el,'image/webp',.1);if(b.size<100000)return b;}
  throw Error('This design is too detailed for a 100 KB sticker. Simplify it and try again.');
}
export async function exportFile(cv,w,h,type,name){
  if(!cv.getObjects().length)throw Error('Create a little something before exporting.');
  const base=nameOf(name);let blob;
  if(type==='json'){blob=new Blob([JSON.stringify({name,data:{schema:1,width:w,height:h,canvas:cv.toJSON()}},null,2)],{type:'application/json'});}
  else if(type==='svg'){
    // Embed our Google Fonts so the exported SVG works on other devices too.
    const [sans,serif]=await Promise.all(['/static/vendor/dm-sans.woff2','/static/vendor/dm-serif.woff2'].map(async u=>{const b=await fetch(u).then(r=>r.blob());return new Promise(ok=>{const r=new FileReader();r.onload=()=>ok(r.result);r.readAsDataURL(b);});}));
    const css='<style>@font-face{font-family:DM Sans;src:url('+sans+')}@font-face{font-family:DM Serif Display;src:url('+serif+')}</style>';
    const svg=cv.toSVG({width:w,height:h,viewBox:{x:0,y:0,width:w,height:h}}).replace('<defs>','<defs>'+css);blob=new Blob([svg],{type:'image/svg+xml'});
  }else if(type==='pdf'){
    const {jsPDF}=await import('/static/vendor/pdf.mjs');const pdf=new jsPDF({unit:'mm',format:'a4',compress:true});
    // A4 at 300 dpi, 10 mm safe margins. Sheets map to the whole page.
    const sheet=w===2480&&h===3508,el=document.createElement('canvas');el.width=2480;el.height=3508;const ctx=el.getContext('2d');const src=render(cv,w,h,3508);const pad=sheet?0:118,k=Math.min((2480-pad*2)/src.width,(3508-pad*2)/src.height);ctx.drawImage(src,(2480-src.width*k)/2,(3508-src.height*k)/2,src.width*k,src.height*k);pdf.addImage(el.toDataURL('image/png'),'PNG',0,0,210,297);pdf.setProperties({title:name||'Gaia sticker sheet',creator:'Gaia Stickers'});blob=pdf.output('blob');
  }else if(type==='whatsapp'){blob=await whatsapp(cv,w,h);type='webp';}
  else{blob=await blobOf(render(cv,w,h),type==='webp'?'image/webp':'image/png',.94);if(type==='webp'&&blob.type!=='image/webp')throw Error('Your browser cannot encode WebP. Choose PNG instead.');}
  download(blob,base+'.'+type);toast('A little creativity, ready to go.');return blob;
}
export async function shareFile(cv,w,h,name){
  if(!cv.getObjects().length)throw Error('Create a sticker before sharing.');
  const blob=await blobOf(render(cv,w,h,1600)),file=new File([blob],nameOf(name)+'.png',{type:'image/png'});
  if(navigator.canShare?.({files:[file]})){try{await navigator.share({files:[file],title:name||'Made with Gaia Stickers'});}catch(e){if(e.name!=='AbortError')throw e;}}
  else{download(blob,nameOf(name)+'.png');toast('Image downloaded. This browser does not support sharing files to apps.');}
}
