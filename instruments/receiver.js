import {TAU,clamp,lerp,rgba,createSurface,bindPointers,line} from './kit.js';
import {signalRenderProfile,renderPixelRatio,createFrameGate} from '../render-performance.js';
import {ReceiverRenderer,rasterText,spectrumFrequency} from './receiver-renderer.js';

const range=(key,label,min,max,step,section,description,unit='')=>({key,label,min,max,step,section,description,unit});
export const definition={
 id:'receiver',name:'Receiver',layoutMode:'single',commonSoundControls:false,keyboardNotes:true,
 theme:{bg:'#060b0e',fg:'#c4cfce',accent:'#b9cccb',muted:'#849698'},
 defaultSound:{waveform:'receiver',sideband:.36,spread:.26,air:.085,drift:.22,bandwidth:.68,attack:.024,decay:.19,sustain:.64,release:.37,gain:.72,cutoff:10000,resonance:.65,echo:.22,delayTime:.31,feedback:.27,glide:.055,detune:0,pan:0,expression:.8,gate:.88,scanRate:'4'},
 defaultAppearance:{screenColour:'#293b43',phosphorColour:'#c6d0c8',exposure:1,grain:.19,grainScale:1,scanlines:.34,curvature:.65,edgeShade:.8,phosphorHalo:.65,waterfall:.6,phosphorSoftness:.5,rasterDrift:.5,markScale:1,markContrast:.98,trailLength:.5,targetDrift:.45,driftRate:.45,readoutScale:1,readoutContrast:.95,railContrast:.7,railDensity:1},
 soundControls:[
  range('sideband','Sideband level',0,1,.01,'Receiver','Balance of warm sideband harmonics around the tuned fundamental.'),
  range('spread','Sideband spacing',0,1,.01,'Receiver','Interference between stations. Slide onto a diamond to bring both sidebands into tune.'),
  range('air','Reception noise',0,.35,.005,'Receiver','Band-limited static between stations. The signal clears as the dot locks.'),
  range('drift','Frequency drift',0,1,.01,'Receiver','Slow independent frequency wander of the received tone.'),
  range('bandwidth','Receiver bandwidth',0,1,.01,'Receiver','Openness of the receiver filter. Also controlled by the right-hand rail.'),
  range('expression','Vertical expression',0,1,.01,'Touch','Depth of touch-height control over the output low-pass filter.'),
  range('glide','Tuning glide',.005,.4,.005,'Touch','Time taken to retune while a contact moves across the screen.','s'),
  range('attack','Attack',.005,1,.005,'Envelope','Time for a new contact to reach full signal level.','s'),
  range('decay','Decay',.03,2,.01,'Envelope','Time for the initial signal to settle to its sustained level.','s'),
  range('sustain','Sustain',0,1,.01,'Envelope','Signal level retained while a contact is held.'),
  range('release','Release',.05,5,.01,'Envelope','Time for a released contact to fade.','s'),
  range('cutoff','Output low-pass',500,18000,10,'Output','Maximum brightness after the receiver; touch height applies expression below this value.','Hz'),
  range('echo','Delay level',0,.4,.01,'Output','Amount of delayed signal mixed into the output.'),
  range('delayTime','Delay time',.08,.8,.01,'Output','Time between signal repeats.','s'),
  range('feedback','Delay feedback',0,.6,.01,'Output','Amount returned to the delay, controlling the tail length.'),
  range('gate','Scan gate',.25,2,.01,'Scan','Duration of a scanned beacon relative to its scan interval.','×'),
  {key:'scanRate',label:'Scan interval',kind:'select',options:[['1','1/16'],['2','1/8'],['4','1/4']],section:'Scan',description:'Musical spacing between acquisitions of the five saved beacons.'}
 ],
 appearanceControls:[
  {key:'screenColour',label:'Glass colour',kind:'color',section:'Screen',description:'Base colour of the luminous screen field.'},
  range('exposure','Screen exposure',.45,1.6,.05,'Screen','Brightness of the phosphor haze inside the glass.','×'),
  range('grain','Screen grain',0,.65,.01,'Screen','Intensity of the fine monochrome texture, blended with soft light.'),
  range('grainScale','Grain size',.4,1.8,.05,'Screen','Size of the individual grains across the glass.','×'),
  range('scanlines','Scanline contrast',0,1,.05,'Screen','Visibility of the thin horizontal raster lines.'),
  range('curvature','Glass curvature',0,1,.05,'Screen','Roundness and dark edge roll-off of the screen; playing coordinates remain unchanged.'),
  range('edgeShade','Edge shading',0,1,.05,'Screen','Strength of the darkened curved corners and bezel.'),
  range('rasterDrift','Raster movement',0,1,.05,'Screen','Slow movement of the faint exposure band through the display.'),
  {key:'phosphorColour',label:'Phosphor colour',kind:'color',section:'Phosphor',description:'Colour of tracking marks, calibration scales and readouts.'},
  range('phosphorHalo','Phosphor halation',0,1,.05,'Phosphor','Local light spread immediately around bright tracking marks and scales.'),
  range('waterfall','Spectral waterfall',0,1,.05,'Phosphor','Measured output across the wide frequency scale at the top of the glass.'),
  range('phosphorSoftness','Phosphor softness',0,1,.05,'Phosphor','Soft duplicate edge around the raster lettering and tracking marks.'),
  range('markScale','Target size',.65,1.8,.05,'Tracking','Size of target diamonds and acquisition brackets; touch targets remain generous.'),
  range('markContrast','Target contrast',.3,1,.05,'Tracking','Brightness of the five target markers and the tuning crosshair.'),
  range('trailLength','Tracking persistence',0,1,.05,'Tracking','Length of the fading traces behind the acquisition crosshair.'),
  range('targetDrift','Target drift distance',0,1,.05,'Tracking','Distance of the gentle local drift around each saved beacon position.'),
  range('driftRate','Target drift speed',0,1,.05,'Tracking','Rate of ambient target movement. Does not change the saved pitch or sound.'),
  range('readoutScale','Readout size',.8,1.5,.05,'Calibration','Size of frequency, note and channel labels.','×'),
  range('readoutContrast','Readout contrast',.35,1,.05,'Calibration','Brightness of the technical lettering.'),
  range('railContrast','Scale contrast',.2,1,.05,'Calibration','Brightness of the bottom pitch scale and right bandwidth rail.'),
  range('railDensity','Pitch tick density',.5,2,.25,'Calibration','Number of fine ticks between the labelled pitch divisions.','×')
 ]
};
export const RECEIVER_BEACONS=Object.freeze([{x:.19,y:.80},{x:.45,y:.64},{x:.5,y:.30},{x:.72,y:.77},{x:.80,y:.15}].map(Object.freeze));
export function receiverLayout(w,h,appearance={}){
 const pad=Math.max(5,Math.min(13,Math.min(w,h)*.022)),frame={x:pad,y:pad,w:w-pad*2,h:h-pad*2};
 const top=h<420?41:59,bottom=h<420?49:67,left=w<500?27:43,right=w<500?44:61;
 const field={x:frame.x+left,y:frame.y+top,w:Math.max(20,frame.w-left-right),h:Math.max(20,frame.h-top-bottom)};
 const pitchRail={x:field.x,y:frame.y+frame.h-25,w:field.w,h:32},bandwidthRail={x:frame.x+frame.w-25,y:field.y+6,w:34,h:field.h-8};
 const spectrum={x:frame.x+24,y:frame.y+(h<420?24:32),w:Math.max(1,frame.w-48-(w<500?60:98))};
 return{w,h,frame,field,pitchRail,bandwidthRail,spectrum,radius:12+(appearance.curvature??.65)*Math.min(w,h)*.055};
}
export const receiverPoint=(nx,ny,l)=>({x:l.field.x+nx*l.field.w,y:l.field.y+ny*l.field.h});
export const receiverCoordinates=(x,y,l)=>({nx:clamp((x-l.field.x)/l.field.w),ny:clamp((y-l.field.y)/l.field.h)});
export const receiverDegrees=scale=>scale==='pentatonic'?10:scale==='chromatic'?24:14;
export function receiverMapping(nx,ny,scale='dorian'){
 return{degree:Math.round(clamp(nx)*receiverDegrees(scale)),cutoffMix:Math.pow(1-clamp(ny),1.1),pan:(clamp(nx)-.5)*.9};
}

// A sweep starts on empty glass. Use the saved positions for reception, so
// changing phosphor drift or motion preferences cannot retune a performance.
// The rail searches by pitch alone, at the centre of each printed degree.
export function receiverReception(x,y,beacons,scale,rail=false){
 const count=receiverDegrees(scale);
 let index=-1,distance=1;
 for(let i=0;i<beacons.length;i++){
  const b=beacons[i],d=rail?Math.abs(x*count-Math.round(b.x*count)):Math.hypot((x-b.x)/.12,(y-b.y)/.21);
  if(d<distance){distance=d;index=i;}
 }
 const near=clamp((1-distance)/.72),lock=near*near*(3-2*near);
 // Centre the carrier on a station even if it sits on a quantization boundary.
 // The tuning rail itself always follows the player's exact scale division.
 const tuneX=rail||index<0?x:lerp(x,beacons[index].x,lock*lock);
 return{index,lock,tuneX};
}

export function receiverTone(sound,mapping,lock){
 const miss=1-clamp(lock);
 // Softly expand quiet settings between stations without flattening the top
 // half of a slider. A muted component always stays muted.
 const lift=(value,amount)=>value*amount/(1+value*(amount-1));
 return{
  cutoff:sound.cutoff*lerp(1,.16+.84*mapping.cutoffMix,sound.expression),pan:mapping.pan,
  sideband:lift(sound.sideband,1+1.5*miss),spread:lift(sound.spread,12)*miss,
  air:lerp(sound.air*.08,lift(sound.air,24),miss*miss),drift:lerp(sound.drift*.1,lift(sound.drift,2),miss)
 };
}

// A low call, two clipped replies, a longer high call and a fading return.
// The scan still visits every edited station at the selected interval.
const scanPhrase=[[.94,.94],[.48,.29],[.67,.42],[.87,1],[.48,.26]];
export function receiverScan(index,beacons,{sound,bpm,scale}){
 const p=beacons[index],m=receiverMapping(p.x,p.y,scale),[velocity,length]=scanPhrase[index];
 return{degree:m.degree,options:{...sound,...receiverTone(sound,m,1),velocity},
  duration:60/bpm/4*(Number(sound.scanRate)||2)*sound.gate*length};
}
export function receiverBeaconPose(beacon,time,appearance={},reduced=false,index=0){
 const amount=reduced?0:(appearance.targetDrift??.45)*.014,rate=appearance.driftRate??.45,t=rate===0?0:time*(.13+rate*.35);
 return{x:clamp(beacon.x+Math.sin(t+index*2.31)*amount,.025,.975),y:clamp(beacon.y+Math.cos(t*.73+index*1.63)*amount,.035,.965)};
}
export function receiverHit(x,y,l,poses=[]){
 if(Math.abs(x-l.bandwidthRail.x)<23&&y>l.bandwidthRail.y-12&&y<l.bandwidthRail.y+l.bandwidthRail.h+12)return{kind:'bandwidth'};
 if(Math.abs(y-l.pitchRail.y)<20&&x>l.pitchRail.x-12&&x<l.pitchRail.x+l.pitchRail.w+12)return{kind:'pitch'};
 let nearest=-1,distance=Infinity;for(let i=0;i<poses.length;i++){const p=receiverPoint(poses[i].x,poses[i].y,l),d=Math.hypot(x-p.x,y-p.y);if(d<distance){nearest=i;distance=d;}}
 if(distance<26)return{kind:'beacon',index:nearest};
 if(x>=l.field.x-12&&x<=l.field.x+l.field.w+12&&y>=l.field.y-10&&y<=l.field.y+l.field.h+10)return{kind:'field'};
 return null;
}
const hz=midi=>440*Math.pow(2,(midi-69)/12);

// Reserve the largest lock and note footprints even between attacks, so a
// scan or a fading halo cannot shuttle the readout back and forth. Positions
// are in CSS pixels, like the raster text and the actual drifting markers.
export function receiverReadout(l,v,markers,reticles=[]){
 const scale=v.readoutScale,mark=v.markScale;
 const left=l.frame.x+22,base=l.frame.y+l.frame.h-(l.h<420?80:96);
 const width=8*12*6/7*scale,gap=Math.max(17,10.5*scale+3),height=gap+10.5*scale;
 const right=Math.max(left,l.bandwidthRail.x-17-width);
 const columns=Math.ceil((right-left)/(width+14));
 for(let y=base;y-6*scale>=l.field.y;y-=height+12){
  for(let column=0;column<=columns;column++){
   const x=Math.min(right,left+column*(width+14));
   const overlaps=(p,w,h)=>p.x+w>x-6&&p.x-w<x+width+6&&p.y+h>y-6*scale-6&&p.y-h<y+gap+4.5*scale+6;
   if(markers.some(p=>overlaps(p,36*mark,14*mark+11.5*scale)))continue;
   if(reticles.some(p=>overlaps(p,(p.idle?6:64)*mark,(p.idle?6:16)*mark)))continue;
   return{x,y,gap};
  }
 }
 return{x:left,y:base,gap};
}

export function mount(host,api){
 const surface=createSurface(host,{label:'Receiver. Slide from open glass toward a diamond to clear the static and lock its note. Drag a diamond to edit the scan. Bottom rail tunes two octaves. Right rail adjusts bandwidth.'}),c=surface.ctx,renderer=new ReceiverRenderer();
 const profile=signalRenderProfile(),gate=createFrameGate(profile.mobile?60:90);
 surface.resize=()=>{const r=surface.canvas.getBoundingClientRect(),w=Math.max(1,r.width),h=Math.max(1,r.height),d=renderPixelRatio(w,h,window.devicePixelRatio||1,{maxDpr:1.5,maxPixels:profile.mobile?1100000:1800000});if(surface.canvas.width!==Math.round(w*d)||surface.canvas.height!==Math.round(h*d)||surface.dpr!==d){surface.canvas.width=Math.max(1,Math.round(w*d));surface.canvas.height=Math.max(1,Math.round(h*d));c.setTransform(d,0,0,d,0,0);}Object.assign(surface,{width:w,height:h,dpr:d});return surface;};surface.resize();
 const beacons=RECEIVER_BEACONS.map(p=>({...p})),contacts=new Map(),provenance=new Map();
 let cursor=select({x:.5,y:.5,kind:'field'}),reticle={x:.5,y:.5},time=0,destroyed=false,lastStatus='',trails=[],focus=null,scanCursor=0,transportPlaying=false;
 const getAppearance=()=>({...definition.defaultAppearance,...api.state.appearance});
 const getLayout=()=>receiverLayout(surface.width,surface.height,getAppearance());
 const poses=()=>beacons.map((p,i)=>[...contacts.values()].find(q=>q.kind==='beacon'&&q.index===i)?.visual||receiverBeaconPose(p,time,getAppearance(),api.reducedMotion,i));
 function endContact(id,cancelled){
  const q=contacts.get(id);if(!q)return;
  if(cancelled&&q.kind==='beacon'){
   beacons[q.index]=q.original;
   if(cursor===q.selection)cursor=q.previousCursor;
  }
  const source='receiver-'+id;
  if(cancelled){(api.noteCancel||api.noteOff)(source);provenance.delete(source);}
  else api.noteOff(source);
  contacts.delete(id);
  if(focus===q)focus=[...contacts.values()].at(-1);
  if(!cancelled||q.kind==='beacon')api.save();
 }
 function select({x,y,kind,index}){
  const {scale}=api.state,beacon=kind==='beacon'?beacons[index]:null;
  const reception=beacon?{index,lock:1,tuneX:beacon.x}:receiverReception(x,y,beacons,scale,kind==='pitch');
  const mapping=receiverMapping(reception.tuneX,beacon?.y??y,scale);
  return{x,y,kind,index,scale,station:reception.index,lock:reception.lock,mapping};
 }
 function currentSelection(){
  // The host can apply an imported scale after restoring the cursor.
  if(cursor.scale!==api.state.scale)cursor=select(cursor);
  return cursor;
 }
 function tune(q,first){
  const id='receiver-'+q.id,{sound}=api.state;
  const {mapping,station,lock}=q.selection;
  q.station=station;q.lock=lock;q.midi=api.quantize(mapping.degree,-1);q.mapping=mapping;
  provenance.set(id,q);
  (first?api.noteOn:api.noteUpdate)(id,q.midi,{...receiverTone(sound,mapping,q.lock),velocity:.8});
 }
 function play(p,q,first=false){
  const l=getLayout(),position=receiverCoordinates(p.x,p.y,l);
  if(q.kind==='bandwidth'){
   // BW auditions the exact selected degree and reception. Projecting a
   // pitch-rail position back onto the glass can attract a different note.
   if(first)q.selection=currentSelection();
   api.setSound({bandwidth:clamp(1-(p.y-l.bandwidthRail.y)/l.bandwidthRail.h)});
   focus=q;tune(q,first);return;
  }
  if(q.kind==='pitch'){position.nx=clamp((p.x-l.pitchRail.x)/l.pitchRail.w);position.ny=q.y;}
  if(q.kind==='beacon'){if(!first){q.visual={x:clamp(position.nx+q.grabX,.025,.975),y:clamp(position.ny+q.grabY,.035,.965)};const drift=receiverBeaconPose({x:.5,y:.5},time,getAppearance(),api.reducedMotion,q.index);beacons[q.index]={x:clamp(q.visual.x-(drift.x-.5)),y:clamp(q.visual.y-(drift.y-.5))};}position.nx=q.visual.x;position.ny=q.visual.y;}
  q.x=position.nx;q.y=position.ny;q.selection=cursor=select(q);focus=q;
  tune(q,first);
 }
 const unbind=bindPointers(surface.canvas,{
  down(p){
   const l=getLayout(),positions=poses(),hit=receiverHit(p.x,p.y,l,positions);if(!hit)return false;
   const occupied=hit.kind==='beacon'&&[...contacts.values()].some(q=>q.kind==='beacon'&&q.index===hit.index);
   const q={...hit,kind:occupied?'field':hit.kind,id:p.id,x:cursor.x,y:cursor.y};
   if(q.kind==='beacon'){
    const point=receiverCoordinates(p.x,p.y,l);
    q.original=beacons[hit.index];q.previousCursor=cursor;q.visual={...positions[hit.index]};q.grabX=q.visual.x-point.nx;q.grabY=q.visual.y-point.ny;
   }
   contacts.set(p.id,q);play(p,q,true);
  },
  move(p){const q=contacts.get(p.id);if(q)play(p,q);},
  up(p){endContact(p.id,false);},
  cancel(p){endContact(p.id,true);}
 });
 function ink(v,alpha=1){return rgba(v.phosphorColour,alpha);}
 function glow(v,amount=1){c.shadowColor=ink(v,clamp(v.phosphorHalo*1.077));c.shadowBlur=(1.25+v.phosphorSoftness*6)*amount;}
 function text(v,value,x,y,size=10,alpha=1,align='left'){c.save();glow(v,.4+v.phosphorSoftness*.6);rasterText(c,value,x,y,size*v.readoutScale,ink(v,v.readoutContrast*alpha),align);c.restore();}
 function marker(v,x,y,level,locked){
  const scale=v.markScale,light=v.markContrast;
  c.save();c.translate(x,y);c.scale(scale,scale);
  if(level>0){
   const glowRadius=20+level*33,haze=c.createRadialGradient(0,0,0,0,0,glowRadius);
   haze.addColorStop(0,ink(v,level*v.phosphorHalo*.58));haze.addColorStop(.4,ink(v,level*v.phosphorHalo*.16));haze.addColorStop(1,ink(v,0));
   c.fillStyle=haze;c.fillRect(-glowRadius,-glowRadius,2*glowRadius,2*glowRadius);
  }
  glow(v,1+level);c.strokeStyle=ink(v,light*(.74+.26*level));c.lineWidth=1.15;
  if(locked){
   c.fillStyle=ink(v,light);c.beginPath();c.arc(0,0,4.6,0,TAU);c.fill();
   c.beginPath();c.arc(0,0,10,0,TAU);c.stroke();
  }else{
   const r=6+level*2;
   line(c,[[0,-r],[r,0],[0,r],[-r,0],[0,-r]],c.strokeStyle,1.15);
   c.fillStyle=ink(v,light*(.58+.42*level));c.fillRect(-1,-1,2,2);
  }
  for(const sign of [-1,1]){
   const a=sign*(locked?16:10);
   line(c,[[a,0],[a+sign*(5+level*14),0]],ink(v,light*(.42+.52*level)),1.2);
   if(locked)line(c,[[a,-6],[a,6]],ink(v,light*.82),1.3);
  }
  c.restore();
 }

 // A pair of ragged sidebands closes on the carrier. At lock the station
 // itself takes over as the cursor, leaving a single bright dot.
 function hairline(v,p,q,reduced){
  c.save();c.translate(p.x,p.y);c.scale(v.markScale,v.markScale);
  const {air,spread}=receiverTone(api.state.sound,q.mapping,q.lock);
  const r=5+36*spread,noise=reduced?0:Math.floor(time*17);
  c.fillStyle=ink(v,v.markContrast*(.25+.4*air));
  for(let i=0;i<Math.round(32*air);i++){
   const x=Math.sin(i*77+noise*4)*r*1.4,y=Math.sin(i*17+noise*13)*15*air;
   c.fillRect(x,y,1+Math.abs(x)*.08,1);
  }
  glow(v,1.25);
  for(const sign of [-1,1]){
   const a=r*sign,b=a-sign*5;
   line(c,[[b,-6],[a,-6],[a,6],[b,6]],ink(v,v.markContrast*.88),1.2);
  }
  line(c,[[-r,0],[r,0]],ink(v,v.markContrast*.82),1.2);
  line(c,[[0,-10],[0,10]],ink(v,v.markContrast),1.65);
  c.restore();
 }

 function rails(v,l,snap,degree,stations,locked){
  const base=l.pitchRail,rail=l.bandwidthRail,count=receiverDegrees(api.state.scale),alpha=v.railContrast;
  const minor=Math.min(Math.round(4*v.railDensity),Math.max(1,Math.floor(base.w/count/3)));
  c.save();glow(v,.65);
  for(let i=0;i<=count*minor;i++){
   const x=base.x+i/(count*minor)*base.w,octave=i%(count*minor/2)===0,note=i%minor===0;
   const h=octave?11:note?7:2.5;
   c.fillStyle=ink(v,alpha*(note?1:.54));c.fillRect(x-.5,base.y-h,note?1.5:1,h+1);
  }
  // Echo each beacon at its sounding degree, independent of its visual drift.
  for(let i=0;i<stations.length;i++){
   const x=base.x+stations[i]/count*base.w,y=base.y+7;
   c.fillStyle=ink(v,locked[i]?1:alpha);c.beginPath();c.arc(x,y,locked[i]?3.1:1.8,0,TAU);c.fill();
  }
  const tx=base.x+degree/count*base.w;c.fillStyle=ink(v,.98);c.fillRect(tx-2.5,base.y-11,5,13);
  c.strokeStyle=ink(v,alpha*.7);c.lineWidth=.8;c.strokeRect(rail.x-4,rail.y,8,rail.h);
  line(c,[[rail.x,rail.y],[rail.x,rail.y+rail.h]],ink(v,alpha*.3),1);
  const by=rail.y+(1-api.state.sound.bandwidth)*rail.h;c.fillStyle=ink(v,.8);c.fillRect(rail.x-8,by-1,16,2);c.fillRect(rail.x-2,by-6,4,12);c.restore();
  for(let i=0;i<3;i++)text(v,api.noteName(api.quantize(i*count/2,-1)),base.x+i/2*base.w,base.y-20,9,.88,i===0?'left':i===2?'right':'center');
  text(v,'BW',rail.x,rail.y-13,9,.78,'center');

  const s=l.spectrum,labelY=s.y-(l.h<420?10:13),stride=s.w>435*v.readoutScale?1:s.w>215*v.readoutScale?2:4;
  for(let i=0;i<=8;i++){
   const x=s.x+s.w*i/8,hz=spectrumFrequency(i/8);
   c.fillStyle=ink(v,alpha);c.fillRect(x-.5,s.y-3,1,5);
   if(i%stride)continue;
   const label=i===0?'50 HZ':hz>=1000?(hz/1000)+'K':String(hz);
   text(v,label,x,labelY,8.5,.8,i===0?'left':i===8?'right':'center');
  }
  const right=l.frame.x+l.frame.w-24,meterX=s.x+s.w+20,w=right-meterX;
  text(v,'PWR',right,labelY,8.5,.8,'right');
  for(let i=0;i<10;i++){
   c.fillStyle=ink(v,i<clamp(snap.rms*9)*10 ? .92 : alpha*.34);
   c.fillRect(meterX+i*w/10,s.y-3,w*.074,6);
  }
 }
 return{
  frame(t,dt){
   if(destroyed||!gate.due(t*1000))return;
   dt=Math.min(.1,time?t-time:dt);time=t;surface.resize();
   const l=getLayout(),v=getAppearance(),snap=api.audio.snapshot(),points=poses(),reduced=api.reducedMotion;
   if(v.waterfall>0)renderer.advanceWaterfall(snap.frequency,api.audio.context?.sampleRate,t,reduced);
   renderer.draw(c,l,v,t,reduced);

   const count=receiverDegrees(api.state.scale),stations=beacons.map(p=>receiverMapping(p.x,p.y,api.state.scale).degree);
   const pitches=stations.map(degree=>api.quantize(degree,-1));
   const strengths=stations.map(()=>0),locked=stations.map(()=>false);
   const voices=snap.voices.filter(v=>v.level>.001).sort((a,b)=>Number(b.gate)-Number(a.gate)||b.started-a.started);
   const scanIndex=id=>id.startsWith('receiver-scan-')?Number(id.slice(-1)):-1;
   for(const voice of voices){
    const q=provenance.get(voice.id),i=q?.station??scanIndex(voice.id);
    if(i<0||voice.midi!==pitches[i])continue;
    const lock=q?.lock??1;
    strengths[i]=Math.max(strengths[i],clamp(voice.level*2.2)*lock);
    if(voice.gate&&lock===1)locked[i]=true;
   }
   for(const q of contacts.values())if(q.station>=0&&q.midi===pitches[q.station]){
    strengths[q.station]=Math.max(strengths[q.station],q.lock*.86);
    if(q.lock===1)locked[q.station]=true;
   }

   // A live sweep owns the readout even while Play continues behind it.
   const voice=voices[0],origin=focus||provenance.get(voice?.id),scan=!focus&&voice?scanIndex(voice.id):-1;
   const station=origin?.station??scan;
   const midi=focus?.midi??voice?.midi??api.quantize(currentSelection().mapping.degree,-1);
   const acquired=station>=0&&locked[station]&&(!origin||origin.lock===1)&&midi===pitches[station];
   let degree=0;
   for(let i=1;i<=count;i++)if(Math.abs(api.quantize(i,-1)-midi)<Math.abs(api.quantize(degree,-1)-midi))degree=i;
   const target=acquired||scan>=0?points[station]:origin||(voice?{x:degree/count,y:cursor.y}:cursor);
   const response=reduced||focus||acquired?1:1-Math.exp(-dt*9);
   reticle.x=lerp(reticle.x,target.x,response);reticle.y=lerp(reticle.y,target.y,response);
   if(v.trailLength>0&&!reduced){
    trails.push({x:reticle.x,y:reticle.y});
    const max=3+Math.round(v.trailLength*22);if(trails.length>max)trails.splice(0,trails.length-max);
    for(let i=0;i<trails.length;i+=3){
     const p=receiverPoint(trails[i].x,trails[i].y,l);
     c.fillStyle=ink(v,i/trails.length*.34*v.trailLength);c.fillRect(p.x-1,p.y-1,2,2);
    }
   }else trails=[];

   const frequencyText=hz(midi).toFixed(1)+' HZ';
   const channel=String(station+1).padStart(2,'0');
   const receiverText=scan>=0&&api.state.playing?'SCAN '+channel+'/05':acquired?'LOCK '+channel:
    origin&&(focus||voice?.gate)?'SEEK '+api.noteName(midi):'RX '+api.noteName(midi);
   const markers=points.map(p=>receiverPoint(p.x,p.y,l)),reticles=[];
   for(const q of contacts.values())if(q.lock<1||q.midi!==pitches[q.station]){
    reticles.push({...receiverPoint(q.x,q.y,l),source:q});
   }
   if(!focus&&!acquired&&scan<0){
    const rp=receiverPoint(reticle.x,reticle.y,l);
    if(origin&&voice.gate)reticles.push({...rp,source:origin});
    else if(!markers.some(p=>Math.hypot(rp.x-p.x,rp.y-p.y)<17*v.markScale))reticles.push({...rp,idle:true});
   }
   const readout=receiverReadout(l,v,markers,reticles);
   for(let i=0;i<markers.length;i++){
    const p=markers[i];
    marker(v,p.x,p.y,strengths[i],locked[i]);
    const halfHeight=11.5*v.readoutScale*.5,offset=14*v.markScale+halfHeight;
    const labelY=p.y+offset+halfHeight<l.pitchRail.y-29?p.y+offset:p.y-offset;
    text(v,api.noteName(pitches[i]),p.x,labelY,11.5,.82+strengths[i]*.18,'center');
   }
   for(const rp of reticles){
    if(rp.source)hairline(v,rp,rp.source,reduced);
    else{
     c.save();glow(v);c.fillStyle=ink(v,v.markContrast*.8);
     const r=5.2*v.markScale;
     c.fillRect(rp.x-r,rp.y-1,2*r,2);c.fillRect(rp.x-1,rp.y-r,2,2*r);c.restore();
    }
   }
   rails(v,l,snap,degree,stations,locked);
   text(v,frequencyText,readout.x,readout.y,12,1);text(v,receiverText,readout.x,readout.y+readout.gap,9,acquired?1:.8);
   const sounding=snap.voices.filter(v=>v.gate).length;
   const status=api.noteName(midi)+' · '+(acquired?'Lock '+channel+' · ':'')+sounding+(sounding===1?' voice':' voices');
   if(status!==lastStatus){api.setStatus(status);lastStatus=status;}
   for(const [id,q]of provenance)if(!contacts.has(q.id)&&!snap.voices.some(v=>v.id===id)&&!api.audio.sources?.has(id))provenance.delete(id);
  },
  onStep(step,when){
   const interval=Number(api.state.sound.scanRate)||2;if(step%interval)return;
   const index=scanCursor++%beacons.length,{degree,options,duration}=receiverScan(index,beacons,api.state);
   api.audio.pulse('receiver-scan-'+index,api.quantize(degree,-1),options,when,duration);
  },
  setPlaying(playing){if(playing&&!transportPlaying)scanCursor=0;transportPlaying=playing;},
  update(key,kind){
   if(kind==='performance'&&(key==='scale'||key==='root')){
    const previous=cursor;
    if(key==='scale')cursor=select(cursor);
    for(const q of contacts.values()){
     if(key==='scale')q.selection=q.selection===previous?cursor:select(q.selection);
     tune(q,false);
    }
   }else if(kind==='sound'&&['sideband','spread','air','drift','cutoff','expression'].includes(key)){
    for(const [id,q]of provenance)if(api.audio.sources?.has(id))api.noteUpdate(id,q.midi,receiverTone(api.state.sound,q.mapping,q.lock));
   }
  },
  cancel(){
   for(const id of contacts.keys())endContact(id,true);
   for(const id of provenance.keys())(api.noteCancel||api.noteOff)(id);
   provenance.clear();trails=[];
  },
  getData(){return{beacons:beacons.map(p=>({...p})),cursor:{x:cursor.x,y:cursor.y}};},
  setData(data){
   if(Array.isArray(data?.beacons))for(let i=0;i<5;i++){
    const p=data.beacons[i];if(Number.isFinite(p?.x)&&Number.isFinite(p?.y))beacons[i]={x:clamp(p.x),y:clamp(p.y)};
   }
   // Saved cursors contain coordinates only. Keep the displayed degree if
   // recovering a field selection from those coordinates would retune it.
   const {x,y}=Number.isFinite(data?.cursor?.x)&&Number.isFinite(data?.cursor?.y)
    ?{x:clamp(data.cursor.x),y:clamp(data.cursor.y)}:cursor;
   const field=select({x,y,kind:'field'});
   cursor=field.mapping.degree===receiverMapping(x,y,api.state.scale).degree?field:select({x,y,kind:'pitch'});
  },
  destroy(){destroyed=true;unbind();for(const id of provenance.keys())(api.noteCancel||api.noteOff)(id);contacts.clear();provenance.clear();renderer.dispose();surface.destroy();}
 };
}
