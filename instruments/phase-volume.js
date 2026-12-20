import * as THREE from '../vendor/three.module.min.js';
import {TAU,clamp,lerp,rgba,createSurface,bindPointers,label,line} from './kit.js';
import {crystalGeometry,drawCrystalBack,drawCrystalFront,drawReflection,reflectionColour} from './phase-crystal.js';

export const definition={
  id:'phase-volume',name:'Phase Volume',batch:4,layoutMode:'single',
  theme:{bg:'#05070a',fg:'#f2f4ee',accent:'#a8dfff',muted:'#8c949c'},
  defaultSound:{waveform:'sawtooth',attack:.009,decay:.21,sustain:.58,release:.48,cutoff:3600,resonance:1,gain:.68,ratio:1.5,index:.75,glide:.035,echo:.09},
  defaultAppearance:{guideOpacity:.7,phosphor:.85,persistence:.7,phaseSamples:1050,phaseDotSize:2.6,phasePitch:4,phaseDepth:.85,phaseAngle:-.48,phaseTilt:.55,phaseSlices:12,phaseDelay:.025,phaseColour:'#a8dfff',background:'#05070a',crystal:.8,dispersion:.6},
  soundControls:[
    {key:'ratio',label:'Frequency ratio',min:.25,max:8,step:.25,unit:'×',section:'Oscillator relationship',description:'Modulator/carrier ratio; also the horizontal axis of the playing surface.'},
    {key:'index',label:'Modulation index',min:0,max:10,step:.05,section:'Oscillator relationship',description:'FM depth, shown by deformation of the phase-space trace.'},
    {key:'glide',label:'Pitch glide',min:.003,max:.3,step:.005,unit:'s',section:'Voice',description:'Pitch transition time between held keyboard notes.'}
  ],
  appearanceControls:[
    {key:'guideOpacity',label:'Engraved scales',min:.05,max:.8,step:.01,section:'Plot',description:'Visibility of the carrier and modulator scales engraved on the glass edges.'},
    {key:'phosphor',label:'Phosphor glow',min:0,max:1.5,step:.05,section:'Phosphor',description:'Local glow around each phase-volume dot.'},
    {key:'persistence',label:'Trace persistence',min:0,max:1,step:.05,section:'Phosphor',description:'Visibility of delayed signal slices behind the current carrier/modulator curve.'},
    {key:'phaseSamples',label:'Phase samples',min:200,max:1400,step:50,section:'Phase plot',description:'Number of points used to plot the carrier/modulator relationship.'},
    {key:'phaseDotSize',label:'Phase dot size',min:.6,max:3.5,step:.1,unit:'px',section:'Phase plot',description:'Size of individual points in the blue phase plot.'},
    {key:'phasePitch',label:'Phase grid pitch',min:2,max:10,step:.5,unit:'px',section:'Phase plot',description:'Spacing of the fixed dot grid used to sample the phase-space figure.'},
    {key:'phaseDepth',label:'Phase depth',min:0,max:1,step:.05,section:'Phase plot',description:'Separation of time-delay slices and quarter-cycle carrier depth.'},
    {key:'phaseSlices',label:'Depth slices',min:2,max:16,step:1,section:'Phase plot',description:'Number of delayed carrier/modulator sample planes in the volume.'},
    {key:'phaseDelay',label:'Slice delay',min:0,max:.08,step:.005,unit:'cyc',section:'Phase plot',description:'Time lag between carrier and modulator samples in successive depth slices, measured in carrier cycles.'},
    {key:'phaseTilt',label:'Plot tilt',min:-1.2,max:1.2,step:.05,unit:'rad',section:'Phase plot',description:'Vertical viewing angle that reveals separation between delayed sample planes.'},
    {key:'phaseAngle',label:'Plot rotation',min:-1.5,max:1.5,step:.05,unit:'rad',section:'Phase plot',description:'Viewing angle of the phase-space figure; does not change pitch.'},
    {key:'crystal',label:'Glass block',min:0,max:1,step:.05,section:'Glass',description:'Presence of the glass block, its lit base and plinth around the figure.'},
    {key:'dispersion',label:'Dispersion',min:0,max:1,step:.05,section:'Glass',description:'Colour splitting along the glass edges and around each engraved point.'},
    {key:'phaseColour',label:'Phase colour',kind:'color',section:'Palette',description:'Colour of the dotted carrier/modulator plot.'},
    {key:'background',label:'Plot background',kind:'color',section:'Palette',description:'Background colour of the phase-volume surface.'}
  ]
};

function plotGeometry(width,height){const top=64,bottom=Math.max(top+55,height-80);return{y:(top+bottom)/2,top,bottom};}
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
export function phasePoint(theta,ratio,index,waveform='sine'){
  // The audio engine adds fc*index*sin(fm*t) to carrier frequency. Integrating
  // it gives this phase, with both oscillators beginning at phase zero.
  const mod=Math.sin(theta*ratio),phase=theta+index/ratio*(1-Math.cos(theta*ratio)),osc=oscillatorPoint(phase,waveform);
  return{carrier:osc.value,mod,derivative:osc.slope*(1+index*mod)/(osc.maxSlope*(1+index)),quadrature:oscillatorPoint(phase+Math.PI*.5,waveform).value};
}

const SHADOW='phase-shadow';
const isShadow=voice=>voice.id.startsWith(SHADOW);
const stepLength=api=>15/api.state.bpm;
const shadowSound=(sound,source=sound)=>({...sound,waveform:'sine',ratio:source.ratio,index:source.index*.52,attack:.017,
  decay:.16,sustain:.68,release:Math.min(.18,sound.release),velocity:.69,pan:.35});

// An octave answer follows the actual FM settings the lead visited. Keep one
// wake-up for the next change, independent of the drawing frame rate.
export function createPhasePlayer(api){
  let lead=null,shadow=null,selected=api.quantize(0),timer=null,reply=null;
  const history=[];
  const cancelNote=api.noteCancel||api.noteOff;
  function closeShadow(){
    clearTimeout(timer);timer=null;
    if(reply)cancelNote(SHADOW);
    reply=null;history.length=0;
  }
  function replay(){
    clearTimeout(timer);timer=null;
    if(!shadow?.steps)return;
    const now=api.audio.now,readTime=now-shadow.delay;
    // Coalesce missed samples after a stall instead of replaying a burst.
    let next=0;
    while(next<history.length&&history[next].time<=readTime)next++;
    const sample=history[next-1]||reply;
    if(sample){
      const sound=shadowSound(api.state.sound,sample);
      (reply?api.noteUpdate:api.noteOn)(SHADOW,sample.midi+12,sound);
      reply=sample;
    }
    if(next<history.length)timer=setTimeout(replay,Math.max(5,(history[next].time-readTime)*1000));
  }
  function remember(){
    if(!shadow?.steps)return;
    const time=api.audio.now,{ratio,index}=api.state.sound,last=history.at(-1);
    if(last?.midi!==selected||last.ratio!==ratio||last.index!==index){
      // Bound high-rate stylus input without moving the first attack later.
      if(last&&time-last.time<.008)history[history.length-1]={time:last.time,midi:selected,ratio,index};
      else history.push({time,midi:selected,ratio,index});
      // Three sixteenths at the slowest transport setting (40 BPM).
      while(history.length>2&&history[1].time<time-1.125)history.shift();
    }
    // setSound broadcasts the lead patch to every voice. Restore the older
    // settings on this one source immediately, even while waiting for a change.
    replay();
  }
  function spread(p){
    shadow.nx=p.nx;shadow.ny=p.ny;
    const gap=Math.abs(p.nx-lead.nx);
    // A single pointer can follow the actual engraved notches, even when
    // the glass occupies only a small part of a wide desktop.
    const steps=lead.grip
      ?clamp(Math.round(3*Math.hypot(p.x-lead.x,p.y-lead.y)/lead.grip.travel),0,3)
      :gap<.075?0:gap<.25?1:gap<.45?2:3;
    if(steps===shadow.steps)return;
    shadow.steps=steps;shadow.delay=steps*stepLength(api);
    if(steps)remember();else closeShadow();
  }
  function modulate(p){
    lead.nx=p.nx;lead.ny=p.ny;
    const ratio=Math.round(clamp((p.nx-.04)/.92)*31+1)/4,index=Math.round(clamp((.87-p.ny)/.75)*200)/20;
    if(ratio!==api.state.sound.ratio||index!==api.state.sound.index){
      api.setSound({ratio,index});remember();
    }
  }
  function observe(snap){
    const voice=snap.voices.filter(v=>!isShadow(v)&&v.level>.001).sort((a,b)=>b.started-a.started)[0];
    if(voice&&voice.midi!==selected){selected=voice.midi;remember();}
    return voice;
  }
  function down(p,grip=null){
    if(shadow)return false;
    if(!lead){
      const snap=api.audio.snapshot();
      observe(snap);
      // A fading note is not a held key. Repeated taps must rearticulate.
      const ownsVoice=!snap.voices.some(v=>!isShadow(v)&&v.gate);
      lead={id:p.id,nx:p.nx,ny:p.ny,x:p.x,y:p.y,ownsVoice,grip};
      if(!grip)modulate(p);
      if(ownsVoice)api.noteOn('phase-'+p.id,selected,api.state.sound);
      if(!grip)return;
    }
    shadow={id:p.id,steps:0,delay:0};
    spread(p);
  }
  function move(p){
    if(p.id===shadow?.id)spread(p);
    else if(p.id===lead?.id)modulate(p);
  }
  function end(p,cancelled=false){
    if(p.id===lead?.id||p.id===shadow?.id){
      closeShadow();shadow=null;
    }
    if(p.id===lead?.id){
      if(lead.ownsVoice)(cancelled?cancelNote:api.noteOff)('phase-'+lead.id);
      lead=null;
      if(!cancelled)api.save();
    }
  }
  return {down,move,end,observe,update:remember,cancel(){if(lead)end(lead,true);},
    get lead(){return lead;},get shadow(){return shadow;},get selected(){return selected;},get reply(){return reply;}};
}

// Each octave reply arrives two sixteenths after its call. The last three
// steps stay empty to let the sound decay before the downbeat.
const phrase=[
  [0,0,2.8,1],[2,0,1.1,.92,true],[4,4,1.25,.76],[5,5,1.1,.64],
  [7,5,1,.78,true],[8,2,2.7,.93],[10,2,1.35,.95,true],[12,4,1.6,.8]
];
export function phaseStep(api,step,when,manual){
  for(const [at,degree,length,velocity,answer]of phrase){
    if(at!==step||(answer&&manual))continue;
    const sound=answer?shadowSound(api.state.sound):api.state.sound;
    api.audio.pulse((answer?SHADOW:'phase-step')+'-'+step,api.quantize(degree,answer?1:0),
      {...sound,velocity:velocity*(sound.velocity??1)},when,stepLength(api)*length);
  }
}

export function mount(host,api){
  const wrapper=document.createElement('div');wrapper.style.cssText='position:absolute;inset:0;overflow:hidden;';host.append(wrapper);
  const baseCanvas=document.createElement('canvas');baseCanvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;';wrapper.append(baseCanvas);const bg=baseCanvas.getContext('2d');
  const surface=createSurface(wrapper,{label:'Phase volume. Drag across for frequency ratio and up for modulation. Pull a second finger sideways, or drag the amber diamond, to delay the octave shadow. Keyboard notes select pitch.'});
  surface.canvas.style.cssText+='position:relative;z-index:2;';
  const c=surface.ctx,player=createPhasePlayer(api);
  let renderer=null,scene,camera,points,geometry,material,positions,alpha,shade,lastW=0,lastH=0;
  let grip=null,opening=0;
  const maxSamples=1400,maxPoints=maxSamples*16;
  try{
    renderer=new THREE.WebGLRenderer({alpha:true,premultipliedAlpha:true,antialias:false,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.6));renderer.setClearColor(0,0);renderer.outputColorSpace=THREE.SRGBColorSpace;
    renderer.domElement.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:1;';wrapper.insertBefore(renderer.domElement,surface.canvas);
    scene=new THREE.Scene();camera=new THREE.OrthographicCamera(-1,1,1,-1,.1,2000);camera.position.z=700;
    geometry=new THREE.BufferGeometry();positions=new Float32Array(maxPoints*3);alpha=new Float32Array(maxPoints);shade=new Float32Array(maxPoints);geometry.setAttribute('position',new THREE.BufferAttribute(positions,3).setUsage(THREE.DynamicDrawUsage));geometry.setAttribute('alpha',new THREE.BufferAttribute(alpha,1).setUsage(THREE.DynamicDrawUsage));geometry.setAttribute('shade',new THREE.BufferAttribute(shade,1).setUsage(THREE.DynamicDrawUsage));
    // Keep the etched core sharp at every depth. Only the foreground and
    // the audible return catch the broad halo of the lamp.
    material=new THREE.ShaderMaterial({
      transparent:true,depthWrite:false,depthTest:false,
      uniforms:{colour:{value:new THREE.Color()},reflection:{value:new THREE.Color(reflectionColour)},size:{value:2},glow:{value:.5},split:{value:.6}},
      vertexShader:`
        attribute float alpha, shade;
        uniform float size;
        varying float a, tone;
        void main(){
          a=alpha; tone=shade;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
          gl_PointSize=size*(abs(shade)>.9?1.:.58);
        }`,
      fragmentShader:`
        uniform vec3 colour, reflection;
        uniform float glow, split;
        varying float a, tone;
        void main(){
          vec2 q=(gl_PointCoord-.5)*2.;
          float rr=dot(q,q),core=1.-smoothstep(.035,.19,rr);
          float halo=exp(-rr*3.8)*glow*(abs(tone)>.9?.67:.2);
          vec3 tint=tone<0.?reflection:mix(colour*vec3(.32,.54,.85),colour,tone);
          tint+=vec3(-q.x,0.,q.x)*.18*split;
          gl_FragColor=vec4(mix(tint,vec3(1.),core*max(0.,tone-.7)),a*min(1.,core+halo));
          #include <colorspace_fragment>
        }`
    });
    points=new THREE.Points(geometry,material);points.frustumCulled=false;scene.add(points);
  }catch{renderer?.dispose();renderer=null;}
  const unbind=bindPointers(surface.canvas,{
    down:p=>player.down(p,grip&&Math.hypot(p.x-grip.x,p.y-grip.y)<20?grip:null),
    move:player.move,up:p=>player.end(p),cancel:p=>player.end(p,true)
  });
  function figure(w,h,v){
    // Scale and rotation shared by the engraved figure and the glass around it.
    const pg=plotGeometry(w,h),ca=Math.cos(v.phaseAngle),sa=Math.sin(v.phaseAngle),ct=Math.cos(v.phaseTilt),st=Math.sin(v.phaseTilt),sx=Math.min(w*.36,(pg.bottom-pg.top)*.52)/Math.max(1,Math.abs(ca)+v.phaseDepth*1.25*Math.abs(sa)),sy=(pg.bottom-pg.top)*.32,depth=Math.min(sx,sy)*v.phaseDepth;
    const zBound=depth*(.46+.625*Math.min(1.5,v.phaseDelay/.025)),xBound=sx*Math.abs(ca)+zBound*Math.abs(sa),yBound=sy*Math.abs(ct)+(zBound*Math.abs(ca)+sx*Math.abs(sa))*Math.abs(st),fit=Math.min(1,w*.44/Math.max(1,xBound),(pg.bottom-pg.top)*.42/Math.max(1,yBound))*.84;
    return{cx:w*.5,cy:pg.y-(pg.bottom-pg.top)*.03,pg,ca,sa,ct,st,sx,sy,depth,zBound,fit};
  }
  function backdrop(w,h,v,k,level){
    const bw=Math.round(w*surface.dpr),bh=Math.round(h*surface.dpr);if(baseCanvas.width!==bw||baseCanvas.height!==bh){baseCanvas.width=bw;baseCanvas.height=bh;}
    bg.setTransform(surface.dpr,0,0,surface.dpr,0,0);drawCrystalBack(bg,w,h,k,v,level);
  }
  const cells=new Set(),carriers=new Float32Array(maxSamples);
  function phaseTrace(w,h,v,g,level,amount,light){
    const count=Math.round(v.phaseSamples),layers=Math.round(v.phaseSlices),pitch=v.phasePitch;
    const {ratio,index,waveform}=api.state.sound,{cx,cy,ca,sa,ct,st,sx,sy,depth,fit}=g;
    const span=depth*.625*Math.min(1.5,v.phaseDelay/.025);
    const shadow=light>0?shadowSound(api.state.sound,player.reply??api.state.sound):null;
    let n=0;
    if(renderer){
      const u=material.uniforms;
      u.colour.value.set(v.phaseColour);u.glow.value=v.phosphor;
      u.size.value=v.phaseDotSize*renderer.getPixelRatio()*3.55;u.split.value=v.dispersion;
    }
    // Four cycles close every quarter-step ratio. Anchor that window so the
    // grid doesn't sparkle at an aliased carrier frequency on a held note.
    for(let i=0;i<count;i++)carriers[i]=phasePoint(i/(count-1)*TAU*4,ratio,index,waveform).carrier;
    for(let layer=layers-1;layer>=0;layer--){
      const answer=layer===layers-1&&shadow;
      if(layer&&!answer&&(!v.persistence||!amount||!v.phaseDelay))continue;
      const fraction=layer/(layers-1),lag=layer*v.phaseDelay*TAU*Math.min(1,amount*3);
      const plane=span*(.8-1.8*amount*fraction);
      const strength=answer?Math.sqrt(light):!layer?.94+level*.06:v.persistence*(.46-.25*fraction);
      const tone=answer?-1:!layer?1:.7*(1-fraction);
      // Multiple cycles can land on one grid cell. Engrave it only once per
      // plane so the older passes never burn out to solid white on a phone.
      cells.clear();
      const r=v.phaseDotSize*(answer||!layer?.63:.36);
      if(!renderer)c.fillStyle=rgba(answer?reflectionColour:v.phaseColour,strength);
      for(let i=0;i<count;i++){
        const theta=i/(count-1)*TAU*4;
        const past=answer?phasePoint(theta,shadow.ratio,shadow.index,shadow.waveform):phasePoint(theta-lag,ratio,index,waveform);
        const xx=(answer?past.carrier:carriers[i])*sx,yy=past.mod*sy,zz=past.quadrature*depth*.46+plane;
        const xr=xx*ca+zz*sa,zr=zz*ca-xx*sa,yr=yy*ct-zr*st;
        const ix=Math.round((cx+xr*fit)/pitch),iy=Math.round((cy-yr*fit)/pitch),cell=iy*65536+ix;
        if(cells.has(cell))continue;
        cells.add(cell);
        const x=ix*pitch,y=iy*pitch;
        if(renderer){
          positions[n*3]=x-w/2;positions[n*3+1]=h/2-y;positions[n*3+2]=zr*ct+yy*st;
          alpha[n]=strength;shade[n]=tone;n++;
        }else c.fillRect(x-r,y-r,r*2,r*2);
      }
    }
    if(renderer){geometry.setDrawRange(0,n);geometry.attributes.position.needsUpdate=true;geometry.attributes.alpha.needsUpdate=true;geometry.attributes.shade.needsUpdate=true;renderer.render(scene,camera);}
  }
  return{
    frame(t,dt){surface.resize();const w=surface.width,h=surface.height,v={...definition.defaultAppearance,...api.state.appearance},snap=api.audio.snapshot();c.clearRect(0,0,w,h);
      if(renderer&&(lastW!==w||lastH!==h)){renderer.setSize(w,h,false);camera.left=-w/2;camera.right=w/2;camera.top=h/2;camera.bottom=-h/2;camera.updateProjectionMatrix();lastW=w;lastH=h;}
      player.observe(snap);
      const {lead,shadow,selected}=player;
      const echo=snap.voices.filter(isShadow).reduce((a,b)=>Math.max(a,b.level),0);
      const light=clamp(echo/Math.max(.01,api.state.sound.gain*.45)),level=clamp(snap.rms*7);
      const target=shadow?shadow.steps/3:light*2/3;
      opening=api.reducedMotion?target:lerp(opening,target,1-Math.exp(-dt*22));
      if(Math.abs(target-opening)<.002)opening=target;
      const g=figure(w,h,v),k=crystalGeometry(g),clock=api.reducedMotion?0:t;
      backdrop(w,h,v,k,level);
      phaseTrace(w,h,v,g,level,shadow?opening:.38+opening*.62,light);
      drawCrystalFront(c,k,v,level,clock);
      grip=drawReflection(c,k,v,opening,shadow?Math.max(.4,light):light);
      label(c,'PHASE VOLUME / DELAY EMBEDDING',22,20,rgba(v.phaseColour,.7),w<600?8:10);
      label(c,`${api.state.sound.ratio.toFixed(2)} : 1`,22,47,v.phaseColour,w<600?22:29);
      label(c,`I ${api.state.sound.index.toFixed(2)}`,w-22,47,v.phaseColour,16,'right');
      const cue=shadow?(shadow.steps?`SHADOW +${Math.round(shadow.delay*1000)} ms`:'UNISON'):lead?'SPREAD 2 FINGERS':grip?'DRAG ◇ FOR SHADOW':'SPREAD 2 FINGERS';
      label(c,cue,w-22,20,rgba(reflectionColour,shadow?1:.85),w<600?9:10,'right');
      if(lead&&!lead.grip){
        const x=lead.nx*w,y=lead.ny*h;
        c.strokeStyle=rgba(v.phaseColour,.95);c.lineWidth=1;c.beginPath();c.arc(x,y,10,0,TAU);c.stroke();
        line(c,[[x-17,y],[x+17,y]],rgba(v.phaseColour,.65));line(c,[[x,y-17],[x,y+17]],rgba(v.phaseColour,.65));
      }
      if(shadow){
        const x=shadow.nx*w,y=shadow.ny*h;
        line(c,[[x-14,y],[x,y-14],[x+14,y],[x,y+14],[x-14,y]],reflectionColour,1.5);
      }
      const scope=snap.waveform||[],trace=[];for(let i=0;i<160;i++)trace.push([22+i/159*(w-44),h-43-(scope[Math.floor(i/160*scope.length)]||0)*24]);line(c,trace,rgba(v.phaseColour,.55),.8);
      label(c,`${api.noteName(selected)} / ${(440*2**((selected-69)/12)).toFixed(1)} Hz`,22,h-15,rgba(v.phaseColour,.7),9);label(c,`${Math.round(v.phaseSlices)} SLICES · RMS ${snap.rms.toFixed(3)}`,w-22,h-15,rgba(v.phaseColour,.55),9,'right');
    },
    onStep(step,when){phaseStep(api,step,when,!!player.shadow);},
    update:player.update,
    cancel:player.cancel,
    destroy(){unbind();player.cancel();if(renderer){geometry.dispose();material.dispose();renderer.dispose();renderer.forceContextLoss();}surface.destroy();wrapper.remove();}
  };
}
