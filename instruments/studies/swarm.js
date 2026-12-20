import {createSurface,bindPointers,clamp,lerp} from '../kit.js';
import {machine,layoutFor} from './swarm-machine.js';
import {flock} from './swarm-flight.js';

const range=(key,label,min,max,step,unit,section,description)=>({key,label,min,max,step,unit,section,description});
export const definition={
  id:'swarm',name:'Machine / Swarm',batch:2,trimDb:13,layoutMode:'single',
  theme:{bg:'#100d09',fg:'#fff3dc',accent:'#ffbb70',muted:'#baaa95'},
  defaultSound:{waveform:'sawtooth',attack:.018,decay:.22,sustain:.42,release:.9,cutoff:2400,resonance:2.8,detune:6,ratio:2,index:0,translate:0,spread:7},
  defaultAppearance:{streakCount:5400,streakLength:1.8,curl:.85,disturbance:.8,emission:.72,wireOpacity:.82,windCoupling:.85},
  soundControls:[
    {key:'waveform',label:'Oscillator',kind:'select',options:[['sawtooth','Saw'],['square','Pulse'],['triangle','Triangle'],['sine','Sine']],section:'Source',description:'Waveform voiced by pitch lanes and swarm contacts.'},
    range('cutoff','Filter cutoff',80,12000,10,'Hz','Source','Brightness of every sounding lane and contact.'),
    range('resonance','Filter resonance',.2,9,.1,'Q','Source','Emphasis at the cutoff frequency.'),
    range('translate','Pitch translation',-12,12,1,'st','Transform','The Pitch rail transposes the contacts and the flock together.'),
    range('spread','Pitch spread',0,19,1,'st','Transform','Pitch interval added as a contact moves outward.'),
    range('ratio','FM ratio',.25,8,.25,'×','Modulation','Modulator frequency relative to the oscillator.'),
    range('index','FM index',0,8,.1,'','Modulation','Frequency modulation depth. Zero leaves the source unmodulated.'),
    range('attack','Attack',.005,1,.005,'s','Envelope','Time for a voice to rise.'),
    range('release','Release',.05,4,.05,'s','Envelope','Voice and contact trail release duration.')
  ],
  appearanceControls:[
    range('windCoupling','Gust',0,1.5,.05,'','Flight','The Gust rail bends the flock and sets how far the sparks fly.'),
    range('curl','Flight speed',.05,1.4,.05,'','Flight','Speed of the birds circling the eye.'),
    range('streakCount','Flock size',600,7200,100,'','Flight','Population of the distant flock, scaled for the display.'),
    range('streakLength','Feather length',.35,3.5,.05,'×','Flight','Length of the silver brush marks behind each bird.'),
    range('disturbance','Touch influence',0,1.6,.05,'','Flight','How far a finger deflects the birds.'),
    range('emission','Incandescence',0,1,.01,'','Copper','Light cast by sparks and active tracks.'),
    range('wireOpacity','Filaments',.15,1,.01,'','Copper','Brightness of the fibres joining the tracks to the flock.')
  ]
};

const original=[2,4,6,4,1,3,5,7,4,2,5,3,6,4,1,3];
export function mount(host,api){
  const surface=createSurface(host,{bg:definition.theme.bg,label:'Machine / Swarm. Slide the ivory keys to set notes. Tap a coil to rest a step. Select steps 1–8 or 9–16 above the tracks. Touch the flock to play. Pitch transposes the score and Gust moves the birds.'});
  const {canvas,ctx}=surface,board=machine(),birds=flock();
  const hands=new Map(),tails=new Map(),packets=[];
  let steps=[...original],enabled=Array(16).fill(true),bank=0,bounds=layoutFor(surface);
  let last=-1,time=0,dirty=true,follow=false;
  const sound=()=>({...definition.defaultSound,...api.state.sound});
  const look=()=>({...definition.defaultAppearance,...api.state.appearance});
  const voice=id=>'swarm-'+id;
  const dispose=bindPointers(canvas,{down,move,up:p=>end(p,false),cancel:p=>end(p,true)});
  canvas.style.cursor='crosshair';

  function soundFor(p){
    const f=bounds.field,x=clamp((p.x-f.x)/f.w),y=clamp((p.y-f.y)/f.h);
    const radius=Math.hypot(x-.5,(y-.5)*.85)*1.7,z=sound();
    const midi=api.quantize(Math.round(x*13),0)+z.translate+Math.round(clamp(radius)*z.spread);
    return {midi,options:{...z,cutoff:clamp(z.cutoff*Math.pow(2,(.5-y)*2),60,14000),pan:clamp((x-.5)*1.3,-.8,.8),gain:.11}};
  }
  function spark(step,when,id){
    packets.push({step,when,id,pitch:steps[step],travel:60/api.state.bpm*.85});
    if(packets.length>48)packets.shift();
  }
  function play(hand,start){
    const z=sound(),i=hand.step;
    const {midi,options}=hand.kind==='field'?soundFor(hand):{
      midi:api.quantize(steps[i])+z.translate,options:{...z,gain:.095,pan:Math.sin(i*.7)*.35}
    };
    hand.midi=midi;
    if(start)api.noteOn(voice(hand.id),midi,options);
    else api.noteUpdate(voice(hand.id),midi,options);
    api.setStatus(api.noteName(midi)+' · '+Math.round(options.cutoff)+' Hz');
  }
  function rail(hand){
    const r=bounds.rails[hand.index],u=clamp((hand.x-r.x)/r.w);
    if(hand.index===0){
      const translate=Math.round(24*u)-12;
      if(sound().translate===translate)return;
      api.setSound({translate});
      for(const h of hands.values())if(h.midi!=null)play(h,false);
      api.setStatus('Pitch '+(translate>0?'+':'')+translate+' st');
    }else{
      const windCoupling=Math.round(30*u)/20;
      if(look().windCoupling===windCoupling)return;
      api.setAppearance({windCoupling},{history:!hand.changed});
      hand.changed=true;
      api.setStatus('Gust '+windCoupling.toFixed(2));
    }
  }
  function contact(hand,start){
    const b=bounds,x=b.portrait?hand.y-b.top:hand.x,i=hand.step;
    const pitch=Math.round(clamp((x+hand.offset-b.lo)/(b.hi-b.lo))*7);
    if(!start&&steps[i]===pitch)return;
    steps[i]=pitch;enabled[i]=true;
    play(hand,start);
    spark(i,api.audio.snapshot().time,hand.id);
    api.save();
  }
  function resize(){
    surface.resize();
    if(surface.width!==bounds.width||surface.height!==bounds.height||surface.dpr!==bounds.dpr){
      bounds=layoutFor(surface);dirty=true;
    }
    return bounds;
  }
  function down(p){
    const b=resize();
    const h={id:p.id,x:p.x,y:p.y};
    dirty=true;tails.delete(p.id);
    if(p.y>=b.railTop){
      h.kind='rail';h.index=+(p.x>b.width*.5);rail(h);
    }else if(p.y<b.top&&p.x>=b.switchX-5&&p.x<=b.switchX+b.switchW+5){
      follow=false;bank=+(p.x>b.switchX+b.switchW*.5);return false;
    }else{
      const x=b.portrait?p.y-b.top:p.x,y=b.portrait?p.x:p.y;
      const row=Math.round((y-b.first)/b.pitch);
      if(x<=b.end&&x>=0&&row>=0&&row<8){
        follow=false;
        const i=bank*8+row;
        if(x<b.lo-b.keyW*.8){
          enabled[i]=!enabled[i];api.save();
          api.setStatus('Step '+(i+1)+(enabled[i]?' on':' rest'));
          return false;
        }
        h.kind='key';h.step=i;
        const delta=lerp(b.lo,b.hi,steps[i]/7)-x;
        h.offset=Math.abs(delta)<b.keyW*.56?delta:0;
        contact(h,true);
      }else if(x>b.end){
        h.kind='field';play(h,true);
      }else return false;
    }
    hands.set(p.id,h);
  }
  function move(p){
    const h=hands.get(p.id);if(!h)return;
    h.x=p.x;h.y=p.y;dirty=true;
    if(h.kind==='field')play(h,false);
    else if(h.kind==='key')contact(h,false);
    else rail(h);
  }
  function end(p,aborted){
    const h=hands.get(p.id);if(!h)return;
    hands.delete(p.id);dirty=true;
    if(h.midi==null)return;
    if(aborted){
      (api.noteCancel||api.noteOff)(voice(p.id));
      for(let i=packets.length-1;i>=0;i--)if(packets[i].id===p.id)packets.splice(i,1);
    }else{
      api.noteOff(voice(p.id));h.released=api.audio.snapshot().time;tails.set(h.id,h);
      if(tails.size>32)tails.delete(tails.keys().next().value);
    }
  }
  function cancel(){
    for(const h of [...hands.values(),...tails.values()])if(h.midi!=null)(api.noteCancel||api.noteOff)(voice(h.id));
    hands.clear();tails.clear();packets.length=0;dirty=true;
  }
  function frame(t,dt){
    resize();
    const idle=!api.state.playing&&!hands.size&&!packets.length&&!tails.size;
    const still=api.reducedMotion;
    if(!dirty&&idle&&t-last<(still?.24:.031))return;
    const delta=Math.min(.06,last<0?dt:t-last);
    last=t;dirty=false;
    const snap=api.audio.snapshot(),v=look(),z=sound(),b=bounds;
    // Follow audible steps until a player takes control of a bank.
    if(follow)bank=Math.floor((snap.step%16)/8);
    if(!still)time+=delta;
    const touches=[],lights=Array(8).fill(0);
    for(const h of [...hands.values(),...tails.values()]){
      if(h.midi==null)continue;
      const live=snap.voices.find(q=>q.id===voice(h.id));
      const strength=h.released==null||live?.gate?1:clamp(1-(snap.time-h.released)/z.release);
      if(!strength){tails.delete(h.id);continue;}
      if(h.kind==='key')lights[h.step%8]=strength;
      else touches.push({x:b.portrait?h.y-b.top:h.x,y:b.portrait?h.x:h.y,strength,level:live?.level||0});
    }
    const currents=[];
    for(let i=packets.length-1;i>=0;i--){
      const e=packets[i],age=snap.time-e.when;
      if(age<0)continue;
      if(age>e.travel+1.65){packets.splice(i,1);continue;}
      const phase=age/e.travel,row=e.step%8;
      lights[row]=Math.max(lights[row],Math.exp(-phase*3.5));
      currents.push({...e,phase,row,after:age-e.travel});
    }
    ctx.save();
    if(b.portrait)ctx.transform(0,1,1,0,0,b.top);
    board.paint(ctx,b,v,steps,enabled,bank,lights,currents,still);
    birds.draw(ctx,b,v,time,still?0:delta,touches,currents,Math.sqrt(snap.rms),still);
    ctx.restore();
    board.controls(ctx,b,v,bank,z.translate,api.state.playing?snap.step:-1);
  }
  return{
    frame,
    onStep(step,when){
      if(!enabled[step%16])return;
      const z=sound(),note=api.quantize(steps[step%16])+z.translate;
      api.audio.pulse(`swarm-seq-${step}`,note,{...z,gain:.095,pan:Math.sin(step*.7)*.35},when,60/api.state.bpm*.35);
      spark(step%16,when);
    },
    setPlaying(playing){
      follow=playing&&![...hands.values()].some(h=>h.kind==='key');
      if(!playing){
        const now=api.audio.snapshot().time;
        for(let i=packets.length-1;i>=0;i--)if(packets[i].when>now)packets.splice(i,1);
      }
      dirty=true;
    },
    update(key,kind){
      dirty=true;
      if(kind==='performance'||key==='translate'||key==='spread'||key==='cutoff')
        for(const h of hands.values())if(h.midi!=null)play(h,false);
    },
    getData(){return {steps:[...steps],enabled:[...enabled]};},
    setData(data){
      if(Array.isArray(data?.steps)&&data.steps.length===16)steps=data.steps.map(x=>Math.round(clamp(Number.isFinite(x)?x:2,0,7)));
      if(Array.isArray(data?.enabled)&&data.enabled.length===16)enabled=data.enabled.map(x=>x!==false);
      dirty=true;
    },
    cancel,destroy(){cancel();dispose();surface.destroy();}
  };
}
