import {TAU,clamp,createSurface,bindPointers} from '../kit.js';
import {steelBank,angle} from './relay-steel.js';
import {ground,movement,fittings} from './relay-foundry.js';

const range=(key,label,min,max,step,section,description)=>({key,label,min,max,step,section,description});
const reeds=Array.from({length:8},(_,i)=>i);
export const definition={
  id:'relay',name:'Relay / Resonator',layoutMode:'single',commonSoundControls:false,keyboardNotes:true,bpm:89,
  theme:{bg:'#100e0d',fg:'#eadaca',muted:'#ae9783',accent:'#ff6534'},
  defaultSound:{waveform:'resonator',relayHammer:.95,material:.85,damping:.34,brightness:.68,excitation:.095,
    strike:.27,attack:.002,decay:.76,sustain:.46,release:1.77,gain:.92,cutoff:11900,resonance:.64,
    echo:.065,feedback:.2,delayTime:.37,glide:.032,sympathy:.33,
    ...Object.fromEntries(reeds.map(i=>['reed'+i,0]))},
  defaultAppearance:{width:1,light:-.89,warmth:.74,grain:1,vibration:1,filings:1},
  soundControls:[
    range('damping','Damping',0,1,.01,'Steel','Drag the centre brake vertically to shorten the ring. Pull a sounding tongue into the brake to silence it.'),
    range('sympathy','Sympathetic fifth',0,.75,.01,'Steel','Strength of the answering reed, a fifth above the plucked note.'),
    range('material','Alloy',0,1,.01,'Steel','Spread the upper partials from harmonic string to struck steel.'),
    range('brightness','Brightness',0,1,.01,'Steel','Weight of the upper partials in the attack.'),
    range('relayHammer','Pick scrape',0,1,.01,'Steel','Amount of hard contact as the pick slips off the metal.'),
    range('strike','Pick position',.05,.95,.01,'Steel','Where Play strikes. Tap anywhere along a reed for a different attack. Tap a square on the rim to switch its beat.'),
    range('release','Release',.05,4,.01,'Steel','Seconds of resonance after lifting your finger.'),
    range('echo','Room return',0,.35,.01,'Steel','Level of the reflected sound.'),
    ...reeds.map(i=>range('reed'+i,'Reed '+(i+1),-4,4,1,'Tuning','Scale steps from the original pitch. Pull the burnished tip inward to raise it. Count clockwise from the top.'))
  ],
  appearanceControls:[
    range('light','Studio light',-3.14,3.14,.01,'Metal','Move the light by dragging the graphite surface outside the ring.'),
    range('warmth','Warmth',0,1,.01,'Metal','Colour of the band reflected in the steel.'),
    range('grain','Brushing',0,2,.05,'Metal','Depth of the fine scratches in the metal.'),
    range('width','Ribbon width',.68,1.18,.01,'Metal','Width of the folded spring steel.'),
    range('vibration','Flex',0,1.6,.05,'Metal','Travel of the free ends and twist of the singing folds.'),
    range('filings','Loose filings',0,2,.05,'Metal','Number of iron grains free to move between nodes.')
  ]
};

export function mount(host,api){
  const base=createSurface(host,{desynchronized:false});
  base.canvas.removeAttribute('tabindex');base.canvas.setAttribute('aria-hidden','true');
  const bank=steelBank(host);
  const face=createSurface(host,{desynchronized:false,label:'Relay. Pluck or sweep the eight reeds. Drag a tip in or out to tune. Draw a reed to the hub to damp it. Slide the centre up or down for damping. Tap a square on the rim to edit the sequence. Drag the graphite to turn the light.'});
  const contacts=new Map(),pulses=new Set(),muted=new Map(),seen=new Set();
  const enabled=[true,false,true,false,true,true,false,true];
  const voices=reeds.map(()=>({modes:new Float32Array(6),level:0,flash:0,strike:.1}));
  let size='',previous=-Infinity,dirty=true,serial=0;
  const radius=()=>Math.min(face.width,face.height)*.446;
  const point=p=>{
    const x=(p.x-face.width/2)/radius(),y=(p.y-face.height/2)/radius();
    const theta=Math.atan2(y,x)+TAU/4,index=(Math.round(theta*8/TAU)+8)%8;
    return {x,y,r:Math.hypot(x,y),theta,index};
  };
  function hit(q){
    const a=angle(q.index);
    if(q.r<.204)return {kind:'brake'};
    if(q.r>1.05)return {kind:'light'};
    if(q.r>.895&&Math.abs(q.x*Math.sin(a)-q.y*Math.cos(a))<Math.max(.093,18/radius()))return {kind:'score',i:q.index};
    let d=Infinity,i=q.index,t=0;
    for(const [k,strip] of bank.strips.entries()){
      for(let j=0;j<strip.rail.length;j+=2){
        const [x,y,z]=strip.rail[j],dist=(q.x-x)**2+(q.y-y)**2-.018*z;
        if(dist<d){d=dist;i=k;t=j/(strip.rail.length-1);}
      }
    }
    return {kind:'reed',i,t};
  }
  const note=i=>api.quantize(i+Math.round(api.state.sound['reed'+i]));
  const pan=i=>Math.cos(angle(i))*.59;
  function pulse(i,midi,options,time,duration,owner){
    const v=api.audio.pulse('wheel-'+i+'-p'+(++serial),midi,{...api.state.sound,pan:pan(i),...options},time,duration);
    if(v)pulses.add({i,v,owner});
  }
  function answer(i,midi,when,velocity,owner){
    const j=(i+4)%8;
    if(api.state.sound.sympathy>0)pulse(j,midi+7,{velocity:velocity*api.state.sound.sympathy,
      relayHammer:.1,attack:.043,strike:.38,release:api.state.sound.release*1.25},when+.058,.36,owner);
  }
  function hush(test){
    for(const p of pulses)if(test(p)){
      const {v}=p;
      const gain=v.fade?.gain,now=api.audio.now;
      if(gain&&!v.disposed){
        gain.setTargetAtTime(0,now,.008);
        muted.set(v.id,v.stopAt);
      }
      pulses.delete(p);
    }
  }
  function start(q,hit,p){
    q.i=hit.i;q.t=hit.t;q.id='wheel-'+q.i+'-'+p.id;
    const strike=clamp(.06+q.t*1.06,.06,.92);
    q.options={strike,velocity:clamp(.7+p.pressure*.32),pan:pan(q.i),minGate:.092};
    api.noteOn(q.id,note(q.i),q.options);
    voices[q.i].flash=1;voices[q.i].strike=q.t;
    dirty=true;
  }
  function damp(q){
    if(q.tuning)api.setSound({['reed'+q.i]:q.offset});
    api.noteUpdate(q.id,note(q.i),{gain:0,release:.028});
    (api.noteCancel||api.noteOff)(q.id);
    hush(p=>p.i===q.i);
    voices[q.i].flash=0;
    q.silent=true;
  }
  function end(p,cancel=false){
    const q=contacts.get(p.id);
    if(!q)return;
    contacts.delete(p.id);
    if(q.kind==='reed'){
      if(cancel){
        damp(q);
        hush(p=>p.owner===q.id);
      }else if(!q.silent)api.noteOff(q.id);
    }else if(q.kind==='score'&&!cancel){
      enabled[q.i]=!enabled[q.i];
      if(enabled[q.i])pulse(q.i,note(q.i),{velocity:.62},api.audio.now,.11);
      else hush(p=>p.i===q.i);
      api.save();
    }else if(cancel&&q.changed){
      if(q.kind==='brake')api.setSound({damping:q.damping});
      if(q.kind==='light')api.setAppearance({light:q.light},{history:false});
    }
    dirty=true;
  }
  const unbind=bindPointers(face.canvas,{
    down(p){
      const pos=point(p),h=hit(pos);
      const q={...h,pos,x:p.x,y:p.y,offset:api.state.sound['reed'+h.i],damping:api.state.sound.damping,light:api.state.appearance.light};
      contacts.set(p.id,q);
      if(h.kind==='reed')start(q,h,p);
      dirty=true;
    },
    move(p){
      const q=contacts.get(p.id);
      if(!q||q.silent)return;
      const pos=point(p),dx=p.x-q.x,dy=p.y-q.y;
      if(q.kind==='light'){
        api.setAppearance({light:clamp(q.light+(dx-dy)*.012,-3.14,3.14)},{history:!q.changed});
        q.changed=true;
      }else if(q.kind==='brake'){
        api.setSound({damping:clamp(q.damping+(dx-dy)/Math.max(95,radius()*.62))});
        q.changed=true;
      }else if(q.kind==='reed'){
        if(pos.r<.198){damp(q);return;}
        const dr=q.pos.r-pos.r;
        if(!q.sweeping&&q.pos.r>.675&&Math.abs(dr)>.045&&q.pos.index===pos.index)q.tuning=true;
        if(q.tuning){
          const k='reed'+q.i,v=clamp(q.offset+Math.round(dr/.064),-4,4);
          if(v!==api.state.sound[k]){
            api.setSound({[k]:v});
            api.noteUpdate(q.id,note(q.i),q.options);
            voices[q.i].flash=.67;
          }
        }else{
          const h=hit(pos);
          if(h.kind==='reed'&&h.i!==q.i){
            api.noteOff(q.id);q.sweeping=true;start(q,h,p);
          }
        }
      }
      dirty=true;
    },
    up:p=>end(p),cancel:p=>end(p,true)
  });
  function cancel(){
    for(const id of contacts.keys())end({id},true);
    hush(()=>true);
    for(const v of voices)v.flash=0;
    dirty=true;
  }
  function sample(snapshot,dt){
    const current=new Set();
    for(const e of voices){e.level=0;e.modes.fill(0);e.flash*=Math.exp(-dt*5.5);}
    for(const p of pulses)if(p.v.disposed||p.v.stopAt<snapshot.time)pulses.delete(p);
    for(const [id,until] of muted)if(until<snapshot.time)muted.delete(id);
    for(const v of snapshot.voices){
      if(!v.relay||muted.has(v.id))continue;
      let i=v.id.startsWith('wheel-')?Number(v.id[6]):-1;
      if(i<0)i=reeds.reduce((a,b)=>Math.abs(note(a)-v.midi)<Math.abs(note(b)-v.midi)?a:b);
      const e=voices[i],key=v.id+'/'+v.started;
      current.add(key);
      if(!seen.has(key)){
        e.flash=Math.max(e.flash,clamp(v.level*1.1+.28));e.strike=v.relay.strike;
        if(v.kind==='direct'||v.kind==='arp')answer(i,v.midi,v.started,.89,v.id);
      }
      for(let m=0;m<6;m++){
        const weight=v.relay.levels[m]*v.level;
        e.modes[m]=Math.max(e.modes[m],1-Math.exp(-weight*14));
        e.level+=weight;
      }
    }
    for(const e of voices)e.level=1-Math.exp(-3.5*e.level);
    seen.clear();for(const key of current)seen.add(key);
  }
  function frame(t){
    face.resize();base.resize();
    const {ctx:c,width:w,height:h,dpr}=face,r=radius();
    const key=[w,h,dpr].join('/');
    if(size!==key){ground(base.ctx,w,h,r,dpr);size=key;dirty=true;}
    const reduced=api.reducedMotion,dt=t-previous;
    const lively=contacts.size||api.state.playing||voices.some(v=>v.level>.005||v.flash>.005);
    if(!dirty&&dt<(lively?1/61:1/24)-.0003)return;
    const snapshot=api.audio.snapshot(),s=api.state.sound,a=api.state.appearance;
    if(reduced&&!dirty&&!lively&&!snapshot.voices.length)return;
    previous=t;dirty=false;sample(snapshot,Math.min(dt,.06));
    c.clearRect(0,0,w,h);c.save();c.translate(w/2,h/2);c.scale(r,r);
    movement(c,voices,r,dpr,reduced?0:t,a);
    bank.draw(c,r,dpr,s,a,voices,reduced?0:t,reduced?0:a.vibration);
    fittings(c,s,enabled,api.state.playing,snapshot.step,voices,[...contacts.values()].some(q=>q.kind==='brake'));
    c.restore();
  }
  frame(0);
  return {
    frame,cancel,
    onStep(step,when){
      if(step%2)return;
      const i=step/2;
      if(!enabled[i])return;
      const midi=note(i),velocity=[.93,.62,.72,.8,.86,.58,.67,.73][i];
      pulse(i,midi,{velocity,strike:clamp(api.state.sound.strike+.13*Math.sin(i*1.66))},when,22/api.state.bpm);
      answer(i,midi,when,velocity);
    },
    update(){
      dirty=true;
      for(const q of contacts.values())if(q.kind==='reed'&&!q.silent)api.noteUpdate(q.id,note(q.i),q.options);
    },
    keyboardOptions(i){return {pan:pan(i),minGate:.09};},
    getData:()=>({enabled:[...enabled]}),
    setData(data){
      for(const i of reeds)if(typeof data?.enabled?.[i]==='boolean')enabled[i]=data.enabled[i];
      dirty=true;
    },
    destroy(){unbind();cancel();base.destroy();bank.destroy();face.destroy();}
  };
}
