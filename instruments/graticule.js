import * as THREE from '../vendor/three.module.min.js';
import {TAU,clamp,lerp,rgba,seeded,createSurface,bindPointers,label,line} from './kit.js';
import {splitLayout} from '../instrument-layout.js';
import {drawConsoleBack,drawConsoleFront,drawFader,drawRatioScale,drawStrike,placeStarLabels,ratioMarks,ratioX} from './graticule-console.js';
export const definition={
 id:'graticule',name:'Graticule / Lissajous',batch:2,theme:{bg:'#05070b',fg:'#eaf3f6',accent:'#ffb64d',muted:'#8799ac'},
 defaultSound:{waveform:'sawtooth',attack:.014,decay:.17,sustain:.55,release:.31,cutoff:2600,resonance:1.1,gain:.64,ratio:1.5,index:0,detune:0,glide:.022,echo:.13,pairMix:.7,lfoRate:.35,lfoDepth:0,sonarSteps:16},
 defaultAppearance:{guideOpacity:.55,ringCount:8,ringGradient:.65,sonarTrail:.75,starSize:2.4,starGlow:.85,fieldDensity:420,pingSize:1,labels:true,scopeSamples:1100,scopePointSize:2.2,scopeGridPitch:3,scopeCycles:2,scopeRotation:-.3,scopeTilt:.18,scopeDepth:.2,scopePhase:0,scopeScale:1,scopePersistence:.6,scopeLayers:4,scopeGlow:.7,scopeGrid:.18,polarColour:'#ffa73c',phaseColour:'#aacfff',background:'#05070b'},
 soundControls:[
  {key:'ratio',label:'B : A frequency ratio',min:.25,max:4,step:.001,unit:'×',section:'Oscillator pair',description:'Slide horizontally to tune B relative to A. Tap a marked ratio to centre its tuning.'},
  {key:'detune',label:'B fine tuning',min:-40,max:40,step:1,unit:'ct',section:'Oscillator pair',description:'Drag vertically to bend B. Centre the trace with drift depth at zero to lock a marked ratio.'},
  {key:'pairMix',label:'Oscillator B level',min:0,max:1,step:.05,section:'Oscillator pair',description:'Relative level of the second audible oscillator shown on the Y axis.'},
  {key:'lfoRate',label:'Pitch LFO rate',min:.03,max:5,step:.01,unit:'Hz',section:'Oscillator pair',description:'Rate of the slow pitch drift applied to B at sonar crossings and continuously for held contacts.'},
  {key:'lfoDepth',label:'Pitch LFO depth',min:0,max:1,step:.01,section:'Oscillator pair',description:'Depth of B’s pitch drift, up to one semitone.'},
  {key:'echo',label:'Echo send',min:0,max:.7,step:.01,section:'Oscillator pair',description:'Shared echo level for star-triggered oscillator pairs.'},
  {key:'sonarSteps',label:'Steps per scan',min:4,max:64,step:1,unit:'steps',section:'Sonar sequencer',description:'Number of sixteenth-note transport steps in one complete sonar revolution.'}
 ],
 appearanceControls:[
  {key:'ringCount',label:'Concentric rings',min:3,max:16,step:1,section:'Star map',description:'Number of concentric distance guides in the sonar map.'},
  {key:'ringGradient',label:'Inner ring gradients',min:0,max:1.5,step:.05,section:'Star map',description:'Strength of the warm inner gradients between radial rings.'},
  {key:'guideOpacity',label:'Map grid contrast',min:0,max:1,step:.01,section:'Star map',description:'Contrast of concentric rings, angular ticks and radial pitch guides.'},
  {key:'fieldDensity',label:'Background stars',min:80,max:1000,step:20,section:'Star map',description:'Density of faint contextual stars; sequence stars remain individually editable.'},
  {key:'starSize',label:'Sequence star size',min:1,max:5,step:.1,unit:'px',section:'Star map',description:'Size of the bright stars that emit notes when the sonar crosses them.'},
  {key:'starGlow',label:'Star emission',min:0,max:1.5,step:.05,section:'Star map',description:'Bounded local glow around sequence stars.'},
  {key:'sonarTrail',label:'Scan persistence',min:0,max:1,step:.05,section:'Star map',description:'Angular length and opacity of the fading sonar sweep.'},
  {key:'pingSize',label:'Ping radius',min:.3,max:2,step:.05,section:'Star map',description:'Expansion radius of the rings emitted when a star sounds.'},
  {key:'labels',label:'Star coordinates',kind:'toggle',section:'Star map',description:'Shows note names and angular coordinates beside sequence stars.'},
  {key:'scopeSamples',label:'Trace samples',min:250,max:1800,step:50,section:'Lissajous sampling',description:'Number of samples in the paired-oscillator trace.'},
  {key:'scopeCycles',label:'Displayed A cycles',min:1,max:8,step:.5,section:'Lissajous sampling',description:'Oscillator-A periods on screen. Marked ratios show at least one complete figure.'},
  {key:'scopeGridPitch',label:'Dot-grid spacing',min:1,max:8,step:.5,unit:'px',section:'Lissajous sampling',description:'Fixed screen-space grid onto which trace samples are placed.'},
  {key:'scopePointSize',label:'Dot size',min:.6,max:4,step:.1,unit:'px',section:'Lissajous sampling',description:'Size of individual square trace samples.'},
  {key:'scopeLayers',label:'Persistence planes',min:1,max:8,step:1,section:'Lissajous sampling',description:'Number of recent trace planes retained behind the current curve.'},
  {key:'scopePersistence',label:'History opacity',min:0,max:1,step:.05,section:'Lissajous sampling',description:'Visibility of older trace planes relative to the current white samples.'},
  {key:'scopeRotation',label:'Horizontal view angle',min:-1.5,max:1.5,step:.05,unit:'rad',section:'Lissajous view',description:'Horizontal rotation of the trace plane and its quadrature relief.'},
  {key:'scopeTilt',label:'Vertical view angle',min:-1.2,max:1.2,step:.05,unit:'rad',section:'Lissajous view',description:'Vertical viewing angle of the trace plane.'},
  {key:'scopeDepth',label:'Quadrature relief',min:0,max:1,step:.05,section:'Lissajous view',description:'Depth assigned to the quarter-cycle A signal; zero shows a conventional flat XY trace.'},
  {key:'scopePhase',label:'Display phase offset',min:-3.14,max:3.14,step:.05,unit:'rad',section:'Lissajous view',description:'Display-only phase offset of the Y channel, for inspecting the waveform relationship.'},
  {key:'scopeScale',label:'Trace scale',min:.3,max:1.8,step:.02,section:'Lissajous view',description:'Magnification of the trace. Only the actual plotting-frame edges clip the enlarged signal.'},
  {key:'scopeGlow',label:'Trace phosphor',min:0,max:1.5,step:.05,section:'Lissajous view',description:'Local light spread around sampled points.'},
  {key:'scopeGrid',label:'Scope graticule',min:0,max:.6,step:.01,section:'Lissajous view',description:'Contrast of the XY measurement grid.'},
  {key:'polarColour',label:'Sonar colour',kind:'color',section:'Palette',description:'Colour of sonar guides, gradients and note pings.'},
  {key:'phaseColour',label:'Trace colour',kind:'color',section:'Palette',description:'Blue-white colour of the oscillator relationship.'},
  {key:'background',label:'Instrument background',kind:'color',section:'Palette',description:'Background shared by the star map and scope.'}
 ]
};
const waveformTables=new Map();
function oscillatorPoint(theta,waveform){
  if(waveform==='sine')return{value:Math.sin(theta),slope:Math.cos(theta),maxSlope:1};
  if(!waveformTables.has(waveform)){
    const size=2048,values=new Float32Array(size+1),slopes=new Float32Array(size+1);let maxSlope=0;
    const harmonics=[];for(let n=1;n<=16;n++){
      let amplitude=waveform==='sawtooth'?2/Math.PI*(n%2?1:-1)/n:waveform==='square'?(n%2?4/Math.PI/n:0):(n%2?8/Math.PI**2*(n%4===1?1:-1)/(n*n):0);
      // A cosine taper models the finite bandwidth of the oscillator and
      // keeps discontinuities finite rather than inventing vertical spikes.
      amplitude*=.5+.5*Math.cos(n/17*Math.PI);harmonics.push([n,amplitude]);maxSlope+=Math.abs(n*amplitude);
    }
    for(let i=0;i<=size;i++){const a=i/size*TAU;for(const[n,amp]of harmonics){values[i]+=amp*Math.sin(n*a);slopes[i]+=n*amp*Math.cos(n*a);}}
    const peak=Math.max(1,...values.map(Math.abs));for(let i=0;i<=size;i++){values[i]/=peak;slopes[i]/=peak;}maxSlope/=peak;waveformTables.set(waveform,{values,slopes,maxSlope,size});
  }
  const table=waveformTables.get(waveform),f=((theta/TAU%1)+1)%1*table.size,i=Math.floor(f),q=f-i;return{value:lerp(table.values[i],table.values[i+1],q),slope:lerp(table.slopes[i],table.slopes[i+1],q),maxSlope:table.maxSlope};
}
export function sonarGeometry(r){const top=r.h<210?44:r.h<330?62:84,bottom=Math.max(top+24,r.h-(r.h<210?57:79)),h=bottom-top;return{x:r.x+r.w/2,y:r.y+top+h/2,r:Math.max(8,Math.min(r.w*.46,h*.47)),top:r.y+top,bottom:r.y+bottom};}
export const radarWaveZoom=wave=>({sine:.78,triangle:1.16,sawtooth:1.08,square:.9})[wave]||1;
export const starDraggedOutside=(x,y,g)=>Math.hypot(x-g.x,y-g.y)>g.r*1.07;
export function starsCrossed(stars,start,end){const result=[];if(end<=start)return result;for(const star of stars){if(star.enabled===false)continue;let angle=((star.angle%TAU)+TAU)%TAU;angle+=Math.floor(start/TAU)*TAU;if(angle<=start+1e-9)angle+=TAU;if(angle<=end+1e-9)result.push({star,fraction:(angle-start)/(end-start)});}return result.sort((a,b)=>a.fraction-b.fraction);}
export function starPitch(star){return{degree:Math.min(6,Math.floor((((star.angle%TAU)+TAU)%TAU)/TAU*7)),octave:clamp(Math.floor(clamp(star.radius)*3)-1,-1,1)};}
export function lissajousPoint(theta,ratio,phase=0,waveform='sine'){return{x:oscillatorPoint(theta,waveform).value,y:oscillatorPoint(theta*ratio+phase,waveform).value,z:oscillatorPoint(theta+Math.PI*.5,waveform).value};}

export function scopeGeometry(r){
 const {top,bottom}=sonarGeometry(r),h=bottom-top,inset=Math.max(9,Math.min(r.w,h)*.03);
 const glass={x:r.x+3+inset,y:top+inset,w:Math.max(1,r.w-6-inset*2),h:Math.max(1,h-inset*2)};
 const margin=Math.min(r.w*.22,inset+13),range=Math.max(1,glass.h/2-7);
 return {glass,left:r.x+margin,span:r.w-2*margin,rail:top-18,cy:(top+bottom)/2,range,dead:Math.min(9,range*.1)};
}
export function scopeTuning(g,x,y,origin=g.cy){
 // Short flat centre with a continuous approach on each side of a mark.
 const raw=.25+3.75*clamp((x-g.left)/g.span);
 const nearest=ratioMarks.reduce((a,b)=>Math.abs(raw-a.ratio)<Math.abs(raw-b.ratio)?a:b);
 const distance=Math.abs(x-ratioX(g,nearest.ratio)),limit=g.span/(nearest.ratio<=.5?30:15);
 const width=Math.min(12,limit*.65),shoulder=Math.min(width,limit-width);
 const ratio=lerp(raw,nearest.ratio,clamp(1-(distance-width)/shoulder));
 const dy=origin-y,cents=Math.round(40*clamp((Math.abs(dy)-g.dead)/(g.range-g.dead)));
 return {ratio:Math.round(ratio*1000)/1000,detune:cents?Math.sign(dy)*cents:0};
}
export function soundingRatio(sound,time){
 const cents=sound.detune+100*Math.sin(time*TAU*sound.lfoRate)*sound.lfoDepth;
 return sound.ratio*2**(cents/1200);
}
export function traceTuning(hz,base,actual){
 const mark=ratioMarks.find(m=>m.ratio===base);
 // At p:q the first coincident partials are p*A and q*B. The figure
 // repeats q times for each turn of B relative to its tuned frequency.
 const delta=hz*(actual-base),locked=Boolean(mark)&&Math.abs(delta)<1e-7;
 return {mark,locked,slip:locked?0:delta,beat:mark?Math.abs(delta)*mark.q:null};
}
export function traceStrike(ping,time,samples,reduced=false){
 if(!ping)return null;
 const age=time-ping.born;
 if(age<0||age>=.56)return null;
 const turn=(ping.angle/TAU+(reduced?0:age*.65))%1;
 return {sample:Math.round(turn*(samples-1)),energy:clamp((.56-age)/.32)};
}

// A low call and two octave answers. Fractional sixteenths keep the
// bearings (and therefore the pitches) independent of the scan length.
export function openingStars(){
 return [[.14,.45],[1.68,.79],[4.88,.53],[6.94,.77],[9.22,.24],[10.85,.61],[13.86,.44]]
  .map(([step,radius],i)=>({id:'star-'+i,angle:step/16*TAU,radius,enabled:true}));
}
export function sonarArticulation(star,bpm){
 const radius=clamp(star.radius);
 return {duration:60/bpm*lerp(.51,.16,radius),velocity:lerp(1,.74,radius)};
}
const WAVES=[['sawtooth','SAW'],['square','SQR'],['triangle','TRI'],['sine','SIN']];
const LEFT_CONTROLS=[['cutoff','CUT',80,16000,'Hz'],['resonance','RES',.1,10,'Q'],['attack','ATK',.005,2,'s'],['release','REL',.03,5,'s']];
const RIGHT_CONTROLS=[['detune','DET',-40,40,'ct'],['lfoRate','LFO',.03,5,'Hz'],['lfoDepth','DEP',0,1,'%'],['echo','ECHO',0,.7,'%']];

export function mount(host,api){
 const wrapper=document.createElement('div');wrapper.style.cssText='position:absolute;inset:0;overflow:hidden';host.append(wrapper);const base=document.createElement('canvas');base.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none';wrapper.append(base);const bg=base.getContext('2d');const surface=createSurface(wrapper,{label:'Sonar star sequencer and Lissajous oscillator pair. Tap empty map space to add a note star, drag stars to tune them or outside the radar to remove them, double tap to mute. Tap a marked ratio or slide across the scope. Drag up or down for fine tuning, return to the centre line to lock. Bottom bars scrub synthesis parameters.'});surface.canvas.style.cssText+='position:relative;z-index:2';const c=surface.ctx,random=seeded(317),field=Array.from({length:1000},()=>({r:Math.sqrt(random()),a:random()*TAU,s:random(),p:random()*TAU})),contacts=new Map(),heldPairs=new Map(),pending=[],pings=[];
 let stars=openingStars(),nextStar=stars.length,layout,scan=0,cursor=0,segments=[],lastNote=api.quantize(0),selectedStar=stars[0].id,lastTap=0,lastTapped='',lastW=0,lastH=0,renderer,scene,camera,points,geometry,material,positions,alphas,shades;
 let radarZoom=radarWaveZoom(api.state.sound.waveform),radarVelocity=0;
 const radar=r=>{const g=sonarGeometry(r);return{...g,r:g.r*.9*radarZoom};};
 const cancelNote=id=>(api.noteCancel||api.noteOff)(id);
 const panes=()=>layout=splitLayout(surface.width,surface.height,api.state.appearance,{pad:12,gap:16,stackPortrait:true,portraitRatio:.95});
 const midiFor=star=>{const p=starPitch(star);return api.quantize(p.degree,p.octave);};
 const ratioAt=time=>soundingRatio(api.state.sound,time);
 const pairOptions=side=>({...api.state.sound,index:0,detune:0,gain:api.state.sound.gain*(side?api.state.sound.pairMix:.8),pan:side?.28:-.28});
 const activePair=pair=>!pair.released||(pair.latched&&api.state.hold);
 function tunePair(id,midi,time){
  api.noteUpdate(id+'-A',midi,pairOptions(0));
  api.noteUpdate(id+'-B',midi+12*Math.log2(ratioAt(time)),pairOptions(1));
 }
 function startPair(id,midi){
  const now=api.audio.snapshot().time;
  api.noteOn(id+'-A',midi,pairOptions(0));
  api.noteOn(id+'-B',midi+12*Math.log2(ratioAt(now)),pairOptions(1));
  heldPairs.set(id,{midi,released:false,latched:false});lastNote=midi;
 }
 function endPair(id,cancelled=false){
  const release=cancelled?cancelNote:api.noteOff;
  release(id+'-A');release(id+'-B');
  const pair=heldPairs.get(id);
  if(pair){pair.released=true;pair.latched=!cancelled&&api.state.hold;}
  if(cancelled)heldPairs.delete(id);
 }
 function pulse(star,when){
  const midi=midiFor(star),{duration,velocity}=sonarArticulation(star,api.state.bpm);
  api.audio.pulse('sonar-'+star.id+'-A',midi,{...pairOptions(0),velocity},when,duration);
  api.audio.pulse('sonar-'+star.id+'-B',midi+12*Math.log2(ratioAt(when)),{...pairOptions(1),velocity},when,duration);
  pending.push({id:star.id,when,midi,angle:star.angle});
 }
 try{renderer=new THREE.WebGLRenderer({alpha:true,premultipliedAlpha:true,antialias:false,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));renderer.setClearColor(0,0);renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.domElement.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:1';wrapper.insertBefore(renderer.domElement,surface.canvas);scene=new THREE.Scene();camera=new THREE.OrthographicCamera(-1,1,1,-1,.1,2000);camera.position.z=700;const max=1800*8;positions=new Float32Array(max*3);alphas=new Float32Array(max);shades=new Float32Array(max);geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(positions,3).setUsage(THREE.DynamicDrawUsage));geometry.setAttribute('alpha',new THREE.BufferAttribute(alphas,1).setUsage(THREE.DynamicDrawUsage));geometry.setAttribute('shade',new THREE.BufferAttribute(shades,1).setUsage(THREE.DynamicDrawUsage));material=new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{colour:{value:new THREE.Color('#aacfff')},size:{value:3},glow:{value:.7}},vertexShader:'attribute float alpha;attribute float shade;uniform float size;varying float a,s;void main(){a=alpha;s=shade;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=size;}',fragmentShader:'uniform vec3 colour;uniform float glow;varying float a,s;void main(){vec2 q=abs(gl_PointCoord-.5)*2.;float core=1.-smoothstep(.42,.58,max(q.x,q.y)),halo=exp(-dot(q,q)*3.)*glow*.17;gl_FragColor=vec4(mix(colour*vec3(.25,.42,.9),mix(colour,vec3(1.),.55),s),a*(core+halo));\n#include <colorspace_fragment>\n}'});points=new THREE.Points(geometry,material);points.frustumCulled=false;scene.add(points);}catch{renderer?.dispose();renderer=null;}
 function controls(r,side){const list=side?RIGHT_CONTROLS:LEFT_CONTROLS,w=(r.w-18)/4;return list.map((d,i)=>({key:d[0],label:d[1],min:d[2],max:d[3],unit:d[4],x:r.x+9+i*w,y:r.y+r.h-57,w:w-9,h:39}));}
 function waveGeometry(r){const width=Math.max(88,Math.min(172,r.w-76));return{x:r.x+r.w-width,w:width/4};}
 function locate(p){panes();for(let side=0;side<2;side++){const r=side?layout.right:layout.left;if(p.x>=r.x&&p.x<=r.x+r.w&&p.y>=r.y&&p.y<=r.y+r.h)return{side,r};}return null;}
 function mapStar(p,star){const g=radar(layout.left),dx=p.x-g.x,dy=p.y-g.y;star.angle=((Math.atan2(dy,dx)+Math.PI*.5)%TAU+TAU)%TAU;star.radius=clamp(Math.hypot(dx,dy)/g.r,.08,.98);}
 function retune(){
  const now=api.audio.snapshot().time;
  for(const [id,pair] of heldPairs)if(activePair(pair))tunePair(id,pair.midi,now);
 }
 // Audition each edit immediately, but sequence and persist the last released
 // version. A different finger can finish a gesture while this one is down.
 function patternStars(){
  const edits=new Map();
  for(const q of contacts.values())if(q.kind==='star')edits.set(q.star,q.original);
  return edits.size?stars.map(s=>edits.has(s.id)?edits.get(s.id):s).filter(Boolean):stars;
 }
 function cancelContact(id){
  const q=contacts.get(id);
  if(!q)return;
  contacts.delete(id);
  if(q.source)endPair(q.source,true);
  if(q.kind!=='star')return;
  if(q.original)stars=stars.map(s=>s.id===q.star?q.original:s);
  else stars=stars.filter(s=>s.id!==q.star);
  const ping=pings.indexOf(q.ping);
  if(ping!==-1)pings.splice(ping,1);
  if(lastTapped===q.star)lastTapped='';
  if(selectedStar===q.star){
   const previous=stars.find(s=>s.id===q.selection)??stars[0];
   selectedStar=previous?.id??'';
   lastNote=previous?midiFor(previous):api.quantize(0);
  }
  api.save();
 }
 function move(q,p){
  if(q.kind==='slider'){
   const control=q.control,value=clamp(q.value+(p.x-q.x)/control.w*(control.max-control.min),control.min,control.max);
   api.setSound({[control.key]:value});retune();return;
  }
  if(q.kind==='star'){
   const star=stars.find(s=>s.id===q.star);if(!star)return;
   q.outside=starDraggedOutside(p.x,p.y,radar(layout.left));q.x=p.x;q.y=p.y;mapStar(p,star);
   const midi=midiFor(star);heldPairs.get(q.source).midi=midi;lastNote=midi;
   tunePair(q.source,midi,api.audio.snapshot().time);
  }else if(q.kind==='scope'){
   const tuning=scopeTuning(scopeGeometry(layout.right),p.x,p.y,q.origin);
   if(tuning.ratio===api.state.sound.ratio&&tuning.detune===api.state.sound.detune)return;
   api.setSound(tuning);retune();
  }
 }
 const unbind=bindPointers(surface.canvas,{down:p=>{
  const hit=locate(p);if(!hit)return false;
  const {side,r}=hit;
  for(const control of controls(r,side))if(p.x>=control.x&&p.x<=control.x+control.w&&p.y>=control.y-7&&p.y<=control.y+control.h){
   contacts.set(p.id,{kind:'slider',control,x:p.x,value:api.state.sound[control.key]});return;
  }
  if(side===0&&p.y<r.y+30&&p.x>waveGeometry(r).x){
   const wave=waveGeometry(r),index=clamp(Math.floor((p.x-wave.x)/wave.w),0,3);
   api.setSound({waveform:WAVES[index][0]});contacts.set(p.id,{kind:'button'});return;
  }
  if(side===0){
   const g=radar(r);if(p.y<g.top||p.y>g.bottom)return false;
   let star=stars.reduce((best,s)=>{
    const x=g.x+Math.sin(s.angle)*s.radius*g.r,y=g.y-Math.cos(s.angle)*s.radius*g.r,d=Math.hypot(x-p.x,y-p.y);
    return d<best.d?{s,d}:best;
   },{s:null,d:17}).s;
   // A star can have only one editor, even if two fingers land on it.
   if(star&&[...contacts.values()].some(q=>q.star===star.id))return false;
   const original=star?{...star}:null,selection=selectedStar;
   let index=nextStar;
   if(!star){
    if(stars.length>=64||Math.hypot(p.x-g.x,p.y-g.y)>g.r)return false;
    while(stars.some(s=>s.id==='star-'+index))index++;
    star={id:'star-'+index,angle:0,radius:.5,enabled:true};mapStar(p,star);stars.push(star);
   }else if(lastTapped===star.id&&performance.now()-lastTap<320)star.enabled=!star.enabled;
   lastTap=performance.now();lastTapped=star.id;selectedStar=star.id;
   const source='map-contact-'+p.id;
   const ping={id:star.id,angle:star.angle,born:api.audio.snapshot().time};
   contacts.set(p.id,{kind:'star',star:star.id,source,original,selection,index,ping});
   startPair(source,midiFor(star));pings.push(ping);
  }else{
   const g=scopeGeometry(r);if(p.y<g.rail-13)return false;
   const q={kind:'scope',origin:p.y<g.glass.y?p.y:undefined};
   contacts.set(p.id,q);move(q,p);
   // A second finger bends the live star. Echoes, radar notes and release
   // tails must never swallow a new scope audition.
   if(![...heldPairs.values()].some(activePair)){
    q.source='scope-contact-'+p.id;startPair(q.source,lastNote);
   }
  }
 },move:p=>{const q=contacts.get(p.id);if(q)move(q,p);},up:p=>{
  const q=contacts.get(p.id);
  if(q?.kind==='star'){
   if(q.outside){
    stars=stars.filter(star=>star.id!==q.star);if(selectedStar===q.star)selectedStar=stars[0]?.id||'';
   }else if(!q.original)nextStar=Math.max(nextStar,q.index+1);
  }
  if(q?.source)endPair(q.source,Boolean(q.outside));
  contacts.delete(p.id);api.save();
 },cancel:p=>cancelContact(p.id)});
 function drawMap(v,snap){const r=layout.left,g=radar(r);bg.save();bg.beginPath();bg.rect(r.x,g.top,r.w,g.bottom-g.top);bg.clip();const colours=[v.polarColour,'#a6c5ff','#f4bdcb','#b4e6bf'];for(let group=0;group<4;group++){bg.fillStyle=rgba(colours[group],.28);bg.beginPath();for(let i=group;i<v.fieldDensity;i+=4){const s=field[i],x=g.x+Math.cos(s.a)*s.r*g.r,y=g.y+Math.sin(s.a)*s.r*g.r,size=.45+s.s*.7;bg.rect(x,y,size,size);}bg.fill();}
   for(let k=1;k<=v.ringCount;k++){const rad=g.r*k/v.ringCount,grad=bg.createRadialGradient(g.x,g.y,Math.max(0,rad-g.r/v.ringCount),g.x,g.y,rad);grad.addColorStop(0,rgba(v.polarColour,0));grad.addColorStop(.74,rgba(v.polarColour,.015*v.ringGradient));grad.addColorStop(1,rgba(v.polarColour,.12*v.ringGradient));bg.fillStyle=grad;bg.beginPath();bg.arc(g.x,g.y,rad,0,TAU);bg.fill();bg.strokeStyle=rgba(v.polarColour,v.guideOpacity*(k%2?.6:1));bg.lineWidth=k%2?.6:1;bg.beginPath();bg.arc(g.x,g.y,rad,0,TAU);bg.stroke();}
   for(let i=0;i<72;i++){const a=i/72*TAU,rr=g.r*(i%6?.975:.94);line(bg,[[g.x+Math.sin(a)*rr,g.y-Math.cos(a)*rr],[g.x+Math.sin(a)*g.r,g.y-Math.cos(a)*g.r]],rgba(v.polarColour,v.guideOpacity),.7);}for(let i=0;i<7;i++){const a=i/7*TAU;line(bg,[[g.x,g.y],[g.x+Math.sin(a)*g.r,g.y-Math.cos(a)*g.r]],rgba(colours[i%4],.38),.8);}
   if(api.state.playing){const span=.2+v.sonarTrail*1.9,head=scan-Math.PI*.5,grad=bg.createConicGradient?.(head-span,g.x,g.y);if(grad){const edge=span/TAU;grad.addColorStop(0,rgba(v.polarColour,0));grad.addColorStop(edge*.45,rgba(v.polarColour,.025));grad.addColorStop(edge,rgba(v.polarColour,.2*v.sonarTrail));grad.addColorStop(Math.min(1,edge+.001),rgba(v.polarColour,0));grad.addColorStop(1,rgba(v.polarColour,0));bg.fillStyle=grad;bg.beginPath();bg.arc(g.x,g.y,g.r,0,TAU);bg.fill();}else for(let i=0;i<96;i++){const a=head-span+i/96*span,b=a+span/96;bg.fillStyle=rgba(v.polarColour,(i/96)**2*.18*v.sonarTrail);bg.beginPath();bg.moveTo(g.x,g.y);bg.arc(g.x,g.y,g.r,a,b);bg.closePath();bg.fill();}bg.shadowColor=v.polarColour;bg.shadowBlur=12;line(bg,[[g.x,g.y],[g.x+Math.sin(scan)*g.r,g.y-Math.cos(scan)*g.r]],rgba('#fff0be',.9),1.5);bg.shadowBlur=0;}
   const latest=pings.at(-1),strike=traceStrike(latest,snap.time,v.scopeSamples,api.reducedMotion),captions=[];
   for(const star of stars){
    const drag=[...contacts.values()].find(q=>q.star===star.id&&q.outside);
    const x=drag?drag.x:g.x+Math.sin(star.angle)*star.radius*g.r,y=drag?drag.y:g.y-Math.cos(star.angle)*star.radius*g.r;
    const ping=pings.findLast(p=>p.id===star.id),age=ping?snap.time-ping.born:10;
    const hot=clamp(1-age*3),size=v.starSize*(1+hot*1.4),enabled=star.enabled;
    bg.fillStyle=rgba(hot?'#fff9e8':v.polarColour,enabled?.87:.2);
    bg.shadowColor=v.polarColour;bg.shadowBlur=v.starGlow*(3+hot*16);
    bg.beginPath();bg.arc(x,y,size,0,TAU);bg.fill();bg.shadowBlur=0;
    if(age<.75&&!api.reducedMotion){
     bg.strokeStyle=rgba(v.polarColour,(1-age/.75)*.7);bg.lineWidth=.9;
     bg.beginPath();bg.arc(x,y,4+age*28*v.pingSize,0,TAU);bg.stroke();
    }
    if(strike&&ping===latest&&!drag)drawStrike(c,x,y,v.polarColour,strike.energy);
    if(selectedStar===star.id){
     bg.strokeStyle=rgba(drag?'#ff6b63':'#f4f2db',.85);bg.lineWidth=.8;bg.strokeRect(x-7,y-7,14,14);
    }
    if(v.labels)captions.push({text:api.noteName(midiFor(star)),x,y,enabled,selected:selectedStar===star.id});
   }
   if(captions.length){
    const bounds={left:r.x,right:r.x+r.w,top:g.top,bottom:g.bottom},size=r.w<330?7:9;
    for(const p of placeStarLabels(captions,bounds,size)){
     const ink=p.enabled?(p.selected?'#fff4d4':'#f5dba3'):'#8e9daf';
     label(bg,p.text,p.x,p.y,rgba(ink,p.selected?1:.8),size,'center');
    }
   }
   bg.restore();label(c,api.noteName(lastNote),r.x+9,r.y+22,v.polarColour,r.h<330?20:27);const wave=waveGeometry(r),bw=wave.w-3;for(let i=0;i<4;i++){const x=wave.x+i*wave.w,y=r.y+5,active=api.state.sound.waveform===WAVES[i][0];c.fillStyle=rgba(v.polarColour,active?.8:.02);c.fillRect(x,y,bw,22);c.strokeStyle=rgba(v.polarColour,.5);c.lineWidth=.7;c.strokeRect(x,y,bw,22);label(c,WAVES[i][1],x+bw/2,y+11,active?'#13100a':rgba(v.polarColour,.7),8,'center');}label(c,`STARS ${String(stars.filter(s=>s.enabled).length).padStart(2,'0')} · SCAN ${api.state.sound.sonarSteps} × 1/16`,r.x+9,r.y+46,rgba(v.polarColour,.65),r.w<380?7:9);label(c,`${(scan%TAU/TAU*360).toFixed(1)}°`,r.x+r.w-9,r.y+46,rgba(v.polarColour,.7),9,'right');label(c,'ANGLE → DEGREE · RADIUS → OCTAVE',r.x+9,r.y+r.h-7,rgba(v.polarColour,.55),r.w<360?7:8);
 }
 let phase=0,lastFrame=0,lastSource='',history=[];
 function drawScope(v,snap,g){
  const r=layout.right,{glass,cy}=g,cx=r.x+r.w/2,pw=glass.w*.46,ph=glass.h*.43;
  const sound=api.state.sound,now=snap.time,reduced=api.reducedMotion;
  const voices=snap.voices.filter(n=>n.id.endsWith('-A')&&n.level>.002).sort((a,b)=>b.started-a.started);
  const live=voices.find(n=>n.gate&&heldPairs.has(n.id.slice(0,-2))),active=live??voices[0];
  const hz=440*2**(((active?.midi??lastNote)-69)/12);
  const paired=active&&snap.voices.find(n=>n.id===active.id.slice(0,-1)+'B'&&Math.abs(n.started-active.started)<.003);
  // Pulses sample the LFO on the crossing. Live notes follow it continuously.
  const ratio=paired&&!live?2**((paired.midi-active.midi)/12):ratioAt(now);
  const {mark,locked,slip,beat}=traceTuning(hz,sound.ratio,ratio);
  const cycles=Math.max(v.scopeCycles,mark?.q??1);
  const source=active?.id;
  // Trigger at A's zero crossing. Integrate only the relative B phase,
  // never a new audio-rate sample origin on every display refresh.
  if(reduced||!active||locked||source!==lastSource)phase=0;
  else phase=(phase+(now-lastFrame)*TAU*slip)%TAU;
  lastFrame=now;lastSource=source;
  const current={time:now,phase:phase+v.scopePhase,ratio:locked?sound.ratio:ratio,cycles};
  if(reduced||!v.scopePersistence)history=[];
  history=history.filter(f=>now-f.time<.2).slice(0,v.scopeLayers-1);
  const planes=[current,...history.filter(f=>f.phase!==current.phase||f.ratio!==current.ratio)];
  if(!reduced&&v.scopePersistence&&(!history.length||now-history[0].time>=.03))history.unshift(current);
  const ca=Math.cos(v.scopeRotation),sa=Math.sin(v.scopeRotation),ct=Math.cos(v.scopeTilt),st=Math.sin(v.scopeTilt);
  const depth=Math.min(pw,ph)*v.scopeDepth*.6,fit=v.scopeScale,pitch=v.scopeGridPitch;
  const strike=traceStrike(pings.at(-1),now,v.scopeSamples,reduced);
  let n=0;
  for(const ctx of [bg,c]){
   ctx.save();ctx.beginPath();ctx.roundRect(glass.x,glass.y,glass.w,glass.h,Math.min(glass.w,glass.h)*.08);ctx.clip();
  }
  for(let i=-4;i<=4;i++){
   const x=cx+i/4*pw;line(bg,[[x,glass.y],[x,glass.y+glass.h]],rgba(v.phaseColour,v.scopeGrid*(i===0?1:.45)),.8);
  }
  for(let i=-3;i<=3;i++){
   const y=cy+i/3*ph;line(bg,[[glass.x,y],[glass.x+glass.w,y]],rgba(v.phaseColour,v.scopeGrid*(i===0?1:.45)),.8);
  }
  for(let layer=planes.length-1;layer>=0;layer--){
   const plane=planes[layer],age=now-plane.time,alpha=layer?v.scopePersistence*.52*Math.exp(-age*18):.97;
   const used=new Set();
   if(!renderer)c.fillStyle=rgba(v.phaseColour,alpha);
   if(!layer)bg.beginPath();
   for(let i=0;i<v.scopeSamples;i++){
    const theta=i/(v.scopeSamples-1)*TAU*plane.cycles;
    const p=lissajousPoint(theta,plane.ratio,plane.phase,sound.waveform);
    const xx=p.x*pw,yy=p.y*ph,zz=p.z*depth,zr=zz*ca-xx*sa;
    const fx=cx+(xx*ca+zz*sa)*fit,fy=cy-(yy*ct-zr*st)*fit;
    const x=Math.round(fx/pitch)*pitch,y=Math.round(fy/pitch)*pitch;
    if(!layer){
     if(i)bg.lineTo(fx,fy);else bg.moveTo(fx,fy);
     if(i===strike?.sample)drawStrike(c,x,y,v.polarColour,strike.energy);
    }
    if(x<glass.x||x>glass.x+glass.w||y<glass.y||y>glass.y+glass.h)continue;
    const key=x+':'+y;if(used.has(key))continue;used.add(key);
    if(renderer){
     positions[n*3]=x-surface.width/2;positions[n*3+1]=surface.height/2-y;positions[n*3+2]=zr;
     alphas[n]=alpha;shades[n]=layer?.24:1;n++;
    }else c.fillRect(x-v.scopePointSize/2,y-v.scopePointSize/2,v.scopePointSize,v.scopePointSize);
   }
   if(!layer&&v.scopeGlow){
    bg.strokeStyle=rgba(v.phaseColour,.36*v.scopeGlow);bg.lineWidth=1.15;
    bg.shadowColor=v.phaseColour;bg.shadowBlur=v.scopeGlow*5;bg.stroke();
   }
  }
  if(renderer){
   material.uniforms.colour.value.set(v.phaseColour);
   material.uniforms.size.value=v.scopePointSize*Math.min(devicePixelRatio||1,1.5)*(1+v.scopeGlow*.65);
   material.uniforms.glow.value=v.scopeGlow;geometry.setDrawRange(0,n);
   geometry.attributes.position.needsUpdate=true;geometry.attributes.alpha.needsUpdate=true;geometry.attributes.shade.needsUpdate=true;
   renderer.setScissorTest(false);renderer.clear();
   renderer.setScissor(glass.x,surface.height-glass.y-glass.h,glass.w,glass.h);renderer.setScissorTest(true);renderer.render(scene,camera);
  }
  bg.restore();c.restore();
  drawRatioScale(c,g,v,sound.ratio,sound.detune,locked&&!sound.lfoDepth,[...contacts.values()].some(q=>q.kind==='scope'));
  const tiny=r.h<210,compact=r.h<330,top=r.y+(tiny?10:compact?13:21),second=r.y+(compact?28:42);
  const small=r.w<330?8:10,lit=locked&&!sound.lfoDepth?v.polarColour:v.phaseColour;
  const title=mark?.text??sound.ratio.toFixed(3)+'×';
  const harmonics=mark&&sound.pairMix>0&&(sound.waveform==='sawtooth'||mark.ratio===1||
    (sound.waveform!=='sine'&&mark.p%2&&mark.q%2));
  label(c,title,r.x+10,top,v.phaseColour,tiny?13:compact||r.w<240?19:27);
  const status=sound.lfoDepth?'DRIFT':locked?'LOCK':mark?'BEND':'FREE';
  label(c,status+'  '+(sound.detune>0?'+':'')+sound.detune.toFixed(0)+' ct',r.x+r.w-10,top,lit,small,'right');
  if(!tiny){
   if(r.w>=230)label(c,`A ${hz.toFixed(1)} Hz  ·  B ${(hz*ratio).toFixed(1)} Hz`,r.x+10,second,rgba(v.phaseColour,.83),small);
   if(mark)label(c,`${harmonics?'BEAT':'SLIP'} ${beat.toFixed(2)} Hz`,r.x+r.w-10,second,rgba(lit,.88),small,'right');
  }
  label(c,'↔ RATIO  ·  ↕ FINE TUNE',r.x+9,r.y+r.h-7,rgba(v.phaseColour,.76),r.w<350?7:8);
  if(r.w>260)label(c,`XY / ${v.scopeSamples} PTS · ${cycles.toFixed(1)} CYCLES`,r.x+r.w-9,r.y+r.h-7,rgba(v.phaseColour,.55),8,'right');
 }
 function drawControls(r,side,v){for(const control of controls(r,side)){const value=api.state.sound[control.key],f=clamp((value-control.min)/(control.max-control.min)),colour=side?v.phaseColour:v.polarColour;label(c,control.label,control.x,control.y,rgba(colour,.65),8);const formatted=control.unit==='%'?Math.round(value*100)+'%':control.key==='cutoff'?(value/1000).toFixed(1)+'k':control.unit==='s'?(value<1?Math.round(value*1000)+'m':value.toFixed(1)+'s'):value.toFixed(control.key==='detune'?0:2);label(c,formatted,control.x+control.w,control.y,rgba(colour,.75),8,'right');drawFader(c,control.x,control.y+16,control.w,f,colour);}}
 return{frame(time,dt){const zoomTarget=radarWaveZoom(api.state.sound.waveform);if(api.reducedMotion){radarZoom=zoomTarget;radarVelocity=0;}else{const delta=Math.min(.04,dt||.016);radarVelocity+=(zoomTarget-radarZoom)*delta*90;radarVelocity*=Math.exp(-delta*12);radarZoom+=radarVelocity*delta;}surface.resize();panes();const w=surface.width,h=surface.height,v={...definition.defaultAppearance,...api.state.appearance},snap=api.audio.snapshot();if(base.width!==surface.canvas.width||base.height!==surface.canvas.height){base.width=surface.canvas.width;base.height=surface.canvas.height;bg.setTransform(surface.dpr,0,0,surface.dpr,0,0);}bg.fillStyle=v.background;bg.fillRect(0,0,w,h);c.clearRect(0,0,w,h);const tube=sonarGeometry(layout.left),scope=scopeGeometry(layout.right),scopeRect=scope.glass,clock=api.reducedMotion?0:time;drawConsoleBack(bg,layout.left,layout.right,tube,scopeRect,v,clamp(snap.rms*5));if(renderer&&(lastW!==w||lastH!==h)){renderer.setSize(w,h,false);camera.left=-w/2;camera.right=w/2;camera.top=h/2;camera.bottom=-h/2;camera.updateProjectionMatrix();lastW=w;lastH=h;}
   while(pending.length&&pending[0].when<=snap.time){const e=pending.shift();lastNote=e.midi;pings.push({...e,born:e.when});}const segment=segments.filter(s=>s.when<=snap.time).at(-1);if(segment)scan=lerp(segment.start,segment.end,clamp((snap.time-segment.when)/segment.duration));segments=segments.filter(s=>s.when+2>snap.time);for(let i=pings.length-1;i>=0;i--)if(snap.time-pings[i].born>1.2)pings.splice(i,1);
   for(const [id,pair] of heldPairs){
    if(!api.state.hold)pair.latched=false;
    if(activePair(pair))tunePair(id,pair.midi,snap.time);
    else if(!snap.voices.some(v=>v.id===id+'-A'||v.id===id+'-B'))heldPairs.delete(id);
   }
   drawMap(v,snap);drawScope(v,snap,scope);drawConsoleFront(c,tube,scopeRect,v,clock);
   drawControls(layout.left,0,v);drawControls(layout.right,1,v);
  },
  onStep(step,when){
   const duration=60/api.state.bpm/4,start=cursor,end=start+TAU/Math.max(4,api.state.sound.sonarSteps);
   for(const event of starsCrossed(patternStars(),start,end))pulse(event.star,when+event.fraction*duration);
   segments.push({when,start,end,duration});cursor=end;
  },
  setPlaying(playing){if(!playing){pending.length=0;segments=[];cursor=scan;}},
  update:retune,
  cancel(){
   for(const id of contacts.keys())cancelContact(id);
   for(const id of heldPairs.keys())endPair(id,true);
   pending.length=0;pings.length=0;history=[];segments=[];cursor=scan;
  },
  getData(){
   // Live inspection includes the moving stars. JSON saves and exports can
   // happen before pointercancel (for example on pagehide or a patch switch).
   const data={stars:stars.map(s=>({...s})),nextStar},pattern=patternStars();
   if(pattern!==stars){
    const saved={stars:pattern.map(s=>({...s})),nextStar};
    Object.defineProperty(data,'toJSON',{value:()=>saved});
   }
   return data;
  },
  setData(data){if(Array.isArray(data?.stars)){stars=data.stars.filter(s=>Number.isFinite(s.angle)&&Number.isFinite(s.radius)).slice(0,64).map((s,i)=>({id:'star-'+i,angle:((s.angle%TAU)+TAU)%TAU,radius:clamp(s.radius,.08,.98),enabled:s.enabled!==false}));nextStar=stars.length;}},destroy(){unbind();for(const[id]of heldPairs)endPair(id,true);if(renderer){geometry.dispose();material.dispose();renderer.dispose();renderer.forceContextLoss();}surface.destroy();wrapper.remove();}}
}
