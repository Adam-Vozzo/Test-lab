import test from 'node:test';
import assert from 'node:assert/strict';
import {definition,mount,waveformCarrier,waveformTransfer} from '../instruments/waveform.js';

function instrument(t,width=1180,height=760){
 const saved={document:globalThis.document,window:globalThis.window};
 const viewport={left:0,top:0,width,height},events={},cards=[],labels=[],prints=[],pulses=[],direct=[],cancelled=[],released=[];
 let time=0,path=[];
 const gradient=()=>({addColorStop(){}});
 const pen=new Proxy({
  createLinearGradient:gradient,createRadialGradient:gradient,
  beginPath(){path=[];},moveTo(x,y){path.push(y);},lineTo(x,y){path.push(y);},
  stroke(){if(this.strokeStyle==='#fff6e7')cards.push(path);},fillText(text){labels.push(text);}
 },{get:(o,k)=>o[k]??(()=>{})});
 const canvas={style:{},setAttribute(){},focus(){},remove(){},getBoundingClientRect:()=>viewport,
  addEventListener(name,fn){events[name]=fn;},getContext:()=>pen};
 globalThis.window={devicePixelRatio:1};
 globalThis.document={createElement:()=>canvas};
 const stopHandle=()=>({stopped:false,stop(){this.stopped=true;}});
 const context={
  sampleRate:48000,
  createBuffer(channels,n){const pcm=new Float32Array(n);return {pcm,getChannelData:()=>pcm};},
  createBufferSource(){return {...stopHandle(),connect(){},disconnect(){},start(when){this.when=when;prints.push(this);}};},
  createBiquadFilter(){return {frequency:{},connect(){},disconnect(){}};}
 };
 const state={bpm:120,sound:{...definition.defaultSound},appearance:{...definition.defaultAppearance},playing:true};
 const audio={
  context,output:{},start:async()=>true,snapshot:()=>({time,rms:0}),
  pulse(id,midi,options,when,duration){
   const voice={id,midi,options,when,duration,carrier:stopHandle(),modulator:stopHandle()};
   pulses.push(voice);return voice;
  }
 };
 const api={audio,state,reducedMotion:true,quantize:d=>50+d,noteName:String,save(){},setSound:p=>Object.assign(state.sound,p),
  noteOn:(...args)=>direct.push(args),noteUpdate(){},noteOff:id=>released.push(id),noteCancel:id=>cancelled.push(id)};
 const player=mount({append(){}},api);
 t.after(()=>{player.destroy();Object.assign(globalThis,saved);});
 return {state,audio,player,prints,pulses,direct,released,cancelled,viewport,cards,labels,
  frame(now){time=now;cards.length=labels.length=0;player.frame(now,.016);},
  touch(type,x,y,id=1){events['pointer'+type]({clientX:x,clientY:y,pointerId:id,pressure:.5,preventDefault(){}});}
 };
}

test('engraved carriers and dispatched voices rotate together through every oscillator, including pulse',t=>{
 const f=instrument(t),waves=['sine','triangle','sawtooth','square'];
 const data=f.player.getData();
 data.steps[3]={note:4,shape:3,active:true};
 f.player.setData(data);
 const engravings=new Map();
 for(let i=0;i<4;i++){
  f.state.sound.waveform=waves[i];f.frame(i*3);
  const firstFour=f.cards.slice(0,4).map(path=>path.map(v=>Math.round((v-Math.min(...path))/(Math.max(...path)-Math.min(...path))*100)));
  assert.equal(firstFour.length,4);
  for(let j=0;j<4;j++){
   const expected=waves[(i+j)%4];
   assert.equal(waveformCarrier(waves[i],j),expected);
   if(!i)engravings.set(expected,firstFour[j]);
   else assert.deepEqual(firstFour[j],engravings.get(expected));
   f.player.onStep(j,i*3+j*.125);
  }
  f.frame(i*3+1.2);
  assert.deepEqual(f.pulses.slice(-4).map(p=>p.options.waveform),waves.slice(i).concat(waves.slice(0,i)));
 }
 assert.equal(new Set(engravings.get('square')).size,2);
 const saw=engravings.get('sawtooth');
 assert.equal(saw.filter((y,j)=>j&&y-saw[j-1]>80).length,1,'one steep reset in the saw');
 assert.ok(saw.every((y,j)=>!j||y<saw[j-1]||y-saw[j-1]>80));
 assert.equal(new Set([...engravings.values()].map(path=>String(path))).size,4);
});

test('sideways swipes change only the touched carrier, preserve gates and undo on cancel',t=>{
 const f=instrument(t),initial=f.player.getData();
 f.touch('down',45,680);f.touch('move',8,684);f.touch('up',8,684);
 const edited=f.player.getData();
 assert.deepEqual(edited.steps[0],{...initial.steps[0],shape:3});
 f.touch('down',250,680);f.touch('move',290,685);f.touch('up',290,685);
 assert.deepEqual(f.player.getData().steps[3],{...initial.steps[3],shape:0});
 f.player.setData(edited);
 f.touch('down',45,680);f.touch('move',98,680);f.touch('cancel',98,680);
 assert.deepEqual(f.player.getData(),edited);
 assert.equal(f.pulses.length+f.direct.length+f.prints.length,0);
});

test('on a stacked phone the top paper edits steps and the exposed lower surface sends a delayed, cancellable note',async t=>{
 const f=instrument(t,390,844);
 f.touch('down',32,87);f.touch('up',32,87);
 assert.equal(f.player.getData().steps[0].active,false);
 f.touch('down',195,510);await Promise.resolve();f.frame(.2);
 assert.equal(f.direct.length+f.prints.length,0);
 f.touch('cancel',195,510);f.frame(2);
 assert.equal(f.direct.length+f.prints.length,0);
 f.touch('down',195,510);await Promise.resolve();f.frame(3.2);
 assert.equal(f.direct.length,1);
 assert.equal(f.prints.length,1);
 f.touch('cancel',195,510);
 assert.deepEqual(f.cancelled,[f.direct[0][0]]);
 assert.equal(f.prints[0].stopped,true);
});

test('sequenced crossings use the audio clock and never light the receiver early, even after rotation',t=>{
 const f=instrument(t);
 f.player.onStep(0,1);f.player.onStep(1,1.125);f.frame(1.66);
 assert.equal(f.pulses.length,0);
 f.frame(1.7);
 assert.equal(f.pulses[0].when,1.75);
 assert.equal(f.prints[0].when,1.75);
 assert.ok(f.labels.includes('12 BIT · 0 RX'));
 Object.assign(f.viewport,{width:390,height:844});Object.assign(f.state.appearance,{leftWidth:33,rightWidth:55,layoutGap:75});
 f.frame(1.82);
 assert.deepEqual(f.pulses.map(p=>p.when),[1.75,1.875]);
 assert.ok(f.labels.includes('12 BIT · 1 RX'));
 f.frame(1.9);
 assert.ok(f.labels.includes('12 BIT · 2 RX'));
 const start={x:800,y:600},end={x:100,y:200};
 assert.equal(waveformTransfer(.5,start,end,41,true,.3).x,590);
 assert.equal(waveformTransfer(.5,start,end,41,false,.3).y,480);
});

test('a base change in the lookahead window replaces the queued carrier and pause silences its attack',t=>{
 const f=instrument(t);
 f.player.onStep(1,0);f.frame(.7);
 assert.equal(f.pulses[0].options.waveform,'sawtooth');
 f.state.sound.waveform='square';f.player.update('waveform','sound');
 assert.ok(f.pulses[0].carrier.stopped&&f.prints[0].stopped);
 assert.equal(f.pulses[1].options.waveform,'sine');
 assert.equal(f.pulses[1].when,.75);
 f.player.setPlaying(false);f.frame(1);
 assert.ok(f.pulses.every(p=>p.carrier.stopped&&p.modulator.stopped));
 assert.ok(f.prints.every(p=>p.stopped));
 assert.ok(f.labels.includes('12 BIT · 0 RX'));
});

test('dot size changes the bounded sample-and-hold transient without switching carrier or changing the manual gate',async t=>{
 const f=instrument(t);
 for(const [i,size] of [.5,2.5].entries()){
  f.state.appearance.pointSize=size;f.frame(2*i);
  f.touch('down',820,140);f.touch('up',820,140);await Promise.resolve();
  f.frame(2*i+.75);assert.equal(f.prints.length,i);
  f.frame(2*i+1);assert.equal(f.prints.length,i+1);assert.equal(f.released.length,i);
  f.frame(2*i+1.18);assert.equal(f.released.length,i+1);
 }
 const [small,big]=f.prints.map(source=>source.buffer.pcm);
 assert.ok(small.length<big.length&&big.length<=.061*48000);
 for(const pcm of [small,big]){
  assert.ok(pcm[0]===0&&pcm.at(-1)===0);
  assert.ok(pcm.some(v=>Math.abs(v)>.01));
  assert.ok(pcm.every(v=>Number.isFinite(v)&&Math.abs(v)<.2));
 }
 assert.deepEqual(f.direct.map(call=>call[2].waveform),['triangle','triangle']);
 assert.equal(f.pulses.length,0);
});

test('A–K use the medium-pressure carrier gain and pan, independently of saved host gain and card offsets',async t=>{
 const f=instrument(t);
 f.state.sound.gain=.24;
 f.state.sound.pan=0;
 const score=f.player.getData();
 for(const [i,wave] of ['triangle','sine','sawtooth','square'].entries()){
  f.state.sound.waveform=wave;
  const saved={...f.state.sound};
  f.frame(i*2);
  f.touch('down',895,237);
  await Promise.resolve();
  const chord=Array.from({length:8},(_,degree)=>f.player.keyboardOptions(degree));
  assert.equal(f.direct.length,i,'keyboard options must not trigger their own note');
  assert.equal(f.prints.length,i,'the attack still waits for a physical crossing');
  f.frame(i*2+1.5);
  const [id,midi,touch]=f.direct.at(-1);
  assert.equal(midi,57); // Fixture maps the K degree (7) to 50 + 7.
  assert.equal(touch.waveform,wave);
  assert.equal(touch.pan,-.24);
  assert.equal(touch.gain,.73*(wave==='square'?.68:wave==='sawtooth'?.9:1));
  for(const patch of chord)assert.deepEqual({...saved,...patch},touch);
  assert.equal(f.prints.length,i+1);
  f.touch('up',895,237);
  assert.equal(f.released.at(-1),id);
  assert.deepEqual(f.state.sound,saved);
 }
 assert.deepEqual(f.player.getData(),score);
});

test('compact phone headers keep both gesture cues, a fractional transfer and a three-digit count',t=>{
 const f=instrument(t,374,764);
 f.state.sound.travelBeats=5.37;
 for(let batch=0;batch<2;batch++){
  for(let i=0;i<50;i++)f.player.onStep(0,batch*3);
  f.frame(batch*3+2);
 }
 for(const label of ['DRAG ↔ CRUSH','TAP TO SEND','12 BIT · 100 RX','5.37 BEAT TRANSFER'])assert.ok(f.labels.includes(label),label);
 f.viewport.width=300;f.frame(5.1);
 assert.ok(!f.labels.includes('TAP TO SEND'));
 f.viewport.width=1180;f.frame(5.2);
 assert.ok(f.labels.includes('TOUCH TO SEND')&&f.labels.includes('DRAG ↔ TO CRUSH'));
});
