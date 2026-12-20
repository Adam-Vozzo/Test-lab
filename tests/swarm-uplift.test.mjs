import test from 'node:test';
import assert from 'node:assert/strict';
import {definition,mount,circuitWind,gustPoint,windBend,migrateSession} from '../instruments/swarm.js';
import {noteName} from '../instruments/kit.js';

function fixture(t,gusts=true){
  const saved={document:globalThis.document,window:globalThis.window};
  const viewport={width:1252,height:720,left:0,top:0},rings=[],labels=[];
  const gradient=()=>({addColorStop(){}});
  const context=new Proxy({
    createLinearGradient:gradient,createRadialGradient:gradient,
    arc(x,y,r){if(r>=15&&r<=25)rings.push([x,y]);},
    fillText(...args){labels.push(args);}
  },{get:(target,key)=>target[key]??(()=>{})});
  class Element extends EventTarget {
    style={};children=[];
    append(el){this.children.push(el);}
    remove(){} setAttribute(){} focus(){}
    getBoundingClientRect(){return viewport;}
    getContext(){return context;}
  }
  globalThis.document={createElement:()=>new Element(),createElementNS(){throw Error('No WebGL');}};
  globalThis.window={devicePixelRatio:1};
  t.mock.timers.enable({apis:['setTimeout']});
  const host=new Element(),events=[],pulses=[];
  const audio={now:0,sources:new Map(),pulse:(...args)=>pulses.push(args),noteUpdate:(...args)=>events.push(['update',...args]),
    snapshot:()=>({time:audio.now,rms:0,voices:[...audio.sources.keys()].map(id=>({id,level:.08}))})};
  const state={bpm:120,hold:false,sound:{...definition.defaultSound},appearance:{...definition.defaultAppearance,layoutGap:16}};
  const api={state,audio,quantize:i=>50+[0,2,3,5,7,9,10][i%7]+12*Math.floor(i/7),noteName,save(){},setStatus(){},reducedMotion:true,
    noteOn:(...args)=>events.push(['on',...args]),noteUpdate:audio.noteUpdate,
    noteOff:id=>events.push(['off',id]),noteCancel:id=>events.push(['cancel',id])};
  const controller=mount(host,api),canvas=host.children[0];
  if(gusts){
    Object.assign(state.sound,{gusts:true,attack:.008,decay:.12,sustain:.48,release:.24,cutoff:1850,resonance:1.8});
    controller.setData({steps:[0,2,4,3,4,6,5,7,2,0,3,4,7,4,1,3],enabled:Array.from({length:16},(_,i)=>[0,2,5,7,8,11,14].includes(i))});
  }
  t.after(()=>{controller.destroy();Object.assign(globalThis,saved);});
  function pointer(type,x,y,id=1,pointerType='touch'){
    canvas.dispatchEvent(Object.assign(new Event('pointer'+type),{pointerType,pointerId:id,button:0,clientX:x,clientY:y}));
  }
  function tick(ms){audio.now=Math.round((audio.now*1000)+ms)/1000;t.mock.timers.tick(ms);}
  function resize(width,height){
    Object.assign(viewport,{width,height});rings.length=0;labels.length=0;
    controller.frame(audio.now,.016);
  }
  return {controller,pointer,tick,state,events,pulses,canvas,audio,resize,rings,labels};
}

test('only the untouched gust opening migrates to the original score',t=>{
  const {state,controller}=fixture(t);
  const {gusts,...oldVoice}=state.sound;
  const saved={sound:{...oldVoice,gain:.24,pan:0,glide:.025},data:controller.getData(),bpm:118};
  assert.equal(migrateSession(saved).data,undefined);
  assert.equal(migrateSession(saved).bpm,118);
  const tuned={...saved,sound:{...saved.sound,decay:.25}};
  assert.equal(migrateSession(tuned),tuned);
  saved.data.enabled[1]=true;
  assert.equal(migrateSession(saved),saved);
});

test('the original sixteen-note saw phrase and its stereo motion are the default',t=>{
  const {controller,pulses,state}=fixture(t,false);
  assert.deepEqual(controller.getData().steps,[2,4,6,4,1,3,5,7,4,2,5,3,6,4,1,3]);
  assert.equal(state.sound.gusts,false);
  for(let i=0;i<16;i++)controller.onStep(i,2+i/8);
  assert.equal(pulses.length,16);
  pulses.forEach(([,note,voice,when,gate],i)=>{
    assert.equal(voice.pan,Math.sin(i*.7)*.35);
    assert.equal(when,2+i/8);
    assert.deepEqual([voice.attack,voice.release,voice.cutoff,voice.gain,gate],[.018,.9,2400,.095,.175]);
  });
});

test('launch and softer octave answer use the same clock at slow and fast tempos, without painting',t=>{
  const {controller:c,pulses,state}=fixture(t);
  for(const bpm of [40,112,220]){
    state.bpm=bpm;c.onStep(0,2);
    const [launch,gust]=pulses.splice(0);
    assert.equal(launch[3],2);assert.equal(gust[3],2+60/bpm*.85);
    assert.equal(gust[1],launch[1]+12);
    assert.ok(gust[2].gain<launch[2].gain&&gust[2].attack>launch[2].attack);
    assert.ok(gust[2].pan>launch[2].pan);
  }
  state.appearance.windCoupling=0;c.onStep(0,3);
  assert.equal(pulses.length,1);assert.equal(pulses[0][0],'swarm-seq-0');
});

test('open switches preserve pitches, skip both sounds, and round-trip old and new scores',t=>{
  const {controller:c,pointer,pulses,canvas}=fixture(t),opening=c.getData();
  assert.equal(opening.enabled.filter(Boolean).length,7);
  pointer('down',72,175);pointer('move',73,174);pointer('up',73,174);
  const edited=c.getData();assert.equal(edited.enabled[0],false);assert.deepEqual(edited.steps,opening.steps);
  c.onStep(0,0);assert.equal(pulses.length,0);
  pointer('down',72,175);pointer('up',72,175);assert.deepEqual(c.getData(),opening);
  c.setData({steps:opening.steps});assert.ok(c.getData().enabled.every(Boolean));
  c.setData(edited);assert.deepEqual(c.getData(),edited);
  canvas.dispatchEvent(Object.assign(new Event('keydown'),{key:'Enter'}));assert.deepEqual(c.getData(),opening);
});

test('a stroke from a lamp fills skipped pads, and cancelling only undoes its own work',t=>{
  const {controller:c,pointer}=fixture(t),initial=c.getData();
  pointer('down',72,175);pointer('cancel',72,175);assert.deepEqual(c.getData(),initial);
  pointer('down',72,175);pointer('move',173,110);pointer('up',173,110);
  assert.deepEqual(c.getData().steps.slice(0,4),[0,1,3,4]);
  assert.ok(c.getData().enabled.slice(0,4).every(Boolean));
  pointer('down',106,78);pointer('move',173,78);
  pointer('down',139,62,2);pointer('up',139,62,2);pointer('cancel',173,78);
  assert.deepEqual(c.getData().steps.slice(0,4),[0,1,7,4]);
});

test('phone touch taps have 8 px of room around a lamp while nearby pitches and strokes stay exact',t=>{
  const {controller:c,resize,pointer}=fixture(t);
  resize(374,764); // 390 × 844 viewport, canvas inset 8 px
  const initial=c.getData();
  const tap=(y,type='touch')=>{pointer('down',53,y,1,type);pointer('up',53,y,1,type);};
  tap(152);assert.equal(c.getData().enabled[0],false);assert.equal(c.getData().steps[0],0);
  tap(168);assert.deepEqual(c.getData(),initial);
  tap(145);assert.equal(c.getData().steps[0],1);assert.equal(c.getData().enabled[0],true);
  c.setData(initial);tap(152,'mouse');assert.equal(c.getData().steps[0],1);
  c.setData(initial);pointer('down',53,152);pointer('move',111,152);pointer('up',111,152);
  assert.deepEqual(c.getData().steps.slice(0,4),[1,1,1,1]);
  assert.ok(c.getData().enabled.slice(0,4).every(Boolean));
});

test('a latched ring and caption follow the field across rotation without retuning the source',t=>{
  const {pointer,resize,events,state,audio,rings,labels,tick}=fixture(t);
  state.hold=true;state.appearance.streakCount=600;
  resize(374,764);pointer('down',187,542);pointer('up',187,542);
  const [,id,midi,options]=events[0];assert.equal(midi,62);assert.equal(Math.round(options.cutoff),1936);
  audio.sources.set(id,{midi,options:{...options}});tick(1000);
  for(const [w,h,x,y]of [[374,764,187,542],[1252,720,929.228,299.466],[1152,740,855.328,306.731],[374,764,187,542]]){
    resize(w,h);assert.equal(rings.length,1);
    assert.ok(Math.hypot(rings[0][0]-x,rings[0][1]-y)<.01);
    assert.ok(labels.some(([name,lx,ly])=>name==='D4'&&Math.hypot(lx-x,ly-y+27)<.01));
    assert.ok(labels.some(([text])=>text==='D4  ·  1936 Hz  ·  HELD'));
  }
  audio.sources.get(id).options.cutoff=2580;resize(1252,720);
  assert.ok(labels.some(([text])=>text==='D4  ·  2580 Hz  ·  HELD'));
  assert.deepEqual(events.map(e=>e[0]),['on','off']);
  state.hold=false;audio.sources.clear();resize(1252,720);
  assert.equal(rings.length,0);assert.ok(!labels.some(([text])=>text.includes('HELD')));
});

test('each held pitch bends at arrival and returns to its latest dragged pitch even without frames',t=>{
  const {controller:c,pointer,tick,events}=fixture(t);
  c.onStep(0,0);pointer('down',940,300);pointer('down',1050,260,2);
  const base=events[0][2];
  tick(424);assert.equal(events.length,2);pointer('cancel',1050,260,2);
  tick(1);assert.equal(events.at(-1)[1],'swarm-1');assert.ok(events.at(-1)[2]<base);
  const bend=events.at(-1)[2]-base;
  pointer('move',1010,300);const dragged=events.at(-1)[2];assert.notEqual(dragged,base+bend);
  tick(71);assert.ok(Math.abs(events.at(-1)[2]-(dragged-bend))<1e-8);
  assert.deepEqual(events.filter(e=>e[1]==='swarm-2').map(e=>e[0]),['on','cancel']);
  assert.equal(events.filter(e=>e[0]==='on').length,2);
});

test('latched notes return on pause and no pending bend survives panic',t=>{
  const {controller:c,pointer,tick,events,state}=fixture(t);state.hold=true;
  pointer('down',940,300);pointer('up',940,300);const base=events[0][2];
  c.onStep(2,0);tick(425);assert.ok(events.at(-1)[2]>base);
  c.setPlaying(false);assert.deepEqual(events.at(-1),['update','swarm-1',base]);
  c.onStep(2,.6);c.cancel();const count=events.length;tick(1500);assert.equal(events.length,count);
  assert.deepEqual(events.at(-1),['cancel','swarm-1']);
});

test('opposing gusts bow to opposite sides, with the same arrival edge for motion and bend',()=>{
  const inlet={x:.5,y:1},eye={x:.5,y:.5};
  for(const direction of [-1,1]){
    const e={when:3.1,travel:60/112*.85,duration:.07,cutoff:2000,resonance:2,spread:7,direction,bend:direction*.8};
    const at=e.when+e.travel;
    assert.equal(circuitWind(e,at-.001),null);assert.equal(circuitWind(e,at).age,0);
    assert.equal(windBend([e],at-.001).bend,0);assert.equal(windBend([e],at).bend,e.bend);
    assert.equal(windBend([e],at+e.duration).bend,0);
    assert.deepEqual(gustPoint(inlet,eye,e,0),inlet);assert.deepEqual(gustPoint(inlet,eye,e,1),eye);
    assert.equal(Math.sign(gustPoint(inlet,eye,e,.5).x-eye.x),direction);
  }
});
