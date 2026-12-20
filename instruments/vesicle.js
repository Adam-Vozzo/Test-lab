import {TAU,clamp,lerp,rgba,createSurface,bindPointers,label,seeded} from './kit.js';
import {splitLayout} from '../instrument-layout.js';
import {signalRenderProfile,renderPixelRatio,createFrameGate} from '../render-performance.js';
import {VesicleRenderer} from './vesicle-renderer.js';
import {mix,seaPalette,paintBackdrop,createGrain,celBubble,drawCurrents,drawVortex,drawPolyp,drawJelly,drawVent,drawCapsule,plate,drawCurrentNotes,drawPop,drawFilm} from './vesicle-scenery.js';
const range=(key,label,min,max,step,section,description,unit='')=>({key,label,min,max,step,section,description,unit});
export const definition={
 id:'vesicle',name:'Vesicle',commonSoundControls:false,keyboardNotes:true,
 theme:{bg:'#051a2c',fg:'#d5e8f2',accent:'#8fe6f5',muted:'#6f93ab'},
 defaultSound:{waveform:'sine',attack:.006,decay:.23,sustain:.06,release:1.1,cutoff:4600,resonance:.7,gain:.55,ratio:2.01,index:.68,echo:.22,delayTime:.31,feedback:.25,glide:.06,detune:2,bubbleSize:1,bubbleRise:.52,bubbleInterval:'2',currentStrength:.45},
 defaultAppearance:{creatureColour:'#80bdc9',finColour:'#75a0cf',shellColour:'#75cbea',shellOpacity:.8,eggScale:1,floatMotion:1,bubbleOpacity:.9,seaLight:'#4f9cc0',seaDeep:'#082841',causticLight:.55,depthFog:.6,architecture:.8,filmGrain:.35,guideContrast:.9},
 soundControls:[
  range('bubbleSize','Bubble size',.55,1.5,.05,'Bubbles','Inflate to lower new notes. Tap the egg to store three pitches, then sweep the bright bubbles. Stored notes keep their size.','×'),
  range('currentStrength','Current strength',0,1,.01,'Bubbles','Strength of the rotating current; changes bubble drift and stereo spread.'),
  range('bubbleRise','Bubble rise',.15,1,.05,'Bubbles','Rise speed of new bubbles; the sequencer stays locked to tempo.'),
  {key:'bubbleInterval',label:'Release interval',kind:'select',options:[['1','1/16'],['2','1/8'],['4','1/4'],['8','1/2']],section:'Bubbles',description:'Spacing of the bubbles released by Play.'},
  range('index','Water resonance',0,3,.05,'Voice','FM sidebands: from a rounded drop to a hollow liquid chirp.'),
  range('ratio','Partial ratio',.5,4,.01,'Voice','Frequency relationship of the liquid partials.','×'),
  range('cutoff','Low-pass cutoff',500,14000,50,'Voice','Brightness of bubble strikes.','Hz'),
  range('release','Bubble tail',.15,3,.05,'Voice','Time for each released bubble tone to fade.','s'),
  range('echo','Delay level',0,.45,.01,'Space','Level of the repeated underwater tones.'),
  range('delayTime','Delay time',.1,.7,.01,'Space','Time between repeated bubble tones.','s'),
  range('feedback','Delay feedback',0,.55,.01,'Space','Duration of the delay tail.')
 ],
 appearanceControls:[
  {key:'creatureColour',label:'Creature skin',kind:'color',section:'Creature',description:'Colour of the embryo body, head and tail.'},
  {key:'finColour',label:'Gill membranes',kind:'color',section:'Creature',description:'Colour of the translucent gill fans.'},
  range('floatMotion','Suspended movement',0,1.6,.05,'Creature','Amount of body drift, breathing, gill flutter and tail movement.'),
  {key:'shellColour',label:'Egg rim colour',kind:'color',section:'Egg',description:'Tint of the transparent egg and its reflected light.'},
  range('shellOpacity','Egg reflections',0,1,.05,'Egg','Strength of the Fresnel rim and reflections. Zero hides the membrane.'),
  range('eggScale','Egg scale',.65,1.15,.05,'Egg','Size of the egg and creature inside the left surface.','×'),
  range('bubbleOpacity','Bubble opacity',.2,1,.05,'Bubbles','Visibility of the drifting bubbles and their highlights.'),
  {key:'seaLight',label:'Surface light',kind:'color',section:'Sea',description:'Colour of the lit water falling from the surface.'},
  {key:'seaDeep',label:'Deep water',kind:'color',section:'Sea',description:'Colour of the deep water that distant structures fade into.'},
  range('causticLight','Sunlight',0,1,.05,'Sea','Strength of the light shafts falling from the surface.'),
  range('depthFog','Depth haze',0,1,.05,'Sea','How quickly the nave and apse fade into the water with distance.'),
  range('architecture','Painted ruins',0,1,.05,'Sea','Presence of the painted ruins when the 3D scene is unavailable.'),
  range('filmGrain','Film grain',0,1,.05,'Sea','Amount of animated film grain over the whole picture.'),
  range('guideContrast','Label contrast',.1,1,.05,'Readouts','Opacity of the name plates and readouts.')
 ]
};
export function vesicleDegree(x,size=1){return Math.round(clamp(x)*14)+Math.round((1-size)*5);}
// A stored degree tracks the selected key. Radius, wall tension and the
// duration of the attack all follow the resulting pitch, even after a drift.
export function vesicleFilm(midi){
 const size=2**((50-midi)/18);
 return {radius:7+24*size,tension:1/(1+size*1.6),rise:.023+.038*size};
}
const opening=[0,4,9];
const phrase=[0,1,2,-1,1,-1,2,1,0,-1,1,2,-1,1,0,-1];
const filmScale=area=>Math.min(area.w/550,area.h/520,1.25);
export function vesicleCurrent(right,degrees,quantize){
 const scale=filmScale(right);
 return degrees.map((degree,i)=>{
  const midi=quantize(degree),{radius,tension}=vesicleFilm(midi);
  return {i,degree,midi,tension,x:right.x+right.w*(.36+i*.145),y:right.y+right.h*(i===1?.35:.37),r:radius*scale};
 });
}
// Test the whole stroke so a coalesced pointermove cannot skip the middle note.
export function vesicleSweep(slots,from,to){
 const dx=to.x-from.x,dy=to.y-from.y,length2=dx*dx+dy*dy;
 const hits=[];
 for(const slot of slots){
  const x=slot.x-from.x,y=slot.y-from.y,r=Math.min((slots[1].x-slots[0].x)*.49,Math.max(18,slot.r+4));
  const u=length2?clamp((x*dx+y*dy)/length2):0;
  if(length2&&Math.hypot(x,y)<=r)continue;
  if(Math.hypot(x-dx*u,y-dy*u)<=r)hits.push({slot,u});
 }
 return hits.sort((a,b)=>a.u-b.u).map(hit=>hit.slot);
}
// An unmodulated upper partial peels away from the body, then dissolves
// just above it. Both attacks use the host voice pool and audio clock.
export function vesicleChirp(audio,id,midi,sound,velocity,pan,when){
 const {rise}=vesicleFilm(midi);
 const voice=audio.pulse(id,midi,{...sound,waveform:'sine',index:0,detune:0,velocity:velocity*.8,pan,
  attack:.003,decay:rise*1.35,sustain:0,release:.035},when,rise);
 voice?.carrier?.detune?.linearRampToValueAtTime(1200,voice.start+rise);
}
export function mount(host,api){
 const background=document.createElement('canvas');background.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;';host.append(background);const bc=background.getContext('2d');
 const renderer=new VesicleRenderer(host,{mobile:signalRenderProfile().mobile});
 const surface=createSurface(host,{label:'Vesicle. Tap the egg three times to store pitches in the current. Sweep the three bright bubbles in either direction, or press Play to hear a pattern. Larger bubbles sound lower.'+(renderer.ready?' Drag empty space around the egg to orbit.':'')+' In open water, horizontal position selects pitch and vertical position changes brightness. Swirl the current vortex, stretch the harmonic sac, or pull the echo bubbles outward. Upper divisions change bubble release rate. Pinch to inflate, stretch the membrane for resonance or drag the wake to change decay.'});surface.canvas.style.cssText+='position:absolute;inset:0;z-index:2;';const c=surface.ctx,profile=signalRenderProfile(),gate=createFrameGate(60),contacts=new Map(),bubbles=[],pending=[],random=seeded(903),pose={yaw:-.18,pitch:.06};let time=0,last=0,serial=0,currentDegree=7,lastNote=api.quantize(7),lastSize='',destroyed=false,clock=0,ambientClock=0,current={x:.5,y:.5},dragLight=0;
 const stored=[null,null,null],pops=[];
 let next=0;
 const degrees=()=>opening.map((d,i)=>stored[i]??d+vesicleDegree(0,api.state.sound.bubbleSize));
 const slots=right=>vesicleCurrent(right,degrees(),api.quantize);
 const pan=x=>(x-.5)*(.3+api.state.sound.currentStrength*.7);
 const look=()=>({...definition.defaultAppearance,...api.state.appearance});
 const layout=()=>splitLayout(surface.width,surface.height,api.state.appearance,{pad:8,gap:18,stackPortrait:true});
 const field=r=>({x:r.x+16,y:r.y+57,w:Math.max(1,r.w-32),h:Math.max(35,r.h*.88-57)});
 const nodes=r=>['currentStrength','ratio','echo'].map((key,i)=>({key,x:r.x+r.w*[.20,.77,.84][i],y:r.y+r.h*[.35,.27,.60][i],r:Math.max(20,Math.min(r.w*.1,r.h*.085)),min:[0,.5,0][i],max:[1,4,.45][i],name:['CURRENT','HARMONICS','ECHO'][i]}));
 const modeButtons=r=>['1','2','4','8'].map((value,i)=>({value,x:r.x+20+i*(r.w-40)/4,y:r.y+26,w:(r.w-48)/4,h:24}));
 const specimens=r=>['bubbleSize','index','release'].map((key,i)=>({key,x:r.x+r.w*[.19,.52,.64][i],y:r.y+r.h*[.80,.60,.90][i],r:Math.min(r.w*[.12,.18,.12][i],r.h*[.08,.12,.065][i]),w:r.w*[.30,.39,.60][i],h:r.h*[.20,.27,.17][i],min:[.55,0,.15][i],max:[1.5,3,3][i],name:['INFLATE','STRETCH','DISSIPATE'][i]}));
 function resize(){const rect=surface.canvas.getBoundingClientRect(),w=Math.max(1,rect.width),h=Math.max(1,rect.height),d=renderPixelRatio(w,h,devicePixelRatio||1,{maxDpr:1.5,maxPixels:profile.mobile?850000:1500000});if(surface.canvas.width!==Math.round(w*d)||surface.canvas.height!==Math.round(h*d)){surface.canvas.width=Math.round(w*d);surface.canvas.height=Math.round(h*d);c.setTransform(d,0,0,d,0,0);}Object.assign(surface,{width:w,height:h,dpr:d});const l=layout(),f=field(l.right);renderer.resize({x:0,y:0,w,h},{...l.left,y:l.left.y+20,h:Math.max(20,l.left.h-45)},{x:f.x+f.w/2,y:f.y+f.h/2});}
 surface.resize=resize;resize();
 function addBubble(side,x,y,degree){
  const b={side,x,y,vx:(random()-.5)*(side===0?.12:.018),vy:.06+api.state.sound.bubbleRise*.1,degree,age:0,life:7,pop:0,phase:random()*TAU};
  bubbles.push(b);if(bubbles.length>56)bubbles.shift();return b;
 }
 for(let i=0;i<10;i++)addBubble(1,.08+random()*.84,.14+random()*.75,Math.round(random()*14)).age=.4+random()*2;
 function pop(side,x,y,midi,slot,when=api.audio.now){
  pops.push({side,x,y,midi,slot,when});if(pops.length>8)pops.shift();
  lastNote=midi;dragLight=1;
 }
 function strike(p,q,degree,x,y,slot){
  const midi=api.quantize(degree),s=api.state.sound,velocity=.51+clamp(p.pressure)*.22;
  const options={velocity,pan:pan(x),index:s.index*(.6+y*.8),minGate:.045};
  q.degree=currentDegree=degree;q.sounding=true;
  api.noteOn('vesicle-touch-'+p.id,midi,options);
  if(!api.state.arp)vesicleChirp(api.audio,'vesicle-pop-'+serial++,midi,s,velocity,options.pan,api.audio.now);
  pop(q.side,x,y,midi,slot);
 }
 function sweep(p,q,right){
  if(p.x===q.x&&p.y===q.y&&q.sounding)return;
  for(const hit of vesicleSweep(slots(right),q,p)){
   strike(p,q,hit.degree,(hit.x-right.x)/right.w,.35,hit.i);
  }
 }
 function play(p,q,hit){
  if(q.hit&&Math.hypot(p.x-q.hit.x,p.y-q.hit.y)<8)return;
  q.hit=null;
  const {left,right}=layout(),r=q.side===0?left:field(right),x=clamp((p.x-r.x)/r.w),y=clamp((p.y-r.y)/r.h);
  const degree=hit?.degree??vesicleDegree(x,api.state.sound.bubbleSize);
  if(q.side===1){
   current={x,y};
   api.setSound({cutoff:Math.round(900+Math.pow(1-y,1.5)*11000)});
  }
  if(!q.sounding){
   strike(p,q,degree,hit?.x??x,hit?.y??y);
   if(hit){hit.pop=.01;q.lastBubble=time;q.hit={x:p.x,y:p.y};return;}
  }else{
   q.degree=currentDegree=degree;lastNote=api.quantize(degree);dragLight=1;
   api.noteUpdate('vesicle-touch-'+p.id,lastNote,{velocity:.51+clamp(p.pressure)*.22,pan:pan(x),index:api.state.sound.index*(.6+y*.8)});
  }
  if(time-(q.lastBubble??-10)>.13){addBubble(q.side,x,y,degree);q.lastBubble=time;}
 }
 function shapeGesture(p,q){const o=q.organ,dx=p.x-q.startX,dy=p.y-q.startY;let fraction=(q.startValue-o.min)/(o.max-o.min);
  if(o.key==='bubbleSize'){const pair=[...contacts.values()].find(v=>v!==q&&v.kind==='specimen'&&v.organ.key===o.key);if(pair){const distance=Math.hypot(p.x-pair.x,p.y-pair.y);q.pinchStart??=distance;q.pinchValue??=fraction;fraction=q.pinchValue+(distance-q.pinchStart)/(o.r*3);}else fraction+=(dx-dy)/(o.r*3);}
  else if(o.key==='index')fraction+=(Math.abs(p.x-o.x)-Math.abs(q.startX-o.x)-dy*.5)/(o.r*2);
  else fraction+=dx/(o.w*.8);
  api.setSound({[o.key]:lerp(o.min,o.max,clamp(fraction))});
  const degree=o.key==='bubbleSize'?q.baseDegree+vesicleDegree(0,api.state.sound.bubbleSize):currentDegree;
  lastNote=api.quantize(degree);api.noteUpdate('vesicle-touch-'+p.id,lastNote,{velocity:.5});dragLight=1;q.x=p.x;q.y=p.y;
 }
 const unbind=bindPointers(surface.canvas,{
  down(p){const {left,right}=layout();
   // The visible note rim wins over the vortex's padded grab area.
   if(vesicleSweep(slots(right),p,p).length){
    const q={kind:'sweep',side:1,x:p.x,y:p.y,sounding:false};contacts.set(p.id,q);sweep(p,q,right);return;
   }
   const node=nodes(right).find(n=>Math.hypot(p.x-n.x,p.y-n.y)<n.r+8);if(node){contacts.set(p.id,{kind:'node',node,startY:p.y,startX:p.x,startAngle:Math.atan2(p.y-node.y,p.x-node.x),startRadius:Math.hypot(p.x-node.x,p.y-node.y),startValue:api.state.sound[node.key],sounding:true});api.noteOn('vesicle-touch-'+p.id,api.quantize(currentDegree),{velocity:.5});dragLight=1;return;}const mode=modeButtons(right).find(b=>p.x>=b.x&&p.x<=b.x+b.w&&p.y>=b.y&&p.y<=b.y+b.h);if(mode){api.setSound({bubbleInterval:mode.value});return;}const inside=(r)=>p.x>=r.x&&p.x<=r.x+r.w&&p.y>=r.y&&p.y<=r.y+r.h,organ=specimens(right).find(o=>inside({x:o.x-o.w/2,y:o.y-o.h/2,w:o.w,h:o.h}));if(organ){contacts.set(p.id,{kind:'specimen',organ,startX:p.x,startY:p.y,x:p.x,y:p.y,startValue:api.state.sound[organ.key],baseDegree:currentDegree-vesicleDegree(0,api.state.sound.bubbleSize),sounding:true});api.noteOn('vesicle-touch-'+p.id,api.quantize(currentDegree),{velocity:.55});dragLight=1;return;}
   const side=inside(left)?0:inside(field(right))?1:-1;if(side<0)return false;
   const r=side?field(right):left,near=Math.hypot((p.x-r.x-r.w/2)/(r.w*.36),(p.y-r.y-r.h/2)/(r.h*.43))<1;
   if(side===0&&!near&&!renderer.ready)return false;
   const q={kind:side===0&&!near?'orbit':'play',side,x:p.x,y:p.y,sounding:false};contacts.set(p.id,q);
   if(q.kind==='play'){
    const hit=side?bubbles.findLast(b=>b.side&&!b.pop&&b.age>.1&&b.age<b.life-.5&&
     Math.hypot(p.x-r.x-b.x*r.w,p.y-r.y-b.y*r.h)<Math.max(13,vesicleFilm(api.quantize(b.degree)).radius*filmScale(right)+3)):null;
    play(p,q,hit);
   }
  },
  move(p){const q=contacts.get(p.id);if(!q)return;if(q.kind==='node'){let delta=(q.startY-p.y)/100;if(q.node.key==='currentStrength'){const a=Math.atan2(p.y-q.node.y,p.x-q.node.x)-q.startAngle;delta=Math.atan2(Math.sin(a),Math.cos(a))/Math.PI;}else if(q.node.key==='echo')delta=(Math.hypot(p.x-q.node.x,p.y-q.node.y)-q.startRadius)/(q.node.r*2);else delta=(p.x-q.startX+q.startY-p.y)/(q.node.r*4);api.setSound({[q.node.key]:lerp(q.node.min,q.node.max,clamp((q.startValue-q.node.min)/(q.node.max-q.node.min)+delta))});api.noteUpdate('vesicle-touch-'+p.id,api.quantize(currentDegree),{velocity:.5});dragLight=1;}else if(q.kind==='specimen')shapeGesture(p,q);else if(q.kind==='sweep')sweep(p,q,layout().right);else if(q.kind==='orbit'){pose.yaw+=(p.x-q.x)*.008;pose.pitch+=(p.y-q.y)*.008;}else play(p,q);q.x=p.x;q.y=p.y;},
  up(p){
   const q=contacts.get(p.id);
   if(q?.kind==='sweep')sweep(p,q,layout().right);
   if(q?.kind==='play'&&q.side===0){
    stored[next]=q.degree;pop(1,0,0,api.quantize(q.degree),next);
    next=(next+1)%3;
   }
   finish(p,false);api.save();
  },
  cancel(p){finish(p,true);}
 });
 function finish(p,cancel){
  if(contacts.get(p.id)?.sounding)(cancel&&api.noteCancel||api.noteOff)('vesicle-touch-'+p.id);
  contacts.delete(p.id);
  for(const other of contacts.values())if(other.kind==='specimen'){
   other.startValue=api.state.sound[other.organ.key];other.startX=other.x;other.startY=other.y;
   delete other.pinchStart;delete other.pinchValue;
  }
 }
 const grain=createGrain(),snow=Array.from({length:46},()=>({x:random(),y:random(),s:.6+random()*1.5,v:.004+random()*.012,p:random()*TAU}));let grainPattern=null,grainTick=0,grainX=0,grainY=0;
 function drawBackground(v,t){const w=surface.width,h=surface.height,{left,right}=layout(),key=[w,h,surface.dpr,v.seaLight,v.seaDeep,v.causticLight,v.architecture,left.x,left.w,right.x,right.w,renderer.ready].join('|');
  if(key!==lastSize){lastSize=key;background.width=Math.round(w*surface.dpr);background.height=Math.round(h*surface.dpr);bc.setTransform(surface.dpr,0,0,surface.dpr,0,0);if(renderer.ready){const g=bc.createRadialGradient(w*.12,-h*.25,0,w*.12,-h*.25,Math.hypot(w,h)*1.05);g.addColorStop(0,mix(v.seaLight,'#ffffff',.3));g.addColorStop(.28,v.seaLight);g.addColorStop(.72,v.seaDeep);g.addColorStop(1,mix(v.seaDeep,'#000008',.55));bc.fillStyle=g;bc.fillRect(0,0,w,h);}else paintBackdrop(bc,w,h,left,right,v);}
  if(renderer.ready)return;
  // Moving light shafts and drifting sediment keep the painted water alive.
  for(let i=0;i<4;i++){const x=w*(-.08+i*.23)+Math.sin(t*.07+i*1.9)*w*.07,spread=w*(.035+.02*Math.sin(t*.11+i)),g=c.createLinearGradient(0,0,0,h*.9);g.addColorStop(0,rgba('#ffffff',v.causticLight*.2));g.addColorStop(1,'rgba(255,255,255,0)');c.fillStyle=g;c.beginPath();c.moveTo(x,0);c.lineTo(x+spread,0);c.lineTo(x+spread*2.4+h*.42,h);c.lineTo(x+h*.42,h);c.fill();}
  for(const m of snow){const y=(m.y+t*m.v)%1,x=m.x+Math.sin(t*.25+m.p)*.012;c.fillStyle=rgba('#ffffff',.26+.22*Math.sin(m.p+t*.7));c.fillRect(x*w,y*h,m.s,m.s);}
 }
 function drawGrain(v,t){if(!(v.filmGrain>0))return;grainPattern||=c.createPattern(grain,'repeat');if(!api.reducedMotion&&t-grainTick>.075){grainTick=t;grainX=Math.floor(random()*160);grainY=Math.floor(random()*160);}c.save();c.globalAlpha=v.filmGrain*.42;c.translate(grainX,grainY);c.fillStyle=grainPattern;c.fillRect(-160,-160,surface.width+320,surface.height+320);c.restore();}
 function bubble(b,v,flat,world,r,scale){
  const film=vesicleFilm(api.quantize(b.degree));
  const x=r.x+b.x*r.w,y=r.y+b.y*r.h,rad=film.radius*scale;
  const fade=clamp(1-b.age/b.life)*clamp(b.age*6)*v.bubbleOpacity*(b.side?.65:.52);
  if(b.pop||fade<.01)return;
  c.save();c.beginPath();c.rect(r.x,r.y+(b.side?0:25),r.w,r.h-(b.side?0:55));c.clip();
  if(flat)celBubble(c,x,y,rad,{alpha:fade});
  else world.push({x,y,rad,alpha:fade,side:b.side,phase:b.phase});
  if(b.side)drawFilm(c,x,y,rad,film.tension,fade*.8);
  c.restore();
 }
 function pressureWaves(notes,left,right,now,reduced){
  const waves=[];
  while(pops.length&&now-pops[0].when>=.54)pops.shift();
  for(const e of pops){
   const slot=notes[e.slot],area=e.side?field(right):left;
   const x=slot?.x??area.x+e.x*area.w,y=slot?.y??area.y+e.y*area.h;
   const radius=slot?.r??vesicleFilm(e.midi).radius*filmScale(e.side?right:left);
   const u=clamp((now-e.when)/.54),energy=(1-u)**1.4;
   if(slot)slot.active=Math.max(slot.active||0,clamp(1-u*2.3));
   waves.push({x,y,r:radius*(reduced?1.13:1+2.8*(1-(1-u)**2)),energy});
  }
  return waves;
 }
 function drawControls(v,snap,p,flat,state){
  const {left,right}=layout(),f=field(right),contrast=v.guideContrast,level=clamp(snap.rms*8),clock=api.reducedMotion?0:time,cx=f.x+current.x*f.w,cy=f.y+current.y*f.h;
  plate(c,'VESICLE / CULTURE 01',left.x+16,left.y+14,p,{alpha:contrast,align:'left',size:9});plate(c,api.noteName(lastNote),left.x+16,left.y+left.h-13,p,{alpha:contrast,align:'left',size:11});plate(c,renderer.ready?'TAP EGG TO STORE · DRAG OUTSIDE TO ORBIT':'TAP EGG TO STORE',left.x+left.w-16,left.y+left.h-13,p,{alpha:contrast*.85,align:'right'});
  // Overhead manifold: four specimen capsules set how often Play releases a bubble.
  const buttons=modeButtons(right),first=buttons[0],final=buttons[3];
  if(flat){c.fillStyle=p.steelDark;c.strokeStyle=rgba(p.ink,.85);c.lineWidth=1.4;c.beginPath();c.roundRect(first.x-6,first.y-15,final.x+final.w-first.x+12,7,3);c.fill();c.stroke();c.fillStyle=rgba(p.rim,.55);c.fillRect(first.x-4,first.y-14,final.x+final.w-first.x+8,2);}
  buttons.forEach((b,i)=>{const active=api.state.sound.bubbleInterval===b.value;if(flat)drawCapsule(c,b,active,clock,p,i);state.capsules.push({b,active});label(c,'1/'+(16/Number(b.value)),b.x+b.w/2,b.y+b.h/2+1,flat?rgba(p.ink,active?1:.8):active?'#062234':'#cfeaf5',9,'center');});
  if(flat){c.save();c.beginPath();c.rect(f.x,f.y,f.w,f.h+12);c.clip();drawCurrents(c,f,cx,cy,api.state.sound.currentStrength,level,clock);c.restore();}
  if([...contacts.values()].some(q=>q.kind==='play'&&q.side===1))for(let i=0;i<3;i++){const phase=(clock*.6+i/3)%1,radius=8+phase*22;c.strokeStyle=rgba('#ffffff',1-phase);c.lineWidth=2.2*(1-phase)+.6;c.beginPath();c.ellipse(cx,cy,radius,radius*.62,0,0,TAU);c.stroke();}
  if(right.h>275)plate(c,'SWEEP THE BUBBLES',right.x+right.w*.505,right.y+right.h*.23,p,{alpha:contrast,size:9});
  plate(c,'PITCH →',f.x+6,f.y+f.h+8,p,{alpha:contrast,align:'left'});plate(c,Math.round(api.state.sound.cutoff)+' Hz',f.x+f.w-6,f.y+f.h+8,p,{alpha:contrast,align:'right'});
  for(const n of nodes(right)){
   const value=api.state.sound[n.key],fraction=clamp((value-n.min)/(n.max-n.min)),held=[...contacts.values()].some(q=>q.kind==='node'&&q.node.key===n.key),shine=held?.8:level*.5;
   c.save();c.translate(n.x,n.y);
   state.controls[n.key]={px:n.x,py:n.y,pr:n.r,value,fraction,shine};
   if(!flat);else if(n.key==='currentStrength')drawVortex(c,n.r,fraction,clock,shine,p);
   else if(n.key==='ratio')drawPolyp(c,n.r,value,fraction,clock,shine,p);
   else for(let k=7;k>=0;k--){const u=k/7;celBubble(c,Math.sin(u*2.3)*n.r*(.3+fraction*1.5),-u*n.r*(.5+fraction),n.r*(.4-u*.24),{alpha:(1-u*.7)*(.8+shine*.2)});}
   plate(c,n.name+' '+value.toFixed(2),n.key==='ratio'?right.w*.045:0,n.r+15,p,{alpha:contrast});c.restore();
  }
  for(const o of specimens(right)){
   const value=api.state.sound[o.key],fraction=clamp((value-o.min)/(o.max-o.min)),held=[...contacts.values()].find(q=>q.kind==='specimen'&&q.organ.key===o.key),pulse=held?.65:level*.4;
   c.save();c.translate(o.x,o.y);
   state.controls[o.key]={px:o.x,py:o.y,pr:o.r,pw:o.w,value,fraction,pulse,stretch:held?(held.x-o.x)/o.r:0};
   if(!flat){plate(c,o.name+' '+value.toFixed(2)+(o.key==='bubbleSize'?'×':o.key==='release'?'s':''),0,-o.r*(o.key==='index'?1.05:1)-12,p,{alpha:contrast});}
   else if(o.key==='bubbleSize'){const radius=o.r*(.48+fraction*.55);for(let k=0;k<3;k++){const phase=(clock*.25+k/3)%1;c.strokeStyle=rgba('#ffffff',(1-phase)*.3);c.lineWidth=1.2;c.beginPath();c.arc(0,0,radius+3+phase*10,0,TAU);c.stroke();}celBubble(c,0,0,radius*(1+pulse*.05),{alpha:1});plate(c,o.name+' '+value.toFixed(2)+'×',0,-o.r-12,p,{alpha:contrast});}
   else if(o.key==='index'){drawJelly(c,o.r,fraction,held?(held.x-o.x)/o.r:0,clock,pulse,p);plate(c,o.name+' '+value.toFixed(2),0,-o.r*1.05-12,p,{alpha:contrast});}
   else{drawVent(c,-o.w*.33,o.w*(.14+fraction*.62),o.r,clock,pulse,p);plate(c,o.name+' '+value.toFixed(2)+'s',0,-o.r-10,p,{alpha:contrast});}
   c.restore();
  }
 }
 function fallback(v,t){const r=layout().left,x=r.x+r.w/2,y=r.y+r.h/2,rad=Math.min(r.w,r.h)*.3;celBubble(c,x,y,rad*1.05,{alpha:1});c.fillStyle=v.creatureColour;c.beginPath();c.ellipse(x,y+rad*.1,rad*.23,rad*.36,Math.sin(t*.7)*.06,0,TAU);c.fill();c.beginPath();c.ellipse(x,y-rad*.25,rad*.38,rad*.3,0,0,TAU);c.fill();for(const side of[-1,1]){c.fillStyle='#0b2944';c.beginPath();c.ellipse(x+side*rad*.15,y-rad*.27,rad*.05,rad*.08,0,0,TAU);c.fill();}}
 return{
  frame(t,dt){
   if(destroyed||!gate.due(t*1000))return;
   dt=Math.min(.05,last?t-last:dt);last=t;time=t;resize();
   const v=look(),snap=api.audio.snapshot(),reduced=api.reducedMotion,motion=reduced?0:t;
   const {left,right}=layout(),notes=slots(right),f=field(right);
   c.clearRect(0,0,surface.width,surface.height);drawBackground(v,motion);
   while(pending.length&&pending[0].when<=snap.time){
    const e=pending.shift(),slot=notes[e.slot];
    pop(1,0,0,e.midi,e.slot,e.when);
    if(!reduced)addBubble(1,(slot.x-f.x)/f.w,(slot.y-f.y)/f.h,e.degree);
   }
   for(const b of bubbles){
    b.age+=dt;
    if(!reduced){
     b.y-=dt*b.vy;
     b.x=clamp(b.x+b.vx*dt+Math.sin(t*.8+b.phase)*dt*(.008+api.state.sound.currentStrength*.03)+(b.side?(current.x-b.x)*dt*api.state.sound.currentStrength*.2:0),.02,.98);
    }
   }
   for(let i=bubbles.length-1;i>=0;i--)if(bubbles[i].age>bubbles[i].life||bubbles[i].y<.04||bubbles[i].pop)bubbles.splice(i,1);
   ambientClock+=dt;
   if(!reduced&&ambientClock>1.6){ambientClock=0;addBubble(1,.08+random()*.84,.96,Math.round(random()*14));}
   dragLight*=Math.exp(-dt*2);
   const level=clamp(snap.rms*7),flat=!renderer.ready,p=seaPalette(v),loose=[];
   const waves=pressureWaves(notes,left,right,snap.time,reduced);
   const state={controls:{},capsules:[],bubbles:[],waves,width:surface.width,height:surface.height};
   if(flat)fallback(v,motion);
   for(const b of bubbles)bubble(b,v,flat,loose,b.side?f:left,b.side?filmScale(right):filmScale(left)*.45);
   for(const wave of waves)drawPop(c,wave,flat&&!reduced?background:null);
   drawCurrentNotes(c,notes,next,v,api.noteName);
   drawControls(v,snap,p,flat,state);
   if(!flat){const u=renderer.unit;for(const o of Object.values(state.controls)){[o.x,o.y]=renderer.toWorld(o.px,o.py);o.r=o.pr/u;o.w=(o.pw||0)/u;o.shine??=0;o.pulse??=0;}
    state.capsules=state.capsules.map(({b,active})=>{const [x,y]=renderer.toWorld(b.x+b.w/2,b.y+b.h/2);return{x,y,w:b.w/u,h:b.h/u,active};});
    state.bubbles=loose.map(b=>{const z=b.side?Math.sin(b.phase*3)*.45:1.25,[x,y]=renderer.toWorld(b.x,b.y,z);return{x,y,z,r:b.rad/u*(1-z/renderer.distance),alpha:b.alpha};});
    renderer.draw(t,v,pose,Math.max(level,dragLight*.35),api.reducedMotion,state);
    // A soft vignette seats the scene in its frame.
    const edge=c.createRadialGradient(surface.width/2,surface.height*.45,Math.min(surface.width,surface.height)*.42,surface.width/2,surface.height/2,Math.hypot(surface.width,surface.height)*.62);edge.addColorStop(0,'rgba(2,10,20,0)');edge.addColorStop(1,'rgba(2,10,20,.5)');c.fillStyle=edge;c.fillRect(0,0,surface.width,surface.height);}
   drawGrain(v,motion);api.setStatus(api.noteName(lastNote)+' · '+(bubbles.length+3)+' bubbles');
  },
  onStep(step,when){
   const s=api.state.sound,interval=Number(s.bubbleInterval)||2;
   if(step%interval)return;
   const beat=clock++%phrase.length,slot=phrase[beat];if(slot<0)return;
   const degree=degrees()[slot],midi=api.quantize(degree);
   const velocity=beat%8===0?.82:beat%4===2?.74:beat%2===0?.66:.54;
   const position=pan(.16+slot*.34),gate=Math.min(.18,60/api.state.bpm/4*interval*(slot===0?.62:.34));
   const voice=api.audio.pulse('vesicle-seq-'+clock,midi,{...s,velocity,pan:position,index:s.index*(.7+.24*slot)},when,gate);
   if(voice===null)return;
   vesicleChirp(api.audio,'vesicle-seq-pop-'+clock,midi,s,velocity,position,when);
   pending.push({when,degree,midi,slot});
  },
  setPlaying(value){if(value)clock=0;else pending.length=0;},
  cancel(){for(const [id,q]of contacts)if(q.sounding)(api.noteCancel||api.noteOff)('vesicle-touch-'+id);contacts.clear();pending.length=0;pops.length=0;},
  getData(){
   const data={pose:{...pose},degree:currentDegree,current:{...current}};
   if(stored.some(Number.isFinite))data.trap={degrees:[...stored],next};
   return data;
  },
  setData(data){
   if(data?.current)current={x:clamp(data.current.x),y:clamp(data.current.y)};
   if(data?.pose){pose.yaw=Number.isFinite(data.pose.yaw)?data.pose.yaw:-.18;pose.pitch=Number.isFinite(data.pose.pitch)?data.pose.pitch:.06;}
   if(Number.isFinite(data?.degree))currentDegree=clamp(Math.round(data.degree),-7,21);
   for(let i=0;i<3;i++){
    const d=data?.trap?.degrees?.[i];stored[i]=Number.isFinite(d)?clamp(Math.round(d),-2,16):null;
   }
   next=clamp(Math.round(data?.trap?.next),0,2);
  },
  destroy(){destroyed=true;unbind();for(const [id,q]of contacts)if(q.sounding)(api.noteCancel||api.noteOff)('vesicle-touch-'+id);contacts.clear();renderer.dispose();surface.destroy();background.remove();}
 };
}
