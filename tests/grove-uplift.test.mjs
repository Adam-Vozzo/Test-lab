import test from 'node:test';
import assert from 'node:assert/strict';
import {GroveWorld,SPECIES_ORDER} from '../instruments/grove-world.js';
import {GroveRenderer,skyDay} from '../instruments/grove-renderer.js';
import {GroveConductor,definition,phaseName,drawStrumContacts,traitDock,bindDayHold,syncDayHold} from '../instruments/grove.js';

const sound=definition.defaultSound,beat=60/112/4;
function perform(world,conductor,bars,settings=sound,reducedMotion=false){
 const notes=[];
 for(let i=0;i<bars*16;i++){
  for(const e of conductor.step(i,world.time,beat,settings))notes.push({step:i,kind:e.kind,degree:e.degree,species:e.animal.species,accent:e.accent});
  world.update(beat,{playing:true,advanceDay:false,reducedMotion});
 }
 return notes;
}

test('the musical day reaches the fireflies with either motion preference',()=>{
 for(const reducedMotion of [true,false]){
  const world=new GroveWorld(7),start=world.day,heard=new Set();
  let night=false;
  for(let i=0;i<sound.dayLength*16;i++){
   world.update(beat,{playing:true,bpm:112,dayLength:sound.dayLength,reducedMotion});
   if(i*beat<40&&world.activity('firefly')>.8)night=true;
   for(const e of world.step(i,world.time,beat))heard.add(e.animal.species);
  }
  assert.ok(night);
  assert.deepEqual(heard,new Set(SPECIES_ORDER));
  assert.ok(Math.abs(world.day-start)<1e-10);
 }
 assert.equal(skyDay(.35,true),skyDay(.52,true));
 assert.equal(skyDay(.97,true),skyDay(.1,true));
 assert.notEqual(skyDay(.5,true),skyDay(.92,true));
 assert.equal(skyDay(.38,false),.38);
});

test('the host clock advances in bars without requiring a rendered frame',()=>{
 const world=new GroveWorld(),conductor=new GroveConductor(world),start=world.day;
 const notes=[];
 for(let i=0;i<64;i++)notes.push(...conductor.step(i,i*.07,.07,{...sound,dayLength:4}));
 assert.ok(notes.some(e=>e.kind==='glint'));
 assert.ok(Math.abs(world.day-start)<1e-10);
 world.update(.05,{advanceDay:false,playing:true});
 assert.ok(Math.abs(world.day-start)<1e-10,'render did not advance a second time');
});

test('a full score is unchanged by sparse graphics, reduced motion and audio lookahead',()=>{
 function score(frames,reducedMotion,lead){
  const world=new GroveWorld(),conductor=new GroveConductor(world),notes=[];
  for(let i=0;i<sound.dayLength*16;i++){
   const at=i*beat,dt=(Math.max(0,at-lead)-world.time)/frames;
   for(let j=0;j<frames;j++)world.update(dt,{advanceDay:false,playing:true,reducedMotion});
   for(const e of conductor.step(i,at,beat,sound))notes.push([i,e.animal.id,e.kind,e.degree,e.octave]);
  }
  return notes;
 }
 const full=score(8,false,0);
 assert.deepEqual(score(1,false,.06),full);
 assert.deepEqual(score(1,true,.06),full);
});

test('the morning call passes to fireflies on the same syncopated beats',()=>{
 const world=new GroveWorld(),conductor=new GroveConductor(world);
 conductor.held=true;
 const day=perform(world,conductor,1);
 assert.deepEqual(new Set(day.map(n=>n.kind)),new Set(['croak','song','hum','footfall']));
 const song=day.filter(n=>n.kind==='song');
 assert.deepEqual(song.map(n=>n.step),[3,6,8,12]);
 assert.deepEqual(song.map(n=>n.degree-song[0].degree),[0,2,1,0]);
 conductor.seek(19*60+30);
 const night=perform(world,conductor,1);
 assert.deepEqual(night.filter(n=>n.kind==='glint').map(n=>n.step),song.map(n=>n.step));
 assert.ok(!night.some(n=>n.kind==='hum'||n.kind==='song'));
});

test('scrubbing, cancelling and holding never strand the clock or a landing',()=>{
 const world=new GroveWorld(),conductor=new GroveConductor(world),start=world.day;
 const bee=world.animals.find(a=>a.species==='bee');
 bee.landing={step:0,flower:world.flowers[0]};
 assert.ok(conductor.grab(3));assert.equal(conductor.grab(4),false);
 conductor.seek(18*60+50);
 assert.equal(phaseName(world.day),'Dusk');
 const heldDay=world.day,notes=perform(world,conductor,1);
 assert.equal(world.day,heldDay);
 assert.ok(!notes.some(n=>n.kind==='hum'));
 assert.ok(notes.some(n=>n.kind==='glint'));
 conductor.release(4,true);assert.ok(conductor.frozen);
 conductor.release(3,true);assert.equal(world.day,start);assert.ok(!conductor.frozen);
 conductor.grab(8);conductor.seek(1400);conductor.held=true;conductor.release(8);
 perform(world,conductor,1);assert.equal(world.day,1400/1440);
 conductor.held=false;perform(world,conductor,1);assert.equal(phaseName(world.day),'Night');assert.ok(world.day<.1);
});

test('a solo lasts exactly one bar, respects levels and ends when the player sleeps',()=>{
 const world=new GroveWorld(),conductor=new GroveConductor(world);
 conductor.isolate('finch');
 const notes=perform(world,conductor,2);
 assert.deepEqual(notes.filter(n=>n.step<16).map(n=>n.kind),Array(4).fill('song'));
 assert.ok(notes.some(n=>n.step>=16&&n.kind!=='song'));assert.equal(conductor.solo,null);
 conductor.isolate('bee');conductor.seek(1350);
 assert.ok(perform(world,conductor,1).some(n=>n.kind==='glint'));
 assert.equal(conductor.solo,null);
 conductor.isolate('firefly');
 const quiet=perform(world,conductor,1,{...sound,sparkle:0});
 assert.equal(conductor.solo,null);assert.ok(!quiet.some(n=>n.kind==='glint'));
 assert.ok(quiet.some(n=>n.kind==='croak'));
});

test('a saved clearing and perch replace the composed opening positions',()=>{
 const world=new GroveWorld(),legacy=world.getData();
 legacy.day=.97;
 Object.assign(legacy.animals[0],{x:4.58,z:29.5});
 legacy.animals.find(a=>a.species==='frog').traits.size=.51;
 Object.assign(legacy.animals.find(a=>a.species==='finch'),{x:26.8,z:13.57});
 world.setData(legacy);
 assert.deepEqual(world.getData(),legacy);
});

test('Strum outlines stay beyond the fingertip and clear on release or orbit',()=>{
 const strokes=[],contacts=new Map([[2,{kind:'land',x:168,y:520,water:true}],[3,{kind:'animal'}]]);
 const c={save(){},restore(){},translate(x,y){this.center=[x,y];},beginPath(){},moveTo(){},lineTo(){},
  arc(x,y,r){this.radius=r;},stroke(){strokes.push([this.center,this.radius,this.strokeStyle,this.lineWidth]);}};
 drawStrumContacts(c,contacts);
 assert.equal(strokes.length,2);
 assert.deepEqual(strokes[0][0],[168,520]);
 assert.ok(strokes[0][1]>=28&&strokes[0][3]>strokes[1][3]);
 assert.notEqual(strokes[0][2],strokes[1][2]);
 contacts.set(4,{kind:'land',x:204,y:566,water:false});
 drawStrumContacts(c,contacts);
 assert.deepEqual(strokes[1],strokes[3],'holding a note does not animate its outline');
 assert.deepEqual(strokes[5][0],[204,566]);
 assert.notEqual(strokes[5][2],strokes[3][2]);
 contacts.delete(2);contacts.get(4).kind='orbit';drawStrumContacts(c,contacts);
 assert.equal(strokes.length,6);
});

test('fallback paints the pond and bank along the reported phone stroke beyond the island',t=>{
 t.mock.method(console,'warn',()=>{});
 const world=new GroveWorld(),r=new GroveRenderer({});
 r.resize(374,764);r.placeCamera();
 const samples=Array.from({length:10},(_,i)=>({x:168+4*i,y:520+46*i/9}));
 for(const p of samples){
  const ray=r.ray(p.x,p.y),g=world.pick(ray.origin,ray.dir);
  assert.ok(g&&g.x>=32);p.water=g.water;
 }
 assert.equal(samples[0].water,true);assert.equal(samples.at(-1).water,false);
 // Check actual painted polygons, including vertical faces between heights.
 const path=[],c={beginPath(){path.length=0;},moveTo(x,y){path.push([x,y]);},lineTo(x,y){path.push([x,y]);},closePath(){},stroke(){},
  fill(){
   for(const p of samples){
    let inside=false;
    for(let i=0,j=path.length-1;i<path.length;j=i++){
     const [x,y]=path[i],[x0,y0]=path[j];
     if((y>p.y)!==(y0>p.y)&&p.x<x+(x0-x)*(p.y-y)/(y0-y))inside=!inside;
    }
    if(inside)p.colour=this.fillStyle;
   }
  }};
 r.paintFallbackGround(c,world,definition.defaultAppearance);
 for(const p of samples)assert.ok(p.colour,'ground under '+p.x+','+p.y);
 assert.notEqual(samples[0].colour,samples.at(-1).colour);
});

test('the trait card leaves the clamped hare landing, its label and the tools clear',t=>{
 t.mock.method(console,'warn',()=>{});
 const world=new GroveWorld(),r=new GroveRenderer({}),hare=world.animals[0];
 r.resize(374,764);
 const ray=r.ray(169-8,607-8),g=world.pick(ray.origin,ray.dir);
 world.carry(hare,g.x,g.z);world.drop(hare);
 const foot=r.project(hare.x,hare.y,hare.z),label=r.project(hare.x,hare.y+2.8*(.75+.6*hare.traits.size),hare.z).y-24;
 const placed=traitDock(374,764,foot,label);
 assert.equal(placed.dock,'top');assert.ok(placed.room>=201&&126+placed.room<label);
 assert.equal(traitDock(374,764,{x:150,y:220},180).dock,'left');
 assert.equal(traitDock(1160,750,foot,label).dock,'right');
});

test('Hold accepts a touch without click exactly once and keeps its text node stable',()=>{
 const button=new EventTarget(),attrs=new Map(),node={nodeValue:'Hold'};let held=false,changes=0;
 Object.assign(button,{getBoundingClientRect:()=>({left:310,top:25,right:366,bottom:65}),firstChild:node,
  setAttribute:(k,v)=>attrs.set(k,v),getAttribute:k=>attrs.get(k)});
 const cancel=bindDayHold(button,()=>{held=!held;changes++;syncDayHold(button,held);});
 const send=(type,props={})=>button.dispatchEvent(Object.assign(new Event(type),{pointerId:5,pointerType:'touch',clientX:339,clientY:45,detail:1,...props}));
 syncDayHold(button,false);
 for(let i=0;i<6;i++){
  send('pointerdown');syncDayHold(button,held);send('pointerup');
  assert.equal(node.nodeValue,'Resume');
  send('pointerdown');send('pointerup');send('click');
  assert.equal(node.nodeValue,'Hold');
 }
 assert.equal(changes,12);assert.equal(button.firstChild,node);
 send('pointerdown');send('pointercancel');send('pointerup');
 send('pointerdown');send('pointerup',{clientX:100});
 send('pointerdown');cancel();send('pointerup');
 assert.equal(changes,12);
 send('click',{detail:0});assert.equal(held,true);
 send('pointerdown',{pointerType:'mouse'});send('click',{pointerType:'mouse'});assert.equal(held,false);
});
