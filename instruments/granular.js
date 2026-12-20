import * as THREE from '../vendor/three.module.min.js';
import {createSurface,bindPointers,clamp,lerp,TAU} from './kit.js';
import {splitLayout} from '../instrument-layout.js';
import {wavetableSample,wavetableCoefficients} from '../wavetable.js';

const range=(key,label,min,max,step,unit,section,description)=>({key,label,min,max,step,unit,section,description});
export const definition={
  id:'granular',name:'Past / Future',batch:3,commonSoundControls:false,
  theme:{bg:'#090a0c',fg:'#eceeea',accent:'#e7df73',muted:'#8f999f'},
  defaultSound:{grainSize:.32,density:22,pitch:0,pitchJitter:.08,position:.4,scan:.025,jitter:.01,stereo:.38,grainGain:.24,toneCutoff:3800,windowBeats:2,tablePosition:.14,tableWarp:.06,tableMix:.12,orbitRate:.09,orbitDepth:.25},
  defaultAppearance:{cloudSize:1.05,cloudDepth:1,pointSize:1.25,pointDensity:1,asciiSize:9,historyRows:18,traceWeight:1,grainGlow:.6,guideOpacity:.45},
  soundControls:[
    range('grainSize','Grain duration',.025,.65,.005,'s','Grains','Length of each windowed audio fragment.'),
    range('density','Grains per second',2,50,1,'Hz','Grains','Rate of genuinely scheduled buffer fragments.'),
    range('pitch','Pitch offset',-24,24,1,'st','Grains','Playback-rate transposition of each audio fragment.'),
    range('pitchJitter','Pitch scatter',0,12,.01,'st','Grains','Pitch variation between grains. Values below 0.2 semitones create a restrained chorus.'),
    range('position','Read position',0,1,.001,'','Buffer','Starting position within the source buffer.'),
    range('scan','Scan speed',-.3,.3,.005,'/s','Buffer','Signed speed through the recorded buffer.'),
    range('jitter','Position scatter',0,.45,.005,'','Buffer','Spread of grain start positions around the read head.'),
    range('stereo','Stereo spread',0,1,.01,'','Output','Left/right distribution of individual fragments.'),
    range('toneCutoff','Tone cutoff',600,12000,25,'Hz','Output','Low-pass filtering of both source grains and the wavetable layer.'),
    range('grainGain','Output level',.04,.4,.01,'','Output','Level before overlap compensation and the output limiter.'),
    range('windowBeats','Source cycle length',.25,4,.25,'beats','Buffer','Time each of the three source windows feeds the grain scheduler.'),
    range('tablePosition','Table position',0,1,.005,'','Wavetable','Interpolates the actual periodic wavetable mixed with every grain.'),
    range('tableWarp','Table warp',0,1,.005,'','Wavetable','Changes the Fourier spectrum of the displayed and audible table.'),
    range('tableMix','Table / buffer blend',0,1,.01,'','Wavetable','Zero is buffer grains; one is the windowed wavetable oscillator.'),
    range('orbitRate','Satellite orbit rate',.01,.8,.01,'Hz','Satellite','Rate of the satellite and its actual stereo-pan modulation.'),
    range('orbitDepth','Satellite pan depth',0,.85,.01,'','Satellite','Amount of stereo panning represented by the satellite orbit.')
  ],
  appearanceControls:[
    range('cloudSize','Cloud scale',.65,1.4,.05,'×','Grain cloud','Size of the central 3D point-cloud volume.'),
    range('cloudDepth','Cloud depth',.2,1.5,.05,'×','Grain cloud','Depth of the point cloud; grain position remains anchored.'),
    range('pointSize','Point size',.5,3,.1,'px','Grain cloud','Size of individual cloud samples.'),
    range('pointDensity','Point density',.5,1.8,.1,'×','Grain cloud','Number of samples describing the cloud surface.'),
    range('asciiSize','History character size',8,14,.5,'px','History','Monospace size of the source-amplitude history.'),
    range('historyRows','History rows',8,24,1,'','History','Maximum recorded grain entries shown on the left.'),
    range('traceWeight','Trace weight',.5,2.5,.1,'px','Waveforms','Stroke width of buffer and grain waveform traces.'),
    range('grainGlow','Event glow',0,1,.05,'','Events','Glow around active grain events, independent of text.'),
    range('guideOpacity','Cloud guides',.1,.8,.05,'','Grain cloud','Opacity of the cloud wire mesh, coordinate axes, and orbit lines.')
  ]
};

const finite=(n,f=0)=>Number.isFinite(n)?n:f;
const fract=n=>n-Math.floor(n);
const hash=n=>fract(Math.sin(n*127.1+78.233)*43758.5453);
const safe=(value,min,max,fallback)=>clamp(finite(value,fallback),min,max);
// Keep the selected source through instrument switches in this tab. It is not
// uploaded or persisted as an implicit part of a small appearance preset.
let retainedSource=null;
function text(c,s,x,y,color='#9da5a8',size=10,align='left'){c.fillStyle=color;c.font=`${size}px "SFMono-Regular",Consolas,monospace`;c.textAlign=align;c.fillText(s,x,y);}
function line(c,points,color,width=1){c.strokeStyle=color;c.lineWidth=width;c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.stroke();}
function rect(c,b,color='#41444a'){c.strokeStyle=color;c.lineWidth=.7;c.strokeRect(b.x,b.y,b.w,b.h);}

/** Hann windows have zero-valued endpoints, including at very short grains. */
export function grainWindow(amplitude=1,length=128){const data=new Float32Array(length);for(let i=0;i<length;i++)data[i]=(1-Math.cos(TAU*i/(length-1)))*.5*amplitude;return data;}

const seedHz=146.8323839587;
const laneInk=['#f2e589','#95ded1','#b7bbff'];
const seedNames=['STRIKE','BREATH','CHORD'];

/** Three cuts of the same D. Integer partials survive phase-aligned overlap. */
export function createSeedBuffer(context,seconds=6){
  const sr=context?.sampleRate||44100,length=Math.floor(sr*seconds);
  const buffer=context?context.createBuffer(2,length,sr):new AudioBuffer({numberOfChannels:2,length,sampleRate:sr});
  const size=4096,sine=Float32Array.from({length:size},(_,i)=>Math.sin(TAU*i/size));
  const fast=1-Math.exp(-TAU*2600/sr),slow=1-Math.exp(-TAU*600/sr);
  for(let channel=0;channel<2;channel++){
    const data=buffer.getChannelData(channel),side=channel?1:-1;
    let random=31337+channel,hi=0,lo=0;
    for(let i=0;i<length;i++){
      const t=i/sr,section=Math.floor(i*3/length),u=i*3/length-section;
      const phase=Math.floor((t*seedHz+.003*side)*size);
      const d=sine[phase&4095],oct=sine[(phase*2)&4095],fifth=sine[(phase*3+side*140)&4095];
      let sample;
      if(section===0){
        const age=fract(u*5),strike=Math.min(1,age*55)*Math.exp(-age*3.6);
        sample=(.41+.16*strike)*d+(.1+.07*strike)*oct+.06*fifth+(.045+.1*strike)*sine[(phase*7)&4095]+strike*.065*sine[(phase*13)&4095];
      }else if(section===1){
        random=(Math.imul(random,1664525)+1013904223)>>>0;
        const noise=random/2147483648-1;
        hi+=fast*(noise-hi);lo+=slow*(noise-lo);
        const breath=.83+.17*Math.sin(u*TAU*1.5-.9);
        sample=breath*(.355*oct+.045*sine[(phase*4)&4095]+.62*(hi-lo));
      }else{
        const swell=Math.sin(u*TAU+side*.5);
        sample=.21*d+(.15+.045*swell)*oct+(.28-.045*swell)*fifth+.09*sine[(phase*6+side*220)&4095]+.085*sine[(phase*9-side*380)&4095];
      }
      data[i]=clamp(sample,-.96,.96)*Math.min(1,u*80,(1-u)*80);
    }
  }
  return buffer;
}

export function grainPlan({duration,position,absoluteOffset,pitch,jitter,pitchJitter,stereo,panBias=0,gain,density,bufferRootShift=0},bufferDuration,index=0){
  const fixed=Number.isFinite(absoluteOffset);
  const semitones=safe(pitch,-48,48,0)+(fixed?0:(hash(index+91)*2-1)*safe(pitchJitter,0,12,0)),rate=2**((semitones+safe(bufferRootShift,-24,24,0))/12);
  const span=Math.min(safe(duration,.025,.65,.18)*rate,bufferDuration);
  // Offsets, cursor and event history all use actual buffer seconds. When a
  // transposition would cross the end of a pin, shorten it at the right edge.
  const location=fract(finite(position,.4)+(hash(index+3)*2-1)*safe(jitter,0,.45,.1));
  const offset=fixed?clamp(absoluteOffset,0,Math.max(0,bufferDuration-.001)):Math.min(location*bufferDuration,bufferDuration-span);
  const bufferLength=Math.min(span,bufferDuration-offset),actualDuration=bufferLength/rate;
  return{duration:actualDuration,bufferLength,offset,position:offset/bufferDuration,pitch:semitones,rate,pan:clamp((hash(index+17)*2-1)*safe(stereo,0,1,.7)+safe(panBias,-1,1,0),-1,1),amplitude:safe(gain,.01,.5,.2)/Math.sqrt(Math.max(1,safe(density,1,50,18)*actualDuration*.8))};
}

// The transport opens a pair of mallet strokes, draws breath, then lets the
// chord bloom. Free touches and local recordings keep their own dynamics.
export function seedAccent(position,beat){
  const phase=fract(beat/2);
  if(position<1/3)return .16+1.7*Math.exp(-phase*6)+(phase>=.5?1.32*Math.exp(-7*(phase-.5)):0);
  if(position<2/3)return .35+1.14*Math.sin(Math.PI*phase)**2;
  return .49+.68*Math.sin(Math.PI*phase)**.65;
}

// Sample the same signed columns once for the source row, cloud and history.
// Use the actual cut (including pitch and scatter), never the current playhead.
export function grainPrint(data,offset,span,duration){
  const columns=new Int8Array(33);
  if(!data?.length)return columns;
  // Print the leading 40 ms so pitch scatter cannot redraw a pin on capture.
  // Trigger on a rising zero crossing to keep periodic sounds readable.
  span=Math.min(span,.04);
  const sr=data.length/duration,start=Math.floor(offset*sr),lead=Math.floor(Math.min(.007,span*.2)*sr);
  let trigger=start;
  for(let i=start+1;i<start+lead;i++)if(data[i-1]<0&&data[i]>=0){trigger=i;break;}
  for(let i=0;i<columns.length;i++){
    const index=trigger+Math.floor((i+.5)*(span*sr-lead)/columns.length);
    const sample=data[clamp(index,0,data.length-1)];
    columns[i]=Math.round(clamp(sample*9,-4,4));
  }
  return columns;
}
function drawPrint(ctx,columns,x,y,w,h,color){
  const step=Math.min(w/columns.length,h/9),dot=Math.max(1,step*.75);
  const left=x+(w-step*(columns.length-1)-dot)/2,mid=y+(h-dot)/2;
  ctx.fillStyle=color;ctx.beginPath();
  columns.forEach((n,i)=>{
    for(let j=Math.min(0,n);j<=Math.max(0,n);j++)ctx.rect(left+i*step,mid-j*step,dot,dot);
  });
  ctx.fill();
}

// The gesture and drawn cursor use the same downward frame axis.
export function toneTableCoordinates(box,x,y){const height=Math.max(14,box.h-42);return{tableWarp:clamp((x-box.x-5)/Math.max(1,box.w-10)),tablePosition:clamp(((y-box.y-20)/height-.15)/.7)};}
export function toneTableCursor(box,position,warp){return{x:box.x+5+clamp(warp)*(box.w-10),y:box.y+20+Math.max(14,box.h-42)*(.15+clamp(position)*.7)};}

const panHitRadius=22;
const bandWidth=1.64,bandHeight=.47;
// Limit the projected ellipse, not just the hit test. Scaling its axes by
// phase keeps the orb moving smoothly through the ends of a narrow orbit.
export function satelliteTrack({cloud:b,portrait,left,right},phase,projected,radius=0){
  const cx=b.x+b.w/2,cy=b.y+b.h/2,pad=Math.max(panHitRadius,radius);
  const gap=portrait?b.w/2:Math.min(b.w/2,cx-left.x-left.w,right.x-cx);
  const dx=Math.max(0,gap-pad)*Math.abs(Math.sin(phase));
  const dy=Math.max(0,b.h/2-pad)*Math.abs(Math.cos(phase));
  return{x:cx+clamp(projected.x*b.w/2,-dx,dx),y:cy+clamp(-projected.y*b.h/2,-dy,dy)};
}

export function retainGrainClock(next,now){return Number.isFinite(next)&&next>=now?next:now+.008;}

export function grainWindowIndex(time,epoch=0,bpm=112,beats=1){return Math.floor(Math.max(0,time-epoch)/(60/safe(bpm,40,220,112)*safe(beats,.25,4,1)))%3;}

export function grainArpDegree(time,bpm=112,division=8){return[0,2,4,6][Math.floor(Math.max(0,time)*safe(bpm,40,220,112)/60*safe(division,4,16,8)/4)%4];}

function applyWindow(param,peak,when,duration){
  // A source may start one sample before its first curve value when the
  // scheduled time falls between samples. Never expose GainNode's default 1.
  param.value=0;
  param.setValueCurveAtTime(grainWindow(peak),when,duration);
}

function releaseWindow(param,now,end,level){
  if(param.cancelAndHoldAtTime)param.cancelAndHoldAtTime(now);
  else{
    // Remove the whole in-flight curve on engines without cancel-and-hold.
    param.cancelScheduledValues(0);
    param.setValueAtTime(level,now);
  }
  param.linearRampToValueAtTime(0,end);
}

/** Bounded, look-ahead scheduled grains. No timing depends on the render loop. */
export class GrainCloud{
  constructor(audio){this.audio=audio;this.buffer=null;this.pool=new Set();this.releasing=new Set();this.events=[];this.serial=0;this.destroyed=false;this.seed=11;this.tables=new Map();this.tone=null;}
  setBuffer(buffer){this.stop();this.buffer=buffer;this.events=[];}
  schedule(when,options){
    const context=this.audio.context,output=this.audio.output;if(this.destroyed||!context||!output||!this.buffer||this.pool.size+this.releasing.size>=48)return null;
    const p=grainPlan(options,this.buffer.duration,this.serial+this.seed),source=context.createBufferSource(),gain=context.createGain(),pan=context.createStereoPanner(),mix=safe(options.tableMix,0,1,0);
    when=Math.max(context.currentTime,finite(when,context.currentTime));
    const pinned=Number.isFinite(options.absoluteOffset);
    if(options.coherent){
      const rate=2**((finite(options.pitch,0)+finite(options.bufferRootShift,0))/12);
      // With a stationary cut, move the onset by at most one cycle instead of
      // moving the sample. Repeated Hann windows would otherwise phase-cancel.
      if(pinned)when+=fract((p.offset-when*p.rate)*seedHz)/(seedHz*p.rate);
      else{
        const phase=fract(when*seedHz*rate);
        const maxStart=this.buffer.duration-p.bufferLength;
        const cycle=clamp(Math.round(p.offset*seedHz-phase),0,Math.floor(maxStart*seedHz-phase));
        p.offset=clamp((cycle+phase)/seedHz,0,maxStart);
        p.position=p.offset/this.buffer.duration;
      }
      if(Number.isFinite(options.beat))p.amplitude*=seedAccent(p.position,options.beat);
    }else if(pinned&&p.duration*options.density>1){
      // A file has no known fundamental. A few milliseconds of deterministic
      // onset scatter breaks up comb cancellation without moving its pin.
      when+=hash(this.serial+17)*.007;
    }
    if(!this.tone){this.tone=context.createBiquadFilter();this.tone.type='lowpass';this.tone.Q.value=.62;this.tone.connect(output);}
    this.tone.frequency.setTargetAtTime(safe(options.toneCutoff,600,12000,3800),context.currentTime,.04);
    source.buffer=this.buffer;source.playbackRate.setValueAtTime(p.rate,when);
    applyWindow(gain.gain,p.amplitude*(1-mix),when,p.duration);
    pan.pan.setValueAtTime(p.pan,when);source.connect(gain);gain.connect(pan);pan.connect(this.tone);
    let oscillator=null,tableGain=null;
    if(mix>.001){
      const coefficients=wavetableCoefficients(options.tablePosition,options.tableWarp);let table=this.tables.get(coefficients.key);
      if(!table){table=context.createPeriodicWave(coefficients.real,coefficients.imag,{disableNormalization:true});this.tables.set(coefficients.key,table);if(this.tables.size>64)this.tables.delete(this.tables.keys().next().value);}
      oscillator=context.createOscillator();tableGain=context.createGain();oscillator.setPeriodicWave(table);
      oscillator.frequency.setValueAtTime(440*2**((finite(options.root,50)+p.pitch-69)/12),when);
      applyWindow(tableGain.gain,p.amplitude*mix*.8,when,p.duration);
      oscillator.connect(tableGain);tableGain.connect(pan);oscillator.start(when);oscillator.stop(when+p.duration+.01);
    }
    const record={id:++this.serial,when,until:when+p.duration,position:p.position,offset:p.offset,bufferLength:p.bufferLength,pitch:p.pitch,pan:p.pan,duration:p.duration,level:p.amplitude,window:Math.round(safe(options.window,0,2,0)),pinned,tableMix:mix,tablePosition:finite(options.tablePosition,.35),tableWarp:finite(options.tableWarp,.2),contactId:options.contactId==null?null:String(options.contactId),root:finite(options.root,50)};
    const node={source,gain,pan,oscillator,tableGain,record};this.pool.add(node);
    source.onended=()=>this._disconnect(node);
    source.start(when,p.offset,p.bufferLength);source.stop(when+p.duration+.01);
    this.events.push(record);if(this.events.length>180)this.events.splice(0,this.events.length-180);return record;
  }
  _disconnect(node){
    if(!this.pool.delete(node)&&!this.releasing.delete(node))return;
    node.source.onended=null;
    node.source.disconnect();node.gain.disconnect();node.pan.disconnect();
    if(node.oscillator){try{node.oscillator.stop();}catch{}node.oscillator.disconnect();node.tableGain.disconnect();}
    if(this.destroyed&&!this.pool.size&&!this.releasing.size){this.tone?.disconnect();this.tone=null;}
  }
  _canFade(){
    const ctx=this.audio.context;
    // An offline render can intentionally pause to schedule its next ramp.
    // An interrupted device cannot finish a release on time.
    return ctx&&(!ctx.state||ctx.state==='running'||(ctx.state==='suspended'&&typeof ctx.startRendering==='function'));
  }
  _stopNode(node,now){
    const e=node.record;
    if(e.when<now&&now<e.until&&this._canFade()){
      const end=Math.min(e.until,now+.008),level=e.level*Math.sin(Math.PI*(now-e.when)/e.duration)**2;
      try{
        releaseWindow(node.gain.gain,now,end,level*(1-e.tableMix));
        if(node.tableGain)releaseWindow(node.tableGain.gain,now,end,level*e.tableMix*.8);
        node.source.stop(end);node.oscillator?.stop(end);
        // Retire from scheduling now. A following stop/destroy must not
        // disconnect this pair until the audio clock finishes its ramp.
        this.pool.delete(node);this.releasing.add(node);return;
      }catch{} // Closed or unusable automation needs synchronous cleanup.
    }
    try{node.source.stop();}catch{}
    this._disconnect(node);
  }
  cancelContact(id){
    const key=String(id),now=this.audio.context?.currentTime??Infinity;
    for(const node of this.pool)if(node.record.contactId===key)this._stopNode(node,now);
    this.events=this.events.filter(e=>e.contactId!==key||e.when<=now);
    for(const e of this.events)if(e.contactId===key)e.until=Math.min(e.until,now);
  }
  stop(){
    const now=this.audio.context?.currentTime??Infinity;
    for(const node of this.pool)this._stopNode(node,now);
    if(!this._canFade())for(const node of this.releasing)this._stopNode(node,now);
    this.events=this.events.filter(e=>e.when<=now);
    for(const e of this.events)e.until=Math.min(e.until,now);
  }
  destroy(){
    this.destroyed=true;this.stop();this.events=[];this.buffer=null;this.tables.clear();
    if(!this.releasing.size){this.tone?.disconnect();this.tone=null;}
  }
}

export function mount(host,api){
  const surface=createSurface(host,{label:'Drag the timeline to scrub, the cloud to change pitch, or a source row to move its slice. Pin a row to stop it scanning.',bg:'#090a0c'}),{canvas,ctx:c}=surface;
  const cloud=new GrainCloud(api.audio),contacts=new Map(),roles=new Map();let layout,lastT=0,readHead=.4,nextTime=0,lastScheduler=0,sourceName='HARMONIC BUFFER',bufferReady=false,latch=null,destroyed=false,generation=0,wasActive=false,sourcePeaks=null,cycleEpoch=0,scheduledDensity=18,windowOffsets=[-.25,0,.31],orbitOffset=0,satellite=null,satelliteScreen=null,pendingTap=null,gestureVelocity={x:0,y:0},cloudTurn={x:0,y:0},cloudImpulse=0;
  const grainVisuals=new WeakMap();
  // One small transparent patch follows the fingers above the WebGL strip.
  // Keep it off the input path and avoid another full-stage drawing buffer.
  const overlay=document.createElement('canvas'),ink=overlay.getContext('2d');
  overlay.className='granular-contacts';overlay.setAttribute('aria-hidden','true');
  overlay.style.cssText='position:absolute;left:0;top:0;pointer-events:none;z-index:2;display:none;';
  host.append(overlay);
  let pin=null,lanes=[],internal=true;
  let webgl=null,scene=null,camera=null,cloudGroup=null,interactionShell=null,points=null,pointGeometry=null,pointMaterial=null,pointBase=null,pointAmount=0,axisMaterial=null,wireMaterial=null,bandCanvas=null,bandContext=null,bandTexture=null,bandMaterial=null,lastBand=-1,cloudViewport='';
  const buttons=document.createElement('div');buttons.className='granular-actions';buttons.style.cssText='position:absolute;left:24px;bottom:20px;display:flex;align-items:center;gap:8px;z-index:3;font:10px monospace;';
  const importButton=document.createElement('button');importButton.type='button';importButton.textContent='IMPORT AUDIO';importButton.setAttribute('aria-label','Import a local audio buffer');importButton.style.cssText='font:inherit;letter-spacing:.04em;padding:8px 11px;border:1px solid #5b5a47;color:#ddd9a0;background:#11120f;min-height:34px;';
  const sourceButton=document.createElement('button');sourceButton.type='button';sourceButton.textContent='RESET BUFFER';sourceButton.setAttribute('aria-label','Restore the internal harmonic buffer');sourceButton.style.cssText=importButton.style.cssText;
  const file=document.createElement('input');file.type='file';file.accept='audio/*';file.hidden=true;buttons.append(importButton,sourceButton,file);host.append(buttons);
  const pinButtons=laneInk.map((color,i)=>{
    const button=document.createElement('button');
    button.type='button';button.className='granular-pin';button.textContent='PIN';
    button.setAttribute('aria-label',`Pin source window ${i+1}`);
    button.style.cssText=`position:absolute;display:none;z-index:3;box-sizing:border-box;border:1px solid ${color}88;font:bold 10px monospace;padding:0;touch-action:manipulation;`;
    button.onclick=()=>togglePin(i);host.append(button);return button;
  });
  const onImport=()=>{api.audio.start();file.click();};importButton.addEventListener('click',onImport);
  const onReset=async()=>{const token=++generation;if(!await api.audio.start()||destroyed||token!==generation)return;retainedSource=null;setBuffer(createSeedBuffer(api.audio.context),'HARMONIC BUFFER');};sourceButton.addEventListener('click',onReset);
  const onFile=async()=>{const selected=file.files?.[0];if(!selected)return;const token=++generation;try{if(selected.size>64*1024*1024)throw new Error('Choose an audio file smaller than 64 MB');if(!await api.audio.start())throw new Error('Audio could not start');const decoded=await api.audio.context.decodeAudioData(await selected.arrayBuffer());if(destroyed||token!==generation)return;if(decoded.duration>120)throw new Error('Choose a source shorter than 2 minutes');const name=selected.name.replace(/\.[^.]+$/,'').slice(0,28).toUpperCase();retainedSource={buffer:decoded,name};setBuffer(decoded,name);api.toast('Audio buffer loaded');}catch(e){api.toast(e.message||'This audio format could not be decoded');}finally{file.value='';}};file.addEventListener('change',onFile);
  function sound(){return{...definition.defaultSound,...api.state.sound};}
  function appearance(){return{...definition.defaultAppearance,...api.state.appearance};}
  function bounds(){
    const w=surface.width,h=surface.height,m=Math.max(16,w*.02),panels=splitLayout(w,h,api.state.appearance,{pad:m,gap:18,stackPortrait:true}),L=panels.left,R=panels.right,portrait=!panels.wide,compact=!portrait&&h<520;
    if(portrait){
      const bottom=R.y+R.h-48,timelineY=L.y+L.h-32,cloudY=L.y+Math.max(83,L.h*.30);
      const logH=clamp(R.h*.23,56,82),logY=bottom-logH-4;
      return{w,h,m,portrait,left:{x:L.x,y:L.y+32,w:L.w,h:cloudY-L.y-32},
        right:{x:R.x,y:R.y+25,w:R.w,h:Math.max(80,logY-R.y-34)},
        cloud:{x:L.x,y:cloudY,w:L.w,h:Math.max(65,timelineY-cloudY-9)},
        timeline:{x:L.x,y:timelineY,w:L.w,h:27},
        log:{x:R.x,y:logY,w:R.w*.62,h:logH},window:{x:R.x+R.w*.66,y:logY,w:R.w*.34,h:logH}};
    }
    const timelineY=compact?h-115:h*.79,timelineH=compact?31:Math.min(62,h*.085),fieldH=timelineY-65;
    return{w,h,m,portrait,left:{x:L.x,y:L.y+30,w:L.w*.70,h:fieldH},right:{x:R.x+R.w*.30,y:R.y+30,w:R.w*.70,h:fieldH},cloud:{x:L.x+L.w*.61,y:h*.105,w:R.x+R.w*.39-(L.x+L.w*.61),h:compact?h*.49:h*.62},timeline:{x:L.x,y:timelineY,w:L.w*.91,h:timelineH},log:{x:R.x,y:timelineY,w:R.w*.65,h:compact?64:h*.18},window:{x:R.x+R.w*.70,y:timelineY,w:R.w*.30,h:compact?64:h*.18}};
  }
  function setBuffer(buffer,name){
    const replace=bufferReady;
    cloud.setBuffer(buffer);sourceName=name;internal=buffer!==retainedSource?.buffer;
    bufferReady=true;readHead=sound().position;nextTime=0;sourcePeaks=makePeaks(buffer);lanes=[];
    if(replace){pin=null;pendingTap=null;api.save();}
  }
  function makePeaks(buffer){const data=buffer.getChannelData(0),n=1024,peaks=new Float32Array(n);for(let i=0;i<n;i++){const from=Math.floor(i/n*data.length),to=Math.max(from+1,Math.floor((i+1)/n*data.length));let max=0;for(let j=from;j<to;j+=Math.max(1,Math.floor((to-from)/20)))max=Math.max(max,Math.abs(data[j]));peaks[i]=max;}return peaks;}
  function ensureBuffer(){
    if(bufferReady)return;
    if(retainedSource)setBuffer(retainedSource.buffer,retainedSource.name);
    else if(api.audio.context||typeof AudioBuffer==='function')setBuffer(createSeedBuffer(api.audio.context),'HARMONIC BUFFER');
  }
  ensureBuffer(); // Draw and pin real samples even before the audio context unlocks.
  function inBox(p,b){return p.x>=b.x&&p.x<=b.x+b.w&&p.y>=b.y&&p.y<=b.y+b.h;}
  function windowBoxes(){
    const b=layout.right,guide=layout.portrait?0:b.h*.18,step=(b.h-guide-15)/3;
    return Array.from({length:3},(_,i)=>({x:b.x,y:b.y+guide+i*step,w:b.w,h:step*.86}));
  }
  function togglePin(i){
    const lane=lanes[i];if(!lane||destroyed)return;
    pin=pin?.window===i?null:{window:i,offset:lane.offset};
    api.setStatus(pin?`W${i+1} PINNED · ${pin.offset.toFixed(3)} s`:`W${i+1} SCANNING`);
    api.save();
    if(pin){
      const q={id:'pin',role:'pin',window:i,position:lane.position,pitch:0};
      pendingTap={q,expires:performance.now()+150,until:null};
      api.audio.start().then(ok=>{if(ok&&!destroyed&&pendingTap?.q===q)schedule();});
    }else if(pendingTap?.q.role==='pin')pendingTap=null;
  }
  function contactRole(p){
    const lane=windowBoxes().findIndex(b=>inBox(p,b));
    if(lane>=0)return `future${lane}`;
    if(inBox(p,layout.window))return 'table';
    if(inBox(p,layout.timeline))return 'timeline';
    if(inBox(p,layout.left))return 'history';
    if(!inBox(p,layout.cloud))return null;
    if(!inBox(p,layout.right)&&satelliteScreen&&Math.hypot(p.x-satelliteScreen.x,p.y-satelliteScreen.y)<panHitRadius){
      // The screen-facing print is drawn in front of the orbit. Its pixels
      // stay playable even when an invisible part of the pan target crosses it.
      const b=layout.cloud,unit=b.h*camera.projectionMatrix.elements[5]*cloudGroup.scale.x/(2*camera.position.length());
      const onBand=q=>Math.abs(q.x-b.x-b.w/2)<=bandWidth*unit/2&&Math.abs(q.y-b.y-b.h/2)<=bandHeight*unit/2;
      if(!onBand(p)&&!onBand(satelliteScreen))return 'satellite';
    }
    return 'cloud';
  }
  const unbind=bindPointers(canvas,{down(p){surface.resize();layout=bounds();const role=contactRole(p);if(!role)return false;roles.set(p.id,role);setContact(p,role);api.audio.start().then(ok=>{if(ok&&!destroyed&&(contacts.has(p.id)||api.state.hold||pendingTap?.q.id===p.id)){ensureBuffer();schedule();}});},move(p){const role=roles.get(p.id);if(role)setContact(p,role);},up:release,cancel:cancelContact});
  function cloudHit(p){if(!webgl||!cloudGroup)return null;cloudGroup.updateMatrixWorld(true);camera.updateMatrixWorld(true);const box=layout.cloud,raycaster=new THREE.Raycaster();raycaster.setFromCamera(new THREE.Vector2((p.x-box.x)/box.w*2-1,1-(p.y-box.y)/box.h*2),camera);const ray=raycaster.ray.clone().applyMatrix4(new THREE.Matrix4().copy(cloudGroup.matrixWorld).invert());return ray.intersectSphere(new THREE.Sphere(new THREE.Vector3(),1.04),new THREE.Vector3());}
  function setContact(p,role){const window=role.startsWith('future')?Number(role.at(-1)):null,box=role==='table'?layout.window:role==='timeline'?layout.timeline:role==='history'?layout.left:window!==null?windowBoxes()[window]:layout.cloud,nx=clamp((p.x-box.x)/box.w,0,1),ny=clamp((p.y-box.y)/box.h,0,1),q={id:p.id,x:p.x,y:p.y,role,position:readHead,pitch:0,window};const previousContact=contacts.get(p.id);if(role==='cloud'){q.nx=nx;q.ny=ny;q.hit=previousContact&&Math.hypot(p.x-previousContact.x,p.y-previousContact.y)<.5?previousContact.hit:cloudHit(p);const dx=previousContact?(p.x-previousContact.x)/Math.max(1,box.w):0,dy=previousContact?(p.y-previousContact.y)/Math.max(1,box.h):0;gestureVelocity.x=lerp(gestureVelocity.x,dx*36,.6);gestureVelocity.y=lerp(gestureVelocity.y,dy*36,.6);cloudImpulse=Math.min(1,cloudImpulse+.18+Math.hypot(dx,dy)*6);}
    if(role==='table'){const {tableWarp:warp,tablePosition:position}=toneTableCoordinates(box,p.x,p.y);api.setSound?.({tablePosition:position,tableWarp:warp});api.setStatus(`TABLE ${position.toFixed(2)} · WARP ${warp.toFixed(2)}`);}
    else if(role==='satellite'){const angle=Math.atan2(p.y-(box.y+box.h*.5),p.x-(box.x+box.w*.5)),distance=Math.hypot(nx-.5,ny-.5),previous=contacts.get(p.id),now=api.audio.context?.currentTime||0;q.angle=previous?previous.angle+Math.atan2(Math.sin(angle-previous.pointerAngle),Math.cos(angle-previous.pointerAngle)):panPhase(now);q.pointerAngle=angle;q.startDistance=previous?.startDistance??distance;q.startDepth=previous?.startDepth??sound().orbitDepth;orbitOffset=q.angle-now*sound().orbitRate*TAU;const depth=clamp(q.startDepth+(distance-q.startDistance)*1.6,0,.85);api.setSound?.({orbitDepth:depth});api.setStatus(`PAN ORBIT ${depth.toFixed(2)}`);}
    else{
      const duration=cloud.buffer?.duration||6;
      q.position=role==='history'?1-ny:nx;
      q.pitch=role==='timeline'?0:api.quantize(Math.round((.5-ny)*14))-api.state.root;
      if(window!==null){
        const z=sound(),span=z.grainSize*2**((z.pitch+(internal?api.state.root-50:0))/12);
        q.position=clamp((p.x-box.x)/Math.max(1,box.w-pinWidth(box)-8))*Math.max(0,1-span/duration);
        q.fixed=previousContact?.fixed??(pin?.window===window);
      }else{readHead=q.position;api.setSound?.({position:readHead});}
      api.setStatus(`${(q.position*duration).toFixed(2)} s · ${q.pitch>0?'+':''}${q.pitch} st`);
    }
    contacts.set(p.id,q);latch=q;const fingers=[...contacts.values()].filter(v=>v.role==='cloud');if(fingers.length>=2){const distance=Math.hypot(fingers[0].x-fingers[1].x,fingers[0].y-fingers[1].y)/Math.max(1,layout.cloud.w);api.setSound?.({grainSize:clamp(.12+distance*.65,.08,.65),stereo:clamp(.15+distance*1.1,0,1),toneCutoff:Math.round(1400+distance*8500)});api.setStatus(`${Math.round((.12+distance*.65)*1000)} ms · WIDTH ${Math.round(clamp(.15+distance*1.1,0,1)*100)}%`);}
  }
  function release(p){
    const q=contacts.get(p.id);
    if(q?.role==='satellite')orbitOffset=q.angle-(api.audio.context?.currentTime||0)*sound().orbitRate*TAU;
    // A cancelled edit leaves both the original pin and the scan offset intact.
    if(q?.window!=null){
      if(q.fixed&&pin?.window===q.window)pin.offset=q.position*(cloud.buffer?.duration||6);
      else if(!q.fixed)windowOffsets[q.window]=q.position-readHead;
    }
    if(q&&!api.state.hold){
      const now=api.audio.context?.currentTime||0;
      pendingTap={q:{...q},expires:performance.now()+150,until:api.audio.context?.state==='running'?now+.10:null};
    }
    contacts.delete(p.id);roles.delete(p.id);if(!api.state.hold&&!contacts.size)latch=null;schedule();api.save();
  }
  function cancelContact(p){if(pendingTap?.q.id===p.id)pendingTap=null;const q=contacts.get(p.id);if(q?.role==='satellite')orbitOffset=q.angle-(api.audio.context?.currentTime||0)*sound().orbitRate*TAU;contacts.delete(p.id);roles.delete(p.id);if(latch?.id===p.id)latch=[...contacts.values()].at(-1)||null;cloud.cancelContact(p.id);if(!contacts.size&&!api.state.playing&&!(api.state.hold&&latch)){cloud.stop();nextTime=0;wasActive=false;}api.save();}
  function panPhase(time){return [...contacts.values()].find(q=>q.role==='satellite')?.angle??time*sound().orbitRate*TAU+orbitOffset;}
  function schedule(){
    if(destroyed)return;if(pendingTap?.until===null&&performance.now()>pendingTap.expires)pendingTap=null;const ctx=api.audio.context;if(!ctx||ctx.state!=='running')return;ensureBuffer();const now=ctx.currentTime;if(pendingTap?.until===null)pendingTap.until=now+.10;if(pendingTap&&pendingTap.until<=now)pendingTap=null;const z=sound(),active=api.state.playing||contacts.size>0||(api.state.hold&&latch)||pendingTap;
    if(!api.state.hold&&!contacts.size)latch=null;
    if(!active){wasActive=false;lastScheduler=now;return;}
    if(!wasActive){cycleEpoch=now+.008;lastScheduler=now;nextTime=cycleEpoch;}
    wasActive=true;
    const elapsed=clamp(now-lastScheduler,0,.1);lastScheduler=now;
    if(api.state.playing&&!api.state.hold&&![...contacts.values()].some(q=>q.window===null))readHead=fract(readHead+z.scan*elapsed);
    if(z.density!==scheduledDensity){const last=cloud.events.at(-1);nextTime=Math.max(now+.008,last?last.when+1/z.density:now+.008);scheduledDensity=z.density;}nextTime=retainGrainClock(nextTime,now);
    let safety=0;while(nextTime<now+.11&&safety++<12){
      const list=[...contacts.values()].filter(q=>!['table','satellite'].includes(q.role));
      const contact=list.length?list[cloud.serial%list.length]:(api.state.hold&&latch?latch:pendingTap?.q);
      const window=contact?.window??grainWindowIndex(nextTime,cycleEpoch,api.state.bpm,z.windowBeats);
      const direct=contact?.window!=null,head=contact&&!['table','satellite'].includes(contact.role)?contact.position:readHead;
      const position=direct?head:fract(head+windowOffsets[window]);
      const absoluteOffset=direct&&contact.fixed?position*cloud.buffer.duration:pin?.window===window?pin.offset:undefined;
      let pitch=z.pitch+(contact?.pitch||0);if(api.state.arp)pitch+=api.quantize(grainArpDegree(nextTime,api.state.bpm,api.state.arpRate))-api.state.root;
      cloud.schedule(nextTime,{
        duration:z.grainSize,position,absoluteOffset,pitch,jitter:z.jitter,pitchJitter:z.pitchJitter,stereo:z.stereo,
        panBias:Math.sin(panPhase(nextTime))*z.orbitDepth,gain:z.grainGain,density:z.density,window,contactId:contact?.id??null,
        tableMix:z.tableMix,tablePosition:z.tablePosition,tableWarp:z.tableWarp,root:api.state.root,toneCutoff:z.toneCutoff,
        coherent:internal,bufferRootShift:internal?api.state.root-50:0,beat:contact?undefined:(nextTime-cycleEpoch)*api.state.bpm/60
      });
      nextTime+=1/z.density;
    }
  }
  const timer=setInterval(schedule,25);

  function initWebGL(){
    try{
      webgl=new THREE.WebGLRenderer({alpha:true,antialias:false,premultipliedAlpha:true,powerPreference:'low-power'});webgl.setClearColor(0,0);webgl.setPixelRatio(Math.min(devicePixelRatio||1,1.5));webgl.domElement.style.cssText='position:absolute;pointer-events:none;z-index:1;';host.append(webgl.domElement);
      scene=new THREE.Scene();camera=new THREE.PerspectiveCamera(38,1,.1,30);camera.position.set(0,.18,4.8);camera.lookAt(0,0,0);cloudGroup=new THREE.Group();scene.add(cloudGroup);
      pointMaterial=new THREE.PointsMaterial({color:'#eaf1f0',size:1.25,transparent:true,opacity:.82,depthWrite:false,sizeAttenuation:false});
      axisMaterial=new THREE.LineBasicMaterial({color:'#5f9ebc',transparent:true,opacity:.38});wireMaterial=new THREE.LineBasicMaterial({color:'#e5efed',transparent:true,opacity:.17,depthWrite:false});
      const shell=new THREE.LineSegments(new THREE.WireframeGeometry(new THREE.SphereGeometry(.997,44,28)),wireMaterial);cloudGroup.add(shell);interactionShell=new THREE.LineSegments(new THREE.WireframeGeometry(new THREE.IcosahedronGeometry(1.045,2)),new THREE.LineBasicMaterial({color:'#d4e879',transparent:true,opacity:0,depthWrite:false}));cloudGroup.add(interactionShell);
      const core=new THREE.LineSegments(new THREE.WireframeGeometry(new THREE.TorusGeometry(.49,.23,16,48)),new THREE.LineBasicMaterial({color:'#f5f5e9',transparent:true,opacity:.27,depthWrite:false}));core.rotation.x=.8;core.rotation.y=.5;cloudGroup.add(core);
      for(const [from,to]of [[[-1.4,0,0],[1.4,0,0]],[[0,-1.4,0],[0,1.4,0]],[[0,0,-1.4],[0,0,1.4]]]){const g=new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...from),new THREE.Vector3(...to)]);cloudGroup.add(new THREE.Line(g,axisMaterial));}
      for(let k=0;k<2;k++){const pts=[];for(let i=0;i<=130;i++){const a=i/130*TAU;pts.push(new THREE.Vector3(Math.cos(a)*1.31,Math.sin(a)*.13,Math.sin(a)*1.08));}const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),axisMaterial);line.rotation.z=k?.47:-.37;line.rotation.x=k?.38:-.15;cloudGroup.add(line);}
      satellite=new THREE.Points(new THREE.SphereGeometry(.092,14,10),new THREE.PointsMaterial({color:'#efe898',size:2,transparent:true,opacity:.96,depthWrite:false,sizeAttenuation:false}));scene.add(satellite);
      bandCanvas=document.createElement('canvas');bandCanvas.width=560;bandCanvas.height=160;
      bandContext=bandCanvas.getContext('2d');bandTexture=new THREE.CanvasTexture(bandCanvas);
      bandTexture.colorSpace=THREE.SRGBColorSpace;bandTexture.generateMipmaps=false;bandTexture.minFilter=THREE.LinearFilter;
      bandMaterial=new THREE.SpriteMaterial({map:bandTexture,transparent:true,depthWrite:false,depthTest:false,toneMapped:false});
      const band=new THREE.Sprite(bandMaterial);band.scale.set(bandWidth,bandHeight,1);band.renderOrder=2;cloudGroup.add(band);
    }catch{webgl?.dispose();webgl?.domElement.remove();webgl=null;}
  }
  initWebGL();
  function makeCloud(density){
    const rings=Math.round(49*density),columns=132,count=rings*columns;pointBase=new Float32Array(count*3);const positions=new Float32Array(count*3);
    for(let i=0;i<rings;i++)for(let j=0;j<columns;j++){const k=(i*columns+j)*3,lat=(i+.5)/rings*Math.PI,lon=(j+(i%2)*.5)/columns*TAU;pointBase[k]=Math.sin(lat)*Math.cos(lon);pointBase[k+1]=Math.cos(lat);pointBase[k+2]=Math.sin(lat)*Math.sin(lon);}
    positions.set(pointBase);if(points){cloudGroup.remove(points);pointGeometry.dispose();}pointGeometry=new THREE.BufferGeometry();pointGeometry.setAttribute('position',new THREE.BufferAttribute(positions,3));points=new THREE.Points(pointGeometry,pointMaterial);cloudGroup.add(points);pointAmount=density;
  }
  function amplitudeCode(data,start,span,count,row=0){
    // Signed source amplitude, quantized into an ordered glyph ramp. Quiet
    // samples retain whitespace, so source dynamics remain visible as bands.
    const positive='  .,:;i1tfLCG08MW$#',negative='  .,:;l1frxcg08mw&%';let code='';for(let j=0;j<count*2;j++){const q=fract(start+fract(j/(count*2)+row*.173)*span),sample=data?data[Math.floor(q*(data.length-1))]:0,ramp=sample>=0?positive:negative,level=Math.pow(clamp(Math.abs(sample)*3.6,0,1),.73);code+=ramp[Math.min(ramp.length-1,Math.floor(level*ramp.length))];}return code;
  }
  function sourceLevel(data,start,span){if(!data)return 0;let sum=0;for(let j=0;j<24;j++){const sample=data[Math.floor(fract(start+j/24*span)*(data.length-1))];sum+=sample*sample;}return Math.sqrt(sum/24);}
  function visualFor(e){
    let cached=grainVisuals.get(e);
    if(!cached){
      const data=cloud.buffer?.getChannelData(0),duration=cloud.buffer?.duration||6;
      cached={codes:new Map(),print:grainPrint(data,e.offset,e.bufferLength,duration),energy:sourceLevel(data,e.offset/duration,e.bufferLength/duration)};
      grainVisuals.set(e,cached);
    }
    return cached;
  }
  function prepareLanes(now){
    const z=sound(),duration=cloud.buffer?.duration||6;
    const current=cloud.events.findLast(e=>e.when<=now&&e.until>now);
    lanes=windowOffsets.map((relative,window)=>{
      const edit=[...contacts.values()].find(q=>q.window===window);
      const pinned=pin?.window===window;
      if(!edit&&current?.window===window&&pinned===current.pinned&&(!pinned||current.offset===pin.offset))return current;
      const position=edit?.position??fract(readHead+relative);
      const absoluteOffset=pinned?(edit?position*duration:pin.offset):undefined;
      const plan=grainPlan({duration:z.grainSize,position,absoluteOffset,pitch:z.pitch+(edit?.pitch||0),jitter:0,pitchJitter:0,bufferRootShift:internal?api.state.root-50:0},duration);
      return {...plan,window,pinned};
    });
  }
  function cloudCut(active){return active.at(-1)||lanes[pin?.window??0];}
  function grainCode(e,count,row){const cached=visualFor(e),key=`${count}:${row}`;if(!cached.codes.has(key)){const duration=cloud.buffer?.duration||6;cached.codes.set(key,amplitudeCode(cloud.buffer?.getChannelData(0),e.offset/duration,e.bufferLength/duration,count,row));while(cached.codes.size>32)cached.codes.delete(cached.codes.keys().next().value);}return cached.codes.get(key);}
  function updateBand(t,active){
    const e=cloudCut(active),print=visualFor(e).print;
    const key=e.window+':'+print.join(',');
    if(lastBand===key)return;lastBand=key;
    const ctx=bandContext;
    ctx.clearRect(0,0,560,160);ctx.fillStyle='rgba(6,12,16,.94)';ctx.fillRect(0,0,560,160);
    drawPrint(ctx,print,16,8,528,144,laneInk[e.window]);
    bandTexture.needsUpdate=true;
  }
  const projected=new THREE.Vector3();
  function fitSatellite(b,phase){
    projected.copy(satellite.position).project(camera);
    const radius=satellite.geometry.parameters.radius*satellite.scale.x;
    const distance=camera.position.distanceTo(satellite.position);
    const pixels=radius*b.h*camera.projectionMatrix.elements[5]*.6/(distance-radius)+2;
    satelliteScreen=satelliteTrack(layout,phase,projected,pixels);
    projected.x=(satelliteScreen.x-b.x)/b.w*2-1;
    projected.y=1-(satelliteScreen.y-b.y)/b.h*2;
    satellite.position.copy(projected.unproject(camera));
  }
  function drawCloud(t,snap,v){
    const b=layout.cloud,now=snap.time,active=cloud.events.filter(e=>e.when<=now&&e.until>now),ambient=api.reducedMotion?0:t;if(webgl){
      if(!pointBase||pointAmount!==v.pointDensity)makeCloud(v.pointDensity);const data=pointGeometry.attributes.position.array;
      for(let i=0;i<pointBase.length;i+=3){const x=pointBase[i],y=pointBase[i+1],z=pointBase[i+2],latitude=(y+1)*.5;let bump=0;for(const e of active){const d=latitude-e.position,env=Math.sin(Math.PI*(now-e.when)/e.duration);bump+=Math.exp(-d*d*75)*env*(.018+Math.abs(e.pitch)*.002);}
        let attractionX=0,attractionY=0,attractionZ=0;for(const q of contacts.values())if(q.role==='cloud'){const gx=q.hit?.x??(q.nx-.5)*2,gy=q.hit?.y??(.5-q.ny)*2,gz=q.hit?.z??.7,d=(x-gx)**2+(y-gy)**2+(z-gz)**2,influence=Math.exp(-d*5);bump+=influence*.23;attractionX+=(gx-x)*influence*.34;attractionY+=(gy-y)*influence*.34;attractionZ+=(gz-z)*influence*.34;}const r=1+Math.min(.32,bump)+Math.sin(y*5+ambient*.24)*.01;data[i]=x*r+attractionX;data[i+1]=y*r+attractionY;data[i+2]=z*r+attractionZ;
      }
      pointGeometry.attributes.position.needsUpdate=true;pointMaterial.size=v.pointSize;pointMaterial.opacity=.68+cloudImpulse*.14+clamp(Math.sqrt(snap.rms||0)*.5,0,.24);axisMaterial.opacity=v.guideOpacity*.85;wireMaterial.opacity=.035+v.guideOpacity*.11;cloudGroup.scale.set(v.cloudSize,v.cloudSize,v.cloudSize*v.cloudDepth);cloudGroup.rotation.set(.18+cloudTurn.x,ambient*.035+cloudTurn.y,-.13);interactionShell.rotation.y=-ambient*.06;interactionShell.material.opacity=cloudImpulse*.32;interactionShell.scale.setScalar(1+cloudImpulse*.08);updateBand(t,active);const z=sound(),phase=panPhase(now);satellite.position.set(Math.sin(phase)*1.32*v.cloudSize,Math.cos(phase)*.33*v.cloudSize,Math.cos(phase)*1.05*v.cloudSize);satellite.scale.setScalar(.85+z.orbitDepth*.7);
      const el=webgl.domElement;el.style.left=`${b.x}px`;el.style.top=`${b.y}px`;el.style.width=`${b.w}px`;el.style.height=`${b.h}px`;const viewport=`${b.w}:${b.h}:${webgl.getPixelRatio()}`;
      if(cloudViewport!==viewport){
        webgl.setSize(b.w,b.h,false);camera.aspect=b.w/b.h;camera.updateProjectionMatrix();camera.updateMatrixWorld();cloudViewport=viewport;
      }
      fitSatellite(b,phase);webgl.render(scene,camera);
    }else{
      const radius=Math.min(b.w,b.h)*.37*v.cloudSize;c.save();c.translate(b.x+b.w*.5,b.y+b.h*.5);for(let i=0;i<40;i++){const y=(i/39-.5)*radius*2,rr=Math.sqrt(Math.max(0,radius*radius-y*y));for(let j=0;j<100;j++){const th=j/100*TAU+ambient*.035,x=Math.cos(th)*rr,z=Math.sin(th)*rr;c.fillStyle=`rgba(225,235,232,${.4+(z/radius+1)*.28})`;c.fillRect(x,y+z*.18*v.cloudDepth,v.pointSize,v.pointSize);}}c.restore();
      const e=cloudCut(active),w=radius*1.58,h=w*.29,x=b.x+(b.w-w)/2,y=b.y+(b.h-h)/2;
      c.fillStyle='#0c1115';c.fillRect(x,y,w,h);drawPrint(c,visualFor(e).print,x,y,w,h,laneInk[e.window]);
    }
    if(satelliteScreen&&(layout.portrait||layout.h>=520))text(c,`PAN ${(Math.sin(panPhase(now))*sound().orbitDepth).toFixed(2)} · ${sound().orbitRate.toFixed(2)} Hz`,b.x+b.w*.5,b.y+b.h-6,'#b7b88b',8,'center');
    drawContacts(t);
  }
  function drawContacts(t){
    if(!contacts.size){
      if(overlay.style.display!=='none')overlay.style.display='none';
      return;
    }
    const dpr=surface.dpr;
    let x=layout.w,y=layout.h,right=0,bottom=0;
    for(const q of contacts.values()){
      x=Math.min(x,q.x-48);y=Math.min(y,q.y-48);
      right=Math.max(right,q.x+48);bottom=Math.max(bottom,q.y+48);
    }
    x=Math.max(0,Math.floor(x));y=Math.max(0,Math.floor(y));
    const width=Math.min(right,layout.w)-x,height=Math.min(bottom,layout.h)-y;
    // Grow in blocks during a pinch, avoiding bitmap allocations on each move.
    if(width*dpr>overlay.width)overlay.width=Math.ceil(width*dpr/128)*128;
    if(height*dpr>overlay.height)overlay.height=Math.ceil(height*dpr/128)*128;
    overlay.style.display='block';overlay.style.transform=`translate(${x}px,${y}px)`;
    overlay.style.width=`${overlay.width/dpr}px`;overlay.style.height=`${overlay.height/dpr}px`;
    ink.setTransform(1,0,0,1,0,0);ink.clearRect(0,0,overlay.width,overlay.height);
    ink.setTransform(dpr,0,0,dpr,-x*dpr,-y*dpr);
    let previous=null,index=0;
    const reduced=api.reducedMotion;
    for(const q of contacts.values()){
      if(q.role==='cloud'){
        for(let j=1;j<=3;j++){
          const age=reduced?j/4:(t*.6+index*.31+j*.27)%1;
          ink.strokeStyle=`rgba(221,235,148,${(1-age)*.32})`;ink.lineWidth=.65;
          ink.beginPath();ink.arc(q.x,q.y,9+age*38,0,TAU);ink.stroke();
        }
        if(previous)line(ink,[[previous.x,previous.y],[q.x,q.y]],'rgba(221,235,148,.35)',.7);
        previous=q;index++;
      }
      ink.beginPath();ink.arc(q.x,q.y,9,0,TAU);
      ink.strokeStyle='#080b0e';ink.lineWidth=4;ink.stroke();
      ink.strokeStyle='#f4ed88';ink.lineWidth=1.7;ink.stroke();
    }
  }
  function drawOutput(snap,v,b,height){
    const events=cloud.events.filter(e=>e.when<=snap.time),data=cloud.buffer?.getChannelData(0),duration=cloud.buffer?.duration||6,cell=(b.w-14)/3;
    for(let slot=0;slot<3;slot++){const e=events.findLast(e=>e.window===slot),x=b.x+slot*(cell+7),y=b.y+18,h=height-18;line(c,[[x,y+h*.5],[x+cell,y+h*.5]],'#303739',.6);text(c,`W${slot+1}`,x,y-5,e?'#c8dfad':'#596866',7);if(!e||!data)continue;const cache=visualFor(e),key=`${cell}:${h}`;if(cache.outputKey!==key){const path=new Path2D();for(let j=0;j<Math.ceil(cell);j++){const u=j/cell,idx=Math.min(data.length-1,Math.floor((e.offset+u*e.bufferLength)/duration*data.length)),frequency=440*2**((e.root+e.pitch-69)/12),sample=(data[idx]*(1-e.tableMix)+wavetableSample(u*e.duration*frequency*TAU,e.tablePosition,e.tableWarp)*e.tableMix*.8)*Math.sin(Math.PI*u)**2;path[j?'lineTo':'moveTo'](j,h*.5-clamp(sample*1.7,-1,1)*h*.42);}cache.outputPath=path;cache.outputKey=key;}c.save();c.translate(x,y);c.strokeStyle=e.until>snap.time?'#f2edb0':'#b5c1bc';c.lineWidth=v.traceWeight;c.stroke(cache.outputPath);c.restore();}
  }
  function drawHistory(t,snap,v){
    const b=layout.left,now=snap.time,size=v.asciiSize;
    const outputH=layout.portrait?clamp(b.h*.50,22,44):clamp(b.h*.18,36,82);
    const start=b.y+outputH+(layout.portrait?3:25),entryH=Math.max(23,size*3.1);
    const rows=Math.min(Math.round(v.historyRows),Math.floor((b.y+b.h-start)/entryH));
    text(c,'PAST / OUTPUT',b.x,b.y-17,'#f2f3e8',11);
    text(c,`${now.toFixed(2)} s`,b.x+b.w,b.y-17,'#d2d4ca',10,'right');
    drawOutput(snap,v,b,outputH);
    if(!layout.portrait)text(c,sourceName,b.x,start-8,'#8f9b9a',8);
    if(rows<1)return;
    // Keep the latest sounded cut, then take one impression per quarter second
    // or lane change, so even at high density the earlier windows stay visible.
    const entries=[];
    for(let i=cloud.events.length-1;i>=0&&entries.length<rows;i--){
      const e=cloud.events[i],last=entries.at(-1);
      if(e.when<=now&&(!last||last.when-e.when>=.24||last.window!==e.window||last.pinned!==e.pinned))entries.push(e);
    }
    const idle=!entries.length;
    if(idle)entries.push(...lanes.slice(0,rows));
    const printW=Math.min(b.w*.32,entryH*3.1),labelW=size*4.6,codeX=b.x+printW+labelW+12;
    const chars=Math.max(0,Math.floor((b.x+b.w-codeX)/(size*1.23)));
    for(let i=0;i<entries.length;i++){
      const e=entries[i],y=start+i*entryH,ink=laneInk[e.window],visual=visualFor(e);
      c.globalAlpha=idle?.65:1-i/(rows+1)*.62;
      text(c,`W${e.window+1}${e.pinned?' ■':''}`,b.x,y+size+1,ink,size);
      text(c,e.offset.toFixed(2)+'s',b.x,y+size*2.35,'#bcc7c7',size);
      drawPrint(c,visual.print,b.x+labelW,y,printW,entryH-3,ink);
      c.globalAlpha*=.42+clamp(visual.energy,0,.42);
      if(chars>1)for(let row=0;row<2;row++)text(c,grainCode(e,chars,row),codeX,y+size*(1.1+row*1.15),'#d3dacf',size);
      c.globalAlpha=1;
    }
    if(idle&&rows>3)text(c,'SOURCE PREVIEW / PRESS PLAY',b.x,start+entryH*3+15,'#82908e',8);
  }
  function waveform(box,position,length,color,weight){
    const data=sourcePeaks;c.strokeStyle=color;c.lineWidth=weight;c.beginPath();for(let i=0;i<Math.max(1,Math.floor(box.w));i++){const q=fract(position+i/box.w*length),sample=data?data[Math.floor(q*(data.length-1))]:0,yy=box.y+box.h*.5+Math.sin(i*Math.PI*.7)*sample*box.h*.65;c[i?'lineTo':'moveTo'](box.x+i,yy);}c.stroke();
  }
  function pinWidth(box){return clamp(box.w*.16,44,60);}
  function drawFuture(snap,v){
    const b=layout.right,now=snap.time,z=sound(),duration=cloud.buffer?.duration||6;
    const active=cloud.events.findLast(e=>e.when<=now&&e.until>now);
    text(c,'FUTURE / SOURCE',b.x+b.w,b.y-17,'#f2f3e8',11,'right');
    text(c,`${String(cloud.pool.size).padStart(2,'0')} GRAINS`,b.x,b.y-17,'#c6da92',8);
    if(!layout.portrait){
      const guideH=b.h*.16;
      for(let i=0;i<3;i++){
        const y=b.y+(i+.5)*guideH/3;
        line(c,[[b.x,y],[b.x+b.w,y]],'#263230',.7);
      }
      for(const e of cloud.events){
        if(e.when<now||e.when>now+.16)continue;
        const x=b.x+(e.when-now)/.16*b.w,y=b.y+(e.window+.5)*guideH/3;
        c.fillStyle=laneInk[e.window];c.fillRect(x,y-1,Math.max(3,e.duration*b.w*.3),2);
      }
    }
    for(const [i,box] of windowBoxes().entries()){
      const e=lanes[i],ink=laneInk[i],lit=active?.window===i,button=pinButtons[i];
      const width=pinWidth(box),x=box.x,y=box.y,w=box.w-width-8,h=box.h;
      const pinned=pin?.window===i,small=w<178||h<33,caption=internal?seedNames[Math.floor(e.position*3)]:`W${i+1}`;
      const key=[x,y,w,h,width,pinned].join(':');
      if(button.dataset.layout!==key){
        Object.assign(button.style,{display:'block',left:`${x+box.w-width}px`,top:`${y}px`,width:`${width}px`,height:`${h}px`,color:pinned?'#090a0c':ink,background:pinned?ink:'#101515'});
        button.textContent=pinned?'UNPIN':'PIN';button.setAttribute('aria-pressed',String(pinned));button.dataset.layout=key;
      }
      c.fillStyle=lit?ink+'12':'#0d1113';c.fillRect(x,y,w,h);
      rect(c,{x,y,w,h},pinned||lit?ink:'#384245');
      const meta=small?Math.min(42,w*.34):Math.min(83,w*.32);
      const label=small||!internal?`W${i+1}`:`W${i+1} ${caption}`;
      text(c,label,x+6,y+h*.5-2,ink,small?8:10);
      text(c,`${e.offset.toFixed(2)}s`,x+6,y+h*.5+10,'#c3cecb',small?8:10);
      c.globalAlpha=lit||pinned?1:.72;
      drawPrint(c,visualFor(e).print,x+meta,y+2,w-meta-6,h-4,ink);c.globalAlpha=1;
      if(lit){
        const progress=active.contactId===null?fract(Math.max(0,now-cycleEpoch)*api.state.bpm/(60*z.windowBeats)):clamp((now-active.when)/active.duration);
        c.fillStyle=ink;c.fillRect(x,y+h-2,w*progress,2);
      }
    }
    text(c,`${duration.toFixed(2)} s BUFFER`,b.x,b.y+b.h-2,'#8a999b',8);
    text(c,`${z.windowBeats.toFixed(2)} BEATS / SOURCE`,b.x+b.w,b.y+b.h-2,'#dfe8a1',8,'right');
  }
  function drawTimeline(snap,v){
    const b=layout.timeline,z=sound(),duration=cloud.buffer?.duration||6;rect(c,b,'#303846');waveform(b,0,1,'#59648b',v.traceWeight);
    for(let i=0;i<=8;i++){const x=b.x+b.w*i/8;line(c,[[x,b.y+b.h-5],[x,b.y+b.h]],'#8991b0',.6);text(c,(duration*i/8).toFixed(1),x,b.y+b.h+14,'#6e7c93',8,'center');}
    for(const e of lanes){
      const x=b.x+b.w*e.position,w=Math.max(2,e.bufferLength/duration*b.w),ink=laneInk[e.window];
      const y=b.y+(b.h-4)*e.window/3+2;
      c.fillStyle=ink+(e.pinned?'55':'1c');c.fillRect(x,b.y,w,b.h);
      c.fillStyle=ink;c.fillRect(x,y,w,e.pinned?4:2);
      if(e.pinned){rect(c,{x,y:b.y,w,h:b.h},ink);c.fillRect(x-2,b.y-4,5,5);}
    }
    const px=b.x+readHead*b.w;c.fillStyle='rgba(132,155,255,.13)';c.fillRect(px-2,b.y,4,b.h);line(c,[[px,b.y],[px,b.y+b.h]],'#a7bdff',1.5);
    text(c,`${(readHead*duration).toFixed(2)} s`,b.x,b.y-11,'#bdcae2',10);text(c,api.state.hold?'HOLD':z.scan<0?'SCAN ←':'SCAN →',b.x+b.w,b.y-11,api.state.hold?'#e7df73':'#9ca9ba',9,'right');
  }
  function drawLog(snap,v){
    const b=layout.log,now=snap.time,events=cloud.events.filter(e=>e.when<=now).slice(-40);c.fillStyle='#e8df76';c.fillRect(b.x,b.y,b.w,b.h);text(c,'GRAIN LOG',b.x+7,b.y+12,'#151b18',9);text(c,`${events.length} EVENTS`,b.x+b.w-7,b.y+12,'#303725',8,'right');
    const graph={x:b.x+5,y:b.y+18,w:b.w-10,h:Math.max(13,b.h*.36)};c.fillStyle='#0b1010';c.fillRect(graph.x,graph.y,graph.w,graph.h);c.save();c.beginPath();c.rect(graph.x,graph.y,graph.w,graph.h);c.clip();
    for(const e of events){const age=now-e.when,x=graph.x+graph.w*(1-age/2.8),y=graph.y+graph.h*(.12+.76*(1-e.position));if(x<graph.x||age<0)continue;c.strokeStyle='rgba(233,223,117,.6)';c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x+e.duration/2.8*graph.w*.55,y-e.pan*8,x+e.duration/2.8*graph.w,y-e.pan*5);c.stroke();c.fillStyle=e.when<=now&&e.until>now?'#fffbc1':laneInk[e.window];c.shadowBlur=e.until>now?v.grainGlow*8:0;c.shadowColor='#e8e17e';c.beginPath();c.arc(x,y,1.4+e.level*3,0,TAU);c.fill();c.shadowBlur=0;}c.restore();
    const available=b.h-graph.h-25,rows=Math.max(1,Math.floor(available/10)),logged=events.slice(-rows).reverse();for(let i=0;i<logged.length;i++){const e=logged[i],y=graph.y+graph.h+10+i*10;text(c,`${String(e.id).padStart(4,'0')} ${e.when.toFixed(2).padStart(7,' ')}  ${e.offset.toFixed(2)+'s'}  ${Math.round(e.duration*1000)}ms  ${e.pitch>=0?'+':''}${e.pitch.toFixed(1)}`,b.x+7,y,'#3b442d',8);}
    drawTable(snap,v);
  }
  let tablePaths=null,tableKey='';
  function drawTable(snap,v){const q=layout.window,z=sound(),key=`${q.x}:${q.y}:${q.w}:${q.h}:${z.tableWarp}`;rect(c,q,'#a7b5a0');text(c,'TONE / TABLE',q.x+5,q.y+11,'#d5ddbd',8);const top=q.y+20,height=Math.max(14,q.h-42),width=q.w-12;
    if(tableKey!==key){tableKey=key;tablePaths=Array.from({length:7},(_,row)=>Array.from({length:65},(_,i)=>{const phase=i/64,depth=row/6;return[q.x+6+phase*width*(.67+.33*depth)+(1-depth)*width*.16,top+height*(.15+depth*.7)-wavetableSample(phase*TAU,depth,z.tableWarp)*height*.22];}));}
    for(let row=0;row<7;row++){const active=Math.abs(row/6-z.tablePosition)<.1;line(c,tablePaths[row],active?'#f6f2b0':`rgba(169,198,133,${.32+row*.07})`,active?1.4:.8);}const selected=Array.from({length:65},(_,i)=>{const phase=i/64,depth=z.tablePosition;return[q.x+6+phase*width*(.67+.33*depth)+(1-depth)*width*.16,top+height*(.15+depth*.7)-wavetableSample(phase*TAU,depth,z.tableWarp)*height*.22];});line(c,selected,'#f6f2b0',1.5);const {x,y}=toneTableCursor(q,z.tablePosition,z.tableWarp);c.strokeStyle='#e8e1a0';c.lineWidth=1;c.beginPath();c.arc(x,y,4.5,0,TAU);c.stroke();text(c,`P ${z.tablePosition.toFixed(2)} W ${z.tableWarp.toFixed(2)}`,q.x+5,q.y+q.h-13,'#c6cda8',7);text(c,`MIX ${Math.round(z.tableMix*100)}%`,q.x+5,q.y+q.h-3,'#89997b',7);}

  function cancel(){contacts.clear();roles.clear();overlay.style.display='none';latch=null;pendingTap=null;cloud.stop();nextTime=0;wasActive=false;}
  return{
    frame(t,dt){lastT=t;const decay=Math.exp(-Math.min(dt,.05)*5);gestureVelocity.x*=decay;gestureVelocity.y*=decay;cloudTurn.x=lerp(cloudTurn.x,clamp(gestureVelocity.y,-.65,.65),1-Math.exp(-dt*7));cloudTurn.y+=gestureVelocity.x*Math.min(dt,.05)*1.4;cloudImpulse*=Math.exp(-dt*2.1);surface.resize();layout=bounds();const v=appearance(),snap=api.audio.snapshot();c.clearRect(0,0,layout.w,layout.h);c.fillStyle='#090a0c';c.fillRect(0,0,layout.w,layout.h);prepareLanes(snap.time);drawHistory(t,snap,v);drawFuture(snap,v);drawTimeline(snap,v);drawLog(snap,v);drawCloud(t,snap,v);buttons.style.left=`${layout.m}px`;buttons.style.bottom=layout.portrait?'12px':'18px';buttons.style.transform=layout.w<360?'scale(.88)':'none';buttons.style.transformOrigin='left bottom';
      if(!bufferReady&&api.audio.context)ensureBuffer();
    },
    onStep(){ensureBuffer();schedule();},
    setPlaying(playing){if(!playing&&!contacts.size&&!(api.state.hold&&latch)){cloud.stop();pendingTap=null;nextTime=0;wasActive=false;}},
    update(key,kind){if(kind==='sound'&&key==='position')readHead=sound().position;},
    cancel,
    getData(){return{position:readHead,windowOffsets:[...windowOffsets],pin:pin?{...pin}:null,orbitOffset,source:internal?'internal':'local-file'};},
    setData(data){
      if(Array.isArray(data?.windowOffsets)&&data.windowOffsets.length===3)windowOffsets=data.windowOffsets.map(n=>safe(n,-1,1,0));
      if(Number.isFinite(data?.orbitOffset))orbitOffset=data.orbitOffset;
      if(Number.isFinite(data?.position)){readHead=clamp(data.position,0,1);api.state.sound.position=readHead;}
      const saved=data?.pin;
      pin=[0,1,2].includes(saved?.window)&&Number.isFinite(saved.offset)&&saved.offset>=0&&saved.offset<(cloud.buffer?.duration||6)?{window:saved.window,offset:saved.offset}:null;
      if(data?.source==='local-file'&&!retainedSource){pin=null;api.toast('Reimport the local source audio for this session');}
    },
    destroy(){destroyed=true;generation++;clearInterval(timer);cancel();unbind?.();cloud.destroy();overlay.remove();for(const button of pinButtons){button.onclick=null;button.remove();}importButton.removeEventListener('click',onImport);sourceButton.removeEventListener('click',onReset);file.removeEventListener('change',onFile);buttons.remove();const materials=new Set();if(scene)scene.traverse(object=>{object.geometry?.dispose();if(object.material)materials.add(object.material);});for(const material of materials)material.dispose();bandTexture?.dispose();webgl?.dispose();webgl?.forceContextLoss();webgl?.domElement.remove();surface.destroy();}
  };
}
