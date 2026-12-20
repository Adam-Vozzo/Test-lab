import {clamp,lerp,TAU,createSurface,bindPointers,label} from './kit.js';
import {MilkdropRenderer} from './milkdrop-renderer.js';

const FORMS=['flow','kaleido','tunnel','interference','plasma','orbit','lattice','spectral'];
const FORM_LABELS=['Fluid feedback','Kaleidoscope','Recursive tunnel','Wave interference','Plasma field','Orbital traces','Chromatic lattice','Spectral ribbons'];
const PALETTES=['prism','ice','ember','acid','silver'];
const BASE={fieldForm:'flow',palette:'prism',hue:.56,feedback:.88,warp:.6,motion:.5,scale:1,symmetry:5,lineWidth:1,detail:.65,exposure:1,colourSeparation:.25,response:1,zoom:.18,rotation:.15,mirror:0,raster:0};
const preset=(id,name,values)=>Object.freeze({id,name,appearance:Object.freeze({...BASE,...values})});

/** Original compositions. These are native feedback parameters, not .milk files. */
export const MILKDROP_PRESETS=Object.freeze([
  preset('prismatic-tide','Prismatic tide',{fieldForm:'flow',palette:'prism',hue:.54,feedback:.91,warp:.78,motion:.42,scale:1.1,detail:.78,colourSeparation:.32,rotation:.1}),
  preset('liquid-copper','Liquid copper',{fieldForm:'flow',palette:'ember',hue:.08,feedback:.94,warp:1.15,motion:.34,scale:1.6,lineWidth:1.6,detail:.42,exposure:.9,zoom:.12,rotation:-.16}),
  preset('hexagonal-prism','Hexagonal prism',{fieldForm:'kaleido',palette:'prism',hue:.72,feedback:.86,warp:.38,motion:.43,scale:.9,symmetry:6,lineWidth:.7,detail:.8,colourSeparation:.4,mirror:.88,rotation:.24}),
  preset('ice-mandala','Ice mandala',{fieldForm:'kaleido',palette:'ice',hue:.53,feedback:.93,warp:.65,motion:.3,scale:1.3,symmetry:10,lineWidth:1.3,detail:.54,mirror:1,zoom:-.15,rotation:-.13}),
  preset('recursive-gate','Recursive gate',{fieldForm:'tunnel',palette:'acid',hue:.2,feedback:.88,warp:.3,motion:.67,scale:.82,symmetry:4,lineWidth:.7,detail:.85,zoom:.8,rotation:.12,raster:.15}),
  preset('chromatic-vortex','Chromatic vortex',{fieldForm:'tunnel',palette:'prism',hue:.91,feedback:.95,warp:.72,motion:.46,scale:1.4,symmetry:8,lineWidth:1.5,detail:.5,colourSeparation:.65,zoom:.56,rotation:-.53}),
  preset('standing-waves','Standing waves',{fieldForm:'interference',palette:'ice',hue:.58,feedback:.72,warp:.25,motion:.28,scale:1.4,lineWidth:.6,detail:.95,colourSeparation:.12,zoom:0,rotation:0}),
  preset('moire-oscillator','Moiré oscillator',{fieldForm:'interference',palette:'silver',hue:.12,feedback:.89,warp:.8,motion:.36,scale:.7,symmetry:3,lineWidth:.55,detail:.88,mirror:.35,zoom:-.12,rotation:.17,raster:.22}),
  preset('ion-cloud','Ion cloud',{fieldForm:'plasma',palette:'prism',hue:.74,feedback:.87,warp:1.2,motion:.37,scale:1.45,lineWidth:1.8,detail:.45,exposure:.9,colourSeparation:.35,zoom:.08,rotation:-.1}),
  preset('solar-convection','Solar convection',{fieldForm:'plasma',palette:'ember',hue:.04,feedback:.94,warp:.85,motion:.25,scale:.73,lineWidth:2.1,detail:.78,exposure:.85,colourSeparation:.1,zoom:-.22,rotation:.08}),
  preset('orbital-ink','Orbital ink',{fieldForm:'orbit',palette:'silver',hue:.56,feedback:.95,warp:.28,motion:.38,scale:1.1,symmetry:3,lineWidth:.55,detail:.68,exposure:1.08,colourSeparation:.06,zoom:.06,rotation:.4}),
  preset('magnetic-loops','Magnetic loops',{fieldForm:'orbit',palette:'acid',hue:.31,feedback:.85,warp:.65,motion:.56,scale:.8,symmetry:8,lineWidth:1.25,detail:.9,colourSeparation:.35,zoom:-.24,rotation:-.32}),
  preset('diffraction-grid','Diffraction grid',{fieldForm:'lattice',palette:'prism',hue:.68,feedback:.79,warp:.4,motion:.42,scale:.76,symmetry:4,lineWidth:.6,detail:.95,colourSeparation:.5,zoom:.22,rotation:.08,raster:.28}),
  preset('circuit-weave','Circuit weave',{fieldForm:'lattice',palette:'acid',hue:.16,feedback:.91,warp:.92,motion:.3,scale:1.5,symmetry:6,lineWidth:1.2,detail:.55,colourSeparation:.12,mirror:.68,zoom:-.16,rotation:-.19,raster:.4}),
  preset('spectral-silk','Spectral silk',{fieldForm:'spectral',palette:'ice',hue:.48,feedback:.92,warp:.58,motion:.35,scale:1.2,symmetry:4,lineWidth:.8,detail:.78,colourSeparation:.2,zoom:.14,rotation:.05}),
  preset('phase-curtain','Phase curtain',{fieldForm:'spectral',palette:'ember',hue:.09,feedback:.82,warp:.95,motion:.52,scale:.7,symmetry:7,lineWidth:1.6,detail:.62,colourSeparation:.42,mirror:.8,zoom:-.2,rotation:-.08}),
  preset('bilateral-smoke','Bilateral smoke',{fieldForm:'flow',palette:'silver',hue:.6,feedback:.96,warp:.95,motion:.28,scale:.72,lineWidth:.65,detail:.8,colourSeparation:.07,mirror:1,zoom:.25,rotation:0}),
  preset('rose-window','Rose window',{fieldForm:'kaleido',palette:'ember',hue:.02,feedback:.9,warp:.85,motion:.32,scale:1.15,symmetry:12,lineWidth:.6,detail:.85,colourSeparation:.12,mirror:1,zoom:.1,rotation:.11})
]);

const range=(key,label,min,max,step,section,description,unit='')=>({key,label,min,max,step,section,description,unit});
export const definition={
  id:'milkdrop',name:'MilkDrop',layoutMode:'single',
  theme:{bg:'#05060a',fg:'#e9edf4',accent:'#a7e8e0',muted:'#818b9a'},
  defaultSound:{waveform:'wavetable',tablePosition:.24,tableWarp:.12,attack:.035,decay:.38,sustain:.62,release:1.35,cutoff:6800,resonance:1.15,detune:0,ratio:1.5,index:.12,gain:.62,pan:0,glide:.055,echo:.23,delayTime:.31,feedback:.3,expression:.8,sequenceMode:'refraction',gate:.78},
  defaultAppearance:{...MILKDROP_PRESETS[0].appearance,autoCycle:false,cycleSeconds:24,morphSeconds:3,touchResponse:.7,showReadout:true},
  soundControls:[
    {key:'waveform',label:'Oscillator',kind:'select',options:[['wavetable','Wavetable'],['sine','Sine'],['triangle','Triangle'],['sawtooth','Saw'],['square','Pulse']],section:'Voice',description:'Source waveform. Wavetable continuously blends rounded and harmonic tones.'},
    range('tablePosition','Wavetable position',0,1,.01,'Voice','Shape of the wavetable oscillator; active when Oscillator is Wavetable.'),
    range('tableWarp','Wavetable harmonics',0,1,.01,'Voice','Harmonic deformation of the wavetable oscillator.'),
    range('index','FM depth',0,2,.01,'Voice','Amount of frequency modulation, from a rounded tone to a metallic edge.'),
    range('ratio','FM ratio',.5,4,.25,'Voice','Modulator frequency relative to the played note.','×'),
    range('glide','Pitch glide',.005,.3,.005,'Expression','Time to move between scale notes while dragging.','s'),
    range('expression','Touch expression',0,1,.01,'Expression','Touch height controls filter and wavetable tone. With Orbit chords enabled, radius controls brightness and FM depth.'),
    range('echo','Delay level',0,.45,.01,'Delay','Level of the stereo echo added after the voices.'),
    range('delayTime','Delay time',.08,.75,.01,'Delay','Time between audible repeats.','s'),
    range('feedback','Delay feedback',0,.65,.01,'Delay','Amount of sound returned through the delay, controlling repeat length.'),
    {key:'sequenceMode',label:'Pattern',kind:'select',options:[['refraction','Refraction'],['drift','Drift'],['pulse','Pulse'],['chords','Chords']],section:'Sequence',description:'Notes generated by Play. Direct touches and held notes remain independent.'},
    range('gate','Step duration',.15,1.5,.01,'Sequence','Duration of sequenced notes relative to a sixteenth-note step.','×')
  ],
  appearanceControls:[
    {key:'fieldForm',label:'Field geometry',kind:'select',options:FORMS.map((id,i)=>[id,FORM_LABELS[i]]),section:'Field',description:'Select Orbital traces to reveal Orbit chords. Circle the centre to play notes and move out for a wider chord.'},
    range('scale','Pattern scale',.4,2,.01,'Field','Size of the source pattern before it enters the feedback loop.','×'),
    range('detail','Pattern detail',0,1,.01,'Field','Number and intricacy of curves, cells or bands in the selected geometry.'),
    range('symmetry','Radial divisions',2,12,1,'Field','Number of repeated sectors in radial and kaleidoscopic forms.'),
    range('lineWidth','Source width',.3,2.5,.05,'Field','Thickness of the new traces injected into the field.','×'),
    range('feedback','Trail persistence',0,.98,.01,'Feedback','How much of each previous frame survives into the next. Higher values make longer trails.'),
    range('warp','Flow distortion',0,1.5,.01,'Feedback','Curvature of the flow that transports and deforms the previous frame.'),
    range('motion','Flow speed',0,2,.01,'Feedback','Ambient speed of the feedback field. Zero stops autonomous drift.','×'),
    range('zoom','Radial flow',-1,1,.01,'Feedback','Direction and speed of image recirculation. Negative draws inward; positive moves outward.'),
    range('rotation','Flow rotation',-1,1,.01,'Feedback','Signed rotation of recirculating image history.'),
    range('mirror','Mirror blend',0,1,.01,'Feedback','Blend between the continuous field and mirrored feedback sampling.'),
    {key:'palette',label:'Colour mapping',kind:'select',options:[['prism','Prism'],['ice','Ice'],['ember','Ember'],['acid','Acid'],['silver','Silver']],section:'Colour',description:'Colour relationship used for source traces, waveform energy and feedback.'},
    range('hue','Hue rotation',0,1,.01,'Colour','Rotation of the selected colour mapping through its hue cycle.'),
    range('colourSeparation','Channel separation',0,1,.01,'Colour','Distance between red, green and blue feedback samples.'),
    range('exposure','Field exposure',.4,1.8,.01,'Colour','Overall brightness of the generated field, with highlights kept bounded.','×'),
    range('raster','Scanline texture',0,1,.01,'Colour','Subtle raster modulation of the field; interface text remains unchanged.'),
    range('response','Audio response',0,2,.01,'Response','Amount by which measured output volume and spectrum deform the field.','×'),
    range('touchResponse','Touch displacement',0,1.5,.01,'Response','Strength of local feedback displacement around each held finger.'),
    {key:'autoCycle',label:'Cycle effects',kind:'toggle',section:'Transitions',description:'Automatically advance through all effects while this instrument is visible.'},
    range('cycleSeconds','Effect duration',8,120,1,'Transitions','Seconds before automatic cycling begins the next effect.','s'),
    range('morphSeconds','Transition duration',.25,12,.25,'Transitions','Time taken to blend field geometry, colour and flow when changing effects.','s'),
    {key:'showReadout',label:'Interaction readout',kind:'toggle',section:'Readout',description:'Show the pitch/filter axis labels, active note and measured output level.'}
  ]
};

const numericKeys=Object.keys(BASE).filter(key=>typeof BASE[key]==='number');
const presetKeys=Object.keys(BASE);
export function milkdropPresetIndex(appearance){return MILKDROP_PRESETS.findIndex(p=>presetKeys.every(key=>typeof p.appearance[key]==='number'?Math.abs((appearance[key]??NaN)-p.appearance[key])<.00001:appearance[key]===p.appearance[key]));}
export function milkdropTouch(nx,ny,sound=definition.defaultSound,scale='dorian'){
  const x=clamp(nx),y=clamp(ny),depth=clamp(sound.expression??.8),baseCutoff=clamp(sound.cutoff??6800,120,18000);
  const scaleLength=scale==='chromatic'?12:scale==='pentatonic'?5:7;
  return{degree:Math.round(x*scaleLength*2),cutoff:clamp(baseCutoff*2**((.5-y)*4*depth),120,18000),tablePosition:clamp((sound.tablePosition??.24)+(.5-y)*.6*depth),pan:(x-.5)*.55,velocity:.88};
}

// Clockwise from twelve. Keep a common root and change the return path
// as the seventh chord opens from one octave into two.
const voicings=[[0,1,2,3,4,3,2,1],[0,2,5,7,8,6,5,3]];
const orbitRadii=[.20,.36];
const sectorAngle=TAU/8;
export function milkdropOrbit(nx,ny,width,height,previous){
  const w=Math.max(1,width),h=Math.max(1,height);
  const x=(clamp(nx)-.5)*w,y=(clamp(ny)-.5)*h;
  const radius=Math.hypot(x,y)/Math.min(w,h);
  const angle=Math.atan2(x,-y)/sectorAngle;
  // Leave a little slack at each boundary, including the wrap at twelve.
  // At the hub the angle is indeterminate, so retain the last spoke.
  const delta=previous?((angle-previous.sector+12)%8)-4:Infinity;
  const sector=radius<.065||Math.abs(delta)<.58?previous?.sector??0:(Math.round(angle)+8)%8;
  const split=(orbitRadii[0]+orbitRadii[1])*.5;
  const outer=radius>split+(previous?(previous.outer?-.015:.015):0);
  return {sector,outer,radius:clamp(radius/.45)};
}

function orbitPitch(orbit,scale){
  const tones=scale==='pentatonic'?[0,1,3,4]:scale==='chromatic'?[0,3,7,10]:[0,2,4,6];
  const tone=voicings[Number(orbit.outer)][orbit.sector];
  return {degree:tones[tone%4],octave:Math.floor(tone/4)};
}

// The rim has a short, glassy attack. Pulling in rounds the same voice.
function orbitVoice(s,radius,pan){
  const bloom=radius*clamp(s.expression??.8);
  return {
    attack:s.attack*(.54-.32*bloom),decay:s.decay*.64,sustain:s.sustain*.7,release:s.release*.48,
    index:clamp(s.index*(1+5*bloom),0,2),tableWarp:clamp(s.tableWarp+.32*bloom),
    cutoff:clamp(s.cutoff*(.52+bloom),120,18000),pan,velocity:.93
  };
}
export function milkdropParams(appearance){
  const params={};for(const key of numericKeys)params[key]=Number.isFinite(appearance[key])?appearance[key]:BASE[key];
  params.family=Math.max(0,FORMS.indexOf(appearance.fieldForm));params.palette=Math.max(0,PALETTES.indexOf(appearance.palette));return params;
}
export function milkdropMorph(from,to,progress){
  const p=clamp(progress),u=p*p*(3-2*p),params={...to};
  for(const key of numericKeys)params[key]=lerp(from[key]??to[key],to[key],u);
  // Hue is circular: crossing 0/1 must take the short path through red.
  const hueDelta=((to.hue-from.hue+.5)%1+1)%1-.5;params.hue=((from.hue+hueDelta*u)%1+1)%1;
  params.familyFrom=from.family;params.familyMix=u;params.paletteFrom=from.palette;params.paletteMix=u;return params;
}
// Low pedal, a rising glint, then a quieter descending answer. Leave
// the last three sixteenths to the delay. Older patterns stay available.
const refraction=[
  {step:0,degree:0,octave:-1,gain:.51,length:4.5},
  {step:0,degree:4,octave:0,gain:.44,length:1.7},
  {step:3,degree:8,octave:0,gain:.48,length:1.2},
  {step:5,degree:9,octave:0,gain:.34,length:.85},
  {step:8,degree:3,octave:-1,gain:.42,length:2.4},
  {step:9,degree:6,octave:0,gain:.43,length:1.4},
  {step:12,degree:2,octave:0,gain:.36,length:1}
];
export function milkdropSequence(step,mode='drift'){
  const index=((Math.floor(step)%16)+16)%16;
  if(mode==='refraction')return refraction.filter(n=>n.step===index);
  if(mode==='chords')return index%4===0?[{degree:[0,3,4,1][index/4],octave:-1,gain:.48},{degree:[2,5,6,3][index/4],octave:0,gain:.32},{degree:[4,7,8,5][index/4],octave:0,gain:.28}]:[];
  if(mode==='pulse')return[{degree:[0,4,7,4,2,5,9,5,3,7,10,7,1,5,8,5][index],octave:0,gain:index%4===0?.55:.35}];
  const notes=[];if(index%2===0)notes.push({degree:[0,4,2,6,3,7,5,2][index/2],octave:0,gain:.45});
  if(index%8===0)notes.push({degree:index===0?0:3,octave:-1,gain:.42});return notes;
}

const svg=(path)=>`<svg viewBox="0 0 20 20" aria-hidden="true"><path d="${path}"/></svg>`;
const icons={previous:svg('m12 5-5 5 5 5'),next:svg('m8 5 5 5-5 5'),random:svg('M3 5h2c4 0 6 10 10 10h2m-3-3 3 3-3 3M3 15h2c1.5 0 2.7-1.3 4-3.4M11 8.4C12.3 6.3 13.5 5 15 5h2m-3-3 3 3-3 3'),cycle:svg('M16 7a6 6 0 0 0-10-2L3 8m0-4v4h4m-3 5a6 6 0 0 0 10 2l3-3m0 4v-4h-4'),clear:svg('M4 6h12M8 3h4M6 6l1 11h6l1-11')};

function drawOrbit(c,w,h,markers,api,readout){
  const span=Math.min(w,h);
  c.save();c.translate(w/2,h/2);
  c.shadowColor='#030714';c.shadowBlur=5;
  for(const [ring,fraction] of orbitRadii.entries()){
    const radius=span*fraction,colour=ring?'#ffe2ae':'#a7fff1';
    for(let sector=0;sector<8;sector++){
      const angle=sector*sectorAngle-TAU/4;
      const x=Math.cos(angle),y=Math.sin(angle);
      let activity=0;
      for(const q of markers.values()){
        if(q.orbit?.sector===sector&&Number(q.orbit.outer)===ring)activity=Math.max(activity,q.life);
      }
      c.strokeStyle=colour;c.globalAlpha=.36+.64*activity;c.lineWidth=.8+activity*1.75;
      c.beginPath();c.arc(0,0,radius,angle-.34,angle+.34);c.stroke();
      c.globalAlpha=.85+.15*activity;c.fillStyle=colour;
      c.beginPath();c.arc(x*radius,y*radius,(sector===0?3:2)+activity*3,0,TAU);c.fill();
      if(readout&&!activity&&span>=290){
        const {degree,octave}=orbitPitch({outer:ring,sector},api.state.scale);
        const r=radius+(ring?15:-15);
        label(c,api.noteName(api.quantize(degree,octave)),x*r,y*r,colour,span<450?10:12,'center');
      }
    }
  }
  c.restore();
}

function drawContact(c,q,w,h,note){
  const x=q.x*w,y=q.y*h,colour=q.orbit?.outer?'#ffe2ae':'#b7fff2';
  const radius=13+5*q.life;
  c.save();c.translate(x,y);c.globalAlpha=q.life;
  // A dark edge keeps the contact legible over the brightest history.
  c.shadowColor=colour;c.shadowBlur=11;
  c.beginPath();c.arc(0,0,radius,0,TAU);
  c.fillStyle='#040912b0';c.fill();
  c.lineWidth=3;c.strokeStyle='#050914d9';c.stroke();
  c.lineWidth=1.3;c.strokeStyle=colour;c.stroke();
  c.beginPath();c.arc(0,0,3.5,0,TAU);c.fillStyle='#f4fffe';c.fill();
  if(note){
    const dx=x>w-80?-1:1;
    c.shadowBlur=4;c.shadowColor='#000';
    label(c,note,dx*(radius+9),clamp(y,12,h-12)-y,colour,13,dx<0?'right':'left');
  }
  c.restore();
}

export function mount(host,api){
  const wrapper=document.createElement('div');wrapper.className='milkdrop-root';
  wrapper.innerHTML=`<style>
    .milkdrop-root{position:absolute;inset:0;overflow:hidden;background:#05060a;isolation:isolate;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}
    .milkdrop-play-surface{position:absolute!important;inset:0;z-index:2;cursor:crosshair;-webkit-user-select:none;user-select:none}
    .milkdrop-toolbar{position:absolute;top:12px;left:14px;right:14px;z-index:3;display:flex;align-items:center;gap:5px;pointer-events:none}
    .milkdrop-toolbar button,.milkdrop-toolbar select{pointer-events:auto;box-sizing:border-box;min-height:42px;font:inherit;color:#dce5ed;border:1px solid #b6d0e331;border-radius:3px;background:#05070cba;-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);touch-action:manipulation}
    .milkdrop-toolbar button{width:42px;min-width:42px;display:grid;place-items:center;padding:9px;cursor:pointer}
    .milkdrop-toolbar button:hover{background:#1d2639c9;border-color:#b6d0e36b}
    .milkdrop-toolbar button[aria-pressed=true]{color:#a7e8e0;background:#123a3ad9;border-color:#82cfc980}
    .milkdrop-toolbar button[aria-busy=true]{color:#ffde91;border-style:dashed}
    .milkdrop-toolbar button[aria-busy=true] svg{display:none}
    .milkdrop-toolbar button[aria-busy=true]::before{content:"…"}
    body:has([data-milkdrop-action=orbit][aria-pressed=true]) #instrument-cue{display:none}
    .milkdrop-toolbar :focus-visible{outline:2px solid #c5f7eb;outline-offset:2px}
    .milkdrop-toolbar svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.2;stroke-linecap:round;stroke-linejoin:round}
    .milkdrop-toolbar select{font-size:11px;letter-spacing:.025em;min-width:160px;width:212px;max-width:35vw;padding:0 28px 0 12px;cursor:pointer}
    .milkdrop-toolbar option{background:#0c101a;color:#edf4fa}
    .milkdrop-toolbar [data-milkdrop-action=clear]{margin-left:auto}
    .milkdrop-toolbar [data-milkdrop-action=orbit]{width:auto;display:flex;align-items:center;gap:6px;font-size:11px;white-space:nowrap}
    .milkdrop-toolbar [data-milkdrop-action=orbit][hidden]{display:none}
    @media(max-width:740px){.milkdrop-toolbar [data-milkdrop-action=orbit]{position:absolute;top:47px;left:0}}
    .milkdrop-counter{color:#9caebf;font-size:9px;letter-spacing:.08em;min-width:46px;text-align:center;pointer-events:none;text-shadow:0 1px 5px #000}
    .milkdrop-progress{position:absolute;bottom:0;left:0;right:0;z-index:3;height:1px;background:transparent;pointer-events:none}
    .milkdrop-progress i{display:block;width:100%;height:100%;background:#c1eee370;transform-origin:left;transform:scaleX(0)}
    @media(max-width:620px){.milkdrop-toolbar{top:8px;left:8px;right:8px;gap:3px}.milkdrop-toolbar select{min-width:0;flex:1;width:auto;max-width:none;font-size:11px;padding-left:8px;padding-right:18px}.milkdrop-toolbar button{width:40px;min-width:40px;min-height:42px;padding:9px}.milkdrop-counter{display:none}}
    @media(max-width:460px){.milkdrop-toolbar [data-milkdrop-action=random]{display:none}}
    @media(pointer:coarse){.milkdrop-toolbar select{font-size:16px;letter-spacing:-.045em}}
    /* Leave twelve o'clock reachable on short landscape screens. */
    @media(orientation:landscape) and (max-height:560px){
      .milkdrop-toolbar select{flex:none;min-width:0;width:min(30vw,180px)}
      .milkdrop-counter,.milkdrop-toolbar [data-milkdrop-action=random]{display:none}
      .milkdrop-toolbar [data-milkdrop-action=cycle]{margin-left:auto}
      .milkdrop-toolbar [data-milkdrop-action=clear]{margin-left:0}
    }
    @media(prefers-reduced-motion:reduce){.milkdrop-toolbar *{transition:none!important}}
  </style><div class="milkdrop-toolbar" role="group" aria-label="Visual effects">
    <button type="button" data-milkdrop-action="previous" title="Previous effect" aria-label="Previous effect">${icons.previous}</button>
    <select data-milkdrop-preset aria-label="Visual effect">${MILKDROP_PRESETS.map(p=>`<option value="${p.id}">${p.name}</option>`).join('')}<option value="custom" disabled>Custom</option></select>
    <button type="button" data-milkdrop-action="next" title="Next effect" aria-label="Next effect">${icons.next}</button>
    <button type="button" data-milkdrop-action="random" title="Random effect" aria-label="Random effect">${icons.random}</button>
    <button type="button" data-milkdrop-action="cycle" title="Cycle effects" aria-label="Cycle effects" aria-pressed="false">${icons.cycle}</button>
    <span class="milkdrop-counter" aria-hidden="true"></span>
    <button type="button" data-milkdrop-action="orbit" title="Circle the centre to play a chord. Move outward for a wider voicing." aria-pressed="false" hidden>${svg('M10 2a8 8 0 1 0 8 8M14 2a2 2 0 1 0 .01 0M10 6a4 4 0 1 0 .01 0')}Orbit chords</button>
    <button type="button" data-milkdrop-action="clear" title="Clear feedback history" aria-label="Clear feedback history">${icons.clear}</button>
  </div><div class="milkdrop-progress" aria-hidden="true"><i></i></div>`;
  host.append(wrapper);
  const renderer=new MilkdropRenderer(wrapper,{});
  const xyLabel='MilkDrop. Drag horizontally to play scale notes, vertically to change filter brightness. Orbital ink and Magnetic loops offer Orbit chords.';
  const surface=createSurface(wrapper,{label:xyLabel});surface.canvas.classList.add('milkdrop-play-surface');
  const c=surface.ctx,select=wrapper.querySelector('[data-milkdrop-preset]'),counter=wrapper.querySelector('.milkdrop-counter'),cycleButton=wrapper.querySelector('[data-milkdrop-action=cycle]'),progress=wrapper.querySelector('.milkdrop-progress i');
  const contacts=new Map(),markers=new Map(),abort=new AbortController();let disposed=false,clock=0,cycleElapsed=0,lastPreset=0,lastWidth=0,lastHeight=0,lastDpr=0,voiceSerial=0,lastReadout=0;
  let target=milkdropParams({...definition.defaultAppearance,...api.state.appearance}),current={...target},transitionFrom={...target},transitionElapsed=1e6,transitionDuration=3;
  const appearance=()=>({...definition.defaultAppearance,...api.state.appearance});
  const orbitButton=wrapper.querySelector('[data-milkdrop-action=orbit]');
  let orbitEnabled=false,orbitReady=false,orbitPending;
  function syncMapping(){
    // New touches stay Cartesian during every morph and throughout auto-cycle.
    // Each in-progress gesture owns its mapping independently of these flags.
    const ready=orbitEnabled&&!api.state.appearance.autoCycle&&api.state.appearance.fieldForm==='orbit'&&
      (api.reducedMotion||transitionElapsed>=transitionDuration);
    const pending=orbitEnabled&&!orbitButton.hidden&&!ready;
    if(ready===orbitReady&&pending===orbitPending)return;
    orbitPending=pending;
    orbitButton.setAttribute('aria-busy',String(pending));
    orbitButton.setAttribute('aria-pressed',String(ready));
    orbitButton.setAttribute('aria-label',pending?'Orbit chords pending until transition ends':'Orbit chords');
    orbitReady=ready;
    surface.canvas.setAttribute('aria-label',ready?'MilkDrop. Circle the centre to play a broken chord. Move outward for a wider chord.':xyLabel);
  }
  function sync(){
    const a=appearance(),index=milkdropPresetIndex(a);
    if(index>=0)lastPreset=index;
    select.value=index>=0?MILKDROP_PRESETS[index].id:'custom';
    counter.textContent=index>=0?`${String(index+1).padStart(2,'0')} / ${MILKDROP_PRESETS.length}`:'CUSTOM';
    cycleButton.setAttribute('aria-pressed',String(Boolean(a.autoCycle)));
    orbitButton.hidden=a.autoCycle||a.fieldForm!=='orbit';
    syncMapping();
  }
  orbitButton.addEventListener('click',()=>{orbitEnabled=!orbitEnabled;sync();api.save();},{signal:abort.signal});
  function changeAppearance(patch,history=true){if(api.setAppearance)api.setAppearance(patch,{history});else{Object.assign(api.state.appearance,patch);update(null,'appearance');api.save();}}
  function choose(index,history=true){lastPreset=((index%MILKDROP_PRESETS.length)+MILKDROP_PRESETS.length)%MILKDROP_PRESETS.length;cycleElapsed=0;changeAppearance(MILKDROP_PRESETS[lastPreset].appearance,history);}
  wrapper.querySelector('.milkdrop-toolbar').addEventListener('click',event=>{const action=event.target.closest('[data-milkdrop-action]')?.dataset.milkdropAction;if(!action)return;if(action==='previous')choose(lastPreset-1);if(action==='next')choose(lastPreset+1);if(action==='random')choose(lastPreset+1+Math.floor(Math.random()*(MILKDROP_PRESETS.length-1)));if(action==='cycle'){cycleElapsed=0;changeAppearance({autoCycle:!appearance().autoCycle});}if(action==='clear')renderer.reset();},{signal:abort.signal});
  select.addEventListener('change',()=>{const index=MILKDROP_PRESETS.findIndex(p=>p.id===select.value);if(index>=0)choose(index);},{signal:abort.signal});
  function playContact(q,moved=false){
    const {sound,scale,arp}=api.state;
    const mapping=q.orbit?orbitPitch(q.orbit,scale):milkdropTouch(q.x,q.y,sound,scale);
    const midi=api.quantize(mapping.degree,mapping.octave);
    const options=q.orbit?orbitVoice(sound,q.orbit.radius,(q.x-.5)*.9):mapping;
    // Re-articulate a crossed tone on the same source. Arp owns its own attacks.
    const strike=q.midi===undefined||(moved&&q.orbit&&!arp&&q.midi!==midi);
    q.midi=midi;
    if(strike)api.noteOn(q.id,midi,{...sound,...options});
    else api.noteUpdate(q.id,midi,{...sound,...options});
  }
  function place(p,q){
    const elapsed=clamp(clock-q.time,.012,.1),vx=(p.nx-q.x)/elapsed,vy=(p.ny-q.y)/elapsed;
    Object.assign(q,{x:p.nx,y:p.ny,pressure:clamp(p.pressure||.6,.2,1),vx:clamp(vx,-3,3),vy:clamp(vy,-3,3),time:clock});
    if(q.orbit||(q.midi===undefined&&orbitReady))q.orbit=milkdropOrbit(q.x,q.y,surface.width,surface.height,q.orbit);
    playContact(q,true);
  }
  const unbind=bindPointers(surface.canvas,{
    down(p){
      if(contacts.size>=8)return false;
      const q={id:`milkdrop-touch-${++voiceSerial}`,x:p.nx,y:p.ny,time:clock,held:true};
      place(p,q);contacts.set(p.id,q);markers.set(q.id,q);
    },
    move(p){const q=contacts.get(p.id);if(q)place(p,q);},
    up(p){
      const q=contacts.get(p.id);if(!q)return;
      q.held=false;q.latched=Boolean(api.state.hold);q.released=clock;q.releaseTime=api.audio.now;
      api.noteOff(q.id);contacts.delete(p.id);
    },
    cancel(p){const q=contacts.get(p.id);if(!q)return;(api.noteCancel||api.noteOff)(q.id);markers.delete(q.id);contacts.delete(p.id);}
  });
  function update(key,kind){
    if(kind==='appearance'||!kind){const a=appearance(),next=milkdropParams(a);if(JSON.stringify(next)!==JSON.stringify(target)){transitionFrom={...current,family:current.familyMix<.5?current.familyFrom:current.family,palette:current.paletteMix<.5?current.paletteFrom:current.palette};target=next;transitionElapsed=0;transitionDuration=key&&key!=='fieldForm'&&key!=='palette'?.12:Math.max(.25,a.morphSeconds);}cycleElapsed=0;sync();}
    if(kind==='sound'||kind==='performance')for(const q of markers.values())if(q.held||q.latched&&api.state.hold)playContact(q);
  }
  function cancel(){for(const q of markers.values())(api.noteCancel||api.noteOff)(q.id);contacts.clear();markers.clear();}
  function frame(time,dt){
    if(disposed)return;clock+=clamp(dt,0,.1);surface.resize();const w=surface.width,h=surface.height,a=appearance(),snap=api.audio.snapshot();
    if(w!==lastWidth||h!==lastHeight||surface.dpr!==lastDpr){lastWidth=w;lastHeight=h;lastDpr=surface.dpr;renderer.resize(w,h,surface.dpr);}
    if(a.autoCycle&&!api.reducedMotion){cycleElapsed+=clamp(dt,0,.1);if(cycleElapsed>=Math.max(8,a.cycleSeconds))choose(lastPreset+1,false);}
    transitionElapsed+=clamp(dt,0,.1);const morph=api.reducedMotion?1:clamp(transitionElapsed/transitionDuration);current=milkdropMorph(transitionFrom,target,morph);
    syncMapping();
    const voices=snap.voices||[],inputs=[];
    for(const[id,q]of markers){
      if(q.latched&&(!api.state.hold||api.audio.sources&&!api.audio.sources.has(id))){
        q.latched=false;q.released=clock;q.releaseTime=snap.time;
      }
      const active=q.held||q.latched;
      const level=voices.find(v=>v.id===id&&v.level>.002)?.level??0;
      // A slow graphics frame must not leave a silent marker glowing.
      const age=active?0:Math.max(clock-q.released,(snap.time-q.releaseTime)||0);
      q.life=Math.min(q.life??1,Math.max(clamp(level*2),1-age/.5));
      if(q.life<=0){markers.delete(id);continue;}
      q.vx*=Math.exp(-dt*8);q.vy*=Math.exp(-dt*8);
      const input={x:q.x,y:q.y,pressure:clamp(q.pressure*q.life*a.touchResponse,0,1.5),vx:q.vx*a.touchResponse,vy:q.vy*a.touchResponse};
      // A fading tail should never crowd a new touch out of the GPU slots.
      if(q.held)inputs.unshift(input);else if(inputs.length<4)inputs.push(input);
    }
    renderer.frame({time:clock,dt,waveform:snap.waveform,frequency:snap.frequency,rms:snap.rms,params:current,pointers:inputs,reducedMotion:api.reducedMotion});
    c.clearRect(0,0,w,h);
    if(orbitReady)drawOrbit(c,w,h,markers,api,a.showReadout);
    for(const q of markers.values())if(q.life>=.02)drawContact(c,q,w,h,a.showReadout&&api.noteName(q.midi));
    if(a.showReadout){
      const bottom=h-17,pad=w<620?12:20,size=w<375?9:11;
      const xy=w<620?'X PITCH · Y FILTER':'X / SCALE PITCH     Y / FILTER BRIGHTNESS';
      const orbit=w<620?'CIRCLE · OUT TO WIDEN':'CIRCLE TO PLAY     MOVE OUT TO WIDEN THE CHORD';
      const level=snap.rms>.0001?`${Math.max(-80,20*Math.log10(snap.rms)).toFixed(1)} dB`:'−∞ dB';
      const active=voices.filter(v=>v.level>.002).length;
      c.save();c.shadowColor='#000';c.shadowBlur=7;
      label(c,orbitReady?orbit:xy,pad,bottom,'#d3e4ed',size);
      label(c,`${active} ${active===1?'VOICE':'VOICES'} · ${level}`,w-pad,bottom,'#b8cbd9',size,'right');c.restore();
    }
    progress.style.transform=`scaleX(${a.autoCycle&&!api.reducedMotion?clamp(cycleElapsed/a.cycleSeconds):0})`;
    if(clock-lastReadout>.5){lastReadout=clock;sync();}
  }
  sync();
  return{
    frame,update,cancel,
    onStep(step,when){
      const s=api.state.sound,notes=milkdropSequence(step,s.sequenceMode),duration=60/api.state.bpm/4*(s.gate??.78);
      notes.forEach((n,i)=>{
        const pan=notes.length>1?(i-(notes.length-1)/2)*.22:Math.sin(step*.7)*.18;
        const options={...s,gain:(s.gain??.62)*n.gain/.55,pan,velocity:.85};
        if(s.sequenceMode==='refraction'&&n.octave===0)Object.assign(options,orbitVoice(s,n.degree/10,pan*2));
        api.audio.pulse(`milkdrop-sequence-${step}-${i}`,api.quantize(n.degree,n.octave),options,when,duration*(n.length??(s.sequenceMode==='chords'?4:1)));
      });
    },
    getData(){return{version:1,lastPreset:MILKDROP_PRESETS[lastPreset].id,orbitChords:orbitEnabled};},
    setData(data){if(data?.version!==1)return;const index=MILKDROP_PRESETS.findIndex(p=>p.id===data.lastPreset);if(index>=0)lastPreset=index;orbitEnabled=data.orbitChords===true;sync();},
    destroy(){if(disposed)return;disposed=true;unbind();cancel();abort.abort();renderer.destroy();surface.destroy();wrapper.remove();}
  };
}
