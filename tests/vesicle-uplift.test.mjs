import test from 'node:test';
import assert from 'node:assert/strict';
import {definition,mount,vesicleChirp,vesicleCurrent,vesicleDegree,vesicleFilm,vesicleSweep} from '../instruments/vesicle.js';
import {splitLayout} from '../instrument-layout.js';

test('Larger bubbles ring lower and rise more slowly across the playable register',()=>{
 for(let midi=43;midi<98;midi++){
  const low=vesicleFilm(midi),high=vesicleFilm(midi+1);
  assert.ok(low.radius>high.radius&&low.tension<high.tension&&low.rise>high.rise);
 }
 for(const x of [0,.5,1])assert.ok(vesicleDegree(x,1.5)<vesicleDegree(x,.55));
 const chirps=[];
 const audio={pulse(id,midi,sound,when,gate){
  const event={id,midi,sound,when,gate};
  chirps.push(event);
  return {start:when,carrier:{detune:{linearRampToValueAtTime(cents,t){Object.assign(event,{cents,t});}}}};
 }};
 for(const midi of [50,65])vesicleChirp(audio,'pop',midi,definition.defaultSound,.6,-.3,12.25);
 for(const e of chirps){
  assert.equal(e.sound.detune,0);assert.equal(e.sound.pan,-.3);
  assert.equal(e.cents,1200);assert.equal(e.t,e.when+e.gate);
  assert.ok(e.gate+e.sound.release<.11);
 }
 assert.ok(chirps[0].t>chirps[1].t);
 // All host voices may be busy with held notes.
 assert.doesNotThrow(()=>vesicleChirp({pulse:()=>null},'pop',60,definition.defaultSound,.5,0,1));
});

test('The three notes can be swept in either direction without skipping or repeating an entry',()=>{
 for(const [w,h] of [[1252,720],[374,764],[816,316],[304,560]]){
  const {right}=splitLayout(w,h,{layoutGap:16},{pad:8,stackPortrait:true});
  const notes=vesicleCurrent(right,[0,4,9],degree=>({0:50,4:57,9:65})[degree]);
  const [a,b,c]=notes,hit=(from,to)=>vesicleSweep(notes,from,to).map(n=>n.i);
  assert.ok(a.r>b.r&&b.r>c.r);
  assert.deepEqual(hit(a,a),[0]);assert.deepEqual(hit(a,c),[1,2]);
  assert.deepEqual(hit(c,a),[1,0]);
  assert.deepEqual(hit(b,{x:b.x+1,y:b.y}),[]);
  assert.deepEqual(hit({x:a.x,y:a.y+55},{x:c.x,y:c.y+55}),[]);
 }
});

// Exercise the mounted instrument with its real pointer bindings and 2-D fallback.
function fixture(t){
 const rect={left:0,top:0,width:1252,height:720},events=[],pulses=[],status=[];
 const gradient={addColorStop(){}};
 const ctx=new Proxy({createImageData:()=>({data:new Uint8ClampedArray(4)}),measureText:()=>({width:30}),
  createLinearGradient:()=>gradient,createRadialGradient:()=>gradient},{get:(o,k)=>o[k]??(()=>{})});
 const globals={window:{devicePixelRatio:1},devicePixelRatio:1,document:{createElement(){
  return Object.assign(new EventTarget(),{style:{},setAttribute(){},getBoundingClientRect:()=>rect,
   getContext:()=>ctx,focus(){},remove(){},clientWidth:rect.width,clientHeight:rect.height});
 }}};
 for(const [k,v] of Object.entries(globals)){
  const previous=Object.getOwnPropertyDescriptor(globalThis,k);
  Object.defineProperty(globalThis,k,{value:v,configurable:true});
  t.after(()=>previous?Object.defineProperty(globalThis,k,previous):delete globalThis[k]);
 }
 t.mock.method(console,'warn',()=>{});
 let canvas;
 const state={sound:{...definition.defaultSound},appearance:{layoutGap:16},bpm:112};
 const audio={now:0,pulse(id,midi,options,when,gate){pulses.push({id,midi,options,when,gate});},
  snapshot:()=>({time:audio.now,rms:0})};
 const api={audio,state,quantize:d=>50+d,noteName:n=>'note'+n,setStatus:text=>status.push(text),save(){},
  setSound:patch=>Object.assign(state.sound,patch),reducedMotion:true};
 for(const kind of ['noteOn','noteOff','noteCancel','noteUpdate'])api[kind]=(id,midi)=>events.push({kind,id,midi});
 const controller=mount({append(c){if(c.className==='instrument-canvas')canvas=c;}},api);
 t.after(()=>controller.destroy());
 const pointer=(type,p,id=1)=>canvas.dispatchEvent(Object.assign(new Event('pointer'+type),{pointerId:id,clientX:p.x,clientY:p.y}));
 const {left,right}=splitLayout(rect.width,rect.height,state.appearance,{pad:8,stackPortrait:true});
 const egg=x=>({x:left.x+left.w*x,y:left.y+left.h*.5});
 return {audio,api,controller,pointer,egg,right,events,pulses,status};
}

test('Egg releases store independent scale degrees. Cancellation and inflation leave the phrase intact',t=>{
 const {api,controller,pointer,egg,right,events}=fixture(t);
 const legacy={degree:-1,current:{x:.12,y:.25},pose:{yaw:.22,pitch:-.3}};
 controller.setData(legacy);assert.deepEqual(controller.getData(),legacy);
 pointer('down',egg(.5));pointer('cancel',egg(.5));
 assert.equal(events.at(-1).kind,'noteCancel');assert.equal(controller.getData().trap,undefined);
 for(const x of [.32,.68,.5]){pointer('down',egg(x));pointer('up',egg(x));}
 const data=controller.getData();assert.deepEqual(data.trap,{degrees:[4,10,7],next:0});
 controller.setData(legacy);controller.setData(JSON.parse(JSON.stringify(data)));
 assert.deepEqual(controller.getData(),data);
 api.setSound({bubbleSize:1.5});
 const [a,,c]=vesicleCurrent(right,data.trap.degrees,api.quantize);
 events.length=0;pointer('down',a);pointer('move',c);pointer('down',a,2);pointer('cancel',a,2);pointer('up',c);
 assert.deepEqual(events.filter(e=>e.kind==='noteOn').map(e=>e.midi),[54,60,57,54]);
 assert.deepEqual(events.slice(-2).map(e=>[e.kind,e.id]),[['noteCancel','vesicle-touch-2'],['noteOff','vesicle-touch-1']]);
 assert.deepEqual(controller.getData().trap,data.trap);
});

test('A floating bubble keeps a negative degree across size changes and small finger movement',t=>{
 const {api,controller,pointer,right,events,audio}=fixture(t);
 const p={x:right.x+22,y:right.y+right.h*.51};
 api.setSound({bubbleSize:1.5});
 pointer('down',p);pointer('up',p);
 assert.equal(events[0].midi,48);
 for(let i=1;i<=5;i++){audio.now=i*.04;controller.frame(audio.now,.04);}
 api.setSound({bubbleSize:.55});
 pointer('down',p);pointer('move',{x:p.x+2,y:p.y});
 assert.equal(events.at(-1).midi,48);
 pointer('up',p);
 pointer('down',p);
 assert.equal(events.at(-1).midi,52);
 pointer('cancel',p);
});

test('The Play phrase uses the trapped notes, keeps rests and shows an attack only when heard',t=>{
 const {controller,pulses,status,audio}=fixture(t);
 controller.setData({trap:{degrees:[7,1,4],next:2}});
 controller.setPlaying(true);
 for(let step=0;step<16;step++)controller.onStep(step,1+step*.125);
 const notes=pulses.filter(e=>!e.id.includes('pop'));
 assert.deepEqual(notes.map(e=>e.midi),[57,51,54,51,54,51]);
 assert.deepEqual(notes.map(e=>e.when),[1,1.25,1.5,2,2.5,2.75]);
 assert.ok(new Set(notes.map(e=>e.options.velocity)).size>2);
 assert.deepEqual(pulses.filter(e=>e.id.includes('pop')).map(e=>e.when),notes.map(e=>e.when));
 audio.now=1.1;controller.frame(1.1,.016);assert.match(status.at(-1),/^note57 /);
 audio.now=1.23;controller.frame(1.23,.016);assert.match(status.at(-1),/^note57 /);
 audio.now=1.3;controller.frame(1.3,.016);assert.match(status.at(-1),/^note51 /);
 controller.setPlaying(false);audio.now=3;controller.frame(3,.016);assert.match(status.at(-1),/^note51 /);
 controller.setPlaying(true);controller.onStep(0,4);assert.equal(pulses.at(-1).midi,57);
});
