import * as THREE from '../vendor/three.module.min.js';
import {createSurface,bindPointers,clamp,TAU,rgba} from './kit.js';
import {BlobVolume} from './blob-volume.js';
import {splitLayout} from '../instrument-layout.js';
const range=(key,label,min,max,step,section,description,unit='')=>({key,label,min,max,step,section,description,unit});
export const definition={id:'waveform',name:'Machine / Man',batch:2,theme:{bg:'#eee8dd',fg:'#454941',accent:'#c76b5e',muted:'#827d70'},defaultSound:{waveform:'triangle',attack:.024,decay:.16,sustain:.47,release:.48,cutoff:4100,resonance:1.25,crush:.32,detune:5,index:.72,gate:.68,travelBeats:3},defaultAppearance:{pointPitch:4,pointSize:1.15,blobSize:1,flowBend:.6,bodyMotion:.6,bodyGloss:.6,fieldDepth:.7,paperGrain:.16,coral:'#b95d52'},soundControls:[range('travelBeats','Transfer duration',1,8,.25,'Transfer','Full flight in beats. Cards cross halfway through. Touch timing depends on distance.','beats'),range('crush','Sample quantization',0,1,.01,'Machine','Oscillator quantization applied when a body reaches the sampled zone.'),range('index','Shape modulation',0,5,.01,'Machine','FM depth applied to arriving notes.'),range('gate','Step gate',.1,1,.01,'Sequence','Sounding duration of sequence arrivals.')],appearanceControls:[range('pointPitch','Matrix spacing',2.5,8,.25,'Machine field','Distance between cells in the sampled field.','px'),range('pointSize','Matrix dot size',.5,2.5,.05,'Machine field','Set dot radius and how long the attack holds each sample.','px'),range('fieldDepth','Matrix depth',0,1,.01,'Machine field','Perspective curvature and brightness of the sampled grid.'),range('blobSize','Emitted body size',.6,1.5,.01,'Continuous field','Scale of the smooth bodies and their sampled arrivals.'),range('flowBend','Transfer curvature',0,1,.01,'Transfer','Curvature across the path to the sampled field.'),range('bodyMotion','Body deformation',0,1,.01,'Continuous field','Independent organic motion of each emitted body.'),range('bodyGloss','Body gloss',0,1,.01,'Continuous field','Roughness of the cream, gold, and cyan bodies.'),range('paperGrain','Paper grain',0,.5,.01,'Sequence paper','Fine stippling of the ivory sequence drawing.'),{key:'coral',label:'Sequence ink',kind:'color',section:'Sequence paper',description:'Color of the engraved step headers and pitch drawing.'}]};
const carriers=['sine','triangle','sawtooth','square'];
export function waveformCarrier(base,offset=0){
 return carriers[(Math.max(0,carriers.indexOf(base))+offset)%4];
}
// A low call followed by a higher, syncopated answer. Only fresh scores use it.
const melody=[0,2,4,4,0,7,6,2,3,5,8,7,4,2,0,3];
const makeSteps=()=>melody.map((note,i)=>({
 note,active:![3,5,7,10,13,15].includes(i),shape:[0,1,2,3,0,2,3,1,0,1,2,3,1,2,0,3][i]
}));
const txt=(c,s,x,y,color,size=10,align='left')=>{c.fillStyle=color;c.font=`${size}px ui-monospace,SFMono-Regular,Menlo,monospace`;c.textAlign=align;c.fillText(s,x,y);};
const inside=(p,r)=>p.x>=r.x&&p.x<=r.x+r.w&&p.y>=r.y&&p.y<=r.y+r.h;

function carrierSample(wave,phase){
 const u=phase%1;
 if(wave==='triangle')return 1-4*Math.abs(u-.5);
 if(wave==='sawtooth')return 2*u-1;
 if(wave==='square')return u<.5?1:-1;
 return Math.sin(u*TAU);
}

// Larger printed dots hold each sample longer. The short, pitched impression
// is already gone by the time a slower envelope reaches its sustained tone.
function impression(audio,midi,options,dot,when,done){
 const ctx=audio.context;
 if(!ctx?.createBufferSource||!audio.output)return;
 const amount=clamp((dot-.5)/2),rate=ctx.sampleRate,length=Math.ceil(rate*(.035+.025*amount));
 const buffer=ctx.createBuffer(1,length,rate),samples=buffer.getChannelData(0);
 const hz=440*2**((midi-69+options.detune/100)/12);
 const hold=Math.max(1,Math.round(rate*(.000075+.00022*amount+.0001*options.crush)));
 const levels=2**Math.round(5-3*options.crush-amount);
 const gain=options.gain*(.098+.075*amount);
 let value=0;
 for(let i=0;i<length;i++){
  const t=i/rate,u=i/(length-1);
  if(i%hold===0){
   const phase=hz*t*(2.7-.7*u);
   const v=.68*carrierSample(options.waveform,phase)+.32*Math.sin(phase*TAU*2);
   value=Math.round(v*levels)/levels;
  }
  samples[i]=gain*value*Math.min(1,t/.0016)*(1-u)**2;
 }
 const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter();
 source.buffer=buffer;
 filter.frequency.value=Math.min(options.cutoff,5000);
 source.connect(filter);filter.connect(audio.output);
 source.onended=()=>{source.disconnect();filter.disconnect();done();};
 source.start(when);
 return source;
}

export function waveformTransfer(progress,start,end,bend=0,wide=true,split=.5){
 const u=clamp(progress),s=u*u*(3-2*u),arc=Math.sin(u*Math.PI)*bend;
 // Speed up the longer leg of a sequenced path. Its centre crosses the edge
 // halfway through the transfer, even after rotation or an asymmetric split.
 const f=s*split/(s*split+(1-s)*(1-split));
 return{x:start.x+(end.x-start.x)*f+(wide?0:arc),y:start.y+(end.y-start.y)*f+(wide?arc:0)};
}

export function mount(host,api){
 const surface=createSurface(host,{label:'Touch the continuous field to send sound across the sampling edge. Drag across the sampled field for quantization. Swipe a card sideways for waveform, vertically for pitch, or tap to toggle.'}),c=surface.ctx,contacts=new Map(),latched=new Map();
 surface.canvas.style.cssText+='position:relative;z-index:2;';
 let steps=makeSteps(),blobs=[],serial=0,disposed=false,gestureEpoch=0,arrivals=0,activeStep=-1,stepClock=[],arrivalLayout='';
 const prints=new Set();
 const app=()=>({...definition.defaultAppearance,...api.state.appearance});
 function layout(){
  const l=splitLayout(surface.width,surface.height,api.state.appearance,{pad:5,gap:14,stackPortrait:true,portraitRatio:1});
  // In portrait the paper faces out, leaving one uninterrupted vertical flight.
  for(const r of [l.left,l.right]){
   const upper=!l.wide&&r===l.left,lower=!l.wide&&r===l.right;
   r.headerY=upper?r.y+r.h*.41:lower?r.y+r.h*.59-21:r.y;
   r.field={x:r.x+1,y:lower?r.y+1:r.headerY+23,w:r.w-2,h:r.h*.59-24};
   r.paper={x:r.x+1,y:upper?r.y+2:r.y+r.h*.61,w:r.w-2,h:r.h*.39-2};
   r.upper=upper;
  }
  return l;
 }
 const field=r=>r.field,paper=r=>r.paper;
 const specs=[[['cutoff','CUT',180,15000,true],['resonance','RES',.1,9],['crush','CRUSH',0,1],['index','FM',0,5]],[['detune','DETUNE',-40,40],['attack','ATT',.005,1.5,true],['release','REL',.04,4,true],['travelBeats','TRANSIT',1,8]]];
 function dials(r,side){
  const b=field(r),radius=clamp(Math.min(b.h*.083,b.w*.075),9,23);
  const width=Math.min(.94*b.w,4*(radius*3+16)),x=b.x+(b.w-width)*(side?.93:.07);
  return specs[side].map(([key,name,min,max,log],i)=>({
   key,name,min,max,log,x:x+width*(i+.5)/4,y:r.upper?b.y+radius+10:b.y+b.h-radius-(radius>15?29:20),r:radius
  }));
 }
 function options(b){
  const s=api.state.sound,waveform=waveformCarrier(s.waveform,b.shape);
  // Leave room between arrivals and balance the louder rectangular carrier.
  const strength=b.origin==='sequence'?(b.step%4===0?1.08:b.step%2?.78:.92):1;
  const balance=waveform==='square'?.68:waveform==='sawtooth'?.9:1;
  return {...s,waveform,gain:(.6+b.velocity*.26)*strength*balance,pan:-.24};
 }
 function retune(key){
  for(const[id,b]of latched)if(api.noteUpdate(id,api.quantize(b.note),options(b))===false)latched.delete(id);
  // The host applies a new base oscillator to every scheduled voice.
  // Reapply the individual offsets for cards still waiting at the edge.
  if(key==='waveform'){
   const now=api.audio.now??api.audio.snapshot().time;
   for(const b of blobs)if(b.queued&&!b.played&&b.entryAt>now){
    unschedule(b);strike(b,b.entryAt);
   }
  }
 }
 function emit(note,start,when,origin,contact,shape=0,step=-1){
  const b={id:'waveform-transfer-'+(++serial),note,start,born:when,arrival:when+60/api.state.bpm*(api.state.sound.travelBeats||3),
   origin,held:!!contact?.held,velocity:contact?.velocity||.65,shape,step,played:false,off:false,seed:serial*1.73};
  setEntry(b,layout());
  blobs.push(b);
  if(blobs.length>72){
   const oldest=blobs.shift();
   if(!oldest.played)unschedule(oldest);
   else if(!oldest.off&&!oldest.held)api.noteOff(oldest.id);
  }
  return b;
 }
 function send(p,q){
  const b=field(layout().right),u=clamp((p.x-b.x)/b.w),v=clamp((p.y-b.y)/b.h);
  if(q.last&&Math.hypot(p.x-q.last.x,p.y-q.last.y)<35)return;
  q.last={x:p.x,y:p.y};
  const note=clamp(Math.round((1-v)*14),0,14);
  q.velocity=clamp(p.pressure||.6,.2,1);
  const epoch=gestureEpoch,start=api.audio.start?.();
  const create=()=>{
   if(!disposed&&!q.cancelled&&epoch===gestureEpoch&&(q.held||performance.now()-(q.releasedAt??-Infinity)<150))
    q.blobs.push(emit(note,{u,v},api.audio.snapshot().time,'manual',q));
  };
  if(start&&typeof start.then==='function')start.then(ok=>{if(ok!==false)create();});
  else create();
 }
 function setEntry(b,l){
  const a=field(l.right),z=field(l.left),wide=l.wide;
  const start={x:a.x+b.start.u*a.w,y:a.y+b.start.v*a.h};
  const end={x:z.x+(.15+((b.note*7)%12)/17)*z.w,y:z.y+(.24+(14-b.note)/14*.35)*z.h};
  const split=wide?(start.x-z.x-z.w)/(start.x-end.x):(start.y-z.y-z.h)/(start.y-end.y);
  const bend=Math.sin(b.seed)*(wide?a.h:a.w)*.17*app().flowBend;
  b.route={start,end,wide,bend,width:Math.min(a.w,z.w),split:b.origin==='sequence'?split:.5,bounds:z};
  // Manual notes keep their distance-dependent delay. Invert smoothstep
  // on the travel axis (the bend is always perpendicular to this axis).
  const progress=b.origin==='sequence'?.5:.5-Math.sin(Math.asin(1-2*split)/3);
  b.entryAt=b.born+progress*(b.arrival-b.born);
  b.edge=point(b,b.entryAt);
 }
 function point(b,now){
  const {start,end,wide,bend,split,bounds}=b.route;
  const progress=clamp((now-b.born)/(b.arrival-b.born)),p=waveformTransfer(progress,start,end,bend,wide,split);
  if(wide)p.y=clamp(p.y,bounds.y,bounds.y+bounds.h);
  else p.x=clamp(p.x,bounds.x,bounds.x+bounds.w);
  p.r=clamp(b.route.width*.071,18,46)*app().blobSize*(.85+b.velocity*.3);
  return p;
 }
 // Only sequenced notes are scheduled in advance. CollectionAudio returns
 // the oscillators for a pulse, which can be stopped before their start time.
 function unschedule(b){
  if(b.queued&&!b.played){
   b.voice?.carrier?.stop();
   b.voice?.modulator?.stop();
  }
  if(b.print){b.print.stop();prints.delete(b.print);b.print=null;}
 }
 function strike(b,when){
  const patch=options(b),midi=api.quantize(b.note);
  b.carrier=patch.waveform;
  b.dot=app().pointSize;
  if(b.origin==='sequence'){
   b.voice=api.audio.pulse(b.id,midi,patch,when,60/api.state.bpm/4*(patch.gate||.7));
   b.queued=true;
   b.off=true;
   if(b.voice===null)return;
  }else{
   api.noteOn(b.id,midi,patch);
   latched.set(b.id,b);
   if(latched.size>64)latched.delete(latched.keys().next().value);
   b.releaseAt=b.held?Infinity:when+.16;
  }
  // The short print uses the shared output bus but no oscillator slot.
  // Bound overlapping prints as well, even for a dense multi-touch sweep.
  if(prints.size<(api.audio.maxVoices??16)){
   const source=impression(api.audio,midi,patch,b.dot,when,()=>{
    prints.delete(source);
    if(b.print===source)b.print=null;
   });
   if(source){prints.add(source);b.print=source;}
  }
 }
 function service(now=api.audio.now??api.audio.snapshot().time){
  if(disposed)return;
  const l=layout(),key=[surface.width,surface.height,l.left.w,l.left.h,l.right.w,l.right.h,app().flowBend].join();
  if(key!==arrivalLayout){
   arrivalLayout=key;
   for(const b of blobs)setEntry(b,l);
  }
  for(const b of blobs){
   if(b.cancelled)continue;
   if(b.origin==='sequence'&&!b.queued&&now+.075>=b.entryAt)strike(b,Math.max(b.entryAt,now));
   if(!b.played&&now>=b.entryAt){
    b.played=true;arrivals++;
    b.hitAt=now;b.voice=null;
    if(b.origin==='manual')strike(b,now);
   }
   if(b.played&&!b.off&&now>=b.releaseAt){api.noteOff(b.id);b.off=true;}
  }
  blobs=blobs.filter(b=>!b.cancelled&&(b.held||now<b.arrival+Math.max(1.2,api.state.sound.release+1)));
 }
 const timer=setInterval(service,20);timer.unref?.();
 function release(q,cancelled){
  q.cancelled=cancelled;q.held=false;q.releasedAt=performance.now();
  for(const b of q.blobs){
   b.held=false;
   if(cancelled){b.cancelled=true;unschedule(b);latched.delete(b.id);}
   if(b.played&&(!b.off||cancelled)){
    (cancelled?(api.noteCancel||api.noteOff):api.noteOff)(b.id);b.off=true;
   }
  }
 }
 const unbind=bindPointers(surface.canvas,{
  down(p){
   const l=layout();
   for(let side=0;side<2;side++){
    const r=side?l.right:l.left;
    for(const dial of dials(r,side))if(Math.hypot(p.x-dial.x,p.y-dial.y)<dial.r+9){
     const value=api.state.sound[dial.key]??dial.min;
     const ratio=dial.log?Math.log(value/dial.min)/Math.log(dial.max/dial.min):(value-dial.min)/(dial.max-dial.min);
     contacts.set(p.id,{type:'dial',dial,start:p,ratio});return;
    }
    const b=paper(r);
    if(inside(p,b)){
     const index=side*8+clamp(Math.floor((p.x-b.x)/b.w*8),0,7);
     contacts.set(p.id,{type:'step',index,start:p,original:{...steps[index]},width:b.w/8,height:b.h});return;
    }
   }
   if(inside(p,field(l.right))){
    const q={type:'emit',blobs:[],held:true,last:null};contacts.set(p.id,q);send(p,q);return;
   }
   if(inside(p,field(l.left))){
    contacts.set(p.id,{type:'quantize'});api.setSound({crush:clamp((p.x-l.left.x)/l.left.w)});retune();return;
   }
   return false;
  },
  move(p){
   const q=contacts.get(p.id);if(!q)return;
   if(q.type==='emit')send(p,q);
   else if(q.type==='quantize'){api.setSound({crush:clamp((p.x-layout().left.x)/layout().left.w)});retune();}
   else if(q.type==='dial'){
    const d=q.dial,u=clamp(q.ratio+(p.x-q.start.x)/160+(q.start.y-p.y)/130);
    const value=d.log?d.min*(d.max/d.min)**u:d.min+(d.max-d.min)*u;
    api.setSound({[d.key]:value});retune();
   }else{
    const dx=p.x-q.start.x,dy=q.start.y-p.y,step=steps[q.index];
    if(!q.axis&&Math.hypot(dx,dy)>5)q.axis=Math.abs(dx)>Math.abs(dy)?'shape':'note';
    if(q.axis==='shape'){
     const shift=Math.round(dx/clamp(q.width*.62,24,42));
     step.shape=((q.original.shape+shift)%4+4)%4;
    }else if(q.axis==='note'){
     step.note=clamp(Math.round(q.original.note+dy/Math.max(7,q.height*.055)),0,14);
     step.active=true;
    }
   }
  },
  up(p){
   const q=contacts.get(p.id);
   if(q?.type==='emit')release(q,false);
   if(q?.type==='step'&&!q.axis)steps[q.index].active=!steps[q.index].active;
   contacts.delete(p.id);api.save();
  },
  cancel(p){
   const q=contacts.get(p.id);
   if(q?.type==='emit')release(q,true);
   if(q?.type==='step')steps[q.index]=q.original;
   contacts.delete(p.id);
  }
 });
 let renderer=null,scene,camera,volume,postScene,postCamera,postMaterial,target,glW=0,glH=0;
 try{renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio||1,1.5));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;renderer.setClearColor('#07100f',1);renderer.domElement.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:1;';host.append(renderer.domElement);scene=new THREE.Scene();camera=new THREE.OrthographicCamera(-1,1,1,-1,.1,2000);camera.position.z=800;scene.add(new THREE.HemisphereLight('#fff8dd','#2e6b6c',1.5));const white=new THREE.DirectionalLight('#fffcea',2.4);white.position.set(-300,400,500);scene.add(white);const gold=new THREE.DirectionalLight('#d2bc49',1.4);gold.position.set(400,200,-200);scene.add(gold);const cyan=new THREE.DirectionalLight('#5dcdd3',1.5);cyan.position.set(-100,-400,250);scene.add(cyan);volume=new BlobVolume({resolution:52,connected:true,colour:'#e4dfb7'});scene.add(volume.mesh);target=new THREE.WebGLRenderTarget(1,1,{type:THREE.UnsignedByteType,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter});postScene=new THREE.Scene();postCamera=new THREE.OrthographicCamera(-1,1,1,-1,0,1);postMaterial=new THREE.ShaderMaterial({uniforms:{source:{value:target.texture},resolution:{value:new THREE.Vector2(1,1)},leftRect:{value:new THREE.Vector4()},pitch:{value:4},radius:{value:1.1}},vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:`uniform sampler2D source;uniform vec2 resolution;uniform vec4 leftRect;uniform float pitch;uniform float radius;varying vec2 vUv;void main(){vec4 color=texture2D(source,vUv);if(vUv.x>leftRect.x&&vUv.x<leftRect.x+leftRect.z&&vUv.y>leftRect.y&&vUv.y<leftRect.y+leftRect.w){vec2 pixel=vUv*resolution;vec2 center=(floor(pixel/pitch)+.5)*pitch;vec4 sampleColor=texture2D(source,center/resolution);float light=dot(sampleColor.rgb,vec3(.299,.587,.114));float r=radius*(.6+sqrt(clamp(light,0.,1.))*.75);float dotMask=1.-smoothstep(r-.35,r+.35,length(pixel-center));color=vec4(mix(vec3(.002,.005,.004),sampleColor.rgb,dotMask),1.);}gl_FragColor=color;
#include <tonemapping_fragment>
#include <colorspace_fragment>}`});postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2,2),postMaterial));}catch{renderer?.dispose();renderer?.domElement.remove();renderer=null;}
 function bodies(l,now){
  const right=field(l.right),a=app();
  const visible=blobs.filter(b=>!b.cancelled&&now>=b.born).map(b=>({b,p:point(b,now)}));
  if(!visible.length&&!api.state.playing)for(let i=0;i<3;i++)visible.push({
   b:{seed:i*2.7,velocity:.5},
   p:{x:right.x+right.w*(.24+i*.25),y:right.y+right.h*(.37+Math.sin(i*2)*.08),r:Math.min(right.w*.075,40)*a.blobSize},
   preview:true
  });
  for(const {b,p,preview} of visible){
   const age=preview||b.held?0:Math.max(0,now-b.entryAt);
   p.r*=Math.exp(-age/(api.state.sound.release+.35)*.5);
  }
  return visible.filter(({p})=>p.r>5);
 }
 function renderBodies(l,t,visible){
  const a=app();
  if(glW!==surface.width||glH!==surface.height){
   renderer.setSize(surface.width,surface.height,false);glW=surface.width;glH=surface.height;
   camera.left=-glW/2;camera.right=glW/2;camera.top=glH/2;camera.bottom=-glH/2;camera.updateProjectionMatrix();
   const ratio=renderer.getPixelRatio();
   target.setSize(Math.round(glW*ratio),Math.round(glH*ratio));
   postMaterial.uniforms.resolution.value.set(Math.round(glW*ratio),Math.round(glH*ratio));
  }
  const colors=['#eadca3','#e6ebdc','#8fc4c6','#d4d0a1'];
  const bodyPoints=visible.map(({b,p})=>({
   ...p,z:Math.sin(b.seed*.73+(api.reducedMotion?0:t)*.25)*p.r*.2,color:colors[Math.abs(Math.floor(b.seed))%colors.length]
  }));
  volume.update(bodyPoints,glW,glH,t,{motion:api.reducedMotion?0:a.bodyMotion,roughness:.7-a.bodyGloss*.5,connected:true});
  const left=field(l.left),ratio=renderer.getPixelRatio();
  postMaterial.uniforms.leftRect.value.set(left.x/glW,1-(left.y+left.h)/glH,left.w/glW,left.h/glH);
  postMaterial.uniforms.pitch.value=a.pointPitch*ratio;postMaterial.uniforms.radius.value=a.pointSize*ratio;
  renderer.setRenderTarget(target);renderer.render(scene,camera);renderer.setRenderTarget(null);renderer.render(postScene,postCamera);
 }
 function clip(b){c.beginPath();c.rect(b.x,b.y,b.w,b.h);c.clip();}
 function fallback(l,visible){
  const z=field(l.left),a=field(l.right),style=app();
  c.save();
  clip(l.wide?{...a,x:z.x+z.w,w:a.x+a.w-z.x-z.w}:{...a,y:z.y+z.h,h:a.y+a.h-z.y-z.h});
  c.lineCap='round';
  for(let i=1;i<visible.length;i++){
   const u=visible[i-1].p,v=visible[i].p,m=(u.x+v.x)/2;
   c.beginPath();c.moveTo(u.x,u.y);c.bezierCurveTo(m,u.y,m,v.y,v.x,v.y);
   c.lineWidth=Math.max(5,Math.min(u.r,v.r)*1.2);c.strokeStyle='#b8d1bb';c.stroke();
  }
  for(const {b,p} of visible){
   const gradient=c.createRadialGradient(p.x-p.r*.3,p.y-p.r*.3,0,p.x,p.y,p.r*1.35);
   gradient.addColorStop(0,'#fffbe0');gradient.addColorStop(.6,'#ccc396');gradient.addColorStop(1,'#62aeb4');
   c.fillStyle=gradient;c.beginPath();c.ellipse(p.x,p.y,p.r*1.25,p.r*.85,Math.sin(b.seed)*.1,0,TAU);c.fill();
  }
  c.restore();
  // Bound the CPU fallback to the dots under each arriving body.
  c.save();clip(z);
  const pitch=style.pointPitch;
  for(const {p} of visible){
   if(p.x-p.r*1.3>z.x+z.w||p.y-p.r>z.y+z.h)continue;
   const x0=Math.floor((p.x-p.r*1.3)/pitch)*pitch,y0=Math.floor((p.y-p.r)/pitch)*pitch;
   for(let y=y0;y<p.y+p.r;y+=pitch)for(let x=x0;x<p.x+p.r*1.3;x+=pitch){
    const d=((x-p.x)/(p.r*1.3))**2+((y-p.y)/p.r)**2;
    if(d>=1)continue;
    c.fillStyle=y<p.y?'#f7f4dc':'#84cabe';c.beginPath();c.arc(x,y,style.pointSize*(1.35-.8*d),0,TAU);c.fill();
   }
  }
  c.restore();
 }
 function grid(r,side,t,level){
  const b=field(r),a=app();
  if(renderer)c.clearRect(b.x,b.y,b.w,b.h);
  c.save();clip(b);
  if(side){
   // A ruled, continuous surface. Each engraved line swells in the light.
   const rows=26;c.lineCap='round';for(let j=0;j<rows;j++){let px=0,py=0;for(let i=0;i<=44;i++){const u=i/44,swell=Math.sin(u*5+j*.07+t*.12),x=b.x+u*b.w,y=b.y+b.h*(.06+j*.036)+swell*b.h*.05+Math.sin(u*11-j*.5+t*.2)*b.h*.008*a.flowBend,light=Math.max(0,Math.sin(u*4.2-j*.21-t*.22)),weight=.45+light*light*(1.9+level*2);if(i){c.strokeStyle=`rgba(${Math.round(150+light*90)},${Math.round(190+light*55)},${Math.round(172+light*50)},${.1+light*.5+(j%4?0:.08)})`;c.lineWidth=weight;c.beginPath();c.moveTo(px,py);c.lineTo(x,y);c.stroke();}px=x;py=y;}}
  }else{
   // A halftone screen: the same surface as the right, sampled into dots whose size is quantised to a few steps.
   const pitch=Math.max(5,a.pointPitch*1.6),steps=Math.round(2+(1-api.state.sound.crush)*5);for(const [tone,low,high]of[['#7fa394',.0,.5],['#f3efd6',.5,2]]){c.beginPath();for(let y=b.y+pitch*.5,row=0;y<b.y+b.h;y+=pitch,row++)for(let x=b.x+pitch*.5+(row%2?pitch*.5:0);x<b.x+b.w;x+=pitch){const u=(x-b.x)/b.w,v=(y-b.y)/b.h,form=.5+.5*Math.sin(u*5+v*9+Math.sin(v*4-t*.1)*1.4-t*.12),light=Math.max(0,Math.sin(u*4.2-v*5.5-t*.22)),raw=clamp(.1+form*.22*a.fieldDepth+light*light*(.5+level*.5)),q=Math.round(raw*steps)/steps;if(q<=low||q>high)continue;const rad=pitch*(.1+q*.36);c.moveTo(x+rad,y);c.arc(x,y,rad,0,TAU);}c.fillStyle=rgba(tone,tone==='#7fa394'?.43:.68);c.fill();}
  }
  const hood=c.createRadialGradient(b.x+b.w*.5,b.y+b.h*.5,Math.min(b.w,b.h)*.3,b.x+b.w*.5,b.y+b.h*.5,Math.hypot(b.w,b.h)*.6);
  hood.addColorStop(0,'rgba(0,0,0,0)');hood.addColorStop(1,'rgba(0,0,0,.68)');
  c.fillStyle=hood;c.fillRect(b.x,b.y,b.w,b.h);c.restore();
 }
 function drawDials(r,side){for(const d of dials(r,side)){const value=api.state.sound[d.key]??d.min,u=clamp(d.log?Math.log(value/d.min)/Math.log(d.max/d.min):(value-d.min)/(d.max-d.min));// Machined knob: recessed scale ring, knurled skirt, domed cap and a coral index line.
  const R=d.r+5,start=-Math.PI*1.25,angle=start+u*Math.PI*1.5;c.fillStyle='rgba(0,0,0,.55)';c.beginPath();c.arc(d.x+2,d.y+4,R+1,0,TAU);c.fill();
  const well=c.createRadialGradient(d.x,d.y,R*.6,d.x,d.y,R);well.addColorStop(0,'#020605');well.addColorStop(1,'#16241f');c.fillStyle=well;c.beginPath();c.arc(d.x,d.y,R,0,TAU);c.fill();c.strokeStyle='rgba(210,225,205,.35)';c.lineWidth=.7;c.stroke();
  for(let k=0;k<=18;k++){const ta=start+k/18*Math.PI*1.5,lit=k/18<=u;c.strokeStyle=lit?'#f0a091':'rgba(160,185,170,.4)';c.lineWidth=lit?1.4:.8;c.beginPath();c.moveTo(d.x+Math.cos(ta)*(R-1.5),d.y+Math.sin(ta)*(R-1.5));c.lineTo(d.x+Math.cos(ta)*(R-(k%3?3.5:5.5)),d.y+Math.sin(ta)*(R-(k%3?3.5:5.5)));c.stroke();}
  const skirt=d.r-1.5;for(let k=0;k<40;k++){const ka=k/40*TAU+angle;c.strokeStyle=k%2?'#0b1210':'#55665e';c.lineWidth=1.3;c.beginPath();c.moveTo(d.x+Math.cos(ka)*(skirt-2.4),d.y+Math.sin(ka)*(skirt-2.4));c.lineTo(d.x+Math.cos(ka)*skirt,d.y+Math.sin(ka)*skirt);c.stroke();}
  const cap=c.createRadialGradient(d.x-skirt*.35,d.y-skirt*.4,0,d.x,d.y,skirt);cap.addColorStop(0,'#4b5c55');cap.addColorStop(.55,'#1a2622');cap.addColorStop(1,'#070c0b');c.fillStyle=cap;c.beginPath();c.arc(d.x,d.y,skirt-2.4,0,TAU);c.fill();c.strokeStyle='rgba(255,255,255,.16)';c.lineWidth=.8;c.beginPath();c.arc(d.x,d.y,skirt-3,Math.PI*1.05,Math.PI*1.6);c.stroke();
  c.strokeStyle='#ff9f8f';c.lineWidth=1.8;c.lineCap='round';c.beginPath();c.moveTo(d.x+Math.cos(angle)*(skirt*.45),d.y+Math.sin(angle)*(skirt*.45));c.lineTo(d.x+Math.cos(angle)*(skirt-3),d.y+Math.sin(angle)*(skirt-3));c.stroke();c.lineCap='butt';
  const labelWidth=Math.min(r.w*.23,Math.max(36,d.r*2+4));
  c.fillStyle='rgba(4,14,12,.92)';
  c.fillRect(d.x-labelWidth/2,d.y+R+1,labelWidth,d.r>15?21:12);
  txt(c,d.name,d.x,d.y+R+10,'#e1e5cf',Math.max(7,d.r*.39),'center');
  if(d.r>15){
   const readout=d.key==='attack'&&value<1?`${Math.round(value*1000)}ms`:
    d.key==='cutoff'&&value>=1000?`${(value/1000).toFixed(1)}k`:String(Number(value.toFixed(2)));
   txt(c,readout,d.x,d.y+R+19,'#c8e0d2',8,'center');
  }
 }}
 function samplingEdge(l,visible,now){
  const z=field(l.left),a=field(l.right),look=app(),wide=l.wide,pitch=look.pointPitch;
  const length=wide?z.h:z.w;
  c.save();
  clip(wide?{...z,w:a.x+a.w-z.x}:{...z,h:a.y+a.h-z.y});
  for(const {b,p,preview} of visible){
   if(preview||b.played)continue;
   const manual=b.origin==='manual';
   c.fillStyle='#ff9b7a';c.strokeStyle='#34241e';c.lineWidth=1.3;
   c.beginPath();c.arc(p.x,p.y,manual?4.5:2.8,0,TAU);c.fill();c.stroke();
   if(manual){
    c.strokeStyle='#fff5d4';c.beginPath();c.arc(p.x,p.y,8,0,TAU);c.stroke();
   }
  }
  // Local x points back towards the emitter, y follows the sampling edge.
  if(wide)c.translate(z.x+z.w,z.y);
  else{c.translate(z.x,z.y+z.h);c.transform(0,1,1,0,0,0);}
  c.fillStyle='rgba(8,22,18,.65)';c.fillRect(-2,0,5,length);
  c.fillStyle='#f0957f';c.fillRect(-.7,0,1.4,length);
  for(let i=0;i*pitch<length;i++){
   c.fillStyle=i%5?'#849e8d':'#ffe3c4';c.fillRect(1,i*pitch,i%5?2:6,1);
  }
  for(const {b,preview} of visible){
   if(preview)continue;
   const age=b.played?now-b.hitAt:now-b.entryAt;
   if(age<-.16||age>.34)continue;
   const at=wide?b.edge.y-z.y:b.edge.x-z.x;
   const intensity=age<0?clamp(1+age/.16):1-age/.34;
   c.save();c.translate(0,at);
   c.fillStyle=rgba('#fffbd9',intensity);c.fillRect(-2,-11,5,22);
   if(b.played){
    const dot=b.dot,spread=api.reducedMotion?0:(1-intensity)*15;
    const halo=c.createRadialGradient(0,0,0,0,0,32+spread);
    halo.addColorStop(0,rgba('#ff8b66',.9*intensity));halo.addColorStop(1,'rgba(225,91,59,0)');
    c.fillStyle=halo;c.fillRect(-50,-50,100,100);
    c.globalAlpha=clamp(intensity*1.6);
    // A continuous trace meets its sampled copy at the exact crossing point.
    const span=clamp((wide?z.w:z.h)*.22,42,93),amp=span*.15;
    const offset=x=>carrierSample(b.carrier,2.125+1.5*x/span)*amp;
    c.beginPath();
    for(let x=0;x<=span*.64;x++)x?c.lineTo(x,offset(x)):c.moveTo(0,offset(0));
    c.lineWidth=3.4;c.strokeStyle='#5f3a34';c.stroke();
    c.lineWidth=1.6;c.strokeStyle='#ffead0';c.stroke();
    for(let x=0;x<span;x+=pitch){
     const y=offset(-x),r=Math.min(pitch*.48,dot*1.35+.35);
     c.fillStyle='#522823';c.beginPath();c.arc(-x-spread,y,r+1,0,TAU);c.fill();
     c.fillStyle=x% (pitch*4)<.01?'#fffbd9':'#ff916f';c.beginPath();c.arc(-x-spread,y,r,0,TAU);c.fill();
    }
   }
   c.restore();
  }
  c.restore();
 }
 function drawPaper(r,side,now){
  const b=paper(r),a=app(),cardW=b.w/8,baseline=b.y+b.h-16;
  c.save();clip(b);c.fillStyle='#eee5da';c.fillRect(b.x,b.y,b.w,b.h);
  c.strokeStyle=rgba(a.coral,.2);c.lineWidth=.6;
  for(let j=0;j<8;j++){c.beginPath();c.moveTo(b.x,b.y+j*b.h/8);c.lineTo(b.x+b.w,b.y+j*b.h/8);c.stroke();}
  for(let i=0;i<32;i++){c.beginPath();c.moveTo(b.x+i*b.w/32,b.y);c.lineTo(b.x+i*b.w/32,b.y+b.h);c.strokeStyle=rgba(a.coral,i%4?.06:.18);c.stroke();}
  if(a.paperGrain>0){
   c.fillStyle=rgba('#6c5541',a.paperGrain*.22);
   for(let j=0;j<800;j++){const x=b.x+((j*131.7)%b.w),y=b.y+((j*71.3)%b.h);c.fillRect(x,y,.65,.65);}
  }
  c.beginPath();
  for(let i=0;i<8;i++){
   const step=steps[side*8+i],x=b.x+(i+.5)*cardW,y=b.y+15+(1-step.note/14)*(b.h-20)*.2;
   i?c.lineTo(x,y):c.moveTo(x,y);c.lineTo(x+cardW*.5,y);
  }
  c.strokeStyle=rgba(a.coral,.55);c.lineWidth=1;c.stroke();
  for(let i=0;i<8;i++){
   const index=side*8+i,step=steps[index],x=b.x+i*cardW+2,w=cardW-4;
   const h=Math.min(b.h-31,Math.max(30,b.h*.23)+step.note/14*(b.h*.46)),y=baseline-h;
   const active=api.state.playing&&index===activeStep;
   const receiving=blobs.some(blob=>blob.step===index&&blob.played&&now-blob.hitAt<.18);
   const wave=waveformCarrier(api.state.sound.waveform,step.shape);
   c.fillStyle=active?'#fff7e9':step.active?'#f7eee3':'#e6ddd3';c.fillRect(x,y,w,h);
   c.strokeStyle=rgba(a.coral,step.active?.8:.35);c.lineWidth=active?1.8:1;c.strokeRect(x+.5,y+.5,w-1,h-1);
   const cap=Math.min(30,h*.53);
   const gradient=c.createLinearGradient(x,y,x,y+cap);gradient.addColorStop(0,a.coral);gradient.addColorStop(1,'#c97a69');
   c.fillStyle=!step.active?'#bba99e':receiving?'#1b4940':gradient;c.fillRect(x+1,y+1,w-2,cap);
   c.beginPath();
   for(let j=0;j<=64;j++){
    const u=j/64,phase=u*1.5+.125,px=x+4+u*(w-8),py=y+cap*.55-carrierSample(wave,phase)*cap*.25;
    j?c.lineTo(px,py):c.moveTo(px,py);
   }
   c.strokeStyle=receiving?'#ffb295':'#fff6e7';c.lineWidth=1.4;c.stroke();
   for(let line=1;line<7;line++){
    const yy=y+cap+line*(h-cap)/7;c.beginPath();c.moveTo(x+3,yy);c.lineTo(x+w-3,yy);
    c.strokeStyle=rgba(a.coral,.13);c.lineWidth=.55;c.stroke();
   }
   txt(c,api.noteName(api.quantize(step.note)),x+w*.5,Math.min(baseline-3,y+cap+13),step.active?'#823f36':'#85776c',clamp(w*.23,7,11),'center');
   if(active){c.fillStyle=a.coral;c.fillRect(x,b.y,w,13);}
   txt(c,String(index+1).padStart(2,'0'),x+w*.5,b.y+10,active?'#fff7e9':'#7d5f56',9,'center');
  }
  txt(c,b.w>240?'↔ WAVE    ↕ PITCH    TAP GATE':'↔ WAVE   ↕ PITCH',b.x+5,b.y+b.h-4,'#745044',9);
  c.restore();
 }
 function frame(t){
  surface.resize();
  const snap=api.audio.snapshot();
  service(snap.time);
  const l=layout(),visible=bodies(l,snap.time);
  activeStep=stepClock.findLast(q=>q.when<=snap.time)?.step??activeStep;
  if(renderer)renderBodies(l,t,visible);
  c.clearRect(0,0,surface.width,surface.height);
  if(!renderer){c.fillStyle='#060c0a';c.fillRect(0,0,surface.width,surface.height);}
  for(const [side,r] of [l.left,l.right].entries()){
   c.fillStyle='#09110f';c.fillRect(r.x,r.y,r.w,r.h);
   grid(r,side,api.reducedMotion?0:t,clamp(snap.rms*5));
   const b=field(r);
   c.strokeStyle='#9ba79a';c.lineWidth=.7;c.strokeRect(b.x-.5,b.y-.5,b.w+1,b.h+1);
  }
  if(!renderer)fallback(l,visible);
  samplingEdge(l,visible,snap.time);
  for(const [side,r] of [l.left,l.right].entries()){
   c.fillStyle='#18332c';c.fillRect(r.x,r.headerY,r.w,21);
   const title=side?'● CONTINUOUS / EMIT':'● SAMPLED / RECEIVE';
   const info=side?`${api.state.sound.travelBeats.toFixed(2).replace(/0$/,'')} BEAT TRANSFER`:`${Math.round(2+(1-api.state.sound.crush)*14)} BIT · ${arrivals} RX`;
   txt(c,r.w<230?(side?'● EMIT':'● RECEIVE'):title,r.x+8,r.headerY+14,'#d5e3c9',10);
   if(r.w>155)txt(c,info,r.x+r.w-8,r.headerY+14,'#b1cdbd',r.w<260?8:10,'right');
   if(r.w>=330){
    const cue=r.w>440?(side?'TOUCH TO SEND':'DRAG ↔ TO CRUSH'):(side?'TAP TO SEND':'DRAG ↔ CRUSH');
    txt(c,cue,r.x+r.w*.5,r.headerY+14,'#ffc3ac',10,'center');
   }
   drawDials(r,side);
   drawPaper(r,side,snap.time);
  }
 }
 function cancel(){
  gestureEpoch++;
  for(const q of contacts.values()){
   if(q.type==='emit')release(q,true);
   if(q.type==='step')steps[q.index]=q.original;
  }
  for(const b of blobs)if(!b.cancelled)unschedule(b);
  for(const source of prints)source.stop();
  prints.clear();
  for(const id of latched.keys())(api.noteCancel||api.noteOff)(id);
  contacts.clear();blobs=[];latched.clear();stepClock=[];activeStep=-1;
 }
 return{
  frame,
  // The host owns A–K timing, pitch, Hold and Arp. Match a medium-pressure
  // carrier without sending a second body or firing a sampling-edge attack.
  keyboardOptions(degree){return options({origin:'keyboard',note:degree,shape:0,velocity:.5});},
  onStep(step,when){
   stepClock.push({step,when});stepClock=stepClock.slice(-32);
   const s=steps[step%16];
   if(s.active)emit(s.note,{u:.52+(step%4)*.09,v:.23+(14-s.note)/14*.36},when,'sequence',null,s.shape,step%16);
  },
  setPlaying(playing){
   if(!playing){
    for(const b of blobs)if(b.origin==='sequence'&&!b.played)unschedule(b);
    blobs=blobs.filter(b=>b.origin!=='sequence');stepClock=[];activeStep=-1;
   }
  },
  update:retune,cancel,
  getData(){return{version:3,steps:steps.map(s=>({...s}))};},
  setData(data){if(Array.isArray(data?.steps)&&data.steps.length===16)steps=data.steps.map(s=>({note:Math.round(clamp(s.note,0,14)),active:s.active!==false,shape:Math.round(clamp(s.shape,0,3))}));},
  destroy(){
   disposed=true;cancel();clearInterval(timer);unbind();
   if(renderer){volume?.dispose();target?.dispose();postMaterial?.dispose();postScene?.traverse(o=>o.geometry?.dispose());renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove();}
   surface.destroy();
  }
 };
}
