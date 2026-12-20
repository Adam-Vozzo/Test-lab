import test from 'node:test';
import assert from 'node:assert/strict';
import {definition as original,RAIN_FALL} from '../instruments/roses.js';
import {definition,collectRain,rainLayout,mount} from '../instruments/roses-rain.js';

test('Rain has its own controls, defaults and storage identity with the same glass synthesizer',()=>{
  assert.equal(definition.id,'roses-rain');
  assert.equal(original.id,'roses');
  assert.notEqual(definition.defaultSound,original.defaultSound);
  assert.equal(definition.defaultSound.waveform,original.defaultSound.waveform);
  assert.equal(definition.defaultSound.waveform,'roses');
  assert.ok(!definition.soundControls.some(c=>c.key==='growthVoice'));
  assert.ok(original.soundControls.some(c=>c.key==='growthVoice'));
});

test('Every flower collects its own drops, tips into a descending triplet and springs back',()=>{
  const fill=new Uint8Array(5);
  for(let i=0;i<3;i++){
    const hit=collectRain(fill,1,8);
    assert.equal(hit.length,1);
    assert.equal(hit[0].detune,-29*i);
  }
  collectRain(fill,4,13);
  const run=collectRain(fill,1,8);
  assert.deepEqual(run.map(n=>n.degree),[8,7,6,5]);
  assert.deepEqual(run.map(n=>n.offset),[0,.083,.166,.249]);
  assert.equal(fill[1],0);
  assert.equal(fill[4],1);
  assert.equal(Math.abs(collectRain(fill,1,8)[0].detune),0);
});

test('Print reflows above the buds in portrait, keeping the controls on paper',()=>{
  for(const [w,h] of [[320,560],[374,756],[828,326],[1180,754],[960,962]]){
    const {buds,bloom,steps,gauge,wind,tall}=rainLayout(w,h);
    assert.equal(tall,w/h<1.12);
    if(tall)assert.ok(bloom.y+bloom.r<buds[0].y-buds[0].r*2);
    else assert.ok(bloom.x-bloom.r>buds[4].x+buds[4].r);
    assert.ok(buds[0].x-gauge.x>40);
    for(const p of [...buds,...steps])assert.ok(p.x>0&&p.x<w&&p.y>0&&p.y<h);
    assert.ok(wind.x+wind.width<w&&wind.y+12<h);
    assert.ok(steps[0].y>gauge.bottom);
  }
});

function session(t) {
  const listeners=new Map(),events=[];
  const host={append(){}};
  const canvas={style:{},setAttribute(){},remove(){},getContext:()=>({setTransform(){}}),
    getBoundingClientRect:()=>({width:390,height:760,left:0,top:0}),
    addEventListener:(name,fn)=>listeners.set(name,fn),focus(){}};
  globalThis.document={createElement:()=>canvas};
  globalThis.window={devicePixelRatio:3};
  t.after(()=>{delete globalThis.document;delete globalThis.window;});
  const sound={...definition.defaultSound,bedLevel:0};
  const controller=mount(host,{state:{sound,bpm:120},quantize:degree=>degree,save(){},
    audio:{now:0,pulse:(id,midi,options,when,duration)=>events.push({id,midi,options,when,duration})}});
  t.after(()=>controller.destroy());
  const emit=(name,point)=>listeners.get('pointer'+name)({pointerId:6,clientX:point.x,clientY:point.y,preventDefault(){}});
  return {events,sound,controller,emit};
}

test('Transport and spill timing work without a single drawn frame, with stable rests and restart',t=>{
  const {events,sound,controller}=session(t);
  controller.setData({pattern:Array(16).fill(2)});
  const play=()=>{
    controller.setPlaying(true);
    for(let i=0;i<16;i++)controller.onStep(i,i/8);
    controller.setPlaying(false);
    return events.splice(0);
  };
  const a=play();
  assert.equal(a[0].when,RAIN_FALL);
  assert.equal(a[3].options.detune,-87);
  assert.ok(Math.abs(a[6].when-a[3].when-.249)<.00001);
  assert.equal(a[6].midi,a[3].midi-3);
  assert.deepEqual(play().map(n=>n.when),a.map(n=>n.when));
  controller.setData({pattern:Array(16).fill(-1)});
  assert.deepEqual(play(),[]);
  controller.setData({pattern:Array(16).fill(2)});
  sound.rainDensity=0;assert.deepEqual(play(),[]);
});

test('Cancelled edits restore the pattern and saved scores are defensive copies',t=>{
  const {emit,controller}=session(t);
  const p=rainLayout(390,760).steps[3],before=controller.getData();
  emit('down',p);emit('cancel',p);assert.deepEqual(controller.getData(),before);
  emit('down',p);emit('up',p);assert.equal(controller.getData().pattern[3],-1);
  controller.setData(before);before.pattern[3]=-1;
  assert.notEqual(controller.getData().pattern[3],-1);
});
