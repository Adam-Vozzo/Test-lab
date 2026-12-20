import test from 'node:test';
import assert from 'node:assert/strict';
import {createRelayVoice,relayModes} from '../relay-voice.js';
import {definition,relayHit,relayLayout,relayLevels,relayScore,relayStep} from '../instruments/relay.js';

const patch=definition.defaultSound;
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} ≠ ${b}`);

function context(){
  const sources=[];
  class Param {
    setValueAtTime(value,time){this.initial={value,time};}
    setTargetAtTime(value,time,decay){this.target={value,time,decay};}
    cancelScheduledValues(){}
    linearRampToValueAtTime(value,time){this.ramp={value,time};}
  }
  class Node {
    constructor(){this.gain=new Param();this.frequency=new Param();this.detune=new Param();this.playbackRate=new Param();}
    connect(node){this.output=node;}
    disconnect(){this.output=null;}
    start(time){this.startTime=time;}
    stop(time){this.stopped=time??true;}
  }
  return {sources,sampleRate:48000,createGain:()=>new Node(),createOscillator:()=>new Node(),
    createBufferSource(){const source=new Node();sources.push(source);return source;},
    createBuffer(channels,length){const data=new Float32Array(length);return {getChannelData:()=>data};}};
}

test('Relay opening leaves six rests after a centre, tip and intermediate strike',()=>{
  const score=relayScore(),steps=score.pattern.map((_,i)=>relayStep(score,i,patch,112));
  assert.deepEqual(steps.flatMap((n,i)=>n?[i]:[]),[0,5,9]);
  assert.deepEqual(steps.filter(Boolean).map(n=>n.degree),[0,4,7]);
  steps.filter(Boolean).forEach((n,i)=>{
    close(n.options.strike,[.5,.08,.34][i]);
    close(n.duration,60/112/4*patch.gate);
  });
  score.offsets[5]+=.42;
  close(relayStep(relayScore(score),5,patch,112).options.strike,.5);
  assert.deepEqual(relayScore(JSON.parse(JSON.stringify(score))),score);
});

test('Existing Relay scores keep every step, rest and global strike setting',()=>{
  const pattern=Array.from({length:16},(_,i)=>i-4),enabled=pattern.map((_,i)=>i!==0);
  const legacy=relayScore({pattern,enabled});
  assert.deepEqual(legacy,{pattern,enabled,offsets:Array(16).fill(0)});
  assert.equal(relayStep(legacy,0,patch,100),null);
  for(let i=1;i<16;i++)close(relayStep(legacy,i,patch,100).options.strike,patch.strike);
  assert.deepEqual(relayScore({pattern}).enabled,Array(16).fill(true));
  const imported=relayScore({pattern:[-10,90],offsets:[1.5,-3,NaN]});
  assert.deepEqual(imported.pattern.slice(0,2),[-7,21]);
  assert.deepEqual(imported.offsets.slice(0,3),[1,-1,0]);
});

test('Both edges of each tine trigger its own pitch after rotation',()=>{
  for(const [w,h] of [[1252,712],[816,327],[374,764],[300,480],[1152,740]]){
    const l=relayLayout(w,h);
    for(const t of l.tines)for(const fraction of [.05,.95])for(const strike of [.08,.5]){
      assert.deepEqual(relayHit(t.x+t.w*fraction,t.y+t.h*strike,l),{kind:'reed',index:t.index});
    }
    assert.ok(l.dials[0].y-l.dials[0].r-4>l.chamber.y+l.chamber.h);
  }
});

test('Each ribbon follows its scheduled gain through independent decay and a live slide',()=>{
  const ctx=context(),voice=createRelayVoice(ctx,220,{...patch,strike:.5},1);
  voice.start(1);
  assert.deepEqual(voice.sample(.99).levels,Array(6).fill(0));
  const first=voice.sample(1.004),t=1.43;
  for(const [i,mode] of voice.modes.entries()){
    const {initial,target}=mode.gain.gain;
    close(first.levels[i],initial.value);
    close(voice.sample(t).levels[i],target.value+(initial.value-target.value)*Math.exp(-(t-target.time)/target.decay));
  }
  const at=voice.sample(t);
  assert.ok(at.levels[5]/first.levels[5]<at.levels[0]/first.levels[0]*.2);
  voice.update(220,{...patch,strike:.08},t);
  assert.deepEqual(voice.sample(t).levels,at.levels);
  voice.sample(t+.0175).levels.forEach((level,i)=>close(level,(at.levels[i]+voice.modes[i].gain.gain.ramp.value)/2));
  assert.equal(voice.sample(t+.04).strike,.08);
  assert.ok(voice.sample(t+.04).levels[1]>at.levels[1]*5);
});

test('Centre strikes suppress even modes while an overlapping tip and host releases remain visible',()=>{
  const voice=strike=>({level:.75,relay:{levels:relayModes({...patch,strike}).map(m=>m.weight)}});
  const a=voice(.5),b=voice(.08),centre=relayLevels([a]),tip=relayLevels([b]),both=relayLevels([a,b]);
  for(const i of [1,3,5]){
    assert.ok(centre[i]<centre[i-1]*.12);
    assert.ok(tip[i]>centre[i]*5);
    assert.ok(both[i]>=tip[i]);
  }
  assert.deepEqual(relayLevels([a,b]),relayLevels([b,a]));
  assert.ok(relayLevels([{...a,level:.08}])[0]<centre[0]);
  assert.deepEqual(relayLevels([{...a,level:0}]),Array(6).fill(0));
});

test('Metal contact has bounded length, independent intensity and no effect on the shared unstruck bank',()=>{
  const ctx=context();
  createRelayVoice(ctx,220,{...patch,relayHammer:0},0);
  assert.equal(ctx.sources.length,0);
  const a=createRelayVoice(ctx,220,{...patch,strike:.5},1),b=createRelayVoice(ctx,220,{...patch,strike:.08},2);
  a.start();b.start();
  const [centre,tip]=ctx.sources;
  assert.equal(tip.buffer,centre.buffer);
  assert.ok(tip.output.gain.initial.value>centre.output.gain.initial.value*4);
  assert.equal(tip.startTime,2);
  const data=tip.buffer.getChannelData(0);
  assert.ok(data.length<.05*ctx.sampleRate&&data.every(n=>Number.isFinite(n)&&Math.abs(n)<1));
  assert.ok(Math.abs(data.at(-1))<.00001);
  b.stop(2.01);assert.equal(tip.stopped,2.01);
  b.dispose();assert.equal(tip.output,null);assert.deepEqual(b.sample(2.1).levels,Array(6).fill(0));
});
