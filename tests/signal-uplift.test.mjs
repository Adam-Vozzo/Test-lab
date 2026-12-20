import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three.module.min.js';
import {SCALES,degreeToMidi} from '../audio.js';
import {SignalField,emitMatrixDot} from '../signal-field.js';
import {LOOKS} from '../visual-config.js';

globalThis.document={documentElement:{}};
globalThis.getComputedStyle=()=>({getPropertyValue:()=>'monospace'});
const {RingScene,ringRegister,ringPitchPosition,sectorEnvelope}=await import('../ring.js');
const {GalaxyScene}=await import('../galaxy.js');

test('every scale has one sector per degree, with the same sector an octave out',()=>{
  for(const [scale,notes] of Object.entries(SCALES))for(const root of [48,50,59]){
    for(let sector=0;sector<notes.length;sector++)for(let band=0;band<3;band++){
      const midi=degreeToMidi(sector+band*notes.length,root,scale);
      assert.equal(midi,root+notes[sector]+12*band);
      const position=ringPitchPosition(midi,{scale,root});
      assert.deepEqual(position,{sector,band,midi,angle:(sector+.5)/notes.length});
    }
  }
  assert.equal(ringPitchPosition(51,{scale:'pentatonic',root:50}),null);
  assert.equal(ringPitchPosition(null),null);
});

test('the crystal, inner beads and rim remain distinct for thin and thick rings',()=>{
  for(const [major,minor] of [[1.93,.4],[2.8,.15],[1.7,.55],[.9,1.1]]){
    const band=radius=>Math.floor(3*ringRegister(radius,major,minor));
    const inner=Math.max(major*.45,major-minor);
    assert.deepEqual([0,inner*.62,(inner+major)*.5,major,major+minor*.67,99].map(band),[0,0,1,2,2,2]);
    let last=-1;
    for(let i=0;i<=256;i++){
      const current=ringRegister((major+minor)*i/256,major,minor);
      assert.ok(current>=last&&current>=0&&current<1);last=current;
    }
  }
});

function makeRing(){
  const ring=Object.create(RingScene.prototype),v={...LOOKS.signal.visual,tilt:0};
  Object.assign(ring,{size:{w:640,h:480},fallback:true,effectiveVisual:v,contactVoices:new Map(),getVisual:()=>v});
  return {ring,v};
}

test('fallback projections, arc endpoints and lighting all follow pitch through voice reuse',()=>{
  const {ring,v}=makeRing();
  for(const [scale,notes] of Object.entries(SCALES)){
    for(let sector=0;sector<notes.length;sector++){
      const midi=50+notes[sector]+12;
      const levels=ring.updatePitchSignals({sequence:{root:50,scale},voices:[{index:7,midi,envelope:.8}]},v);
      assert.equal(levels.length,notes.length);
      assert.ok(Math.abs(levels[sector]-.8)<1e-6);
      const p=ring.projectSector(7),dx=p.x-ring.size.w*.5,dy=p.y-ring.size.h*.48;
      const fraction=(Math.atan2(dy,dx)+Math.PI)/(2*Math.PI);
      assert.equal(Math.floor(fraction*notes.length),sector);
      const radius=Math.hypot(dx,dy)/ring.fallbackUnit(v);
      assert.equal(Math.floor(ringRegister(radius,v.ringRadius,v.ringThickness)*3),1);
      assert.ok(Math.abs(sectorEnvelope(fraction*2*Math.PI-Math.PI/levels.length,levels)-.8)<1e-6);
    }
  }
  ring.contactVoices.set(7,{strength:.8,x:41,y:17});
  const levels=ring.updatePitchSignals({sequence:{scale:'pentatonic'},voices:[{index:7,midi:50,envelope:.8}]},v);
  assert.equal(Math.max(...levels),0);
  assert.deepEqual(ring.projectSector(7),{x:41,y:17});
});

test('silent frames reuse the clear texture and the ring composites one time per presentation',()=>{
  const field=Object.create(SignalField.prototype);
  const anchors={sky:{},core:{},ring:{x:10,y:8,w:300,h:200}};
  let composites=0,clears=0;
  Object.assign(field,{ctx:{},particleCtx:{clearRect(){clears++}},particleCanvas:{width:400,height:250},
    getVisual:()=>({}),getPalette:()=>({}),getActivity:()=>({outputLevel:0}),getAnchors:()=>anchors,
    updateElastic(){},compositeParticleLayer(){composites++;},particleVersion:0,presentedParticleVersion:-1,
    reducedMotion:{matches:true},lastFrame:0,motionAmount:0});
  const first=field.updateParticleLayer(100);
  assert.equal(composites,0);assert.ok(field.acceptParticleLayer(first.version));assert.equal(composites,1);
  assert.equal(field.updateParticleLayer(160),first);assert.equal(clears,1);
  field.connectionFrame=['a previous note'];
  const clear=field.updateParticleLayer(220);
  assert.ok(clear.version>first.version);assert.equal(clears,2);
  field.acceptParticleLayer(clear.version);assert.equal(composites,2);
  field.releaseParticleDepth();assert.equal(composites,3);
});

test('the particle grid preserves partial coverage at corners and clips at the field edge',()=>{
  const grid=new Float32Array(4);
  emitMatrixDot(grid,2,2,1,1,1,1);
  assert.deepEqual([...grid],[.25,.25,.25,.25]);
  emitMatrixDot(grid,2,2,0,0,2,1);
  assert.deepEqual([...grid],[1,.25,.25,.25]);
  emitMatrixDot(grid,2,2,1.5,1.5,1,.5);
  assert.deepEqual([...grid],[1,.25,.25,.75]);
});

function makeSky(){
  const sky=Object.create(GalaxyScene.prototype);
  let preview=null;
  const sound={cutoff:2400,resonance:4.5,detune:8};
  Object.assign(sky,{width:600,height:350,mode:'tune',distance:5.6,azimuth:.25,elevation:.34,
    camera:new THREE.PerspectiveCamera(43,600/350,.05,60),target:new THREE.Vector3(),cursor:new THREE.Vector3(),viewVersion:0,
    host:{focus(){},setPointerCapture(){},getBoundingClientRect:()=>({left:0,top:0})},pointers:new Map(),
    saveView(){},getSound:()=>preview??sound,onPreview:value=>{preview=value;},onChange:value=>Object.assign(sound,value)});
  sky.updateCamera();sky.syncCursor();
  return sky;
}
const event=({x,y},pointerId=1)=>({clientX:x,clientY:y,pointerId,pointerType:'touch',button:0,target:{closest:()=>null},preventDefault(){}});
test('Warm–Glass sweep is momentary in both directions and independent of the camera',()=>{
  for(const reverse of [false,true])for(const end of ['pointerup','pointercancel','lostpointercapture','pinch','panic']){
    const sky=makeSky(),before=sky.getInteractionState(),patch={...sky.getSound()};
    const stops=sky.sweepPath(),[a,b]=reverse?stops.reverse():stops;
    sky.pointerDown(event(a));assert.equal(sky.gesture.type,'sweep');
    const mid={x:(a.x+b.x)*.5,y:(a.y+b.y)*.5};
    sky.pointerMove(event(mid));const cursor=sky.projectCrosshair();
    assert.ok(Math.hypot(cursor.x-mid.x,cursor.y-mid.y)<1e-6);
    sky.pointerMove(event(b));assert.ok(sky.cursor.distanceTo(b.position)<1e-6);
    assert.ok(reverse?sky.getSound().cutoff<150:sky.getSound().cutoff>7000);
    if(end==='pinch')sky.pointerDown(event(a,2));
    else if(end==='panic')sky.cancelGestures();
    else sky.pointerUp({pointerId:1,type:end});
    assert.deepEqual(sky.getSound(),patch);
    assert.deepEqual(sky.getInteractionState().camera,before.camera);
    assert.deepEqual(sky.getInteractionState().crosshair,before.crosshair);
  }
});
test('landmark taps still set the patch, and Orbit never activates the sweep',()=>{
  const sky=makeSky(),[warm]=sky.sweepPath();
  sky.pointerDown(event(warm));sky.pointerUp({pointerId:1,type:'pointerup'});
  assert.ok(sky.getSound().cutoff<150);
  sky.mode='orbit';assert.equal(sky.sweepPath(),null);
});
