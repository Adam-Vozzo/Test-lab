// Records raw master output from every instrument with Play running.
// Usage: npm start, then
//   node tools/sound-census/record.mjs <output dir> [base URL] [id,id,...]
//   python3 tools/sound-census/analyze.py <output dir>
// Every node connected to the audio destination is tapped, so Signal's engine,
// the collection engine and external grain voices are all captured as heard.
import {createRequire} from 'module';
const require=createRequire(import.meta.url);
let pw;
try{pw=require('playwright')}catch{pw=require('playwright-core')}
import {INSTRUMENTS} from '../../instruments/catalog.js';
import fs from 'fs';
const {chromium}=pw;const out=process.argv[2];const base=process.argv[3]||'http://127.0.0.1:4173';const only=process.argv[4]?.split(',');
const ids=only||INSTRUMENTS.map(instrument=>instrument.id);
fs.mkdirSync(out,{recursive:true});
const init=()=>{
 const original=AudioNode.prototype.connect;
 const capture=window.__cap={chunks:[],on:false,sr:0};
 const contexts=new WeakMap(),tapped=new WeakSet();
 // Keep audio collection off the animation thread. A ScriptProcessor can
 // replay entire buffers when a complex frame blocks the main thread.
 async function makeTap(ctx){
  const program=`
   class Meter extends AudioWorkletProcessor {
    constructor(){super();this.block=new Float32Array(2048);this.offset=0;}
    process(inputs){
     const mono=inputs[0][0];
     if(!mono)return true;
     this.block.set(mono,this.offset);
     this.offset+=mono.length;
     if(this.offset===this.block.length){
      this.port.postMessage(this.block,[this.block.buffer]);
      this.block=new Float32Array(2048);this.offset=0;
     }
     return true;
    }
   }
   registerProcessor('census-meter',Meter);
  `;
  const url=URL.createObjectURL(new Blob([program],{type:'text/javascript'}));
  try{await ctx.audioWorklet.addModule(url)}finally{URL.revokeObjectURL(url)}
  const tap=new AudioWorkletNode(ctx,'census-meter',{channelCount:1,channelCountMode:'explicit',numberOfOutputs:0});
  capture.sr=ctx.sampleRate;
  tap.port.onmessage=event=>{if(capture.on)capture.chunks.push(event.data)};
  return tap;
 }
 AudioNode.prototype.connect=function(dest,...args){
  const result=original.call(this,dest,...args);
  if(dest instanceof AudioDestinationNode&&!tapped.has(this)){
   tapped.add(this);
   if(!contexts.has(this.context))contexts.set(this.context,makeTap(this.context));
   contexts.get(this.context).then(tap=>original.call(this,tap)).catch(e=>{capture.error=String(e)});
  }
  return result;
 };
};
const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-webgl','--autoplay-policy=no-user-gesture-required']});
for(const id of ids){const ctx=await b.newContext({viewport:{width:1280,height:800},serviceWorkers:'block'});await ctx.addInitScript(init);const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.goto(id==='signal'?base+'/index.html':`${base}/collection.html#${id}`);await p.waitForTimeout(2000);
await p.locator('#play').click().catch(e=>errs.push('noplay'));await p.waitForTimeout(1200);
await p.evaluate(()=>{window.__cap.chunks=[];window.__cap.on=true});await p.waitForTimeout(10000);
const r=await p.evaluate(()=>{window.__cap.on=false;const n=window.__cap.chunks.reduce((s,c)=>s+c.length,0),a=new Float32Array(n);let o=0;for(const c of window.__cap.chunks){a.set(c,o);o+=c.length}const u=new Uint8Array(a.buffer);let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode.apply(null,u.subarray(i,i+32768));return {sr:window.__cap.sr,b64:btoa(s)}});
if(!r.sr||!r.b64)throw new Error(id+" capture failed: "+await p.evaluate(()=>__cap.error||"no samples"));
const buf=Buffer.from(r.b64,'base64');fs.writeFileSync(`${out}/${id}.f32`,buf);fs.writeFileSync(`${out}/${id}.sr`,String(r.sr));console.log(id,r.sr,buf.length/4,errs.slice(0,2).join('|'));await ctx.close();}
await b.close();
