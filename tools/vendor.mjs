// Commit vendor outputs: production has no Node dependency or CDN boot requirement.
import { build } from 'esbuild';
import { copyFile, mkdir, readFile, writeFile, readdir } from 'node:fs/promises';
await mkdir('static/vendor', { recursive:true });
await writeFile('static/vendor/fabric.mjs',(await readFile('node_modules/fabric/dist/index.min.mjs','utf8')).replace(/\/\/# sourceMappingURL=.*$/gm,''));
await build({stdin:{contents:"export { jsPDF } from 'jspdf';",resolveDir:process.cwd()},bundle:true,format:'esm',minify:true,outfile:'static/vendor/pdf.mjs'});
// Keep ONNX external so its own import.meta.url resolves local WASM correctly.
await build({stdin:{contents:"export { removeBackground } from '@imgly/background-removal';",resolveDir:process.cwd()},bundle:true,format:'esm',minify:true,external:['onnxruntime-web'],outfile:'static/vendor/bg.mjs'});
let bg = await readFile('static/vendor/bg.mjs','utf8');
bg = bg.replaceAll('"onnxruntime-web"','"./ort.mjs"');
await writeFile('static/vendor/bg.mjs',bg);
await copyFile('node_modules/onnxruntime-web/dist/ort.bundle.min.mjs','static/vendor/ort.mjs');
const fonts=[['dm-sans','dm-sans-latin-400-normal.woff2','dm-sans.woff2'],['dm-serif-display','dm-serif-display-latin-400-normal.woff2','dm-serif.woff2']];
for (const [pkg,src,dst] of fonts) await copyFile('node_modules/@fontsource/'+pkg+'/files/'+src,'static/vendor/'+dst);
const pkgs=['fabric','jspdf','@imgly/background-removal','onnxruntime-web','@fontsource/dm-sans','@fontsource/dm-serif-display','lodash-es','ndarray','iota-array','is-buffer','zod'];
let licenses='Gaia Stickers vendor notices\n===========================\n';
for(const pkg of pkgs){
  const dir='node_modules/'+pkg;const json=JSON.parse(await readFile(dir+'/package.json','utf8'));
  licenses+='\n'+pkg+' '+json.version+'\n';
  for(const n of await readdir(dir))if(/^licen[sc]e/i.test(n))licenses+=await readFile(dir+'/'+n,'utf8');
}
await writeFile('static/vendor/NOTICE.txt',licenses);
