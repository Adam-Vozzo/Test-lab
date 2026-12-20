import test from 'node:test';
import assert from 'node:assert/strict';
import {definition,mount} from '../instruments/structure.js';

// Exercise the same pointer and scheduler entry points as the collection host.
globalThis.window={devicePixelRatio:1};
globalThis.matchMedia=()=>({matches:true});
globalThis.document={createElement:()=>canvas(),createElementNS(){throw Error('Canvas fallback');}};
function canvas(){
  const listeners=new Map(),labels=[],gradient={addColorStop(){}};
  const context=new Proxy({fillText:text=>labels.push(text)}, {get:(obj,key)=>obj[key]??(()=>gradient)});
  return {style:{},labels,setAttribute(){},getContext:()=>context,focus(){},remove(){},
    getBoundingClientRect:()=>({left:0,top:0,width:900,height:600}),
    addEventListener(type,fn){listeners.set(type,fn);},removeEventListener(type){listeners.delete(type);},
    emit(type,position,row,timeStamp,id=1,samples=[]){
      const point=(x,y,t)=>({clientX:444*(.47+.48*x),clientY:600*(.59+.345*y/7),timeStamp:t});
      listeners.get(type)({...point(position,row,timeStamp),pointerId:id,pointerType:'touch',preventDefault(){},
        getCoalescedEvents:()=>samples.map(args=>point(...args))});
    }};
}
function setup(){
  const on=[],off=[],cancelled=[],pulses=[],children=[];
  const state={sound:{...definition.defaultSound},appearance:{...definition.defaultAppearance},bpm:112,scale:'dorian'};
  const audio={now:3,voices:[],snapshot(){return {time:this.now,voices:this.voices};},
    pulse:(id,midi,sound,when,duration)=>pulses.push({id,midi,sound,when,duration})};
  const controller=mount({append:el=>children.push(el)},{state,audio,quantize:d=>50+d,noteName:String,
    noteOn:(id,midi,sound)=>on.push({id,midi,sound}),noteOff:id=>off.push(id),noteCancel:id=>cancelled.push(id),
    setStatus(){},save(){}});
  return {controller,state,audio,on,off,cancelled,pulses,...children[0]};
}

test('a single upward event schedules crossed strings in order, interpolating position and time',()=>{
  const f=setup();
  f.emit('pointerdown',.2,7,100);
  f.audio.now+=.098;
  f.emit('pointermove',.9,0,198);
  assert.deepEqual(f.on.map(n=>n.midi),[50,51,52,53,54,55,56,57]);
  for(const [i,{sound}] of f.on.entries()){
    assert.ok(Math.abs(sound.tablePosition-(.2+i*.1))<1e-6);
    assert.ok(Math.abs(sound.when-(i===0?3:3.098+.014*(i-1)))<1e-6);
    assert.ok(sound.minGate>=sound.attack);
  }
  f.emit('pointerup',.9,0,198);
  assert.deepEqual(f.off,f.on.map(n=>n.id));
  f.controller.cancel();
  assert.deepEqual(f.cancelled,f.on.filter(n=>n.sound.when>f.audio.now).map(n=>n.id));
  f.controller.destroy();
});

test('fast strokes are stronger, separate even at one timestamp and still cancel independently under Hold',()=>{
  const f=setup();f.state.hold=true;
  f.emit('pointerdown',.5,0,0);f.emit('pointermove',.5,7.01,0);
  f.emit('pointerdown',.5,0,0,2);f.emit('pointermove',.5,7.01,550,2);
  assert.equal(f.on.length,16);
  const fast=f.on.slice(0,8),slow=f.on.slice(8);
  assert.deepEqual(fast.map(n=>n.midi),[57,56,55,54,53,52,51,50]);
  for(let i=1;i<8;i++){
    assert.ok(fast[i].sound.when>fast[i-1].sound.when);
    assert.ok(fast[i].sound.velocity>slow[i].sound.velocity);
  }
  assert.ok(fast[7].sound.when<slow[7].sound.when&&slow[7].sound.when<=3.12);
  f.emit('pointercancel',.5,7,551);f.emit('lostpointercapture',.5,7,551);
  assert.deepEqual(f.cancelled,fast.map(n=>n.id));
  f.emit('pointerup',.5,7,552,2);assert.deepEqual(f.off,slow.map(n=>n.id));
  f.controller.destroy();
});

test('coalesced turns and the last segment on pointerup keep each crossing and reuse each source',()=>{
  const f=setup();
  f.emit('pointerdown',.8,.04,0);
  f.emit('pointermove',.4,1.5,85,1,[[.8,2.4,45]]);
  f.emit('pointerup',.2,.95,100);
  assert.deepEqual(f.on.map(n=>n.midi),[57,56,55,55,56]);
  assert.equal(f.on[2].id,f.on[3].id);
  assert.equal(f.on[1].id,f.on[4].id);
  assert.equal(new Set(f.off).size,3);
  f.controller.destroy();
});

test('centre and bridge picks excite distinct partials without retuning or changing shared controls',()=>{
  const f=setup(),before={...f.state.sound};
  f.emit('pointerdown',.5,3,1);f.emit('pointerdown',.95,3,20,2);
  const [a,b]=f.on.map(note=>note.sound);
  assert.equal(f.on[0].midi,f.on[1].midi);
  assert.ok(b.attack<a.attack&&b.release<a.release&&b.cutoff>a.cutoff&&b.index>a.index);
  const centre=a.tableCoefficients(a.tablePosition),bridge=b.tableCoefficients(b.tablePosition);
  assert.ok(Math.abs(centre.imag[2])<1e-6&&Math.abs(bridge.imag[2])>.2);
  assert.ok(Math.abs(centre.imag[1]-8/Math.PI**2)<1e-6);
  assert.notEqual(centre.key,bridge.key);
  assert.deepEqual(f.state.sound,before);
  f.state.sound.waveform='sine';f.emit('pointerdown',.5,3,40,3);
  assert.equal(f.on[2].sound.waveform,'sine');
  f.controller.destroy();
});

test('the two-bar opening plays every editable block once, starts with a falling brush and waits for the bass',()=>{
  const f=setup(),saved=f.controller.getData(),tick=60/f.state.bpm/4;
  f.controller.setData(saved);f.controller.setPlaying(true);
  for(let i=0;i<32;i++)f.controller.onStep(i%16,3+i*tick);
  assert.deepEqual(f.pulses.map(n=>n.midi),saved.pattern.map(n=>n+50));
  assert.equal(f.pulses.length,16);
  assert.deepEqual(f.pulses.slice(0,4).map(n=>n.midi),[57,54,52,50]);
  assert.equal(f.pulses[0].when,3);assert.equal(f.pulses[3].when,3+3*tick);
  assert.ok(f.pulses[2].when<3+tick);
  assert.ok(f.pulses.every((n,i)=>!i||n.when>f.pulses[i-1].when));
  assert.ok(f.pulses[3].sound.release>f.pulses[0].sound.release);
  f.controller.setPlaying(false);f.controller.setPlaying(true);f.controller.onStep(0,15);
  assert.equal(f.pulses[16].midi,57);
  f.controller.destroy();
});

test('legacy scores keep the exact sixteenth grid, camera and pitches after saving again',()=>{
  const f=setup(),pattern=Array.from({length:16},(_,i)=>i-5),camera={yaw:.2,pitch:.44,zoom:1.35};
  f.controller.setData({pattern,camera});f.controller.setData(f.controller.getData());
  for(let i=0;i<16;i++)f.controller.onStep(i,10+i*.1);
  assert.deepEqual(f.pulses.map(n=>n.when),pattern.map((_,i)=>10+i*.1));
  assert.deepEqual(f.pulses.map(n=>n.midi),pattern.map(n=>50+n));
  assert.deepEqual(f.controller.getData().camera,camera);
  f.controller.destroy();
});

test('reduced-motion fallback reports the sounding crossing, never a queued future string',()=>{
  const f=setup();
  f.emit('pointerdown',.5,0,0);f.emit('pointermove',.9,2.1,42);
  f.audio.voices=f.on.map(({id,midi,sound})=>({id,midi,started:sound.when,level:.1}));
  const render=()=>{f.labels.length=0;f.controller.frame(f.audio.now,.016);return f.labels.filter(s=>s.includes('STRUM')||s.includes('%'));};
  assert.deepEqual(render(),['↕ STRUM','SOFT · 50%']);
  f.audio.now+=.04;
  assert.deepEqual(render(),['↓ STRUM','BRIGHT · 88% · 20 ms']);
  f.audio.voices=[];assert.deepEqual(render(),['↕ STRUM']);
  f.controller.destroy();
});
