// Grove: a voxel island whose wildlife composes the music.
//
// This module is pure simulation, with no DOM or WebGL, so it runs in tests.
// The terrain is a heightfield of voxel columns. Five species live on it and
// each owns one musical role:
//   hare      percussion  footfalls on the land; the ground under them sets pitch and material
//   frog      bass        croaks at the water's edge in an interlocking rhythm
//   finch     melody      sings phrases from treetops; the perch height sets register
//   bee       drone       hums the note of each flower it visits
//   firefly   sparkle     glints after dusk; altitude sets pitch
// A day cycle decides who is awake, so the arrangement changes on its own.
// The player moves animals, scatters lures, plants flowers and edits traits.

export const SIZE=32,SEA=4,MAX_HEIGHT=14;
const TAU=Math.PI*2;
export const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,Number.isFinite(v)?v:a));
const lerp=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
export const daylightAt=day=>smooth(.2,.3,day)*(1-smooth(.7,.8,day));

// The same call passes from a morning perch to the lights over the pond.
const CALL_STEPS=[3,6,8,12],CALL_DEGREES=[0,2,1,0],CALL_ACCENTS=[1,.82,.68,.86];

export function seeded(seed=1){let n=seed>>>0||1;return()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};}

export const SPECIES={
 hare:{name:'Hare',role:'Percussion · footfalls on the land',habitat:'land',max:6},
 frog:{name:'Frog',role:'Bass · croaks at the water’s edge',habitat:'shore',max:6},
 finch:{name:'Finch',role:'Melody · sings from treetops',habitat:'air',max:6},
 bee:{name:'Bee',role:'Drone · hums the flowers it visits',habitat:'air',max:6},
 firefly:{name:'Firefly',role:'Sparkle · glints after dusk',habitat:'air',max:10}
};
export const SPECIES_ORDER=['hare','frog','finch','bee','firefly'];
export const TRAITS=[
 ['size','Size','Body size. Larger animals sound lower.'],
 ['energy','Energy','How often the animal moves and how many notes it plays.'],
 ['voice','Voice','Brightness and range of its voice.']
];

/** Material of a column top: water bed, sand, grass, stone or snow. */
export function materialAt(height){return height<SEA?'bed':height<=SEA?'sand':height>=12?'snow':height>=10?'stone':'grass';}

/** Smooth value noise over a 64-cell lattice, so the landscape does not visibly repeat. */
function valueNoise(random){
 const N=64,grid=new Float32Array(N*N);for(let i=0;i<grid.length;i++)grid[i]=random();
 return(x,y)=>{const ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy,ux=fx*fx*(3-2*fx),uy=fy*fy*(3-2*fy),g=(a,b)=>grid[(((b%N)+N)%N)*N+(((a%N)+N)%N)];
  return lerp(lerp(g(ix,iy),g(ix+1,iy),ux),lerp(g(ix,iy+1),g(ix+1,iy+1),ux),uy);};
}

/** The rendered landscape extends far past the playable island in every direction. */
export const EXTENT={min:-96,max:SIZE+96};

/**
 * Continuous height for any world position. Inside the playable square it is a
 * meadow with a snowy peak and a lake; outward it rolls on through hills and
 * lakes, rising to a ring of distant mountains that fades into the haze.
 */
export function makeHeightAt(seed=7){
 const random=seeded(seed),a=valueNoise(random),b=valueNoise(random),hills=valueNoise(random),peaks=valueNoise(random),lakes=valueNoise(random);
 const peak={x:SIZE*.26,z:SIZE*.27},lake={x:SIZE*.68,z:SIZE*.7},cx=SIZE/2,cz=SIZE/2;
 return(x,z)=>{
  x=Math.floor(x);z=Math.floor(z);
  const n=a(x/8,z/8)*.62+a(x/4+3,z/4+5)*.26+b(x/2,z/2)*.12;
  const ridge=Math.exp(-(((x-peak.x)/5.6)**2+((z-peak.z)/5)**2))+Math.exp(-(((x-peak.x-6)/4)**2+((z-peak.z+1)/3.4)**2))*.55;
  const basin=Math.exp(-(((x-lake.x)/7.2)**2+((z-lake.z)/5.6)**2))+Math.exp(-(((x-SIZE*.97)/3.5)**2+((z-lake.z-1)/4.5)**2))*.9;
  const far=Math.hypot(x-cx,z-cz),outside=smooth(18,34,far),distant=smooth(52,96,far);
  const rolling=(hills(x/22,z/22)-.45)*5*outside,pond=smooth(.36,.2,lakes(x/16+9,z/16+4))*5.5*outside*(1-distant);
  const range=distant*(Math.max(0,peaks(x/11,z/11)-.44)*24+peaks(x/4,z/4)*2)+outside*Math.max(0,hills(x/9+7,z/9+2)-.62)*14;
  return Math.round(clamp(4.6+n*3.2+ridge*7.6-basin*5.4+rolling-pond+range,1,24));
 };
}

/** Heights of the playable square. */
export function generateTerrain(seed=7){const at=makeHeightAt(seed),heights=new Uint8Array(SIZE*SIZE);for(let z=0;z<SIZE;z++)for(let x=0;x<SIZE;x++)heights[z*SIZE+x]=at(x,z);return heights;}

function placeTrees(heights,random){
 const trees=[];
 for(let attempt=0;attempt<400&&trees.length<11;attempt++){
  const x=1+Math.floor(random()*(SIZE-2)),z=1+Math.floor(random()*(SIZE-2)),h=heights[z*SIZE+x];
  if(materialAt(h)!=='grass'||h<SEA+2)continue;
  if(trees.some(t=>(t.x-x)**2+(t.z-z)**2<14))continue;
  const trunk=3+Math.floor(random()*3),radius=1.4+random()*1.1;
  trees.push({x,z,base:h,trunk,radius,top:h+trunk+radius*1.4,kind:random()<.22?'birch':'oak',seed:Math.floor(random()*1e6)});
 }
 return trees;
}

function placeFlowers(heights,trees,random,count=16){
 const flowers=[];
 for(let attempt=0;attempt<600&&flowers.length<count;attempt++){
  const x=Math.floor(random()*SIZE),z=Math.floor(random()*SIZE),h=heights[z*SIZE+x];
  if(materialAt(h)!=='grass')continue;if(trees.some(t=>t.x===x&&t.z===z))continue;
  flowers.push(makeFlower(x+.5+(random()-.5)*.5,z+.5+(random()-.5)*.5,h,flowers.length));
 }
 return flowers;
}

/** A flower's note comes from where it grows: higher ground blooms higher. */
export function flowerDegree(height,x=0,z=0){return ((height-SEA)*2+Math.round((x+z)*.11))%7;}
function makeFlower(x,z,h,index){return{id:'f'+index+'-'+Math.round(x*10)+'-'+Math.round(z*10),x,z,y:h,degree:flowerDegree(h,x,z),born:-10,lit:0};}

const DEFAULT_COUNTS={hare:3,frog:3,finch:3,bee:3,firefly:5};

export class GroveWorld{
 constructor(seed=7){
  this.seed=seed;this.random=seeded(seed*977+13);this.heightAt=makeHeightAt(seed);this.heights=generateTerrain(seed);
  this.trees=placeTrees(this.heights,seeded(seed+101));this.flowers=placeFlowers(this.heights,this.trees,seeded(seed+202));
  this.animals=[];this.lures=[];this.events=[];this.time=0;this.day=.31;this.serial=0;this.counts={...DEFAULT_COUNTS};
  for(const species of SPECIES_ORDER)for(let i=0;i<this.counts[species];i++)this.addAnimal(species);
  // Frame the first landing in the clearing and give each singer its own tree.
  // Only stage a new island. setData restores the player's own positions.
  if(seed===7){
   const hare=this.animals.find(a=>a.species==='hare'),frog=this.animals.find(a=>a.species==='frog');
   Object.assign(hare,{x:28.5,z:17.5,y:this.surface(28.5,17.5)});
   frog.traits.size=.62;
  }
 }
 height(x,z){const ix=Math.floor(x),iz=Math.floor(z);return ix>=0&&iz>=0&&ix<SIZE&&iz<SIZE?this.heights[iz*SIZE+ix]:this.heightAt(ix,iz);}
 /** Top of whatever an animal stands on: land, or the water surface. */
 surface(x,z){return Math.max(this.height(x,z),SEA-.15);}
 isWater(x,z){return this.height(x,z)<SEA;}
 inside(x,z){return x>=.2&&z>=.2&&x<=SIZE-.2&&z<=SIZE-.2;}
 /** Flowers and lures may go a little beyond the island, where its animals still reach. */
 reachable(x,z){return x>=-10&&z>=-10&&x<=SIZE+10&&z<=SIZE+10;}

 /** Cells near a habitat: shore cells are land that touches water. */
 shoreCells(){if(this._shore)return this._shore;const out=[];for(let z=1;z<SIZE-1;z++)for(let x=1;x<SIZE-1;x++){const h=this.heights[z*SIZE+x];if(h<SEA||h>SEA+1)continue;if([[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dz])=>this.heights[(z+dz)*SIZE+x+dx]<SEA))out.push({x:x+.5,z:z+.5});}return this._shore=out;}
 landCells(){if(this._land)return this._land;const out=[];for(let z=0;z<SIZE;z++)for(let x=0;x<SIZE;x++){const h=this.heights[z*SIZE+x];if(h>=SEA&&h<12)out.push({x:x+.5,z:z+.5});}return this._land=out;}

 addAnimal(species,at=null,traits=null){
  const random=this.random,id=species+'-'+(this.serial++);let x,z;
  if(at){x=at.x;z=at.z;}else{
   const pool=species==='frog'?this.shoreCells():species==='finch'?this.trees.map(t=>({x:t.x+.5,z:t.z+.5})):species==='bee'?this.flowers:this.landCells();
   const p=pool[Math.floor(random()*pool.length)]||{x:SIZE/2,z:SIZE/2};x=p.x+(species==='finch'||species==='bee'?0:(random()-.5)*.3);z=p.z;
  }
  const a={id,species,x,z,y:this.surface(x,z),heading:random()*TAU,traits:traits||{size:.35+random()*.3,energy:.35+random()*.35,voice:.3+random()*.4},
   phase:random()*TAU,move:null,perch:null,visit:null,carried:false,asleep:false,phrase:null,rest:2+random()*3,lastSound:-10,sounding:0,blink:0,index:this.animals.filter(b=>b.species===species).length,seed:Math.floor(random()*1e6)};
  if(species==='finch'){let tree=this.nearestTree(x,z);
   if(!at&&this.animals.some(b=>b.perch===tree))tree=this.trees.find(t=>!this.animals.some(b=>b.perch===t))||tree;
   if(tree){a.perch=tree;Object.assign(a,this.perchPoint(tree,a));}}
  if(species==='bee'||species==='firefly')a.y=this.surface(x,z)+1.4+random();
  this.animals.push(a);return a;
 }
 setCounts(counts){
  for(const species of SPECIES_ORDER){
   const want=Math.round(clamp(counts[species]??this.counts[species],0,SPECIES[species].max));this.counts[species]=want;
   let have=this.animals.filter(a=>a.species===species);
   while(have.length>want){const last=have.pop();this.animals.splice(this.animals.indexOf(last),1);}
   while(have.length<want){have.push(this.addAnimal(species));}
  }
 }
 nearestTree(x,z,exclude=null){let best=null,d=Infinity;for(const t of this.trees){if(t===exclude)continue;const e=(t.x+.5-x)**2+(t.z+.5-z)**2;if(e<d){d=e;best=t;}}return best;}
 perchPoint(tree,a){const k=(a.seed%5)/5*TAU;return{x:tree.x+.5+Math.cos(k)*tree.radius*.55,z:tree.z+.5+Math.sin(k)*tree.radius*.55,y:tree.top-.15};}
 nearestFlower(x,z,exclude=null){let best=null,d=Infinity;for(const f of this.flowers){if(f===exclude)continue;const e=(f.x-x)**2+(f.z-z)**2+this.random()*6;if(e<d){d=e;best=f;}}return best;}
 lureNear(a,radius){let best=null,d=radius*radius;for(const l of this.lures){const e=(l.x-a.x)**2+(l.z-a.z)**2;if(e<d){d=e;best=l;}}return best;}

 /** Daylight 0 at night to 1 at noon; dawn and dusk sit around .25 and .75. */
 get daylight(){return daylightAt(this.day);}
 advanceDay(bars,dayLength=24){this.day=(this.day+bars/Math.max(1,dayLength))%1;}
 /** How awake a species is at the current time of day, 0 to 1. */
 activity(species){
  const d=this.daylight,dawn=Math.exp(-(((this.day-.27)/.05)**2));
  if(species==='finch')return clamp(d*.85+dawn*.6);
  if(species==='bee')return smooth(.45,.85,d);
  if(species==='firefly')return 1-smooth(.05,.35,d);
  if(species==='frog')return .45+.55*(1-d);
  return clamp(.25+d*.75);
 }

 plantFlower(x,z){
  if(!this.reachable(x,z)||this.isWater(x,z))return null;const h=this.height(x,z);if(h>=12)return null;
  const f=makeFlower(x,z,h,this.serial++);f.born=this.time;this.flowers.push(f);if(this.flowers.length>40)this.flowers.shift();return f;
 }
 addLure(x,z){if(!this.reachable(x,z))return null;const l={id:'l'+(this.serial++),x,z,y:this.surface(x,z),born:this.time,until:this.time+40};this.lures.push(l);if(this.lures.length>4)this.lures.shift();return l;}

 /** Carry an animal: it hangs above the ground under the pointer. */
 carry(a,x,z){a.carried=true;a.move=null;a.landing=null;a.visit=null;a.perch=null;a.phrase=null;a.asleep=false;a.x=clamp(x,.3,SIZE-.3);a.z=clamp(z,.3,SIZE-.3);a.y=this.surface(a.x,a.z)+1.6;}
 drop(a){
  a.carried=false;
  if(a.species==='finch'){const tree=this.nearestTree(a.x,a.z);if(tree&&(tree.x+.5-a.x)**2+(tree.z+.5-a.z)**2<9){a.perch=tree;Object.assign(a,this.perchPoint(tree,a));return;}a.y=this.surface(a.x,a.z);return;}
  if(a.species==='bee'||a.species==='firefly'){a.y=this.surface(a.x,a.z)+1.2;return;}
  a.y=this.surface(a.x,a.z);a.rest=1.5;
 }

 /** Pick a destination that suits the species, bent toward any nearby lure. */
 destination(a){
  const r=this.random,lure=this.lureNear(a,10);
  if(a.species==='hare'){
   const goal=lure||null;let best=null,score=-Infinity;
   for(let k=0;k<8;k++){const ang=r()*TAU,dist=1+r()*(1+a.traits.energy*2),x=a.x+Math.cos(ang)*dist,z=a.z+Math.sin(ang)*dist;if(!this.inside(x,z)||this.isWater(x,z)||this.height(x,z)>=12)continue;const step=Math.abs(this.height(x,z)-this.height(a.x,a.z));if(step>2)continue;const s=-step*.4+(goal?-Math.hypot(goal.x-x,goal.z-z):r());if(s>score){score=s;best={x,z};}}
   return best;
  }
  if(a.species==='frog'){
   const shore=this.shoreCells(),goal=lure&&!this.isWater(lure.x,lure.z)?lure:a;let best=null,d=Infinity;
   for(let k=0;k<10;k++){const p=shore[Math.floor(r()*shore.length)];if(!p)break;const e=Math.hypot(p.x-goal.x,p.z-goal.z)+Math.hypot(p.x-a.x,p.z-a.z)*.3;if(e<d){d=e;best=p;}}
   if(!best)return null;const ang=Math.atan2(best.z-a.z,best.x-a.x),dist=Math.min(1.6,Math.hypot(best.x-a.x,best.z-a.z));return{x:a.x+Math.cos(ang)*dist,z:a.z+Math.sin(ang)*dist};
  }
  return null;
 }

 finishMove(a){
  const m=a.move;
  Object.assign(a,m.to);a.move=null;m.then?.();
 }

 /** An externally clocked day advances on transport steps, even between frames. */
 update(dt,{dayLength=24,bpm=112,reducedMotion=false,playing=false,advanceDay=true}={}){
  this.time+=dt;if(advanceDay)this.advanceDay(dt*bpm/240,dayLength);
  this.lures=this.lures.filter(l=>l.until>this.time);
  for(const f of this.flowers)f.lit=Math.max(0,f.lit-dt*.8);
  for(const a of this.animals){
   a.sounding=Math.max(0,a.sounding-dt*2.5);a.blink=Math.max(0,a.blink-dt*1.6);
   if(a.carried)continue;
   const awake=this.activity(a.species);a.asleep=awake<.18;
   if(a.move){
    const m=a.move,t=clamp((this.time-m.start)/Math.max(.001,m.end-m.start));
    a.x=lerp(m.from.x,m.to.x,t);a.z=lerp(m.from.z,m.to.z,t);a.heading=Math.atan2(m.to.z-m.from.z,m.to.x-m.from.x);
    const base=lerp(m.from.y,m.to.y,t);a.y=base+(reducedMotion?0:Math.sin(t*Math.PI)*m.arc);
    if(t>=1)this.finishMove(a);
    continue;
   }
   // Without the transport, animals still live: they choose moves on their own clock, silently.
   if(!playing&&!reducedMotion&&!a.asleep){a.rest-=dt*(.4+a.traits.energy)*awake;if(a.rest<=0){a.rest=1.2+this.random()*2.5;this.plan(a,this.time,.18+.2*(1-a.traits.energy),null);}}
  }
 }

 /** Start a movement. `beat` is one step in seconds; `landStep` marks a scheduled sound. */
 plan(a,at,beat,landStep){
  if(a.carried||a.asleep)return null;const r=this.random,from={x:a.x,z:a.z,y:a.y};
  if(a.species==='hare'||a.species==='frog'){
   const to=this.destination(a);if(!to)return null;const steps=a.species==='frog'?2:(a.traits.energy>.65?1:2);
   a.move={from,to:{...to,y:this.surface(to.x,to.z)},start:at,end:at+steps*beat,arc:a.species==='frog'?.7:.45+a.traits.size*.35};if(landStep!==null)a.landing={step:landStep+steps,x:to.x,z:to.z};return a.move;
  }
  if(a.species==='finch'){
   const lure=this.lureNear(a,14),tree=lure?this.nearestTree(lure.x,lure.z,a.perch):this.trees[Math.floor(r()*this.trees.length)];if(!tree||tree===a.perch)return null;
   const p=this.perchPoint(tree,a),steps=Math.max(4,Math.round(Math.hypot(p.x-a.x,p.z-a.z)/1.8));a.perch=null;a.phrase=null;
   a.move={from,to:p,start:at,end:at+steps*beat,arc:2.5,flight:true,then:()=>{a.perch=tree;}};return a.move;
  }
  if(a.species==='bee'){
   const f=this.nearestFlower(a.x,a.z,a.visit);if(!f)return null;const steps=Math.max(2,Math.round(Math.hypot(f.x-a.x,f.z-a.z)/2.5));a.visit=null;
   a.move={from,to:{x:f.x,z:f.z,y:f.y+1.3},start:at,end:at+steps*beat,arc:.8,flight:true,then:()=>{a.visit=f;}};if(landStep!==null)a.landing={step:landStep+steps,flower:f};return a.move;
  }
  if(a.species==='firefly'){
   const ang=r()*TAU,d=1+r()*2.5,x=clamp(a.x+Math.cos(ang)*d,1,SIZE-1),z=clamp(a.z+Math.sin(ang)*d,1,SIZE-1);
   a.move={from,to:{x,z,y:this.surface(x,z)+1+r()*2.4},start:at,end:at+(4+Math.floor(r()*4))*beat,arc:.3,flight:true};return a.move;
  }
  return null;
 }

 /**
  * One sequencer step while playing. Returns sound events for this step; each
  * names the animal, its role and the musical data the voice needs.
  * `at` is this step's time on the world clock and `beat` the step length.
  */
 step(index,at,beat,audible=()=>true){
  const out=[],r=this.random,bar=Math.floor(index/16),pos=index%16,call=CALL_STEPS.indexOf(pos);
  // The audio scheduler can look past a landing before the next frame sees it.
  for(const a of this.animals)if(a.move&&a.move.end<=at+1e-8)this.finishMove(a);
  const singer=this.animals.find(a=>a.species==='finch'&&!a.carried&&a.perch&&!a.move);
  let singing=this.animals.some(a=>a.phrase);
  for(const a of this.animals){
   if(a.carried)continue;const awake=this.activity(a.species),energy=a.traits.energy;
   // A scrub can cross dusk between frames, even while a bee is in flight.
   a.asleep=awake<.18;
   if(a.asleep){a.phrase=null;a.landing=null;continue;}
   if(a.landing&&a.landing.step<=index){
    const l=a.landing;a.landing=null;
    if(l.step===index&&a.species==='hare')out.push(this.footfall(a,l.x,l.z,at));
    if(l.step===index&&a.species==='bee'){a.visit=l.flower;out.push(this.hum(a,l.flower,at,beat));}
   }
   // Leave space for the first call. Landings still depend on a real hop or visit.
   if(bar===0){
    if(a.species==='frog'&&a.index===0&&(pos===0||pos===11))out.push(this.croak(a,at,beat));
    if(a.species==='hare'&&a.index===0&&!a.move&&(pos===0||pos===8))this.plan(a,at,beat,index);
    if(a.species==='bee'&&a.index===0&&!a.move&&pos===6)this.plan(a,at,beat,index);
    if(a===singer&&call>=0)out.push({...this.song(a,this.perchDegree(a)+CALL_DEGREES[call],at),accent:CALL_ACCENTS[call]});
    if(a.species==='firefly'&&call>=0&&a.index===call%this.counts.firefly)out.push({...this.glint(a,at),accent:CALL_ACCENTS[call]});
    continue;
   }
   if(a.species==='hare'&&!a.move&&pos%2===0&&r()<(.12+energy*.38)*awake)this.plan(a,at,beat,index);
   if(a.species==='frog'){
    // Each frog plays a Euclidean rhythm, rotated so frogs interlock rather than double.
    const hits=1+Math.round(energy*3),k=(pos+a.index*3)%16,hit=Math.floor(k*hits/16)!==Math.floor((k-1+16)%16*hits/16)||k===0;
    if(!a.move&&hit&&r()<.15+awake*.7&&!out.some(e=>e.kind==='croak'))out.push(this.croak(a,at,beat));
    else if(!a.move&&pos===7&&r()<.08*energy)this.plan(a,at,beat,index);
   }
   if(a.species==='finch'&&a.perch&&!a.move){
    if(!singing&&pos%4===0&&r()<(.18+energy*.4)*awake){a.phrase=this.compose(a);singing=true;}
    if(a.phrase&&(energy>.7||pos%2===0)){const note=a.phrase.notes[a.phrase.at++];out.push(this.song(a,note,at));if(a.phrase.at>=a.phrase.notes.length){a.phrase=null;if(r()<.22+energy*.25)this.plan(a,at+beat,beat,index);}}
   }
   if(a.species==='bee'&&!a.move){
    if(pos%4===a.index%4&&(!a.visit||r()<.22+energy*.4))this.plan(a,at,beat,index);
   }
   if(a.species==='firefly'){
    if(!a.move&&r()<.2)this.plan(a,at,beat,null);
    const lead=call>=0&&a.index===(bar+call)%this.counts.firefly;
    if(r()<(lead?.64+energy*.36:.018+energy*.04)*awake&&!out.some(e=>e.kind==='glint'))out.push({...this.glint(a,at),accent:lead?CALL_ACCENTS[call]:.62});
   }
  }
  // Keep the performers moving through a solo so they rejoin in time.
  const heard=out.filter(e=>audible(e.animal.species));
  this.events.push(...heard.map(e=>({kind:e.kind,id:e.animal.id,species:e.animal.species,at:e.at,x:e.x??e.animal.x,y:(e.y??e.animal.y),z:e.z??e.animal.z,degree:e.degree})));
  if(this.events.length>64)this.events.splice(0,this.events.length-64);
  return heard;
 }
 footfall(a,x,z,at){const h=this.height(x,z),material=materialAt(h);return{kind:'footfall',animal:a,at,x,z,y:this.surface(x,z),material,degree:Math.max(0,h-SEA),octave:a.traits.size>.7?-1:0};}
 croak(a,at,beat){return{kind:'croak',animal:a,at,beat,degree:a.index%2?4:0,octave:a.traits.size>.55?-1:0};}
 hum(a,f,at,beat){return{kind:'hum',animal:a,flower:f,at,x:f.x,z:f.z,y:f.y+1.3,degree:f.degree,duration:beat*(6+Math.round((1-a.traits.energy)*6))};}
 perchDegree(a){return Math.round(clamp((a.y-SEA-2)/8)*4);}
 song(a,degree,at){return{kind:'song',animal:a,degree,at,octave:1+(a.traits.size<.35?1:0)+(a.y>12.5?1:0)-(a.traits.size>.75?1:0)};}
 glint(a,at){
  // Sample flight altitude at the attack. Hover and the drawn arc are cosmetic.
  const m=a.move,y=m?lerp(m.from.y,m.to.y,clamp((at-m.start)/(m.end-m.start))):a.y;
  return{kind:'glint',animal:a,at,degree:Math.round(clamp((y-SEA)/8)*6)+(a.seed%3),octave:2};
 }
 /** A short phrase: a contour that starts near the perch and steps by thirds and seconds. */
 compose(a){
  const r=this.random,length=3+Math.round(a.traits.energy*4),range=2+Math.round(a.traits.voice*4),start=this.perchDegree(a);let d=start;const notes=[];
  for(let i=0;i<length;i++){notes.push(d);d+=[-2,-1,1,1,2][Math.floor(r()*5)];d=Math.max(start-range,Math.min(start+range,d));}
  if(r()<.5)notes.push(start);return{notes,at:0};
 }

 /** March a ray through the heightfield: the visible ground under a pointer. */
 pick(origin,dir){
  let t=0;
  for(let i=0;i<2400;i++){
   const x=origin.x+dir.x*t,y=origin.y+dir.y*t,z=origin.z+dir.z*t;
   if(y<0||x<EXTENT.min||z<EXTENT.min||x>EXTENT.max||z>EXTENT.max)break;
   const top=this.surface(x,z);if(y<=top)return{x,z,y:top,water:this.isWater(x,z)};
   t+=t<60?.12:.4;
  }
  return null;
 }

 getData(){return{seed:this.seed,day:+this.day.toFixed(4),counts:{...this.counts},
  animals:this.animals.map(a=>({species:a.species,x:+a.x.toFixed(2),z:+a.z.toFixed(2),traits:{size:+a.traits.size.toFixed(3),energy:+a.traits.energy.toFixed(3),voice:+a.traits.voice.toFixed(3)}})),
  flowers:this.flowers.map(f=>({x:+f.x.toFixed(2),z:+f.z.toFixed(2)}))};}
 setData(data){
  if(!data||typeof data!=='object')return;
  if(Number.isFinite(data.day))this.day=((data.day%1)+1)%1;
  if(Array.isArray(data.flowers)){this.flowers=[];for(const f of data.flowers.slice(0,40)){if(!Number.isFinite(f?.x)||!Number.isFinite(f?.z)||!this.reachable(f.x,f.z)||this.isWater(f.x,f.z))continue;this.flowers.push(makeFlower(f.x,f.z,this.height(f.x,f.z),this.serial++));}}
  if(Array.isArray(data.animals)){
   this.animals=[];const counts=Object.fromEntries(SPECIES_ORDER.map(s=>[s,0]));
   for(const item of data.animals.slice(0,40)){
    if(!SPECIES[item?.species]||counts[item.species]>=SPECIES[item.species].max)continue;
    const x=clamp(Number(item.x),.3,SIZE-.3),z=clamp(Number(item.z),.3,SIZE-.3),t=item.traits||{};
    const a=this.addAnimal(item.species,{x,z},{size:clamp(Number(t.size)),energy:clamp(Number(t.energy)),voice:clamp(Number(t.voice))});
    // Keep the saved spot; a finch near a tree sits at canopy height there.
    a.x=x;a.z=z;a.y=item.species==='finch'&&a.perch?a.perch.top-.15:item.species==='bee'||item.species==='firefly'?this.surface(x,z)+1.4:this.surface(x,z);counts[item.species]++;
   }
   this.counts=counts;
  }
 }
}
