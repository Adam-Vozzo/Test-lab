import assert from 'node:assert/strict';
import test from 'node:test';
import {mount,definition,RAIN_FALL,rainScore,rosePetalDegree} from '../instruments/roses.js';
import {organLayout} from '../instruments/roses-garden.js';
import {buildRoseGeometry} from '../instruments/roses-geometry.js';
import {splitLayout} from '../instrument-layout.js';

const sound=definition.defaultSound;
const score=(density,wind=sound.rainWind)=>Array.from({length:16},(_,i)=>
  rainScore(i,i%5,{...sound,rainWind:wind,rainDensity:density}));

test('Roses uncovers sparse drops, clustered showers and five paired impacts',()=>{
  const [dry,mist,shower,storm]=[0,.2,.7,1].map(density=>score(density));
  assert.deepEqual([dry,mist,shower,storm].map(phrase=>phrase.flat().length),[0,3,10,21]);
  assert.deepEqual(mist.flatMap((notes,i)=>notes.length?[i]:[]),[0,7,12]);
  assert.equal(shower.filter(notes=>notes.length>1).length,0);
  assert.equal(storm.filter(notes=>notes.length===2).length,5);
  for(const i of [0,7,12])assert.ok(shower[i].length);
  assert.deepEqual(rainScore(0,-1,{...sound,rainDensity:1}),[]);
  const [accent]=shower[0],[soft]=shower[3];
  assert.ok(accent.velocity>soft.velocity&&accent.roseGlass>soft.roseGlass);
  assert.ok(accent.attack<soft.attack&&accent.release>soft.release);
});

test('Wind reaches higher petals on the same flower and survives layer edits',()=>{
  const left=score(1,-.8),right=score(1,.8);
  for(const petalLayers of [2,5]){
    const ids=new Map(buildRoseGeometry({petalLayers}).petals.map(p=>[p.id,p.flower]));
    for(let i=0;i<16;i++){
      const flower=i%5;
      for(const note of [...left[i],...right[i]]){
        assert.equal(ids.get(note.petal),flower);
        assert.ok(Math.abs(note.pan)<=1&&note.velocity<=1);
      }
      const a=left[i][0],b=right[i][0];
      assert.equal(rosePetalDegree(b.petal,flower)-rosePetalDegree(a.petal,flower),2);
      assert.ok(a.pan<b.pan);
    }
  }
});

test('Roses schedules a complete score before a single frame, independent of camera',()=>{
  // No canvas paints or geometric projections are available to the sequencer.
  const element=()=>({style:{},dataset:{},append(){},remove(){},addEventListener(){},removeEventListener(){},
    querySelector:element,getContext:()=>({setTransform(){}}),setAttribute(){},getBoundingClientRect:()=>({width:380,height:370})});
  const events=[],api={state:{bpm:120,sound:{...sound,bedLevel:0}},
    quantize:degree=>degree,noteCancel(){},audio:{now:0,pulse:(id,midi,options,when,duration)=>events.push({midi,when,duration})}};
  globalThis.document={createElement:element};globalThis.window={devicePixelRatio:1};
  try{
    const controller=mount(element(),api);
    const run=()=>{
      controller.setPlaying(true);
      for(let step=0;step<32;step++)controller.onStep(step%16,step*.125);
      controller.setPlaying(false);
      return events.splice(0);
    };
    const initial=run();
    assert.equal(initial.length,10);
    assert.equal(initial[0].when,RAIN_FALL);
    assert.equal(initial[1].when,.5+RAIN_FALL);
    assert.equal(initial[0].duration,.25*sound.gate);
    controller.setData({camera:{yaw:Math.PI,pitch:1.2,zoom:3.2,offsetX:1}});
    assert.deepEqual(run(),initial);
    const saved=controller.getData();
    saved.pattern[0]=-1;controller.setData(saved);
    assert.deepEqual(run(),initial.slice(1));
    controller.destroy();
  }finally{delete globalThis.document;delete globalThis.window;}
});

test('Roses keeps memory seeds individually reachable across orientation changes',()=>{
  for(const [width,height] of [[390,772],[844,332],[320,628],[1280,728],[1024,696]]){
    const {left:{w,h}}=splitLayout(width,height,{}, {pad:5,gap:16});
    const geom=organLayout(w,h);
    const controls=Object.values(geom).filter(p=>p.touch);
    for(const p of controls){
      assert.ok(p.touch<=Math.min(p.x,p.y,w-p.x,h-p.y));
      for(const q of controls)if(p!==q)
        assert.ok(Math.hypot(p.x-q.x,p.y-q.y)>Math.max(p.touch,q.touch));
    }
    for(let i=0;i<16;i++){
      const p=geom['step'+i];
      assert.ok(p.touch>=14);
      for(let j=0;j<i;j++){
        const q=geom['step'+j];
        assert.ok(Math.hypot(p.x-q.x,p.y-q.y)>=p.touch+q.touch);
      }
    }
  }
});
