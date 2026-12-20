import test from 'node:test';
import assert from 'node:assert/strict';
import {censusTraversal, definition, mount} from '../instruments/census.js';

// Exercise the real canvas bindings and the same audio-clock callbacks as Play.
function instrument(t) {
  const view={left:0,top:0,width:1180,height:760};
  const calls={notes:[],on:[],update:[],off:[],cancel:[],save:0};
  const canvases=[];
  const context=new Proxy({},{get:(o,key)=>o[key]??(()=>{})});
  class Canvas extends EventTarget {
    style={};
    getBoundingClientRect(){return view;}
    setAttribute(){}
    remove(){}
    focus(){}
    getContext(){return context;}
  }
  const previous={document:globalThis.document,window:globalThis.window};
  globalThis.document={createElement:()=>new Canvas()};
  globalThis.window={devicePixelRatio:1};
  const state={sound:{...definition.defaultSound},appearance:{...definition.defaultAppearance},bpm:120,playing:true};
  let time=0;
  const api={state,reducedMotion:true,quantize:n=>50+n,noteName:String,
    save(){calls.save++;},setSound:value=>Object.assign(state.sound,value),
    noteOn:(...args)=>calls.on.push(args),noteUpdate:(...args)=>calls.update.push(args),
    noteOff:id=>calls.off.push(id),noteCancel:id=>calls.cancel.push(id),
    audio:{snapshot:()=>({time,rms:0}),pulse:(_,midi,options,when,duration)=>calls.notes.push({midi,options,when,duration})}};
  const controller=mount({append:c=>canvases.push(c)},api);
  t.after(()=>{controller.destroy();Object.assign(globalThis,previous);});
  function send(type,x,y,pointerId=1){
    const event=type==='key'?Object.assign(new Event('keydown'),{key:x}):
      Object.assign(new Event('pointer'+type),{clientX:x,clientY:y,pointerType:'touch',pointerId});
    canvases[0].dispatchEvent(event);
  }
  function loop(rotate=false){
    calls.notes=[];controller.setPlaying(false);controller.setPlaying(true);
    for(let i=0;i<32;i++){
      time=i*.125;
      if(rotate&&i===11){
        Object.assign(view,{width:390,height:844});
        Object.assign(state.appearance,{leftWidth:34,rightWidth:55,layoutGap:60});
        controller.frame(time);
      }
      controller.onStep(i%16,time);
      if(rotate&&i%4===1)controller.frame(time);
    }
    return calls.notes;
  }
  return {controller,send,calls,loop};
}
const line={version:3,route:[{u:.05,v:.5},{u:.45,v:.5}]};

test('Census uses identical pitches, attacks, filter, gates and times through a live rotation',t=>{
  const {loop,controller}=instrument(t);
  const original=controller.getData(),first=loop();
  assert.ok(first.length>20);
  assert.ok(original.rests.length>0);
  assert.ok(first.every(hit=>!original.rests.includes(Math.floor(hit.when*8+1e-7))));
  assert.deepEqual(loop(true),first);
  assert.deepEqual(controller.getData(),original);
});

test('Rest drag cuts exact slices, caps the preceding gate, survives restore and can be undone',t=>{
  const {controller,send,calls,loop}=instrument(t);
  controller.setData(line);
  const before=loop();
  send('down',1030,18); // Rest
  send('down',185,288);send('move',232,288);send('up',232,288);
  const saved=controller.getData();
  assert.deepEqual(saved.route,line.route);
  assert.deepEqual(saved.rests,[8,9,10,11]);
  assert.equal(calls.on.length,0);
  const after=loop();
  assert.ok(before.some(h=>h.when>=1&&h.when<1.5));
  assert.ok(!after.some(h=>h.when>=1&&h.when<1.5));
  const prior=after.filter(h=>h.when<1).at(-1);
  assert.ok(prior.when+prior.duration<=1);
  assert.ok(after.filter(h=>h.when<1).every(h=>h.when+h.duration+h.options.release<=1.015));
  assert.deepEqual(after.filter(h=>h.when>1.5),before.filter(h=>h.when>1.5));
  controller.setData(JSON.parse(JSON.stringify(saved)));
  assert.deepEqual(loop(),after);
  send('down',185,288);send('up',185,288);
  assert.deepEqual(controller.getData().rests,[9,10,11]);
  send('down',1120,18); // Undo
  assert.deepEqual(controller.getData(),saved);
});

test('Splicing in reverse pins both ends and keeps the rest of a saved route on its original clock',t=>{
  const {controller,send,loop}=instrument(t);
  controller.setData(line);
  const before=loop();
  send('down',940,18); // Splice, from right to left
  send('down',374,288);send('move',300,110);send('move',251,126);send('up',210,288);
  const edited=controller.getData(),after=loop();
  assert.ok(edited.route.some(p=>p.v<.2));
  assert.ok(edited.route.every((p,i)=>!i||p.t>edited.route[i-1].t));
  assert.ok(after.some(h=>h.options.cutoff>before[0].options.cutoff*2));
  const outside=notes=>notes.filter(h=>h.when<1||h.when>3).map(h=>[h.midi,h.when.toFixed(7)]);
  assert.deepEqual(outside(after),outside(before));
  controller.setData(JSON.parse(JSON.stringify(edited)));
  assert.deepEqual(loop(true),after);
});

test('Splicing through the downbeat takes the short arc and keeps an existing rest',t=>{
  const {controller,send,loop}=instrument(t);
  const route=[{u:.1,v:.25},{u:.4,v:.25},{u:.4,v:.75},{u:.1,v:.75},{u:.1,v:.25}];
  controller.setData({route,rests:[15]});
  const before=loop();
  send('down',940,18);
  send('down',125,200);send('move',80,116);send('up',177,165);
  const data=controller.getData();
  assert.ok(data.route.length>5);
  assert.equal(data.route[0].t,0);assert.equal(data.route.at(-1).t,1);
  assert.equal(data.route[0].u,data.route.at(-1).u);
  assert.deepEqual(data.rests,[15]);
  const middle=notes=>notes.filter(h=>h.when>1&&h.when<3).map(h=>[h.midi,h.when.toFixed(7)]);
  assert.deepEqual(middle(loop()),middle(before));
});

test('Drafts stay out of saves, cancelled edits roll back, and a second finger only auditions',t=>{
  const {controller,send,calls}=instrument(t);
  const start=controller.getData();
  for(const x of [850,940,1030]){
    send('down',x,18);
    send('down',140,200);send('move',240,290);send('move',310,395);
    send('down',720,215,2);send('move',860,240,2);send('up',860,240,2);
    assert.deepEqual(controller.getData(),start);
    send('cancel',310,395);
    assert.deepEqual(controller.getData(),start);
  }
  assert.equal(calls.cancel.length,2);
  assert.equal(calls.off.length,3);
  assert.equal(calls.save,0);
  send('key','ArrowRight');send('key','Enter');
  assert.ok(controller.getData().rests.includes(1));
  send('key','Backspace');
  assert.deepEqual(controller.getData(),start);
});

test('The pen lifts at the fold, resumes on the other plate and follows brightness while held',t=>{
  const {controller,send,calls}=instrument(t);
  send('down',120,95);send('move',120,460);
  const bright=calls.on[0][2],dark=calls.update[0][2];
  assert.ok(bright.index>dark.index&&bright.attack<dark.attack);
  send('move',590,350);
  assert.deepEqual(calls.cancel,[calls.on[0][0]]);
  send('move',720,210);send('up',720,210);
  assert.equal(calls.on.length,2);
  assert.equal(calls.off.length,1);
  assert.ok(controller.getData().route.some(p=>Number.isFinite(p.gap)));
  assert.deepEqual(controller.getData().rests,[]);
});

test('A rest inside a sustained cell rearticulates exactly on its trailing edge',()=>{
  const route=[{u:.10,v:.52},{u:.11,v:.53}];
  const score=censusTraversal(route,undefined,false,new Set([8,9,10,11]));
  assert.deepEqual(score.hits.map(h=>[h.t,h.end]),[[0,.25],[.375,1]]);
});

test('A dense imported zigzag stays within the step voice budget without changing its saved path',t=>{
  const {controller,calls}=instrument(t);
  const route=Array.from({length:120},(_,i)=>({u:i%2?.45:.05,v:.5}));
  controller.setData({route});
  controller.onStep(0,0);
  assert.equal(calls.notes.length,16);
  assert.ok(calls.notes.at(-1).when>.1);
  assert.deepEqual(controller.getData().route,route);
});
