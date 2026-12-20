import {createSurface,bindPointers,clamp,TAU} from './kit.js';
import {splitLayout} from '../instrument-layout.js';

const range=(key,label,min,max,step,section,description,unit='')=>({key,label,min,max,step,section,description,unit});
export const definition={id:'census',name:'Cell Census',batch:1,
 theme:{bg:'#10140f',fg:'#e7eee0',accent:'#d8ff23',muted:'#93a184'},
 defaultSound:{waveform:'triangle',attack:.008,decay:.115,sustain:.42,release:.17,cutoff:11000,resonance:1.3,regionMix:.8,pathBeats:8,gate:.72,eqLowGain:0,eqLowFreq:110,eqMidGain:3,eqMidFreq:920,eqMidQ:1.1,eqHighGain:-2,eqHighFreq:6200},
 defaultAppearance:{scanDensity:72,scanBend:.62,scanMotion:.24,gridWeight:.65,pathPersistence:.9,historyDepth:1.1,historyContrast:1.4,historyOpacity:.35,traceGlow:.45,acid:'#d8ff23',signalInk:'#12180e',routeColour:'#ff568f'},
 soundControls:[range('pathBeats','Path cycle',2,32,1,'Traversal','Beats for the cursor to complete the drawn route.','beats'),range('gate','Cell gate',.1,1,.01,'Traversal','Sounding fraction between successive cell crossings.'),range('regionMix','Spatial filter',0,1,.01,'Routing','Amount that route height changes the filter. Higher positions are brighter.'),range('eqLowFreq','Low shelf frequency',40,500,1,'Equalizer','Frequency of the low-shelf EQ.','Hz'),range('eqLowGain','Low shelf gain',-18,18,.1,'Equalizer','Low-shelf boost or cut.','dB'),range('eqMidFreq','Bell frequency',200,5000,1,'Equalizer','Center frequency of the peaking EQ.','Hz'),range('eqMidGain','Bell gain',-18,18,.1,'Equalizer','Peaking-filter boost or cut.','dB'),range('eqMidQ','Bell width',.25,8,.05,'Equalizer','Resonance of the middle EQ band.','Q'),range('eqHighFreq','High shelf frequency',2000,16000,10,'Equalizer','Frequency of the high-shelf EQ.','Hz'),range('eqHighGain','High shelf gain',-18,18,.1,'Equalizer','High-shelf boost or cut.','dB')],
 appearanceControls:[range('scanDensity','Scan lines',24,120,1,'Routing field','Number of lines forming the playable scan graphic.'),range('scanBend','Scan relief',0,1,.01,'Routing field','Depth of the waveform deformation inside the scan graphic.'),range('scanMotion','Scan drift',0,.8,.01,'Routing field','Ambient rate of the scan geometry; note attacks remain audio-driven.'),range('gridWeight','Guide weight',.2,1.6,.05,'Routing field','Weight of functional grid marks and crosshairs.','px'),range('pathPersistence','Route visibility',0,1,.01,'Routing field','Visibility of your drawn note route across the two fields.'),range('historyDepth','History depth',.5,1.8,.05,'Spectrum','Depth of the spectral stack.'),range('historyContrast','Harmonic contrast',.5,3,.05,'Spectrum','Contrast of measured harmonic peaks.'),range('historyOpacity','Spectrum fill',.05,.8,.01,'Spectrum','Transparency of measured spectrum slices.'),range('traceGlow','Cursor glow',0,1,.01,'Routing field','Local light around the actual playing cursor.'),{key:'acid',label:'Routing ground',kind:'color',section:'Palette',description:'Bright ground and opposing signal ink of the routing fields.'},{key:'signalInk',label:'Dark ground',kind:'color',section:'Palette',description:'Dark ink, panel ground and contrast colour.'},{key:'routeColour',label:'Route accent',kind:'color',section:'Palette',description:'Colour of the drawn route and current voice marks.'}]

};
const inside=(p,r)=>p.x>=r.x&&p.x<=r.x+r.w&&p.y>=r.y&&p.y<=r.y+r.h;
const text=(c,s,x,y,color,size=10,align='left')=>{c.fillStyle=color;c.font=`${size}px ui-monospace,SFMono-Regular,Menlo,monospace`;c.textAlign=align;c.fillText(s,x,y);};
const mix=(a,b,t)=>{const x=parseInt(a.slice(1),16),y=parseInt(b.slice(1),16),v=clamp(t);return `rgb(${Math.round((x>>16)*(1-v)+(y>>16)*v)},${Math.round((x>>8&255)*(1-v)+(y>>8&255)*v)},${Math.round((x&255)*(1-v)+(y&255)*v)})`;};
export function censusCell(point){const side=point.u>=.5?1:0,u=clamp(point.u*2-side,0,.999),row=clamp(Math.floor(point.v*14),0,13),col=clamp(Math.floor(u*17),0,16);const degree=Math.round(col/16*12);return{id:`${side}:${row}:${col}`,side,row,col,degree,u:(side+(col+.5)/17)/2,v:(row+.5)/14};}
const SLOTS=32, EPS=1e-8, GAP_WIDTH=.135;
const isGap=p=>Number.isFinite(p.gap);
const slotAt=t=>clamp(Math.floor(t*SLOTS+EPS),0,SLOTS-1);
const interpolate=(a,b,f)=>({u:a.u+(b.u-a.u)*f,v:a.v+(b.v-a.v)*f,
 ...(isGap(a)&&isGap(b)?{gap:a.gap+(b.gap-a.gap)*f,
 ...(Number.isFinite(a.gx)&&Number.isFinite(b.gx)?{gx:a.gx+(b.gx-a.gx)*f}:{})}:{})});

// Treat the two plates as unit squares with a fixed, silent fold. An old
// portrait stroke can enter the fold at the bottom instead of the right edge.
function edge(p,side){
 if(Number.isFinite(p.gx))return{u:(side+Math.min(1-EPS,p.gx))/2,v:1-side,gap:side,gx:p.gx};
 return{u:side?.5:.5-EPS,v:p.v,gap:side};
}
function crossings(a,b){
 const left=Number(a.u>=.5),right=Number(b.u>=.5);
 if(isGap(a)&&isGap(b))return [];
 if(isGap(a))return a.gap===right?[]:[edge(a,right)];
 if(isGap(b))return b.gap===left?[]:[edge(b,left)];
 if(left===right)return [];
 const dx=Math.abs(a.u-b.u)*2,dy=Math.abs(a.v-b.v);
 const vertical=Math.abs(a.v-1+left)+Math.abs(b.v-1+right);
 let seam;
 if(vertical<.5&&Math.hypot(vertical,1-dx)<Math.hypot(dx,dy)){
  const f=vertical?Math.abs(a.v-1+left)/vertical:.5;
  seam={gx:(a.u*2-left)*(1-f)+(b.u*2-right)*f};
 }else seam={v:a.v+(b.v-a.v)*(.5-a.u)/(b.u-a.u)};
 return [edge(seam,left),edge(seam,right)];
}
function span(a,b,projector){
 if(projector){const p=projector(a),q=projector(b);return Math.hypot(q.x-p.x,q.y-p.y);}
 if(isGap(a)&&isGap(b))return Math.hypot(GAP_WIDTH*(a.gap-b.gap),(a.gx??a.v)-(b.gx??b.v));
 return Math.hypot((a.u-b.u)*2,a.v-b.v);
}
function timedRoute(route,projector,expanded){
 const timed=route[0].t===0&&route.at(-1).t===1&&route.every((p,i)=>!i||p.t>=route[i-1].t);
 const knots=[{...route[0],t:0}];
 let length=0;
 for(let i=1;i<route.length;i++){
  const a=route[i-1],b=route[i],start=length,first=knots.length;
  const section=expanded?[b]:[...crossings(a,b),b];
  for(const p of section){
   length+=span(knots.at(-1),p,projector);
   knots.push({...p,t:length});
  }
  // A splice owns only the time between its two pins.
  if(timed)for(let j=first;j<knots.length;j++){
   const f=length===start?1:(knots[j].t-start)/(length-start);
   knots[j].t=j===knots.length-1?b.t:a.t+(b.t-a.t)*f;
  }
 }
 if(!timed&&length)for(const p of knots)p.t/=length;
 return {knots,length};
}
export function censusTraversal(route,projector,alreadyExpanded=false,rests=new Set()){
 const points=[],hits=[],parts=[],bars=Array(SLOTS).fill(0);
 if(!Array.isArray(route)||route.length<2)return {points,length:0,hits,parts,bars,knots:[]};
 const {knots,length}=timedRoute(route,projector,alreadyExpanded);
 let last=null;
 points.push({...knots[0],at:0});
 for(let i=1;i<knots.length;i++){
  const a=knots[i-1],b=knots[i],dt=b.t-a.t,fold=isGap(a)&&isGap(b);
  if(dt<=EPS)continue;
  const cuts=[a.t,b.t];
  for(let j=slotAt(a.t)+1;j/SLOTS<b.t-EPS;j++)cuts.push(j/SLOTS);
  if(fold){
   // Retain intermediate samples for consumers that inspect the gap path.
   const n=Math.ceil(dt*length/.009);
   for(let j=1;j<n;j++)points.push({...interpolate(a,b,j/n),at:(a.t+dt*j/n)*length});
  }else{
   // Intersect grid lines analytically. Sampling screen pixels misses corners
   // and makes the same sketch play a different rhythm after a resize.
   for(const [x,y] of [[a.u*34,b.u*34],[a.v*14,b.v*14]]){
    for(let k=Math.floor(Math.min(x,y))+1;k<Math.max(x,y);k++)cuts.push(a.t+dt*(k-x)/(y-x));
   }
  }
  cuts.sort((x,y)=>x-y);
  for(let j=1;j<cuts.length;j++){
   const t=cuts[j-1],end=cuts[j];
   if(end-t<EPS)continue;
   const p=interpolate(a,b,(t-a.t)/dt),q=interpolate(a,b,(end-a.t)/dt);
   const slot=slotAt(t),rest=rests.has(slot);
   parts.push({p,q,t,end,slot,fold,rest});
   if(fold||rest){last=null;continue;}
   const cell=censusCell(interpolate(p,q,.5));
   bars[slot]=Math.max(bars[slot],cell.degree+1);
   if(last?.cell.id===cell.id)last.end=end;
   else{
    last={...p,t,at:t*length,end,cell};
    hits.push(last);
   }
  }
  points.push({...b,at:b.t*length});
 }
 // A short cut must also stop the tails of earlier notes in the phrase.
 for(let i=hits.length-1;i>=0;i--){
  const hit=hits[i],next=hits[i+1];
  hit.lift=next&&next.t-hit.end<EPS?next.lift:hit.end;
 }
 return {knots,length,points,parts,hits,bars};
}
function partAt(parts,t){
 let lo=0,hi=parts.length-1;
 while(lo<hi){const m=(lo+hi)>>1;if(parts[m].end<=t)lo=m+1;else hi=m;}
 return parts[lo];
}
function firstHit(hits,t){
 let lo=0,hi=hits.length;
 while(lo<hi){const m=(lo+hi)>>1;if(hits[m].t<t-EPS)lo=m+1;else hi=m;}
 return lo;
}
function onPart(part,t){return interpolate(part.p,part.q,clamp((t-part.t)/(part.end-part.t)));}

function splice(knots,start,finish,stroke){
 if(!finish||stroke.length<3||Math.abs(start.t-finish.t)<.005)return;
 const closed=span(knots[0],knots.at(-1))<.005;
 const wrap=closed&&Math.abs(start.t-finish.t)>.5;
 if((start.t>finish.t)!==wrap){[start,finish]=[finish,start];stroke=stroke.slice().reverse();}
 const dt=finish.t-start.t+(wrap?1:0);
 if(dt<.005)return;
 const cut=timedRoute([start,...stroke.slice(1,-1),finish]).knots;
 const patch=cut.map(p=>({...p,t:start.t+p.t*dt}));
 patch[0].t=start.t;patch.at(-1).t=finish.t+(wrap?1:0);
 if(!wrap)return [...knots.filter(p=>p.t<start.t),...patch,...knots.filter(p=>p.t>finish.t)];
 // Keep the downbeat where it was even when editing across the loop join.
 const i=Math.max(1,patch.findIndex(p=>p.t>=1)),a=patch[i-1],b=patch[i];
 const join=interpolate(a,b,(1-a.t)/(b.t-a.t));
 return [{...join,t:0},...patch.slice(i).filter(p=>p.t>1).map(p=>({...p,t:p.t-1})),
  ...knots.filter(p=>p.t>finish.t&&p.t<start.t),...patch.slice(0,i),{...join,t:1}];
}
// The same RBJ responses used by the low/high shelves, peaking EQ, and voice lowpass.
export function censusEQResponse(hz,s,fs=48000){function band(type,fc,gain,q=1){const w=TAU*clamp(fc,20,fs*.45)/fs,cs=Math.cos(w),sn=Math.sin(w),A=10**(gain/40),alpha=sn/(2*q),root=2*Math.sqrt(A)*sn/Math.SQRT2;let b,a;if(type==='bell'){b=[1+alpha*A,-2*cs,1-alpha*A];a=[1+alpha/A,-2*cs,1-alpha/A];}else if(type==='low'){b=[A*((A+1)-(A-1)*cs+root),2*A*((A-1)-(A+1)*cs),A*((A+1)-(A-1)*cs-root)];a=[(A+1)+(A-1)*cs+root,-2*((A-1)+(A+1)*cs),(A+1)+(A-1)*cs-root];}else if(type==='high'){b=[A*((A+1)+(A-1)*cs+root),-2*A*((A-1)+(A+1)*cs),A*((A+1)+(A-1)*cs-root)];a=[(A+1)-(A-1)*cs+root,2*((A-1)-(A+1)*cs),(A+1)-(A-1)*cs-root];}else{b=[(1-cs)/2,1-cs,(1-cs)/2];a=[1+alpha,-2*cs,1-alpha];}const theta=TAU*hz/fs,mag=coeff=>{const re=coeff[0]+coeff[1]*Math.cos(theta)+coeff[2]*Math.cos(theta*2),im=-coeff[1]*Math.sin(theta)-coeff[2]*Math.sin(theta*2);return re*re+im*im;};return 10*Math.log10(Math.max(1e-9,mag(b)/mag(a)));}return band('low',s.eqLowFreq??110,s.eqLowGain??0)+band('bell',s.eqMidFreq??920,s.eqMidGain??0,s.eqMidQ??1)+band('high',s.eqHighFreq??6200,s.eqHighGain??0)+band('pass',s.cutoff??11000,0,s.resonance??1.3);}
const DEFAULT_ROUTE=Array.from({length:97},(_,i)=>{
 const t=(i/96-1/6)*TAU;
 return{u:.5+Math.sin(t)*.39,v:.5+Math.sin(t*2+.45)*.28+Math.cos(t)*.09};
});
const TOOLS=['DRAW','SPLICE','REST','UNDO'];
const HINTS={DRAW:'DRAG TO DRAW A LOOP',SPLICE:'JOIN TWO POINTS ON THE LINE',REST:'TRACE TO MUTE / TAP TO RESTORE'};

export function mount(host,api){
 const surface=createSurface(host,{label:'Draw a loop. Across sets pitch and height sets brightness. Splice between two points on the line. Trace rests to mute or restore. Use arrows to select a slice, Enter to toggle a rest and Backspace to undo.'});
 const c=surface.ctx,contacts=new Map(),played=new Map(),undo=[];
 let route=DEFAULT_ROUTE,rests=new Set([5,6,13,14,15,22,23,29,30,31]),score=censusTraversal(route,undefined,false,rests);
 let mode='DRAW',edit=null,keyboardSlot=null,clock=[],head=route[0],phase=0,history=[],heat=[],lastSpectrum=0,hitCount=0,lastMidi=api.quantize(censusCell(head).degree),serial=0;
 const overlay=createSurface(host,{label:'Traversal cursor'});overlay.canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:4;';overlay.canvas.tabIndex=-1;overlay.canvas.setAttribute('aria-hidden','true');
 const appearance=()=>({...definition.defaultAppearance,...api.state.appearance});
 function layout(){return splitLayout(surface.width,surface.height,api.state.appearance,{pad:5,gap:14,stackPortrait:true,portraitRatio:.95});}
 function field(r){return{x:r.x+7,y:r.y+36,w:Math.max(40,r.w-14),h:Math.max(36,Math.min(r.h*.73-53,r.h*.79-84))};}
 function project(p,l){
  const side=Number(p.u>=.5),r=field(side?l.right:l.left);
  return{x:r.x+(p.u*2-side)*r.w,y:r.y+p.v*r.h};
 }
 function unproject(p,l){
  const a=field(l.left),b=field(l.right);
  if(l.wide&&p.x>a.x+a.w&&p.x<b.x)return{u:.5,v:clamp((p.y-a.y)/a.h,.01,.99),gap:(p.x-a.x-a.w)/(b.x-a.x-a.w)};
  if(!l.wide&&p.y>a.y+a.h&&p.y<b.y){
   const gx=clamp((p.x-a.x)/a.w),gap=(p.y-a.y-a.h)/(b.y-a.y-a.h);
   return{u:(gx+Number(gap>=.5))/2,v:.5,gap,gx};
  }
  const side=Number(l.wide?p.x>=b.x:p.y>=b.y),r=side?b:a;
  return{u:(side+clamp((p.x-r.x)/r.w,.002,.998))/2,v:clamp((p.y-r.y)/r.h,.01,.99)};
 }
 function waveButtons(){const r=layout().left;return ['sine','triangle','sawtooth'].map((wave,i)=>({x:r.x+r.w*.52+i*r.w*.155,y:r.y+5,w:r.w*.14,h:25,wave}));}
 function tools(r){
  const start=r.w>=460?r.w*.38:8,w=(r.w-start-6)/4;
  return TOOLS.map((name,i)=>({name,x:r.x+start+i*w,y:r.y+4,w:w-3,h:27}));
 }
 function nearest(p,l){
  let best=Infinity,pin;
  for(const part of score.parts){
   if(part.fold)continue;
   const a=project(part.p,l),b=project(part.q,l),dx=b.x-a.x,dy=b.y-a.y;
   const f=clamp(((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy));
   const d=Math.hypot(p.x-a.x-f*dx,p.y-a.y-f*dy);
   if(d<best){best=d;pin={...interpolate(part.p,part.q,f),t:part.t+f*(part.end-part.t)};}
  }
  return pin;
 }
 function voice(point,accent=1){
  const s=api.state.sound,amount=s.regionMix??.8,bright=1-point.v,fc=220*50**bright;
  // Upper strokes excite the reed's overtones. Descending into the darker
  // part of a plate rounds the attack as well as lowering the filter.
  return{...s,cutoff:Math.exp(Math.log(s.cutoff)*(1-amount)+Math.log(fc)*amount),
   attack:s.attack*(1+amount*(point.v-.5)),index:(s.index??0)+amount*bright**2*.55,ratio:2,
   pan:(point.u-.5)*1.25,gain:(s.gain??.24)*2.65*accent};
 }
 function playPoint(point,id){
  head=point;
  if(isGap(point)){
   if(played.delete(id))(api.noteCancel||api.noteOff)(id);
   return;
  }
  const cell=censusCell(point),prev=played.get(id);
  lastMidi=api.quantize(cell.degree);
  (prev?api.noteUpdate:api.noteOn)(id,lastMidi,voice(point));
  played.set(id,point);
  if(played.size>64)played.delete(played.keys().next().value);
  if(!prev||censusCell(prev).id!==cell.id){
   heat.push({...point,cell,when:api.audio.snapshot().time});heat=heat.slice(-36);
  }
 }
 function eqBox(){const r=layout().left;return{x:r.x+8,y:r.y+r.h*.79,w:r.w-16,h:r.h*.20-7};}
 const eqNodes=[['eqLowFreq','eqLowGain',40,500],['eqMidFreq','eqMidGain',200,5000],['eqHighFreq','eqHighGain',2000,16000],['cutoff','resonance',150,16000]];
 function eqPoint(index){const b=eqBox(),n=eqNodes[index],s=api.state.sound,value=index===3?(s.resonance-1)*2:s[n[1]];return{x:b.x+Math.log((s[n[0]]||n[2])/20)/Math.log(1000)*b.w,y:b.y+b.h*.5-clamp(value,-18,18)/36*b.h};}
 function changeEQ(p,index){const b=eqBox(),n=eqNodes[index],freq=clamp(20*1000**clamp((p.x-b.x)/b.w),n[2],n[3]),gain=clamp((.5-(p.y-b.y)/b.h)*36,-18,18);api.setSound({[n[0]]:freq,[n[1]]:index===3?clamp(1+gain/2,.1,9):gain});retune();}
 function install(next,nextRests,remember=true){
  const nextScore=censusTraversal(next,undefined,false,nextRests);
  if(!nextScore.parts.length)return;
  if(remember){
   undo.push({route,rests});if(undo.length>12)undo.shift();
  }
  route=next;rests=nextRests;score=nextScore;
  phase=api.state.playing?phase:0;hitCount=0;
  head=onPart(partAt(score.parts,phase),phase);
  if(!isGap(head))lastMidi=api.quantize(censusCell(head).degree);
  if(remember)api.save();
 }
 function undoEdit(){
  const previous=undo.pop();
  if(previous){install(previous.route,previous.rests,false);api.save();}
 }
 function restRange(from,to){
  const result=new Set(rests),mute=!rests.has(from);
  let delta=to-from;
  if(Math.abs(delta)>SLOTS/2)delta-=Math.sign(delta)*SLOTS;
  for(let i=0;i<=Math.abs(delta);i++){
   const slot=(from+i*Math.sign(delta)+SLOTS)%SLOTS;
   if(mute)result.add(slot);else result.delete(slot);
  }
  return result;
 }
 function move(p){
  const q=contacts.get(p.id);if(!q)return;
  if(q.type==='eq'){changeEQ(p,q.index);return;}
  if(Math.hypot(p.x-q.last.x,p.y-q.last.y)<3)return;
  q.last=p;
  const l=layout(),point=unproject(p,l);
  if(q.start)q.finish=nearest(p,l);
  if(q.type==='REST'){q.rests=restRange(slotAt(q.start.t),slotAt(q.finish.t));return;}
  if(q.points&&q.points.length<800)q.points.push(point);
  playPoint(point,q.id);
 }
 function end(p,cancelled=false){
  const q=contacts.get(p.id);if(!q)return;
  if(!cancelled)move(p);
  contacts.delete(p.id);
  if(q.type==='eq'){
   if(cancelled){api.setSound(q.before);retune();}else api.save();
   return;
  }
  if(played.has(q.id)){
   (cancelled?(api.noteCancel||api.noteOff):api.noteOff)(q.id);
   if(cancelled||!api.state.hold)played.delete(q.id);
  }
  if(q!==edit)return;
  edit=null;
  if(cancelled){
   head=onPart(partAt(score.parts,phase),phase);
   if(!isGap(head))lastMidi=api.quantize(censusCell(head).degree);
   return;
  }
  if(q.type==='REST')install(route,q.rests);
  if(q.type==='DRAW'&&q.points.length>2){
   const next=q.points.slice();
   while(isGap(next.at(-1)))next.pop();
   if(next.length<2)return;
   if(span(next[0],next.at(-1))>.005)next.push({...next[0]});
   install(next,new Set());
  }
  if(q.type==='SPLICE'){
   const next=splice(score.knots,q.start,q.finish,q.points);
   if(next&&next.length<=1600)install(next,rests);
   else if(next)api.toast?.('Loop full. Undo a splice or draw a new loop.');
  }
 }
 const unbind=bindPointers(surface.canvas,{
  down(p){
   const l=layout(),button=waveButtons().find(q=>inside(p,q));
   if(button){api.setSound({waveform:button.wave});retune();api.save();return false;}
   const tool=tools(l.right).find(q=>inside(p,q));
   if(tool){
    if(!edit){keyboardSlot=null;if(tool.name==='UNDO')undoEdit();else mode=tool.name;}
    return false;
   }
   const eq=eqBox();
   if(inside(p,{...eq,y:eq.y-10,h:eq.h+20})){
    let index=0,distance=Infinity;
    eqNodes.forEach((_,i)=>{const q=eqPoint(i),d=Math.hypot(p.x-q.x,p.y-q.y);if(d<distance){distance=d;index=i;}});
    const [a,b]=eqNodes[index];
    contacts.set(p.id,{type:'eq',index,before:{[a]:api.state.sound[a],[b]:api.state.sound[b]}});
    changeEQ(p,index);return;
   }
   if(!inside(p,field(l.left))&&!inside(p,field(l.right)))return false;
   keyboardSlot=null;
   const point=unproject(p,l),q={type:edit?'audition':mode,id:'census-draw-'+(++serial),last:p};
   if(!edit){
    edit=q;
    if(mode!=='DRAW'){
     q.start=q.finish=nearest(p,l);
     if(!q.start){edit=null;return false;}
    }
    if(mode==='REST')q.rests=restRange(slotAt(q.start.t),slotAt(q.start.t));
    else q.points=[q.start??point];
   }
   contacts.set(p.id,q);
   if(q.type!=='REST')playPoint(q.start??point,q.id);
  },
  move,up:p=>end(p),cancel:p=>end(p,true)
 });
 const keys=new AbortController();
 surface.canvas.addEventListener('keydown',e=>{
  if(edit||e.altKey||e.ctrlKey||e.metaKey)return;
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
   const step=e.key==='ArrowRight'?1:-1;
   keyboardSlot=((keyboardSlot??slotAt(phase))+step+SLOTS)%SLOTS;
  }else if(e.key==='Enter'&&!e.repeat){
   keyboardSlot??=slotAt(phase);
   install(route,restRange(keyboardSlot,keyboardSlot));
  }else if(e.key==='Backspace'&&!e.repeat)undoEdit();
  else return;
  e.preventDefault();
  if(keyboardSlot!==null)api.setStatus?.(`Slice ${keyboardSlot+1} of 32, ${rests.has(keyboardSlot)?'rest':'active'}`);
 },{signal:keys.signal});
 function retune(){for(const [id,p] of played)api.noteUpdate(id,api.quantize(censusCell(p).degree),voice(p));}
 function schedule(step,when){
  const dt=60/api.state.bpm/4,advance=1/(Math.max(2,api.state.sound.pathBeats)*4);
  const previous=clock.at(-1),from=previous&&when>=previous.when&&when-previous.when<dt*2.5?previous.to:0,to=from+advance;
  clock.push({when,until:when+dt,from,to});clock=clock.slice(-40);
  let count=0;
  for(let lap=Math.floor(from);lap<=Math.floor(to);lap++){
   const start=firstHit(score.hits,from-lap),n=firstHit(score.hits,to-lap)-start;
   // Bound voice creation for very dense scribbles and imported paths.
   const pulses=Math.min(n,16);
   for(let j=0;j<pulses;j++){
    const i=start+Math.floor(j*n/pulses),hit=score.hits[i];
    const time=when+(hit.t+lap-from)/advance*dt,cellTime=(hit.end-hit.t)*dt/advance;
    const prev=score.hits[i-1],pickup=!prev||hit.t-prev.end>EPS;
    const accent=pickup?1.55:prev.cell.col===hit.cell.col?.93:1.38;
    const options=voice(hit,accent),duration=clamp(cellTime*(api.state.sound.gate??.72),.015,.5);
    options.release=Math.min(options.release,Math.max(.015,(hit.lift-hit.t)*dt/advance-duration));
    api.audio.pulse('census-path-'+serial+'-'+step+'-'+count++,api.quantize(hit.cell.degree),options,time,duration);
    heat.push({...hit,when:time});
   }
  }
  heat=heat.slice(-36);
 }
 function drawField(r,side,snap,v,t,silent){
  const b=field(r),ink=side?v.acid:v.signalInk,bg=side?v.signalInk:v.acid,centre={x:b.x+b.w*.53,y:b.y+b.h*.53},radius=Math.min(b.w*.48,b.h*.43),drift=t*v.scanMotion,level=clamp(snap.rms*7),voiceNote=api.noteName(lastMidi);
  c.fillStyle=bg;c.fillRect(r.x,r.y,r.w,r.h);c.save();c.beginPath();c.rect(b.x,b.y,b.w,b.h);c.clip();
  // The graphic is a continuous raster of the actual output waveform. Its
  // optical relief follows level and the live filter rather than fake telemetry.
  const rows=Math.round(v.scanDensity),wave=snap.waveform||[];
  for(let row=0;row<rows;row++){const f=row/Math.max(1,rows-1),ny=f*2-1,span=Math.sqrt(Math.max(0,1-ny*ny))*radius,yy=centre.y+ny*radius*.92,band=.5+.5*Math.sin(f*18+drift),sample=wave.length?wave[Math.floor(f*(wave.length-1))]||0:0;const bend=(sample*.8+Math.sin(f*13+drift)*.15)*radius*v.scanBend*(.25+level);
   c.beginPath();for(let j=0;j<=48;j++){const u=j/48,x=centre.x-span+u*span*2,offset=Math.sin(u*Math.PI)*(Math.sin(u*8+f*9+drift)*radius*.09*v.scanBend+bend),y=yy+offset;j?c.lineTo(x,y):c.moveTo(x,y);}c.strokeStyle=ink;c.globalAlpha=side?.35+band*.65:1;c.lineWidth=Math.max(.8,radius/rows*(side?.72:1.18));c.stroke();
  }c.globalAlpha=1;
  // Sparse registration marks retain the musical grid without another tiled UI.
  for(let row=0;row<7;row++)for(let col=0;col<9;col++){const x=b.x+(col*2+.5)/17*b.w,y=b.y+(row*2+.5)/14*b.h;c.strokeStyle=ink+'55';c.lineWidth=v.gridWeight*.65;c.beginPath();c.moveTo(x-2,y);c.lineTo(x+2,y);c.moveTo(x,y-2);c.lineTo(x,y+2);c.stroke();}
  for(const h of heat){
   const age=snap.time-h.when;
   if(h.cell.side!==side||age<0||age>.52)continue;
   const w=b.w/17,hg=b.h/14,x=b.x+h.cell.col*w,y=b.y+h.cell.row*hg;
   c.globalAlpha=(1-age/.52)**2;
   c.strokeStyle=v.routeColour;c.lineWidth=1.6;c.strokeRect(x+1,y+1,w-2,hg-2);
   c.fillStyle=v.routeColour;c.globalAlpha*=.6;c.fillRect(x+1,y+1,w-2,hg-2);
  }
  c.restore();
  if(!side||r.w>=460)text(c,side?'SIGNAL / OUTPUT':'CENSUS / ROUTING',r.x+10,r.y+21,ink,Math.max(8,Math.min(11,r.w/40)));
  const buttons=side?tools(r):waveButtons();
  for(const button of buttons){
   const selected=side?mode===button.name:api.state.sound.waveform===button.wave;
   const label=button.name??button.wave.slice(0,3).toUpperCase();
   const x=button.x,y=button.y;
   c.globalAlpha=label==='UNDO'&&!undo.length?.45:1;
   c.fillStyle=selected?(side?v.routeColour:ink):bg;c.fillRect(x,y,button.w,button.h);
   c.strokeStyle=selected&&side?v.routeColour:ink;c.lineWidth=.9;c.strokeRect(x,y,button.w,button.h);
   text(c,label,x+button.w/2,y+button.h/2+3,selected?bg:ink,Math.min(11,button.w/(label.length*.72+1)),'center');
   c.globalAlpha=1;
  }
  const fs=clamp(b.h*.145,25,68);
  c.font=`700 ${fs}px ui-monospace,SFMono-Regular,Menlo,monospace`;c.fillStyle=ink;c.textAlign='left';
  c.fillText(silent?'//':side?String(Math.round(lastMidi)).padStart(3,'0'):voiceNote,b.x+5,b.y+fs);
  text(c,side?(silent?'REST':'MIDI / '+api.state.sound.waveform.toUpperCase()):'X / NOTE   Y / FILTER',b.x+6,b.y+fs+13,ink,clamp(b.w/43,7,10));
  const y=b.y+b.h+9,size=clamp(b.w/38,7,10);
  text(c,side?HINTS[mode]:`HIT ${String(hitCount).padStart(3,'0')} / ${score.hits.length}`,b.x+1,y,ink,size);
  if(b.w>265)text(c,side?`${(edit?.rests??rests).size} / 32 REST`:`${api.state.sound.pathBeats} BEATS / LOOP`,b.x+b.w-1,y,ink,size,'right');
  const w=b.w/SLOTS,base=Math.min(r.y+r.h*.79-27,Math.max(y+9,r.y+r.h*.76-8));
  for(let i=0;i<SLOTS;i++){
   const x=b.x+w*i,off=(edit?.rests??rests).has(i),height=off?1.5:2+score.bars[i]/13*5;
   c.fillStyle=i===slotAt(phase)?v.routeColour:off?ink+'55':ink;
   c.fillRect(x+1,base-height,w*.72,height);
   if(i===keyboardSlot){c.strokeStyle=ink;c.lineWidth=1;c.strokeRect(x,base-8,w-1,10);}
  }
 }
 function drawEQ(snap){const r=layout().left,b=eqBox(),s=api.state.sound;c.fillStyle='#273632';c.fillRect(b.x,b.y-24,b.w,18);text(c,'LOW SHELF · BELL · HIGH SHELF · LOWPASS',b.x+7,b.y-12,'#d4d9c2',Math.max(6.5,Math.min(9,b.w/46)));c.fillStyle='#efd0cb';c.fillRect(b.x,b.y,b.w,b.h);c.strokeStyle='#c59a9a';c.lineWidth=.6;c.strokeRect(b.x,b.y,b.w,b.h);for(const hz of [40,100,300,1000,3000,10000]){const x=b.x+Math.log(hz/20)/Math.log(1000)*b.w;c.beginPath();c.moveTo(x,b.y);c.lineTo(x,b.y+b.h);c.stroke();}for(let j=1;j<4;j++){c.beginPath();c.moveTo(b.x,b.y+j*b.h/4);c.lineTo(b.x+b.w,b.y+j*b.h/4);c.stroke();}c.beginPath();c.moveTo(b.x,b.y+b.h);for(let i=0;i<128;i++){const hz=20*1000**(i/127),index=Math.floor(hz/24000*(snap.frequency?.length||256)),a=snap.frequency?.[index]||0;c.lineTo(b.x+i/127*b.w,b.y+b.h-a*b.h*.8);}c.lineTo(b.x+b.w,b.y+b.h);c.fillStyle='#cf767c77';c.fill();c.beginPath();for(let i=0;i<150;i++){const hz=20*1000**(i/149),db=censusEQResponse(hz,s),x=b.x+i/149*b.w,y=clamp(b.y+b.h*.5-db/36*b.h,b.y+2,b.y+b.h-2);i?c.lineTo(x,y):c.moveTo(x,y);}c.strokeStyle='#fff9df';c.lineWidth=2;c.stroke();for(let i=0;i<4;i++){const p=eqPoint(i);c.beginPath();c.arc(p.x,p.y,7,0,TAU);c.fillStyle=i===3?'#c6434b':'#fff4df';c.fill();text(c,String(i+1),p.x,p.y+3,i===3?'#fff5df':'#b16e75',9,'center');}text(c,'20 Hz',b.x+3,b.y+b.h-4,'#9c7278',7);text(c,'20 kHz',b.x+b.w-3,b.y+b.h-4,'#9c7278',7,'right');}
 function drawSpectrum(snap,v,t){
  const r=layout().right,x=r.x+8,y=r.y+r.h*.77,w=r.w-16,h=r.h*.22-5;c.strokeStyle='#85bca8';c.lineWidth=.9;c.strokeRect(x,y,w,h);text(c,'SPECTRUM HISTORY',x+8,y+14,'#b4d6be',9);text(c,(440*2**((lastMidi-69)/12)).toFixed(2),x+8,y+37,'#e8eadd',Math.min(24,h*.22));
  if(h>105){text(c,`${api.noteName(lastMidi)} / Hz`,x+8,y+52,'#9fc8b3',8);text(c,`RMS ${snap.rms.toFixed(3)}`,x+8,y+66,'#9fc8b3',8);text(c,`CUT ${(api.state.sound.cutoff/1000).toFixed(1)}k`,x+8,y+80,'#9fc8b3',8);}
  c.save();c.beginPath();c.rect(x+w*.27,y+19,w*.69,h-24);c.clip();for(let j=history.length-1;j>=0;j--){const age=j/Math.max(1,history.length-1),bx=x+w*.29+age*w*.12,by=y+h*.91-age*h*.38*v.historyDepth,ww=w*.53;c.beginPath();c.moveTo(bx,by);for(let i=0;i<96;i++)c.lineTo(bx+i/95*ww,by-history[j][i]*h*.42);c.lineTo(bx+ww,by);c.closePath();c.globalAlpha=v.historyOpacity*(1-age*.5);c.fillStyle=mix('#ba81e4','#251c42',age);c.fill();c.globalAlpha=1;c.strokeStyle=mix('#ecd0ff','#59436f',age);c.lineWidth=.7;c.stroke();}c.restore();
  for(let i=0;i<14;i++){c.fillStyle=i/14<clamp(snap.rms*7)?v.acid:'#2c3b2a';c.fillRect(x+w-12,y+h-8-i*(h-20)/14,5,Math.max(1,(h-20)/14-2));}
 }

 function cursorPoint(p,l){
  if(!isGap(p))return project(p,l);
  if(!l.wide||Number.isFinite(p.gx))return project(edge(p,Number(p.gap>=.5)),l);
  const a=field(l.left),b=field(l.right);
  return{x:a.x+a.w+(b.x-a.x-a.w)*p.gap,y:a.y+p.v*a.h};
 }
 function trace(l,v){
  c.save();c.lineJoin='round';c.lineCap='round';
  const off=edit?.rests??rests;
  // A dark keyline keeps the pink nib legible over either polarity of raster.
  function stroke(dashed,alpha=1){
   c.setLineDash(dashed?[1,6]:[]);
   c.globalAlpha=alpha*.76;c.strokeStyle=v.signalInk;c.lineWidth=dashed?4:4.6;c.stroke();
   c.globalAlpha=alpha;c.strokeStyle=v.routeColour;c.lineWidth=dashed?2.5:2.3;c.stroke();
   c.setLineDash([]);
  }
  for(const dashed of [false,true]){
   c.beginPath();let previous=null;
   for(const part of score.parts){
    if((part.fold||off.has(part.slot))!==dashed)continue;
    if(part.fold&&(!l.wide||Number.isFinite(part.p.gx)))continue;
    const a=cursorPoint(part.p,l),b=cursorPoint(part.q,l);
    if(!previous||Math.hypot(previous.x-a.x,previous.y-a.y)>.1)c.moveTo(a.x,a.y);
    c.lineTo(b.x,b.y);previous=b;
   }
   stroke(dashed,v.pathPersistence*(edit?.type==='DRAW'&&edit.points.length>2?.28:1));
  }
  // Opposite cuts carry paired registration ticks on the two plates. Never
  // project a pen stroke or the playhead through the equalizer in portrait.
  c.globalAlpha=v.pathPersistence;
  for(const p of score.knots){
   if(!isGap(p)||(p.gap!==0&&p.gap!==1))continue;
   const {x,y}=cursorPoint(p,l);
   c.save();c.translate(x,y);if(Number.isFinite(p.gx))c.rotate(Math.PI/2);
   for(const d of [-3,3]){
    c.fillStyle=v.signalInk;c.fillRect(d-2,-9,4,18);
    c.fillStyle=v.routeColour;c.fillRect(d-1,-8,2,16);
   }
   c.restore();
  }
  function pin(p,size){
   const {x,y}=cursorPoint(p,l);
   c.globalAlpha=1;c.fillStyle=v.signalInk;c.fillRect(x-size-1,y-size-1,size*2+2,size*2+2);
   c.fillStyle=v.routeColour;c.fillRect(x-size,y-size,size*2,size*2);
  }
  let lastRest=off.has(SLOTS-1);
  for(const part of score.parts){
   const rest=off.has(part.slot);
   if(rest!==lastRest&&!part.fold)pin(part.p,3.5);
   lastRest=rest;
  }
  if(edit?.points?.length>1){
   c.beginPath();
   const draft=timedRoute(edit.points).knots;
   for(let i=1;i<draft.length;i++){
    const a=draft[i-1],b=draft[i];
    if(isGap(a)&&isGap(b)&&(!l.wide||Number.isFinite(a.gx)))continue;
    const p=cursorPoint(a,l),q=cursorPoint(b,l);
    c.moveTo(p.x,p.y);c.lineTo(q.x,q.y);
   }
   stroke(false);
  }
  if(edit?.start){pin(edit.start,6);pin(edit.finish,6);}
  c.restore();
 }
 function frame(t){
  surface.resize();overlay.resize();overlay.ctx.clearRect(0,0,overlay.width,overlay.height);
  const l=layout(),v=appearance(),snap=api.audio.snapshot(),motion=api.reducedMotion?0:t;
  const active=clock.findLast(q=>q.when<=snap.time&&q.until>=snap.time);
  const drawing=[...contacts.values()].some(q=>q.type!=='eq'&&q.type!=='REST');
  let silent=isGap(head);
  if(api.state.playing&&active&&!drawing){
   phase=(active.from+(active.to-active.from)*clamp((snap.time-active.when)/(active.until-active.when)))%1;
   const part=partAt(score.parts,phase);head=onPart(part,phase);
   silent=part.fold||part.rest;
   if(!silent)lastMidi=api.quantize(censusCell(head).degree);
   hitCount=firstHit(score.hits,phase+2*EPS);
  }
  if(t-lastSpectrum>.075){
   lastSpectrum=t;
   const f=snap.frequency||[],ridge=i=>{const value=f[i]||0,baseline=((f[Math.max(0,i-2)]||0)+(f[Math.min(f.length-1,i+2)]||0))/2;return clamp((value*.15+Math.max(0,value-baseline*.8)*2)*v.historyContrast);};
   history.unshift(Array.from({length:96},(_,i)=>ridge(Math.floor(Math.exp(i/95*Math.log(Math.max(2,Math.min(f.length,160))))-1))));
   history=history.slice(0,28);
  }
  c.clearRect(0,0,surface.width,surface.height);
  drawField(l.left,0,snap,v,motion,silent);drawField(l.right,1,snap,v,motion,silent);
  trace(l,v);drawEQ(snap);drawSpectrum(snap,v,motion);
  const p=cursorPoint(head,l),oc=overlay.ctx;
  oc.save();
  if(!l.wide){
   const b=field((isGap(head)?head.gap:head.u)<.5?l.left:l.right);
   oc.beginPath();oc.rect(b.x-6,b.y-5,b.w+12,b.h+9);oc.clip();
  }
  oc.shadowColor=v.routeColour;oc.shadowBlur=v.traceGlow*8;
  for(const radius of silent?[25]:[9,19,25]){
   oc.beginPath();oc.arc(p.x,p.y,radius,0,TAU);
   oc.strokeStyle=v.signalInk;oc.lineWidth=3.5;oc.stroke();
   oc.strokeStyle=radius===19?v.routeColour:v.acid;oc.lineWidth=1.6;oc.stroke();
  }
  oc.shadowBlur=0;
  if(silent){
   oc.fillStyle=v.routeColour;oc.fillRect(p.x-6,p.y-7,4,14);oc.fillRect(p.x+2,p.y-7,4,14);
  }else{
   oc.beginPath();oc.arc(p.x,p.y,drawing?6:4,0,TAU);oc.fillStyle=v.routeColour;oc.fill();
  }
  oc.restore();
 }
 function cancel(){
  for(const [id,q] of contacts)if(q.type==='eq')end({id},true);
  for(const id of played.keys())(api.noteCancel||api.noteOff)(id);
  contacts.clear();played.clear();clock=[];edit=null;heat=[];
  head=onPart(partAt(score.parts,phase),phase);
  if(!isGap(head))lastMidi=api.quantize(censusCell(head).degree);
 }
 function setData(data){
  if(!Array.isArray(data?.route))return;
  const next=data.route.slice(0,1600).filter(p=>Number.isFinite(p?.u)&&Number.isFinite(p?.v)).map(p=>({
   u:clamp(p.u),v:clamp(p.v),
   ...(Number.isFinite(p.t)?{t:clamp(p.t)}:{}),
   ...(isGap(p)?{gap:clamp(p.gap),...(Number.isFinite(p.gx)?{gx:clamp(p.gx)}:{})}:{})
  }));
  if(next.length<2)return;
  const saved=Array.isArray(data.rests)?data.rests:[];
  cancel();undo.length=0;phase=0;
  install(next,new Set(saved.filter(n=>Number.isInteger(n)&&n>=0&&n<SLOTS)),false);
 }
 return {frame,onStep:schedule,update:retune,cancel,setData,
  setPlaying(playing){if(!playing){clock=[];heat=heat.filter(q=>q.when<=api.audio.snapshot().time);}},
  getData(){return{version:4,route:route.map(p=>({...p})),rests:[...rests].sort((a,b)=>a-b)};},
  destroy(){cancel();unbind();keys.abort();overlay.destroy();surface.destroy();}
 };
}
