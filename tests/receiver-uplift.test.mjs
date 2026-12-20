import test from 'node:test';
import assert from 'node:assert/strict';
import {definition,mount,RECEIVER_BEACONS as beacons,receiverLayout,receiverPoint,receiverDegrees,
  receiverMapping,receiverReception,receiverTone,receiverScan,receiverBeaconPose,receiverReadout} from '../instruments/receiver.js';
import {spectrumFrequency,spectrumColumn} from '../instruments/receiver-renderer.js';
import {receiverSpectrum} from '../receiver-voice.js';

const sound=definition.defaultSound;
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);

test('Receiver wide scale uses the analyser sample rate, including fractional and high bins',()=>{
  assert.deepEqual([0,.5,1].map(spectrumFrequency),[50,800,12800]);
  for(const rate of [32000,44100,48000,96000]){
    const spectrum=new Float32Array(256);
    spectrum[15]=1;
    const position=bin=>Math.log2(bin*rate/(2*spectrum.length)/50)/8;
    close(spectrumColumn(spectrum,rate,position(15)),1);
    close(spectrumColumn(spectrum,rate,position(15.75)),.25);
    close(spectrumColumn(spectrum,rate,position(17)),0);
  }
  const narrow=new Float32Array(256);narrow[135]=1;
  assert.equal(spectrumColumn(narrow,48000,1,1/191),1);
  assert.equal(spectrumColumn(narrow,22050,1),0);
  assert.equal(spectrumColumn(narrow,undefined,.5),0);
});

test('A vertical sweep into station 03 closes sidebands and squelches noise without changing D3',()=>{
  let previous;
  for(const y of [.08,.14,.18,.22,.30]){
    const {lock,tuneX}=receiverReception(.5,y,beacons,'dorian');
    const map=receiverMapping(tuneX,y),tone=receiverSpectrum(receiverTone(sound,map,lock));
    assert.equal(map.degree,7);
    assert.equal(tone.detunes[2],-tone.detunes[1]);
    if(previous){
      assert.ok(tone.noiseGain<previous.noiseGain);
      assert.ok(tone.detunes[2]<previous.detunes[2]);
      assert.ok(tone.driftCents<previous.driftCents);
    }else assert.ok(tone.noiseGain>.07&&tone.detunes[2]>12);
    previous=tone;
  }
  assert.equal(previous.detunes[2],0);
  assert.ok(previous.noiseGain<.001);
  const muted=receiverTone({...sound,air:0,spread:0,drift:0,sideband:0},receiverMapping(.5,.08),0);
  for(const key of ['air','spread','drift','sideband'])assert.equal(muted[key],0);
});

test('Every station locks at its saved pitch despite drift, scale changes and portrait resizing',()=>{
  for(const [scale,count] of [['dorian',14],['minor',14],['major',14],['chromatic',24],['pentatonic',10]]){
    assert.equal(receiverDegrees(scale),count);
    for(const [w,h] of [[1252,712],[374,764],[816,327]]){
      const l=receiverLayout(w,h);
      for(let degree=0;degree<=count;degree++){
        const x=degree/count,rail=receiverReception(x,.5,beacons,scale,true);
        close(receiverPoint(x,.5,l).x,l.pitchRail.x+x*l.pitchRail.w);
        assert.equal(receiverMapping(rail.tuneX,.5,scale).degree,degree);
      }
    }
    for(const [index,b] of beacons.entries()){
      const degree=receiverMapping(b.x,b.y,scale).degree;
      for(const t of [0,5,18]){
        const pose=receiverBeaconPose(b,t,{targetDrift:1},false,index);
        const field=receiverReception(pose.x,pose.y,beacons,scale);
        assert.equal(field.index,index);assert.equal(field.lock,1);
        assert.equal(receiverMapping(field.tuneX,pose.y,scale).degree,degree);
      }
      assert.equal(receiverReception(degree/count,0,beacons,scale,true).lock,1);
    }
  }
});

test('Scan alternates sustained calls and short replies, preserving user timing and edited notes',()=>{
  const state={sound,bpm:112,scale:'dorian'};
  const phrase=beacons.map((_,i)=>receiverScan(i,beacons,state));
  assert.deepEqual(phrase.map(p=>p.degree),[3,6,7,10,11]);
  for(const i of [0,3]){
    assert.ok(phrase[i].options.velocity>phrase[i+1].options.velocity);
    assert.ok(phrase[i].duration>3*phrase[i+1].duration);
    assert.equal(phrase[i].options.spread,0);
  }
  const edited=structuredClone(beacons);edited[1]={x:1,y:0};
  const faster=receiverScan(1,edited,{...state,sound:{...sound,scanRate:'2',release:2}});
  assert.equal(faster.degree,14);close(faster.duration,phrase[1].duration/2);
  assert.equal(faster.options.release,2);
  assert.equal(faster.options.cutoff,sound.cutoff);
});

function phone(t){
  const l=receiverLayout(374,764),sources=new Map(),state={sound:{...sound},scale:'dorian'};
  class Canvas extends EventTarget{
    style={};setAttribute(){} focus(){} remove(){}
    getBoundingClientRect(){return {left:0,top:0,width:l.w,height:l.h};}
    getContext(){return {createImageData:()=>({data:[]}),putImageData(){},setTransform(){}};}
  }
  globalThis.document={createElement:()=>new Canvas()};globalThis.window={devicePixelRatio:1};
  t.after(()=>{delete globalThis.document;delete globalThis.window;});
  const host={append(canvas){this.canvas=canvas;}};
  const note=(id,midi,options)=>sources.set(id,{midi,options});
  const controller=mount(host,{state,audio:{sources},reducedMotion:true,
    noteOn:note,noteUpdate:note,noteCancel:id=>sources.delete(id),noteOff:id=>sources.delete(id),
    quantize:d=>38+12*Math.floor(d/7)+[0,2,3,5,7,9,10][d%7],setSound:patch=>Object.assign(state.sound,patch),save(){}});
  const at=(type,id,p)=>{
    host.canvas.dispatchEvent(Object.assign(new Event('pointer'+type),{pointerId:id,clientX:p.x,clientY:p.y}));
  };
  const pointer=(type,id,x,y)=>at(type,id,receiverPoint(x,y,l));
  t.after(()=>controller.destroy());
  return{controller,sources,state,pointer,at,l};
}

test('Sweeping a station never edits it, and cancelling a simultaneous drag restores its saved beacon',t=>{
  const {controller,sources,pointer}=phone(t);
  pointer('down',1,.5,.08);
  const before=sources.get('receiver-1');
  pointer('move',1,.5,.3);
  const after=sources.get('receiver-1');
  assert.equal(after.midi,before.midi);assert.ok(after.options.air<before.options.air/50);
  assert.deepEqual(controller.getData().beacons,beacons);
  pointer('down',2,.19,.8);pointer('move',2,.32,.60);
  assert.notDeepEqual(controller.getData().beacons,beacons);
  pointer('cancel',2,.32,.60);
  assert.deepEqual(controller.getData().beacons,beacons);
  assert.deepEqual([...sources.keys()],['receiver-1']);
  controller.cancel();assert.equal(sources.size,0);
});

test('BW preserves B3 selected on the pitch rail near A3, and keeps a field lock through a drag',t=>{
  const {controller,sources,state,pointer,at,l}=phone(t);
  const dragBW=expected=>{
    const start=controller.getData(),rail=l.bandwidthRail;
    for(const [type,y] of [['down',.32],['move',.72]]){
      at(type,3,{x:rail.x,y:rail.y+y*rail.h});
      close(state.sound.bandwidth,1-y);
      assert.deepEqual(sources.get('receiver-3'),expected);
      assert.deepEqual(controller.getData(),start);
    }
    at('up',3,rail);
  };
  pointer('down',1,.80,.15);pointer('up',1,.80,.15);
  const b3={x:l.pitchRail.x+l.pitchRail.w*12/14,y:l.pitchRail.y};
  at('down',2,b3);
  const railNote=sources.get('receiver-2');
  assert.equal(railNote.midi,59);assert.ok(railNote.options.spread>0);
  at('up',2,b3);
  dragBW(railNote);
  controller.setData(controller.getData());
  dragBW(railNote);
  pointer('down',4,.60,.15);pointer('move',4,.825,.15);
  const locked=sources.get('receiver-4');
  assert.equal(locked.midi,57);assert.equal(locked.options.spread,0);
  dragBW(locked);
  pointer('up',4,.825,.15);
  dragBW(locked);
});

test('The two-line readout clears a low-left lock, its label, and seeking or idle reticles',()=>{
  for(const [w,h] of [[374,764],[816,327],[1252,712]])for(const readoutScale of [1,1.5]){
    const l=receiverLayout(w,h),v={...definition.defaultAppearance,readoutScale,markScale:readoutScale===1?1:1.8};
    const home=receiverReadout(l,v,[]),p={x:home.x+33,y:home.y-4};
    const check=(r,halfWidth,halfHeight)=>{
      const left=r.x,right=left+8*12*6/7*readoutScale,top=r.y-6*readoutScale,bottom=r.y+r.gap+4.5*readoutScale;
      assert.ok(left>p.x+halfWidth||right<p.x-halfWidth||bottom<p.y-halfHeight||top>p.y+halfHeight);
      assert.ok(left>=l.frame.x&&right<l.bandwidthRail.x-12);
      assert.ok(top>=l.field.y&&bottom<l.pitchRail.y-27);
    };
    check(receiverReadout(l,v,[p]),35*v.markScale,14*v.markScale+11.5*readoutScale);
    check(receiverReadout(l,v,[],[p]),64*v.markScale,16*v.markScale);
    check(receiverReadout(l,v,[],[{...p,idle:true}]),6*v.markScale,6*v.markScale);
    assert.deepEqual(receiverReadout(l,v,[receiverPoint(.5,.3,l)]),home);
  }
});
