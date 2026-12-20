import {bindPointers, createSurface, clamp, lerp} from '../kit.js';
import {masts, makeField} from './receiver-field.js';
import {drawDial, layout, stops} from './receiver-dial.js';

const calls=[[-4,0,-1],[-2,3,2],[0,4,1],[3,2,6],[5,8,7]];
const numerals=['I','II','III','IV','V'];
const key=(i,n)=>'station'+i+'note'+n;
const range=(key,label,min,max,step,section,description,unit='')=>({key,label,min,max,step,section,description,unit});
export const definition={
  id:'receiver', name:'Receiver', layoutMode:'single', commonSoundControls:false, keyboardNotes:true,
  bpm:88,trimDb:0,
  theme:{bg:'#020b06',fg:'#ddf3d7',muted:'#9ab8a3',accent:'#ffb450'},
  defaultSound:{
    waveform:'receiver',sideband:.48,spread:.5,air:.25,drift:.34,bandwidth:.54,
    attack:.018,decay:.2,sustain:.67,release:.58,gain:.76,cutoff:8500,resonance:.55,
    echo:.27,delayTime:.34,feedback:.32,glide:.043,lower:9.5,upper:10,reply:.56,
    scan:true,
    ...Object.fromEntries(calls.flatMap((notes,i)=>notes.map((degree,n)=>[key(i,n),degree])))
  },
  soundControls:[
    range('lower','Left stop',2,40,.5,'Tuning','Pull the left ivory stop out to admit lower stations.','%'),
    range('upper','Right stop',2,40,.5,'Tuning','Pull the right stop out to let higher stations bleed through.','%'),
    {key:'scan',kind:'toggle',label:'Scan on Play',section:'Tuning',description:'Visit another mast each bar. Switch off to loop the current transmission.'},
    range('reply','Distant reply',0,1,.01,'Tuning','Strength of the second transmitter at full lock.'),
    range('air','Static',0,1,.01,'Tuning','Amount of filtered air heard between masts.'),
    range('spread','Beating',0,1,.01,'Tuning','Pitch separation in the interference around a station.'),
    ...calls.flatMap((notes,i)=>notes.map((_,n)=>range(key(i,n),'Mast '+numerals[i]+' · '+['Call','Middle','Tail'][n],
      -9,16,1,'Transmissions','Scale degree. Tune a mast and drag the '+['top','middle','bottom'][n]+' third of its trace up or down.'))),
    range('sideband','Sidebands',0,1,.01,'Voice','Triangle harmonics around the carrier.'),
    range('bandwidth','Filter width',0,1,.01,'Voice','Open the filter to hear the upper partials.'),
    range('drift','Wander',0,1,.01,'Voice','Slow independent oscillator drift.'),
    range('glide','Glide',.005,.25,.005,'Voice','Time taken to settle on a pitch.','s'),
    range('attack','Attack',.005,.5,.005,'Voice','Time to rise to full signal.','s'),
    range('release','Release',.04,3,.01,'Voice','Fade after the contact ends.','s'),
    range('echo','Echo level',0,.52,.01,'Voice','Amount returned from the delay line.'),
    range('feedback','Repeats',0,.56,.01,'Voice','Length of the echo train.')
  ],
  defaultAppearance:{phosphor:'#bcf8b9',snow:.84,ruling:1,bend:1,reflection:.75,exposure:1},
  appearanceControls:[
    {key:'phosphor',label:'Phosphor',kind:'color',section:'Signal',description:'Light emitted by the spectral traces.'},
    range('reflection','Afterimage',0,1,.01,'Signal','Drag vertically in the reflection to vary its brightness.'),
    range('exposure','Exposure',.35,1.8,.05,'Signal','Intensity of the illuminated ridges.'),
    range('snow','Snow',0,1,.01,'Signal','Amount of grain and dropouts over the raster.'),
    range('bend','Interference',0,1.75,.05,'Signal','How tightly the lines fold around one another.'),
    range('ruling','Line density',.55,1.55,.05,'Signal','Number of fine scan lines in the range.')
  ]
};

const hz=midi=>440*2**((midi-69)/12);
const nearest=dial=>masts.reduce((best,m,i)=>Math.abs(m.dial-dial)<Math.abs(masts[best].dial-dial)?i:best,0);
const snapDial=(dial,l)=>{
  const station=masts[nearest(dial)].dial;
  return Math.abs(station-dial)<Math.min(.035,9/l.span)?station:dial;
};

export function mount(host,api){
  const surface=createSurface(host,{label:'Receiver. Touch a mast to hear it. Drag the red light or scale to tune. Pull the ivory stops apart to mix stations. Drag the upper, middle or lower third of the lit trace vertically to edit each note.'});
  const field=makeField(), contacts=new Map(), levels=new Float32Array(5);
  const {state}=api;
  let dial=.75, scanDial=null, pending=[], bar=-1, tuned=null, dirty=true, last=-1;
  const shown=()=>scanDial??dial;
  const degree=(i,n)=>Math.round(state.sound[key(i,n)]);
  const note=(i,n)=>api.quantize(degree(i,n));
  const reception=(value,n=0)=>{
    const index=nearest(value), delta=value-masts[index].dial;
    const f=clamp(1-Math.abs(delta)/.067), lock=f*f*(3-2*f);
    const midi=note(index,n)+delta*16*(1-lock);
    return {dial:value,index,lock,midi,hz:hz(midi)};
  };
  const options=(r,velocity=1)=>({
    ...state.sound,velocity,pan:(r.dial-.5)*1.12,minGate:.11,
    air:state.sound.air*lerp(2.8,.035,r.lock),spread:state.sound.spread*(1-r.lock*.97),
    drift:state.sound.drift*(1-.88*r.lock),
    bandwidth:clamp(state.sound.bandwidth*(.59+(state.sound.lower+state.sound.upper)*.021))
  });
  function leaks(r,fn){
    masts.forEach(({dial},i)=>{
      if(i===r.index)return;
      const width=(dial<r.dial?state.sound.lower:state.sound.upper)/100;
      const level=clamp((width+.024-Math.abs(dial-r.dial))/.065);
      if(level>.01)fn(i,level);
    });
  }

  function audition(p){
    const r=reception(p.dial,p.edit??0);
    const voices=new Set();
    const play=(name,midi,patch)=>{
      const id='rx-'+p.id+'-'+name;
      voices.add(id);
      if(p.voices.has(id))api.noteUpdate(id,midi,patch);
      else api.noteOn(id,midi,patch);
    };
    play('carrier',r.midi,options(r,.93));
    if(r.lock>.94&&state.sound.reply>0)play('answer',r.midi+12,{
      ...options(r,.52*state.sound.reply),pan:r.dial<.5?.84:-.84,attack:.082,when:api.audio.now+.08,minGate:.135
    });
    else if(r.lock<.94)play('whistle',note(r.index,0)+12,{...options(r,.29*(1-r.lock)),air:0,pan:-.4});
    leaks(r,(i,level)=>play(i,note(i,0),{...options(r,.44*level),pan:masts[i].dial*1.8-.9}));
    for(const id of p.voices)if(!voices.has(id))api.noteCancel(id);
    p.voices=voices;
    dirty=true;
  }

  function manual(value){
    dial=value; scanDial=null; tuned=null; pending.length=0; dirty=true;
  }
  function start(pt){
    const l=layout(surface), current=shown(), r=reception(current);
    const {x,y,id}=pt;
    const rail=Math.abs(y-l.rail)<25, needle=l.x(current);
    const handles=stops(l,state.sound,current);
    const side=Math.abs(x-handles[0])<=Math.abs(x-handles[1])?0:1;
    const marker=l.points.findIndex(m=>Math.abs(x-m.x)<22&&y>=m.y-24&&y<=m.bottom+6);
    const nearTrace=Math.abs(x-needle)<23&&y>l.points[r.index].y-22;
    const p={id,x,y,kind:'tune',before:dial,dial:current,voices:new Set(),start:current};
    if(rail&&Math.abs(x-handles[side])<Math.min(23,Math.abs(x-needle))){
      p.kind=side?'upper':'lower';p.original=state.sound[p.kind];
    }else if(!rail&&marker>=0&&(marker!==r.index||r.lock<.99)){
      p.kind='mast';p.dial=masts[marker].dial;p.start=p.dial;p.index=marker;p.part=0;
    }else if(!rail&&nearTrace&&r.lock>.99&&y<l.rail-20){
      const top=l.points[r.index].y,end=l.rail-clamp(l.h*.091,32,98);
      p.kind='trace';p.index=r.index;
      p.part=clamp(Math.floor((y-top)/(end-top)*3),0,2);
    }else if(!rail&&y>l.water&&y<l.rail-25){
      p.kind='reflection';p.original=state.appearance.reflection;
      p.dial=snapDial(l.tx(x),l);
    }else{
      p.dial=snapDial(l.tx(x),l);
    }
    if(p.index!=null){
      p.key=key(p.index,p.part);p.original=degree(p.index,p.part);
    }
    contacts.set(id,p);
    manual(p.dial);audition(p);
  }

  function move(pt){
    const p=contacts.get(pt.id);if(!p)return;
    const l=layout(surface),dx=pt.x-p.x,dy=pt.y-p.y;
    if(!p.moved&&Math.hypot(dx,dy)<4)return;
    p.moved=true;
    if(p.kind==='lower'||p.kind==='upper'){
      const value=clamp(Math.round((p.original+(p.kind==='lower'?-dx:dx)*100/l.span)*2)/2,2,40);
      if(state.sound[p.kind]!==value)api.setSound({[p.kind]:value});
    }else if(p.kind==='reflection'&&(p.changed||Math.abs(dy)>Math.abs(dx))){
      p.dial=p.start;
      const value=clamp(Math.round(100*(p.original-dy/l.reflection))/100);
      api.setAppearance({reflection:value},{history:!p.changed});p.changed=true;
    }else if(p.index!=null&&(p.edit!=null||Math.abs(dy)>Math.abs(dx))){
      p.edit=p.part;
      const value=clamp(p.original-Math.round(dy/(l.small?10:17)),-9,16);
      if(state.sound[p.key]!==value)api.setSound({[p.key]:value});
      p.dial=p.start;
    }else{
      p.kind='tune';p.index=null;
      p.dial=snapDial(l.tx(pt.x),l);
    }
    manual(p.dial);audition(p);
  }

  function finish(id,cancelled){
    const p=contacts.get(id);if(!p)return;
    contacts.delete(id);
    for(const voice of p.voices)cancelled?api.noteCancel(voice):api.noteOff(voice);
    if(cancelled){
      if(p.edit!=null)api.setSound({[p.key]:p.original});
      if(p.kind==='lower'||p.kind==='upper')api.setSound({[p.kind]:p.original});
      if(p.changed)api.setAppearance({reflection:p.original},{history:false});
      if(dial===p.dial)manual(p.before);
    }else if(!p.moved&&p.index!=null&&!state.playing&&!state.arp){
      // Complete a short tap with the other two syllables of its callsign.
      const r=reception(p.dial);
      for(const n of [1,2])api.audio.pulse('rx-tap-'+n,note(p.index,n),options(r,n===1?.69:.55),api.audio.now+n*12/state.bpm,.14);
    }
    dirty=true;api.save();
  }
  const unbind=bindPointers(surface.canvas,{down:start,move,up:p=>finish(p.id,false),cancel:p=>finish(p.id,true)});
  function cancel(){for(const id of [...contacts.keys()].reverse())finish(id,true);}

  // Eight bars of staggered calls. Clock events are queued for the display so
  // looking ahead for audio never causes the needle to jump early.
  const route=[0,-2,-4,-1,-3,-1,-2,-4];
  function onStep(step,when){
    if(!step)bar++;
    if(!step||tuned===null){
      const offset=!step&&state.sound.scan&&!contacts.size?route[bar%route.length]:0;
      tuned=offset?masts[(nearest(dial)+offset+5)%5].dial:dial;
      pending.push({when,dial:tuned});
    }
    const r=reception(tuned), i=r.index, tick=15/state.bpm;
    const pulse=(id,midi,vol,len,params={})=>api.audio.pulse('rx-'+i+'-'+id,midi,
      {...options(r,vol),...params},when,tick*len);
    if(!step){
      pulse('bed',api.quantize(0,-1),.53,6.8,{attack:.074,pan:-.1,sideband:.72,release:1.28});
      if(r.lock<.98)pulse('beat',note(i,0)+12,.34*(1-r.lock),7.3,{air:0,pan:-.55});
    }
    const n=[0,3,5].indexOf(step);
    if(n!==-1){
      pulse('call',reception(tuned,n).midi,[1,.76,.91][n],[2.2,.82,2.75][n]);
      leaks(r,(j,level)=>pulse('leak'+j,note(j,n),level*.38,1.45,{pan:masts[j].dial*1.85-.92}));
    }
    const reply=[8,10,13].indexOf(step);
    if(reply!==-1&&r.lock>.01&&state.sound.reply>0){
      pulse('reply',note(i,[2,1,0][reply])+(reply===2?0:12),
        state.sound.reply*r.lock**2*[.77,.58,.89][reply],[1.34,.67,2.04][reply],
        {pan:r.dial<.5?.84:-.84,attack:.055,release:.87,sideband:.19});
    }
  }
  function setPlaying(){
    bar=-1;tuned=scanDial=null;pending.length=0;dirty=true;
  }
  function frame(t){
    surface.resize();
    const reduced=api.reducedMotion;
    if(!dirty&&t-last<(contacts.size?1/75:state.playing?.027:.041))return;
    const snap=api.audio.snapshot();
    const l=layout(surface);
    while(pending.length&&pending[0].when<=snap.time)scanDial=pending.shift().dial;
    const p=[...contacts.values()].at(-1);
    const r=reception(shown(),p?.edit??0);
    levels.fill(0);
    for(const voice of snap.voices){
      const i=voice.kind==='sequence'?Number(voice.id.split('-')[1]):r.index;
      if(Number.isInteger(i))levels[i]=Math.max(levels[i],voice.level);
    }
    const edit=p?.index==null?null:{index:p.edit??p.part,names:[0,1,2].map(n=>api.noteName(note(p.index,n)))};
    const time=reduced?0:t;
    field.draw(surface.ctx,l,state.appearance,time,snap,api.audio.context?.sampleRate||48000,levels);
    drawDial(surface.ctx,l,state.appearance,state.sound,r,time,snap,levels,p?.kind,edit);
    dirty=false;last=t;
  }
  return {
    frame,onStep,setPlaying,cancel,
    getData:()=>({dial}),
    setData(data){if(Number.isFinite(data?.dial))manual(clamp(data.dial));},
    update(k,kind){dirty=true;if(kind!=='appearance')for(const p of contacts.values())audition(p);},
    destroy(){unbind();cancel();field.destroy();surface.destroy();}
  };
}
