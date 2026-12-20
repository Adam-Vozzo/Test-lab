import test from 'node:test';
import assert from 'node:assert/strict';
import {birthChord,birthEnvelope,definition,lifeStep,mount} from '../instruments/cellular.js';

const quantize=(degree,octave=0)=>50+[0,2,3,5,7,9,10][(degree+7)%7]+12*(octave+Math.floor(degree/7));
const births=[0,8,16].flatMap(y=>Array.from({length:7},(_,x)=>24*y+x));
const low={id:'bass',midi:40,gather:1},high={id:'treble',midi:69,gather:1};

test('the opening follows an eight-generation phrase using only available birth pitches',()=>{
 const lead=Array.from({length:8},(_,i)=>birthChord(births,i+1,quantize)[0].midi);
 assert.deepEqual(lead,[62,65,69,71,69,65,64,60]);
 assert.deepEqual(birthChord(births,9,quantize),birthChord(births,1,quantize));
 assert.deepEqual(birthChord([],1,quantize),[]);
 const sparse=[0,7,14,21,1,2],notes=birthChord(sparse,1,quantize);
 assert.equal(new Set(notes.map(n=>n.i)).size,5);
 assert.equal(new Set(notes.map(n=>n.midi)).size,3);
 for(const {i,midi} of notes){
  assert.ok(sparse.includes(i));
  assert.equal(midi,quantize(i%7,-1));
 }
});

test('assembly draws more notes into the held register and shares the chord across two hands',()=>{
 const play=(...focus)=>birthChord(births,1,quantize,focus);
 assert.equal(play({...low,gather:.4}).filter(n=>n.contact).length,2);
 assert.ok(Math.max(...play(low).map(n=>n.midi))<Math.min(...play(high).map(n=>n.midi)));
 const split=play(low,high);
 assert.deepEqual(split.map(n=>n.contact),['bass','treble','bass','treble','bass']);
 assert.deepEqual(split.slice(0,2).map(n=>n.midi),[40,69]);
 assert.equal(new Set(split.map(n=>n.midi)).size,5);
});

test('births finish their attack and decay before the gate across the transport range',()=>{
 for(const bpm of [40,112,220])for(const lifeDivision of [1,2,8]){
  const sound={...definition.defaultSound,lifeDivision};
  const first=birthEnvelope(sound,bpm,1),last=birthEnvelope(sound,bpm,8);
  for(const {gate,attack,decay,release} of [first,last]){
   assert.ok(attack>=.002&&decay>=.005&&attack+decay<gate);
   assert.ok(gate>=.015&&gate<60/bpm*lifeDivision/4);
   assert.ok(release>0&&release<=sound.release);
  }
  assert.ok(first.accent>last.accent);
  assert.equal(sound.attack,.45);
 }
});

// Exercise the canvas fallback against independently controlled scheduler and
// audio times. Only the two exposure dots are filled in these solid colours.
function fixture(t,rect={left:0,top:0,width:1200,height:720}){
 const globals={document:globalThis.document,window:globalThis.window};
 const gradient=()=>({addColorStop(){}}),marks=[],events={},pulses=[],cancelled=[],drawOrder=[];
 const context=new Proxy({
  createRadialGradient:gradient,createLinearGradient:gradient,
  fill(){
   if(['#fff5d9',definition.defaultAppearance.cellColour].includes(this.fillStyle)){
    marks.push(this.fillStyle);
    drawOrder.push('dot');
   }
  },
  fillRect(x,y,w,h){if(w===70&&h===16)drawOrder.push('backing');},
  fillText(text){if(text.endsWith('%'))drawOrder.push('tag');}
 },{get:(obj,key)=>obj[key]??(()=>{})});
 const element=()=>({
  style:{},append(){},setAttribute(){},focus(){},remove(){},
  getBoundingClientRect:()=>rect,
  getContext:()=>context,addEventListener(name,fn){events[name]=fn;}
 });
 globalThis.window={devicePixelRatio:1};
 globalThis.document={createElement:element};
 const snapshot={time:0,voices:[],rms:0};
 const state={playing:true,bpm:112,hold:false,sound:{...definition.defaultSound},appearance:{}};
 const audio={snapshot:()=>snapshot,configure(){},pulse(id,midi,options,when,gate){
  const pulse={id,midi,options,when,gate};
  pulses.push(pulse);
  return pulse;
 }};
 const api={audio,state,quantize,noteName:String,reducedMotion:true,save(){},noteOn(){},noteOff(){},
  noteUpdate(){},noteCancel(id){cancelled.push(id);}};
 const controller=mount(element(),api);
 t.after(()=>{controller.destroy();Object.assign(globalThis,globals);});
 function frame(time,voices=[]){
  marks.length=0;drawOrder.length=0;
  Object.assign(snapshot,{time,voices});
  controller.frame(time,1/60);
  return marks.slice();
 }
 function pointer(type,id,x,y){
  events[type]({pointerId:id,pointerType:'touch',clientX:x,clientY:y,preventDefault(){}});
 }
 return {controller,api,pointer,pulses,cancelled,frame,drawOrder};
}

const phone={left:8,top:8,width:374,height:764};

test('sparse and dense touch strokes paint and erase the same phone row with one update per new sample',t=>{
 const {controller,api,pointer,pulses,frame}=fixture(t,phone);
 const empty=new Array(24*24).fill(0),updates=[];
 api.noteUpdate=(id,midi)=>updates.push([id,midi]);
 const stroke=(board,xs)=>{
  controller.setData({generation:0,board});
  updates.length=0;
  pointer('pointerdown',7,xs[0],587);
  for(const x of xs.slice(1))pointer('pointermove',7,x,587);
  pointer('pointerup',7,xs.at(-1),587);
  return controller.getData().board;
 };
 const dense=Array.from({length:26},(_,i)=>124+6*i);
 // The last regular 6 px sample at 274 is just short of the next cell at 275.
 for(const end of [274,275]){
  const sparse=[124,155,185,215,245,end],fine=end===274?dense:[...dense,end];
  const row=stroke(empty,sparse);
  assert.equal(updates.length,sparse.length);
  assert.ok(updates.every(([id])=>id==='life-paint-7'));
  assert.deepEqual(row,stroke(empty,fine));
  const count=end===274?18:19;
  assert.equal(row.reduce((n,v)=>n+v,0),count);
  const next=lifeStep(row,24,24);
  assert.equal(next.births.length,2*(count-2));
  assert.equal(next.population,3*(count-2));
  controller.onStep(0,1);
  assert.equal(pulses.splice(0).length,5);
  frame(1.05);
  assert.deepEqual(controller.getData().board,Array.from(next.cells));
  assert.deepEqual(stroke(row,sparse.toReversed()),empty);
  assert.deepEqual(stroke(row,fine.toReversed()),empty);
 }
});

test('each painting finger breaks its own line on exit or cancellation',t=>{
 const {controller,pointer,cancelled}=fixture(t,phone);
 controller.setData({board:new Array(24*24).fill(0)});
 pointer('pointerdown',1,124,587);
 pointer('pointerdown',2,275,610);
 pointer('pointermove',1,322,587); // Outside the board, still captured.
 pointer('pointermove',1,275,587);
 pointer('pointercancel',1,275,587);
 pointer('pointermove',1,124,587);
 pointer('pointermove',2,124,610);
 pointer('pointerup',2,124,610);
 assert.deepEqual(cancelled,['life-paint-1']);
 const {board}=controller.getData();
 const counts=Array.from({length:24},(_,i)=>board.slice(24*i,24*i+24).reduce((n,v)=>n+v,0));
 assert.deepEqual(counts.filter(Boolean),[2,19]);
});

test('diagonal corner crossings stay one cell wide even if the final sample arrives on lift',t=>{
 const {controller,pointer}=fixture(t,phone);
 const cell=212/24,point=i=>[89+(i+.5)*cell,490+(i+.5)*cell];
 controller.setData({board:new Array(24*24).fill(0)});
 pointer('pointerdown',3,...point(2));
 pointer('pointerup',3,...point(18));
 const {board}=controller.getData();
 assert.deepEqual(board.flatMap((v,i)=>v?[i]:[]),Array.from({length:17},(_,i)=>(i+2)*25));
 pointer('pointerdown',3,...point(18));
 for(let i=17;i>=2;i--)pointer('pointermove',3,...point(i));
 pointer('pointerup',3,...point(2));
 assert.ok(controller.getData().board.every(v=>v===0));
});

test('the backed contact readout stays above both sets of live markers',t=>{
 const {controller,pointer,frame,pulses,drawOrder}=fixture(t,{left:14,top:8,width:1152,height:740});
 pointer('pointerdown',1,267,334);
 for(let i=0;i<5;i++){
  const when=.5+i*.27;
  controller.onStep(i*2,when);
  const voices=pulses.splice(0).map(p=>({...p,started:when,level:.07}));
  assert.equal(frame(when+.04,voices).length,10);
  assert.deepEqual(drawOrder.slice(-3),['dot','backing','tag']);
 }
});

test('only active, audible birth voices expose a nucleus and its matching film dot',t=>{
 const {controller,api,frame,pulses}=fixture(t);
 const seed=controller.getData();
 controller.onStep(0,1);
 assert.equal(pulses.length,5);
 assert.deepEqual(frame(.95),[]);
 assert.deepEqual(controller.getData(),seed);
 const voice=(i,level,started=1)=>({id:pulses[i].id,started,level});
 assert.deepEqual(frame(1.1,[voice(0,.1),voice(1,0),voice(2,.08,.8)]),['#fff5d9',definition.defaultAppearance.cellColour]);
 assert.deepEqual(frame(1.2),[]);
 controller.setData(seed);
 api.state.sound.lifeMix=0;
 controller.onStep(0,2);
 assert.deepEqual(frame(2.1),[]);
 assert.equal(pulses.length,5);
 assert.deepEqual(controller.getData().board,Array.from(lifeStep(seed.board,24,24).cells));
});

test('a slide changes the next chord and releases control when the finger lifts',t=>{
 const {controller,api,frame,pointer,pulses}=fixture(t);
 const seed=controller.getData();
 pointer('pointerdown',1,105,560);
 controller.onStep(0,.5);
 const bass=pulses[0].midi;
 frame(.56);
 pointer('pointermove',1,105,160);
 controller.onStep(2,.8);
 assert.ok(pulses[5].midi-bass>=12);
 pointer('pointerup',1,105,160);
 controller.onStep(4,1.1);
 assert.equal(pulses.length,15);
 assert.ok(pulses.slice(10).every(p=>p.options.ratio===api.state.sound.ratio));
 controller.setPlaying(false);
 const discarded=pulses.slice(5).map(p=>({...p,started:p.when,level:.1}));
 assert.deepEqual(frame(1.2,discarded),[]);
 assert.equal(controller.getData().generation,seed.generation+1);
});

test('two contacts steer all 16 seeded chords without changing Conway, then cancel under Hold',t=>{
 const {controller,api,frame,pointer,pulses,cancelled}=fixture(t);
 api.state.hold=true;
 pointer('pointerdown',1,105,560);
 pointer('pointerdown',2,275,160);
 let {board}=controller.getData();
 for(let gen=1;gen<=16;gen++){
  const next=lifeStep(board,24,24),when=gen*.5;
  controller.onStep((gen-1)*2%16,when);
  const batch=pulses.splice(0);
  assert.equal(batch.length,5);
  assert.ok(batch.every(p=>p.when===when&&p.options.ratio===api.state.sound.ratio*2));
  assert.ok(batch[0].midi<batch[1].midi);
  assert.equal(frame(when+.05,batch.map(p=>({...p,started:when,level:.06}))).length,10);
  board=Array.from(next.cells);
  assert.deepEqual(controller.getData(),{board,generation:gen});
 }
 pointer('pointercancel',1,105,560);
 pointer('pointercancel',2,275,160);
 assert.deepEqual(cancelled,['cell-1','cell-2']);
 controller.onStep(0,9);
 assert.ok(pulses.length>0&&pulses.every(p=>p.options.ratio===api.state.sound.ratio));
});
