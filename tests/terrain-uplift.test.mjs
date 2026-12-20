import test from 'node:test';
import assert from 'node:assert/strict';
import {definition,mount} from '../instruments/terrain.js';
import {beginStroke,traceStroke,sampleStroke,inkStroke,phrase,readRoute} from '../instruments/terrain-route.js';

const glass={u:.43,v:.23,hold:0},brass={u:.4,v:.57,hold:4},reed={u:.57,v:.56,hold:0},pluck={u:.82,v:.79,hold:0};
const rect={w:540,h:420};

test('distance, rather than pointer report rate, spaces the notes between pigment pools',()=>{
 const direct=sampleStroke([glass,brass,reed]);
 const mid={u:(glass.u+brass.u)/2,v:(glass.v+brass.v)/2,hold:0};
 const dense=sampleStroke([glass,mid,brass,reed]);
 assert.equal(direct.length,10);
 assert.equal(dense.length,direct.length);
 direct.forEach((mark,i)=>{
  assert.ok(Math.hypot(mark.u-dense[i].u,mark.v-dense[i].v)<1e-12);
  assert.equal(mark.hold,dense[i].hold);
 });
 assert.deepEqual(direct[6],brass);
 const brush=beginStroke(glass,0);
 traceStroke(brush,brass,115,120);
 traceStroke(brush,{u:.402,v:.57},250,120); // Finger tremor stays within the pool.
 traceStroke(brush,reed,615,120);
 traceStroke(brush,reed,705,120,true);
 assert.deepEqual(inkStroke([],brush,rect),[direct]);
 const score=phrase([direct,[pluck]]);
 assert.equal(score.length,19);
 assert.equal(score.filter(e=>e?.point).length,11);
 assert.ok(score.slice(7,11).every(e=>!e));
 assert.equal(score[14].rest,true);
 assert.equal(score[16].point,pluck);
});

test('redrawing backwards between two marks replaces that span and preserves adjacent pitches, holds and breaks',()=>{
 const original=[sampleStroke([glass,brass,reed]),[pluck]];
 const saved=structuredClone(original);
 const revised=inkStroke(original,{points:[original[0][6],{u:.3,v:.42,hold:1},original[0][2]]},rect);
 assert.deepEqual(original,saved);
 assert.deepEqual(revised[0].slice(0,3),original[0].slice(0,3));
 assert.deepEqual(revised[0].slice(-4),original[0].slice(-4));
 assert.ok(revised[0].some(p=>p.u===.3&&p.hold===1));
 assert.deepEqual(revised[1],[pluck]);
 const retimed=inkStroke(revised,{points:[{...pluck,hold:2}]},rect);
 assert.equal(retimed[1][0].hold,2);
 assert.equal(original[1][0].hold,0);
});

test('saved routes round-trip without shared references and reject malformed or excessive data',()=>{
 const route=[[glass,brass,reed],[pluck]];
 const restored=readRoute(JSON.parse(JSON.stringify(route)));
 assert.deepEqual(restored,route);
 restored[0][0].u=.1;
 assert.equal(route[0][0].u,.43);
 for(const invalid of [null,{},[null],[[]],[[{}]],[[{...reed,v:Infinity}]],[[{...glass,hold:1.5}]],
  [[{...reed,u:-.02}]],[[{...brass,hold:1e4}]],Array(25).fill([glass]),[Array(193).fill(glass)]]){
  assert.deepEqual(readRoute(invalid),[]);
 }
 assert.equal(inkStroke([Array(192).fill(glass)],{points:[reed]},rect),null);
});

// Small host with an explicit audio clock and no GPU. Only frame() may consume
// a scheduled visual, even when an entire bar is submitted ahead of time.
function instrument(t){
 const before={document:globalThis.document,window:globalThis.window};
 const viewport={width:1180,height:760};
 const context=new Proxy({},{get:(obj,k)=>obj[k]||(()=>{})});
 class Element{
  style={};children=[];handlers={};
  constructor(tag){this.tag=tag;}
  getContext(){return context;}
  getBoundingClientRect(){return {left:0,top:0,...viewport};}
  append(el){this.children.push(el);}
  setAttribute(){}remove(){}focus(){}
  addEventListener(name,fn){this.handlers[name]=fn;}
  emit(type,x,y,timeStamp,id=1){
   this.handlers[type]({clientX:x,clientY:y,pointerType:'touch',pointerId:id,timeStamp,preventDefault(){}});
  }
 }
 globalThis.window={devicePixelRatio:1};
 globalThis.document={createElement:tag=>new Element(tag),createElementNS(){throw new Error('No GPU');}};
 const host=new Element('div'),calls=[],cancelled=[],statuses=[],snapshot={time:0,rms:0};
 const state={bpm:120,root:50,playing:true,sound:{...definition.defaultSound},appearance:{...definition.defaultAppearance}};
 const api={state,reducedMotion:true,noteName:String,quantize:n=>50+n,toast(){},save(){},setStatus:text=>statuses.push(text),
  noteOn(){},noteOff(){},noteUpdate(){},noteCancel:id=>cancelled.push(id),
  audio:{snapshot:()=>snapshot,pulse:(id,note,voice,when,gate)=>calls.push({id,note,voice,when,gate})}};
 const controller=mount(host,api),canvas=host.children.find(el=>el.tag==='canvas');
 const button=text=>host.children.at(-1).children.find(el=>el.textContent===text).emit('click');
 t.after(()=>{controller.destroy();Object.assign(globalThis,before);});
 return {controller,calls,canvas,button,snapshot,state,cancelled,viewport,statuses};
}

test('Brass lands in the same pitch bin across pointer rounding errors without widening the bin or rounding continuous pitch',t=>{
 const {controller,calls,state}=instrument(t);
 const widths=[580,334,456];
 const points=[.399999995,.400000018,...widths.flatMap(w=>[.4-1/w,.4+1/w])].map(u=>({...brass,u,hold:0}));
 controller.setData({route:[points]});
 points.forEach((_,i)=>controller.onStep(i,i*.125));
 assert.deepEqual(calls.map(c=>c.note),[58,58,57,58,57,58,57,58]);
 state.sound.pitchSnap=false;controller.setPlaying(true);
 controller.onStep(0,2);
 assert.equal(calls.at(-1).note,state.root+points[0].u*20+(1-points[0].v)*12);
});

test('the footer follows due notes and rests, yields to a live finger and clears a paused rest',t=>{
 const {controller,canvas,snapshot,statuses}=instrument(t);
 controller.setData({route:[[glass,brass,reed]]});
 for(let i=0;i<9;i++)controller.onStep(i,1+i*.125);
 function at(time){snapshot.time=time;controller.frame(time);return statuses.at(-1);}
 assert.equal(at(.95),undefined);
 assert.match(at(1),/^62 · Glass · Cutoff \d+ Hz$/);
 assert.match(at(1.125),/^58 · Brass · Cutoff \d+ Hz$/);
 canvas.emit('pointerdown',120,165,1234);
 const live=statuses.at(-1);
 assert.doesNotMatch(live,/Brass|Reed/);
 assert.match(live,/Cutoff \d+ Hz$/);
 assert.equal(at(1.765),live);
 canvas.emit('pointerup',120,165,1240);
 assert.match(at(1.8),/^59 · Reed · Cutoff \d+ Hz$/);
 assert.equal(at(1.875),'REST');
 controller.setPlaying(false);
 assert.equal(statuses.at(-1),'');
});

test('legacy data retains the original figure eight and gates, an edited route has one attack per pool and two rests per lift',t=>{
 const {controller,calls,snapshot,viewport}=instrument(t);
 const old={yaw:1.25,pitch:-.7,zoom:5,selected:{u:.21,v:.1}};
 controller.setData(old);
 assert.deepEqual(controller.getData(),old);
 for(let i=0;i<16;i++)controller.onStep(i,1+i*.125);
 for(let i=0;i<16;i++){
  const a=i/16*Math.PI*2;
  assert.equal(calls[i].note,50+Math.floor((.5+Math.cos(a)*.26)*10)+4*Math.floor((1-(.5+Math.sin(2*a)*.22))*3));
  assert.equal(calls[i].gate,.125*.7);
  assert.equal(calls[i].voice.release,.8);
  assert.equal(calls[i].voice.gain,.7);
 }
 calls.length=0;
 const saved={...old,route:[[glass,brass,reed],[pluck]]};
 controller.setData(saved);
 for(let i=0;i<12;i++)controller.onStep(i,4+i*.125);
 assert.deepEqual(calls.map(v=>v.voice.region),['Glass','Brass','Reed','Pluck']);
 assert.deepEqual(calls.map(v=>v.voice.gain),[1,1,1,1]);
 assert.deepEqual(calls.map(v=>v.voice.velocity),[1,1,.84,1]);
 assert.deepEqual(calls.map(v=>v.when),[4,4.125,4.75,5.125]);
 assert.ok(calls[1].gate>.5);
 assert.ok(calls[3].gate<.07);
 for(const {when,gate,voice} of calls)assert.ok(when+gate+voice.release<=(when<5?4.875:5.25));
 assert.ok(calls[0].voice.attack<calls[1].voice.attack);
 assert.deepEqual(controller.getData(),saved);
 snapshot.time=4.625;controller.frame(1);
 assert.deepEqual(controller.getData().selected,{u:.4,v:.57});
 Object.assign(viewport,{width:390,height:844});snapshot.time=4.75;controller.frame(2);
 assert.deepEqual(controller.getData().selected,{u:.57,v:.56});
 assert.deepEqual(controller.getData().route,saved.route);
 controller.setPlaying(false);controller.setPlaying(true);controller.onStep(0,6);
 assert.equal(calls.at(-1).voice.region,'Glass');
});

test('only completed brush strokes change a route, and edits take effect at the next pass',t=>{
 const {controller,canvas,button,cancelled,calls}=instrument(t);
 controller.setData({route:[[glass,brass]]});
 controller.onStep(0,1);
 button('Paint route');
 canvas.emit('pointerdown',180,150,0);canvas.emit('pointermove',320,290,120);
 canvas.emit('pointercancel',320,290,180);
 assert.deepEqual(controller.getData().route,[[glass,brass]]);
 assert.deepEqual(cancelled,['geo-1']);
 canvas.emit('pointerdown',470,425,200);canvas.emit('pointerup',470,425,600);
 const saved=controller.getData();
 assert.equal(saved.route.length,2);
 assert.equal(saved.route[1][0].hold,3);
 button('Study');
 for(let i=1;i<=8;i++)controller.onStep(i,1+i*.125);
 assert.deepEqual(calls.map(v=>v.when),[1,1.125,2]);
 assert.equal(calls[1].voice.region,'Brass');
 assert.equal(calls[2].gate,.125*.7);
 button('Undo');assert.deepEqual(controller.getData().route,saved.route);
 button('Done');canvas.emit('pointerdown',260,210,700);canvas.emit('pointerup',260,210,800);
 assert.deepEqual(controller.getData().route,saved.route);
});
