// Grove: a floating voxel island whose wildlife plays the music.
// Hares drum the ground, frogs hold the bass, finches sing from the trees,
// bees hum the flowers they visit and fireflies glint after dark. The day
// cycle decides who is awake. You carry animals, play the land itself,
// scatter lures, plant flowers and shape each animal's traits.
import {clamp,createSurface,bindPointers} from './kit.js';
import {signalRenderProfile,createFrameGate} from '../render-performance.js';
import {GroveWorld,SIZE,SEA,SPECIES,SPECIES_ORDER,TRAITS,materialAt} from './grove-world.js';
import {GroveRenderer,SPECIES_COLOUR,skyAt} from './grove-renderer.js';

const TAU=Math.PI*2,range=(key,label,min,max,step,section,description,unit='')=>({key,label,min,max,step,section,description,unit});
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
  range('labels','Label contrast',0,1,.05,'Readouts','Opacity of the clock, the wildlife row and the selected animal’s label.')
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
 if(kind==='song')return{midi,duration:.12,options:{waveform:'sine',ratio:t.voice>.5?3:2,index:.5+t.voice*2.2,attack:.003,decay:.1,sustain:.32,release:.22,cutoff:9000,glide:.03,velocity:.5*level('melody'),pan}};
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
const clockText=day=>{const minutes=Math.floor(day*24*60);return String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0');};

export function mount(host,api){
 const shell=document.createElement('div');shell.className='grove-instrument';shell.style.cssText='position:relative;width:100%;height:100%;min-height:0;overflow:hidden;';host.append(shell);
 const style=document.createElement('style');style.textContent=`
 .grove-instrument{font:11px "SFMono-Regular",Consolas,"Liberation Mono",monospace;color:#eef2e6}
 .grove-tools{position:absolute;top:10px;right:10px;display:flex;gap:4px;z-index:3;padding:4px;border-radius:12px;background:rgba(10,16,22,.55);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border:1px solid rgba(255,255,255,.1)}
 .grove-tools button{min-width:58px;min-height:40px;padding:0 10px;border:1px solid transparent;border-radius:9px;background:transparent;color:#cfd8cf;font:inherit;letter-spacing:.04em;cursor:pointer}
 .grove-tools button[aria-pressed=true]{background:rgba(242,196,90,.18);border-color:rgba(242,196,90,.55);color:#fff3cf}
 .grove-card{position:absolute;left:12px;bottom:12px;z-index:3;width:min(300px,calc(100% - 24px));padding:12px 14px 10px;border-radius:14px;background:rgba(10,16,22,.66);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);border:1px solid rgba(255,255,255,.12);box-shadow:0 10px 30px rgba(0,0,0,.25)}
 .grove-card[hidden]{display:none}
 .grove-card header{display:flex;align-items:center;gap:8px;margin-bottom:2px}
 .grove-card .swatch{width:12px;height:12px;border-radius:2px;box-shadow:inset 0 -3px 0 rgba(0,0,0,.25),inset 0 2px 0 rgba(255,255,255,.35)}
 .grove-card b{font-size:13px;letter-spacing:.06em}
 .grove-card .role{color:#a9b8ad;margin:0 0 8px 20px}
 .grove-card button.close{margin-left:auto;min-width:32px;min-height:32px;border:0;border-radius:8px;background:transparent;color:#cfd8cf;font:16px/1 inherit;cursor:pointer}
 .grove-card label{display:grid;grid-template-columns:52px 1fr 34px;align-items:center;gap:8px;min-height:30px}
 .grove-card input{width:100%;accent-color:var(--grove-accent,#f2c45a)}
 .grove-card output{text-align:right;color:#cfd8cf}
 .grove-card .hint{color:#8fa096;margin:6px 0 0}
 `;shell.append(style);
 const profile=signalRenderProfile(),gate=createFrameGate(profile.mobile?60:75),renderer=new GroveRenderer(shell,{mobile:profile.mobile});
 const surface=createSurface(shell,{label:'Grove. A voxel island whose animals play the music. Drag an animal to carry it somewhere else. Touch the land to play it. Use Lure to draw animals toward a spot and Bloom to plant a flower whose note bees will hum. Drag with two fingers, the right mouse button or Shift held to orbit; pinch or scroll to zoom. Select an animal to edit its size, energy and voice.'});
 surface.canvas.style.cssText+='position:absolute;inset:0;z-index:2;';const c=surface.ctx;
 const world=new GroveWorld(7);
 const toolbar=document.createElement('div');toolbar.className='grove-tools';toolbar.setAttribute('role','group');toolbar.setAttribute('aria-label','Touch tool');
 for(const [tool,label,title]of[['play','Play','Touch the land to sound it. (P)'],['lure','Lure','Scatter seed to draw hares and finches. (L)'],['bloom','Bloom','Plant a flower; its note is set by the ground. (B)']]){const b=document.createElement('button');b.type='button';b.dataset.tool=tool;b.textContent=label;b.title=title;b.setAttribute('aria-pressed',String(tool==='play'));toolbar.append(b);}
 shell.append(toolbar);
 const card=document.createElement('section');card.className='grove-card';card.hidden=true;card.setAttribute('aria-label','Selected animal');
 card.innerHTML=`<header><span class="swatch"></span><b></b><button type="button" class="close" aria-label="Close">×</button></header><p class="role"></p>${TRAITS.map(([key,label,description])=>`<label title="${description}"><span>${label}</span><input type="range" min="0" max="1" step="0.01" data-trait="${key}" aria-label="${label}"><output></output></label>`).join('')}<p class="hint"></p>`;
 shell.append(card);
 const contacts=new Map();let touched=false,tool='play',selected=null,playing=false,tick=0,last=0,destroyed=false,idle=99,visuals=[],lastStatus='',hintAlpha=1,lastAudition=0,view=renderer.view;
 const sound=()=>api.state.sound,look=()=>({...definition.defaultAppearance,...api.state.appearance});
 const animal=id=>world.animals.find(a=>a.id===id);
 const play=(id,voice,when=api.audio.now)=>api.audio.pulse(id,voice.midi,{...api.state.sound,...voice.options},when,voice.duration);
 function setTool(next){if(!['play','lure','bloom'].includes(next))return;tool=next;for(const b of toolbar.children)b.setAttribute('aria-pressed',String(b.dataset.tool===tool));api.save();}
 function select(id){selected=id;const a=animal(id);card.hidden=!a;if(!a)return;const sp=SPECIES[a.species];card.style.setProperty('--grove-accent',SPECIES_COLOUR[a.species]);card.querySelector('.swatch').style.background=SPECIES_COLOUR[a.species];card.querySelector('b').textContent=sp.name.toUpperCase();card.querySelector('.role').textContent=sp.role;card.querySelector('.hint').textContent=a.species==='finch'?'Voice also changes its plumage.':a.species==='hare'?'Carry it over stone, sand or snow to hear the ground.':a.species==='bee'?'Plant flowers to change its notes.':a.species==='frog'?'Larger frogs croak an octave lower.':'Glints only after dusk.';refreshCard();}
 function refreshCard(){const a=animal(selected);if(!a){card.hidden=true;return;}for(const input of card.querySelectorAll('input')){const v=a.traits[input.dataset.trait];if(document.activeElement!==input)input.value=v;input.nextElementSibling.textContent=Math.round(v*100);}}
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
  if(g&&tool==='play'){const q={x:p.x,y:p.y,kind:'land',cell:Math.floor(g.x)+','+Math.floor(g.z),source:'grove-land-'+p.id};contacts.set(p.id,q);const v=landVoice(g);api.noteOn(q.source,v.midi,v.options);visual({kind:'land',species:'hare',x:g.x,y:g.y,z:g.z,at:world.time,colour:g.water?'#bff4ff':'#fff0c8'});return;}
  if(g&&tool==='lure'){const l=world.addLure(g.x,g.z),q={kind:'tap',x:p.x,y:p.y};contacts.set(p.id,q);if(l){const v=groveVoice('glint',{x:g.x,degree:4,octave:1,traits:{size:.5,energy:.5,voice:.7}},{...api.state.sound,sparkle:1},api.quantize);q.source='grove-lure-'+p.id;api.noteOn(q.source,v.midi,v.options);visual({kind:'lure',x:l.x,y:l.y,z:l.z,at:world.time,colour:'#ffd27a'});}api.save();return;}
  if(g&&tool==='bloom'){const f=world.plantFlower(g.x,g.z);contacts.set(p.id,{kind:'tap',x:p.x,y:p.y});if(f){const v=groveVoice('hum',{x:f.x,degree:f.degree,octave:0,duration:1.4,traits:{size:.5,energy:.5,voice:.5}},{...api.state.sound,drone:1},api.quantize);api.noteOn('grove-bloom-'+p.id,v.midi,v.options);contacts.get(p.id).source='grove-bloom-'+p.id;visual({kind:'bloom',x:f.x,y:f.y,z:f.z,at:world.time,colour:'#ffffff'});}api.save();return;}
  contacts.set(p.id,{kind:'orbit',x:p.x,y:p.y,x0:p.x,y0:p.y,moved:false});
 }
 function orbitContacts(){return[...contacts.values()].filter(q=>q.kind==='orbit');}
 function move(p){
  const q=contacts.get(p.id);if(!q)return;idle=0;
  if(q.kind==='animal'){const a=animal(q.id);if(!a)return;if(!q.moved&&Math.hypot(p.x-q.x0,p.y-q.y0)>7)q.moved=true;if(!q.moved)return;const g=ground(p.x,p.y);if(g){world.carry(a,g.x,g.z);const v=carryVoice(a,world,api.state.sound,api.quantize);if(v.midi!==q.voice.midi){api.noteUpdate(q.source,v.midi,v.options);q.voice=v;a.sounding=1;}}return;}
  if(q.kind==='land'){q.x=p.x;q.y=p.y;const g=ground(p.x,p.y);if(!g)return;const cell=Math.floor(g.x)+','+Math.floor(g.z);if(cell===q.cell)return;q.cell=cell;const v=landVoice(g);api.noteUpdate(q.source,v.midi,v.options);play('grove-strum-'+cell,v);visual({kind:'land',species:'hare',x:g.x,y:g.y,z:g.z,at:world.time,colour:g.water?'#bff4ff':'#fff0c8'});return;}
  if(q.kind==='orbit'){
   const others=orbitContacts();
   if(others.length>=2){const [a,b]=others,before=Math.hypot(a.x-b.x,a.y-b.y);q.x=p.x;q.y=p.y;const after=Math.hypot(a.x-b.x,a.y-b.y);if(before>10)view.zoom=clamp(view.zoom*after/before,.7,3.2);q.moved=true;return;}
   view.yaw+=(p.x-q.x)*.008;view.pitch=clamp(view.pitch+(p.y-q.y)*.006,.12,1.38);if(Math.hypot(p.x-q.x0,p.y-q.y0)>6)q.moved=true;q.x=p.x;q.y=p.y;
  }
 }
 function end(p,cancelled=false){
  const q=contacts.get(p.id);if(!q)return;contacts.delete(p.id);
  if(q.source)(cancelled?(api.noteCancel||api.noteOff):api.noteOff)(q.source);
  if(q.kind==='animal'){const a=animal(q.id);if(a&&a.carried)world.drop(a);}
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
 function releaseAll(){for(const [id,q]of contacts){if(q.source)(api.noteCancel||api.noteOff)(q.source);if(q.kind==='animal'){const a=animal(q.id);if(a?.carried)world.drop(a);}contacts.delete(id);}}

 function syncCounts(){const s=sound(),want=Object.fromEntries(SPECIES_ORDER.map(k=>[k,Math.round(s[COUNT_KEYS[k]]??world.counts[k])]));if(SPECIES_ORDER.some(k=>want[k]!==world.counts[k])){world.setCounts(want);if(selected&&!animal(selected))select(null);}}

 function overlay(v){
  const w=surface.width,h=surface.height,alpha=clamp(v.labels??.85),small=w<520;c.clearRect(0,0,w,h);
  if(!renderer.ready)renderer.drawFallback(c,world,v);
  // Clock: the sun's arc, the hour and who is awake.
  const x0=14,y0=14,day=world.day,ink=`rgba(240,244,232,${alpha})`,dim=`rgba(240,244,232,${alpha*.55})`;
  c.save();c.fillStyle=`rgba(10,16,22,${.42*alpha})`;c.beginPath();c.roundRect(x0-6,y0-6,small?160:206,small?62:70,12);c.fill();
  const ax=x0+24,ay=y0+30,ar=18;c.strokeStyle=dim;c.lineWidth=1.2;c.beginPath();c.arc(ax,ay,ar,Math.PI,0);c.stroke();c.beginPath();c.moveTo(ax-ar-4,ay);c.lineTo(ax+ar+4,ay);c.stroke();
  const ang=Math.PI+(((day-.25)%1+1)%1)*TAU,up=Math.sin(ang)<=0,bx=ax+Math.cos(ang)*ar,by=ay+Math.sin(ang)*ar;c.fillStyle=up?'#ffd36a':'#cfe0ff';c.beginPath();c.arc(bx,by,4,0,TAU);c.fill();
  c.fillStyle=ink;c.font=`600 ${small?14:16}px "SFMono-Regular",Consolas,monospace`;c.fillText(clockText(day),x0+54,y0+20);c.font='10px "SFMono-Regular",Consolas,monospace';c.fillStyle=dim;c.fillText(phaseName(day).toUpperCase(),x0+54,y0+34);
  SPECIES_ORDER.forEach((s,i)=>{const act=world.activity(s),x=x0+54+i*(small?19:28),y=y0+46+(small?0:4);c.fillStyle=SPECIES_COLOUR[s];c.globalAlpha=alpha*(.2+.8*act);c.fillRect(x,y,small?8:10,small?8:10);c.globalAlpha=alpha*.8;if(!small){c.fillStyle=dim;c.font='8px "SFMono-Regular",Consolas,monospace';c.fillText(s[0].toUpperCase()+s.slice(1,3),x-1,y+20);}c.globalAlpha=1;});
  c.restore();
  // Selected or carried animal: label and stalk.
  const a=animal(selected);
  if(a){const p=renderer.project(a.x,a.y+1.1,a.z),g=renderer.project(a.x,world.surface(a.x,a.z),a.z);if(p.visible){c.save();c.globalAlpha=alpha;c.strokeStyle='rgba(255,255,255,.7)';c.lineWidth=1;if(a.carried){c.setLineDash([3,4]);c.beginPath();c.moveTo(p.x,p.y+14);c.lineTo(g.x,g.y);c.stroke();c.setLineDash([]);}
   c.font='10px "SFMono-Regular",Consolas,monospace';const text=SPECIES[a.species].name.toUpperCase()+' · '+SPECIES[a.species].role.split(' · ')[0].toUpperCase(),bw=c.measureText(text).width+24;
   c.fillStyle='rgba(10,16,22,.62)';c.beginPath();c.roundRect(p.x-bw/2,p.y-24,bw,18,9);c.fill();c.fillStyle=SPECIES_COLOUR[a.species];c.fillRect(p.x-bw/2+7,p.y-18,5,5);c.fillStyle='#f4f6ee';c.textAlign='center';c.fillText(text,p.x+4,p.y-11);c.restore();}}
  if(hintAlpha>0){c.save();c.globalAlpha=hintAlpha*alpha;c.textAlign='center';c.font='11px "SFMono-Regular",Consolas,monospace';const text=small?'Drag animals · tap land · two fingers orbit':'Drag animals to move them · touch the land to play it · right-drag or Shift-drag to orbit';const tw=c.measureText(text).width+24;c.fillStyle='rgba(10,16,22,.55)';c.beginPath();c.roundRect(w/2-tw/2,h-40,tw,24,12);c.fill();c.fillStyle='#eef2e6';c.fillText(text,w/2,h-24);c.restore();}
 }

 return{
  frame(t,dt){
   if(destroyed||!gate.due(t*1000))return;dt=Math.min(.05,last?t-last:dt||.016);last=t;resize();syncCounts();
   const v=look(),s=sound(),reduced=api.reducedMotion;
   world.update(dt,{dayLength:s.dayLength,bpm:api.state.bpm,reducedMotion:reduced,playing});
   idle+=dt;if(idle>6&&!contacts.size&&!reduced)view.yaw+=dt*.05*clamp(v.drift??.35);if(touched)hintAlpha=Math.max(0,hintAlpha-dt*.8);
   while(visuals.length&&visuals[0].at<=world.time)renderer.spawn(visuals.shift(),world);
   const carried=[...contacts.values()].find(q=>q.kind==='animal'&&q.moved)?.id||null;
   renderer.draw(world,v,{selected,carried,reduced,level:api.audio.snapshot().rms});
   const sky=skyAt(world.day),tone=k=>`rgb(${k.map(x=>Math.round(x*255)).join(',')})`;shell.style.background=`linear-gradient(${tone(sky.zenith)},${tone(sky.horizon)} 78%)`;
   overlay(v);if(selected)refreshCard();
   const status=`${phaseName(world.day)} ${clockText(world.day)} · ${world.animals.length} animals`;if(status!==lastStatus){lastStatus=status;api.setStatus(status);}
  },
  onStep(step,when){
   if(!playing)return;const beat=60/api.state.bpm/4,at=world.time+Math.max(0,when-api.audio.now),s=api.state.sound,index=tick++;
   for(const e of world.step(index,at,beat)){
    const a=e.animal,who={traits:a.traits,x:e.x??a.x,degree:e.degree,octave:e.octave,material:e.material,duration:e.duration},voice=groveVoice(e.kind,who,s,api.quantize),id='grove-'+e.kind+'-'+a.id+'-'+index;
    api.audio.pulse(id,voice.midi,{...s,...voice.options},when,voice.duration);
    if(e.kind==='croak'&&a.traits.energy>.35)api.audio.pulse(id+'b',voice.midi,{...s,...voice.options,velocity:voice.options.velocity*.6},when+beat*.5,voice.duration*.8);
    visual({kind:e.kind,species:a.species,x:e.x??a.x,y:e.y??a.y,z:e.z??a.z,material:e.material,at});
   }
  },
  setPlaying(value){value=Boolean(value);if(value&&!playing)tick=0;if(!value)for(const a of world.animals){a.landing=null;a.phrase=null;}playing=value;},
  update(){},
  cancel(){releaseAll();visuals=[];},
  getData(){return{...world.getData(),view:{yaw:+view.yaw.toFixed(3),pitch:+view.pitch.toFixed(3),zoom:+view.zoom.toFixed(3)},tool};},
  setData(data){releaseAll();world.setData(data);if(data?.view){view.yaw=Number.isFinite(data.view.yaw)?data.view.yaw:view.yaw;view.pitch=clamp(Number(data.view.pitch)||view.pitch,.12,1.38);view.zoom=clamp(Number(data.view.zoom)||1,.7,3.2);}if(data?.tool)setTool(data.tool);select(null);},
  destroy(){if(destroyed)return;destroyed=true;unbind();releaseAll();surface.canvas.removeEventListener('wheel',onWheel);surface.canvas.removeEventListener('pointerdown',onRightDown);surface.canvas.removeEventListener('pointermove',onRightMove);surface.canvas.removeEventListener('pointerup',onRightUp);surface.canvas.removeEventListener('pointercancel',onRightUp);surface.canvas.removeEventListener('keydown',onKey);renderer.dispose();surface.destroy();shell.remove();}
 };
}
