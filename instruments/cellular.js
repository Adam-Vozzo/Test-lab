import * as THREE from '../vendor/three.module.min.js';
import {TAU,clamp,lerp,rgba,seeded,createSurface,bindPointers,label,line} from './kit.js';
import {splitLayout} from '../instrument-layout.js';

export const definition={
 id:'cellular',name:'Cellular / Automata',batch:1,theme:{bg:'#050a12',fg:'#d9e7ec',accent:'#dc5a62',muted:'#8594a4'},
 defaultSound:{waveform:'triangle',attack:.45,decay:.3,sustain:.75,release:2.2,cutoff:4800,resonance:2.1,gain:.3,detune:6,index:.35,ratio:1.5,glide:.09,echo:.19,lifeDepth:.6,lifeMix:.35,lifeDivision:2},
 defaultAppearance:{bodyRadius:78,cellCount:42,cellSize:1,spread:1,breathing:.22,breathRate:.7,roughness:.35,glow:.65,glowRadius:1,cellColour:'#b7fcf6',xrayShadow:'#101e64',xrayMid:'#3266cf',xrayGamma:.8,xrayContrast:1.25,xrayInvert:false,rasterPitch:4,scanlines:.12,edgeEcho:.28,packetNoise:.18,gatherTrails:.65,lifeColour:'#e35c68',lifeDrift:.55,lifeGrid:.16,lifeGlow:.45,lifeGlyph:1,background:'#050a12'},
 soundControls:[
  {key:'lifeDepth',label:'Automata modulation',min:0,max:1,step:.05,section:'Game of Life',description:'Population and birth activity modulate the filter cutoff and FM index of sounding contacts.'},
  {key:'lifeMix',label:'Birth-note level',min:0,max:.8,step:.05,section:'Game of Life',description:'Pale centres mark birth notes. Hold the blue film to draw their pitches towards your fingers. Set to zero for modulation only.'},
  {key:'lifeDivision',label:'Generation interval',min:1,max:8,step:1,unit:'steps',section:'Game of Life',description:'Number of sixteenth-note transport steps between B3/S23 generations.'},
  {key:'detune',label:'Cell detune',min:0,max:35,step:.5,unit:'ct',section:'Contact voices',description:'Pitch spread inside each gathering contact voice.'},
  {key:'glide',label:'Contact glide',min:.005,max:.4,step:.005,unit:'s',section:'Contact voices',description:'Pitch transition time as a contact moves across the left field.'}
 ],
 appearanceControls:[
  {key:'bodyRadius',label:'Assembled radius',min:25,max:140,step:1,unit:'px',section:'Contact cells',description:'Radius of a fully assembled note body.'},
  {key:'cellCount',label:'Cells per cluster',min:12,max:88,step:1,section:'Contact cells',description:'Cells in each persistent floating group, which gathers around a held contact.'},
  {key:'cellSize',label:'Cell size',min:.45,max:1.7,step:.05,section:'Contact cells',description:'Size of the individual faceted cells.'},
  {key:'spread',label:'Gathering distance',min:.4,max:1.6,step:.05,section:'Contact cells',description:'Distance cells travel toward a contact during attack and away during release.'},
  {key:'breathing',label:'Local breathing',min:0,max:.6,step:.01,section:'Contact cells',description:'Independent slow size variation of neighbouring cells.'},
  {key:'breathRate',label:'Breathing rate',min:.15,max:2,step:.05,section:'Contact cells',description:'Speed of independent cellular growth.'},
  {key:'roughness',label:'Facet softness',min:.1,max:.95,step:.01,section:'X-ray mapping',description:'Softness of the highlights on the faceted cells.'},
  {key:'xrayGamma',label:'Gradient gamma',min:.35,max:2.5,step:.05,section:'X-ray mapping',description:'Redistributes the dark-blue, cobalt and pale-cyan gradient across cell faces.'},
  {key:'xrayContrast',label:'Gradient contrast',min:.4,max:2.2,step:.05,section:'X-ray mapping',description:'Separation between dark internal faces and luminous edges.'},
  {key:'xrayInvert',label:'Invert density',kind:'toggle',section:'X-ray mapping',description:'Reverses the density-to-colour mapping of cell interiors.'},
  {key:'xrayShadow',label:'Low-density colour',kind:'color',section:'X-ray mapping',description:'Dark end of the contact-cell gradient map.'},
  {key:'xrayMid',label:'Mid-density colour',kind:'color',section:'X-ray mapping',description:'Middle colour of the contact-cell gradient map.'},
  {key:'cellColour',label:'High-density colour',kind:'color',section:'X-ray mapping',description:'Bright end of the contact-cell gradient map.'},
  {key:'glow',label:'Cell edge emission',min:0,max:1.5,step:.05,section:'X-ray mapping',description:'Bounded brightness of cell edges and contact halos.'},
  {key:'glowRadius',label:'Contact halo size',min:.4,max:2,step:.05,section:'X-ray mapping',description:'Spread of the soft halo behind an assembled contact.'},
  {key:'rasterPitch',label:'Raster spacing',min:2,max:12,step:1,unit:'px',section:'Left digital processing',description:'Spacing of horizontal scanning lines over the contact field.'},
  {key:'scanlines',label:'Scanline contrast',min:0,max:.5,step:.01,section:'Left digital processing',description:'Strength of the left-field scanning raster.'},
  {key:'edgeEcho',label:'Registration echoes',min:0,max:1,step:.05,section:'Left digital processing',description:'Offset blue/red registration marks around assembling contacts.'},
  {key:'packetNoise',label:'Digital packets',min:0,max:1,step:.05,section:'Left digital processing',description:'Sparse audio-reactive raster fragments in the left field.'},
  {key:'gatherTrails',label:'Assembly trails',min:0,max:1.5,step:.05,section:'Left digital processing',description:'Persistence of cool particle traces along actual gathering, dragging and release motion.'},
  {key:'lifeGrid',label:'Automata grid',min:0,max:.7,step:.01,section:'Automata geometry',description:'Contrast of the slate cell lattice.'},
  {key:'lifeGlow',label:'Birth emission',min:0,max:1.2,step:.05,section:'Automata geometry',description:'Local red emission from newly born cells.'},
  {key:'lifeGlyph',label:'Cell glyph relief',min:0,max:1.5,step:.05,section:'Automata geometry',description:'Size of the nested diamond and pointed-arch geometry in living cells.'},
  {key:'lifeColour',label:'Automata red',kind:'color',section:'Automata geometry',description:'Colour of living cells, births and ritual geometry.'},
  {key:'lifeDrift',label:'Cellular drift',min:0,max:1,step:.01,section:'Automata geometry',description:'Independent breathing, drift and contour motion, including while the generation clock is paused. The logical cells and hit targets stay fixed.'},
  {key:'background',label:'Contact field',kind:'color',section:'Contact cells',description:'Background colour of the left contact surface.'}
 ]
};
export function lifeStep(board,cols,rows){const cells=new Uint8Array(cols*rows),births=[],deaths=[];let population=0;for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){let n=0;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)if(dx||dy)n+=board[((y+dy+rows)%rows)*cols+(x+dx+cols)%cols]?1:0;const i=y*cols+x,alive=n===3||(board[i]&&n===2);cells[i]=alive?1:0;if(alive)population++;if(alive&&!board[i])births.push(i);if(!alive&&board[i])deaths.push(i);}return{cells,births,deaths,population};}
export function contactGather(age,attack,releasedAge=null,release=1,releasedFrom=1){return releasedAge===null?clamp(age/Math.max(.005,attack)):clamp(releasedFrom*(1-releasedAge/Math.max(.01,release)));}
/** Display-only motion: transport, board state and audio never enter this path. */
export function lifeCellMotion(index,time,amount=1,reducedMotion=false){
 const drift=reducedMotion?0:clamp(amount);if(!drift)return{x:0,y:0,scaleX:1,scaleY:1,angle:0,bend:0};const phase=index*2.399963,rate=.68+(index%13)*.012,a=time*rate+phase,b=time*rate*.63+phase*1.618,breath=Math.sin(a)*.3*drift,shear=Math.sin(b)*.055*drift;
 return{x:(Math.sin(a*.81)*.24+Math.sin(b)*.065)*drift,y:(Math.cos(a*.73)*.22+Math.sin(b*.91)*.065)*drift,scaleX:1+breath+shear,scaleY:1+breath-shear,angle:Math.sin(b*.8)*.18*drift,bend:Math.sin(a*.87+phase*.3)*.1*drift};
}
export function lifeModulation(population,birthCount,size,depth,base){const density=population/size,activity=birthCount/size;return{cutoff:clamp(base.cutoff*Math.pow(2,(density*3+activity*6-.35)*depth),80,18000),index:clamp(base.index+(density*4+activity*10)*depth,0,12)};}
const COLS=24,ROWS=24;
const birthPitch=(i,quantize)=>quantize((i%COLS)%7,Math.floor(i/(COLS*8))-1);

// One high voice traces an eight-generation arch over the scattered colony.
// A gathering finger takes that voice first, then draws in the harmony.
export function birthChord(births,generation,quantize,focus=[]){
 const pool=births.map(i=>({i,midi:birthPitch(i,quantize)})),notes=[],used=new Set();
 const count=Math.min(5,pool.length),phrase=(generation-1)%8;
 const strength=focus.reduce((max,finger)=>Math.max(max,finger.gather),0);
 const pulled=Math.max(focus.length,Math.ceil(count*strength));
 const intervals=[0,-5,7,-9,3];
 for(let j=0;j<count;j++){
  const finger=j<pulled?focus[j%focus.length]:null;
  let target;
  if(finger)target=finger.midi+intervals[Math.floor(j/focus.length)];
  else if(j===0)target=quantize([0,2,4,5,4,2,1,-1][phrase],1);
  else target=birthPitch(births[Math.floor((j-1)*births.length/(count-1))],quantize);
  // Prefer different pitches but let a very sparse board double a note.
  let best=0,cost=Infinity;
  for(let k=0;k<pool.length;k++){
   const midi=pool[k].midi,distance=Math.abs(midi-target)+(used.has(midi)?128:0);
   if(distance<cost){cost=distance;best=k;}
  }
  const [note]=pool.splice(best,1);
  used.add(note.midi);
  notes.push({...note,contact:finger?.id});
 }
 return notes;
}

// Fit attack and decay to the clock. Let the tails overlap until the last answer.
export function birthEnvelope(sound,bpm,generation){
 const beat=60/bpm,span=beat*sound.lifeDivision/4,phrase=(generation-1)%8;
 const length=phrase===7 ? .35 : phrase%2 ? .55 : .78;
 const gate=Math.min(beat*.35,span*length);
 return {gate,attack:Math.min(sound.attack,gate*.2),decay:Math.min(sound.decay,gate*.75),
  release:Math.min(sound.release,beat*.8,span*(phrase===7 ? .58 : 1.6)),
  accent:[1,.72,.86,.65,.96,.72,.84,.6][phrase]};
}

function seedBoard(){const a=new Uint8Array(COLS*ROWS),random=seeded(666);for(let i=0;i<a.length;i++)a[i]=random()<.19?1:0;const put=(x,y)=>a[((y+ROWS)%ROWS)*COLS+(x+COLS)%COLS]=1;for(const[cx,cy]of[[4,4],[15,7],[8,16]])for(const[x,y]of[[1,0],[2,1],[0,2],[1,2],[2,2]])put(cx+x,cy+y);for(let i=0;i<3;i++){put(15+i,17);put(16,16+i);}return a;}

export function mount(host,api){
 const wrapper=document.createElement('div');wrapper.style.cssText='position:absolute;inset:0;overflow:hidden';host.append(wrapper);const backdrop=document.createElement('canvas');backdrop.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none';wrapper.append(backdrop);const bg=backdrop.getContext('2d');
 const surface=createSurface(wrapper,{label:'Hold the blue film and slide up or down to steer the pitch of the next chord. Paint the red Conway board. Pale centres mark sounding births, echoed in blue on the film.'});surface.canvas.style.cssText+='position:relative;z-index:2';const c=surface.ctx,contacts=new Map(),paintIds=new Set(),bodies=[],pending=[],rand=seeded(771),matrix=new THREE.Object3D();
 let board=seedBoard(),future=board.slice(),generation=0,futureGeneration=0,births=[],chord=[],lastBirthTime=0,layout,renderer,scene,camera,cells,material,geometry,opacityData,seedData,lifeGeometry,lifeMaterial,lifeCells,heatData,dying=[],lastW=0,lastH=0,t=0,modulation=null,selected=api.quantize(0),manualNext=null,reducedMotion=false;
 const cancelNote=id=>{(api.noteCancel||api.noteOff)(id);paintIds.delete(id);};
 const maxBodies=10,maxCells=88,maxInstances=maxBodies*maxCells,particles=Array.from({length:maxCells},(_,i)=>({a:i*2.399963,seed:rand(),x:rand(),y:rand(),z:rand()*2-1}));
 const panes=()=>layout=splitLayout(surface.width,surface.height,api.state.appearance,{pad:12,gap:16,stackPortrait:true,portraitRatio:.95});
 function makeBody(slot){return{id:'ambient-'+slot,slot,nx:.5,ny:.5,x:.5,y:.5,traces:[],midi:api.quantize(0),born:0,attack:api.state.sound.attack,release:api.state.sound.release,autoUntil:null,pointer:null,gather:0,releasedAt:0,releasedFrom:0,phase:rand()*TAU,gate:false,latched:false,cancelled:true};}
 for(let i=0;i<maxBodies;i++)bodies.push(makeBody(i));
 function addBody(id,nx,ny,midi,autoUntil=null,born=api.audio.snapshot().time){let b=bodies.find(b=>b.id===id&&b.pointer===null)||bodies.find(b=>b.pointer===null&&!b.latched&&b.gather<.001)||bodies.filter(b=>b.pointer===null&&!b.latched).sort((a,b)=>a.gather-b.gather)[0];if(!b)return null;if(!b.cancelled)cancelNote(b.id);Object.assign(b,{id,nx,ny,traces:[],x:nx,y:ny,midi,born,attack:api.state.sound.attack,release:api.state.sound.release,autoUntil,pointer:null,gather:0,releasedAt:null,releasedFrom:1,gate:true,latched:false,cancelled:false});return b;}

 try{renderer=new THREE.WebGLRenderer({alpha:true,premultipliedAlpha:true,antialias:true,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));renderer.setClearColor(0,0);renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.domElement.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:1';wrapper.insertBefore(renderer.domElement,surface.canvas);scene=new THREE.Scene();camera=new THREE.OrthographicCamera(-1,1,1,-1,.1,2000);camera.position.z=700;
  geometry=new THREE.IcosahedronGeometry(1,1);const barycentric=new Float32Array(geometry.attributes.position.count*3);for(let i=0;i<geometry.attributes.position.count;i++)barycentric[i*3+i%3]=1;geometry.setAttribute('barycentric',new THREE.BufferAttribute(barycentric,3));opacityData=new Float32Array(maxInstances);seedData=new Float32Array(maxInstances);geometry.setAttribute('opacity',new THREE.InstancedBufferAttribute(opacityData,1));geometry.setAttribute('seed',new THREE.InstancedBufferAttribute(seedData,1));
  material=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,uniforms:{low:{value:new THREE.Color('#101e64')},mid:{value:new THREE.Color('#3266cf')},high:{value:new THREE.Color('#b7fcf6')},gamma:{value:.8},contrast:{value:1.25},invert:{value:0},emission:{value:.65},softness:{value:.35}},vertexShader:'attribute float opacity;attribute float seed;attribute vec3 barycentric;varying vec3 n;varying vec3 p;varying vec3 bc;varying float a;varying float s;void main(){bc=barycentric;n=normalize(normalMatrix*mat3(instanceMatrix)*normal);p=position;a=opacity;s=seed;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}',fragmentShader:'uniform vec3 low,mid,high;uniform float gamma,contrast,invert,emission,softness;varying vec3 n,p,bc;varying float a,s;void main(){vec3 nn=normalize(n);float rim=pow(1.-abs(nn.z),.7),shine=pow(max(0.,dot(nn,normalize(vec3(-.3,.7,1.)))),mix(38.,10.,softness));float edge=min(bc.x,min(bc.y,bc.z)),wire=1.-smoothstep(0.,.026,edge);float d=clamp((.12+rim*.72+shine*.3-.35)*contrast+.42,0.,1.);d=pow(mix(d,1.-d,invert),gamma);vec3 color=d<.55?mix(low,mid,d/.55):mix(mid,high,(d-.55)/.45);color+=mid*wire*.2+high*shine*.18*emission;float density=.055+rim*.27+shine*.11+wire*.075;gl_FragColor=vec4(color,a*density*(.7+emission*.4));\n#include <colorspace_fragment>\n}'});cells=new THREE.InstancedMesh(geometry,material,maxInstances);cells.frustumCulled=false;cells.instanceMatrix.setUsage(THREE.DynamicDrawUsage);scene.add(cells);
  // The colony is solid matter under a raking light: each living cell is a biconcave
  // disc, dimpled like an erythrocyte, that swells into place when born and
  // collapses when it dies.
  const profile=[],half=r=>.5*Math.sqrt(Math.max(0,1-r*r))*(.26+2.0*r*r-1.12*r*r*r*r);for(let i=0;i<=18;i++){const r=i/18;profile.push(new THREE.Vector2(Math.max(.0001,r),half(r)));}for(let i=18;i>=0;i--){const r=i/18;profile.push(new THREE.Vector2(Math.max(.0001,r),-half(r)));}
  lifeGeometry=new THREE.LatheGeometry(profile,28);lifeGeometry.rotateX(Math.PI/2);heatData=new Float32Array(COLS*ROWS*2);lifeGeometry.setAttribute('heat',new THREE.InstancedBufferAttribute(heatData,1));
  lifeMaterial=new THREE.ShaderMaterial({uniforms:{base:{value:new THREE.Color('#e35c68')},glow:{value:.45}},vertexShader:'attribute float heat;varying vec3 n;varying float h;void main(){n=normalize(normalMatrix*mat3(instanceMatrix)*normal);h=heat;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}',fragmentShader:'uniform vec3 base;uniform float glow;varying vec3 n;varying float h;void main(){vec3 N=normalize(n);if(N.z<0.)N=-N;vec3 L=normalize(vec3(-.45,.62,.64));float diff=max(dot(N,L),0.),wrap=diff*.8+.2,rim=pow(1.-N.z,2.4),spec=pow(max(dot(reflect(-L,N),vec3(0.,0.,1.)),0.),34.);vec3 deep=base*vec3(.16,.05,.1),lit=mix(deep,base,wrap)+base*vec3(1.,.55,.6)*rim*.55+vec3(1.,.9,.86)*spec*.75;lit+=base*vec3(.8,.36,.34)*h*glow;gl_FragColor=vec4(lit,1.);\n#include <colorspace_fragment>\n}'});
  lifeCells=new THREE.InstancedMesh(lifeGeometry,lifeMaterial,COLS*ROWS*2);lifeCells.frustumCulled=false;lifeCells.instanceMatrix.setUsage(THREE.DynamicDrawUsage);lifeCells.count=0;scene.add(lifeCells);
 }catch{renderer?.dispose();renderer=null;}
 function boardGeometry(r){const top=r.h<330?65:92,bottom=r.h-58,size=Math.max(3,Math.min((r.w-30)/COLS,(bottom-top)/ROWS));return{x:r.x+(r.w-size*COLS)/2,y:r.y+top+(bottom-top-size*ROWS)/2,size,w:size*COLS,h:size*ROWS};}
 function locate(p){panes();for(let side=0;side<2;side++){const r=side?layout.right:layout.left;if(p.x>=r.x&&p.x<=r.x+r.w&&p.y>=r.y&&p.y<=r.y+r.h)return{side,r,nx:(p.x-r.x)/r.w,ny:(p.y-r.y)/r.h};}return null;}
 function notePoint(hit){const degree=Math.min(13,Math.floor(clamp(hit.nx)*14)),octave=clamp(Math.floor((1-clamp(hit.ny))*3)-1,-1,1);return api.quantize(degree,octave);}
 function paint(p,q){
  const g=boardGeometry(layout.right),u=(p.x-g.x)/g.size,v=(p.y-g.y)/g.size;
  if(!(u>=0&&u<COLS&&v>=0&&v<ROWS)){q.last=null;return;}
  const x=Math.floor(u),y=Math.floor(v),i=y*COLS+x,from=q.last;
  q.last={u,v,x,y};
  if(from){
   if(from.x===x&&from.y===y)return;
   // Walk the grid boundaries in stroke order. A corner crosses both axes.
   const du=u-from.u,dv=v-from.v,sx=Math.sign(du),sy=Math.sign(dv);
   let col=from.x,row=from.y;
   while(col!==x||row!==y){
    const tx=col===x?Infinity:(col+(sx>0?1:0)-from.u)/du;
    const ty=row===y?Infinity:(row+(sy>0?1:0)-from.v)/dv;
    if(tx<=ty+1e-10)col+=sx;
    if(ty<=tx+1e-10)row+=sy;
    board[row*COLS+col]=q.paint;
   }
  }else board[i]=q.paint;
  // Intervening cells change the colony, but only the sampled endpoint plays.
  resetGeneration();
  modulation=lifeModulation(board.reduce((a,b)=>a+b,0),0,COLS*ROWS,api.state.sound.lifeDepth,api.state.sound);
  api.audio.configure(modulation);
  selected=birthPitch(i,api.quantize);
  api.noteUpdate('life-paint-'+q.id,selected,{...api.state.sound,gain:api.state.sound.gain*api.state.sound.lifeMix});
 }
 function resetGeneration(){
  pending.length=0;
  future=board.slice();
  futureGeneration=generation;
  births=[];dying=[];chord=[];
 }
 const gathering=b=>!b.cancelled&&(b.pointer!==null||(api.state.hold&&b.latched));
 function evolve(when){
  const next=lifeStep(future,COLS,ROWS),{sound,bpm}=api.state;
  future=next.cells;
  const patch=lifeModulation(next.population,next.births.length,COLS*ROWS,sound.lifeDepth,sound);
  const notes=[],gen=++futureGeneration;
  pending.push({...next,when,patch,generation:gen,notes});
  if(!next.births.length||!sound.lifeMix||!sound.gain)return;
  // Sample at the scheduled attack, even if the graphics missed a frame.
  const focus=bodies.filter(gathering).map(b=>({id:b.id,midi:b.midi,gather:contactGather(when-b.born,b.attack)}));
  const {gate,attack,decay,release,accent}=birthEnvelope(sound,bpm,gen);
  for(const [j,note] of birthChord(next.births,gen,api.quantize,focus).entries()){
   const id='life-'+gen+'-'+j,pan=(note.i%COLS/(COLS-1)-.5)*1.4;
   // A caught note has a brighter harmonic and more presence over the held voice.
   const velocity=sound.lifeMix*accent*(j===0 ? 1 : note.contact ? .86 : .64);
   const ratio=note.contact?sound.ratio*2:sound.ratio;
   const voice=api.audio.pulse(id,note.midi,{...sound,...patch,attack,decay,release,velocity,ratio,pan},when,gate);
   if(voice)notes.push({...note,id,peak:sound.gain*velocity});
  }
 }
 const unbind=bindPointers(surface.canvas,{down:p=>{const hit=locate(p);if(!hit)return false;if(hit.side===0){const id='cell-'+p.id,midi=notePoint(hit),b=addBody(id,hit.nx,hit.ny,midi);if(!b)return false;b.pointer=p.id;contacts.set(p.id,{side:0,body:b});selected=midi;modulation=lifeModulation(board.reduce((a,b)=>a+b,0),births.length,COLS*ROWS,api.state.sound.lifeDepth,api.state.sound);api.noteOn(id,midi,{...api.state.sound,...modulation,velocity:.68,pan:-.4});}
   else{const r=layout.right;if(p.y>r.y+r.h-44){const index=Math.floor((p.x-r.x)/r.w*3);contacts.set(p.id,{side:1,id:p.id,button:true});if(index===0){board=seedBoard();generation=0;}else if(index===1)board.fill(0);else api.audio.start().then(()=>evolve(api.audio.snapshot().time));if(index<2){resetGeneration();modulation=lifeModulation(board.reduce((a,b)=>a+b,0),0,COLS*ROWS,api.state.sound.lifeDepth,api.state.sound);api.audio.configure(modulation);}api.save();return;}const g=boardGeometry(r),x=Math.floor((p.x-g.x)/g.size),y=Math.floor((p.y-g.y)/g.size);if(x<0||x>=COLS||y<0||y>=ROWS)return false;const q={side:1,id:p.id,paint:board[y*COLS+x]?0:1,last:null};contacts.set(p.id,q);paintIds.add('life-paint-'+p.id);api.noteOn('life-paint-'+p.id,api.quantize(x%7),{...api.state.sound,gain:api.state.sound.gain*api.state.sound.lifeMix});paint(p,q);}},
  move:p=>{const q=contacts.get(p.id);if(!q)return;if(q.side===0){const r=panes().left;q.body.nx=clamp((p.x-r.x)/r.w,.03,.97);q.body.ny=clamp((p.y-r.y)/r.h,.1,.9);q.body.midi=selected=notePoint({nx:q.body.nx,ny:q.body.ny});api.noteUpdate(q.body.id,selected,{...api.state.sound,...modulation,pan:-.4});}else if(!q.button)paint(p,q);},up:p=>{const q=contacts.get(p.id);if(q?.body){q.body.pointer=null;q.body.latched=api.state.hold;api.noteOff(q.body.id);}else if(q&&!q.button){paint(p,q);api.noteOff('life-paint-'+p.id);}contacts.delete(p.id);api.save();},cancel:p=>{const q=contacts.get(p.id);if(q?.body){q.body.pointer=null;q.body.latched=false;q.body.cancelled=true;cancelNote(q.body.id);}else cancelNote('life-paint-'+p.id);contacts.delete(p.id);}});
 function drawBodies(v,snap,dt){const r=layout.left,tags=[];let n=0;const radius=v.bodyRadius*Math.min(1,r.w/480,r.h/390),motion=reducedMotion?0:t;for(const b of bodies){if(!api.state.hold)b.latched=false;const gate=!b.cancelled&&(b.pointer!==null||(b.autoUntil!==null&&snap.time<b.autoUntil)||(api.state.hold&&b.latched));if(b.gate&&!gate){b.releasedAt=snap.time;b.releasedFrom=b.gather;b.release=api.state.sound.release;}b.gate=gate;b.gather=contactGather(snap.time-b.born,b.attack,gate?null:snap.time-b.releasedAt,b.release,b.releasedFrom);b.x=lerp(b.x,b.nx,1-Math.exp(-dt*16));b.y=lerp(b.y,b.ny,1-Math.exp(-dt*16));const gather=b.gather,g=gather*gather*(3-2*gather),cx=r.x+b.x*r.w,cy=r.y+b.y*r.h;
   if(v.glow>0){const grad=c.createRadialGradient(cx,cy,0,cx,cy,radius*1.8*v.glowRadius);grad.addColorStop(0,rgba(v.cellColour,.06*g*v.glow));grad.addColorStop(1,rgba(v.cellColour,0));c.fillStyle=grad;c.fillRect(cx-radius*2,cy-radius*2,radius*4,radius*4);}
   const count=Math.round(v.cellCount);for(let i=0;i<count;i++){const p=particles[i],rr=radius*Math.sqrt((i+.5)/count),angle=p.a+b.phase,tx=cx+Math.cos(angle)*rr,ty=cy+Math.sin(angle)*rr*.8,hx=(p.x+b.slot*.6180339)%1,hy=(p.y+b.slot*.381966)%1,sx=r.x+(hx*.91+.045+Math.sin(motion*.055+p.seed*19+b.slot)*.032*v.spread)*r.w,sy=r.y+58+(hy*.9+.05+Math.cos(motion*.043+p.seed*23+b.slot)*.028*v.spread)*Math.max(1,r.h-96);const x=lerp(sx,tx,g),y=lerp(sy,ty,g),z=p.z*radius*(.3+.2*g),size=radius/Math.sqrt(count)*1.2*v.cellSize*(.66+g*.34)*(1+Math.sin(motion*v.breathRate+p.seed*19+b.slot)*v.breathing*.35),alpha=.42+g*.58;
    if(!reducedMotion&&v.gatherTrails>0&&g>.015){const trace=b.traces[i]||(b.traces[i]=[]);trace.unshift({x,y});if(trace.length>Math.round(3+v.gatherTrails*7))trace.pop();for(let j=1;j<trace.length;j++){const old=trace[j];if(Math.hypot(old.x-x,old.y-y)>.7){bg.fillStyle=rgba(v.xrayMid,(1-j/trace.length)*.4*v.gatherTrails*alpha);bg.fillRect(old.x,old.y,1.4,1.4);}}}
    if(renderer){matrix.position.set(x-surface.width/2,surface.height/2-y,z);matrix.rotation.set(p.seed*3+motion*.035,p.a*.7,p.a+motion*.03);matrix.scale.set(size,size*(.75+p.seed*.5),size);matrix.updateMatrix();cells.setMatrixAt(n,matrix.matrix);opacityData[n]=alpha;seedData[n]=p.seed;n++;}else{const grad=c.createRadialGradient(x-size*.3,y-size*.3,1,x,y,size);grad.addColorStop(0,v.cellColour);grad.addColorStop(.6,v.xrayMid);grad.addColorStop(1,v.xrayShadow);c.globalAlpha=alpha;c.fillStyle=grad;c.beginPath();c.arc(x,y,size,0,TAU);c.fill();c.globalAlpha=1;}}
   if(b.gate||g>.01){
    c.save();c.beginPath();c.rect(r.x,r.y,r.w,r.h);c.clip();
    const ring=Math.max(9,radius*g+8),strength=b.gate?1:g;
    for(const d of[-1,1]){
     c.strokeStyle=rgba(d<0?v.xrayMid:v.lifeColour,v.edgeEcho*.55*g);
     c.lineWidth=.8;c.beginPath();c.arc(cx+d*3,cy,ring,0,TAU);c.stroke();
    }
    c.strokeStyle=rgba(v.cellColour,.8*strength);c.lineWidth=1.3;
    for(let q=0;q<4;q++){const a=q*TAU/4;c.beginPath();c.arc(cx,cy,ring,a-.26,a+.26);c.stroke();}
    const tx=clamp(cx,r.x+40,r.x+r.w-40),ty=cy+ring+15>r.y+r.h-30?cy-ring-15:cy+ring+15;
    tags.push({tx,ty,strength,midi:b.midi,gather});
    c.restore();
   }
  }
  if(renderer){cells.count=n;cells.instanceMatrix.needsUpdate=true;geometry.attributes.opacity.needsUpdate=true;geometry.attributes.seed.needsUpdate=true;const u=material.uniforms;u.low.value.set(v.xrayShadow);u.mid.value.set(v.xrayMid);u.high.value.set(v.cellColour);u.gamma.value=v.xrayGamma;u.contrast.value=v.xrayContrast;u.invert.value=v.xrayInvert?1:0;u.emission.value=v.glow;u.softness.value=v.roughness;renderer.setScissorTest(false);renderer.clear();renderer.render(scene,camera);}
  return tags;
 }
 function drawContactTags(v,tags){
  for(const {tx,ty,strength,midi,gather} of tags){
   c.fillStyle=rgba(v.background,.95*strength);c.fillRect(tx-35,ty-8,70,16);
   label(c,`${api.noteName(midi)} / ${Math.round(gather*100)}%`,tx,ty,rgba(v.cellColour,strength),10,'center');
  }
 }
 function placeLife(v,snap){
  if(!renderer)return;const g=boardGeometry(layout.right),age=snap.time-lastBirthTime,size=g.size;let n=0;
  const put=(i,scale,heat)=>{const x=i%COLS,y=Math.floor(i/COLS),m=lifeCellMotion(i,t,v.lifeDrift,reducedMotion),tilt=i*2.399963;matrix.position.set(g.x+(x+.5+m.x)*size-surface.width/2,surface.height/2-(g.y+(y+.5+m.y)*size),-40);matrix.rotation.set(.55*Math.sin(tilt)+m.bend*2.2,.55*Math.cos(tilt*1.3)+m.angle*1.6,m.angle);const r=size*.5*scale;matrix.scale.set(r*m.scaleX,r*m.scaleY,r);matrix.updateMatrix();lifeCells.setMatrixAt(n,matrix.matrix);heatData[n]=heat;n++;};
  for(let i=0;i<board.length;i++){
   if(!board[i])continue;
   const born=births.includes(i),u=born&&!reducedMotion?clamp(age/.12):1;
   put(i,born?u*(1+.35*Math.sin(u*Math.PI)):1,born?Math.max(0,1-age*2):0);
  }
  // Dying cells collapse over a third of a second.
  dying=reducedMotion?[]:dying.filter(d=>snap.time-d.at<.33);for(const d of dying)if(!board[d.i])put(d.i,1-(snap.time-d.at)/.33,0);
  lifeCells.count=n;lifeCells.instanceMatrix.needsUpdate=true;lifeGeometry.attributes.heat.needsUpdate=true;lifeMaterial.uniforms.base.value.set(v.lifeColour);lifeMaterial.uniforms.glow.value=v.lifeGlow;
 }
 function drawExposure(v,snap,g){
  // Only expose voices from the displayed generation. A queued onset,
  // refused pulse, silent board or old release must never light a nucleus.
  const film=layout.left,extent=Math.max(1,Math.min(film.w-36,film.h-120));
  const live=[];
  for(const note of chord){
   const voice=snap.voices.find(v=>v.id===note.id&&v.started>=lastBirthTime&&v.level>0);
   if(!voice)continue;
   live.push(note);
   const m=lifeCellMotion(note.i,t,v.lifeDrift,reducedMotion);
   const u=(note.i%COLS+.5+m.x)/COLS,w=(Math.floor(note.i/COLS)+.5+m.y)/ROWS;
   const x=g.x+g.w*u,y=g.y+g.h*w,r=clamp(g.size*.55,4,16);
   const fx=film.x+film.w/2+(u-.5)*extent,fy=film.y+film.h/2+6+(w-.5)*extent;
   const level=reducedMotion?1:clamp(voice.level/note.peak);
   const body=note.contact&&bodies.find(b=>b.id===note.contact&&gathering(b));
   if(body)line(c,[[film.x+body.x*film.w,film.y+body.y*film.h],[fx,fy]],rgba(v.cellColour,.12+.24*level),1);
   c.save();
   for(const [px,py,radius,color,opacity] of [[x,y,r,'#fff5d9',1],[fx,fy,clamp(extent/46,5,15),v.cellColour,.84]]){
    c.globalAlpha=opacity*(.62+.38*level);
    c.strokeStyle=color;c.lineWidth=1.25;
    c.beginPath();c.arc(px,py,radius,0,TAU);c.stroke();
    c.shadowColor=color;c.shadowBlur=radius*v.lifeGlow*2;
    c.fillStyle=color;c.beginPath();c.arc(px,py,Math.max(2.1,radius*.44),0,TAU);c.fill();
    c.shadowBlur=0;
   }
   c.restore();
  }
  return live;
 }
 function drawLife(v,snap){const r=layout.right,g=boardGeometry(r),age=snap.time-lastBirthTime;
  const clock=api.state.playing?'CLOCK RUN':bodies.some(b=>b.gate)?'CONTACT CLOCK':'CLOCK PAUSED';
  label(c,r.w<245?clock:`B3 / S23 · ${clock}`,r.x+10,r.y+17,rgba(v.lifeColour,.9),r.w<350?8:10);
  label(c,`GEN ${String(generation).padStart(4,'0')}`,r.x+10,r.y+42,v.lifeColour,r.h<330||r.w<300?18:26);
  const population=board.reduce((a,b)=>a+b,0);
  label(c,r.w<240?`${births.length} BIRTHS`:`${population} ALIVE / ${births.length} BIRTHS`,r.x+r.w-10,r.y+42,rgba('#b1bac9',.86),r.w<300?8:10,'right');
  c.save();c.beginPath();c.rect(r.x,r.y+60,r.w,r.h-110);c.clip();const cx=g.x+g.w/2,cy=g.y+g.h/2,rad=Math.min(g.w,g.h)*.52;{const agar=c.createRadialGradient(cx-rad*.25,cy-rad*.3,rad*.05,cx,cy,rad*1.06);agar.addColorStop(0,rgba(v.lifeColour,.1));agar.addColorStop(.75,rgba(v.lifeColour,.035));agar.addColorStop(.93,rgba(v.lifeColour,.1));agar.addColorStop(1,rgba(v.lifeColour,0));c.fillStyle=agar;c.beginPath();c.arc(cx,cy,rad*1.06,0,TAU);c.fill();
   // Dish wall: a thick glass rim, dark inside, with light caught on the upper left and lower right.
   c.lineWidth=Math.max(3,rad*.035);c.strokeStyle=rgba('#0a0d16',.9);c.beginPath();c.arc(cx,cy,rad*1.035,0,TAU);c.stroke();c.strokeStyle=rgba(v.lifeColour,.2);c.stroke();
   for(const [from,to,alpha,width]of[[Math.PI*1.02,Math.PI*1.5,.75,.5],[Math.PI*.08,Math.PI*.4,.35,.4],[Math.PI*1.55,Math.PI*1.72,.3,.3]]){c.strokeStyle=rgba('#ffe9e4',alpha);c.lineWidth=Math.max(1,rad*.035*width);c.lineCap='round';c.beginPath();c.arc(cx,cy,rad*1.035,from,to);c.stroke();}c.lineCap='butt';}
  c.strokeStyle=rgba(v.lifeColour,.22);c.lineWidth=1;c.beginPath();for(let i=0;i<=5;i++){const a=(i*2%5)/5*TAU+Math.PI*.5,x=cx+Math.cos(a)*rad,y=cy+Math.sin(a)*rad;i?c.lineTo(x,y):c.moveTo(x,y);}c.stroke();c.beginPath();c.arc(cx,cy,rad,0,TAU);c.stroke();c.strokeStyle=rgba(v.lifeColour,.16);c.beginPath();c.arc(cx,cy,rad*.92,0,TAU);c.stroke();for(const sign of[-1,1]){c.beginPath();c.moveTo(cx,cy-rad*1.04);c.bezierCurveTo(cx+sign*rad*.8,cy-rad*.6,cx+sign*rad*.78,cy+rad*.25,cx+sign*rad*.74,cy+rad);c.lineTo(cx,cy+rad*.74);c.stroke();}for(let tick=0;tick<60;tick++){const angle=tick/60*TAU,a=rad*(tick%5?.97:.93);line(c,[[cx+Math.cos(angle)*a,cy+Math.sin(angle)*a],[cx+Math.cos(angle)*rad,cy+Math.sin(angle)*rad]],rgba(v.lifeColour,.35),.6);}
  for(let y=0;y<ROWS;y++)for(let x=0;x<COLS;x++){
   const i=y*COLS+x,px=g.x+x*g.size,py=g.y+y*g.size;c.strokeStyle=rgba('#8a95aa',v.lifeGrid*.35);c.lineWidth=.45;c.strokeRect(px+.5,py+.5,g.size-1,g.size-1);if(!board[i])continue;
   const born=births.includes(i),hot=born?Math.max(0,1-age*2):0,motion=lifeCellMotion(i,t,v.lifeDrift,reducedMotion),size=g.size,bend=motion.bend*size;
   c.save();c.translate(px+size*(.5+motion.x),py+size*(.5+motion.y));c.rotate(motion.angle);c.scale(motion.scaleX,motion.scaleY);
   if(renderer){if(hot>0){c.restore();const hx=px+size*(.5+motion.x),hy=py+size*(.5+motion.y),halo=c.createRadialGradient(hx,hy,0,hx,hy,size*1.6);halo.addColorStop(0,rgba(v.lifeColour,hot*v.lifeGlow*.48));halo.addColorStop(1,rgba(v.lifeColour,0));c.fillStyle=halo;c.fillRect(hx-size*2,hy-size*2,size*4,size*4);}else c.restore();continue;}
   const grad=c.createLinearGradient(0,-size*.5,0,size*.5);grad.addColorStop(0,v.lifeColour);grad.addColorStop(.58,rgba(v.lifeColour,.88));grad.addColorStop(1,rgba(v.lifeColour,.22));c.fillStyle=grad;c.shadowColor=v.lifeColour;c.shadowBlur=hot*v.lifeGlow*11;
   c.beginPath();c.moveTo(bend,-size*.48);c.bezierCurveTo(size*.16+bend*.6,-size*.19,size*.46+bend*.3,-size*.02,size*.45,size*.17);c.quadraticCurveTo(size*.17,size*.42,-bend*.25,size*.46);c.quadraticCurveTo(-size*.17,size*.42,-size*.45,size*.17);c.bezierCurveTo(-size*.46+bend*.3,-size*.02,-size*.16+bend*.6,-size*.19,bend,-size*.48);c.closePath();c.fill();
   if(size>7&&v.lifeGlyph>.1){c.strokeStyle=rgba('#f5c3bf',.5*v.lifeGlyph);c.lineWidth=.6;c.beginPath();c.moveTo(bend*.65,-size*.28);c.lineTo(size*.26,size*.15);c.lineTo(-size*.26,size*.15);c.closePath();c.stroke();}c.restore();
  }c.shadowBlur=0;c.restore();
  const live=drawExposure(v,snap,g),pitches=live.map(note=>api.noteName(note.midi)).join(' ');
  const tally=`● ${live.length} ${live.length===1?'NOTE':'NOTES'}`;
  label(c,live.length&&r.w>=335?`${pitches}   ${tally}`:tally,r.x+r.w-10,r.y+17,live.length?'#fff5d9':'#8594a4',r.w<380?9:11,'right');
  for(const[dx,dy]of[[0,0],[1,0],[0,1],[1,1]]){const x=g.x+g.w*dx,y=g.y+g.h*dy,dirx=dx?-1:1,diry=dy?-1:1;line(c,[[x,y+diry*13],[x,y],[x+dirx*13,y]],rgba(v.lifeColour,.7),1);}
  const names=['RESEED','CLEAR','STEP +'];for(let i=0;i<3;i++){const x=r.x+i*r.w/3+6,y=r.y+r.h-36,w=r.w/3-12;c.strokeStyle=rgba(v.lifeColour,.4);c.lineWidth=.7;c.strokeRect(x,y,w,25);label(c,names[i],x+w/2,y+13,rgba(v.lifeColour,.8),9,'center');}label(c,`FC ${(modulation?.cutoff||api.state.sound.cutoff).toFixed(0)} Hz · I ${(modulation?.index??api.state.sound.index).toFixed(2)}`,r.x+r.w/2,r.y+r.h-49,rgba('#aab5c7',.7),8,'center');
 }
 return{frame(time,dt){t=time;reducedMotion=api.reducedMotion;surface.resize();panes();const w=surface.width,h=surface.height,v={...definition.defaultAppearance,...api.state.appearance},snap=api.audio.snapshot();if(backdrop.width!==surface.canvas.width||backdrop.height!==surface.canvas.height){backdrop.width=surface.canvas.width;backdrop.height=surface.canvas.height;bg.setTransform(surface.dpr,0,0,surface.dpr,0,0);}bg.fillStyle=v.background;bg.fillRect(0,0,w,h);c.clearRect(0,0,w,h);{// The left field is a sheet of film on a viewing box: lit from behind, darker at its edges, with the film's own border, notch and exposure marks.
    const f=layout.left,fx=f.x+4,fy=f.y+52,fw=f.w-8,fh=f.h-92,light=bg.createRadialGradient(fx+fw*.5,fy+fh*.46,0,fx+fw*.5,fy+fh*.5,Math.hypot(fw,fh)*.62);light.addColorStop(0,rgba(v.xrayMid,.3));light.addColorStop(.55,rgba(v.xrayShadow,.42));light.addColorStop(1,rgba(v.xrayShadow,.08));bg.save();bg.beginPath();bg.roundRect(fx,fy,fw,fh,14);bg.clip();bg.fillStyle=light;bg.fillRect(fx,fy,fw,fh);
    for(let i=0;i<5;i++){const y=fy+fh*(.12+i*.19),band=bg.createLinearGradient(0,y-fh*.07,0,y+fh*.07);band.addColorStop(0,rgba(v.cellColour,0));band.addColorStop(.5,rgba(v.cellColour,.022));band.addColorStop(1,rgba(v.cellColour,0));bg.fillStyle=band;bg.fillRect(fx,y-fh*.07,fw,fh*.14);}bg.restore();
    bg.strokeStyle=rgba(v.cellColour,.28);bg.lineWidth=1;bg.beginPath();bg.roundRect(fx+.5,fy+.5,fw-1,fh-1,14);bg.stroke();bg.strokeStyle=rgba(v.cellColour,.1);bg.beginPath();bg.roundRect(fx+7.5,fy+7.5,fw-15,fh-15,9);bg.stroke();
    bg.fillStyle=v.background;bg.beginPath();bg.arc(fx+fw-26,fy,7,0,Math.PI);bg.fill();bg.fillStyle=rgba(v.cellColour,.55);for(let i=0;i<4;i++)bg.fillRect(fx+18+i*7,fy+fh-17,3,7);label(bg,'L',fx+18,fy+24,rgba(v.cellColour,.6),13);label(bg,'CULTURE 0'+((generation%9)+1)+' · 70 kV',fx+fw-18,fy+fh-13,rgba(v.cellColour,.4),8,'right');}if(renderer&&(lastW!==w||lastH!==h)){renderer.setSize(w,h,false);camera.left=-w/2;camera.right=w/2;camera.top=h/2;camera.bottom=-h/2;camera.updateProjectionMatrix();lastW=w;lastH=h;}
   const manualGate=!api.state.playing&&bodies.some(gathering);if(manualGate){const interval=60/api.state.bpm/4*Math.max(1,api.state.sound.lifeDivision);if(manualNext===null)manualNext=snap.time+interval;if(snap.time>=manualNext){evolve(snap.time);manualNext=snap.time+interval;}}else manualNext=null;
   while(pending.length&&pending[0].when<=snap.time){const event=pending.shift();board=event.cells;generation=event.generation;births=event.births;chord=event.notes;lastBirthTime=event.when;dying=event.deaths.map(i=>({i,at:event.when}));modulation=event.patch;api.audio.configure(modulation);}for(const id of paintIds)if(!api.state.hold&&!snap.voices.some(v=>v.id===id)&&![...contacts.keys()].some(key=>'life-paint-'+key===id))paintIds.delete(id);
   placeLife(v,snap);
   const tags=drawBodies(v,snap,dt);
   drawLife(v,snap);
   const r=layout.left;c.save();c.beginPath();c.rect(r.x,r.y,r.w,r.h);c.clip();for(let y=r.y+64;y<r.y+r.h-36;y+=v.rasterPitch){c.fillStyle=rgba('#01030b',v.scanlines);c.fillRect(r.x,y,r.w,.8);}for(let i=0;i<28;i++){const phase=(reducedMotion?0:Math.floor(t*3))+i*19,x=r.x+((Math.sin(phase*7.13)*.5+.5)*r.w),y=r.y+70+((Math.sin(phase*3.17)*.5+.5)*(r.h-115));c.fillStyle=rgba(v.xrayMid,v.packetNoise*(.05+clamp(snap.rms*3)*.3));c.fillRect(x,y,2+i%5*3,1+i%3);}
   drawContactTags(v,tags);
   c.restore();label(c,api.noteName(selected),r.x+10,r.y+29,v.cellColour,25);label(c,`A ${(api.state.sound.attack*1000).toFixed(0)}ms / R ${api.state.sound.release.toFixed(2)}s`,r.x+r.w-10,r.y+28,rgba(v.cellColour,.6),9,'right');label(c,r.w<265?'SLIDE ↕ TO STEER NOTES':'HOLD TO GATHER  ·  SLIDE ↕ TO STEER BIRTH NOTES',r.x+10,r.y+r.h-17,rgba(v.cellColour,.82),r.w<330?8:10);},
  setPlaying(playing){manualNext=null;if(!playing){pending.length=0;future=board.slice();futureGeneration=generation;}},onStep(step,when){if(step%Math.max(1,Math.round(api.state.sound.lifeDivision))===0)evolve(when);},update(){modulation=lifeModulation(board.reduce((a,b)=>a+b,0),births.length,COLS*ROWS,api.state.sound.lifeDepth,api.state.sound);api.audio.configure(modulation);},cancel(){for(const[id,q]of contacts){if(q.body){q.body.pointer=null;q.body.latched=false;q.body.cancelled=true;cancelNote(q.body.id);}cancelNote('life-paint-'+id);}contacts.clear();for(const id of paintIds)cancelNote(id);for(const b of bodies){b.latched=false;b.cancelled=true;cancelNote(b.id);}resetGeneration();manualNext=null;},getData(){return{board:Array.from(board),generation};},setData(data){if(Array.isArray(data?.board)&&data.board.length===COLS*ROWS){board=Uint8Array.from(data.board,v=>v?1:0);}generation=Math.max(0,Math.round(data?.generation||0));resetGeneration();},destroy(){unbind();for(const[id,q]of contacts){if(q.body)cancelNote(q.body.id);cancelNote('life-paint-'+id);}for(const id of paintIds)cancelNote(id);for(const b of bodies)cancelNote(b.id);if(renderer){geometry.dispose();material.dispose();lifeGeometry.dispose();lifeMaterial.dispose();renderer.dispose();renderer.forceContextLoss();}surface.destroy();wrapper.remove();}}
}
