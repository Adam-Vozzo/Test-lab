// The same living chamber as the standalone study, with DUO's clock and mixer.
import '../../art-direction/vesicle-study/head.js';
import '../../art-direction/vesicle-study/animal.js';
import '../../art-direction/vesicle-study/shell.js';
import '../../art-direction/vesicle-study/caustic.js';
import '../../art-direction/vesicle-study/medusa.js';
import '../../art-direction/vesicle-study/ocean.js';
import '../../art-direction/vesicle-study/study.js';
const dial=(key,label,min,max,step,section,description)=>({key,label,min,max,step,section,description});
export const definition={
  id:'vesicle',name:'Vesicle',layoutMode:'single',bpm:72,trimDb:0,
  theme:{bg:'#021b22',fg:'#f7efe2',accent:'#ffb58b',muted:'#91c3c9'},
  commonSoundControls:false,keyboardNotes:true,performance:{hold:false,arp:false},
  defaultSound:{waveform:'sine',attack:.008,release:.8,degree0:0,degree1:4,degree2:9,
    current:.57,bloom:.4,echo:.22,pressure:1,delayTime:.327,feedback:.24},
  defaultAppearance:{waterHue:0,glass:1,lustre:1},
  soundControls:[
    ...[0,1,2].map(i=>dial('degree'+i,'Bubble '+(i+1),-7,18,1,'Tuning','Drag this bubble up or down to set its scale step. Sweep all three to teach the animal a new phrase.')),
    dial('current','Current',0,1,.01,'Chamber','Drag the rose window sideways to move the shoal and widen the sound.'),
    dial('bloom','Bloom',0,1,.01,'Chamber','Raise the rose window to lengthen the ringing glass and the animal’s answer.'),
    dial('pressure','Pressure',0,1.3,.01,'Chamber','Strength of the bubbles and the returning voice.'),
    dial('echo','Echo',0,.68,.01,'Nave','Raise the swimming jellyfish to hear more of the room.'),
    dial('delayTime','Distance',.07,.79,.001,'Nave','Seconds until a note returns.'),
    dial('feedback','Reflections',0,.68,.01,'Nave','Fraction of the echo carried forward.')
  ],
  appearanceControls:[
    dial('waterHue','Water hue',-85,85,1,'Water','Colour of the moving sea and the stonework.'),
    dial('glass','Membrane',.24,1,.01,'Vessel','Strength of the shell reflections.'),
    dial('lustre','Bioluminescence',.5,1.65,.01,'Vessel','Brightness of the animal inside the glass.')
  ]
};
export function mount(host,api) {
  const root=document.createElement('div');
  root.className='v-study';
  root.innerHTML=`<style>
.v-study{--v-bottom:max(12%,66px);position:absolute;inset:0;isolation:isolate;overflow:hidden;background:#021b22;color:#f7efe2;font:16px Georgia,serif;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
.v-study [data-v=water]{z-index:-2}
.v-study::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,#06192526 0%,transparent 24%,#04182110 65%,#000f15c9 100%);pointer-events:none;z-index:-1}
.v-study button,.v-study input{cursor:pointer;touch-action:manipulation}
.v-study button{border:0;background:transparent;color:inherit;padding:0;font:inherit}
.v-study :focus-visible{outline:2px solid #ffb58b;outline-offset:3px}
.v-study header{z-index:3;position:absolute;left:max(3.6%,env(safe-area-inset-left));right:max(3.6%,env(safe-area-inset-right));top:max(3%,env(safe-area-inset-top));display:flex;align-items:center;justify-content:space-between;pointer-events:none;text-shadow:0 1px 3px #001e26}
.v-study h1{font-size:clamp(15px,2vw,30px);font-weight:400;letter-spacing:.37em;margin:0}
.v-study [data-v=cue]{color:#f0e9db;font-size:clamp(13px,1.25vw,19px);font-style:italic}
.v-study main{position:absolute;inset:0 0 var(--v-bottom);touch-action:none;overflow:hidden}
.v-study [data-v=egg]{position:absolute;border-radius:50%;touch-action:none;-webkit-tap-highlight-color:transparent}
.v-study [data-v=egg]{background:radial-gradient(ellipse 43% 45% at 50% 51%,#011a21da,#011c26bb 80%,transparent 100%)}
.v-study canvas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.v-study .note{position:absolute;display:grid;place-items:center;transform:translate(-50%,-50%);text-shadow:0 2px 4px #000f16;letter-spacing:.055em;touch-action:none;min-width:44px;min-height:44px;border-radius:50%;-webkit-tap-highlight-color:transparent}
.v-study .note.active{color:#fff0d7}

.v-study .v-guide{position:absolute;pointer-events:none;bottom:calc(var(--v-bottom) - 4px);width:100%;text-align:center;font-style:italic;font-size:clamp(12px,1.18vw,18px);color:#e5ded1;text-shadow:0 1px 4px #001b25}
@media(max-width:560px){.v-study{--v-bottom:max(15%,118px)}.v-study [data-v=cue]{font-size:12px}.v-study h1{font-size:13px;letter-spacing:.24em}.v-study .v-guide{max-width:90%;left:5%;bottom:calc(var(--v-bottom) - 12px)}}
@media(max-height:500px){.v-study{--v-bottom:56px}.v-study .v-guide{display:none}}
</style>
<canvas data-v="water" aria-hidden="true"></canvas>
<header><h1>VESICLE</h1><span data-v="cue" role="status">Sweep to play · lift a bubble to tune</span></header>
<main aria-label="Musical current">
<button data-v="egg" aria-label="Touch the shell to hear the larva repeat the last phrase">
<canvas data-v="animal" aria-hidden="true"></canvas>
<canvas data-v="shell" aria-hidden="true"></canvas>
</button>
<canvas data-v="field" aria-hidden="true"></canvas>
<button class="note" aria-label="Play D3">D3</button>
<button class="note" aria-label="Play A3">A3</button>
<button class="note" aria-label="Play F4">F4</button>
</main>

<div class="v-guide">Drag the window for current and bloom · Lift the jelly for echo</div>`;
  host.append(root);
  return window.mountVesicle(root,api);
}
