// Records raw master output from every instrument with Play running.
// Usage: npm start, then
//   node tools/sound-census/record.mjs <output dir> [base URL] [id,id,...]
//   python3 tools/sound-census/analyze.py <output dir>
// Every node connected to the audio destination is tapped, so Signal's engine,
// the collection engine and external grain voices are all captured as heard.
import {createRequire} from 'module';const require=createRequire('/');let pw;try{pw=require('playwright')}catch{pw=(await import('playwright')).default}
import fs from 'fs';
const {chromium}=pw;const out=process.argv[2];const base=process.argv[3]||'http://127.0.0.1:4173';const only=process.argv[4]?.split(',');
const ids=only||['signal','relay','cellular','census','swarm','graticule','waveform','geo','hand','structure','granular','terrain','phase-volume','milkdrop','receiver','roses','rotor','vesicle','telemetry','undercrypt','crawl'];
const init=()=>{const orig=AudioNode.prototype.connect;window.__cap={chunks:[],on:false,sr:0};
AudioNode.prototype.connect=function(dest,...a){const r=orig.call(this,dest,...a);try{if(dest instanceof AudioDestinationNode&&!this.__tap){const ctx=this.context;if(!ctx.__sp){const sp=ctx.createScriptProcessor(4096,2,2);sp.onaudioprocess=e=>{if(!window.__cap.on)return;const l=e.inputBuffer.getChannelData(0),rr=e.inputBuffer.getChannelData(1),m=new Float32Array(l.length);for(let i=0;i<l.length;i++)m[i]=(l[i]+rr[i])/2;window.__cap.chunks.push(m);};const z=ctx.createGain();z.gain.value=0;orig.call(sp,z);orig.call(z,ctx.destination);ctx.__sp=sp;window.__cap.sr=ctx.sampleRate;}this.__tap=true;orig.call(this,ctx.__sp);}}catch(e){}return r;};};
const b=await chromium.launch({args:['--no-sandbox','--disable-webgl','--autoplay-policy=no-user-gesture-required']});
for(const id of ids){const ctx=await b.newContext({viewport:{width:1280,height:800},serviceWorkers:'block'});await ctx.addInitScript(init);const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.goto(id==='signal'?base+'/index.html':`${base}/collection.html#${id}`);await p.waitForTimeout(2000);
await p.locator('#play').click().catch(e=>errs.push('noplay'));await p.waitForTimeout(1200);
await p.evaluate(()=>{window.__cap.chunks=[];window.__cap.on=true});await p.waitForTimeout(10000);
const r=await p.evaluate(()=>{window.__cap.on=false;const n=window.__cap.chunks.reduce((s,c)=>s+c.length,0),a=new Float32Array(n);let o=0;for(const c of window.__cap.chunks){a.set(c,o);o+=c.length}const u=new Uint8Array(a.buffer);let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode.apply(null,u.subarray(i,i+32768));return {sr:window.__cap.sr,b64:btoa(s)}});
const buf=Buffer.from(r.b64,'base64');fs.writeFileSync(`${out}/${id}.f32`,buf);fs.writeFileSync(`${out}/${id}.sr`,String(r.sr));console.log(id,r.sr,buf.length/4,errs.slice(0,2).join('|'));await ctx.close();}
await b.close();
