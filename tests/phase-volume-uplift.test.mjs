import test from 'node:test';
import assert from 'node:assert/strict';
import {createPhasePlayer,definition,phaseStep} from '../instruments/phase-volume.js';
import {crystalGeometry,drawReflection} from '../instruments/phase-crystal.js';

const touch=(id,nx,ny=.5)=>({id,nx,ny,x:nx*1000,y:ny*600});
function fixture(t){
  t.mock.timers.enable({apis:['setTimeout']});
  const events=[],pulses=[],voices=[];
  const state={bpm:120,sound:{...definition.defaultSound}};
  const audio={now:0,snapshot:()=>({voices}),pulse:(...args)=>pulses.push(args)};
  const api={state,audio,quantize:(degree,octave=0)=>50+degree+12*octave,
    setSound:patch=>Object.assign(state.sound,patch),save(){},
    noteOn:(id,midi,sound)=>events.push(['on',id,midi,{...sound}]),
    noteUpdate:(id,midi,sound)=>events.push(['update',id,midi,{...sound}]),
    noteOff:id=>events.push(['off',id]),noteCancel:id=>events.push(['cancel',id])};
  const player=createPhasePlayer(api);
  return {api,voices,player,events,pulses,advance(ms){audio.now+=ms/1000;t.mock.timers.tick(ms);}};
}

test('only the lead writes the patch and the amber octave replays its FM moves on audio time',t=>{
  const {api,player,events,advance}=fixture(t);
  player.down(touch(7,.25));
  const original={...api.state.sound};
  player.down(touch(3,.8,.15));
  assert.equal(player.down(touch(1,.6)),false);
  assert.equal(player.shadow.delay,.375);
  assert.deepEqual(api.state.sound,original);
  advance(125);
  player.move(touch(7,.38,.72));
  assert.equal(api.state.sound.ratio,3);
  assert.equal(api.state.sound.index,2);
  assert.equal(player.shadow.delay,.375);
  advance(249);assert.equal(events.length,1);
  advance(1);
  const [action,id,midi,sound]=events[1];
  assert.deepEqual([action,id,midi],['on','phase-shadow',62]);
  assert.equal(sound.waveform,'sine');
  assert.equal(sound.ratio,original.ratio);
  assert.equal(sound.index,original.index*.52);
  assert.ok(sound.velocity<1);
  advance(125);
  assert.equal(events.at(-1)[0],'update');
  assert.equal(events.at(-1)[3].ratio,3);
  assert.equal(events.at(-1)[3].index,1.04);
  player.move(touch(3,.7));assert.equal(player.shadow.delay,.25);
  player.move(touch(3,.54));assert.equal(player.shadow.delay,.125);
  player.move(touch(3,.42));assert.equal(player.shadow.delay,0);
  assert.deepEqual(events.at(-1),['cancel','phase-shadow']);
  assert.equal(events.filter(e=>e[0]==='on').length,2);
  player.end(touch(3,.42));
  player.move(touch(7,.04,.87));
  assert.equal(api.state.sound.index,0);assert.equal(api.state.sound.ratio,.25);
  player.end(touch(7,.04));assert.deepEqual(events.at(-1),['off','phase-7']);
});

test('cancelling a pending or sounding shadow never promotes the orphan or leaves a held source',t=>{
  const {api,player,events,advance}=fixture(t);
  api.state.hold=true;
  player.down(touch(1,.25));player.down(touch(2,.8));advance(50);
  player.end(touch(2,.8),true);advance(500);
  assert.equal(events.length,1);
  player.down(touch(3,.8));advance(400);
  assert.equal(events.at(-1)[1],'phase-shadow');
  player.end(touch(1,.25),true);
  assert.deepEqual(events.slice(-2),[['cancel','phase-shadow'],['cancel','phase-1']]);
  const sound={...api.state.sound};
  player.move(touch(3,.13,.13));player.end(touch(3,.13));
  assert.deepEqual(api.state.sound,sound);
  player.down(touch(4,.25));player.down(touch(5,.65));
  player.cancel();advance(1000);
  assert.deepEqual(events.at(-1),['cancel','phase-4']);
  assert.equal(player.lead,null);assert.equal(player.shadow,null);
});

test('the single-pointer grip leaves a held keyboard pitch and patch intact, ignoring its own echo',t=>{
  const {api,player,voices,advance,events}=fixture(t);
  const original={...api.state.sound};
  voices.push({id:'key-s',midi:52,level:.2,gate:true,started:0});
  player.down(touch(2,.76),{travel:90});
  assert.equal(events.length,0);
  player.move(touch(2,.7));advance(250);
  assert.deepEqual(events[0].slice(0,3),['on','phase-shadow',64]);
  voices.push({id:'phase-shadow',midi:64,level:.2,gate:true,started:.25});
  player.observe(api.audio.snapshot());advance(500);
  assert.equal(player.selected,52);
  assert.equal(events.length,1);
  player.end(touch(2,.4));
  assert.deepEqual(events.slice(1),[['cancel','phase-shadow']]);
  assert.deepEqual(api.state.sound,original);
  voices[0].gate=false;
  player.down(touch(3,.25));
  assert.equal(events.at(-1)[1],'phase-3','a fading voice must not swallow the next tap');
  player.cancel();
});

test('Play keeps the supplied audio clock, leaves rests and makes room for a manual answer',t=>{
  const {api,pulses}=fixture(t);
  for(let i=0;i<16;i++)phaseStep(api,i,3+i*.125,false);
  assert.equal(pulses.length,8);
  for(const i of [1,4,6]){
    const call=pulses[i-1],reply=pulses[i];
    assert.equal(reply[1],call[1]+12);
    assert.equal(reply[3]-call[3],.25);
    assert.ok(reply[2].velocity<call[2].velocity);
  }
  assert.equal(pulses.at(-1)[3],4.5);
  pulses.length=0;
  for(let i=0;i<16;i++)phaseStep(api,i,3+i*.125,true);
  assert.equal(pulses.length,5);
  assert.ok(pulses.every(([id])=>id.startsWith('phase-step')));
});

test('the visible grip stays on the near side when rotated and vanishes with the glass',()=>{
  const c=new Proxy({createRadialGradient:()=>({addColorStop(){}})},{get:(o,k)=>o[k]??(()=>{})});
  const v=definition.defaultAppearance;
  for(const a of [-.48,.48]){
    const k=crystalGeometry({cx:180,cy:300,sx:100,sy:150,zBound:100,fit:.8,ca:Math.cos(a),sa:Math.sin(a),ct:Math.cos(.55),st:Math.sin(.55)});
    const marks=[0,1/3,2/3,1].map(s=>drawReflection(c,k,v,s,1));
    for(const p of marks)assert.ok(p.x>=k.left&&p.x<=k.right&&p.y>=k.top&&p.y<=k.lowest);
    assert.equal(Math.sign(marks[3].x-marks[0].x),-Math.sign(a));
    assert.equal(drawReflection(c,k,{...v,crystal:0},1,1),null);
  }
});
