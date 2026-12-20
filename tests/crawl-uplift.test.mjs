import test from 'node:test';
import assert from 'node:assert/strict';
import {CrawlWorld,crawlActuatorPoint} from '../instruments/crawl-world.js';
import {CrawlRenderer} from '../instruments/crawl-renderer.js';
import {crawlVoice,crawlContactVoice,crawlTapHarmonic,definition} from '../instruments/crawl.js';

function setup(population=1,reducedMotion=false){
 const world=new CrawlWorld(4187);
 world.resize(1252,720);
 world.update(0,{mode:'guide',population,reducedMotion});
 return world;
}
const control=(w,id)=>w.controls.find(q=>q.id===id);
function tap(w,id,pointer=1){
 const q=control(w,id),owner=w.setGuide(pointer,q.cx,q.cy);
 w.releaseGuide(pointer,true);
 return owner;
}
function visits(w,n){
 const events=[];
 for(let i=0;i<3200&&events.length<n;i++){
  for(const e of w.update(.05)){
   if(e.stop===null)continue;
   const creature=w.creatures.find(c=>c.id===e.creatureId);
   const grip=crawlActuatorPoint(control(w,e.controlId),w.panel.unit,w.time);
   assert.equal(creature.state,'operate');assert.ok(creature.reach.contact);
   assert.ok(Math.hypot(grip.x-creature.reach.tip.x,grip.y-creature.reach.tip.y)<1e-7);
   assert.equal(creature.reach.stop,e.stop);assert.notEqual(e.oldValue,e.value);
   events.push(e);
  }
 }
 assert.ok(events.length>=n,'the patrol must make progress');
 return events;
}
const spider=['v2-tone','v2-shape','v2-division'],beetle=['v3-tone','v3-shape','v3-division'];

test('a recycled pointer builds two independent patrols, advancing only at their own contacts',()=>{
 const w=setup(5),before=w.getData().controls;
 for(const id of spider)assert.equal(tap(w,id),'crawl-1');
 for(const id of beetle)assert.equal(tap(w,id),'crawl-2');
 assert.deepEqual(w.getData().controls,before);
 const events=visits(w,18),times=[];
 for(const [owner,route]of [['crawl-1',spider],['crawl-2',beetle]]){
  const part=events.filter(e=>e.creatureId===owner);
  assert.ok(part.length>=6);
  part.forEach((e,i)=>{assert.equal(e.stop,i%3);assert.equal(e.controlId,route[i%3]);});
  times.push(part[3].time-part[0].time);
 }
 assert.ok(times[0]<times[1],'the spider and beetle retain different travel times');
});

test('a partial patrol parks and an interrupted edit preserves the last committed stop',()=>{
 const w=setup(),before=w.getData().controls;
 tap(w,'v1-tone');
 const far=control(w,'v2-pitch');
 w.setGuide(7,far.cx,far.cy);w.releaseGuide(7,false);
 assert.deepEqual(w.getData().controls,before);
 assert.deepEqual(w.getData().guides[0].stops,['v1-tone']);
 const [first]=visits(w,1);assert.equal(first.controlId,'v1-tone');
 for(let i=0;i<200;i++)assert.deepEqual(w.update(.05),[]);
 const parked=w.getData();
 assert.equal(parked.guides[0].cursor,1);
 tap(w,'v2-pitch');tap(w,'step-04');
 assert.deepEqual(visits(w,3).map(e=>e.controlId),['v2-pitch','step-04','v1-tone']);
 const route=w.getData().guides;
 w.setGuide('keyboard',far.cx,far.cy);
 assert.deepEqual(w.getData().guides,route,'never save an uncommitted preview');
 w.releaseGuide('keyboard',false);assert.deepEqual(w.getData().guides,route);
 tap(w,'v3-range');assert.deepEqual(w.getData().guides[0].stops,['v3-range']);
 w.clearGuides();assert.equal(w.guides.size,0);
});

test('an occupied control delays a visit without substituting any nearby control',()=>{
 const w=setup(2),target=control(w,'v0-shape');
 const one=w.setGuide(9,target.cx,target.cy),two=w.setGuide(10,target.cx,target.cy);
 assert.notEqual(one,two);
 w.releaseGuide(9,true);w.releaseGuide(10,true);
 const delayed=w.creatures.find(c=>c.id===two);
 assert.equal(delayed.targetId,null);
 assert.equal(w.guides.get(two).cursor,0);
 const events=visits(w,2);
 assert.deepEqual(events.map(e=>e.creatureId),[one,two]);
 assert.ok(events[1].time>events[0].time);
 assert.ok(events.every(e=>e.controlId===target.id&&e.stop===0));
});

test('drag selects the animal at the start, commits the last preview and releases it on removal',()=>{
 const w=setup(5),owner=w.creatures[4],target=control(w,'v0-pitch'),before=w.getData().controls;
 assert.equal(w.setGuide(1,owner.x,owner.y),owner.id);
 assert.equal(w.setGuide(1,target.cx,target.cy),owner.id);
 assert.deepEqual(w.getData().guides,[]);
 w.releaseGuide(1,true);
 assert.deepEqual(w.guides.get(owner.id).stops,[target.id]);
 assert.deepEqual(w.getData().controls,before);
 w.update(0,{population:4});assert.equal(w.guides.size,0);
});

test('a protected clock contact is a rest, without stalling the route or silencing the sequencer',()=>{
 const w=setup(),steps=w.controls.filter(q=>q.key==='step');
 w.setData({mode:'guide',controls:Object.fromEntries(steps.map(q=>[q.id,Number(q.index<3)]))});
 for(const id of ['step-00','v2-division','step-03'])tap(w,id);
 const [first,second]=visits(w,2);
 assert.deepEqual([first.stop,second.stop],[1,2]);
 assert.equal(steps[0].value,1);assert.equal(steps[3].value,1);
});

test('restore and rotation resolve the next physical grip by ID and accept legacy destinations',()=>{
 const w=setup();
 for(const id of spider)tap(w,id);
 visits(w,1);
 const saved=structuredClone(w.getData()),copy=setup();
 copy.setData(saved);copy.resize(374,765);
 assert.deepEqual(copy.getData().controls,saved.controls);
 const next=control(copy,spider[1]),g=copy.guides.get('crawl-0');
 assert.deepEqual([g.x,g.y,g.cursor],[next.cx,next.cy,1]);
 assert.deepEqual(visits(copy,3).map(e=>e.controlId),[spider[1],spider[2],spider[0]]);
 const legacy={creatureId:'crawl-0',x:.5,y:.25};
 copy.setData({...saved,guides:[legacy]});assert.deepEqual(copy.getData().guides,[legacy]);
 copy.setData({...saved,guides:[{...legacy,stops:['bad',null,'v0-tone','v3-pitch'],cursor:Infinity}]});
 assert.deepEqual(copy.getData().guides[0].stops,['v0-tone']);
 assert.equal(copy.getData().guides[0].cursor,0);
 copy.setData({...saved,guides:[{...legacy,stops:['bad']}]});assert.equal(copy.guides.size,0);
});

test('reduced motion preserves the phrase and only the actuated stop lights, including repeated visits',()=>{
 const a=setup(),b=setup(1,true),renderer=new CrawlRenderer();
 for(const w of [a,b])for(const id of ['v1-shape','v1-shape','v1-tone'])tap(w,id);
 const ctx={beginPath(){},moveTo(){},lineTo(){},stroke(){}};
 const badges=()=>renderer.patrols(ctx,b,renderer.palette({}),b.panel.unit,[...b.guides.values()]);
 assert.equal(badges().filter(pin=>pin.touched).length,0);
 assert.notEqual(badges()[0].y,badges()[1].y);
 for(const stop of [0,1,2,0]){
  assert.deepEqual(visits(a,1),visits(b,1));
  assert.deepEqual(badges().filter(pin=>pin.touched).map(pin=>pin.index),[stop]);
  for(let frame=0;frame<9;frame++){a.update(.05);b.update(.05);}
  assert.equal(badges().filter(pin=>pin.touched).length,0);
 }
});

test('the three contact articulations keep the panel pitch and synthesis intact',()=>{
 const w=setup(),before=w.getData().controls;
 for(let lane=0;lane<4;lane++){
  const voice=crawlVoice(lane,w.controls,definition.defaultSound,(degree,octave)=>50+octave*12+degree);
  const notes=[0,1,2].map(stop=>crawlContactVoice(voice,stop)),[first,second,third]=notes;
  assert.equal(voice.division,[3,6,4,8][lane]);
  for(const n of notes){
   assert.equal(n.midi,voice.midi);assert.equal(n.options.waveform,voice.options.waveform);
   assert.equal(n.options.cutoff,voice.options.cutoff);assert.ok(n.options.attack<n.duration);
  }
  assert.ok(first.options.velocity>third.options.velocity&&third.options.velocity>second.options.velocity);
  assert.ok(second.duration<first.duration&&first.duration<third.duration);
  assert.ok(second.options.release<first.options.release&&first.options.release<third.options.release);
 }
 assert.deepEqual(w.getData().controls,before);
});

test('only a low sine audition adds a short, detune-matched third without modifying the bass patch',()=>{
 const w=setup(),voice=crawlVoice(0,w.controls,definition.defaultSound,(degree,octave)=>50+octave*12+degree);
 const before=structuredClone(voice),edge=crawlTapHarmonic(0,voice);
 assert.equal(voice.midi,38);
 assert.ok(Math.abs(2**((edge.midi-voice.midi)/12)-3)<1e-9);
 assert.equal(edge.options.detune,voice.options.detune);
 assert.equal(edge.options.pan,voice.options.pan);
 assert.ok(edge.options.velocity>0&&edge.options.velocity<voice.options.velocity*.3);
 assert.ok(edge.options.attack<edge.duration&&edge.duration+edge.options.release<.1);
 assert.equal(edge.options.sustain,0);assert.equal(edge.options.index,0);
 assert.ok(crawlTapHarmonic(0,{...voice,midi:46}).options.velocity<edge.options.velocity);
 assert.equal(crawlTapHarmonic(0,{...voice,midi:48}),null);
 for(const lane of [1,2,3])assert.equal(crawlTapHarmonic(lane,voice),null);
 for(const waveform of ['triangle','wavetable'])assert.equal(crawlTapHarmonic(0,{...voice,options:{...voice.options,waveform}}),null);
 assert.deepEqual(voice,before);
});
