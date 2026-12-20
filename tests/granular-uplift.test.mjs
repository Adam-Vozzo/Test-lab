import test from 'node:test';
import assert from 'node:assert/strict';
import {createSeedBuffer,definition,GrainCloud,grainPlan,grainPrint,satelliteTrack,seedAccent} from '../instruments/granular.js';

const seed=createSeedBuffer({
  sampleRate:24000,
  createBuffer(count,length,sampleRate){
    const channels=Array.from({length:count},()=>new Float32Array(length));
    return {length,sampleRate,duration:length/sampleRate,getChannelData:i=>channels[i]};
  }
});
const source=seed.getChannelData(0);
const options={duration:.32,pitch:0,jitter:.45,pitchJitter:12,density:22,gain:.24};

test('the projected pan target clears both panels over a full orbit, including after resize',()=>{
  for(const layout of [
    {cloud:{x:430,y:83,w:420,h:448},left:{x:39,w:415},right:{x:826}},
    {cloud:{x:372,y:84,w:436,h:461},left:{x:37,w:382},right:{x:761}},
    {cloud:{x:24,y:130,w:342,h:212},portrait:true}
  ]){
    const b=layout.cloud;
    for(const radius of [8,32])for(let i=0;i<360;i++){
      const phase=i*Math.PI/180,margin=Math.max(22,radius);
      const projected={x:1.5*Math.sin(phase),y:.5*Math.cos(phase)};
      const p=satelliteTrack(layout,phase,projected,radius);
      assert.ok(p.x-margin>=(layout.portrait?b.x:layout.left.x+layout.left.w));
      assert.ok(p.x+margin<=(layout.portrait?b.x+b.w:layout.right.x));
      assert.ok(p.y-margin>=b.y&&p.y+margin<=b.y+b.h);
      if(i===90)assert.ok(p.x>b.x+b.w*.75,'pan stays reachable away from the cloud centre');
    }
  }
});

test('a pin uses actual buffer seconds including zero, independent of scan, scatter and rate',()=>{
  for(const absoluteOffset of [0,.9,2.409,5.91]){
    for(let index=0;index<24;index++){
      const pitch=index-12;
      const p=grainPlan({...options,position:index/24,pitch,absoluteOffset},6,index);
      assert.equal(p.offset,absoluteOffset);
      assert.equal(p.position,absoluteOffset/6);
      assert.equal(p.pitch,pitch);
      assert.ok(p.offset+p.bufferLength<=6);
      assert.ok(Math.abs(p.duration*p.rate-p.bufferLength)<1e-10);
    }
  }
  const free=grainPlan({...options,jitter:0,position:.4},6);
  assert.ok(Math.abs(free.offset-2.4)<1e-12);
  assert.notEqual(free.offset,grainPlan({...options,jitter:0,position:.5},6).offset);
});

test('fixed cuts keep their signed square print, with no leakage from the next slice',()=>{
  const data=new Float32Array(600);
  data.fill(.7,100,200);data.fill(-.7,200,300);
  assert.ok(grainPrint(data,1,1,6).every(n=>n===4));
  assert.ok(grainPrint(data,2,1,6).every(n=>n===-4));
  const marks=[.9,2.4,4.26].map(offset=>grainPrint(source,offset,.32,6));
  assert.equal(new Set(marks.map(m=>m.join(','))).size,3);
  for(let i=0;i<20;i++){
    const p=grainPlan({...options,absoluteOffset:2.4,position:i/20},6,i);
    assert.deepEqual(grainPrint(source,p.offset,p.bufferLength,6),marks[1]);
  }
});

test('the seed opens with low strokes, a breath an octave up, then a ringing fifth',()=>{
  const partial=(offset,harmonic)=>{
    let re=0,im=0;
    for(let i=0;i<seed.sampleRate*.32;i++){
      const v=source[Math.round(offset*seed.sampleRate)+i],a=2*Math.PI*146.8323839587*harmonic*i/seed.sampleRate;
      re+=v*Math.cos(a);im+=v*Math.sin(a);
    }
    return Math.hypot(re,im);
  };
  assert.ok(partial(.9,1)>partial(.9,2)*2);
  assert.ok(partial(2.4,2)>partial(2.4,1)*5);
  assert.ok(partial(4.26,3)>partial(4.26,1));
  assert.ok(seedAccent(.15,0)>seedAccent(.15,.9)*4);
  assert.ok(seedAccent(.15,1)>seedAccent(.15,1.95)*4);
  assert.ok(seedAccent(.4,1)>seedAccent(.4,0)*3);
  assert.equal(definition.defaultSound.windowBeats,2);
});

test('the audio source and visual record share the pin and phase-aligned clock',()=>{
  const param={setTargetAtTime(){},setValueAtTime(){},setValueCurveAtTime(){}};
  const node={connect(){},disconnect(){}},starts=[];
  const context={
    currentTime:1,
    createBufferSource:()=>({...node,playbackRate:param,start(...args){starts.push(args);},stop(){}}),
    createStereoPanner:()=>({...node,pan:param}),
    createGain:()=>({...node,gain:param}),
    createBiquadFilter:()=>({...node,frequency:param,Q:{}})
  };
  const cloud=new GrainCloud({context,output:{}});
  cloud.setBuffer(seed);
  const hz=146.8323839587;
  for(let i=0;i<15;i++){
    const when=1.01+i/22;
    const e=cloud.schedule(when,{...options,absoluteOffset:2.417,position:i/15,coherent:true,window:1,bufferRootShift:2});
    assert.equal(e.pinned,true);
    assert.deepEqual(starts.at(-1),[e.when,2.417,e.bufferLength]);
    const rate=2**(2/12),cycles=(e.when*rate-e.offset)*hz;
    assert.ok(e.when>=when&&e.when-when<1/(hz*rate));
    assert.ok(Math.abs(cycles-Math.round(cycles))<1e-10);
  }
  cloud.stop();
  assert.equal(cloud.events.length,0);
  cloud.destroy();
});

function releaseFixture(hold=true){
  function param(){
    return {
      value:1,events:[],
      setTargetAtTime(){},setValueAtTime(v,t){this.events.push(['set',v,t]);},
      setValueCurveAtTime(curve,when,duration){this.events.push(['curve',this.value,when,duration]);},
      cancelAndHoldAtTime:hold?function(t){this.events.push(['hold',t]);}:undefined,
      cancelScheduledValues(t){this.events.push(['cancel',t]);},
      linearRampToValueAtTime(v,t){this.events.push(['ramp',v,t]);}
    };
  }
  const node=()=>({connect(){},disconnected:0,disconnect(){this.disconnected++;}});
  const voice=()=>({...node(),start(){},stops:[],stop(t){this.stops.push(t);}});
  const context={
    currentTime:1,state:'running',
    createBufferSource:()=>({...voice(),playbackRate:param()}),
    createOscillator:()=>({...voice(),frequency:param(),setPeriodicWave(){}}),
    createPeriodicWave:()=>({}),createStereoPanner:()=>({...node(),pan:param()}),
    createGain:()=>({...node(),gain:param()}),createBiquadFilter:()=>({...node(),frequency:param(),Q:{}})
  };
  const cloud=new GrainCloud({context,output:{}});
  cloud.setBuffer(seed);
  const add=(when,id)=>{
    cloud.schedule(when,{...options,position:.15,pitchJitter:0,tableMix:.4,contactId:id});
    return [...cloud.pool].at(-1);
  };
  return {cloud,context,add};
}

test('both gain layers are silent before a fractional-sample Hann start',()=>{
  const {cloud,add}=releaseFixture();
  const when=3.008+1/22,n=add(when,1);
  for(const layer of [n.gain,n.tableGain])assert.deepEqual(layer.gain.events,[['curve',0,when,.32]]);
  cloud.destroy();
});

test('cancellation fades just the sounding pair and drops its queued grains immediately',()=>{
  const {cloud,context,add}=releaseFixture();
  const first=add(1,1),next=add(1.22,1),second=add(1,2);
  context.currentTime=1.15;
  cloud.cancelContact(1);
  assert.deepEqual([...cloud.pool],[second]);
  assert.deepEqual([...cloud.releasing],[first]);
  assert.deepEqual(cloud.events.map(e=>e.id),[first.record.id,second.record.id]);
  for(const layer of [first.gain,first.tableGain]){
    assert.deepEqual(layer.gain.events.slice(1),[['hold',1.15],['ramp',0,1.15+.008]]);
  }
  for(const key of ['source','oscillator']){
    assert.equal(first[key].stops.at(-1),1.15+.008);
    assert.equal(next[key].stops.at(-1),undefined);
    assert.equal(second[key].stops.length,1);
  }
  for(const key of ['source','gain','pan','oscillator','tableGain']){
    assert.equal(next[key].disconnected,1);
    assert.equal(first[key].disconnected,0);
    assert.equal(second[key].disconnected,0);
  }
  const tone=cloud.tone;
  cloud.stop();cloud.destroy();
  assert.equal(cloud.pool.size,0);assert.equal(cloud.releasing.size,2);
  assert.equal(tone.disconnected,0);
  assert.equal(first.source.stops.length,2,'repeated stops leave the original release intact');
  first.source.onended();assert.equal(tone.disconnected,0);
  second.source.onended();assert.equal(tone.disconnected,1);
  assert.equal(cloud.releasing.size,0);
  for(const n of [first,second])for(const key of ['source','gain','pan','oscillator','tableGain'])assert.equal(n[key].disconnected,1);
});

test('fallback ramps start at the Hann level and never extend a grain past its natural end',()=>{
  const {cloud,context,add}=releaseFixture(false);
  const n=add(1,1);
  context.currentTime=1.316;cloud.stop();
  for(const [layer,factor] of [[n.gain,.6],[n.tableGain,.4*.8]]){
    const [,cancel,set,ramp]=layer.gain.events;
    assert.deepEqual(cancel,['cancel',0]);
    assert.equal(set[0],'set');assert.equal(set[2],context.currentTime);
    assert.ok(Math.abs(set[1]-n.record.level*factor*Math.sin(Math.PI*.316/.32)**2)<1e-12);
    assert.deepEqual(ramp,['ramp',0,1.32]);
  }
  n.source.onended();cloud.destroy();
});

test('an interrupted audio clock releases ownership even if onended never fires',()=>{
  const {cloud,context,add}=releaseFixture();
  const first=add(1,1),second=add(1,2),tone=cloud.tone;
  context.currentTime=1.1;
  cloud.cancelContact(1);assert.equal(cloud.releasing.size,1);
  context.state='suspended';cloud.destroy();
  assert.equal(cloud.releasing.size,0);assert.equal(cloud.pool.size,0);
  for(const n of [first,second]){
    assert.equal(n.source.onended,null);
    assert.equal(n.source.disconnected,1);assert.equal(n.oscillator.disconnected,1);
  }
  assert.equal(tone.disconnected,1);
});
