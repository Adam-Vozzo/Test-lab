// Optional local distribution. The app itself runs from ES modules without a build.
// With esbuild available, run node tools/build-studies.mjs from the repository root.
import {createRequire} from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
const {build}=createRequire(import.meta.url)('esbuild');
const dest='qa/studies/play';
fs.mkdirSync(dest,{recursive:true});
const read=file=>fs.readFileSync(file,'utf8');
const inlineAsset=file=>'data:image/webp;base64,'+fs.readFileSync(file).toString('base64');
const script=source=>'<script>'+source.replace(/<\/script/gi,'<\\/script')+'</script>';
const html=name=>read(name).replace(/<link rel="stylesheet" href="\.\/([^"]+)">/g,(_,href)=>'<style>'+read(href)+'</style>')
  .replace(/<link rel="(?:icon|manifest|apple-touch-icon)"[^>]+>/g,'')
  .replace(/<script [^>]*src=[^>]*><\/script>/g,'');
const tone=script(read('vendor/Tone.js').replace(/\/\/# sourceMappingURL=.*$/gm,''));
async function bundle(signal,inline=false){
  const inputs=signal?['app','instrument-menu']:['collection'];
  const result=await build({
    stdin:{contents:inputs.map(id=>"import './"+id+".js';").join('\n'),resolveDir:process.cwd()},
    write:false,minify:true,bundle:true,target:'es2022',format:'iife',legalComments:'inline',
    plugins:[{name:'portable',setup(builder){
      builder.onLoad({filter:/[\\/](?:index|catalog|collection|pwa)\.js$/},({path:file})=>{
        let contents=read(file);
        // File and embedded documents have no worker origin.
        if(file.endsWith('pwa.js'))contents=contents.replace("'serviceWorker' in navigator && window.isSecureContext","false");
        if(inline){
          if(file.endsWith('catalog.js'))contents=contents.replace(/load:\(\)=>import\('[^']+'\)/g,'load:()=>{}');
          if(file.endsWith('collection.js')){
            contents=contents.replace('studyLibrary(INSTRUMENTS,instrumentEntries())','studyLibrary(INSTRUMENTS,instrumentEntries(),false)');
            // The sandbox has no persistent origin. Keep its edits across instrument switches.
            contents="const localStorage=(()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}})();\n"+contents;
            contents=contents.replace(/^\s*if\(location.hash!==.*history.replaceState.*$/m,'')
              .replace("let initial=location.hash.slice(1);",`$('collection-list').addEventListener('click',e=>{
                const link=e.target.closest('a[data-instrument]'); if(!link)return;
                e.preventDefault(); if(link.dataset.instrument!==currentId)loadInstrument(link.dataset.instrument);
              });let initial='cellular';`);
          }
        }
        return {contents,loader:'js'};
      });
    }}]
  });
  let source=result.outputFiles[0].text;
  for(const asset of ['instrument-menu.webp','instrument-studies.webp']){
    source=source.replaceAll('./'+asset,inline&&asset==='instrument-menu.webp'?'':inlineAsset(asset));
  }
  const template=html(signal?'index.html':'collection.html');
  return template.replace('<html lang="en">',signal?'<html lang="en">':'<html lang="en" data-studies>')
    .replace('</body>',()=> (inline?'':tone)+script(source)+'</body>');
}
const write=(name,content)=>{
  fs.writeFileSync(dest+'/'+name,content);
  console.log(name,Buffer.byteLength(content));
};
write('collection.html',await bundle(false));
write('index.html',await bundle(true));
// Mount the same playing surface in a bounded browsing context. Its visual viewport
// and media queries now match the actual size of the instrument inside the chat.
const scene=await bundle(false,true);
write('inline.html',`<!doctype html><html><head><meta charset="utf-8"><style>
  iframe{display:block;border:none;border-radius:var(--radius,10px);width:100%;height:486px}
  @media(max-width:540px){iframe{height:670px}}
</style></head><body><iframe title="Play eleven DUO instrument studies" allow="autoplay"></iframe>`+
script("document.querySelector('iframe').srcdoc=new TextDecoder().decode(Uint8Array.from(atob('"+Buffer.from(scene).toString('base64')+"'),c=>c.charCodeAt(0)))")+'</body></html>');
