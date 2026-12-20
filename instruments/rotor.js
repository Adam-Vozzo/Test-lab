import {splitLayout} from '../instrument-layout.js';
import {TAU,clamp,rgba,seeded,createSurface,bindPointers,label,line} from './kit.js';
import {signalRenderProfile,renderPixelRatio,createFrameGate} from '../render-performance.js';
const range=(key,label,min,max,step,section,description,unit='')=>({key,label,min,max,step,section,description,unit});
export const definition={
 id:'rotor',name:'Rotor',commonSoundControls:false,keyboardNotes:true,
 theme:{bg:'#140b09',fg:'#f3e9d4',accent:'#ffc16b',muted:'#9c847b'},
 defaultSound:{waveform:'triangle',attack:.025,decay:.55,sustain:.48,release:1.8,cutoff:5800,resonance:.7,ratio:1.5,index:.45,detune:4,gain:.62,glide:.07,echo:.23,delayTime:.34,feedback:.27,gate:.8,scanRate:'2'},
 defaultAppearance:{amber:'#ffab25',rose:'#ff4eab',cyan:'#4ce9e3',meshFlow:.45,meshSpread:.75,meshBrightness:1,grain:.28,grainSize:1,rotation:.065,ringWidth:.17,ringDetail:.8,guideContrast:1,response:.7,readoutSize:1},
 soundControls:[
  {key:'waveform',label:'Carrier waveform',kind:'select',options:[['sine','Sine'],['triangle','Triangle'],['wavetable','Wavetable']],section:'Voice',description:'Base tone beneath the harmonic modulation.'},
  range('ratio','Harmonic ratio',.5,6,.25,'Voice','Frequency ratio of the sine modulator to the carrier.','×'),
  range('index','Harmonic depth',0,3,.01,'Voice','Amount of frequency modulation; also follows vertical motion on the spectrum disc.'),
  range('cutoff','Low-pass cutoff',180,14000,20,'Voice','Brightness of the output; also follows horizontal motion on the spectrum disc.','Hz'),
  range('resonance','Filter resonance',.1,6,.1,'Voice','Emphasis around the low-pass cutoff.','Q'),
  range('detune','Detune',0,18,.5,'Voice','Small carrier tuning offset.','ct'),
  range('attack','Attack',.005,.7,.005,'Envelope','Time for a touched sector to reach full level.','s'),
  range('release','Release',.1,4,.05,'Envelope','Time for a released note to fade.','s'),
  range('glide','Pitch glide',0,.3,.005,'Envelope','Retuning time while moving between sectors.','s'),
  range('echo','Delay level',0,.4,.01,'Space','Amount of the repeated signal.'),
  range('delayTime','Delay time',.08,.8,.01,'Space','Spacing between echoes.','s'),
  range('feedback','Delay feedback',0,.55,.01,'Space','Amount returned to the delay.'),
  range('gate','Sequence gate',.15,1.8,.05,'Sequence','Note length relative to the interval.','×'),
  {key:'scanRate',label:'Sequence interval',kind:'select',options:[['1','1/16'],['2','1/8'],['4','1/4']],section:'Sequence',description:'Clock interval for the sixteen memory cells.'}
 ],
 appearanceControls:[
  {key:'amber',label:'Amber field',kind:'color',section:'Gradient mesh',description:'Warm colour at the upper side of each disc.'},
  {key:'rose',label:'Rose field',kind:'color',section:'Gradient mesh',description:'Central pink colour of the moving mesh.'},
  {key:'cyan',label:'Cyan field',kind:'color',section:'Gradient mesh',description:'Cool colour at the lower side of each disc.'},
  range('meshFlow','Mesh movement',0,1,.01,'Gradient mesh','Speed of the smooth colour-field movement. Zero freezes the gradient.'),
  range('meshSpread','Colour mixing',.25,1.3,.05,'Gradient mesh','Width and overlap of the moving colour fields.'),
  range('meshBrightness','Mesh exposure',.3,1.2,.05,'Gradient mesh','Brightness of coloured surfaces. Technical outlines remain independent.','×'),
  range('grain','Surface grain',0,.65,.01,'Surface','Fine monochrome grain blended into the coloured discs using soft light.'),
  range('grainSize','Grain size',.5,2,.1,'Surface','Size of grain pixels, without changing the gradient.','×'),
  range('rotation','Sector rotation',0,.25,.005,'Motion','Slow rotation of the pitch sectors and technical guide arcs. Pitch sectors pause during direct contact.','rad/s'),
  range('response','Audio response',0,1,.05,'Motion','Measured output expands the inner spectrum and brightens contact arcs.'),
  range('ringWidth','Pitch ring width',.1,.25,.01,'Drafting','Radial thickness of the twelve coloured pitch sectors. The full pitch disc remains playable.'),
  range('ringDetail','Guide density',.25,1,.05,'Drafting','Number of calibration ticks and concentric guide marks.'),
  range('guideContrast','Guide contrast',.25,1,.05,'Drafting','Brightness of technical outlines and scales.'),
  range('readoutSize','Readout size',.8,1.3,.05,'Drafting','Size of note and parameter readouts.','×')
 ]
};
export function rotorLayout(width,height,appearance={}){
 const layout=splitLayout(width,height,appearance,{pad:8,gap:18,stackPortrait:true,portraitRatio:.9});
 const disc=r=>({x:r.x+r.w*.5,y:r.y+r.h*.5-12,r:Math.max(24,Math.min(r.w*.385,(r.h-90)*.395)),rect:r});
 return{...layout,pitch:disc(layout.left),spectrum:disc(layout.right)};
}
export function rotorCoordinates(x,y,disc,phase=0){const dx=x-disc.x,dy=y-disc.y,angle=(Math.atan2(dy,dx)+Math.PI/2-phase+TAU*8)%TAU;return{degree:Math.floor(angle/TAU*12),radius:Math.hypot(dx,dy)/disc.r,nx:clamp(dx/(disc.r*1.7)+.5),ny:clamp(dy/(disc.r*1.7)+.5)};}
export function rotorControl(x,y,layout,phase=0){
 const a=rotorCoordinates(x,y,layout.pitch,phase),b=rotorCoordinates(x,y,layout.spectrum);
 if(a.radius<=1){if(a.radius<.5)return{kind:'chord',...a};if(a.radius<.75)return{kind:'gate',...a};return{kind:'pitch',...a};}
 if(a.radius<=1.25)return{kind:'detune',...a};
 if(b.radius<=.62)return{kind:'spectrum',...b};
 if(b.radius<=1.01)return{kind:y<layout.spectrum.y?'ratio':'resonance',...b};
 if(b.radius<=1.25)return{kind:y<layout.spectrum.y?'echo':'release',...b};
 return null;
}
const original=[0,4,7,9,2,7,4,11,0,2,9,7,4,11,7,2];
const opening=[0,4,7,9,0,7,11,9,3,2,9,7,4,11,2,2];
const chords={sus:[3,4],tri:[2,4],'7th':[2,6]};
const chordAt=y=>y<-.12?'sus':y>.12?'7th':'tri';
const digits=n=>String(n).padStart(2,'0');
// Each scale describes both the printed arc and the travel from minimum to maximum.
const collars=[
 ['detune','pitch',1.10,-.15*TAU,.8*TAU,'amber',-1.17],
 ['gate','pitch',.63,.35*TAU,.8*TAU,'cyan',.63],
 ['echo','spectrum',1.10,.515*TAU,.47*TAU,'amber',-1.17],
 ['release','spectrum',1.10,.015*TAU,.47*TAU,'cyan',1.17],
 ['ratio','spectrum',.83,.515*TAU,.47*TAU,'amber',-.93],
 ['resonance','spectrum',.83,.015*TAU,.47*TAU,'cyan',.93]
].map(([key,side,r,start,span,colour,y])=>({
 ...definition.soundControls.find(c=>c.key===key),side,r,start,span,colour,y
}));
const collarByKey=new Map(collars.map(scale=>[scale.key,scale]));
function collarText(key,value){
 if(key==='echo')return Math.round(value*100)+'%';
 if(key==='release')return value.toFixed(2)+'s';
 if(key==='detune')return value.toFixed(1)+'ct';
 if(key==='gate')return value.toFixed(2)+'×';
 return value.toFixed(key==='ratio'?2:1);
}
function twist(p,q,d,value){
 const {min,max,step,span}=q.scale,dx=p.x-d.x,dy=p.y-d.y;
 // Re-anchor after crossing the spindle. A radial move has no angular travel.
 const angle=Math.hypot(dx,dy)<d.r*.2?null:Math.atan2(dy,dx);
 const previous=q.angle;
 q.angle=angle;
 if(previous==null||angle==null)return value;
 const delta=Math.atan2(Math.sin(angle-previous),Math.cos(angle-previous));
 if(Math.abs(delta)<1e-6)return value;
 // Retain fractional travel between detents and discard overrun at the stops.
 q.value=clamp(q.value+delta/span*(max-min),min,max);
 return Number((min+Math.round((q.value-min)/step)*step).toFixed(3));
}

function soundCell(api,index,cell,when,period,length){
 const {degree,chord}=cell,sound=api.state.sound,id='rotor-seq-'+index;
 const duration=period*sound.gate;
 if(!chord){
  api.audio.pulse(id,api.quantize(degree),{...sound,velocity:index%4===0?.78:.6,pan:Math.sin(index*.8)*.35},when,duration);
  return;
 }
 // Sustain the stack through up to three empty cells. Two copies of its
 // highest note start apart, beat against one another, then come into tune.
 const [middle,top]=chords[chord],hold=duration*length;
 const voice={...sound,attack:Math.max(sound.attack,Math.min(.21,hold*.28)),release:sound.release*.56};
 api.audio.pulse(id,api.quantize(degree),{...voice,velocity:.72,pan:0},when,hold);
 api.audio.pulse(id+'-mid',api.quantize(degree+middle),{...voice,velocity:.4,pan:-.18},when,hold);
 const spread=7*Math.sqrt(sound.detune),resolve=when+Math.min(period*length,hold+voice.release*.3),pair=[];
 for(const side of [-1,1]){
  const wing=api.audio.pulse(id+(side<0?'-L':'-R'),api.quantize(degree+top),{
   ...voice,velocity:.37,pan:side*.72,index:sound.index*2.4
  },when,hold);
  const tuning=wing?.carrier?.detune;
  if(tuning){
   tuning.setValueAtTime(sound.detune+side*spread,when);
   tuning.linearRampToValueAtTime(sound.detune,resolve);
   pair.push(tuning);
  }
 }
 return {when,resolve,spread,chord,pair};
}
export function mount(host,api){
 const surface=createSurface(host,{label:'Rotor. Play the pitch sectors or chord core. Twist clockwise to increase a collar from its current setting. Left collars control gate and detune. Right collars control ratio, resonance, echo and release. The right core controls cutoff and harmonics. Tap a memory cell to mute. Hold a cell and touch a sector or chord to write, or drag the cell to a sector.'}),c=surface.ctx,profile=signalRenderProfile(),gate=createFrameGate(profile.mobile?60:90),mesh=document.createElement('canvas'),noise=document.createElement('canvas');
 mesh.width=mesh.height=320;const mc=mesh.getContext('2d');noise.width=noise.height=192;const nc=noise.getContext('2d'),pixels=nc.createImageData(192,192),random=seeded(7721);for(let i=0;i<pixels.data.length;i+=4){const v=Math.floor(random()*256);pixels.data.set([v,v,v,255],i);}nc.putImageData(pixels,0,0);
 surface.resize=()=>{const r=surface.canvas.getBoundingClientRect(),w=Math.max(1,r.width),h=Math.max(1,r.height),d=renderPixelRatio(w,h,devicePixelRatio||1,{maxDpr:1.5,maxPixels:profile.mobile?950000:1700000});if(surface.canvas.width!==Math.round(w*d)||surface.canvas.height!==Math.round(h*d)){surface.canvas.width=Math.round(w*d);surface.canvas.height=Math.round(h*d);c.setTransform(d,0,0,d,0,0);}Object.assign(surface,{width:w,height:h,dpr:d});return surface;};surface.resize();
 const contacts=new Map(),queue=[];
 const cells=opening.map((degree,i)=>({degree,chord:({0:'sus',4:'tri',8:'7th'})[i]||null}));
 const muted=cells.map((_,i)=>![0,4,6,7,8,12,14].includes(i));
 let phase=0,meshPhase=0,time=0,lastTime=0,lastMesh=-1,meshKey='',destroyed=false,sequenceCursor=0,selected=0,lastNote=api.quantize(0),lastStatus='',playing=false,level=0,lastControl='',lastControlTime=-9;
 let armed=null,cursor=-1,stack=null;
 const look=()=>({...definition.defaultAppearance,...api.state.appearance});
 const geometry=()=>rotorLayout(surface.width,surface.height,look());
 function strip(r){return{x:r.x+8,y:r.y+r.h-31,w:r.w-16,h:27};}
 function play(p,q,first){const l=geometry();let midi=q.midi??lastNote;
  if(q.kind==='pitch'||q.kind==='chord'){
   if(q.kind==='pitch')selected=rotorCoordinates(p.x,p.y,l.pitch,phase).degree;
   q.degree=selected;
   q.chord=q.kind==='chord'?chordAt((p.y-l.pitch.y)/l.pitch.r):null;
   if(armed?.writer===p.id)armed.preview={degree:q.degree,chord:q.chord};
   midi=api.quantize(q.degree);
  }
  else if(q.kind==='spectrum'){const n=rotorCoordinates(p.x,p.y,l.spectrum);api.setSound({cutoff:180*Math.pow(14000/180,n.nx),index:(1-n.ny)*3});q.nx=n.nx;q.ny=n.ny;}
  else if(q.kind==='feedback'){api.setSound({feedback:clamp(1-p.y/surface.height)*.55});lastControl='FEEDBACK '+api.state.sound.feedback.toFixed(2);lastControlTime=time;}
  else {
   const value=api.state.sound[q.kind];
   if(first)q.value=value;
   const next=twist(p,q,l[q.scale.side],value);
   if(next!==value)api.setSound({[q.kind]:next});
   lastControl=q.kind.toUpperCase()+' '+collarText(q.kind,next);lastControlTime=time;
  }
  lastNote=midi;q.midi=midi;const fn=first?api.noteOn:api.noteUpdate;
  fn('rotor-'+p.id,midi,{velocity:q.kind==='pitch'?.66+.2*clamp(p.pressure):.48,pan:q.kind==='pitch'?-.2:.2});
  if(q.chord){const [a,b]=chords[q.chord];fn('rotor-'+p.id+'-a',api.quantize(q.degree+a),{velocity:.33,pan:-.45});fn('rotor-'+p.id+'-b',api.quantize(q.degree+b),{velocity:.3,pan:.45});}
 }
 function release(id,cancel=false){
  if(armed&&(id===armed.id||id===armed.writer)){
   const {index,preview,moved,tap}=armed;
   if(!cancel){
    if(preview){cells[index]=preview;muted[index]=false;}
    else if(!moved&&tap)muted[index]=!muted[index];
    else cancel=true;
   }
   armed=null;
  }
  const q=contacts.get(id);
  if(!q)return;
  for(const suffix of q.chord?['','-a','-b']:[''])(cancel?(api.noteCancel||api.noteOff):api.noteOff)('rotor-'+id+suffix);
  contacts.delete(id);
 }
 // Dragging a cell into the ring is the one-pointer equivalent of a second
 // finger. Keep the audition transient until either finger releases normally.
 function dragCell(p){
  if(armed?.id!==p.id||(armed.writer!=null&&armed.writer!==p.id))return false;
  armed.tap=p.event.timeStamp-armed.start<500;
  if(Math.hypot(p.x-armed.x,p.y-armed.y)>9)armed.moved=true;
  if(!armed.moved)return true;
  const hit=rotorControl(p.x,p.y,geometry(),phase);
  if(hit?.kind==='pitch'){
   armed.writer=p.id;
   const first=!contacts.has(p.id);
   if(first)contacts.set(p.id,hit);
   play(p,contacts.get(p.id),first);
  }else{
   armed.preview=null;
   if(contacts.delete(p.id))(api.noteCancel||api.noteOff)('rotor-'+p.id);
  }
  return true;
 }
 const unbind=bindPointers(surface.canvas,{
  down(p){const l=geometry(),m=strip(l.left),b=strip(l.right);
   if(p.x>=m.x&&p.x<=m.x+m.w&&p.y>=m.y-4&&p.y<=m.y+m.h){
    if(armed)return false;
    armed={id:p.id,x:p.x,y:p.y,index:Math.min(15,Math.floor((p.x-m.x)/m.w*16)),start:p.event.timeStamp,mouse:p.event.pointerType==='mouse'};
    return;
   }
   if(p.x>=b.x&&p.x<=b.x+b.w&&p.y>=b.y-4&&p.y<=b.y+b.h){const i=Math.min(3,Math.floor((p.x-b.x)/b.w*4));if(i<3)api.setSound({waveform:['sine','triangle','wavetable'][i]});else api.setSound({scanRate:({'1':'2','2':'4','4':'1'})[api.state.sound.scanRate]||'2'});api.audio.pulse('rotor-command',lastNote,{...api.state.sound,velocity:.5},api.audio.snapshot().time,.16);api.save();return;}
   const hit=l.wide&&Math.abs(p.x-surface.width*.5)<17&&p.y>surface.height*.28&&p.y<surface.height*.74?{kind:'feedback'}:rotorControl(p.x,p.y,l,phase);
   if(!hit)return false;
   hit.scale=collarByKey.get(hit.kind);
   if(hit.scale&&[...contacts.values()].some(q=>q.kind===hit.kind))return false;
   if(armed&&armed.writer==null&&(hit.kind==='pitch'||hit.kind==='chord'))armed.writer=p.id;
   contacts.set(p.id,hit);play(p,hit,true);
  },
  move(p){if(dragCell(p))return;const q=contacts.get(p.id);if(q)play(p,q,false);},
  up(p){dragCell(p);release(p.id);api.save();},cancel(p){release(p.id,true);}
 });
 function gradient(v,t){const key=[v.amber,v.rose,v.cyan,v.meshSpread,v.meshBrightness].join('|');if(key===meshKey&&t-lastMesh<1/30)return;meshKey=key;lastMesh=t;
  const p=meshPhase;mc.globalCompositeOperation='source-over';mc.fillStyle='#231013';mc.fillRect(0,0,320,320);
  const base=mc.createLinearGradient(0,0,210,320);base.addColorStop(0,v.amber);base.addColorStop(.48,v.rose);base.addColorStop(1,v.cyan);mc.globalAlpha=clamp(v.meshBrightness);mc.fillStyle=base;mc.fillRect(0,0,320,320);
  const fields=[[v.amber,90+Math.sin(p)*85,45+Math.cos(p*.8)*42],[v.rose,220+Math.cos(p*.73)*65,150+Math.sin(p*.62)*100],[v.cyan,120+Math.sin(p*.87+2)*95,275+Math.cos(p*.66)*60]];
  for(const [col,x,y]of fields){const g=mc.createRadialGradient(x,y,0,x,y,155*v.meshSpread);g.addColorStop(0,rgba(col,.85));g.addColorStop(1,rgba(col,0));mc.fillStyle=g;mc.fillRect(0,0,320,320);}mc.globalAlpha=1;
 }
 function coloured(d,v,path){c.save();path();c.clip();c.drawImage(mesh,d.x-d.r,d.y-d.r,d.r*2,d.r*2);if(v.grain>0){c.globalCompositeOperation='soft-light';c.globalAlpha=v.grain;c.imageSmoothingEnabled=false;const size=192*v.grainSize;for(let y=d.y-d.r;y<d.y+d.r;y+=size)for(let x=d.x-d.r;x<d.x+d.r;x+=size)c.drawImage(noise,x,y,size,size);c.imageSmoothingEnabled=true;}c.restore();}
 function arc(d,r,start,end,ink,width=1){c.beginPath();c.arc(d.x,d.y,d.r*r,start,end);c.strokeStyle=ink;c.lineWidth=width;c.stroke();}
 function annulus(d,inner,outer,start,end){c.beginPath();c.arc(d.x,d.y,d.r*outer,start,end);c.arc(d.x,d.y,d.r*inner,end,start,true);c.closePath();}
 function drafting(d,v,spin,side){
  const ink=(a)=>rgba('#f1d9c4',Math.min(.95,a*1.35)*v.guideContrast),polar=(r,a)=>[d.x+Math.cos(a)*d.r*r,d.y+Math.sin(a)*d.r*r];
  // Thin concentric calibration tracks, offset breaks and nested circuit routes.
  for(const [r,width,alpha]of[[1.22,.7,.5],[1.19,.6,.3],[1.035,.8,.7],[.73,.5,.55],[.49,.6,.45]])arc(d,r,0,TAU,ink(alpha),width);
  for(let k=0;k<12;k++){
   const a=k*TAU/12+spin*.16,b=a+TAU/12;
   const pts=[polar(.74,a+.03),polar(.78,a+.06),polar(.94,a+.06),polar(.98,a+.10),polar(.98,b-.10),polar(.94,b-.06),polar(.78,b-.06),polar(.74,b-.03)];line(c,pts,ink(.26),.65);
   for(const r of[.78,.94]){const q=polar(r,a+.06);c.fillStyle=ink(.6);c.fillRect(q[0]-1,q[1]-1,2,2);}
  }
  for(let k=0;k<6;k++){const a=k*TAU/6+spin*.35;arc(d,.53,a+.02,a+.45,ink(.65),.6);}
  // Four machined cable ports with animated measured-output indication.
  for(let k=0;k<4;k++){const a=k*TAU/4+Math.PI/4,p=polar(1.215,a),q=polar(1.27,a);line(c,[p,q],ink(.6),.7);c.strokeStyle=ink(.65);c.lineWidth=.7;c.strokeRect(q[0]-4,q[1]-4,8,8);c.fillStyle=rgba(k%2?v.cyan:v.rose,.4+level*.6);c.fillRect(q[0]-1,q[1]-1,2,2);}
  // Asymmetric split housings, hatch blocks and bypass loops.
  for(const [a,b,r]of[[.12,.63,1.23],[1.56,2.15,1.23],[3.35,4.1,1.23],[4.76,5.17,1.23]]){arc(d,r,a,b,ink(.8),2.5);arc(d,r+.025,a+.07,b-.04,ink(.55),.6);}
  for(let j=0;j<15;j++){const a=2.1+j*.023;line(c,[polar(.48,a),polar(.5,a+.012)],ink(.72),.75);}
  for(const scale of collars){
   if(scale.side!==side)continue;
   const {key,r,start,span,min,max,y}=scale,colour=v[scale.colour],value=api.state.sound[key];
   const hot=[...contacts.values()].some(q=>q.kind===key);
   const at=start+span*clamp((value-min)/(max-min));
   const ticks=key==='ratio'?22:Math.round((span>Math.PI?24:12)*v.ringDetail)*4;
   arc(d,r,start,start+span,'#1e1110',hot?8:5);
   arc(d,r,start,start+span,ink(hot?.75:.3),hot?2:1);
   arc(d,r,start,at,rgba(colour,hot?1:.74),hot?4:2);
   for(let i=0;i<=ticks;i++){
    const a=start+span*i/ticks,major=i%(key==='ratio'?2:4)===0;
    line(c,[polar(r-.012,a),polar(r-(major?.055:.032),a)],ink(major?.75:.35),major?1:.7);
   }
   // A dark cut under the ivory index keeps both ends visible against the grain.
   const notch=[polar(r-.055,at),polar(r+.052,at)];
   line(c,notch,'#180d0a',hot?9:6);
   line(c,notch,hot?colour:'#fff4d6',hot?5:2.5);
   const [x1,y1]=polar(r+.052,at);
   c.fillStyle=colour;c.fillRect(x1-2.5,y1-2.5,5,5);
   const font=Math.max(8,Math.min(11,d.r*.057))*v.readoutSize;
   const text=key.toUpperCase(),w=text.length*font*.62+8,cy=d.y+y*d.r;
   c.fillStyle='#140b09';c.fillRect(d.x-w/2,cy-font*.58,w,font*1.16);
   label(c,text,d.x,cy,hot?'#fff9e7':colour,font,'center');
  }
 }
 function memoryRow(l,v,size){
  const m=strip(l.left),width=m.w/16;
  for(let i=0;i<16;i++){
   const x=m.x+i*width,write=armed?.index===i,cell=write&&armed.preview||cells[i];
   const rest=muted[i]&&!(write&&armed.preview),hot=cursor===i;
   c.fillStyle=write?v.cyan:rgba(v.rose,rest?.025:hot?.58:.15);
   c.fillRect(x+1.5,m.y+2,width-3,m.h-4);
   c.strokeStyle=rgba('#e7c4a2',hot?.88:rest?.24:.48);c.lineWidth=.8;
   c.strokeRect(x+1.5,m.y+2,width-3,m.h-4);
   if(hot){c.fillStyle='#ffe2ab';c.fillRect(x+1,m.y-2,width-2,2);}
   const ink=write?'#140b09':rest?'#b88e7d':'#fff0d9';
   label(c,rest?'·':digits(cell.degree+1),x+width*.5,m.y+m.h*.5,ink,Math.min(width*.6,Math.max(8.5,size*.94)),'center');
   if(cell.chord&&!rest){
    c.fillStyle=write?'#140b09':v.amber;
    for(let j=-1;j<2;j++)c.fillRect(x+width*.5+j*4-1,m.y+m.h-6,2,2);
   }
  }
 }
 function chordCore(d,v,snap){
  const age=stack?snap.time-stack.resolve:Infinity;
  const touched=[...contacts.values()].find(q=>q.chord);
  for(const [k,name]of ['SUS / 145','TRI / 135','7TH / 137'].entries()){
   const yy=d.y+(k-1)*Math.max(17,d.r*.175),w=Math.max(52,d.r*.42),h=Math.max(15,d.r*.14);
   const hot=(touched?.chord||(age<.1&&stack.chord))===name.slice(0,3).toLowerCase();
   c.strokeStyle=hot?v.amber:rgba('#f3d6bd',.55);c.lineWidth=hot?1.5:.75;
   c.beginPath();c.roundRect(d.x-w/2,yy-h/2,w,h,Math.min(6,d.r*.035));
   if(hot){c.fillStyle=rgba(v.amber,.21);c.fill();}
   c.stroke();
   if(d.r>105)for(const side of[-1,1]){
    c.strokeRect(d.x+side*d.r*.33-2,yy-2,4,4);
    line(c,[[d.x+side*w*.55,yy],[d.x+side*d.r*.30,yy]],rgba(v.cyan,.55),.7);
   }
   label(c,name,d.x,yy,hot?'#fff7e6':'#f2d7bc',Math.max(8,d.r*.046),'center');
  }
  if(age>.34){stack=null;return;}
  // Live sound edits can retune the pair during its glide. Read the actual
  // spacing when the audio engine exposes it, and step under reduced motion.
  const [low,high]=stack.pair;
  const cents=Number.isFinite(low?.value)&&Number.isFinite(high?.value)
   ?Math.abs(high.value-low.value)/2:stack.spread*clamp(-age/(stack.resolve-stack.when));
  const spread=.063*(api.reducedMotion?(age<0?stack.spread:0):cents);
  const centre=-Math.PI*.5;
  for(const sign of [-1,1]){
   const angle=centre+sign*spread,colour=sign<0?v.amber:v.cyan;
   arc(d,.462,Math.min(centre,angle),Math.max(centre,angle),rgba(colour,.74),2);
   line(c,[.423,.498].map(r=>[d.x+Math.cos(angle)*r*d.r,d.y+Math.sin(angle)*r*d.r]),spread<.01?'#fff8dc':colour,3);
  }
 }
 function draw(v,snap){const l=geometry(),d=l.pitch,s=l.spectrum,w=surface.width,h=surface.height;c.clearRect(0,0,w,h);c.fillStyle='#140b09';c.fillRect(0,0,w,h);
  const size=Math.max(8,Math.min(11,h*.017))*v.readoutSize;
  // Circuit substrate spans the two mechanisms instead of isolated empty discs.
  c.strokeStyle=rgba('#b79b83',.11);c.lineWidth=.6;for(let j=0;j<7;j++){const yy=h*(.34+j*.046);c.beginPath();c.moveTo(l.left.x+4,yy);c.lineTo(d.x-d.r*1.22,yy);c.moveTo(d.x+d.r*1.22,yy);c.lineTo((d.x+s.x)*.5-12,yy);c.lineTo((d.x+s.x)*.5+12,yy+12);c.lineTo(s.x-s.r*1.22,yy+12);c.moveTo(s.x+s.r*1.22,yy);c.lineTo(w-12,yy);c.stroke();}
  if(l.wide)for(let j=0;j<22;j++){const yy=44+j*(h-100)/22;label(c,j%3?'·':'+' ,w*.5,yy,rgba('#d6b09d',.3),7,'center');}
  let cue='TAP CELL TO MUTE · HOLD + SECTOR TO WRITE';
  if(armed){
   const target=armed.preview,action=armed.mouse?'DRAG TO SECTOR':'TOUCH SECTOR OR CHORD';
   cue='WRITE '+digits(armed.index+1)+' / '+(target?digits(target.degree+1)+' '+(target.chord||api.noteName(api.quantize(target.degree))).toUpperCase():action);
  }
  for(const [r,title,value,hint]of [
   [l.left,'PITCH / 12',api.noteName(lastNote),cue],
   [l.right,'FM / '+api.state.sound.ratio.toFixed(2)+' : 1',Math.round(api.state.sound.cutoff)+' HZ · I '+api.state.sound.index.toFixed(2),'TWIST COLLARS']
  ]){
   const font=Math.min(size,r.w/20);
   label(c,title,r.x+8,r.y+14,'#d4b7a3',font);label(c,value,r.x+r.w-8,r.y+14,'#f3e9d4',font,'right');
   const left=r.x+16+title.length*font*.61,right=r.x+r.w-16-value.length*font*.61;
   const hintSize=Math.min(size,(right-left)/(hint.length*.61));
   if(hintSize>=8)label(c,hint,(left+right)/2,r.y+14,armed&&r===l.left?v.cyan:'#e7be9b',hintSize,'center');
   line(c,[[r.x+8,r.y+27],[r.x+r.w-8,r.y+27]],'#503129',.7);
  }
  drafting(d,v,phase*.7,'pitch');const voices=snap.voices.filter(q=>q.level>.01);const active=new Set(voices.map(q=>q.midi));
  for(let k=0;k<12;k++){
   const start=-Math.PI/2+phase+k*TAU/12+.018,end=start+TAU/12-.036;
   const hot=active.has(api.quantize(k)),target=armed?.preview?.degree===k;
   coloured(d,v,()=>annulus(d,1-v.ringWidth,1,start,end));
   if(hot||target){
    annulus(d,1-v.ringWidth,1,start,end);c.fillStyle=rgba('#fff5ce',target?.7:.18+level*.25);c.fill();
    arc(d,1.015,start,end,target?v.cyan:'#fff4dd',target?4:2.4);
   }
   if(armed)arc(d,.779,start,end,target?'#fff4dd':rgba(v.cyan,.65),target?4:1.5);
   const angle=(start+end)/2,r=d.r*(1-v.ringWidth*.5);
   label(c,digits(k+1),d.x+Math.cos(angle)*r,d.y+Math.sin(angle)*r,'#29151b',Math.max(8,size),'center');
  }
  chordCore(d,v,snap);
  if(d.r>120){
   label(c,api.noteName(lastNote),d.x,d.y-d.r*.34,'#ffebcd',Math.max(14,d.r*.11)*v.readoutSize,'center');
   label(c,(440*Math.pow(2,(lastNote-69)/12)).toFixed(1)+' HZ',d.x,d.y+d.r*.34,'#c6a893',size*.9,'center');
  }
  // Real waveform occupies the core, while key geometry remains unmodulated.
  const wave=snap.waveform;if(wave?.length){c.beginPath();for(let i=0;i<72;i++){const xx=d.x-d.r*.36+i/71*d.r*.72,yy=d.y+d.r*.43+wave[Math.floor(i/71*(wave.length-1))]*d.r*.2*v.response;if(i)c.lineTo(xx,yy);else c.moveTo(xx,yy);}c.strokeStyle=rgba(v.cyan,.55);c.lineWidth=.8;c.stroke();}
  drafting(s,v,-phase*.8,'spectrum');for(let segment=0;segment<3;segment++){const a=segment*TAU/3-phase*.12;coloured(s,v,()=>annulus(s,.56,.76,a+.06,a+TAU/3-.10));arc(s,.765,a+.06,a+TAU/3-.10,rgba('#ffe3ce',.72),.75);}
  // Translucent colour windows behind the plotted response core.
  c.save();c.globalAlpha=.10;coloured(s,v,()=>{c.beginPath();c.arc(s.x,s.y,s.r*.48,0,TAU);});c.restore();
  c.fillStyle='rgba(20,11,9,.58)';c.beginPath();c.arc(s.x,s.y,s.r*.54,0,TAU);c.fill();
  for(let k=0;k<4;k++){
   const a=k*TAU/4-phase*.5;
   arc(s,.61,a+.08,a+1.02,rgba('#fff5de',v.guideContrast*.7),1);
  }
  for(let k=0;k<32;k++){
   const angle=k/32*TAU+phase*.3,power=snap.frequency?.[Math.min(255,k*5)]||0,r1=.71,r2=r1+.035+power*.09*v.response;
   line(c,[[s.x+Math.cos(angle)*s.r*r1,s.y+Math.sin(angle)*s.r*r1],[s.x+Math.cos(angle)*s.r*r2,s.y+Math.sin(angle)*s.r*r2]],rgba('#f3d4b8',.18+power*.45),.7);
  }
  const cx=clamp(Math.log(api.state.sound.cutoff/180)/Math.log(14000/180)),cy=1-api.state.sound.index/3,px=s.x+(cx-.5)*s.r*.68,py=s.y+(cy-.5)*s.r*.68;
  line(c,[[s.x-s.r*.42,s.y],[s.x+s.r*.42,s.y]],'#624548',.7);line(c,[[s.x,s.y-s.r*.42],[s.x,s.y+s.r*.42]],'#624548',.7);
  const bloom=1+level*v.response*.12;arc(s,.40*bloom,0,TAU,rgba(v.cyan,.4+level*.5),.8);
  for(let j=-3;j<=3;j++){const xx=s.x+j*s.r*.1;line(c,[[xx,s.y-s.r*.29],[xx,s.y+s.r*.29]],rgba('#d8b9a6',.13),.5);const yy=s.y+j*s.r*.1;line(c,[[s.x-s.r*.29,yy],[s.x+s.r*.29,yy]],rgba('#d8b9a6',.13),.5);}
  c.beginPath();for(let j=0;j<70;j++){const f=j/69,x=s.x-s.r*.36+f*s.r*.72,y=s.y+s.r*.09-Math.sin(f*Math.PI)*s.r*.17*(api.state.sound.index/3)-Math.exp(-Math.pow((f-cx)*9,2))*s.r*.1*api.state.sound.resonance;if(j)c.lineTo(x,y);else c.moveTo(x,y);}c.strokeStyle=rgba(v.cyan,.65);c.lineWidth=.8;c.stroke();
  for(let j=0;j<5;j++){const a=j*TAU/5-phase*.2;arc(s,.46,a,a+.19,rgba('#f1c8ad',.65),1.7);}
  c.strokeStyle='#fff0d9';c.lineWidth=1;c.strokeRect(px-5,py-5,10,10);line(c,[[px-9,py],[px+9,py]],'#fff0d9',.7);line(c,[[px,py-9],[px,py+9]],'#fff0d9',.7);
  memoryRow(l,v,size);
  const b=strip(l.right);for(let i=0;i<4;i++){const xx=b.x+i*b.w/4,ww=b.w/4,active=i<3&&api.state.sound.waveform===['sine','triangle','wavetable'][i];c.fillStyle=rgba(i%2?v.cyan:v.rose,active?.22:.04);c.fillRect(xx+3,b.y+2,ww-6,b.h-4);c.strokeStyle=rgba('#edd6c3',active?.8:.32);c.lineWidth=.65;c.strokeRect(xx+3,b.y+2,ww-6,b.h-4);label(c,['∿ SINE','△ TRI','≋ TABLE','CLOCK 1/'+(16/Number(api.state.sound.scanRate))][i],xx+ww*.5,b.y+b.h*.5,'#dcc6b6',Math.max(6.5,size*.75),'center');}
  if(l.wide){const x=w*.5,y=h*.49;for(let j=0;j<3;j++){const yy=y-25+j*8;line(c,[[d.x+d.r*.68,d.y+d.r*.2+j*4],[d.x+d.r*.78,d.y+d.r*.2+j*4],[d.x+d.r*1.12,yy],[x-11,yy]],rgba('#f1d6bc',.3),.7);line(c,[[x+11,yy],[s.x-s.r*1.12,yy],[s.x-s.r*.85,s.y-s.r*.2+j*4],[s.x-s.r*.71,s.y-s.r*.2+j*4]],rgba(v.cyan,.35),.7);} c.fillStyle='#231411';c.fillRect(x-11,y-32,22,64);c.strokeStyle=rgba('#d8c0ac',.65);c.lineWidth=.65;c.strokeRect(x-11,y-32,22,64);for(let j=0;j<9;j++){c.fillStyle=rgba(v.cyan,j/9<api.state.sound.feedback/.55?.8:.16);c.fillRect(x-5,y+23-j*6,10,2);}label(c,'FB',x,y-43,'#d5b39c',6.5,'center');}
  const keys=['gate','detune','ratio','resonance','echo','release'];
  for(let i=0;i<keys.length;i++){
   const box=i<2?l.left:l.right,n=i<2?2:4,k=i<2?i:i-2,x=box.x+(k+.5)*box.w/n,y=box.y+box.h-44;
   const key=keys[i],hot=[...contacts.values()].some(q=>q.kind===key);
   const caption=['GATE','DETUNE','RATIO','Q','ECHO','REL'][i]+' '+collarText(key,api.state.sound[key]);
   label(c,caption,x,y,hot?'#fff5ce':'#e3b69e',Math.min(box.w/n/(caption.length*.68),Math.max(8.5,size*(hot?1.15:.9))),'center');
  }
  const turning=[...contacts.values()].some(q=>q.scale||q.kind==='feedback');
  const readout=turning||time-lastControlTime<1.4?lastControl:'X CUTOFF · Y FM';
  const font=Math.min(s.r*1.12/readout.length,Math.max(8,size*(turning?1.3:.95)));
  const y=s.y+(py>s.y+s.r*.055?-.235:.235)*s.r;
  const backing=font*(readout.length*.62+1);
  c.fillStyle=rgba('#140b09',turning?1:.82);c.fillRect(s.x-backing/2,y-font*.72,backing,font*1.44);
  label(c,readout,s.x,y,turning?'#fff5ce':'#f0ccbb',font,'center');
 }
 return{
  frame(t,dt){
   if(destroyed||!gate.due(t*1000))return;
   dt=Math.min(.1,lastTime?t-lastTime:dt);time=t;lastTime=t;surface.resize();
   const v=look(),snap=api.audio.snapshot();
   if(!api.reducedMotion){
    meshPhase+=dt*v.meshFlow*.18;
    if(!armed&&![...contacts.values()].some(q=>q.kind==='pitch'||q.kind==='chord'))phase=(phase+dt*v.rotation)%TAU;
   }
   // Never show a look-ahead event early. The head advances even across rests.
   while(queue.length&&queue[0].when<=snap.time){
    const event=queue.shift();cursor=event.index;
    if(event.stack)stack=event.stack;
   }
   const target=clamp(snap.rms*9);level+=(target-level)*(1-Math.exp(-dt*12));
   const audible=snap.voices.filter(q=>q.level>.005).sort((a,b)=>b.started-a.started)[0];
   if(audible)lastNote=audible.midi;
   gradient(v,t);draw(v,snap);
   const status=api.noteName(lastNote);if(status!==lastStatus){api.setStatus(status);lastStatus=status;}
  },
  onStep(step,when){
   const interval=Number(api.state.sound.scanRate)||2;
   if(step%interval)return;
   const index=sequenceCursor++%16,event={when,index};
   if(!muted[index]){
    let length=1;
    while(length<4&&muted[(index+length)%16])length++;
    event.stack=soundCell(api,index,cells[index],when,60/api.state.bpm/4*interval,length);
   }
   queue.push(event);
   if(queue.length>16)queue.shift();
  },
  setPlaying(value){
   if(value&&!playing)sequenceCursor=0;
   if(!value){queue.length=0;cursor=-1;stack=null;}
   playing=Boolean(value);
  },
  getData(){return{phase,meshPhase,muted:[...muted],cells:cells.map(cell=>({...cell}))};},
  setData(data){
   if(Number.isFinite(data?.meshPhase))meshPhase=data.meshPhase%TAU;
   if(Number.isFinite(data?.phase))phase=((data.phase%TAU)+TAU)%TAU;
   // Old saves only had a mute mask over the fixed sixteen-note study.
   if(!Array.isArray(data?.muted)&&!Array.isArray(data?.cells))return;
   for(let i=0;i<16;i++){
    muted[i]=Boolean(data.muted?.[i]);
    const cell=data.cells?.[i],degree=cell?.degree;
    cells[i]={
     degree:Number.isInteger(degree)&&degree>=0&&degree<12?degree:original[i],
     chord:typeof cell?.chord==='string'&&Object.hasOwn(chords,cell.chord)?cell.chord:null
    };
   }
  },
  cancel(){armed=null;for(const id of [...contacts.keys()])release(id,true);},
  destroy(){destroyed=true;unbind();for(const id of [...contacts.keys()])release(id,true);surface.destroy();mesh.width=mesh.height=noise.width=noise.height=0;}
 };
}
