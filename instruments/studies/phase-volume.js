import { bindPointers, clamp, createSurface, lerp } from '../kit.js';
import { createOptics, local, stack } from './phase-volume-glass.js';

export const definition={
  id:'phase-volume',name:'Phase Volume',layoutMode:'single',bpm:102,trimDb:2.5,
  theme:{bg:'#020611',fg:'#fff1d5',muted:'#95b0cd',accent:'#8fe6ff'},
  defaultSound:{waveform:'sine',ratio:2,index:1.05,shadowMs:148,shadowGain:.62,
    attack:.01,decay:.29,sustain:.53,release:.48,cutoff:6700,resonance:.8,
    gain:.88,glide:.032,echo:.11,delayTime:.294,feedback:.24},
  defaultAppearance:{spacing:.82,plates:9,bloom:1,dispersion:.95,traceColor:'#00baff'},
  soundControls:[
    {key:'ratio',label:'Ratio',min:.5,max:5,step:.25,section:'Phase',description:'Drag the white wave sideways to tune the modulator against the carrier.'},
    {key:'index',label:'Depth',min:0,max:3,step:.05,section:'Phase',description:'Pull the wave upward to brighten the glass and bend the pitch.'},
    {key:'shadowMs',label:'Shadow delay',min:20,max:440,step:1,unit:'ms',section:'Phase',description:'Pull the diamond away from the pearl to delay the octave.'},
    {key:'shadowGain',label:'Shadow level',min:0,max:1,step:.01,section:'Phase',description:'Strength of the high amber reply.'}
  ],
  appearanceControls:[
    {key:'spacing',label:'Plate spacing',min:0,max:1,step:.01,section:'Glass',description:'Drag the amber diamond towards the pearl to compress the stack.'},
    {key:'plates',label:'Glass plates',min:4,max:11,step:1,section:'Glass',description:'Number of surfaces that remember the bend.'},
    {key:'bloom',label:'Trace glow',min:0,max:1.6,step:.05,section:'Glass',description:'Width and brilliance of the light around each wave.'},
    {key:'dispersion',label:'Dispersion',min:0,max:1,step:.01,section:'Glass',description:'Strength of spectral edges and their reflections on the floor.'},
    {key:'traceColor',label:'Inner traces',kind:'color',section:'Glass',description:'Colour of the earlier bends between the pearl and the diamond.'}
  ]
};

const octave=(s,velocity=1)=>({...s,attack:.016,decay:.21,sustain:.46,release:s.release*.7,
  waveform:'sine',index:s.index*.64,velocity:velocity*s.shadowGain,pan:.43,glide:.042});
const melodies=[
  [[0,0,2.7,1],[3,4,1,.78],[5,7,1.6,.88],[8,5,2,.91],[11,4,1,.75],[13,2,1.3,.78]],
  [[0,-1,3,1],[4,2,1,.74],[6,4,1.35,.86],[9,6,2,.85],[12,4,2.4,.76]],
  [[0,3,2.7,1],[3,5,1,.76],[5,7,1.7,.86],[8,9,1,.82],[10,8,1,.83],[12,7,2.2,.89]],
  [[0,4,3,.96],[4,2,1.6,.77],[7,0,1,.78],[9,-1,2,.81],[13,4,.93,.7],[15,2,.62,.56]]
];
function playStep(api,bar,step,when){
  const s=api.state.sound,beat=15/api.state.bpm;
  const base=[0,-1,3,4][bar];
  if(step===0||step===8){
    const midi=api.quantize(base,-1);
    api.audio.pulse('foot',midi,{...s,waveform:'triangle',index:.18,cutoff:960,attack:.019,
      decay:.46,release:.4,pan:-.09,velocity:step?.76:1},when,beat*(step?3.6:5.5));
    api.audio.pulse('fifth',midi+7,{...s,attack:.09,index:.4,velocity:.45,pan:.22,release:.58},when,beat*4.6);
  }
  for(const [at,degree,length,velocity] of melodies[bar]){
    if(at!==step)continue;
    const midi=api.quantize(degree);
    api.audio.pulse('glass',midi,{...s,velocity,pan:-.3},when,beat*length);
    api.audio.pulse('amber',midi+12,octave(s,velocity),when+s.shadowMs/1000,beat*length*.79);
  }
}

// Keep the delayed performance on the audio clock. A quick tap still has
// its own bounded reply. A fast inward drag skips obsolete pitch targets,
// leaving a single continuous portamento to the newest position.
function duet(api){
  const notes=new Set();
  let serial=0;
  function start(midi){
    const s=api.state.sound;
    const id='bend-'+(++serial),echo='amber-'+serial;
    let timer,reply,releasedAt=null,closed=false,expiry;
    const queue=[];
    function cancel(){
      clearTimeout(timer);clearTimeout(expiry);closed=true;notes.delete(note);
      const stop=api.noteCancel||api.noteOff;
      stop(id);stop(echo);
    }
    function replay(){
      clearTimeout(timer);
      if(closed)return;
      const cutoff=api.audio.now-s.shadowMs/1000;
      let current;
      while(queue.length&&queue[0].at<=cutoff+.001)current=queue.shift();
      if(current){
        const options={...octave({...s,...current}),minGate:.077};
        (reply?api.noteUpdate:api.noteOn)(echo,current.pitch+12,options);
        reply=current;
      }
      const next=queue[0]?.at??releasedAt;
      if(next!==null&&next>cutoff+.001)timer=setTimeout(replay,Math.max(5,(next-cutoff)*1000));
      else if(releasedAt!==null){
        clearTimeout(expiry);api.noteOff(echo);notes.delete(note);closed=true;
      }
    }
    function sample(pitch){
      const at=api.audio.now,last=queue.at(-1);
      if(last&&at-last.at<.007)queue.pop();
      queue.push({at,pitch,index:s.index,ratio:s.ratio});replay();
    }
    const note={cancel,replay,
      bend(pitch){
        api.noteUpdate(id,pitch,{pan:-.25,minGate:.09});
        // A sound patch reaches all active voices. Restore the older
        // modulation on the reply until this sample reaches its playback time.
        if(reply)api.noteUpdate(echo,reply.pitch+12,{...octave({...s,...reply}),minGate:.077});
        sample(pitch);
      },
      end(){
        api.noteOff(id);releasedAt=api.audio.now;
        // A denied or interrupted AudioContext has a stationary clock.
        expiry=setTimeout(cancel,1200);replay();
      }
    };
    notes.add(note);api.noteOn(id,midi,{pan:-.25,minGate:.09});sample(midi);
    return note;
  }
  return {start,cancel(){for(const n of notes)n.cancel();},retime(){for(const n of notes)n.replay();}};
}

export function mount(host,api){
  const surface=createSurface(host,{bg:definition.theme.bg,desynchronized:false,
    label:'Bend the white wave horizontally for ratio and vertically for depth. Tap a pane for its note. Pull the orange diamond to spread the panes and delay the octave.'});
  const draw=createOptics(surface.ctx),player=duet(api),contacts=new Map();
  let planes,handles,bar=-1,phase=0,energy=0,echoLevel=0,offset=0;
  let bend=null,diamond=null,settled='',activeUntil=0;
  const history=[];
  const spacing=()=>diamond?.spacing??api.state.appearance.spacing;
  function layout(){
    planes=stack(surface.width,surface.height,spacing(),Math.round(api.state.appearance.plates));
  }
  function down(p){
    if(!handles)return false;
    const {sound:s}=api.state;
    const isDiamond=Math.hypot(p.x-handles.diamond.x,p.y-handles.diamond.y)<Math.max(26,planes[0].w*.061);
    if(isDiamond&&diamond)return false;
    let index=planes.findIndex(plane=>{
      const {u,v}=local(plane,p.x,p.y);
      return u>=-.035&&u<=1.065&&v>=-.055&&v<=1.04;
    });
    if(index<0)index=0;
    const midi=api.quantize(index);
    const a={...p,index,midi,pitch:midi,ratio:s.ratio,depth:s.index,delay:s.shadowMs,
      note:isDiamond&&bend?null:player.start(midi)};
    if(isDiamond){
      diamond=a;a.initial=spacing();a.spacing=a.initial;
      const dx=handles.diamond.x-handles.pearl.x,dy=handles.diamond.y-handles.pearl.y;
      a.distance=Math.max(60,Math.hypot(dx,dy));a.ax=dx/a.distance;a.ay=dy/a.distance;
    }else if(!bend){
      bend=a;
      const {u,v}=local(planes[index],p.x,p.y);
      a.u=clamp(u,.06,.94);a.v=clamp(v,.075,.89);
    }
    contacts.set(p.id,a);
  }
  function move(p){
    const a=contacts.get(p.id);
    if(!a)return;
    const dx=p.x-a.x,dy=p.y-a.y;
    if(!a.moved&&Math.hypot(dx,dy)<3)return;
    a.moved=true;
    if(a===diamond){
      const drag=(dx*a.ax+dy*a.ay)/a.distance;
      a.spacing=Math.round(100*clamp(a.initial+drag*1.36))/100;
      const shadowMs=Math.round(clamp(a.delay+drag*650,20,440));
      if(shadowMs!==api.state.sound.shadowMs){api.setSound({shadowMs});player.retime();}
      return;
    }
    const plane=planes[a.index]||planes[0];
    a.pitch=a.midi+clamp(-dy/plane.h*12,-9,12);
    if(a===bend){
      a.nx=p.nx;a.ny=p.ny;
      const ratio=Math.round(4*clamp(a.ratio+dx/plane.w*4.5,.5,5))/4;
      const index=Math.round(20*clamp(a.depth-dy/plane.h*3,0,3))/20;
      if(ratio!==api.state.sound.ratio||index!==api.state.sound.index)api.setSound({ratio,index});
    }
    a.note.bend(a.pitch);
  }
  function end(p,cancelled){
    const a=contacts.get(p.id);
    if(!a)return;
    contacts.delete(p.id);
    if(a===diamond){
      diamond=null;
      if(cancelled&&a.moved){api.setSound({shadowMs:a.delay});player.retime();}
      else if(a.spacing!==a.initial)api.setAppearance({spacing:a.spacing});
    }
    if(a===bend){
      bend=null;
      if(cancelled&&a.moved)api.setSound({ratio:a.ratio,index:a.depth});
    }
    if(cancelled)a.note?.cancel();else a.note?.end();
  }
  const unbind=bindPointers(surface.canvas,{down,move,up:p=>end(p,false),cancel:p=>end(p,true)});
  function cancel(){
    for(const a of contacts.values())end(a,true);
    player.cancel();history.length=0;settled='';
  }
  function frame(t,dt){
    surface.resize();layout();
    const s=api.state.sound,v=api.state.appearance;
    const snap=api.audio.snapshot();
    const still=api.reducedMotion;
    if(contacts.size||snap.voices.length)activeUntil=snap.time+.52;
    if(still&&snap.time>=activeUntil){
      // Keep the final frame bit-stable even on fractional device scales.
      const key=JSON.stringify([surface.width,surface.height,surface.dpr,v,s]);
      if(key===settled)return;
      settled=key;history.length=0;
    }else settled='';
    let lead=0,echo=0,accent=0;
    for(const voice of snap.voices){
      if(voice.id.startsWith('amber'))echo=Math.max(echo,voice.level);
      else if(voice.id!=='foot'&&voice.id!=='fifth'&&voice.level>lead){
        lead=voice.level;accent=clamp((voice.midi-api.state.root)/12,-1,2);
      }
    }
    energy=lerp(energy,lead,still?1:1-Math.exp(-dt*22));
    echoLevel=lerp(echoLevel,echo,still?1:1-Math.exp(-dt*22));
    if(!still)phase+=dt*(.38+1.6*energy);
    offset=lerp(offset,accent*energy,still?1:1-Math.exp(-dt*14));
    const now=snap.time;
    if(bend?.moved){
      const p=planes[bend.index]||planes[0];
      const {u,v}=local(p,bend.nx*surface.width,bend.ny*surface.height);
      bend.u=clamp(u,.06,.94);bend.v=clamp(v,.075,.89);
    }
    const present={at:now,energy,phase:.19*Math.sin(phase)+offset*1.2+.26*energy,
      ratio:s.ratio,index:s.index,u:bend?.u??.61,v:bend?.v??.46,pull:bend?.moved?1:0};
    if(history.at(-1)?.at===now)history.pop();
    history.push(present);
    while(history.length>2&&history[1].at<now-.5)history.shift();
    let k=history.length-1;
    const samples=planes.map(p=>{
      const at=now-s.shadowMs*.001*p.z;
      while(k&&history[k].at>at)k--;
      return history[k];
    });
    handles=draw(surface.width,surface.height,planes,samples,{...s,...v},phase,energy,echoLevel);
  }
  return {frame,cancel,
    onStep(step,when){if(!step)bar=(bar+1)%4;playStep(api,Math.max(0,bar),step,when);},
    setPlaying(){bar=-1;},
    update(key){if(key==='shadowMs')player.retime();},
    destroy(){cancel();unbind();surface.destroy();}
  };
}
