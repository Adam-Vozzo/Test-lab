import test from 'node:test';
import assert from 'node:assert/strict';
import {GroveWorld,SIZE,SEA,EXTENT,makeHeightAt,materialAt,SPECIES_ORDER} from '../instruments/grove-world.js';
import {groveVoice,phaseName} from '../instruments/grove.js';
import {renderedHeight,FINE} from '../instruments/grove-renderer.js';

const quantize=(degree,octave=0)=>48+[0,2,3,5,7,9,10][((Math.round(degree)%7)+7)%7]+12*(Math.floor(Math.round(degree)/7)+octave);
const beat=60/112/4;
function run(world,bars,day){world.day=day;const tally={};for(let i=0;i<bars*16;i++){world.update(beat*.5,{playing:true,dayLength:1e6});for(const e of world.step(i,world.time,beat))tally[e.kind]=(tally[e.kind]||0)+1;world.update(beat*.5,{playing:true,dayLength:1e6});}return tally;}

test('the island is deterministic, varied and continuous with the landscape around it',()=>{
 const a=new GroveWorld(7),b=new GroveWorld(7);assert.deepEqual([...a.heights],[...b.heights]);
 const kinds=new Set([...a.heights].map(materialAt));for(const k of['bed','sand','grass','stone','snow'])assert.ok(kinds.has(k),k);
 const at=makeHeightAt(7);for(let i=0;i<SIZE;i++){assert.ok(Math.abs(at(-1,i)-at(0,i))<=3);assert.ok(Math.abs(at(SIZE,i)-at(SIZE-1,i))<=3);}
 assert.equal(a.height(-40,-40),at(-40,-40));assert.ok(a.trees.length>=8&&a.flowers.length>=12&&a.shoreCells().length>10);
});

test('far terrain is drawn in 2×2 columns that tile without gaps',()=>{
 const w=new GroveWorld(7);assert.equal(renderedHeight(w,FINE.min,FINE.min),w.height(FINE.min,FINE.min));
 const x=EXTENT.min+10,z=EXTENT.min+10;assert.equal(renderedHeight(w,x,z),renderedHeight(w,x+1,z+1));assert.equal(renderedHeight(w,EXTENT.max,0),null);
});

test('each species plays its role, and the day decides who is awake',()=>{
 const day=run(new GroveWorld(7),16,.45),night=run(new GroveWorld(7),16,.95);
 for(const k of['song','footfall','hum'])assert.ok(day[k]>0,k);assert.ok(!day.glint);
 assert.ok(night.croak>0&&night.glint>0);assert.ok(!night.song&&!night.hum);
 assert.ok(night.croak/16>day.croak/16,'frogs chorus louder at night');
});

test('footfalls are pitched and voiced by the ground they land on',()=>{
 const w=new GroveWorld(7),hare=w.animals.find(a=>a.species==='hare');
 for(let z=0;z<SIZE;z++)for(let x=0;x<SIZE;x++){const e=w.footfall(hare,x+.5,z+.5,0),h=w.height(x+.5,z+.5);assert.equal(e.degree,Math.max(0,h-SEA));assert.equal(e.material,materialAt(h));}
 const stone=groveVoice('footfall',{material:'stone',degree:6},{},quantize),sand=groveVoice('footfall',{material:'sand',degree:0},{},quantize);
 assert.equal(stone.options.waveform,'resonator');assert.ok(stone.options.material>sand.options.material&&stone.options.damping<sand.options.damping);assert.ok(stone.midi>sand.midi);
});

test('traits shape sound: size lowers, voice brightens, levels scale',()=>{
 const small=groveVoice('croak',{degree:0,octave:0,traits:{size:.2,energy:.5,voice:.2}},{},quantize),bright=groveVoice('croak',{degree:0,octave:-1,traits:{size:.9,energy:.5,voice:.9}},{bass:.5},quantize);
 assert.ok(bright.midi<small.midi);assert.ok(bright.options.cutoff>small.options.cutoff);assert.ok(bright.options.velocity<small.options.velocity*.8);
 const w=new GroveWorld(7),frog=w.animals.find(a=>a.species==='frog');frog.traits.size=.9;assert.equal(w.croak(frog,0,beat).octave,-1);frog.traits.size=.2;assert.equal(w.croak(frog,0,beat).octave,0);
});

test('bees hum the flower they visit; flowers take their note from the ground',()=>{
 const w=new GroveWorld(7),f=w.plantFlower(10.5,20.5);assert.ok(f);assert.equal(f.degree,((w.height(10.5,20.5)-SEA)*2+Math.round((10.5+20.5)*.11))%7);
 assert.equal(w.plantFlower(25,22),w.isWater(25,22)?null:w.flowers.at(-1));
 const bee=w.animals.find(a=>a.species==='bee'),e=w.hum(bee,f,0,beat);assert.equal(e.degree,f.degree);assert.ok(e.duration>beat*5);
});

test('carried animals leave the simulation until dropped; lures draw hares',()=>{
 const w=new GroveWorld(7),hare=w.animals.find(a=>a.species==='hare');w.carry(hare,12,12);assert.ok(hare.carried&&hare.y>w.surface(12,12));
 assert.ok(!w.step(0,0,beat).some(e=>e.animal===hare));w.drop(hare);assert.equal(hare.y,w.surface(12,12));
 const lure=w.addLure(hare.x+4,hare.z);let closer=0;for(let i=0;i<20;i++){const d=w.destination(hare);if(d&&Math.hypot(d.x-lure.x,d.z-lure.z)<Math.hypot(hare.x-lure.x,hare.z-lure.z))closer++;}assert.ok(closer>=14,closer);
});

test('populations follow the counts, and saved data restores the island',()=>{
 const w=new GroveWorld(7);w.setCounts({hare:6,frog:0,finch:1,bee:2,firefly:10});for(const s of SPECIES_ORDER)assert.equal(w.animals.filter(a=>a.species===s).length,w.counts[s]);
 w.animals[0].traits.voice=.11;const data=JSON.parse(JSON.stringify(w.getData())),v=new GroveWorld(7);v.setData(data);
 assert.deepEqual(v.getData().animals,data.animals);assert.deepEqual(v.getData().flowers,data.flowers);assert.ok(Math.abs(v.day-data.day)<1e-9);
 v.setData({animals:[{species:'dragon',x:1,z:1},{species:'hare',x:'bad',z:1e9,traits:{size:9}}],flowers:[{x:NaN,z:1}],day:'x'});assert.equal(v.animals.length,1);assert.ok(v.animals[0].x>=0&&v.animals[0].z<=SIZE&&v.animals[0].traits.size<=1);
});

test('the ground under a ray is found across the whole landscape',()=>{
 const w=new GroveWorld(7),hit=w.pick({x:16.5,y:60,z:16.5},{x:0,y:-1,z:0});assert.equal(hit.y,w.surface(16.5,16.5));
 const far=w.pick({x:-60.5,y:80,z:-60.5},{x:0,y:-1,z:0});assert.ok(far&&far.y===w.surface(-60.5,-60.5));assert.equal(w.pick({x:0,y:10,z:0},{x:0,y:1,z:0}),null);
 assert.equal(phaseName(.5),'Noon');assert.equal(phaseName(.27),'Dawn');assert.equal(phaseName(.02),'Night');
});
