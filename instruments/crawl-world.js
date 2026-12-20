import {clamp,lerp,TAU} from './kit.js';

const KEYS=['pitch','range','shape','tone','resonance','decay','detune','gate','division','accent'];
const TYPES=['dial','toggle','dial','fader','dial','fader','dial','toggle','dial','toggle'];
const LABELS=['OSC / 01','OSC / 02','OSC / 03','OSC / 04'];
const angleDiff=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
const smooth=t=>{t=clamp(t);return t*t*(3-2*t);};
const point=(x,y)=>({x,y});
const finite=(v,fallback)=>Number.isFinite(v)?v:fallback;
const creatureScale=panel=>Math.min(panel.unit*1.22,panel.arena.w/240,panel.arena.h/260);
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);

export const CRAWL_SPECIES=Object.freeze(['centipede','spider','beetle','mantis','scorpion']);
const plates=(sizes,shape)=>sizes.map(([length,width])=>({length,width,shape}));
const ANATOMY={
 centipede:{segments:13,gap:12,hipWidth:5.8,attachments:Array.from({length:11},(_,i)=>i+1),foreAft:Array(11).fill(11),span:38,upper:26,lower:29,bend:1,stride:14,swing:.24,lift:7,turn:2.8,speed:.98,cadence:1.4,burst:.25,pause:.13,weave:.27,antenna:[16,12,.30],plates:plates(Array.from({length:13},(_,i)=>[10.5,13-i*.23]),'rung')},
 spider:{segments:3,gap:14,hipWidth:8,attachments:[0,0,1,1],foreAft:[23,8,-8,-23],span:45,upper:32,lower:35,bend:-1,stride:16,swing:.18,lift:9,turn:6.2,speed:1.18,cadence:1.9,burst:.80,pause:.42,weave:.34,antenna:[7,6,.70],plates:plates([[12,12],[19,20],[22,25]],'angular')},
 beetle:{segments:3,gap:12,hipWidth:9.5,attachments:[0,1,2],foreAft:[13,0,-13],span:29,upper:20,lower:23,bend:-1,stride:11,swing:.23,lift:5,turn:3.5,speed:.77,cadence:1.5,burst:.32,pause:.21,weave:.14,antenna:[12,10,.54],plates:plates([[12,16],[22,28],[23,24]],'shell')},
 mantis:{segments:4,gap:13,hipWidth:5,attachments:[1,2],foreAft:[22,-21],span:44,upper:32,lower:35,bend:-1,stride:19,swing:.31,lift:11,turn:4.1,speed:.84,cadence:1.15,burst:.92,pause:.62,weave:.23,antenna:[15,13,.22],plates:[{length:11,width:17,shape:'head'},{length:23,width:7,shape:'thorax'},{length:19,width:11,shape:'thorax'},{length:18,width:9,shape:'thorax'}],claw:{kind:'folded',upper:22,lower:24}},
 scorpion:{segments:5,gap:10,hipWidth:8,attachments:[0,1,2,3],foreAft:[14,5,-5,-14],span:34,upper:24,lower:27,bend:1,stride:12,swing:.21,lift:4,turn:4.8,speed:.90,cadence:1.7,burst:.58,pause:.35,weave:.20,antenna:[5,4,.75],plates:plates([[15,18],[15,23],[14,21],[13,17],[11,12]],'angular'),claw:{kind:'pincer',upper:22,lower:24},tail:{links:7,length:8.5}}
};
for(const anatomy of Object.values(ANATOMY)){anatomy.display=anatomy.plates;Object.freeze(anatomy);}
/** Physical dimensions and plate silhouettes share one unscaled source. */
export const crawlAnatomy=kind=>ANATOMY[kind]||ANATOMY.spider;

/** One responsive geometry source for drawing, feet, reach and control contact. */
export function buildCrawlPanel(width,height){
 const w=Math.max(120,finite(width,1000)),h=Math.max(160,finite(height,620));
 const unit=clamp(Math.min(w/1000,h/620),.42,1.65),pad=Math.max(12,17*unit),header=56;
 const sequenceH=Math.max(42,52*unit),gapX=Math.max(20,34*unit),gapY=Math.max(25,35*unit);
 const innerW=w-pad*2,zoneW=(innerW-gapX)/2,top=header+4,bottom=h-sequenceH-15;
 const zoneH=Math.max(36,(bottom-top-gapY)/2),zones=[],controls=[];
 for(let lane=0;lane<4;lane++){
  const x=pad+(lane%2)*(zoneW+gapX),y=top+Math.floor(lane/2)*(zoneH+gapY);
  const zone={id:'voice-'+lane,lane,label:LABELS[lane],x,y,w:zoneW,h:zoneH};zones.push(zone);
  const title=Math.min(22,zoneH*.19),columns=w<600&&h>w?2:5,rows=10/columns,cellW=zoneW/columns,cellH=(zoneH-title)/rows;
  for(let index=0;index<KEYS.length;index++){
   const cx=x+cellW*(index%columns+.5),cy=y+title+cellH*(Math.floor(index/columns)+.48);
   const values=[[0,2/7,4/7,6/7][lane],[.15,.75,.65,.25][lane],[0,1/3,2/3,1/3][lane],.52+lane*.08,.18,.42+lane*.09,.16+lane*.08,[1,0,0,1][lane],[1/3,2/3,.5,1][lane],lane===0?1:0];
   const cw=Math.max(10,cellW*.64),ch=Math.max(10,cellH*.64);
   controls.push({id:'v'+lane+'-'+KEYS[index],key:KEYS[index],lane,index,type:TYPES[index],x:cx-cw/2,y:cy-ch/2,w:cw,h:ch,cx,cy,value:values[index],previous:values[index],changedAt:-Infinity,activeBy:null});
  }
 }
 const sequence={x:pad,y:h-sequenceH-5,w:innerW,h:sequenceH},cellW=innerW/16;
 for(let index=0;index<16;index++){
  const cx=sequence.x+(index+.5)*cellW,cy=sequence.y+sequence.h*.52,value=[3,7,11,15].includes(index)?0:1;
  controls.push({id:'step-'+String(index).padStart(2,'0'),key:'step',lane:-1,index,type:'key',x:cx-cellW*.32,y:cy-sequenceH*.21,w:cellW*.64,h:sequenceH*.42,cx,cy,value,previous:value,changedAt:-Infinity,activeBy:null});
 }
 return{w,h,unit,zones,controls,sequence,meter:{x:pad+8,y:top+zoneH+4,w:innerW-16,h:Math.max(16,gapY-8)},arena:{x:pad,y:header,w:innerW,h:Math.max(30,h-header-11)}};
}


export const crawlControlRadius=(q,unit=1)=>Math.max(7.5,Math.min(30*unit,q.w*.40,q.h*.43));
export function crawlControlValue(q,time=Infinity){const since=time-finite(q.changedAt,-Infinity);return since>=0&&since<.18?lerp(finite(q.previous,q.value),q.value,smooth(since/.18)):q.value;}
/** The exact visible grip used by both the control renderer and manipulator. */
export function crawlActuatorPoint(q,unit=1,time=Infinity){
 const value=crawlControlValue(q,time),r=crawlControlRadius(q,unit);
 if(q.type==='dial'){const a=Math.PI*.75+value*Math.PI*1.5;return{x:q.cx+Math.cos(a)*r*.63,y:q.cy+Math.sin(a)*r*.63};}
 if(q.type==='fader')return{x:q.cx,y:q.cy+r*.85-value*r*1.7};
 if(q.type==='toggle')return{x:q.cx+Math.min(q.w*.42,24*unit)*.18,y:q.cy+lerp(r*.68,-r*.68,value)};
 return{x:q.cx,y:q.cy};
}

/** Analytic two-bone solve: hip and foot are authoritative; elbow bends out. */
export function solveCrawlIK(hip,foot,upper,lower,bend=1){
 const dx=foot.x-hip.x,dy=foot.y-hip.y,d=Math.max(.0001,Math.hypot(dx,dy));
 const reach=clamp(d,Math.abs(upper-lower)+.0001,upper+lower-.0001),along=(upper*upper-lower*lower+reach*reach)/(2*reach),height=Math.sqrt(Math.max(0,upper*upper-along*along));
 return{x:hip.x+dx/d*along-dy/d*height*bend,y:hip.y+dy/d*along+dx/d*height*bend};
}

export class CrawlWorld{
 constructor(seed=417){
  this.seed=(Number.isFinite(seed)?seed:417)>>>0;this._randomState=this.seed;this.time=0;this.mode='wander';this.creatures=[];this.guides=new Map();this.panel=buildCrawlPanel(1000,620);this.controls=this.panel.controls;this._population=3;this._settings={speed:.65,activity:.65,curiosity:.65,motionEnergy:.65,audioMotion:.65,population:3,mode:'wander',reducedMotion:false};this._createPopulation(3);
 }
 random(){this._randomState=(Math.imul(this._randomState,1664525)+1013904223)>>>0;return this._randomState/4294967296;}
 _createPopulation(count){
  while(this.creatures.length<count){
   const index=this.creatures.length,positions=[[.62,.36],[.29,.68],[.79,.69],[.27,.30],[.50,.55]],p=positions[index],kind=CRAWL_SPECIES[index];
   const creature={id:'crawl-'+index,index,kind,colourIndex:index,x:this.panel.w*p[0],y:this.panel.h*p[1],angle:-1.6+index*1.8,scale:this.panel.unit,segments:[],legs:[],feelers:[],claws:[],tail:[],bodySway:0,breathe:0,audio:{level:0,bass:0,mid:0,treble:0,attack:0,segments:[]},state:'wander',targetId:null,reach:null,pulse:0,phase:this.random()*TAU,timer:.15+index*.42,velocity:0,travel:0,lastAct:-Infinity,visited:[],destination:null,_swing:0,gaitPhase:'travel',gaitTimer:.3+index*.13,pace:1};
   this.creatures.push(creature);this._resetSkeleton(creature);
  }
  if(this.creatures.length>count){const removed=new Set(this.creatures.splice(count).map(c=>c.id));for(const [key,g]of this.guides)if(removed.has(g.creatureId))this.guides.delete(key);for(const control of this.controls)if(removed.has(control.activeBy))control.activeBy=null;}
  this._population=count;
 }
 _resetSkeleton(c){
  const anatomy=crawlAnatomy(c.kind),u=creatureScale(this.panel),gap=anatomy.gap*u,count=anatomy.segments;c.scale=u;c.segments=[];c.legs=[];
  // Saved heads do not include their curved tails. Reconstruct inside the same
  // walking margin, bending the spine at an edge instead of projecting a long
  // straight tail outside the viewport. Every link retains its physical length.
  const a=this.panel.arena,margin=36*u,left=a.x+margin,right=a.x+a.w-margin,top=a.y+margin,bottom=a.y+a.h-margin;
  c.x=clamp(c.x,left,right);c.y=clamp(c.y,top,bottom);c.segments.push({x:c.x,y:c.y,angle:c.angle,index:0});
  for(let index=1;index<count;index++){
   const previous=c.segments[index-1],back=previous.angle+Math.PI;let best=null,bestScore=Infinity;
   for(let step=0;step<=48;step++){
    const offset=(step%2?1:-1)*Math.ceil(step/2)*Math.PI/24,angle=back+offset,x=previous.x+Math.cos(angle)*gap,y=previous.y+Math.sin(angle)*gap;
    if(x<left||x>right||y<top||y>bottom)continue;
    const clearance=Math.min(x-left,right-x,y-top,bottom-y),score=Math.abs(offset)+Math.max(0,3*gap-clearance)/gap*.28;
    if(score<bestScore){bestScore=score;best={x,y,angle:Math.atan2(previous.y-y,previous.x-x),index};}
   }
   c.segments.push(best);
  }
  const attachments=anatomy.attachments;
  for(let pair=0;pair<attachments.length;pair++)for(const side of[-1,1]){
   const s=c.segments[attachments[pair]],length=anatomy.span,forward=anatomy.foreAft[pair];
   const hip=this._hip(c,s,side),foot=this._limitFoot(point(hip.x+Math.cos(s.angle)*forward*u-Math.sin(s.angle)*side*length*u,hip.y+Math.sin(s.angle)*forward*u+Math.cos(s.angle)*side*length*u));
   const phase=c.kind==='centipede'?pair*.29:c.kind==='scorpion'?pair*.22:(pair%2)*.5;
   c.legs.push({index:pair,segment:attachments[pair],side,hip,knee:point(hip.x,hip.y),foot,planted:true,lift:0,phase:phase+(side>0?.5:0),swing:0,from:{...foot},to:{...foot},lastStep:this.time+pair*.025,upper:anatomy.upper*u,lower:anatomy.lower*u});
  }
  this._pose(c,0,Boolean(this._settings.reducedMotion));
 }
 _hip(c,s,side){const width=crawlAnatomy(c.kind).hipWidth*c.scale;return{x:s.x-Math.sin(s.angle)*side*width,y:s.y+Math.cos(s.angle)*side*width};}
 _limitFoot(p){const a=this.panel.arena;return{x:clamp(p.x,a.x-5,a.x+a.w+5),y:clamp(p.y,a.y-8,a.y+a.h+5)};}
 resize(width,height){
  const w=Math.max(120,finite(width,1000)),h=Math.max(160,finite(height,620));if(this.panel.w===w&&this.panel.h===h)return;
  const old=this.panel,sx=w/old.w,sy=h/old.h,values=new Map(old.controls.map(c=>[c.id,c]));this.panel=buildCrawlPanel(w,h);this.controls=this.panel.controls;
  for(const control of this.controls){const previous=values.get(control.id);if(previous)Object.assign(control,{value:previous.value,previous:previous.previous,changedAt:previous.changedAt,activeBy:null});}
  for(const c of this.creatures){c.x*=sx;c.y*=sy;c.reach=null;c.state='wander';c.targetId=null;c.destination=null;c.timer=.15+c.index*.1;this._resetSkeleton(c);}
  for(const g of this.guides.values()){
   g.x=clamp(g.x*sx,0,w);g.y=clamp(g.y*sy,0,h);
   if(g.stops?.length&&g.persistent)this._placeMarker(g);
  }
 }
 _placeMarker(guide){
  const target=this.controls.find(q=>q.id===(guide.stops[guide.cursor]??guide.stops.at(-1)));
  guide.x=target.cx;guide.y=target.cy;
 }
 setGuide(pointerId,x,y){
  const patrol=this.mode==='guide';
  let guide=this.guides.get(pointerId);
  if(!guide){
   const guides=[...this.guides.values()],claimed=new Set(guides.filter(g=>!g.persistent).map(g=>g.creatureId));
   const available=this.creatures.filter(c=>!claimed.has(c.id));if(!available.length)return null;
   // Successive taps belong to the same animal, even when a different one
   // walks under the next stop. A second held pointer can start another path.
   const pending=patrol&&guides.findLast(g=>g.persistent&&g.stops?.length<3);
   const nearest=list=>list.reduce((a,b)=>distance(a,{x,y})<=distance(b,{x,y})?a:b);
   let owner=pending?available.find(c=>c.id===pending.creatureId):nearest(available);
   if(patrol&&!pending&&this.guides.has(owner.id)&&distance(owner,{x,y})>Math.max(18,22*owner.scale)){
    const free=available.filter(c=>!this.guides.has(c.id));if(free.length)owner=nearest(free);
   }
   guide=this.guides.get(owner.id)??{creatureId:owner.id,x:owner.x,y:owner.y};
   this.guides.delete(owner.id);
   guide.pointerId=pointerId;guide.persistent=false;this.guides.set(pointerId,guide);
  }
  guide.x=clamp(finite(x,guide.x),this.panel.arena.x,this.panel.arena.x+this.panel.arena.w);guide.y=clamp(finite(y,guide.y),this.panel.arena.y,this.panel.arena.y+this.panel.arena.h);guide.persistent=false;
  if(patrol){
   const dist=q=>Math.hypot(q.cx-guide.x,q.cy-guide.y);
   guide.previewId=this.controls.reduce((a,b)=>dist(a)<=dist(b)?a:b).id;
   if(guide.stops?.length)return guide.creatureId;
  }
  const c=this.creatures.find(c=>c.id===guide.creatureId);
  if(c&&(c.state==='wander'||c.state==='approach'))this._beginApproach(c);
  return guide.creatureId;
 }
 releaseGuide(pointerId,persist=false,discard=false){
  const g=this.guides.get(pointerId);if(!g)return;
  this.guides.delete(pointerId);
  if(persist&&g.previewId){
   if(!g.stops||g.stops.length===3){g.stops=[];g.cursor=0;}
   g.stops.push(g.previewId);
  }
  // A cancelled edit discards just the preview. Persistent keys must be
  // independent of recycled mouse, keyboard and touch identifiers.
  if(persist||(!discard&&!g.persistent&&g.stops?.length)){
   g.pointerId=g.creatureId;g.persistent=true;delete g.previewId;
   if(g.stops?.length)this._placeMarker(g);
   this.guides.set(g.creatureId,g);
  }
  const c=this.creatures.find(c=>c.id===g.creatureId);
  if(!c||c.state==='recover'||(c.state==='operate'&&c._operated))return;
  if(this.guides.has(c.id)&&g.stops?.length&&g.stops[g.cursor]===c.targetId)return;
  if(g.previewId||g.stops?.length){
   c.state='wander';c.targetId=null;c.destination=null;c.reach=null;c.timer=0;
   if(this.guides.has(c.id))this._beginApproach(c);
  }
 }
 clearGuides(){for(const id of this.guides.keys())this.releaseGuide(id,false,true);}
 _guideFor(c){return[...this.guides.values()].find(g=>g.creatureId===c.id);}
 _chooseTarget(c,guide){
  const occupied=new Set(this.creatures.filter(other=>other!==c&&['reach','operate','approach'].includes(other.state)).map(other=>other.targetId)),u=this.panel.unit,curiosity=clamp(this._settings.curiosity??.65),origin=guide||c;
  // A busy stop is a wait, never a substitution or a clock-driven skip.
  if(guide?.stops||guide?.previewId){
   const id=guide.stops?guide.stops[guide.cursor]:guide.previewId;
   return id&&!occupied.has(id)?this.controls.find(q=>q.id===id):null;
  }
  let best=null,score=Infinity;
  for(const control of this.controls){
   if(occupied.has(control.id))continue;
   // Retain a few live sequence contacts so autonomous exploration has a pulse.
   if(control.key==='step'&&control.value>=.5&&this.controls.filter(q=>q.key==='step'&&q.value>=.5).length<=3)continue;
   const dx=control.cx-origin.x,dy=control.cy-origin.y,dist=Math.hypot(dx,dy),cooldown=Math.max(0,4-(this.time-control.changedAt))*24*u,seen=c.visited.includes(control.id)?46*u:0;
   const scoreValue=dist+(guide?0:this.random()*(25+curiosity*130)*u)+cooldown+seen+(control.key==='step'&&!guide?20*u:0);
   if(scoreValue<score){score=scoreValue;best=control;}
  }return best;
 }
 _beginApproach(c){
  const target=this._chooseTarget(c,this._guideFor(c));
  c.targetId=target?.id??null;c.state=target?'approach':'wander';c.timer=0;c.destination=null;c.velocity=0;
 }
 _walk(c,target,dt,settings){
  const anatomy=crawlAnatomy(c.kind),u=c.scale,dx=target.x-c.x,dy=target.y-c.y,dist=Math.hypot(dx,dy),speed=clamp(settings.speed??.65),energy=clamp(settings.motionEnergy??.65);
  // Each animal alternates irregular advances and short investigative pauses.
  // Pausing freezes its body while the feet remain planted; no screen sliding.
  c.gaitTimer-=dt;
  if(c.gaitTimer<=0){
   if(c.gaitPhase==='travel'&&energy>0&&this.random()<anatomy.pause*energy){c.gaitPhase='pause';c.gaitTimer=(.10+this.random()*.30)*energy;c.pace=1;}
   else{c.gaitPhase='travel';c.gaitTimer=.35+this.random()*(1.3-anatomy.pause);c.pace=1+this.random()*anatomy.burst*energy;}
  }
  if(c.gaitPhase==='pause'){c.velocity=0;return dist;}
  const weave=Math.sin(c.travel/(42*u)+c.phase)*Math.sin(this.time*.73+c.phase)*anatomy.weave*energy*clamp(dist/(65*u));
  const desired=Math.atan2(dy,dx)+weave,diff=angleDiff(desired,c.angle),turn=anatomy.turn*(0.45+speed);
  c.angle+=clamp(diff,-turn*dt,turn*dt);
  const gait=1+Math.sin(this.time*(anatomy.cadence*2+speed*2.2)+c.phase)*anatomy.burst*energy*.27,rate=(18+speed*72)*u*anatomy.speed*c.pace*gait,advance=Math.min(dist,rate*dt)*Math.max(.1,Math.cos(Math.min(Math.abs(diff),Math.PI/2)));
  const previous=point(c.x,c.y);c.x+=Math.cos(c.angle)*advance;c.y+=Math.sin(c.angle)*advance;
  const a=this.panel.arena,margin=36*u;c.x=clamp(c.x,a.x+margin,a.x+a.w-margin);c.y=clamp(c.y,a.y+margin,a.y+a.h-margin);c.velocity=distance(c,previous)/Math.max(.001,dt);c.travel+=distance(c,previous);
  return dist;
 }
 _startReach(c,target){
  c.state='reach';c.timer=0;c.velocity=0;const u=c.scale,base=point(c.x+Math.cos(c.angle)*7*u,c.y+Math.sin(c.angle)*7*u),from=point(base.x+Math.cos(c.angle)*12*u-Math.sin(c.angle)*15*u,base.y+Math.sin(c.angle)*12*u+Math.cos(c.angle)*15*u);
  c.reach={base,knee:solveCrawlIK(base,from,34*u,34*u,c.index%2?-1:1),tip:from,from:{...from},progress:0,contact:false};
 }
 _reachPose(c,target,p){
  const r=c.reach;if(!r)return;const u=c.scale;r.base.x=c.x+Math.cos(c.angle)*7*u;r.base.y=c.y+Math.sin(c.angle)*7*u;r.progress=clamp(p);const t=smooth(r.progress);
  const grip=crawlActuatorPoint(target,this.panel.unit,this.time);r.tip.x=lerp(r.from.x,grip.x,t);r.tip.y=lerp(r.from.y,grip.y,t);r.knee=solveCrawlIK(r.base,r.tip,34*u,34*u,c.index%2?-1:1);r.contact=r.progress>=.999;
 }
 _operate(c,target){
  if(!c.reach?.contact||distance(c.reach.tip,crawlActuatorPoint(target,this.panel.unit,this.time))>.001)return null;
  const guide=this._guideFor(c),stop=guide?.stops?.[guide.cursor]===target.id?guide.cursor:null;
  if(stop!==null){
   // A short route parks after its last contact. Only a third stop closes
   // the circuit. A protected clock switch still counts as a physical visit.
   c.reach.stop=stop;guide.cursor=(stop+1)%3;
   if(guide.persistent)this._placeMarker(guide);
  }
  const oldValue=target.value;if(target.key==='step'&&oldValue>=.5&&this.controls.filter(q=>q.key==='step'&&q.value>=.5).length<=3)return null;let value=oldValue;
  if(['toggle','key'].includes(target.type))value=oldValue>=.5?0:1;
  else if(target.key==='pitch'){const previous=Math.round(oldValue*7),delta=[-3,-2,-1,1,2,3,4][Math.floor(this.random()*7)];value=clamp(previous+delta,0,7)/7;if(value===oldValue)value=previous>3?(previous-2)/7:(previous+2)/7;}
  else if(['shape','division'].includes(target.key)){value=((Math.round(oldValue*3)+1+Math.floor(this.random()*2))%4)/3;}
  else{const delta=(.15+this.random()*.31)*(this.random()<.5?-1:1);value=clamp(oldValue+delta,.04,.96);if(Math.abs(value-oldValue)<.08)value=clamp(oldValue-delta,.04,.96);}
  target.previous=oldValue;target.value=value;target.changedAt=this.time;target.activeBy=c.id;c.pulse=1;c.lastAct=this.time;c.visited.push(target.id);if(c.visited.length>4)c.visited.shift();
  return{creatureId:c.id,controlId:target.id,key:target.key,lane:target.lane,oldValue,value,time:this.time,stop};
 }
 _pose(c,dt,reduced){
  const anatomy=crawlAnatomy(c.kind),u=c.scale,head=c.segments[0],energy=clamp(this._settings.motionEnergy??.65);head.x=c.x;head.y=c.y;head.angle=c.angle;
  // Only freely articulated appendages listen to measured audio. Stance,
  // traversal, the operating hand and control choices remain authoritative.
  const audio=c.audio||{},audioMotion=reduced?0:clamp(finite(this._settings.audioMotion,.65)),band=key=>clamp(finite(audio[key],0))*audioMotion,bass=band('bass'),mid=band('mid'),treble=band('treble'),attack=band('attack');
  const gap=anatomy.gap*u;
  for(let i=1;i<c.segments.length;i++){const p=c.segments[i-1],s=c.segments[i],dx=p.x-s.x,dy=p.y-s.y,d=Math.hypot(dx,dy)||1,angle=Math.atan2(dy,dx);s.x=p.x-dx/d*gap;s.y=p.y-dy/d*gap;s.angle=angle;}
  const moving=c.velocity>u*2,gaitRate=anatomy.cadence+(this._settings.speed??.65)*1.8;
  for(const leg of c.legs){
   const segment=c.segments[leg.segment];leg.hip=this._hip(c,segment,leg.side);
   const forward=anatomy.foreAft[leg.index],span=anatomy.span;
   const goal=this._limitFoot(point(leg.hip.x+Math.cos(segment.angle)*forward*u-Math.sin(segment.angle)*leg.side*span*u,leg.hip.y+Math.sin(segment.angle)*forward*u+Math.cos(segment.angle)*leg.side*span*u)),separation=distance(leg.foot,goal),extension=distance(leg.hip,leg.foot),phase=(this.time*gaitRate+leg.phase)%1;
   if(leg.planted&&((moving&&separation>anatomy.stride*u&&phase<.22)||extension>(leg.upper+leg.lower)*.91)){
    leg.planted=false;leg.swing=0;leg.from={...leg.foot};leg.to=goal;
   }
   if(!leg.planted){leg.swing=Math.min(1,leg.swing+dt/(anatomy.swing/(.65+(this._settings.speed??.65)*.55)));const t=smooth(leg.swing);leg.foot.x=lerp(leg.from.x,leg.to.x,t);leg.foot.y=lerp(leg.from.y,leg.to.y,t);leg.lift=reduced?0:Math.sin(leg.swing*Math.PI)*anatomy.lift*u*(.55+energy*.70);if(leg.swing>=1){leg.planted=true;leg.lift=0;leg.lastStep=this.time;}}
   else leg.lift=0;
   // A fast turn can carry a hip beyond a foot that is already in flight.
   // Fold that lifted foot back within the two real bone lengths; never stretch
   // a lower bone to an unreachable screen point or slide a planted stance.
   const dx=leg.foot.x-leg.hip.x,dy=leg.foot.y-leg.hip.y,d=Math.hypot(dx,dy),near=Math.abs(leg.upper-leg.lower)+.001,far=leg.upper+leg.lower-.001;
   if(d>far||d<near){const reach=clamp(d,near,far),a=d>.0001?Math.atan2(dy,dx):segment.angle+leg.side*Math.PI/2;leg.foot.x=leg.hip.x+Math.cos(a)*reach;leg.foot.y=leg.hip.y+Math.sin(a)*reach;if(leg.planted){leg.planted=false;leg.swing=.98;leg.to=goal;}leg.lift=reduced?0:Math.max(leg.lift,2*u);}
   // Feet remain fixed during stance; only the knee changes as the body passes.
   leg.knee=solveCrawlIK(leg.hip,leg.foot,leg.upper,leg.lower,leg.side*anatomy.bend);
  }
  c.bodySway=reduced?0:Math.sin(this.time*1.7+c.phase)*.05*energy;
  c.breathe=reduced?0:Math.sin(this.time*2.1+c.phase)*.025*energy;
  const probe=c.kind==='centipede'?treble*.34+attack*.12:c.kind==='spider'?attack*.62+treble*.20:c.kind==='beetle'?mid*.24+bass*.20:c.kind==='mantis'?treble*.24+mid*.15:bass*.20;
  c.feelers=[-1,1].map(side=>{const a=c.angle+side*(anatomy.antenna[2]+(reduced?0:Math.sin(this.time*2.7+c.phase+side)*.16*energy)+probe),base=point(c.x+Math.cos(c.angle)*7*u,c.y+Math.sin(c.angle)*7*u),knee=point(base.x+Math.cos(a)*anatomy.antenna[0]*u,base.y+Math.sin(a)*anatomy.antenna[0]*u),tip=point(knee.x+Math.cos(a+side*(.21+mid*.14))*anatomy.antenna[1]*u,knee.y+Math.sin(a+side*(.21+mid*.14))*anatomy.antenna[1]*u);return{base,knee,tip};});
  c.claws=[];
  if(anatomy.claw)for(const side of[-1,1]){
   const folded=anatomy.claw.kind==='folded',probe=reduced?0:Math.sin(this.time*(folded?1.6:2.1)+c.phase+side)*energy,reaction=folded?mid*.6+attack*.4:bass*.7+attack*.3,forward=(folded?20:23)+probe*(folded?3:2)-reaction*6,span=(folded?17:21)+probe*(folded?2:1.5)+reaction*(folded?3:-3);
   const base=point(c.x+Math.cos(c.angle)*3*u-Math.sin(c.angle)*side*7*u,c.y+Math.sin(c.angle)*3*u+Math.cos(c.angle)*side*7*u),tip=point(c.x+Math.cos(c.angle)*forward*u-Math.sin(c.angle)*side*span*u,c.y+Math.sin(c.angle)*forward*u+Math.cos(c.angle)*side*span*u),upper=anatomy.claw.upper*u,lower=anatomy.claw.lower*u,knee=solveCrawlIK(base,tip,upper,lower,-side);
   const open=(folded?.60:.36)+(reduced?0:(Math.sin(this.time*2.6+c.phase+side)*.5+.5)*.22*energy)+(folded?-attack*.25:treble*.38+bass*.12),jaw=folded?8:7;
   const innerTip=point(tip.x+Math.cos(c.angle-side*open)*jaw*u,tip.y+Math.sin(c.angle-side*open)*jaw*u),outerTip=point(tip.x+Math.cos(c.angle+side*open)*jaw*u,tip.y+Math.sin(c.angle+side*open)*jaw*u);
   c.claws.push({base,knee,tip,innerTip,outerTip,upper,lower,side,kind:anatomy.claw.kind});
  }
  c.tail=[];
  if(anatomy.tail){
   const delayed=Array.isArray(audio.segments)?clamp(finite(audio.segments[audio.segments.length-1],0))*audioMotion:0,end=c.segments[c.segments.length-1],curl=.58+(reduced?0:Math.sin(this.time*1.5+c.phase)*.045*energy)+bass*.12+attack*.06+delayed*.06;c.tail.push({x:end.x,y:end.y,angle:end.angle+Math.PI});
   for(let index=1;index<=anatomy.tail.links;index++){const previous=c.tail[index-1],angle=end.angle+Math.PI+(index-1)*curl,length=anatomy.tail.length*u;c.tail.push({x:previous.x+Math.cos(angle)*length,y:previous.y+Math.sin(angle)*length,angle});}
  }
 }
 update(dt,settings={}){
  dt=clamp(finite(dt,0),0,.05);this._settings={...this._settings,...settings};settings=this._settings;this.mode=settings.mode==='guide'?'guide':settings.mode==='wander'?'wander':this.mode;
  const population=Math.round(clamp(settings.population??this._population,1,5));if(population!==this._population)this._createPopulation(population);this.time+=dt;const actions=[],activity=clamp(settings.activity??.65);
  for(const c of this.creatures){
   c.scale=creatureScale(this.panel);c.timer-=dt;c.pulse*=Math.exp(-dt*5.5);const control=this.controls.find(q=>q.id===c.targetId);
   if(c.state==='wander'&&this._guideFor(c)){
    this._beginApproach(c);
   }else if(c.state==='wander'){
    if(!c.destination){const a=this.panel.arena;c.destination={x:clamp(c.x+(this.random()-.5)*160*c.scale,a.x+20*c.scale,a.x+a.w-20*c.scale),y:clamp(c.y+(this.random()-.5)*130*c.scale,a.y+20*c.scale,a.y+a.h-20*c.scale)};}
    this._walk(c,c.destination,dt,settings);if(c.timer<=0)this._beginApproach(c);
   }else if(c.state==='approach'&&control){
    const grip=crawlActuatorPoint(control,this.panel.unit,this.time),dist=Math.hypot(grip.x-c.x,grip.y-c.y),stop=31*c.scale;
    if(dist<=stop+2*c.scale&&Math.abs(angleDiff(Math.atan2(grip.y-c.y,grip.x-c.x),c.angle))<.28){this._startReach(c,control);}
    else{const angle=Math.atan2(grip.y-c.y,grip.x-c.x),target={x:grip.x-Math.cos(angle)*stop,y:grip.y-Math.sin(angle)*stop};if(dist<stop-3*c.scale){c.angle+=angleDiff(angle,c.angle)*Math.min(1,dt*8);c.velocity=0;this._startReach(c,control);}else{this._walk(c,dist<stop+3*c.scale?{x:grip.x,y:grip.y}:target,dt,settings);}}
   }else if(c.state==='reach'&&control){
    c.velocity=0;this._reachPose(c,control,(c.reach?.progress||0)+dt/(.43+(1-activity)*.24));if(c.reach.contact){c.state='operate';c.timer=.12;c._operated=false;}
   }else if(c.state==='operate'&&control){
    c.velocity=0;this._reachPose(c,control,1);if(c.timer<=0&&!c._operated){const action=this._operate(c,control);if(action)actions.push(action);c._operated=true;c.timer=.20+(1-activity)*.14;}else if(c.timer<=0&&c._operated){c.state='recover';c.timer=.36;}
   }else if(c.state==='recover'&&control){c.velocity=0;this._reachPose(c,control,Math.max(0,c.timer/.36));if(c.timer<=0){if(control.activeBy===c.id)control.activeBy=null;c.reach=null;c.targetId=null;c.destination=null;c.state='wander';c.timer=.12+(1-activity)*1.3+this.random()*.5;}}
   else{c.state='wander';c.timer=.1;c.targetId=null;c.reach=null;}
   this._pose(c,dt,Boolean(settings.reducedMotion));
  }
  return actions;
 }
 getData(){
  const guides=[];
  for(const g of this.guides.values()){
   if(!g.persistent&&!g.stops?.length)continue;
   const saved={creatureId:g.creatureId,x:g.x,y:g.y};
   if(g.stops?.length){saved.stops=[...g.stops];saved.cursor=g.cursor;this._placeMarker(saved);}
   saved.x/=this.panel.w;saved.y/=this.panel.h;guides.push(saved);
  }
  return{seed:this.seed,randomState:this._randomState,mode:this.mode,controls:Object.fromEntries(this.controls.map(c=>[c.id,c.value])),creatures:this.creatures.map(c=>({id:c.id,x:c.x/this.panel.w,y:c.y/this.panel.h,angle:c.angle})),guides};
 }
 setData(data){
  if(!data||typeof data!=='object')return;
  if(Number.isFinite(data.seed))this.seed=data.seed>>>0;if(Number.isFinite(data.randomState))this._randomState=data.randomState>>>0;else this._randomState=this.seed;
  if(data.mode==='guide'||data.mode==='wander')this.mode=data.mode;
  if(data.controls&&typeof data.controls==='object'&&!Array.isArray(data.controls))for(const c of this.controls)if(Number.isFinite(data.controls[c.id])){c.value=c.previous=clamp(data.controls[c.id]);c.changedAt=-Infinity;c.activeBy=null;}
  if(Array.isArray(data.creatures)&&data.creatures.length>=1&&data.creatures.length<=5)this._createPopulation(data.creatures.length);
  this._settings.mode=this.mode;this._settings.population=this._population;
  if(Array.isArray(data.creatures))for(const saved of data.creatures){const c=this.creatures.find(q=>q.id===saved?.id);if(!c||!Number.isFinite(saved.x)||!Number.isFinite(saved.y))continue;c.x=clamp(saved.x,.04,.96)*this.panel.w;c.y=clamp(saved.y,.1,.95)*this.panel.h;c.angle=finite(saved.angle,c.angle);c.state='wander';c.timer=.1;c.reach=null;c.targetId=null;c.destination=null;this._resetSkeleton(c);}
  // Constructing additional bodies seeds their individual phases; an imported
  // random stream resumes after construction, rather than consuming new draws.
  if(Number.isFinite(data.randomState))this._randomState=data.randomState>>>0;
  this.guides.clear();
  if(this.mode==='guide'&&Array.isArray(data.guides))for(const g of data.guides.slice(0,5)){
   if(!this.creatures.some(c=>c.id===g?.creatureId)||!Number.isFinite(g.x)||!Number.isFinite(g.y))continue;
   const guide={pointerId:g.creatureId,creatureId:g.creatureId,x:clamp(g.x)*this.panel.w,y:clamp(g.y)*this.panel.h,persistent:true};
   if(Array.isArray(g.stops)){
    const stops=g.stops.slice(0,3).filter(id=>this.controls.some(q=>q.id===id));
    if(!stops.length)continue;
    guide.stops=stops;guide.cursor=clamp(Math.floor(finite(g.cursor,0)),0,Math.min(2,stops.length));this._placeMarker(guide);
   }
   this.guides.set(guide.creatureId,guide);
  }
 }
}
