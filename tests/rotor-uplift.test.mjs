import test from 'node:test';
import assert from 'node:assert/strict';
import {definition,mount,rotorLayout} from '../instruments/rotor.js';
import {TAU} from '../instruments/kit.js';

// Exercise the actual pointer bindings and transport without a browser clock.
function instrument(t){
 const width=1280,height=720,layout=rotorLayout(width,height);
 const labels=[],rects=[],sources=new Map(),notes=[],patches=[];
 const ctx=new Proxy({
  createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
  createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}}),
  fillText(text){labels.push(text);},fillRect(...args){rects.push(args);}
 },{get:(o,k)=>o[k]??(()=>{})});
 function canvas(){return Object.assign(new EventTarget(),{
  style:{},setAttribute(){},focus(){},remove(){},getContext:()=>ctx,
  getBoundingClientRect:()=>({left:0,top:0,width,height})
 });}
 const globals={window:{devicePixelRatio:1},document:{createElement:canvas},devicePixelRatio:1};
 for(const [name,value]of Object.entries(globals)){
  const prior=Object.getOwnPropertyDescriptor(globalThis,name);
  globalThis[name]=value;
  t.after(()=>{if(prior)Object.defineProperty(globalThis,name,prior);else delete globalThis[name];});
 }
 let target;
 const sound={...definition.defaultSound};
 const api={
  state:{bpm:120,appearance:{},sound},quantize:d=>50+d,noteName:m=>String(m),
  noteOn:(id,m)=>sources.set(id,m),noteUpdate:(id,m)=>sources.set(id,m),
  noteOff:id=>sources.delete(id),noteCancel:id=>sources.delete(id),
  save(){},setStatus(){},setSound(patch){patches.push(patch);Object.assign(sound,patch);},
  audio:{
   time:0,snapshot(){return{time:this.time,rms:0,voices:[]};},
   pulse(id,midi,options,when,duration){
    const tuning=[];
    notes.push({id,midi,options,when,duration,tuning});
    return {carrier:{detune:{
     setValueAtTime:(v,t)=>tuning.push([v,t]),linearRampToValueAtTime:(v,t)=>tuning.push([v,t])
    }}};
   }
  }
 };
 const ctrl=mount({append(el){target=el;}},api);
 t.after(()=>ctrl.destroy());
 function send(type,id,[x,y]){
  const e=Object.assign(new Event(type),{pointerId:id,clientX:x,clientY:y,pressure:.5,pointerType:'touch'});
  target.dispatchEvent(e);
 }
 function frame(time){
  api.audio.time=time;rects.length=labels.length=0;
  ctrl.frame(time,.02);
 }
 const {left}=layout;
 const cell=i=>[left.x+8+(left.w-16)*(i+.5)/16,left.y+left.h-18];
 const polar=(side,r,a)=>{const d=layout[side];return[d.x+d.r*r*Math.cos(a),d.y+d.r*r*Math.sin(a)];};
 const sector=i=>polar('pitch',.91,ctrl.getData().phase+(i+.5)*TAU/12-TAU/4);
 return{api,sound,sources,patches,notes,ctrl,cell,polar,sector,send,frame,labels,rects,layout};
}

test('all six collars grab without a jump, own their band, and reverse through the seam',t=>{
 const {polar,send,sound,patches,sources}=instrument(t);
 for(const [side,key,r,a]of [
  ['pitch','detune',1.1,Math.PI-.1],['pitch','gate',.6,-.44],
  ['spectrum','ratio',.82,-.1],['spectrum','resonance',.82,Math.PI-.1],
  ['spectrum','echo',1.14,-.12],['spectrum','release',1.14,Math.PI-.12]
 ]){
  const before={...sound},p=polar(side,r,a);
  patches.length=0;
  send('pointerdown',1,p);
  send('pointermove',1,polar(side,.38,a));
  assert.equal(patches.length,0,key);
  send('pointermove',1,polar(side,.4,a+.34));
  assert(sound[key]>before[key],key);
  assert.deepEqual(Object.keys(patches[0]),[key]);
  send('pointermove',1,p);
  assert.deepEqual(sound,before);
  send('pointercancel',1,p);
  assert.equal(sources.size,0);
 }
});

test('fractional travel survives tiny moves and the spindle re-anchors without a half-turn',t=>{
 const {polar,send,sound}=instrument(t);
 const point=a=>polar('spectrum',.83,a);
 send('pointerdown',1,point(-1));
 for(let i=1;i<=14;i++)send('pointermove',1,point(-1+i*.01));
 assert.equal(sound.ratio,1.75);
 send('pointermove',1,polar('spectrum',0,0));
 send('pointermove',1,point(2.3));
 assert.equal(sound.ratio,1.75);
 for(let i=1;i<=8;i++)send('pointermove',1,point(2.3+i*.5));
 assert.equal(sound.ratio,6);
 send('pointermove',1,point(6.14));
 assert.equal(sound.ratio,5.75);
});

test('armed writes audition and commit in either release order, while taps only mute',t=>{
 const {ctrl,sector,cell,send,frame,notes,sources}=instrument(t);
 ctrl.setData({phase:1.23});
 for(const first of [1,2]){
  const i=first,target=first+8;
  send('pointerdown',1,cell(i));
  const held=ctrl.getData();frame(first);
  assert.equal(ctrl.getData().phase,held.phase);
  send('pointerdown',2,sector(0));
  send('pointermove',2,sector(target));
  assert.equal(sources.get('rotor-2'),50+target);
  assert.deepEqual(ctrl.getData().cells,held.cells);
  for(const id of [first,3-first])send('pointerup',id,id===1?cell(i):sector(target));
  const data=ctrl.getData();
  assert.deepEqual(data.cells[i],{degree:target,chord:null});
  assert.equal(data.muted[i],false);
  assert.equal(sources.size,0);
 }
 for(let i=0;i<2;i++){
  send('pointerdown',1,cell(1));send('pointerup',1,cell(1));
  assert.equal(ctrl.getData().muted[1],i===0);
  assert.equal(ctrl.getData().cells[1].degree,9);
 }
 ctrl.setPlaying(true);ctrl.onStep(0,4);ctrl.onStep(2,4.25);
 assert.equal(notes.at(-1).midi,59);
});

test('drag to write, chord writing, cancelled edits and mute state round-trip independently',t=>{
 const {ctrl,cell,polar,send,sector,sources}=instrument(t);
 const start=ctrl.getData(),ring=sector(7);
 send('pointerdown',1,cell(0));send('pointermove',1,ring);send('pointercancel',1,ring);
 assert.deepEqual(ctrl.getData(),start);
 send('pointerdown',1,cell(0));send('pointermove',1,ring);send('pointerup',1,ring);
 const chord=polar('pitch',.17,TAU/4);
 send('pointerdown',1,cell(5));send('pointerdown',2,chord);
 assert.equal(sources.size,3);
 send('pointerup',2,chord);send('pointerup',1,cell(5));
 const saved=ctrl.getData();
 assert.deepEqual(saved.cells[0],{degree:7,chord:null});
 assert.deepEqual(saved.cells[5],{degree:7,chord:'7th'});
 assert.equal(saved.muted[5],false);
 send('pointerdown',1,cell(0));send('pointerdown',2,sector(2));ctrl.cancel();
 send('pointerup',2,sector(2));send('pointerup',1,cell(0));
 assert.deepEqual(ctrl.getData(),saved);
 assert.equal(sources.size,0);
 ctrl.setData(start);ctrl.setData(saved);assert.deepEqual(ctrl.getData(),saved);
 saved.cells[0].degree=99;saved.muted[0]=true;
 assert.equal(ctrl.getData().cells[0].degree,7);assert.equal(ctrl.getData().muted[0],false);
});

test('legacy scores keep their original single-note phrase and mute mask',t=>{
 const {ctrl,notes}=instrument(t);
 const muted=Array(16).fill(false);muted[6]=true;
 ctrl.setData({phase:-.25,meshPhase:2,muted});
 const data=ctrl.getData();
 assert.deepEqual(data.muted,muted);
 assert.equal(data.phase,TAU-.25);
 ctrl.setPlaying(true);
 for(let i=0;i<32;i++)ctrl.onStep(i%16,1+i/8);
 assert.deepEqual(notes.map(n=>n.midi-50),[0,4,7,9,2,7,11,0,2,9,7,4,11,7,2]);
 assert(notes.every(n=>n.duration===.2));
 ctrl.setData({cells:[{degree:13,chord:'constructor'}],muted});
 assert.deepEqual(ctrl.getData().cells[0],{degree:0,chord:null});
});

test('the opening doubles its upper note, resolves on the audio clock and shows rests on time',t=>{
 const {ctrl,api,notes,frame,layout,rects,labels}=instrument(t);
 const marker=()=>rects.find(([x,y,w,h])=>y===layout.left.y+layout.left.h-33&&h===2)?.[0];
 assert.equal(notes.length,0);
 ctrl.setPlaying(true);ctrl.onStep(0,1);ctrl.onStep(2,1.25);
 assert.deepEqual(notes.map(n=>n.midi),[50,53,54,54]);
 assert(notes.every(n=>n.when===1&&n.duration===.8));
 assert.deepEqual(notes[2].tuning,[[-10,1],[4,2]]);
 assert.deepEqual(notes[3].tuning,[[18,1],[4,2]]);
 assert(notes[2].options.pan<0&&notes[3].options.pan>0);
 frame(.94);assert.equal(marker(),undefined);
 frame(1);const first=marker();assert(Number.isFinite(first));
 assert(labels.includes('SUS / 145'));assert(labels.includes('TWIST COLLARS'));
 api.reducedMotion=true;const data=ctrl.getData();
 frame(1.26);assert(marker()>first);assert.deepEqual(ctrl.getData(),data);
 ctrl.setPlaying(false);frame(1.3);assert.equal(marker(),undefined);
 ctrl.setPlaying(true);ctrl.onStep(0,4);assert.equal(notes[4].id,'rotor-seq-0');
});
