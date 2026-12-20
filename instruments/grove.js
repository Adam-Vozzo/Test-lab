// Grove: a floating voxel island whose wildlife plays the music.
// Hares drum the ground, frogs hold the bass, finches sing from the trees,
// bees hum the flowers they visit and fireflies glint after dark. The day
// cycle decides who is awake. You carry animals, play the land itself,
// scatter lures, plant flowers and shape each animal's traits.
import {clamp,createSurface,bindPointers} from './kit.js';
import {signalRenderProfile,createFrameGate} from '../render-performance.js';
import {GroveWorld,SIZE,SEA,SPECIES,SPECIES_ORDER,TRAITS,materialAt} from './grove-world.js';
import {GroveRenderer,SPECIES_COLOUR} from './grove-renderer.js';

const range=(key,label,min,max,step,section,description,unit='')=>({key,label,min,max,step,section,description,unit});
const COUNT_KEYS={hare:'hares',frog:'frogs',finch:'finches',bee:'bees',firefly:'fireflies'};
const ROLE_LEVEL={hare:'percussion',frog:'bass',finch:'melody',bee:'drone',firefly:'sparkle'};

export const definition={
 id:'grove',name:'Grove',layoutMode:'single',commonSoundControls:false,keyboardNotes:false,performance:{arp:false,hold:false},
 theme:{bg:'#0e1822',fg:'#eef2e6',accent:'#f2c45a',muted:'#93a69c'},
 defaultSound:{gain:.72,echo:.2,delayTime:.36,feedback:.32,dayLength:24,hares:3,frogs:3,finches:3,bees:3,fireflies:5,percussion:.8,bass:.8,melody:.75,drone:.6,sparkle:.7},
 defaultAppearance:{grassColour:'#7fb24a',leafColour:'#4f9a3a',waterColour:'#3fb6c8',ambientOcclusion:.8,sunlight:1,atmosphere:.5,wind:.6,clouds:.7,notes:1,labels:.85,drift:.35},
 soundControls:[
  range('hares','Hares',0,6,1,'Wildlife','Percussion. Each footfall sounds the ground it lands on: grass, sand, stone or snow, pitched by height.'),
  range('frogs','Frogs',0,6,1,'Wildlife','Bass. Frogs croak interlocking rhythms at the water’s edge and chorus loudest at night.'),
  range('finches','Finches',0,6,1,'Wildlife','Melody. Finches sing phrases from the treetops; higher perches sing higher.'),
  range('bees','Bees',0,6,1,'Wildlife','Drone. Bees hum the note of each flower they visit, by day only.'),
  range('fireflies','Fireflies',0,10,1,'Wildlife','Sparkle. Fireflies glint glassy notes after dusk; higher flight, higher notes.'),
  range('dayLength','Day length',4,96,1,'Day','Bars in one full day. Dawn wakes the finches, noon brings the bees, night belongs to frogs and fireflies.','bars'),
  range('percussion','Footfall level',0,1,.05,'Levels','Loudness of the hares’ footfalls and of the land when you play it.'),
  range('bass','Croak level',0,1,.05,'Levels','Loudness of the frogs.'),
  range('melody','Song level',0,1,.05,'Levels','Loudness of the finches.'),
  range('drone','Hum level',0,1,.05,'Levels','Loudness of the bees’ flower drones.'),
  range('sparkle','Glint level',0,1,.05,'Levels','Loudness of the fireflies.'),
  range('echo','Delay level',0,.45,.01,'Space','Amount of every voice sent to the shared delay.'),
  range('delayTime','Delay time',.08,.8,.01,'Space','Time between repeats.','s'),
  range('feedback','Delay feedback',0,.6,.01,'Space','Length of the delay tail.')
 ],
 appearanceControls:[
  {key:'grassColour',label:'Grass',kind:'color',section:'Island',description:'Colour of the meadow tops and grass tufts.'},
  {key:'leafColour',label:'Leaves',kind:'color',section:'Island',description:'Colour of the tree canopies.'},
  {key:'waterColour',label:'Water',kind:'color',section:'Island',description:'Colour of the lake; deep water darkens toward it.'},
  range('ambientOcclusion','Voxel shading',0,1,.05,'Light','Soft shading where voxels meet, which gives the blocks their depth.'),
  range('sunlight','Sunlight',.3,1.6,.05,'Light','Strength of the sun and moon light and the shadows they cast.'),
  range('atmosphere','Atmosphere',0,1,.05,'Light','Haze that softens distant parts of the island into the sky.'),
  range('clouds','Clouds',0,1,.05,'Light','Drifting voxel clouds and the shadows they cast.'),
  range('wind','Wind',0,1.5,.05,'Motion','Sway of leaves, grass and flowers.'),
  range('drift','Idle orbit',0,1,.05,'Motion','Slow rotation of the island when nobody is touching it.'),
  range('notes','Sound particles',0,1,.05,'Readouts','Voxel notes, ripples and dust that show which animal made each sound.'),
  range('labels','Label contrast',0,1,.05,'Readouts','Contrast behind the day controls and opacity of the animal labels.')
 ]
};

const MATERIAL={grass:{material:.18,damping:.55,brightness:.42},sand:{material:.06,damping:.86,brightness:.24},stone:{material:.74,damping:.26,brightness:.72},snow:{material:.04,damping:.9,brightness:.3},bed:{material:.1,damping:.8,brightness:.3}};

/**
 * One animal or the land, as a voice. `kind` is the sound event; `who` gives
 * species, traits, degree, octave and material. Levels come from the sound panel.
 */
export function groveVoice(kind,who,sound,quantize){
 const t=who.traits||{size:.5,energy:.5,voice:.5},level=k=>clamp(sound[k]??.75),pan=clamp(((who.x??SIZE/2)/SIZE-.5)*1.3,-.8,.8);
 const midi=quantize(Math.round(who.degree||0),who.octave||0);
 if(kind==='footfall'||kind==='land'){const m=MATERIAL[who.material]||MATERIAL.grass;return{midi,duration:.14,options:{waveform:'resonator',...m,strike:.2+t.voice*.45,excitation:kind==='land'?.3:.12,attack:.002,decay:.22,sustain:kind==='land'?.25:0,release:.35+(1-m.damping)*.6,cutoff:1600+t.voice*7400,resonance:.7,velocity:(.48+t.size*.28)*level('percussion'),pan}};}
 if(kind==='croak')return{midi,duration:.11,options:{waveform:'sawtooth',ratio:.5,index:1+t.voice*1.6,cutoff:220+t.voice*900,resonance:4.5+t.voice*5,attack:.004,decay:.08,sustain:kind==='carry'?.5:.3,release:.12,crush:.06,velocity:.66*level('bass'),pan}};
 if(kind==='song')return{midi,duration:.14,options:{waveform:'sine',ratio:t.voice>.5?3:2,index:.3+t.voice*1.35,attack:.008,decay:.11,sustain:.32,release:.18,cutoff:4800+t.voice*3600,glide:.03,velocity:.54*level('melody'),pan}};
 if(kind==='hum')return{midi,duration:who.duration||1.6,options:{waveform:'wavetable',tablePosition:.12+t.voice*.5,tableWarp:.08+t.voice*.2,attack:.35,decay:.5,sustain:.72,release:1.2,cutoff:1100+t.voice*3000,resonance:1.2,detune:5+t.voice*12,velocity:.34*level('drone'),pan}};
 if(kind==='glint')return{midi,duration:.2,options:{waveform:'roses',roseGlass:.9,roseBody:.12,roseDecay:.45+t.voice*.45,roseWidth:.3,attack:.002,decay:.35,sustain:.02,release:1.4,cutoff:12000,velocity:(.26+t.voice*.18)*level('sparkle'),pan}};
 if(kind==='water')return{midi,duration:.16,options:{waveform:'sine',ratio:2.4,index:.8,attack:.002,decay:.14,sustain:.12,release:.5,cutoff:9000,velocity:.5*level('percussion'),pan}};
 return{midi,duration:.12,options:{waveform:'triangle',velocity:.4,pan}};
}

/** The voice an animal makes while carried, pitched by the ground beneath it. */
function carryVoice(a,world,sound,quantize){
 const h=world.height(a.x,a.z),deg=Math.max(0,h-SEA),traits=a.traits,x=a.x;
 if(a.species==='hare')return groveVoice('land',{traits,x,degree:deg,octave:0,material:materialAt(h)},sound,quantize);
 if(a.species==='frog'){const v=groveVoice('croak',{traits,x,degree:deg%5,octave:-1},sound,quantize);v.options.sustain=.5;return v;}
 if(a.species==='finch')return groveVoice('song',{traits,x,degree:deg,octave:1},sound,quantize);
 if(a.species==='bee')return groveVoice('hum',{traits,x,degree:deg,octave:0},sound,quantize);
 return groveVoice('glint',{traits,x,degree:deg,octave:2},sound,quantize);
}

const PHASES=[[.21,'Night'],[.3,'Dawn'],[.45,'Morning'],[.55,'Noon'],[.7,'Afternoon'],[.79,'Dusk'],[.9,'Evening'],[1.01,'Night']];
export const phaseName=day=>PHASES.find(([end])=>day<end)[1];
const minuteOfDay=day=>Math.min(1439,Math.floor(day*1440+1e-8));
const clockText=day=>{const minutes=minuteOfDay(day);return String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0');};

// A drag freezes time only for that contact. Hold deliberately latches it.
// Solos gate new attacks for one bar, leaving live touches and decay alone.
export class GroveConductor{
 constructor(world){this.world=world;this.held=false;this.drag=null;this.solo=null;this.remaining=0;}
 get frozen(){return this.held||!!this.drag;}
 grab(id){if(this.drag)return false;this.drag={id,day:this.world.day};return true;}
 seek(minutes){this.world.day=clamp(Math.round(minutes),0,1439)/1440;}
 release(id,cancelled=false){
  if(!this.drag||id!==this.drag.id)return;
  if(cancelled)this.world.day=this.drag.day;
  this.drag=null;
 }
 isolate(species){this.solo=species;this.remaining=species?16:0;}
 enabled(species,sound){return this.world.counts[species]>0&&(sound[ROLE_LEVEL[species]]??1)>0;}
 step(index,at,beat,sound){
  if(!this.frozen)this.world.advanceDay(1/16,sound.dayLength);
  if(this.solo&&(!this.enabled(this.solo,sound)||this.world.activity(this.solo)<.18||!this.remaining))this.isolate(null);
  const events=this.world.step(index,at,beat,k=>(!this.solo||this.solo===k)&&this.enabled(k,sound));
  if(this.solo)this.remaining--;
  return events;
 }
}

// Shared cut-paper silhouettes for the buttons and the pins over each caller.
const SILHOUETTE={
 hare:'M1 9h2V7h2V6h4V4H8V0h2v2h1v3h1V0h2v5h1v1h1v3h-3v3h1v1H9v-2H8v1h1v1H3v-2H1z M13 6h1v1h-1z',
 frog:'M1 8h2V5h1V2h3v2h3V2h3v3h1v3h2v3h-2v1h2v1h-5v-2H6v2H1v-1h2v-1H1z M5 3h1v2H5z M11 3h1v2h-1z M5 7h7v1H5z',
 finch:'M0 5l5 2V6h3V3h2V2h4v2l3 1-3 1v2h-2v2h-2v2h2v1H7v-1h2v-2H6L4 8H1z M12 3h1v1h-1z M6 7h4L8 8H6z',
 bee:'M1 8l2-2h3L4 4V2h3l2 3 2-3h2v2l-2 2h3l2 2v2l-2 2H5l-2-2z M6 6h1v6H6z M9 6h1v6H9z M13 8h1v1h-1z',
 firefly:'M0 9h1V7h2V6h3v1h1v2h1v2H6v1H2v-1H0z M7 6L3 2V1h3l3 4V2h2v3l3-2v3h-2v2h-2l-1 2z M12 9l4-1v2z M0 5l1-2 2 2z'
};
const speciesIcon=k=>`<svg aria-hidden="true" viewBox="0 0 17 14"><path fill-rule="evenodd" d="${SILHOUETTE[k]}"/></svg>`;

// Contact is a held state, independent of animated ripples and note particles.
export function drawStrumContacts(c,contacts){
 for(const q of contacts.values()){
  if(q.kind!=='land')continue;
  c.save();c.translate(q.x,q.y);c.beginPath();c.arc(0,0,30,0,Math.PI*2);
  for(const sign of [-1,1]){
   c.moveTo(0,sign*26);c.lineTo(0,sign*36);
   c.moveTo(sign*26,0);c.lineTo(sign*36,0);
  }
  c.lineCap='round';c.lineWidth=6;c.strokeStyle='#0c202cf2';c.stroke();
  c.lineWidth=2.5;c.strokeStyle=q.water?'#9ffaff':'#ffe095';c.stroke();c.restore();
 }
}

// Keep the projected body and its label together in the free half of the stage.
export function traitDock(w,h,foot,labelTop){
 if(w>560){
  if(foot.x<w/2)return {dock:'right',room:h-84};
  return {dock:'left',room:h-138};
 }
 const above=labelTop-136,below=h-68-foot.y-20;
 return {dock:above>below?'top':'left',room:Math.max(70,Math.floor(Math.max(above,below)))};
}

export function syncDayHold(button,held){
 if(button.getAttribute('aria-pressed')===String(held))return;
 button.setAttribute('aria-pressed',String(held));
 button.firstChild.nodeValue=held?'Resume':'Hold';
 button.setAttribute('aria-label',held?'Resume the day':'Hold time of day');
}

// A touch immediately following a drag can deliver down/up without a click.
// Commit it on release inside the button, ignoring a subsequent touch click.
// Native mouse, keyboard and assistive activations still use click.
export function bindDayHold(button,toggle){
 let touchId=null,fromTouch=false;
 button.addEventListener('pointerdown',e=>{
  fromTouch=e.pointerType==='touch';
  touchId=fromTouch?e.pointerId:null;
 });
 button.addEventListener('pointerup',e=>{
  if(e.pointerId!==touchId)return;
  touchId=null;
  const rect=button.getBoundingClientRect();
  if(e.clientX>=rect.left&&e.clientX<=rect.right&&e.clientY>=rect.top&&e.clientY<=rect.bottom)toggle();
 });
 const cancel=()=>{touchId=null;};
 button.addEventListener('pointercancel',cancel);
 button.addEventListener('lostpointercapture',cancel);
 button.addEventListener('click',e=>{if(!fromTouch||e.detail===0)toggle();});
 return cancel;
}

export function mount(host,api){
 const shell=document.createElement('div');shell.className='grove-instrument';shell.style.cssText='position:relative;width:100%;height:100%;min-height:0;overflow:hidden;';host.append(shell);
 const style=document.createElement('style');style.textContent=`
 .grove-instrument{font:11px "SFMono-Regular",Consolas,"Liberation Mono",monospace;color:#eef2e6;container-type:inline-size}
 .grove-conductor,.grove-tools{position:absolute;top:10px;z-index:3;padding:4px;border-radius:13px;background:rgba(11,25,31,var(--grove-glass,.83));backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border:1px solid #ffffff2b;box-shadow:0 2px 6px #0002}
 .grove-conductor{left:10px;width:min(324px,calc(100% - 20px))}
 .grove-clock{display:grid;grid-template-columns:78px 1fr 56px;align-items:center;gap:4px}
 .grove-time{padding-left:8px;font-size:17px;font-weight:600;line-height:1.1;letter-spacing:.015em}
 .grove-phase{display:block;font-size:10px;line-height:1.4;color:#d4dfdf;letter-spacing:.05em;font-weight:400;text-transform:uppercase}
 .grove-sun{position:relative;height:44px;cursor:ew-resize;touch-action:none;border-radius:8px}
 .grove-sun svg{position:absolute;top:0;left:9px;width:calc(100% - 18px);height:44px;stroke:none}
 .grove-sun i{display:block;position:absolute;height:13px;width:13px;transform:translate(-50%,-50%);border-radius:50%;color:#ffda72;background:currentColor;box-shadow:0 0 0 3px #ffcc5940,0 0 12px #ffce6d88}
 .grove-sun[data-moon] i{color:#dbecff;box-shadow:0 0 0 3px #bfdcff40,0 0 12px #aedfff88}
 .grove-sun[data-moon] i:after{content:"";position:absolute;right:0;top:0;width:9px;height:9px;border-radius:50%;background:#354657}
 .grove-sun:is(:hover,:active,:focus-visible){background:#ffffff12}
 .grove-hold{height:40px;color:#ffe2a1;background:#ffd06316;border:1px solid #ffd0635c;border-radius:9px;touch-action:manipulation}
 .grove-hold[aria-pressed=true],.grove-sun:active+.grove-hold{color:#142432;background:#ffd372}
 .grove-ensemble{display:grid;grid-template-columns:repeat(5,1fr);gap:2px;border-top:1px solid #ffffff24;padding-top:3px}
 .grove-ensemble button{display:grid;justify-items:center;gap:3px;align-content:center;min-width:0;height:46px;color:#eef2e6;font-size:10px;border-radius:8px;touch-action:manipulation}
 .grove-ensemble svg,.grove-card .swatch svg{width:25px;height:21px;stroke:none;fill:var(--species)}
 .grove-ensemble button[data-rest] svg{fill:#a4afb1;opacity:.6}
 .grove-ensemble button:is(:hover,:focus-visible){background:#ffffff16}
 .grove-ensemble button[data-calling]{background:#ffffff18;box-shadow:inset 0 -2px var(--species)}
 .grove-ensemble button[data-calling] svg{fill:var(--species);opacity:1;filter:drop-shadow(0 0 4px color-mix(in srgb,var(--species) 65%,transparent))}
 .grove-ensemble button[aria-pressed=true]{box-shadow:inset 0 0 0 1px var(--species);color:var(--species);background:#0c161b}
 .grove-conductor :focus-visible{outline:2px solid #fff1b4;outline-offset:0}
 .grove-tools{right:10px;display:flex;gap:4px}
 .grove-tools button{min-width:58px;min-height:40px;padding:0 10px;border:1px solid transparent;border-radius:9px;background:transparent;color:#cfd8cf;font:inherit;letter-spacing:.04em;cursor:pointer}
 .grove-tools button[aria-pressed=true]{background:rgba(242,196,90,.18);border-color:rgba(242,196,90,.55);color:#fff3cf}
 .grove-card{position:absolute;left:12px;bottom:12px;z-index:3;width:min(300px,calc(100% - 24px));padding:12px 14px 10px;border-radius:14px;background:rgba(10,16,22,.66);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);border:1px solid rgba(255,255,255,.12);box-shadow:0 10px 30px rgba(0,0,0,.25)}
 .grove-card[hidden]{display:none}
 .grove-card{max-height:var(--grove-room);overflow:auto}
 .grove-card[data-dock=right]{left:auto;right:12px}
 .grove-card[data-dock=top]{bottom:auto;top:126px}
 .grove-card header{display:flex;align-items:center;gap:8px;margin-bottom:2px}
 .grove-card .swatch{--species:var(--grove-accent)}
 .grove-card b{font-size:13px;letter-spacing:.06em}
 .grove-card .role{color:#d0ddd6;margin:0 0 8px 33px}
 .grove-card button.close{margin-left:auto;min-width:32px;min-height:32px;border:0;border-radius:8px;background:transparent;color:#cfd8cf;font:16px/1 inherit;cursor:pointer}
 .grove-card label{display:grid;grid-template-columns:52px 1fr 34px;align-items:center;gap:8px;min-height:30px}
 .grove-card input{width:100%;accent-color:var(--grove-accent,#f2c45a)}
 .grove-card output{text-align:right;color:#cfd8cf}
 .grove-card .hint{color:#c1d0c9;margin:6px 0 0}
 @container (max-width:560px){
  .grove-conductor{width:calc(100% - 20px)}
  .grove-tools{top:auto;bottom:10px;right:50%;transform:translateX(50%)}
  .grove-card{bottom:68px;max-height:min(calc(100% - 198px),var(--grove-room))}
 }
 `;shell.append(style);
 const profile=signalRenderProfile(),gate=createFrameGate(profile.mobile?60:75),renderer=new GroveRenderer(shell,{mobile:profile.mobile});
 const surface=createSurface(shell,{label:'Grove. Drag an animal to carry it. Strum the land, scatter seed with Lure or plant flowers with Bloom. Two fingers, right-drag or Shift-drag to orbit. Pinch or scroll to zoom. Tab to change the time of day and hear individual animals.'});
 surface.canvas.style.cssText+='position:absolute;inset:0;z-index:2;';const c=surface.ctx;
 const world=new GroveWorld(7);
 const conductor=new GroveConductor(world),panel=document.createElement('section');
 panel.className='grove-conductor';panel.setAttribute('aria-label','Day and wildlife');
 panel.innerHTML=`<div class="grove-clock">
  <div class="grove-time"><span></span><span class="grove-phase" aria-live="polite"></span></div>
  <div class="grove-sun" tabindex="0" role="slider" aria-label="Time of day" aria-valuemin="0" aria-valuemax="1439" title="Drag the sun to change the music. Hold it still to stay there. Arrow keys move 15 minutes.">
   <svg viewBox="0 0 180 44" preserveAspectRatio="none" aria-hidden="true">
    <path d="M0 33C40 33 50 11 90 11S140 33 180 33" stroke="#aecee7" stroke-width="1.6"/>
    <path d="M45 22Q67 11 90 11T135 22" stroke="#ffdf89" stroke-width="2"/>
    <path d="M0 38h180M45 34v6M90 34v6M135 34v6" stroke="#d2e3db88"/>
    <path fill="#d0e9ff" d="M9 13l1-3 1 3 3 1-3 1-1 3-1-3-3-1z M161 7h2v2h-2z M171 16l1-3 1 3 3 1-3 1-1 3-1-3-3-1z"/>
   </svg><i aria-hidden="true"></i>
  </div>
  <button class="grove-hold" type="button" title="Hold this time of day while the animals keep playing">Hold</button>
 </div><div class="grove-ensemble" role="group" aria-label="Audition an animal or solo its part for one bar"></div>`;
 shell.append(panel);
 const sun=panel.querySelector('.grove-sun'),disc=sun.querySelector('i'),time=panel.querySelector('.grove-time span'),phase=panel.querySelector('.grove-phase'),hold=panel.querySelector('.grove-hold'),ensemble=panel.querySelector('.grove-ensemble');
 const pins={},buttons={};
 for(const k of SPECIES_ORDER){
  pins[k]=new Path2D(SILHOUETTE[k]);
  const b=buttons[k]=document.createElement('button');b.type='button';b.dataset.species=k;b.style.setProperty('--species',SPECIES_COLOUR[k]);
  b.innerHTML=speciesIcon(k)+'<span>'+SPECIES[k].name+'</span>';ensemble.append(b);
 }
 const toolbar=document.createElement('div');toolbar.className='grove-tools';toolbar.setAttribute('role','group');toolbar.setAttribute('aria-label','Touch tool');
 for(const [tool,label,title]of[['play','Strum','Touch the land to sound it. (P)'],['lure','Lure','Scatter seed to draw hares and finches. (L)'],['bloom','Bloom','Plant a flower; its note is set by the ground. (B)']]){const b=document.createElement('button');b.type='button';b.dataset.tool=tool;b.textContent=label;b.title=title;b.setAttribute('aria-pressed',String(tool==='play'));toolbar.append(b);}
 shell.append(toolbar);
 const card=document.createElement('section');card.className='grove-card';card.hidden=true;card.setAttribute('aria-label','Selected animal');
 card.innerHTML=`<header><span class="swatch"></span><b></b><button type="button" class="close" aria-label="Close">×</button></header><p class="role"></p>${TRAITS.map(([key,label,description])=>`<label title="${description}"><span>${label}</span><input type="range" min="0" max="1" step="0.01" data-trait="${key}" aria-label="${label}"><output></output></label>`).join('')}<p class="hint"></p>`;
 shell.append(card);
 const contacts=new Map();let touched=false,tool='play',selected=null,playing=false,tick=0,last=0,destroyed=false,idle=99,visuals=[],lastStatus='',hintAlpha=1,lastAudition=0,view=renderer.view;
 const sound=()=>api.state.sound,look=()=>({...definition.defaultAppearance,...api.state.appearance});
 const animal=id=>world.animals.find(a=>a.id===id);
 const headPoint=a=>renderer.project(a.x,a.y+(a.species==='hare'?2.8:1.5)*(.75+.6*a.traits.size),a.z);
 const play=(id,voice,when=api.audio.now)=>api.audio.pulse(id,voice.midi,{...api.state.sound,...voice.options},when,voice.duration);
 let preview=0,audioOrigin=0,lastReadout='',lastContrast=-1;
 function refreshPanel(){
  const day=world.day,minutes=minuteOfDay(day),name=phaseName(day),held=conductor.held;
  const readout=[minutes,name,held,conductor.frozen].join('|');
  if(readout!==lastReadout){
   lastReadout=readout;time.textContent=clockText(day);
   if(phase.textContent!==name)phase.textContent=name;
   sun.setAttribute('aria-valuenow',String(minutes));sun.setAttribute('aria-valuetext',name+' '+time.textContent+(conductor.frozen?', held':''));
   sun.toggleAttribute('data-moon',day<.25||day>=.75);
   disc.style.left=`calc(${100*day}% + ${9-18*day}px)`;disc.style.top=(22+11*Math.cos(2*Math.PI*day))+'px';
   syncDayHold(hold,held);
  }
  for(const k of SPECIES_ORDER){
   const b=buttons[k],solo=conductor.solo===k,rest=world.activity(k)<.18,disabled=!conductor.enabled(k,sound());
   const calling=world.animals.some(a=>a.species===k&&a.sounding>0);
   b.toggleAttribute('data-calling',calling&&!disabled);
   const state=[playing,solo,rest,disabled].join('|');
   if(b.dataset.state===state)continue;
   b.dataset.state=state;b.toggleAttribute('data-rest',rest);b.disabled=disabled;
   b.setAttribute('aria-pressed',String(solo));b.lastElementChild.textContent=solo?'Solo':SPECIES[k].name;
   const action=disabled?'Off':solo?'End solo':rest?'Resting. Tap to audition':playing?'Solo for one bar':'Tap to audition';
   b.title=SPECIES[k].name+' · '+SPECIES[k].role+'. '+action;b.setAttribute('aria-label',b.title);
  }
 }
 function light(a){a.sounding=1;a.lastSound=world.time;if(a.species==='firefly')a.blink=1;}
 async function audition(k){
  const a=world.animals.find(a=>a.species===k&&!a.carried);
  if(!a||!conductor.enabled(k,sound()))return;
  const token=++preview;
  if(await api.audio.start()===false||token!==preview||destroyed||!animal(a.id))return;
  const e=k==='finch'?world.song(a,world.perchDegree(a),world.time):k==='frog'?world.croak(a,world.time,60/api.state.bpm/4):
   k==='firefly'?world.glint(a,world.time):k==='hare'?world.footfall(a,a.x,a.z,world.time):{kind:'hum',degree:a.visit?.degree??world.flowers[0]?.degree??0,duration:.55};
  const voice=groveVoice(e.kind,{...e,x:a.x,traits:a.traits},sound(),api.quantize);
  if(play('grove-call-'+a.id,voice))light(a);
 }
 ensemble.addEventListener('click',e=>{
  const k=e.target.closest('button')?.dataset.species;if(!k)return;
  touched=true;idle=0;
  const end=conductor.solo===k;
  conductor.isolate(!end&&playing&&world.activity(k)>=.18?k:null);
  if(!end)audition(k);
  refreshPanel();
 });
 function seek(minutes){
  const before=world.day;
  conductor.seek(minutes);touched=true;idle=0;
  // Crossing a change of shift previews the arriving player even when stopped.
  const k=world.activity('firefly')>=.18?'firefly':world.activity('bee')>=.18?'bee':'finch';
  if(!playing&&(phaseName(before)!==phaseName(world.day)||!conductor.drag?.heard)){
   audition(k);if(conductor.drag)conductor.drag.heard=true;
  }
  refreshPanel();
 }
 function turn(p){if(conductor.drag?.id===p.id)seek((p.x-9)/Math.max(1,sun.clientWidth-18)*1440);}
 function releaseSun(id,cancelled){
  if(conductor.drag?.id!==id)return;
  conductor.release(id,cancelled);if(cancelled)preview++;else api.save();refreshPanel();
 }
 const unbindSun=bindPointers(sun,{
  down:p=>{if(!conductor.grab(p.id))return false;turn(p);},
  move:turn,up:p=>releaseSun(p.id,false),cancel:p=>releaseSun(p.id,true)
 });
 function toggleHold(){conductor.held=!conductor.held;touched=true;idle=0;refreshPanel();api.save();}
 const cancelHold=bindDayHold(hold,toggleHold);
 sun.addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey)return;
  const minutes=minuteOfDay(world.day),deltas={ArrowLeft:-15,ArrowDown:-15,ArrowRight:15,ArrowUp:15,PageUp:180,PageDown:-180,Home:-minutes,End:1439-minutes};
  if(e.key===' '||e.key==='Enter'){if(!e.repeat)toggleHold();}
  else if(Object.hasOwn(deltas,e.key)){seek(minutes+deltas[e.key]);api.save();}
  else if(e.key==='Escape'&&conductor.drag)releaseSun(conductor.drag.id,true);
  else return;
  e.preventDefault();
 });
 refreshPanel();
 function setTool(next){if(!['play','lure','bloom'].includes(next))return;tool=next;for(const b of toolbar.children)b.setAttribute('aria-pressed',String(b.dataset.tool===tool));api.save();}
 function select(id){selected=id;const a=animal(id);card.hidden=!a;if(!a)return;const sp=SPECIES[a.species];card.style.setProperty('--grove-accent',SPECIES_COLOUR[a.species]);card.querySelector('.swatch').innerHTML=speciesIcon(a.species);card.querySelector('b').textContent=sp.name.toUpperCase();card.querySelector('.role').textContent=sp.role;card.querySelector('.hint').textContent=a.species==='finch'?'Voice also changes its plumage.':a.species==='hare'?'Carry it over stone, sand or snow to hear the ground.':a.species==='bee'?'Plant flowers to change its notes.':a.species==='frog'?'Larger frogs croak an octave lower.':'Glints only after dusk.';refreshCard();}
 function refreshCard(){
  const a=animal(selected);
  if(!a||[...contacts.values()].some(q=>q.kind==='animal')){card.hidden=true;return;}
  const foot=renderer.project(a.x,a.y,a.z),label=headPoint(a);
  const {dock,room}=traitDock(surface.width,surface.height,foot,label.y-24);
  if(card.dataset.dock!==dock)card.dataset.dock=dock;
  card.style.setProperty('--grove-room',room+'px');card.hidden=false;
  for(const input of card.querySelectorAll('input')){const v=a.traits[input.dataset.trait];if(document.activeElement!==input)input.value=v;input.nextElementSibling.textContent=Math.round(v*100);}
 }
 card.addEventListener('input',e=>{const input=e.target.closest('input[data-trait]'),a=animal(selected);if(!input||!a)return;a.traits[input.dataset.trait]=clamp(Number(input.value));input.nextElementSibling.textContent=Math.round(a.traits[input.dataset.trait]*100);
  const now=performance.now();if(now-lastAudition>140){lastAudition=now;api.audio.start();play('grove-trait-'+a.id,carryVoice(a,world,api.state.sound,api.quantize));a.sounding=1;}api.save();});
 card.querySelector('.close').addEventListener('click',()=>{select(null);});
 toolbar.addEventListener('click',e=>{const b=e.target.closest('[data-tool]');if(b)setTool(b.dataset.tool);});

 function resize(){surface.resize();renderer.resize(surface.width,surface.height);}
 function pickAnimal(x,y){let best=null,d=Math.max(26,Math.min(surface.width,surface.height)*.045);for(const a of world.animals){if(a.asleep&&(a.species==='bee'||a.species==='firefly'))continue;const p=renderer.project(a.x,a.y+.35,a.z);if(!p.visible)continue;const e=Math.hypot(p.x-x,p.y-y);if(e<d){d=e;best=a;}}return best;}
 function ground(x,y){const r=renderer.ray(x,y);return world.pick(r.origin,r.dir);}
 function landVoice(g){const h=world.height(g.x,g.z);return g.water?groveVoice('water',{x:g.x,degree:4+Math.max(0,SEA-h),octave:1},api.state.sound,api.quantize):groveVoice('land',{x:g.x,degree:Math.max(0,h-SEA),octave:0,material:materialAt(h)},api.state.sound,api.quantize);}
 const visual=(event)=>visuals.push(event);
 function down(p){
  resize();idle=0;touched=true;
  // A second finger turns a land or tool touch into a two-finger orbit and pinch.
  const first=[...contacts.entries()].find(([,q])=>q.kind==='land'||q.kind==='tap'||q.kind==='orbit');
  if(first||p.event?.shiftKey){if(first&&first[1].kind!=='orbit'){const [id,q]=first;if(q.source)(api.noteCancel||api.noteOff)(q.source);contacts.set(id,{kind:'orbit',x:q.x??p.x,y:q.y??p.y,x0:q.x??p.x,y0:q.y??p.y,moved:true});}contacts.set(p.id,{kind:'orbit',x:p.x,y:p.y,x0:p.x,y0:p.y,moved:!!first});return;}
  const a=pickAnimal(p.x,p.y);
  if(a){const q={kind:'animal',id:a.id,x0:p.x,y0:p.y,moved:false,source:'grove-carry-'+p.id};contacts.set(p.id,q);const v=carryVoice(a,world,api.state.sound,api.quantize);q.voice=v;api.noteOn(q.source,v.midi,v.options);a.sounding=1;select(a.id);return;}
  const g=ground(p.x,p.y);
  if(g&&tool==='play'){const q={x:p.x,y:p.y,water:g.water,kind:'land',cell:Math.floor(g.x)+','+Math.floor(g.z),source:'grove-land-'+p.id};contacts.set(p.id,q);const v=landVoice(g);api.noteOn(q.source,v.midi,v.options);visual({kind:'land',species:'hare',x:g.x,y:g.y,z:g.z,at:world.time,colour:g.water?'#bff4ff':'#fff0c8'});return;}
  if(g&&tool==='lure'){const l=world.addLure(g.x,g.z),q={kind:'tap',x:p.x,y:p.y};contacts.set(p.id,q);if(l){const v=groveVoice('glint',{x:g.x,degree:4,octave:1,traits:{size:.5,energy:.5,voice:.7}},{...api.state.sound,sparkle:1},api.quantize);q.source='grove-lure-'+p.id;api.noteOn(q.source,v.midi,v.options);visual({kind:'lure',x:l.x,y:l.y,z:l.z,at:world.time,colour:'#ffd27a'});}api.save();return;}
  if(g&&tool==='bloom'){const f=world.plantFlower(g.x,g.z);contacts.set(p.id,{kind:'tap',x:p.x,y:p.y});if(f){const v=groveVoice('hum',{x:f.x,degree:f.degree,octave:0,duration:1.4,traits:{size:.5,energy:.5,voice:.5}},{...api.state.sound,drone:1},api.quantize);api.noteOn('grove-bloom-'+p.id,v.midi,v.options);contacts.get(p.id).source='grove-bloom-'+p.id;visual({kind:'bloom',x:f.x,y:f.y,z:f.z,at:world.time,colour:'#ffffff'});}api.save();return;}
  contacts.set(p.id,{kind:'orbit',x:p.x,y:p.y,x0:p.x,y0:p.y,moved:false});
 }
 function orbitContacts(){return[...contacts.values()].filter(q=>q.kind==='orbit');}
 function move(p){
  const q=contacts.get(p.id);if(!q)return;idle=0;
  if(q.kind==='animal'){const a=animal(q.id);if(!a)return;if(!q.moved&&Math.hypot(p.x-q.x0,p.y-q.y0)>7)q.moved=true;if(!q.moved)return;const g=ground(p.x,p.y);if(g){world.carry(a,g.x,g.z);const v=carryVoice(a,world,api.state.sound,api.quantize);if(v.midi!==q.voice.midi){api.noteUpdate(q.source,v.midi,v.options);q.voice=v;a.sounding=1;}}return;}
  if(q.kind==='land'){const g=ground(p.x,p.y);if(!g)return;q.x=p.x;q.y=p.y;q.water=g.water;const cell=Math.floor(g.x)+','+Math.floor(g.z);if(cell===q.cell)return;q.cell=cell;const v=landVoice(g);api.noteUpdate(q.source,v.midi,v.options);play('grove-strum-'+cell,v);visual({kind:'land',species:'hare',x:g.x,y:g.y,z:g.z,at:world.time,colour:g.water?'#bff4ff':'#fff0c8'});return;}
  if(q.kind==='orbit'){
   const others=orbitContacts();
   if(others.length>=2){const [a,b]=others,before=Math.hypot(a.x-b.x,a.y-b.y);q.x=p.x;q.y=p.y;const after=Math.hypot(a.x-b.x,a.y-b.y);if(before>10)view.zoom=clamp(view.zoom*after/before,.7,3.2);q.moved=true;return;}
   view.yaw+=(p.x-q.x)*.008;view.pitch=clamp(view.pitch+(p.y-q.y)*.006,.12,1.38);if(Math.hypot(p.x-q.x0,p.y-q.y0)>6)q.moved=true;q.x=p.x;q.y=p.y;
  }
 }
 function end(p,cancelled=false){
  const q=contacts.get(p.id);if(!q)return;contacts.delete(p.id);
  if(q.source)(cancelled?(api.noteCancel||api.noteOff):api.noteOff)(q.source);
  if(q.kind==='animal'){const a=animal(q.id);if(a?.carried)world.drop(a);refreshCard();}
  if(q.kind==='orbit'&&!q.moved&&!cancelled)select(null);
  api.save();
 }
 const unbind=bindPointers(surface.canvas,{down,move,up:p=>end(p),cancel:p=>end(p,true)});
 const rightDrag=new Map(),onRightDown=e=>{if(e.pointerType!=='mouse'||e.button!==2)return;e.preventDefault();rightDrag.set(e.pointerId,{x:e.clientX,y:e.clientY});surface.canvas.setPointerCapture?.(e.pointerId);idle=0;touched=true;},onRightMove=e=>{const q=rightDrag.get(e.pointerId);if(!q)return;view.yaw+=(e.clientX-q.x)*.008;view.pitch=clamp(view.pitch+(e.clientY-q.y)*.006,.12,1.38);q.x=e.clientX;q.y=e.clientY;},onRightUp=e=>rightDrag.delete(e.pointerId);
 surface.canvas.addEventListener('pointerdown',onRightDown);surface.canvas.addEventListener('pointermove',onRightMove);surface.canvas.addEventListener('pointerup',onRightUp);surface.canvas.addEventListener('pointercancel',onRightUp);
 const onWheel=e=>{e.preventDefault();idle=0;view.zoom=clamp(view.zoom*Math.exp(-e.deltaY*.0015),.7,3.2);};surface.canvas.addEventListener('wheel',onWheel,{passive:false});
 const onKey=e=>{if(e.altKey||e.ctrlKey||e.metaKey)return;const k=e.key;idle=0;
  if(k==='ArrowLeft'||k==='ArrowRight'){view.yaw+=k==='ArrowLeft'?-.12:.12;e.preventDefault();}
  else if(k==='ArrowUp'||k==='ArrowDown'){view.pitch=clamp(view.pitch+(k==='ArrowUp'?.08:-.08),.12,1.38);e.preventDefault();}
  else if(k==='+'||k==='='){view.zoom=clamp(view.zoom*1.12,.7,3.2);e.preventDefault();}else if(k==='-'){view.zoom=clamp(view.zoom/1.12,.7,3.2);e.preventDefault();}
  else if(/^[plb]$/i.test(k)){setTool({p:'play',l:'lure',b:'bloom'}[k.toLowerCase()]);e.preventDefault();}
  else if(k==='Escape'){releaseAll();select(null);e.preventDefault();}};
 surface.canvas.addEventListener('keydown',onKey);
 function releaseAll(){
  preview++;rightDrag.clear();cancelHold();conductor.isolate(null);
  if(conductor.drag)releaseSun(conductor.drag.id,true);
  for(const [id,q]of contacts){if(q.source)(api.noteCancel||api.noteOff)(q.source);if(q.kind==='animal'){const a=animal(q.id);if(a?.carried)world.drop(a);}contacts.delete(id);}
 }

 function syncCounts(){const s=sound(),want=Object.fromEntries(SPECIES_ORDER.map(k=>[k,Math.round(s[COUNT_KEYS[k]]??world.counts[k])]));if(SPECIES_ORDER.some(k=>want[k]!==world.counts[k])){world.setCounts(want);if(selected&&!animal(selected))select(null);}}

 function overlay(v){
  const w=surface.width,h=surface.height,alpha=clamp(v.labels??.85),small=w<=560;c.clearRect(0,0,w,h);
  if(!renderer.ready)renderer.drawFallback(c,world,v);
  if(lastContrast!==alpha){lastContrast=alpha;shell.style.setProperty('--grove-glass',String(.52+.36*alpha));}
  refreshPanel();
  // Match each sounding animal to its silhouette. Stack nearby pins so that
  // two frogs at one bank stay distinguishable, even against dark foliage.
  const marked=[];
  for(const a of world.animals){
   if(a.sounding<=0||a.id===selected||!conductor.enabled(a.species,sound()))continue;
   const p=renderer.project(a.x,a.y+.5,a.z);
   if(!p.visible||p.x<12||p.x>w-12||p.y<30||p.y>h+10)continue;
   const head=headPoint(a);
   const x=p.x;let y=Math.min(p.y-23,head.y-15);
   while(marked.some(m=>Math.abs(m.x-x)<27&&Math.abs(m.y-y)<23))y-=24;
   if(y<12)continue;
   marked.push({x,y});c.save();c.globalAlpha=alpha*Math.min(1,a.sounding*3);
   c.strokeStyle=SPECIES_COLOUR[a.species];c.lineWidth=1.5;c.beginPath();c.moveTo(x,y);c.lineTo(x,head.y);c.stroke();
   c.fillStyle='#10212a';c.beginPath();c.roundRect(x-13,y-11,26,22,7);c.fill();c.stroke();
   c.fillStyle=SPECIES_COLOUR[a.species];c.translate(x-8.5,y-7);c.fill(pins[a.species],'evenodd');c.restore();
  }
  // Selected or carried animal: label and stalk.
  const a=animal(selected);
  if(a){const p=headPoint(a),g=renderer.project(a.x,world.surface(a.x,a.z),a.z);if(p.visible){c.save();c.globalAlpha=alpha;c.strokeStyle='rgba(255,255,255,.7)';c.lineWidth=1;if(a.carried){c.setLineDash([3,4]);c.beginPath();c.moveTo(p.x,p.y+14);c.lineTo(g.x,g.y);c.stroke();c.setLineDash([]);}
   c.font='10px "SFMono-Regular",Consolas,monospace';const text=SPECIES[a.species].name.toUpperCase()+' · '+SPECIES[a.species].role.split(' · ')[0].toUpperCase(),bw=c.measureText(text).width+24;
   c.fillStyle='rgba(10,16,22,.62)';c.beginPath();c.roundRect(p.x-bw/2,p.y-24,bw,18,9);c.fill();c.fillStyle=SPECIES_COLOUR[a.species];c.fillRect(p.x-bw/2+7,p.y-18,5,5);c.fillStyle='#f4f6ee';c.textAlign='center';c.fillText(text,p.x+4,p.y-11);c.restore();}}
  if((hintAlpha>0||conductor.solo)&&!a){
   const solo=SPECIES[conductor.solo],y=h-(small?83:28);
   c.save();c.globalAlpha=(solo?1:hintAlpha)*alpha;c.textAlign='center';c.font='11px "SFMono-Regular",Consolas,monospace';
   const text=solo?solo.name+' solo · '+solo.role:small?'Drag the sun · Tap icons to solo · Carry animals':'Drag the sun to dusk · Tap an icon to solo · Carry an animal · Shift-drag to orbit';
   const tw=Math.min(w-12,c.measureText(text).width+24);c.fillStyle='rgba(10,16,22,.8)';c.beginPath();c.roundRect(w/2-tw/2,y-13,tw,26,12);c.fill();c.fillStyle=solo?SPECIES_COLOUR[conductor.solo]:'#eef2e6';c.fillText(text,w/2,y+4,tw-18);c.restore();
  }
  drawStrumContacts(c,contacts);
 }

 function advance(when){
  // Keep travel times on the audio timeline if the graphics miss frames.
  const elapsed=when-audioOrigin-world.time;
  if(elapsed>0)world.update(elapsed,{playing:true,advanceDay:false,reducedMotion:api.reducedMotion});
 }
 return{
  frame(t,dt){
   if(destroyed||!gate.due(t*1000))return;dt=Math.min(.05,last?t-last:dt||.016);last=t;resize();syncCounts();
   const v=look(),s=sound(),reduced=api.reducedMotion;
   if(playing)advance(api.audio.now);
   else world.update(dt,{dayLength:s.dayLength,bpm:api.state.bpm,reducedMotion:reduced,advanceDay:!reduced&&!conductor.frozen});
   idle+=dt;if(idle>6&&!contacts.size&&!conductor.drag&&!reduced)view.yaw+=dt*.05*clamp(v.drift??.35);if(touched)hintAlpha=Math.max(0,hintAlpha-dt*.8);
   visuals=visuals.filter(e=>{
    if(e.at>world.time)return true;
    if(world.time-e.at<.4){
     if(e.animal)light(e.animal);
     if(e.flower)e.flower.lit=1;
     if(!reduced)renderer.spawn(e,world);
    }
    return false;
   });
   const carried=[...contacts.values()].find(q=>q.kind==='animal'&&q.moved)?.id||null;
   renderer.draw(world,v,{selected,carried,reduced,level:api.audio.snapshot().rms});
   const sky=renderer.lastSky,tone=k=>`rgb(${k.map(x=>Math.round(x*255)).join(',')})`;shell.style.background=`linear-gradient(${tone(sky.zenith)},${tone(sky.horizon)} 78%)`;
   overlay(v);if(selected)refreshCard();
   const status=`${phaseName(world.day)} ${clockText(world.day)} · ${world.animals.length} animals`;if(status!==lastStatus){lastStatus=status;api.setStatus(status);}
  },
  onStep(step,when){
   if(!playing)return;advance(api.audio.now);
   const beat=60/api.state.bpm/4,at=Math.max(world.time,when-audioOrigin),s=api.state.sound,index=tick++;
   for(const e of conductor.step(index,at,beat,s)){
    const a=e.animal,who={traits:a.traits,x:e.x??a.x,degree:e.degree,octave:e.octave,material:e.material,duration:e.duration},voice=groveVoice(e.kind,who,s,api.quantize),id='grove-'+e.kind+'-'+a.id+'-'+index;
    voice.options.velocity*=e.accent??1;
    if(!play(id,voice,when))continue;
    if(e.kind==='croak'&&a.traits.energy>.35)api.audio.pulse(id+'b',voice.midi,{...s,...voice.options,velocity:voice.options.velocity*.46},when+beat*.5,voice.duration*.72);
    visual({kind:e.kind,animal:a,flower:e.flower,species:a.species,x:e.x??a.x,y:e.y??a.y,z:e.z??a.z,material:e.material,at});
   }
  },
  setPlaying(value){
   value=Boolean(value);
   if(value&&!playing){tick=0;audioOrigin=api.audio.now-world.time;}
   if(!value){conductor.isolate(null);visuals=[];for(const a of world.animals){a.landing=null;a.phrase=null;}}
   playing=value;
  },
  update(){},
  cancel(){releaseAll();visuals=[];},
  getData(){return{...world.getData(),day:conductor.drag?.day??world.day,dayHeld:conductor.held,view:{yaw:+view.yaw.toFixed(3),pitch:+view.pitch.toFixed(3),zoom:+view.zoom.toFixed(3)},tool};},
  setData(data){releaseAll();visuals=[];world.setData(data);conductor.held=data?.dayHeld===true;if(data?.view){view.yaw=Number.isFinite(data.view.yaw)?data.view.yaw:view.yaw;view.pitch=clamp(Number(data.view.pitch)||view.pitch,.12,1.38);view.zoom=clamp(Number(data.view.zoom)||1,.7,3.2);}if(data?.tool)setTool(data.tool);select(null);refreshPanel();},
  destroy(){if(destroyed)return;destroyed=true;unbindSun();unbind();releaseAll();surface.canvas.removeEventListener('wheel',onWheel);surface.canvas.removeEventListener('pointerdown',onRightDown);surface.canvas.removeEventListener('pointermove',onRightMove);surface.canvas.removeEventListener('pointerup',onRightUp);surface.canvas.removeEventListener('pointercancel',onRightUp);surface.canvas.removeEventListener('keydown',onKey);renderer.dispose();surface.destroy();shell.remove();}
 };
}
