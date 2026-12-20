import test from 'node:test';
import assert from 'node:assert/strict';
import {definition,mount} from '../instruments/telemetry.js';
import {splitLayout} from '../instrument-layout.js';

const close=(a,b,tolerance=1e-8)=>assert.ok(Math.abs(a-b)<tolerance,`${a} ≠ ${b}`);
const noop=()=>{};

// Exercise the mounted instrument and actual pointer routing with an audio
// clock independent of frame rendering. Retain only the long paper paths.
function instrument(t,width=1252,height=712) {
  let canvas,points=[];
  const pulses=[],notes=[],traces=[],gradient=()=>({addColorStop:noop});
  const ctx={
    setTransform:noop,clearRect:noop,fillRect:noop,roundRect:noop,rect:noop,clip:noop,
    arc:noop,save:noop,restore:noop,fillText:noop,fill:noop,createPattern:noop,
    createLinearGradient:gradient,createRadialGradient:gradient,
    beginPath(){points=[];},moveTo(x,y){points.push([x,y]);},lineTo(x,y){points.push([x,y]);},
    stroke(){if(points.length>150)traces.push({colour:this.strokeStyle,points});}
  };
  const createElement=()=>Object.assign(new EventTarget(),{
    style:{},setAttribute:noop,focus:noop,remove:noop,getContext:()=>ctx,
    getBoundingClientRect:()=>({left:0,top:0,width,height})
  });
  globalThis.document={createElement};
  globalThis.window={devicePixelRatio:1};
  globalThis.Path2D=class {moveTo(){} lineTo(){}};
  const state={bpm:112,playing:true,sound:{...definition.defaultSound},appearance:{...definition.defaultAppearance}};
  const audio={
    now:1,snapshot:()=>({time:audio.now,waveform:new Float32Array(16),voices:[]}),
    pulse(id,midi,options,start,duration){
      const voice={id,midi,options,start,duration,carrier:{stop(){voice.stopped=true;}}};
      pulses.push(voice);
      return voice;
    }
  };
  const api={state,audio,quantize:(degree,octave=0)=>50+degree+12*octave,noteName:String,
    reducedMotion:true,save:noop};
  for(const action of ['noteOn','noteUpdate','noteOff','noteCancel'])api[action]=(...args)=>notes.push([action,...args]);
  const controller=mount({append:node=>{canvas=node;}},api);
  t.after(()=>{
    controller.destroy();
    delete globalThis.document;
    delete globalThis.window;
    delete globalThis.Path2D;
  });
  const {left,right}=splitLayout(width,height,state.appearance,{pad:8});
  const send=(type,id,x,y=.68,area=left)=>canvas.dispatchEvent(Object.assign(new Event(type,{cancelable:true}),{
    pointerId:id,clientX:area.x+area.w*x,clientY:area.y+area.h*y
  }));
  function paper(now){
    audio.now=now;
    traces.length=0;
    controller.frame();
    assert.equal(traces.length,2);
    return traces;
  }
  return {state,audio,controller,pulses,notes,send,paper,left,right,canvas};
}

test('scope chords share their level without retuning earlier fingers or changing the strip',t=>{
  const {send,notes,right}=instrument(t);
  send('pointerdown',1,.3,.4,right);
  const [,id,pitch,first]=notes.at(-1);
  assert.equal(first.velocity,.46);
  send('pointerdown',2,.7,.4,right);
  assert.equal(notes[1][1],id);assert.equal(notes[1][2],pitch);
  close(notes[1][3].velocity,.46/Math.sqrt(2));close(notes[2][3].velocity,notes[1][3].velocity);
  send('pointerup',2,.7,.4,right);
  assert.equal(notes.at(-1)[3].velocity,.46);
  send('pointerup',1,.3,.4,right);
});

test('Interrupted contact edits restore a rest while a full tap writes a beat',t=>{
  const {send,controller}=instrument(t);
  const pos=1.5/8;
  assert.equal(controller.getData().pattern[1],0);
  send('pointerdown',1,pos,.9);
  send('pointercancel',1,pos,.9);
  assert.equal(controller.getData().pattern[1],0);
  send('pointerdown',2,pos,.9);
  send('pointerup',2,pos,.9);
  assert.equal(controller.getData().pattern[1],1);
});

test('Telemetry schedules complete pairs on sounding contacts only, with a shorter, quieter valve',t=>{
  const {controller,pulses,state}=instrument(t);
  for(let i=0;i<16;i++)controller.onStep(i,1+i*15/state.bpm);
  assert.equal(pulses.length,15);
  for(const [i,contact] of [0,2,4,5,6].entries()){
    const [low,valve,ring]=pulses.slice(i*3);
    assert.deepEqual([low.id,valve.id,ring.id],['telemetry-low','telemetry-valve','telemetry-overtone']);
    close(low.start,1+contact*30/112);
    close(valve.start-low.start,20/112);
    assert.equal(valve.start,ring.start);
    assert.ok(valve.options.velocity<low.options.velocity&&valve.duration<low.duration);
    assert.equal(ring.midi,contact===2||contact===6?65:53);
  }
  assert.ok(pulses[4].options.velocity>pulses[1].options.velocity);
  state.sound.returnLevel=0;
  controller.onStep(0,4);
  assert.deepEqual(pulses.slice(15).map(v=>v.id),['telemetry-low']);
});

test('Legacy scores retain capped lag, imported timing is bounded and edited timing follows tempo',t=>{
  const {controller,state,pulses}=instrument(t);
  const old={pattern:[2,1,1,0,2,0,0,0],degree:10,harmonic:5};
  controller.setData(old);
  assert.deepEqual(controller.getData(),{...old,returnPhase:null});
  function interval(bpm){
    state.bpm=bpm;controller.onStep(0,1);
    return pulses.at(-2).start-pulses.at(-3).start;
  }
  close(interval(40),.145);
  close(interval(220),15/220);
  controller.setData({...old,returnPhase:77});
  close(interval(40),25/40);
  close(interval(220),25/220);
  controller.setData({...old,returnPhase:-1});
  close(interval(220),5/220);
  controller.setData({...old,returnPhase:'bad'});
  close(interval(40),.145);
});

test('A phone drag previews timing independently of a held scope, persists on release and cancels cleanly',t=>{
  const {controller,send,pulses,notes,right,state}=instrument(t,374,764);
  send('pointerdown',1,.4,.5,right);
  send('pointerdown',2,.5);
  send('pointermove',2,.235);
  send('pointerdown',3,.9);
  send('pointermove',3,.05);
  send('pointermove',1,.6,.3,right);
  assert.equal(pulses.length,0);
  controller.onStep(0,1);
  close(pulses[1].start-1,10/112);
  close(controller.getData().returnPhase,2/3);
  send('pointercancel',2,.235);
  controller.onStep(0,2);
  close(pulses[4].start-2,20/112);
  send('pointerup',1,.6,.3,right);
  assert.deepEqual(notes.map(n=>n[0]),['noteOn','noteUpdate','noteOff']);
  state.playing=false;
  send('pointerdown',4,.55);
  send('pointermove',4,.42);
  send('pointerup',4,.42);
  assert.equal(pulses.length,9,'a stopped drag auditions just one pair');
  close(pulses[7].start-pulses[6].start,15/112);
  const data=controller.getData();
  close(data.returnPhase,.5);
  controller.setData(JSON.parse(JSON.stringify(data)));
  assert.deepEqual(controller.getData(),data);
  send('pointerdown',5,.6);
  send('pointermove',5,.9);
  controller.cancel();
  send('pointerup',5,.9);
  assert.deepEqual(controller.getData(),data);
  assert.equal(pulses.length,9);
});

const flat=trace=>trace.points.every(([,y])=>y===trace.points[0][1]);
const peakX=trace=>trace.points.reduce((peak,p)=>p[1]<peak[1]?p:peak)[0];

test('The rust peak prints at its scheduled delay and remains there across edits and skipped frames',t=>{
  const {controller,paper,pulses,send,left}=instrument(t);
  controller.onStep(0,1.05);
  assert.ok(paper(1).every(flat));
  const [first,waiting]=paper(1.15);
  assert.ok(!flat(first)&&flat(waiting));
  send('pointerdown',1,.5);
  send('pointermove',1,.23);
  send('pointerup',1,.23);
  const [main,reply]=paper(2.3);
  assert.notEqual(main.colour,reply.colour);
  close(peakX(reply)-peakX(main),(pulses[1].start-pulses[0].start)*(left.w-16)/3,1);
  assert.ok(!flat(reply));
});

test('Focused arrow keys reach straight timing, leave shortcuts alone and respect a live drag',t=>{
  const {controller,canvas,send}=instrument(t);
  const key=(key,ctrlKey=false)=>canvas.dispatchEvent(Object.assign(new Event('keydown',{cancelable:true}),{key,ctrlKey}));
  assert.ok(key('ArrowLeft',true));
  for(let i=0;i<4;i++)assert.equal(key('ArrowLeft'),false);
  close(controller.getData().returnPhase,.5);
  send('pointerdown',1,.5);
  assert.ok(key('ArrowRight'));
  send('lostpointercapture',1,.5);
  close(controller.getData().returnPhase,.5);
  for(let i=0;i<20;i++)key('ArrowRight');
  close(controller.getData().returnPhase,5/6);
});

test('Pausing drops a pending sequence reply and a cancelled tap stops both unsounded valve voices',t=>{
  const {controller,paper,audio,pulses,send,notes}=instrument(t);
  controller.onStep(0,1);
  controller.onStep(4,1.1);
  audio.now=1.04;
  controller.setPlaying(false);
  const [main,reply]=paper(1.55);
  assert.ok(!flat(main)&&flat(reply));
  send('pointerdown',1,.5,.4);
  send('pointercancel',1,.5,.4);
  assert.deepEqual(notes.map(n=>n[0]),['noteOn','noteCancel']);
  assert.ok(pulses.slice(-2).every(v=>v.stopped));
  assert.ok(flat(paper(2)[1]));
  send('pointerdown',2,2.5/8,.9);
  send('pointerup',2,2.5/8,.9);
  assert.equal(controller.getData().pattern[2],0);
  assert.equal(pulses.length,8,'turning an accent into a rest stays silent');
});
