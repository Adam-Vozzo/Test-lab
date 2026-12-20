import { bindPointers, clamp, createSurface, seeded } from '../kit.js';
import { layout, build, arm, controls, disc } from './telemetry-mechanics.js';
import { chart, filament, measure } from './telemetry-chart.js';

export const definition={
  id:'telemetry',name:'Telemetry',layoutMode:'single',commonSoundControls:false,keyboardNotes:true,
  theme:{bg:'#242019',fg:'#f7ebd0',accent:'#ffb65a',muted:'#c8b999'},
  trimDb:7,bpm:112,
  defaultSound:{waveform:'sine',gain:.86,attack:.006,decay:.16,sustain:.26,release:.31,cutoff:5400,
    echo:.058,delayTime:.268,feedback:.18,flam:179,valve:.78,tuning:4},
  soundControls:[
    {key:'flam',label:'Valve delay',unit:'ms',min:12,max:326,step:1,section:'Double beat',description:'Slide either nib toward the other for a tight flam, or pull them apart for a backbeat.'},
    {key:'valve',label:'Valve pressure',min:0,max:1,step:.01,section:'Double beat',description:'Lift the rust nib to strengthen the answering snap. Lower it all the way for felt alone.'},
    {key:'tuning',label:'Filament pitch',min:-5,max:12,step:1,section:'Double beat',description:'Bend the filament up or down to tune its ring in steps of the selected scale.'}
  ],
  defaultAppearance:{ink:1,bloom:.79},
  appearanceControls:[
    {key:'ink',label:'Pen excursion',min:.25,max:1.35,step:.01,section:'Recorder',description:'Drag up on the paper to deepen the ink and enlarge both strokes.'},
    {key:'bloom',label:'Amber spill',min:0,max:1,step:.01,section:'Recorder',description:'Slide across the glass to spread warm light around the filament.'}
  ]
};

// A short, pitched noise burst. Random phases avoid a DC impulse at attack.
function fibreTable(){
  const rng=seeded(71),real=new Float32Array(96),imag=new Float32Array(96);
  for(let i=4;i<96;i++){
    const phase=rng()*Math.PI*2, amp=.058*Math.sin(i/96*Math.PI);
    real[i]=amp*Math.cos(phase);imag[i]=amp*Math.sin(phase);
  }
  return {key:'telemetry-paper',real,imag};
}
const fibre=fibreTable();
const pitches=[0,2,-2,4,0,5,2,-1];
const initial=[1,1,0,2,1,0,1,1];
const strength=v=>v===2?1:v?.76:0;
const ringVoice={waveform:'sine',ratio:2.008,index:.64,attack:.006,decay:.104,sustain:.28,release:.33,cutoff:4100,pan:.29,velocity:.53};

export function mount(host,api){
  const surface=createSurface(host,{label:'Telemetry. Tap paper for a double beat. Slide the nibs apart to delay the valve. Drag up on the rust nib for pressure, paper for ink, or bulb for pitch. Slide across the bulb for glow. Keys cycle beat, accent and rest. Arrow keys change delay and pitch.'});
  const c=surface.ctx,contacts=new Map(),events=[];
  let pattern=initial.slice(), g,parts,paper,geometry,offset=0,runTo=0,lastInk=0;
  let guide=true;
  const settings=()=>{
    const params={...api.state.sound,...api.state.appearance,offset};
    for(const touch of contacts.values())Object.assign(params,touch.changes);
    params.flam=Math.round(params.flam); params.tuning=Math.round(params.tuning);
    return params;
  };
  function fit(params){
    surface.resize();
    const {width:w,height:h,dpr}=surface,key=w+'/'+h+'/'+dpr;
    if(geometry!==key){
      g=layout(w,h);parts=build(g,dpr);paper=chart(g,dpr);geometry=key;
    }
    g.black=g.end*clamp(.619+params.offset,.35,.957-params.flam*.00089);
  }
  function record(at,velocity,index,sequence,params){
    const reply=params.valve>0?at+params.flam/1000:null;
    const entry={at,reply,velocity,index,sequence,level:params.valve*velocity};
    events.push(entry);
    if(events.length>52)events.shift();
    return entry;
  }
  // Restart the feed where the motor stopped. Do not turn the intervening
  // minutes of an idle audio context into kilometres of unmarked paper.
  function restart(now){
    if(guide&&events[events.length-1]?.at===0)events.pop();
    const idle=now-runTo;
    if(idle>0)for(const beat of events){
      beat.at+=idle;
      if(beat.reply!=null)beat.reply+=idle;
    }
    runTo=now;
    guide=false;
  }
  function play(when,velocity,index,sequence=false,touch=null){
    const p=settings(), accent=velocity>.87;
    const midi=api.quantize(index===3||index===6?2:0,-1);
    const pulse=(name,note,opts,at,length)=>{
      const voice=api.audio.pulse('telemetry-'+name,note,opts,at,length);
      if(voice&&touch)touch.voices.push(voice);
      return voice;
    };
    const low=pulse('felt',midi,{waveform:'sine',attack:.003,decay:.109,sustain:.28,release:.14,
      ratio:1,index:.38,pan:-.13,cutoff:810,velocity},when,.145);
    if(!low)return;
    const t=low.start,hz=440*2**((midi-69)/12);
    // Initial membrane tension relaxes quickly, leaving a round bass note.
    low.carrier.frequency.setValueAtTime(hz*2.83,t);
    low.carrier.frequency.exponentialRampToValueAtTime(hz,t+.042);
    low.carrier.frequency.exponentialRampToValueAtTime(hz*.94,t+.187);
    pulse('beater',midi+17,{waveform:'triangle',ratio:3.15,index:2.1,cutoff:1300,attack:.002,
      decay:.027,sustain:.06,release:.041,velocity:velocity*.46,pan:-.17},t,.042);
    if(!api.state.playing&&api.audio.now>=runTo)restart(api.audio.now);
    const beat=record(t,velocity,index,sequence,p);
    guide=false;
    if(touch)touch.beat=beat;
    runTo=Math.max(runTo,t+.42);
    if(!beat.level)return;
    const snap=pulse('valve',38,{waveform:'wavetable',tableCoefficients:()=>fibre,
      attack:.002,decay:.041,sustain:.08,release:.047,ratio:4.71,index:5,cutoff:accent?6100:4350,
      resonance:1.27,pan:.18,velocity:beat.level*.93},beat.reply,.058);
    const ring=pulse('wire',api.quantize(p.tuning+pitches[index],1),{...ringVoice,
      velocity:beat.level*(accent?.79:.55),index:accent?1.18:.53},beat.reply,accent?.171:.106);
    beat.reply=snap?.start??ring?.start??null;
    if(beat.reply!=null)runTo=Math.max(runTo,beat.reply+.36);
  }
  // First touches can arrive before iOS grants a running context. Keep only
  // the pending contact, and retry from the frame after the unlock completes.
  const queue=new Set();
  function audition(touch,velocity,index){
    if(api.audio.context?.state==='running')play(api.audio.now,velocity,index,false,touch);
    else{
      touch.pending={velocity,index,until:performance.now()+1200};
      queue.add(touch);
    }
  }
  function sequencePreview(p){
    events.length=0;
    for(let j=0;j<14;j++){
      const index=(8-j%8)%8;
      if(pattern[index])record(-j*30/api.state.bpm,strength(pattern[index]),index,false,p);
    }
  }
  function hit(point,p){
    const {x,y}=point,{lamp,top,depth,first,spacing,radius,keyY,black,feed}=g;
    if(Math.hypot((x-lamp.x)/lamp.a,(y-lamp.y)/lamp.b)<1.13 && (g.tall||x>g.end))return 'glass';
    if(Math.abs(y-keyY)<Math.max(22,radius*1.4)&&x>first-spacing/2&&x<first+spacing*7.5)return 'key';
    const red=black+p.flam*.001*feed;
    const t=clamp((y-g.pivot)/(g.base-g.pivot));
    const distances=g.anchors.map((ax,i)=>Math.abs(x-(ax*(1-t)+(i?red:black)*t)));
    if(y<g.base+depth*.1){
      if(y<top&&x>g.anchors[0]-280*g.unit&&x<g.anchors[1]+280*g.unit)
        return x<(g.anchors[0]+g.anchors[1])/2?'black':'red';
      if(Math.min(...distances)<Math.max(25,g.unit*62)|| (x>=black&&x<=red&&y<g.base))
        return distances[0]<distances[1]?'black':'red';
    }
    return x<=g.end+g.unit*40&&y>top-depth*.04&&y<top+depth*1.06?'paper':null;
  }
  function down(pos){
    const p=settings();fit(p);
    const kind=hit(pos,p);if(!kind)return false;
    const index=kind==='key'?Math.round(clamp((pos.x-g.first)/g.spacing,0,7)):Math.floor(clamp(pos.x/g.end)*7);
    for(const t of contacts.values()){
      if(kind==='key'&&t.kind==='key'&&t.index===index)return false;
      if(kind!=='key'&&(t.kind===kind||(['red','black'].includes(kind)&&['red','black'].includes(t.kind))))return false;
    }
    const t={...pos,index,kind,p,changes:{},voices:[],id:'telemetry-glass-'+pos.id};
    contacts.set(pos.id,t);
    if(kind==='glass'){
      api.noteOn(t.id,api.quantize(p.tuning,1),{...ringVoice,minGate:.105});
    }else if(kind==='key'){
      t.value=(pattern[index]+1)%3;
      audition(t,strength(t.value)||.37,index);
    }else audition(t,kind==='paper'?clamp(1-(pos.y-g.top)/g.depth*.54,.39,1):.92,index);
  }
  function move(pos){
    const t=contacts.get(pos.id);if(!t)return;
    const {p,kind,changes}=t,dx=pos.x-t.x,dy=t.y-pos.y;
    if(!t.moved&&Math.hypot(dx,dy)<3)return;
    t.moved=true;
    const fixed=x=>Math.round(clamp(x)*100)/100;
    if(kind==='glass'){
      changes.tuning=Math.round(clamp(p.tuning+dy/g.lamp.b*10,-5,12));
      changes.bloom=fixed(p.bloom+dx/g.lamp.a*.82);
      api.noteUpdate(t.id,api.quantize(changes.tuning,1),ringVoice);
    }else if(kind==='paper'){
      changes.ink=Math.round(100*clamp(p.ink+dy/g.depth*1.32,.25,1.35))/100;
    }else if(kind==='red'||kind==='black'){
      changes.flam=Math.round(clamp(p.flam+(kind==='red'?1:-1)*1000*dx/g.feed,12,326));
      if(kind==='black')changes.offset=clamp(p.offset+(p.flam-changes.flam)*.00089,-.26,.19);
      if(kind==='red'&&Math.abs(dy)>6)changes.valve=fixed(p.valve+dy/g.depth*1.6);
    }
  }
  function finish(id,cancelled){
    const t=contacts.get(id);if(!t)return;
    contacts.delete(id);
    if(t.kind==='glass')(cancelled?api.noteCancel:api.noteOff)(t.id);
    if(cancelled){
      queue.delete(t);
      for(const v of t.voices)if(!v.disposed&&v.start>api.audio.now){
        v.carrier.stop();v.modulator?.stop();
      }
      if(t.beat?.reply>api.audio.now)t.beat.reply=null;
      return;
    }
    const {offset:next,ink,bloom,...sound}=t.changes;
    if(next!==undefined)offset=next;
    if(t.kind==='key'){pattern[t.index]=t.value;api.save();}
    if(ink!==undefined)api.setAppearance({ink});
    if(bloom!==undefined&&bloom!==t.p.bloom)api.setAppearance({bloom});
    if(Object.keys(sound).length)api.setSound(sound);
    if(t.moved&&sound.flam!==undefined&&!api.state.playing)audition(t,.91,t.index);
  }
  const unbind=bindPointers(surface.canvas,{down,move,up:p=>finish(p.id,false),cancel:p=>finish(p.id,true)});
  function keyboard(e){
    if(!e.key.startsWith('Arrow')||e.ctrlKey||e.altKey||e.metaKey)return;
    e.preventDefault();
    const p=settings();
    if(e.key==='ArrowLeft'||e.key==='ArrowRight')api.setSound({flam:clamp(p.flam+(e.key==='ArrowLeft'?-5:5),12,326)});
    else api.setSound({tuning:clamp(p.tuning+(e.key==='ArrowUp'?1:-1),-5,12)});
  }
  surface.canvas.addEventListener('keydown',keyboard);
  function frame(t){
    const p=settings();fit(p);
    for(const touch of queue){
      const {until,velocity,index}=touch.pending;
      if(until<performance.now())queue.delete(touch);
      else if(api.audio.context?.state==='running'){
        queue.delete(touch);play(api.audio.now,velocity,index,false,touch);
      }
    }
    const snapshot=api.audio.snapshot(),now=snapshot.time,playing=api.state.playing;
    if(guide&&!playing)sequencePreview(p);
    if(playing||!guide)lastInk=Math.min(now,playing?now:runTo);
    let heat=0,recoil=0,live=-1;
    if(!guide)for(const beat of events){
      if(beat.at<=now&&now-beat.at<.111)live=beat.index;
      if(beat.at<=now)recoil=Math.max(recoil,beat.velocity*Math.exp((beat.at-now)*15));
      if(beat.reply!=null&&beat.reply<=now)heat=Math.max(heat,beat.level*Math.exp((beat.reply-now)*7));
    }
    const depressed=new Set(),keys=pattern.slice();
    let active='';
    for(const touch of contacts.values()){
      if(touch.kind==='key'){depressed.add(touch.index);keys[touch.index]=touch.value;}
      else if(touch.kind==='glass')heat=1;
      else active=touch.kind;
    }
    c.clearRect(0,0,g.w,g.h);c.drawImage(parts.chassis,0,0,g.w,g.h);
    const lifts=paper(c,lastInk,events,p.ink);
    const rust=g.black+p.flam*.001*g.feed;
    const travel=api.reducedMotion?0:Math.sin(t*2.4);
    for(let i=0;i<2;i++){
      const x=i?rust:g.black, y=g.base-lifts[i];
      const held=active===(i?'red':'black');
      disc(c,x,y,Math.max(1.6,g.unit*(held?7:4)),i?'#8a1c0c':'#20110b');
      const motion=api.reducedMotion?0:(i?heat*.56:recoil*.83);
      arm(c,g,i,x,y,Math.max(lifts[i]/g.depth*2.9,motion)+travel*.015,held);
    }
    measure(c,g,p.flam,active==='red'||active==='black');
    controls(c,g,parts,keys,depressed,playing?Math.floor(snapshot.step/2):live,api.state.bpm);
    filament(c,g,p.tuning,p.bloom,clamp(heat+snapshot.rms*2),travel);
  }
  function cancel(){
    for(const id of contacts.keys())finish(id,true);
    queue.clear();events.length=0;guide=true;lastInk=0;runTo=0;
  }
  return {frame,cancel,
    keyboardOptions:()=>ringVoice,
    onStep(n,when){
      if(n%2)return;
      const i=n/2;
      if(pattern[i])play(when,strength(pattern[i]),i,true);
    },
    setPlaying(playing){
      if(playing){restart(api.audio.now);return;}
      const now=api.audio.now;
      runTo=now;
      for(let i=events.length-1;i>=0;i--){
        const beat=events[i];if(!beat.sequence)continue;
        if(beat.at>now)events.splice(i,1);
        else if(beat.reply>now)beat.reply=null;
      }
    },
    getData:()=>({pattern:pattern.slice(),offset}),
    setData(data){
      if(Array.isArray(data?.pattern)&&data.pattern.length===8)pattern=data.pattern.map(n=>Math.round(clamp(n,0,2)));
      offset=clamp(data?.offset??0,-.26,.19);
    },
    destroy(){cancel();surface.canvas.removeEventListener('keydown',keyboard);unbind();surface.destroy();}
  };
}
