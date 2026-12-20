import test from 'node:test';
import assert from 'node:assert/strict';
import {splitLayout} from '../instrument-layout.js';
import {definition,mount} from '../instruments/hand.js';

// Real pointer binding and controller, with a fixed clock and no GPU.
globalThis.window={devicePixelRatio:1};
globalThis.devicePixelRatio=1;
globalThis.matchMedia=()=>({matches:false});
function fixture(t){
  const calls=[],listeners=new Map(),captures=new Set(),labels=[],strokes=[],arcs=[];
  const context=new Proxy({
    createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}}),
    fillText(text,x,y){labels.push({text,x,y});},
    arc(x,y,r){arcs.push([x,y,r]);},
    stroke(){strokes.push(this.strokeStyle);}
  },{get:(obj,key)=>obj[key]??(()=>{})});
  const box={left:0,top:0,width:900,height:600};
  const canvas={style:{},getContext:()=>context,getBoundingClientRect:()=>box,setAttribute(){},remove(){},focus(){},
    addEventListener(type,fn){listeners.set(type,fn);},removeEventListener(type){listeners.delete(type);},
    setPointerCapture:id=>captures.add(id),releasePointerCapture:id=>captures.delete(id),hasPointerCapture:id=>captures.has(id)};
  globalThis.document={createElement:()=>canvas,createElementNS(){throw new Error('No WebGL');}};
  const state={sound:{...definition.defaultSound},appearance:{...definition.defaultAppearance},playing:false,hold:false,arp:false,bpm:112,root:50};
  const log=kind=>(...args)=>calls.push([kind,...args]);
  const clock={time:1,step:0,voices:[],waveform:[],frequency:[]};
  const api={state,quantize:n=>50+n,noteName:String,save:log('save'),setStatus:log('status'),
    noteOn:log('on'),noteUpdate:log('update'),noteOff:log('off'),noteCancel:log('cancel'),
    audio:{now:1,snapshot:()=>clock,pulse:log('pulse')}};
  const controller=mount({append(){}},api);
  t.after(()=>controller.destroy());
  function send(type,step,{side='left',id=1,y=.66,pressure=.5,pointerType='touch'}={}){
    const r=splitLayout(box.width,box.height,state.appearance,{pad:0,gap:12,portraitRatio:.83})[side];
    listeners.get('pointer'+type)({clientX:r.x+r.w*(.045+.91*(step+.5)/16),clientY:r.y+r.h*y,
      pointerId:id,pointerType,pressure,button:0,preventDefault(){}});
  }
  function tap(step,options){send('down',step,options);send('up',step,options);}
  const key=key=>listeners.get('keydown')({key,preventDefault(){}});
  const by=kind=>calls.filter(call=>call[0]===kind);
  return {controller,api,state,clock,box,send,tap,key,by,labels,strokes,arcs};
}

test('the fallback prints the playable beads at the same positions as the pick ellipse',t=>{
  const {controller,arcs,box,state}=fixture(t);
  controller.frame(0,.016);
  const r=splitLayout(box.width,box.height,state.appearance,{pad:0,gap:12,portraitRatio:.83}).left;
  const size=Math.min(.76*r.w,.455*r.h);
  for(let i=0;i<8;i++){
    const x=r.x+.56*r.w+size*.3*Math.cos(i*Math.PI/4);
    const y=r.y+.2725*r.h+size*.26*Math.sin(i*Math.PI/4);
    assert.ok(arcs.some(([a,b])=>Math.hypot(a-x,b-y)<.01));
  }
});

test('Opening has real rests and offbeat stamps with a short, brighter edge at the scheduled pitch',t=>{
  const {controller,by,state}=fixture(t);
  const {pattern,accents}=controller.getData();
  assert.ok(accents.includes(0)&&accents.includes(1)&&accents.some((v,i)=>v===2&&i%4));
  assert.equal(by('pulse').length,0);
  for(let i=0;i<16;i++)controller.onStep(i,10+15*i/state.bpm);
  const pulses=by('pulse');
  const body=cut=>pulses.find(p=>p[1]==='hand-sequence-'+accents.indexOf(cut));
  const hard=body(2),light=body(1);
  assert.ok(hard[3].gain>light[3].gain&&hard[3].cutoff>light[3].cutoff);
  assert.ok(hard[3].attack<light[3].attack&&hard[5]>light[5]);
  assert.ok(hard[5]+hard[3].release<.21);
  for(let i=0;i<16;i++){
    const strikes=pulses.filter(p=>p[4]===10+15*i/state.bpm);
    assert.equal(strikes.length,accents[i]);
    assert.ok(strikes.every(p=>p[2]===50+pattern[i]));
    if(accents[i]===2)assert.ok(strikes[1][3].sustain===0&&strikes[1][5]<.03);
  }
});

test('A tap on either panel changes the same mark, and a rest carries its pitch through save and restore',t=>{
  const {controller,tap,by}=fixture(t);
  const {pattern,accents}=controller.getData(),i=accents.indexOf(0);
  tap(i);
  const saved=controller.getData();
  assert.equal(saved.accents[i],2);
  assert.equal(by('on')[0][2],50+pattern[i]);
  assert.equal(by('on')[0][1],by('off')[0][1]);
  tap(i,{side:'right'});
  assert.equal(controller.getData().accents[i],1);
  tap(i);
  assert.deepEqual(controller.getData(),{...saved,accents});
  controller.setData(JSON.parse(JSON.stringify(saved)));
  saved.accents.fill(0);
  assert.equal(controller.getData().accents[i],2);
  assert.deepEqual(controller.getData().pattern,pattern);
  assert.ok(by('save').length>=3);
});

test('Fast paint fills missed columns, keeps one live source, and cancellation discards the whole stroke',t=>{
  const {controller,send,state,by}=fixture(t),before=controller.getData();
  state.hold=true;
  const start=before.accents.indexOf(0);
  send('down',start);send('move',12);send('move',4);
  assert.equal(by('on').length,3);
  assert.equal(new Set(by('on').map(v=>v[1])).size,1);
  controller.onStep(9,4);
  assert.equal(by('pulse').filter(v=>v[4]===4).length,2);
  send('cancel',4);send('up',4);
  assert.equal(by('cancel').length,1);
  assert.deepEqual(controller.getData(),before);
  send('down',start);send('move',12);send('up',12);
  const expected=before.accents.slice();expected.fill(2,start,13);
  assert.deepEqual(controller.getData().accents,expected);
  assert.deepEqual(controller.getData().pattern,before.pattern);
});

test('Vertical drag only edits pitch, even after drifting sideways. Another hand can cut independently',t=>{
  const {controller,send,tap,by}=fixture(t),before=controller.getData();
  send('down',3);send('move',3,{y:.60});send('move',8,{y:.59});
  tap(1,{id:2,side:'right'});
  send('up',8,{y:.59});
  const after=controller.getData();
  assert.ok(after.pattern[3]>before.pattern[3]);
  assert.equal(by('update').at(-1)[2],50+after.pattern[3]);
  before.accents[1]=2;assert.deepEqual(after.accents,before.accents);
  send('down',3);send('move',3,{y:.74});controller.cancel();
  assert.deepEqual(controller.getData(),after);
});

test('Pen pressure can deepen a light cut after landing, and Arp owns live attacks',t=>{
  const {controller,send,by,state}=fixture(t),i=controller.getData().accents.indexOf(1);
  const pen={pointerType:'pen',pressure:.8};
  send('down',i,{...pen,pressure:.1});
  send('move',i,pen);send('move',i,pen);send('up',i,pen);
  assert.equal(controller.getData().accents[i],2);
  assert.equal(by('on').length,1);
  assert.equal(by('pulse').length,1);
  state.arp=true;
  send('down',i,pen);send('cancel',i,pen);
  assert.equal(by('on').length,2);
  assert.equal(by('pulse').length,1);
  assert.equal(by('cancel').length,1);
});

test('Legacy patterns stay fully audible, camera data survives, and malformed marks are bounded',t=>{
  const {controller,by}=fixture(t),pattern=Array(16).fill(3),ringCamera={pitch:.4,yaw:-.7,zoom:.82};
  controller.setData({pattern,ringCamera});
  assert.deepEqual(controller.getData(),{pattern,ringCamera,accents:Array(16).fill(1)});
  for(let i=0;i<16;i++)controller.onStep(i,i+.1);
  assert.equal(by('pulse').length,16);
  const accents=[Infinity,-20,3,1.8,null,'0',...Array(10).fill(1)];
  controller.setData({pattern,accents});
  assert.deepEqual(controller.getData().accents.slice(0,6),[1,0,2,2,1,1]);
  controller.setData({pattern,accents:[0]});
  assert.deepEqual(controller.getData().accents,Array(16).fill(1));
});

test('In portrait and reduced motion, a pressed groove is labelled on both plates and survives a resize',t=>{
  const {controller,api,box,send,key,labels,strokes}=fixture(t);
  api.reducedMotion=true;box.width=390;box.height=760;
  controller.frame(0,.016);
  labels.length=strokes.length=0;
  const i=controller.getData().accents.indexOf(0);
  send('down',i,{side:'right'});
  controller.frame(1,.016);
  const captions=labels.filter(v=>v.text.endsWith('/  ACCENT'));
  assert.equal(captions.length,2);
  assert.ok(captions[0].y<380&&captions[1].y>380);
  assert.ok(strokes.includes('#d6ff99')&&strokes.includes(api.state.appearance.paper));
  send('up',i,{side:'right'});box.width=1024;box.height=690;
  controller.frame(2,.016);
  assert.equal(controller.getData().accents[i],2);
  key('ArrowRight');key('0');
  assert.equal(controller.getData().accents[1],0);
  key('Enter');
  assert.equal(controller.getData().accents[1],2);
});
