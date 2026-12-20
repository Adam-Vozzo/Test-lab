import * as THREE from '../vendor/three.module.min.js';
import {createSurface,bindPointers,clamp,lerp,TAU} from './kit.js';
import {splitLayout} from '../instrument-layout.js';
import {createBoard,trace,via,lamp,trimmer,SILK} from './swarm-pcb.js';

const range=(key,label,min,max,step,unit,section,description)=>({key,label,min,max,step,unit,section,description});
export const definition={
  id:'swarm',name:'Machine / Swarm',batch:2,
  theme:{bg:'#08090d',fg:'#f0efe9',accent:'#e2c866',muted:'#a6a2b8'},
  defaultSound:{waveform:'sawtooth',attack:.018,decay:.22,sustain:.42,release:.9,cutoff:2400,resonance:2.8,detune:6,ratio:2,index:0,translate:0,spread:7,gusts:false},
  defaultAppearance:{streakCount:5400,streakLength:1.8,curl:.85,inertia:.68,disturbance:.8,recovery:.5,emission:.72,wireOpacity:.82,fieldScale:1.08,edgeFade:.14,seed:19,bridgeScale:1.4,bridgeMotion:.7,windCoupling:.85},
  soundControls:[
    {key:'gusts',kind:'toggle',label:'Gusts',section:'Source',description:'Add a delayed octave and a brief wind bend to held notes.'},
    {key:'waveform',label:'Oscillator',kind:'select',options:[['sawtooth','Saw'],['square','Pulse'],['triangle','Triangle'],['sine','Sine']],section:'Source',description:'Waveform voiced by pitch lanes and swarm contacts.'},
    range('cutoff','Filter cutoff',80,12000,10,'Hz','Source','Brightness of every sounding lane and contact.'),
    range('resonance','Filter resonance',.2,9,.1,'Q','Source','Emphasis at the cutoff frequency.'),
    range('translate','Pitch translation',-12,12,1,'st','Transform','Transposes the pitch lanes and swarm notes.'),
    range('spread','Pitch spread',0,19,1,'st','Transform','Pitch interval added as a contact moves outward.'),
    range('ratio','FM ratio',.25,8,.25,'×','Modulation','Modulator frequency relative to the oscillator.'),
    range('index','FM index',0,8,.1,'','Modulation','Frequency-modulation depth; zero leaves the source unmodulated.'),
    range('attack','Attack',.005,1,.005,'s','Envelope','Time for a voice and its visible pulse to rise.'),
    range('release','Release',.05,4,.05,'s','Envelope','Voice and contact trail release duration.')
  ],
  appearanceControls:[
    range('streakCount','Streak count',600,7200,100,'','Swarm','Number of independently moving white traces.'),
    range('streakLength','Streak length',.35,3.5,.05,'×','Swarm','Distance each moving particle leaves behind.'),
    range('curl','Ambient curl',.05,1.4,.05,'','Swarm','Slow circulation of the untouched field.'),
    range('inertia','Motion inertia',.05,.95,.01,'','Swarm','How long traces retain their current velocity.'),
    range('disturbance','Touch influence',0,1.6,.05,'','Gesture','Strength of the local disturbance around each finger.'),
    range('recovery','Field recovery',.1,1,.05,'','Gesture','Speed at which displaced traces return to the flow.'),
    range('fieldScale','Field extent',.55,1.25,.01,'','Swarm','Extent of the moving field before it fades at the panel perimeter.'),
    range('edgeFade','Edge falloff',.04,.3,.01,'','Swarm','Fraction of the field width and height used for the soft transparent edge.'),
    range('emission','Violet glow',0,1,.05,'','Connections','Emission on voice nodes and the two transformation loops.'),
    range('wireOpacity','Circuit weight',.15,1,.05,'','Connections','Opacity of pitch lanes and connecting gold wires.'),
    range('bridgeScale','Sculpture scale',.8,1.8,.05,'×','Connections','Size of the two translucent circuit sculptures.'),
    range('bridgeMotion','Sculpture motion',0,1,.05,'','Connections','Ambient rotation of the translucent sculptures.'),
    range('windCoupling','Audio wind strength',0,1.5,.05,'','Swarm','Strength of the arriving gust, its overtone and the bend on held notes.')
  ]
};

// Open switches keep their pitch so the gaps can be played back into the phrase.
const original=[2,4,6,4,1,3,5,7,4,2,5,3,6,4,1,3];
const gustReferenceDensity=7;
// Restore only the unedited, automatically saved opening from the gust study.
// Leave a customised score, adjusted voice or explicitly selected mode alone.
export function migrateSession(saved){
  const {sound,data}=saved;
  const last=[0,2,4,3,4,6,5,7,2,0,3,4,7,4,1,3],on=[0,2,5,7,8,11,14];
  if(!sound||'gusts' in Object(sound)||data?.steps?.length!==16||data?.enabled?.length!==16)return saved;
  if(!last.every((n,i)=>data.steps[i]===n&&data.enabled[i]===on.includes(i)))return saved;
  const previous={...definition.defaultSound,attack:.008,decay:.12,sustain:.48,release:.24,cutoff:1850,resonance:1.8,gain:.24,pan:0,glide:.025};
  if(!Object.keys(previous).every(key=>key==='gusts'||previous[key]===sound[key]))return saved;
  return {...saved,sound:undefined,data:undefined};
}
const COPPER='#ff9957';
const number=(v,d=0)=>Number.isFinite(v)?v:d;
const css=(c,a)=>{const h=c.replace('#','');const n=parseInt(h,16);return `rgba(${n>>16},${n>>8&255},${n&255},${a})`;};
function text(c,s,x,y,color='#bcb9b0',size=10,align='left'){c.fillStyle=color;c.font=`${size}px "SFMono-Regular",Consolas,monospace`;c.textAlign=align;c.fillText(s,x,y);}
function stroke(c,pts,color,width=1){c.strokeStyle=color;c.lineWidth=width;c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.stroke();}
function rectangle(c,x,y,w,h,color){c.strokeStyle=color;c.lineWidth=.7;c.strokeRect(x,y,w,h);}
function hash(n){let x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x);}
const channels=[['CUTOFF','cutoff',80,12000,'Hz'],['RESO','resonance',.2,9,'Q'],['ATTACK','attack',.005,1,'s'],['DECAY','decay',.02,2,'s'],['FM RATIO','ratio',.25,8,'×'],['FM INDEX','index',0,8,''],['TRANSLATE','translate',-12,12,'st'],['SPREAD','spread',0,19,'st']];

export function circuitPacketPhase(event,now){return now<event.when?null:clamp((now-event.when)/Math.max(.001,event.travel),0,1);}
export function circuitWind(event,now,coupling=1,overlap=1){const age=now-(event.when+event.travel);if(age<0||age>=2.7)return null;return{...event,age,front:age*(.45+event.cutoff/24000),force:Math.exp(-age*1.15)*coupling*(.65+event.resonance/9)/Math.max(1,Math.sqrt(overlap)*1.8)};}
export function touchWindGain(level,midi){return(.35+Math.sqrt(clamp(level*8,0,1)))*clamp(2**((midi-60)/48),.5,1.8);}
export function pathPoint(points,phase){const lengths=points.slice(1).map((p,i)=>Math.hypot(p[0]-points[i][0],p[1]-points[i][1])),total=lengths.reduce((a,b)=>a+b,0);let distance=clamp(phase,0,1)*total;for(let i=0;i<lengths.length;i++){if(distance<=lengths[i]||i===lengths.length-1){const q=lengths[i]?distance/lengths[i]:0;return[lerp(points[i][0],points[i+1][0],q),lerp(points[i][1],points[i+1][1],q)];}distance-=lengths[i];}return points[0];}

// Both parts belong to the transport. Queue the breath while the launch is
// being scheduled so a slow paint cannot delay it, and Pause can unschedule it.
function launchCircuit(api,step,pitch,when,z,coupling,density){
  const beat=60/api.state.bpm,note=api.quantize(pitch)+z.translate,travel=beat*.85;
  const direction=pitch<4?-1:1,accent=step%4===0?1:step%2===0?.82:.7;
  if(!z.gusts){
    api.audio.pulse(`swarm-seq-${step}`,note,{...z,gain:.095,pan:Math.sin(step*.7)*.35},when,beat*.35);
    return {step,pitch,note,when,travel,cutoff:z.cutoff,resonance:z.resonance,spread:z.spread,direction,bend:0,duration:0};
  }
  const bend=direction*coupling*(.65+z.spread*.055),duration=clamp(beat*.14,.045,.11);
  // Leave room for the overlapping tails of dense, long-release saved scores.
  const level=accent*clamp(Math.sqrt(.44/(density*(z.release+.2))),.44,1);
  api.audio.pulse(`swarm-seq-${step}`,note,{...z,gain:.23*level,pan:-.34},when,beat*(accent===1?.32:.20));
  if(coupling>0){
    api.audio.pulse(`swarm-gust-${step}`,note+12,{
      waveform:'sine',ratio:3,index:.65,detune:z.detune,cutoff:clamp(z.cutoff*1.6,400,12000),
      resonance:1,attack:duration*.6,decay:duration,sustain:.32,release:duration*1.8,
      gain:.16*coupling*level,pan:.37+direction*.25
    },when+travel,duration*1.45);
  }
  return {step,pitch,note,when,travel,cutoff:z.cutoff,resonance:z.resonance,spread:z.spread,direction,bend,duration};
}

// Use the latest arrival during a tempo change. A caller only needs to wake
// at the next edge. The host glides between these targets without retriggering.
export function windBend(packets,now){
  let bend=0,next=Infinity,latest=-Infinity;
  for(const e of packets){
    const start=e.when+e.travel,end=start+e.duration;
    if(start>now)next=Math.min(next,start);
    else if(end>now&&start>=latest){latest=start;bend=e.bend;next=Math.min(next,end);}
  }
  return {bend,next};
}

// A packet leaves the last pad, bows to the left or right of the inlet and
// dissolves into the eye. The force, coloured particles and filaments all
// sample the same curve in normalised field coordinates.
export function gustPoint(inlet,eye,wind,u,rib=0){
  const bow=(wind.direction*.093+rib*(.009+wind.spread*.0006))*4*u*(1-u);
  return {x:lerp(inlet.x,eye.x,u)+bow,y:lerp(inlet.y,eye.y,u)};
}

export function mount(host,api){
  const surface=createSurface(host,{label:'Pitch lanes and swarm. Tap a lamp to toggle a rest or drag to write pitches. Arrow keys select steps and pitches. Enter toggles a rest. Hold the swarm to bend with the wind.',bg:'#08090d'});
  const {canvas,ctx:c}=surface,flowCanvas=document.createElement('canvas'),flowContext=flowCanvas.getContext('2d');let steps=[...original],enabled=Array(16).fill(true),layout=null,particles=[],serial=0,lastT=0;
  const contacts=new Map(),roles=new Map(),releases=[],buckets=Array.from({length:9},()=>[]);
  const packets=[];
  let bendTimer=null,nextBend=Infinity,selected=-1;
  let bridgeRenderer=null,bridgeScene=null,bridgeCamera=null,bridges=[],bridgeBox=null;
  const actions=document.createElement('div');actions.style.cssText='position:absolute;display:flex;gap:7px;z-index:2;';
  const seedButton=document.createElement('button'),clearButton=document.createElement('button');
  for(const [button,name]of [[seedButton,'SEED'],[clearButton,'CLEAR']]){button.type='button';button.textContent=name;button.style.cssText='border:1px solid #726433;color:#d6c170;background:#0b0c10;padding:5px 9px;font:9px monospace;min-height:30px;';actions.append(button);}seedButton.setAttribute('aria-label','Generate a new pitch-lane sequence');clearButton.setAttribute('aria-label','Mute all pitch-lane steps');host.append(actions);
  let sequenceSeed=19;
  const regenerate=()=>{finishGridEdits();sequenceSeed++;steps=steps.map((_,i)=>Math.floor(hash(i+sequenceSeed*31)*8));enabled.fill(true);api.save();};
  const clear=()=>{finishGridEdits();enabled.fill(false);api.save();};seedButton.addEventListener('click',regenerate);clearButton.addEventListener('click',clear);
  const waveActions=document.createElement('div');waveActions.style.cssText='position:absolute;display:flex;gap:8px;z-index:2;';
  const waveButtons=[];for(const [name,wave]of [['SAW','sawtooth'],['PULSE','square'],['TRI','triangle'],['FM','fm']]){const button=document.createElement('button');button.type='button';button.textContent=name;button.setAttribute('aria-label',`Select ${name} source`);button.style.cssText='border:1px solid #c4a94c;box-shadow:inset 0 0 0 2px #11100b;color:#e2c767;background:#10100a;font:bold 9px monospace;letter-spacing:.04em;min-height:31px;padding:6px 11px;';const click=()=>api.setSound?.(wave==='fm'?{waveform:'sine',ratio:2,index:3}:{waveform:wave,index:0});button.addEventListener('click',click);waveButtons.push({button,wave,click});button.style.position='relative';button.style.background='#121014';button.style.margin='6px 0';waveActions.append(button);}host.append(waveActions);
  const dispose=bindPointers(canvas,{down,move,up,cancel:cancelTouch});
  canvas.addEventListener('keydown',onGridKey);
  canvas.style.cursor='crosshair';
  const a=()=>({...definition.defaultAppearance,...api.state.appearance});
  const board=createBoard();
  const s=()=>({...definition.defaultSound,...api.state.sound});
  function bounds(){
    const w=surface.width,h=surface.height,margin=Math.max(16,w*.022),panels=splitLayout(w,h,api.state.appearance,{pad:margin,gap:24,stackPortrait:true}),small=!panels.wide,L=panels.left,R=panels.right;
    if(small)return{w,h,margin,small,left:L,right:R,machine:{x:L.x,y:L.y+17,w:L.w,h:L.h-34},field:{x:R.x,y:R.y+16,w:R.w,h:Math.max(90,R.h-67)},bridgeY:h-54,bridgeX:w*.48};
    return{w,h,margin,small,left:L,right:R,machine:{x:L.x,y:L.y+14,w:L.w-12,h:L.h*(h<480?.58:.65)},field:{x:R.x,y:R.y+14,w:R.w,h:R.h*.83},bridgeY:h*.84,bridgeX:(L.x+L.w+R.x)*.5};
  }
  function areas(){
    const b=layout||bounds(),m=b.machine;
    const gh=Math.max(64,m.h*(b.small?.38:.30));
    return{grid:{x:m.x+28,y:m.y+12,w:m.w-42,h:gh},sliders:{x:m.x+12,y:m.y+gh+35,w:m.w-26,h:Math.max(72,m.h-gh-40)}};
  }
  function inBox(p,b){return p.x>=b.x&&p.x<=b.x+b.w&&p.y>=b.y&&p.y<=b.y+b.h;}
  function soundFor(p){
    const f=layout.field,x=clamp((p.x-f.x)/f.w,0,1),y=clamp((p.y-f.y)/f.h,0,1),radius=Math.hypot(x-.5,(y-.5)*.85)*1.7;
    const z=s(),midi=api.quantize(Math.round(x*13),0)+z.translate+Math.round(clamp(radius,0,1)*z.spread);
    return{u:x,v:y,midi,options:{...z,cutoff:clamp(z.cutoff*Math.pow(2,(.5-y)*2),60,14000),pan:clamp((x-.5)*1.3,-.8,.8),gain:z.gusts?.16:.11}};
  }
  function applyBend(q,bend){
    if(q.bend===bend)return;
    q.bend=bend;
    // Only send pitch. Keep the source's own pan, filter and any live edits.
    api.audio.noteUpdate(`swarm-${q.id}`,q.midi+bend);
  }
  function syncBends(){
    const active=contacts.size||(api.state.hold&&releases.some(q=>q.latched));
    const now=api.audio.now??api.audio.snapshot().time,{bend,next}=windBend(active?packets:[],now);
    for(const q of contacts.values())applyBend(q,bend);
    if(api.state.hold)for(const q of releases)if(q.latched)applyBend(q,bend);
    // Another finger can land or lift just before the scheduled edge.
    // Keep its deadline instead of restarting the timer on every touch.
    if(next===nextBend)return;
    clearTimeout(bendTimer);nextBend=next;
    if(Number.isFinite(next))bendTimer=setTimeout(()=>{
      nextBend=Infinity;syncBends();
    },Math.max(4,(next-now)*1000));
  }
  function down(p){
    surface.resize();layout=bounds();const b=areas();selected=-1;
    const g=b.grid,{col,pitch}=gridCell(p),rowHeight=g.h/8;
    // Give touch taps a little room either side of the switch, including
    // the top and bottom edges. Keep the raw starting pitch for a stroke.
    const nearLamp=p.event.pointerType==='touch'&&p.x>=g.x&&p.x<=g.x+g.w&&
      Math.abs(p.y-(g.y+(7.5-steps[col])*rowHeight))<=Math.min(10,rowHeight*.7);
    if(inBox(p,g)||nearLamp){
      const tap=nearLamp||steps[col]===pitch;
      const role={kind:'grid',col,pitch,tap,lampPitch:steps[col],enable:!enabled[col],x:p.x,y:p.y,undo:new Map()};
      roles.set(p.id,role);
      if(!tap)writeStep(col,pitch,true,role);
      return;
    }
    if(inBox(p,b.sliders)){const row=clamp(Math.floor((p.y-b.sliders.y)/Math.max(1,b.sliders.h/channels.length)),0,channels.length-1);roles.set(p.id,{kind:'slider',row});editSlider(p,row);return;}
    if(inBox(p,layout.field)){
      roles.set(p.id,{kind:'voice'});const n=soundFor(p);
      const old=releases.findIndex(q=>q.id===p.id);if(old!==-1)releases.splice(old,1);
      // Field coordinates stay put across layout changes, including Hold
      // and the release trail. Resizing never edits a sounding source.
      contacts.set(p.id,{id:p.id,u:n.u,v:n.v,dx:0,dy:0,midi:n.midi,cutoff:n.options.cutoff,bend:0});
      api.noteOn(`swarm-${p.id}`,n.midi,n.options);syncBends();
      api.setStatus(`${api.noteName(n.midi)} · ${Math.round(n.options.cutoff)} Hz`);return;
    }
    return false;
  }
  function move(p){const role=roles.get(p.id);if(!role)return;if(role.kind==='grid')editGrid(p,role);else if(role.kind==='slider')editSlider(p,role.row);else{
    const q=contacts.get(p.id);if(!q)return;
    const n=soundFor(p);q.dx=clamp(n.u-q.u,-.08,.08);q.dy=clamp(n.v-q.v,-.08,.08);
    q.u=n.u;q.v=n.v;q.midi=n.midi;q.cutoff=n.options.cutoff;
    api.noteUpdate(`swarm-${p.id}`,n.midi+q.bend,n.options);api.setStatus(`${api.noteName(n.midi)} · ${Math.round(n.options.cutoff)} Hz`);
  }}
  function up(p){
    const role=roles.get(p.id),q=contacts.get(p.id);
    if(role?.kind==='grid'){
      editGrid(p,role);
      if(role.tap&&steps[role.col]===role.lampPitch)writeStep(role.col,role.lampPitch,role.enable);
    }
    if(q){
      if(!api.state.hold)applyBend(q,0);
      releases.push({...q,released:lastT,latched:api.state.hold});if(releases.length>16)releases.shift();
      api.noteOff(`swarm-${p.id}`);contacts.delete(p.id);syncBends();
    }
    roles.delete(p.id);api.save();
  }
  function cancelTouch(p){
    undoGrid(roles.get(p.id));
    if(contacts.delete(p.id)){(api.noteCancel||api.noteOff)(`swarm-${p.id}`);syncBends();}
    roles.delete(p.id);api.save();
  }
  function gridCell(p){
    const g=areas().grid;
    return {col:clamp(Math.floor((p.x-g.x)/g.w*16),0,15),pitch:clamp(7-Math.floor((p.y-g.y)/g.h*8),0,7)};
  }
  function undoGrid(role){
    if(role?.kind!=='grid')return;
    for(const [col,old]of role.undo){steps[col]=old.pitch;enabled[col]=old.on;}
  }
  function finishGridEdits(){
    for(const [id,role]of roles)if(role.kind==='grid')roles.delete(id);
  }
  function writeStep(col,pitch,on,owner){
    // A cancelled stroke can restore its own pads, never a later finger's work.
    for(const role of roles.values())if(role!==owner)role.undo?.delete(col);
    if(owner&&!owner.undo.has(col))owner.undo.set(col,{pitch:steps[col],on:enabled[col]});
    steps[col]=pitch;enabled[col]=on;
    api.setStatus(`STEP ${col+1} · ${on?api.noteName(api.quantize(pitch)+s().translate):'REST'}`);
  }
  function editGrid(p,role){
    if(role.tap){
      if(Math.hypot(p.x-role.x,p.y-role.y)<5)return;
      role.tap=false;
      if(role.pitch!==role.lampPitch||role.enable)writeStep(role.col,role.pitch,true,role);
    }
    const {col,pitch}=gridCell(p);
    if(col===role.col&&pitch===role.pitch)return;
    // Fill any intervening pads missed by sparse pointermove events.
    const count=Math.max(1,Math.abs(col-role.col));
    for(let i=1;i<=count;i++)writeStep(role.col+Math.sign(col-role.col)*i,Math.round(lerp(role.pitch,pitch,i/count)),true,role);
    role.col=col;role.pitch=pitch;
  }
  function onGridKey(e){
    if(e.altKey||e.ctrlKey||e.metaKey||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Enter'].includes(e.key))return;
    e.preventDefault();
    if(e.key==='Enter'&&e.repeat)return;
    if(selected<0)selected=0;
    else if(e.key==='ArrowLeft'||e.key==='ArrowRight')selected=(selected+(e.key==='ArrowRight'?1:15))%16;
    const dy=e.key==='ArrowUp'?1:e.key==='ArrowDown'?-1:0;
    writeStep(selected,clamp(steps[selected]+dy,0,7),e.key==='Enter'?!enabled[selected]:enabled[selected]);
    if(dy||e.key==='Enter')api.save();
  }
  function editSlider(p,row){const box=areas().sliders,[,key,lo,hi]=channels[row],v=clamp((p.x-box.x-box.w*.28)/(box.w*.55),0,1);let value=row===0?Math.round(lo*Math.pow(hi/lo,v)):lerp(lo,hi,v);if(['translate','spread'].includes(key))value=Math.round(value);if(api.setSound)api.setSound({[key]:value});else{api.state.sound[key]=value;api.audio.configure(api.state.sound);api.save();}}
  function resetParticles(count){particles=Array.from({length:count},(_,i)=>{const x=hash(i+4),y=hash(i+219),angle=Math.atan2(y-.5,x-.5);return{x,y,vx:-Math.sin(angle)*.12,vy:Math.cos(angle)*.12,seed:hash(i+188),life:hash(i+5)};});}
  function drawMachine(t,snap,v){
    const b=layout,m=b.machine,{grid:g,sliders:box}=areas(),step=clamp(snap.step||0,0,15),z=s();
    text(c,b.small?`SEQ ${String(step+1).padStart(2,'0')} / 16`:'PITCH / 16',m.x,m.y-12,'#f0d572',9);if(!b.small)text(c,`${String(step+1).padStart(2,'0')}   ${api.state.bpm} BPM`,m.x+m.w,m.y-12,'#bbb0f7',9,'right');
    if(m.w>(b.small?300:265))text(c,m.w>400?'TAP LAMP FOR REST   ·   DRAG FOR PITCH':'TAP LAMP FOR REST',m.x+84,m.y-12,'#edb583',8);
    c.save();
    const routeX=b.small?m.x+m.w-3:m.x+m.w+7;
    for(let row=0;row<8;row++){
      const y=g.y+g.h*(row+.5)/8,rx=routeX+row*2.5,by=b.bridgeY-18+row*3;
      trace(c,q=>{q.moveTo(g.x-3,y);q.lineTo(rx-12,y);q.quadraticCurveTo(rx,y,rx,y+12);q.lineTo(rx,by-12);q.quadraticCurveTo(rx,by,rx+(b.small?-12:12),by);q.lineTo(b.bridgeX+b.right.w*.08,by);},1.7,v.wireOpacity);via(c,g.x-3,y,2.6);
      text(c,api.noteName(api.quantize(7-row)+z.translate),g.x-10,y+3,css(SILK,.8),8,'right');
      for(let i=0;i<4;i++)via(c,g.x+(i+.5)*g.w/4+((row*7)%5-2)*3,y,1.7);
    }
    for(let i=0;i<16;i++){
      const x=g.x+g.w*(i+.5)/16,y=g.y+g.h*(7-steps[i]+.5)/8,active=i===step&&api.state.playing;
      if(active){c.fillStyle=css(enabled[i]?COPPER:'#aa94ff',.12);c.fillRect(g.x+g.w*i/16,g.y,g.w/16,g.h);}
      if(i===selected&&document.activeElement===canvas)rectangle(c,g.x+g.w*i/16,g.y,g.w/16,g.h,'#e6dcff');
      lamp(c,x,y,active?1:.35,enabled[i],b.small?1:1.24,v.emission);
      if(i%4===0)text(c,String(i+1).padStart(2,'0'),x,g.y+g.h+16,css(SILK,.7),8,'center');
    }
    for(let i=0;i<channels.length;i++){
      const [name,key,lo,hi,unit]=channels[i],y=box.y+(i+.5)*box.h/channels.length,value=z[key],f=i===0?Math.log(value/lo)/Math.log(hi/lo):(value-lo)/(hi-lo),x=box.x+box.w*.28,end=box.x+box.w*.83,tip=lerp(x,end,clamp(f,0,1));
      text(c,m.w<260?name.replace('TRANSLATE','TRANS'):name,box.x,y+3,css(SILK,.9),b.small||m.w<300?7.4:9);
      trace(c,q=>{q.moveTo(end+7,y);q.lineTo(end+12,y);q.lineTo(end+20,y+8);q.lineTo(routeX-16+i*2,y+8);},1.3,v.wireOpacity);via(c,routeX-16+i*2,y+8,2);
      
      trimmer(c,x,end,y,clamp(f,0,1),v.emission);
      const valueText=key==='cutoff'?`${(value/1000).toFixed(1)}k`:unit==='s'?`${Math.round(value*1000)}ms`:['translate','spread'].includes(key)?`${value>0?'+':''}${value}`:value.toFixed(1);text(c,valueText,box.x+box.w,y+3,'#c8baf6',8.5,'right');
    }
    c.restore();
  }
  function drawFlow(t,dt,snap,v){
    const f=layout.field,scale=v.fieldScale,count=Math.round(clamp(v.streakCount,600,7200));if(particles.length!==count)resetParticles(count);
    const sounding=new Map(snap.voices.map(voice=>[voice.id,voice]));
    const held=api.state.hold?releases.filter(q=>q.latched&&(api.audio.sources??sounding).has(`swarm-${q.id}`)):[];
    const active=[...held,...contacts.values()];
    if(!layout.small){text(c,'X PITCH  ·  Y FILTER',f.x,f.y-12,'#e7e5ed',9);text(c,`${active.length} CONTACT${active.length===1?'':'S'}`,f.x+f.w,f.y-12,'#a79eb8',9,'right');}
    const dpr=Math.min(surface.dpr,1.5),pixelW=Math.ceil(f.w*dpr),pixelH=Math.ceil(f.h*dpr);if(flowCanvas.width!==pixelW||flowCanvas.height!==pixelH){flowCanvas.width=pixelW;flowCanvas.height=pixelH;}flowContext.setTransform(dpr,0,0,dpr,-f.x*dpr,-f.y*dpr);flowContext.clearRect(f.x,f.y,f.w,f.h);
    for(const bucket of buckets)bucket.length=0;
    const screenScale=clamp(Math.sqrt(f.w*f.h/(550*520)),.43,1.12),energy=clamp(Math.sqrt(snap.rms||0)*2.6,0,1),timeStep=api.reducedMotion?0:Math.min(dt,.04),ambient=api.reducedMotion?0:t;
    const occupancy=new Uint16Array(64);for(const p of particles){const cell=clamp(Math.floor(p.x*8),0,7)+clamp(Math.floor(p.y*8),0,7)*8;occupancy[cell]++;}const average=count/64;
    for(const touch of active){const voice=sounding.get(`swarm-${touch.id}`);touch.flowForce=touchWindGain(voice?.level||0,touch.midi);}
    const centers=[[.46+Math.sin(ambient*.13)*.06,.48+Math.cos(ambient*.11)*.05,.14+energy*.04],[.72+Math.cos(ambient*.1)*.04,.26,-.044],[.26,.73+Math.sin(ambient*.09)*.05,-.035]];
    const inlet={x:(layout.bridgeX+layout.right.w*.08-f.x)/f.w,y:(layout.bridgeY-f.y)/f.h};
    const eye={x:.5+(centers[0][0]-.5)*scale,y:.5+(centers[0][1]-.5)*scale};
    const impulses=[];
    for(const packet of packets){
      const wind=circuitWind(packet,snap.time,v.windCoupling);
      if(!wind||!wind.force||wind.front>=.5)continue;
      const u=api.reducedMotion?.28:wind.front*2;
      const point=gustPoint(inlet,eye,wind,u);
      const dx=eye.x-inlet.x+wind.direction*.372*(1-2*u),dy=eye.y-inlet.y,length=Math.hypot(dx,dy)||1;
      impulses.push({...wind,...point,u,ux:dx/length,uy:dy/length,fade:clamp((.5-wind.front)*5)});
    }
    const balance=1/Math.sqrt(Math.max(1,impulses.length));
    for(let i=0;i<particles.length;i++){
      const p=particles[i],dx=p.x-.5,dy=p.y-.5,fx=.5+dx*scale,fy=.5+dy*scale;let tx=0,ty=0,heat=0;
      for(const [cx,cy,strength]of centers){const xx=p.x-cx,yy=p.y-cy,r2=xx*xx+yy*yy+.025;tx-=yy/r2*strength*v.curl;ty+=xx/r2*strength*v.curl;}
      tx+=Math.sin(p.y*19+ambient*.27)*.046+Math.sin((p.x+p.y)*31-ambient*.17)*.028-dx*.025*v.recovery;
      ty+=Math.cos(p.x*17-ambient*.23)*.046+Math.cos((p.y-p.x)*29+ambient*.19)*.028-dy*.025*v.recovery;
      for(const touch of active){const px=fx-touch.u,py=fy-touch.v,d=px*px+py*py+.01,k=v.disturbance*Math.exp(-d*10)*touch.flowForce;tx+=(-py*.15/d+touch.dx*14)*k;ty+=(px*.15/d+touch.dy*14)*k;}
      for(const impulse of impulses){
        const rx=fx-impulse.x,ry=fy-impulse.y;
        const falloff=1-(rx*impulse.ux+ry*impulse.uy)**2*32-(ry*impulse.ux-rx*impulse.uy)**2*116;
        if(falloff<=0)continue;
        const local=falloff*falloff*impulse.force*impulse.fade;
        heat=Math.max(heat,local);
        tx+=(impulse.direction*.54-ry*3)*local*balance;
        ty+=(-.72+rx*3)*local*balance;
      }
      const speed=Math.hypot(tx,ty),maxSpeed=.58+energy*.28;if(speed>maxSpeed){tx*=maxSpeed/speed;ty*=maxSpeed/speed;}
      const response=1-Math.exp(-timeStep*(3+(1-v.inertia)*30));p.vx=lerp(p.vx,tx,response);p.vy=lerp(p.vy,ty,response);p.x+=p.vx*timeStep;p.y+=p.vy*timeStep;
      p.life+=timeStep*(.14+energy*.12);const cell=clamp(Math.floor(p.x*8),0,7)+clamp(Math.floor(p.y*8),0,7)*8;if(p.x<-.025||p.x>1.025||p.y<-.025||p.y>1.025||p.life>1||(p.life>.55&&occupancy[cell]>average*2.1)){const seed=serial++*7+i;let destination=Math.floor(hash(seed+81)*64);for(let choice=1;choice<5;choice++){const candidate=Math.floor(hash(seed+choice*913)*64);if(occupancy[candidate]<occupancy[destination])destination=candidate;}p.x=((destination%8)+hash(seed+73))/8;p.y=(Math.floor(destination/8)+hash(seed+291))/8;occupancy[destination]++;p.life=0;p.vx*=.4;p.vy*=.4;}
      const x=f.x+f.w*(.5+(p.x-.5)*scale),y=f.y+f.h*(.5+(p.y-.5)*scale),vx=p.vx*f.w,vy=p.vy*f.h,magnitude=Math.max(1,Math.hypot(vx,vy)),ux=vx/magnitude,uy=vy/magnitude;
      const radius2=(fx-eye.x)**2+(fy-eye.y)**2;
      const along=clamp((fy-eye.y)/(inlet.y-eye.y)),distance=Math.abs(fx-lerp(eye.x,inlet.x,along));
      const opening=clamp((radius2-.003)*29),channel=clamp(1-distance/.16)*along;
      const light=opening*(1-channel*.97);
      const local=.55+.45*Math.sin(p.x*12+p.y*8+ambient*.16)*Math.cos(p.y*11-p.x*5);
      const length=(2.5+p.seed**1.3*13)*v.streakLength*screenScale*(.63+energy*.25+local*.3)*(.32+.68*light);
      const bend=Math.sin(p.seed*23+ambient*.2)*length*.24;
      const bucket=p.life<.035?0:heat>.025+p.seed*.095?(heat>.17?8:7):light<.3?0:i%37===0?6:1+Math.min(4,Math.floor((p.seed*.65+local*.35)*5*light));
      buckets[bucket].push(x-ux*length,y-uy*length,x-ux*length*.45-uy*bend,y-uy*length*.45+ux*bend,x,y);
    }
    const tones=['rgba(210,210,224,.13)','rgba(224,222,231,.32)','rgba(238,236,232,.5)','rgba(246,244,235,.66)','rgba(255,252,243,.84)','rgba(255,255,248,.95)','rgba(188,170,255,.86)','#d87943',COPPER],weights=[.7,.75,1,1.28,1.56,1.9,1.1,1.6,2.2];
    for(let i=0;i<buckets.length;i++){const bucket=buckets[i];flowContext.strokeStyle=tones[i];flowContext.lineWidth=weights[i]*Math.max(.66,screenScale);flowContext.lineCap='round';flowContext.beginPath();for(let j=0;j<bucket.length;j+=6){flowContext.moveTo(bucket[j],bucket[j+1]);flowContext.quadraticCurveTo(bucket[j+2],bucket[j+3],bucket[j+4],bucket[j+5]);}flowContext.stroke();}
    flowContext.globalCompositeOperation='destination-in';const falloff=clamp(v.edgeFade,.04,.3);for(const vertical of [false,true]){const g=flowContext.createLinearGradient(f.x,f.y,f.x+(vertical?0:f.w),f.y+(vertical?f.h:0));for(const [position,alpha]of [[0,0],[falloff*.25,.12],[falloff*.6,.65],[falloff,1],[1-falloff,1],[1-falloff*.6,.65],[1-falloff*.25,.12],[1,0]])g.addColorStop(position,`rgba(255,255,255,${alpha})`);flowContext.fillStyle=g;flowContext.fillRect(f.x,f.y,f.w,f.h);}flowContext.globalCompositeOperation='source-over';c.drawImage(flowCanvas,f.x,f.y,f.w,f.h);
    drawGusts(impulses,inlet,eye,screenScale,v);
    c.save();c.beginPath();c.rect(f.x,f.y,f.w,f.h);c.clip();
    for(const touch of active){
      touch.dx*=Math.exp(-dt*9);touch.dy*=Math.exp(-dt*9);
      const voice=sounding.get(`swarm-${touch.id}`),level=voice?.level||0;
      drawContact(touch,level);
    }
    for(let i=releases.length-1;i>=0;i--){
      const q=releases[i],age=t-q.released,voice=sounding.get(`swarm-${q.id}`);
      if(held.includes(q))continue;
      if(age>5&&!voice){releases.splice(i,1);continue;}
      const fade=clamp(1-age/s().release);
      if(fade>0)drawContact(q,voice?.level||0,fade);
    }
    c.restore();
    if(layout.h>=480||layout.small){
      const display=active.at(-1);
      const cutoff=display&&(api.audio.sources?.get(`swarm-${display.id}`)?.options.cutoff??display.cutoff);
      const caption=display?`${api.noteName(display.midi)}  ·  ${Math.round(cutoff)} Hz  ·  ${api.state.hold?'HELD':'DIRECT'}`:api.state.playing&&s().gusts?'HOLD FOR GUSTS':'TOUCH TO PLAY';
      text(c,caption,layout.small?f.x+8:f.x+f.w-8,f.y+f.h-8,'#d2cadf',8.5,layout.small?'left':'right');
    }
    function drawContact(touch,level,fade){
      const x=f.x+touch.u*f.w,y=f.y+touch.v*f.h,bend=fade===undefined?touch.bend:0;
      const radius=15+level*50,ink=bend?COPPER:'#c1b1ff';
      c.save();c.globalAlpha=fade??1;
      c.fillStyle='#090914e6';c.strokeStyle=ink;c.lineWidth=1.6;
      c.beginPath();c.arc(x,y,radius,0,TAU);c.fill();c.stroke();
      const pos=x+(api.reducedMotion?0:bend*5);
      stroke(c,[[pos-5,y],[pos+5,y]],ink,1.5);stroke(c,[[pos,y-5],[pos,y+5]],ink,1.5);
      c.restore();
      if(fade!==undefined)return;
      const cx=clamp(x,f.x+20,f.x+f.w-20),cy=y<f.y+44?y+32:y-30;
      c.fillStyle='#090914e6';c.fillRect(cx-18,cy-8,36,16);
      text(c,api.noteName(touch.midi)+(bend>0?' ↑':bend<0?' ↓':''),cx,cy+3,bend?COPPER:'#eee9ff',10,'center');
    }
  }
  function initBridge(){
    try{
      bridgeRenderer=new THREE.WebGLRenderer({alpha:true,antialias:true,premultipliedAlpha:true,powerPreference:'low-power'});bridgeRenderer.setClearColor(0,0);bridgeRenderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));bridgeRenderer.domElement.style.cssText='position:absolute;z-index:1;pointer-events:none;';host.append(bridgeRenderer.domElement);
      bridgeScene=new THREE.Scene();bridgeCamera=new THREE.PerspectiveCamera(35,1,.1,30);bridgeCamera.position.set(0,0,5.4);bridgeScene.add(new THREE.AmbientLight('#9c88ff',2.3));const light=new THREE.DirectionalLight('#f0ecff',4);light.position.set(-2,3,4);bridgeScene.add(light);const rim=new THREE.PointLight('#7264ff',8);rim.position.set(2,-1,2);bridgeScene.add(rim);
      const round=(shape,x,y,w,h,r)=>{shape.moveTo(x+r,y);shape.lineTo(x+w-r,y);shape.quadraticCurveTo(x+w,y,x+w,y+r);shape.lineTo(x+w,y+h-r);shape.quadraticCurveTo(x+w,y+h,x+w-r,y+h);shape.lineTo(x+r,y+h);shape.quadraticCurveTo(x,y+h,x,y+h-r);shape.lineTo(x,y+r);shape.quadraticCurveTo(x,y,x+r,y);};
      const shape=new THREE.Shape();round(shape,-.64,-.64,1.28,1.28,.28);const hole=new THREE.Path();round(hole,-.32,-.32,.64,.64,.12);shape.holes.push(hole);
      const geometry=new THREE.ExtrudeGeometry(shape,{depth:.23,bevelEnabled:true,bevelSegments:3,steps:1,bevelSize:.085,bevelThickness:.085,curveSegments:16});geometry.center();
      for(let i=0;i<2;i++){const group=new THREE.Group(),material=new THREE.MeshPhysicalMaterial({color:i?'#8773ce':'#ad9ae8',metalness:.05,roughness:.08,clearcoat:1,clearcoatRoughness:.03,transparent:true,opacity:.21,depthWrite:false,emissive:'#211343',emissiveIntensity:.16,side:THREE.DoubleSide});group.add(new THREE.Mesh(geometry,material));const fresnel=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,uniforms:{glow:{value:.72}},vertexShader:'varying vec3 n;varying vec3 v;void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);v=normalize(-p.xyz);gl_Position=projectionMatrix*p;}',fragmentShader:'uniform float glow;varying vec3 n;varying vec3 v;void main(){vec3 normal=normalize(n);float edge=pow(1.-abs(dot(normal,normalize(v))),1.6);float reflection=pow(abs(dot(normal,normalize(vec3(-.38,.68,.64)))),22.)*.85+pow(abs(dot(normal,normalize(vec3(.8,-.25,.54)))),32.)*.4;vec3 colour=mix(vec3(.43,.31,.84),vec3(.91,.96,1.),min(1.,edge*.75+reflection));gl_FragColor=vec4(colour,min(.88,edge*(.33+glow*.35)+reflection*.75));}'});group.add(new THREE.Mesh(geometry,fresnel));const edges=new THREE.LineSegments(new THREE.EdgesGeometry(geometry,24),new THREE.LineBasicMaterial({color:'#e1e3ff',transparent:true,opacity:.38,depthWrite:false}));group.add(edges);bridgeScene.add(group);bridges.push(group);}
    }catch{bridgeRenderer?.dispose();bridgeRenderer?.domElement.remove();bridgeRenderer=null;}
  }
  initBridge();
  function drawBridge(t,snap,v){
    const b=layout,y=b.bridgeY,m=b.machine,fx=b.field.x+b.field.w*.83,cx=b.bridgeX,z=s(),r=Math.max(13,Math.min(b.small?25:58,b.w*.044,b.h*.067))*v.bridgeScale,energyPackets=packets.filter(e=>snap.time>=e.when+e.travel&&snap.time<e.when+e.travel+2.7),pulse=energyPackets.reduce((sum,e)=>sum+Math.exp(-(snap.time-e.when-e.travel)*4),0);
    for(let j=0;j<4;j++){
      const yy=y-8+j*5,c1=css('#d4b85c',v.wireOpacity*(.5-j*.08));c.strokeStyle=c1;c.lineWidth=.8;c.beginPath();c.moveTo(m.x+12,b.small?m.y+m.h:y-60-j*8);c.lineTo(m.x+12,yy);c.bezierCurveTo(cx-r*2,yy,cx-r*2,yy+8,cx,yy+8);c.bezierCurveTo(cx+r*3,yy+8,fx-r,yy,fx,yy);c.stroke();
    }
    if(!bridgeRenderer)for(let j=0;j<2;j++){
      const x=cx+(j-.4)*r*1.7,yy=y+(j===0?-r*.2:r*.4),turn=(api.reducedMotion?0:t*.1*v.bridgeMotion)+j*.65+z.translate*.012,extent=j===1?.7+z.spread/24:1;
      c.save();c.translate(x,yy);c.rotate(turn);c.shadowBlur=18*v.emission;c.shadowColor='#9380ff';
      for(let layer=4;layer>=0;layer--){const rr=(r-layer*.9)*extent;c.strokeStyle=css('#a796ff',.16+layer*.09);c.lineWidth=1.3;c.beginPath();for(let i=0;i<=80;i++){const th=i/80*TAU,xx=Math.sign(Math.cos(th))*Math.pow(Math.abs(Math.cos(th)),.5)*rr,yyy=Math.sign(Math.sin(th))*Math.pow(Math.abs(Math.sin(th)),.5)*rr*.73;c[i?'lineTo':'moveTo'](xx+layer*1.2,yyy-layer*1.1);}c.stroke();}c.restore();
    }
    if(bridgeRenderer){
      const box={x:cx-r*2.8,y:y-r*1.8,w:r*5.8,h:r*3.6},el=bridgeRenderer.domElement;el.style.left=`${box.x}px`;el.style.top=`${box.y}px`;el.style.width=`${box.w}px`;el.style.height=`${box.h}px`;
      if(!bridgeBox||bridgeBox.w!==box.w||bridgeBox.h!==box.h){bridgeRenderer.setSize(box.w,box.h,false);bridgeCamera.aspect=box.w/box.h;bridgeCamera.updateProjectionMatrix();bridgeBox=box;}
      for(let j=0;j<2;j++){const group=bridges[j],motion=api.reducedMotion?0:Math.sin(t*.41+j)*.32*v.bridgeMotion;group.position.set(j?.66:-.55,j?-.23:.23,j?-.2:.15);group.rotation.set(.35+motion,(j?-.35:.35)+(api.reducedMotion?0:Math.sin(t*.28+j)*.45*v.bridgeMotion),(j?-.3:.35)+motion*.65+z.translate*.012);group.scale.setScalar((j?.78+z.spread/80:1)*(1+Math.min(.09,pulse*.045)));group.children[0].material.emissiveIntensity=.08+v.emission*.18;group.children[1].material.uniforms.glow.value=v.emission;}
      bridgeRenderer.render(bridgeScene,bridgeCamera);
    }
    text(c,b.small?`TR ${z.translate} st`:`TRANSLATE ${z.translate>0?'+':''}${z.translate} st`,cx-r*1.2,Math.min(b.h-8,y+r*1.58),'#b6a6ff',8,'center');text(c,b.small?`SP ${z.spread} st`:`SPREAD ${z.spread} st`,cx+r*1.3,Math.min(b.h-8,y+r*1.58),'#c5bed7',8,'center');
    const energy=clamp(snap.rms*8,0,1);c.save();c.shadowBlur=(12+energy*18)*v.emission;c.shadowColor='#d3d3ff';c.strokeStyle='#e1dfff';c.lineWidth=2;c.beginPath();c.ellipse(fx,y,Math.max(25,r*1.25),8+energy*3,-.16,0,TAU);c.stroke();c.restore();text(c,`${(snap.rms||0).toFixed(3)} RMS`,fx,Math.min(b.h-8,y+34),'#a6a1b4',9,'center');
    const wave=snap.waveform||[];if(wave.length){const start=cx+r*2.5,end=fx-r*1.4,points=[];for(let i=0;i<80;i++){const sample=wave[Math.floor(i/80*wave.length)]||0;points.push([lerp(start,end,i/79),y-3+sample*28]);}stroke(c,points,'#c0b5a4',.8);}
  }
  function packetRoute(e){
    const b=layout,m=b.machine,g=areas().grid,row=7-e.pitch;
    const rx=m.x+m.w+(b.small?-3:7)+row*2.5,by=b.bridgeY-18+row*3,y=g.y+g.h*(row+.5)/8;
    return [[g.x+g.w*(e.step+.5)/16,y],[rx,y],[rx,by],[b.bridgeX+b.right.w*.08,by]];
  }
  function drawPackets(snap,v){
    const now=snap.time;
    for(let i=packets.length-1;i>=0;i--){
      const e=packets[i],phase=circuitPacketPhase(e,now);
      if(now>e.when+e.travel+3){packets.splice(i,1);continue;}
      if(api.reducedMotion||phase===null||phase>=1)continue;
      const path=packetRoute(e),trail=Array.from({length:7},(_,j)=>pathPoint(path,phase-(6-j)*.009));
      const [x,y]=trail.at(-1);
      c.save();c.shadowBlur=14*v.emission;c.shadowColor=COPPER;c.lineJoin='round';
      stroke(c,trail,COPPER,3);c.fillStyle='#fff1d4';c.beginPath();c.arc(x,y,2.7,0,TAU);c.fill();c.restore();
    }
  }
  function drawGusts(impulses,inlet,eye,scale,v){
    const f=layout.field;
    c.save();c.lineCap='round';
    for(const wind of impulses){
      const strength=clamp(wind.force*wind.fade*2);
      for(let rib=-3;rib<=3;rib++){
        const u=wind.u*(1-Math.abs(rib)*.045),trail=[];
        for(let j=0;j<=8;j++){
          const p=gustPoint(inlet,eye,wind,Math.max(0,u-(8-j)*.026),rib);
          trail.push([f.x+p.x*f.w,f.y+p.y*f.h]);
        }
        c.globalAlpha=strength*(1-Math.abs(rib)*.22);
        c.shadowBlur=rib===0?v.emission*12:0;c.shadowColor=COPPER;
        stroke(c,trail,rib===0?'#ffdc9b':COPPER,(rib===0?2.7:1.6)*Math.max(.65,scale));
      }
    }
    c.restore();
  }
  function drawPackages(v){if(layout.small)return;const m=layout.machine,y=m.y+m.h+49,x=m.x+12;for(let k=0;k<4;k++){const button=waveButtons[k].button,r=button.getBoundingClientRect(),base=host.getBoundingClientRect(),xx=r.x-base.x,yy=r.y-base.y;for(let pin=0;pin<8;pin++){const px=xx+5+pin*(r.width-10)/7;stroke(c,[[px,yy-4],[px,yy+1]],'#b9a251',1.2);stroke(c,[[px,yy+r.height-1],[px,yy+r.height+5]],'#b9a251',1.2);}c.fillStyle='#d8bc63';c.beginPath();c.arc(xx+5,yy+5,1.2,0,TAU);c.fill();stroke(c,[[xx+r.width*.5,yy+r.height+5],[xx+r.width*.5,layout.bridgeY-11+k*5],[layout.bridgeX,layout.bridgeY-11+k*5]],css('#cfb559',v.wireOpacity),.9);}text(c,'OSC → VCF → VCA',x,Math.min(layout.h-8,layout.bridgeY+42),'#9c8b55',8);}
  function cancel(){
    clearTimeout(bendTimer);bendTimer=null;nextBend=Infinity;packets.length=0;
    for(const role of roles.values())undoGrid(role);
    for(const id of new Set([...contacts.keys(),...releases.map(q=>q.id)]))(api.noteCancel||api.noteOff)(`swarm-${id}`);
    contacts.clear();roles.clear();releases.length=0;
  }
  return{
    frame(t,dt){lastT=t;surface.resize();layout=bounds();const v=a(),snap=api.audio.snapshot();c.clearRect(0,0,layout.w,layout.h);c.fillStyle='#08090d';c.fillRect(0,0,layout.w,layout.h);{const L=layout.left,m=layout.machine,right=layout.small?L.x+L.w+6:m.x+m.w+34,bottom=layout.small?L.y+L.h+4:Math.min(layout.h-6,layout.bridgeY+24);board.draw(c,{x:L.x-8,y:L.y-6,w:right-(L.x-8),h:bottom-(L.y-6)},surface.dpr);}drawMachine(t,snap,v);drawFlow(t,dt,snap,v);drawBridge(t,snap,v);drawPackets(snap,v);drawPackages(v);actions.style.left=`${layout.small?layout.w-142:layout.machine.x+12}px`;actions.style.top=`${layout.small?0:layout.machine.y+layout.machine.h+9}px`;waveActions.style.left=`${layout.machine.x+12}px`;waveActions.style.top=`${layout.small?layout.machine.y+layout.machine.h-5:layout.machine.y+layout.machine.h+49}px`;waveActions.style.display=layout.small?'none':'flex';waveActions.style.gap=layout.machine.w<260?'4px':'8px';for(const {button,wave}of waveButtons){button.style.padding=layout.machine.w<260?'6px 6px':'6px 11px';button.style.fontSize=layout.machine.w<260?'8px':'9px';const selected=wave==='fm'?s().index>0:s().waveform===wave&&s().index===0;button.style.borderColor=selected?'#c4b2ff':'#bfa64d';button.style.boxShadow=selected?'0 0 10px #8d69ff, inset 0 0 0 2px #241b49':'inset 0 0 0 2px #11100b';button.style.color=selected?'#eee8ff':'#e2c767';button.setAttribute('aria-pressed',String(selected));}},
    onStep(step,when){
      const col=step%16;if(!enabled[col])return;
      packets.push(launchCircuit(api,col,steps[col],when,s(),a().windCoupling,enabled.filter(Boolean).length/gustReferenceDensity));
      if(packets.length>48)packets.shift();
      syncBends();
    },
    setPlaying(playing){if(!playing){packets.length=0;syncBends();}},
    getData(){return{steps:[...steps],enabled:[...enabled]};},
    setData(data){
      finishGridEdits();
      if(Array.isArray(data?.steps)&&data.steps.length===16){
        steps=data.steps.map(v=>Math.round(clamp(number(v,2),0,7)));
        enabled.fill(true);
      }
      if(Array.isArray(data?.enabled)&&data.enabled.length===16)enabled=data.enabled.map(v=>v!==false);
    },
    cancel,
    destroy(){cancel();dispose?.();canvas.removeEventListener('keydown',onGridKey);seedButton.removeEventListener('click',regenerate);clearButton.removeEventListener('click',clear);actions.remove();for(const {button,click}of waveButtons)button.removeEventListener('click',click);waveActions.remove();bridgeScene?.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});bridgeRenderer?.dispose();bridgeRenderer?.forceContextLoss();bridgeRenderer?.domElement.remove();surface.destroy();}
  };
}
