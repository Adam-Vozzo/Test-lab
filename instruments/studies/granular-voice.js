import {GrainCloud,grainArpDegree} from '../granular.js';
import {clamp,lerp,seeded,TAU} from '../kit.js';

const hz=146.8323839587; // D3, phase reference of GrainCloud
const vowels=[[340,890,2220],[730,1190,2480],[510,1750,2510],[300,2190,2880]];
function vowelTable(formants){
  const table=new Float32Array(2048);
  let peak=0;
  for(let n=1;n<=25;n++){
    const formant=(band,width)=>1/(1+((n*hz-formants[band])/width)**2);
    const amplitude=(.51+1.9*formant(0,91)+1.21*formant(1,120)+.71*formant(2,168))/n**1.13;
    for(let j=0;j<table.length;j++)table[j]+=amplitude*Math.sin(TAU*n*j/table.length+n*n*.056);
  }
  for(const x of table)peak=Math.max(peak,Math.abs(x));
  return table.map(x=>x/peak);
}

// A single sample bank for the visible waveform, audition and transport.
// Morph between glottal cycles, keeping a stable fundamental under the
// consonants so overlapping pinned fragments can lock to the same phase.
function makeVoice(){
  const sr=22050,seconds=8,data=new Float32Array(sr*seconds),random=seeded(2994);
  const tables=vowels.map(vowelTable);
  // Centre, width, stress and vowel of each syllable.
  const song=[
    [.046,.005,.72,2],[.072,.006,.22,1],[.097,.01,.28,0],[.121,.007,.24,1],[.16,.015,.97,1],[.184,.009,.32,2],
    [.223,.012,.86,0],[.245,.005,.44,3],[.28,.019,.37,1],[.353,.02,.51,2],
    [.385,.023,.43,3],[.441,.006,.26,0],[.496,.018,1,2],[.527,.025,.62,1],[.557,.016,.22,0],
    [.632,.008,.38,3],[.651,.015,.52,2],[.695,.017,.35,1],[.741,.018,.36,3],
    [.817,.025,.48,2],[.853,.028,1,0],[.912,.012,.32,2],[.955,.018,.39,1]
  ];
  const peaks=new Float32Array(320);
  let breath=0,low=0;
  for(let i=0;i<data.length;i+=32){
    const x=i/data.length;
    let amplitude=.1,vowel=0,noise=0;
    for(const [centre,width,stress,form] of song){
      const d=(x-centre)/width;
      if(Math.abs(d)>3.8)continue;
      const a=stress*Math.exp(-d*d*(d<0?1.26:.85));
      amplitude+=a;vowel+=a*form;
      noise+=stress*Math.exp(-((d+1.07)**2)*10);
    }
    vowel/=amplitude;
    const from=tables[vowel|0],to=tables[Math.min(3,(vowel|0)+1)],blend=vowel%1;
    const stress=.91+.115*Math.sin(i*.0054)+.086*Math.cos(i*.00821);
    for(let j=i;j<i+32&&j<data.length;j++){
      const phase=(j*hz*2048/sr)|0;
      const sample=lerp(from[phase&2047],to[phase&2047],blend);
      breath+=.78*(random()*2-1-breath);low+=.21*(breath-low);
      const air=(breath-low)*(.096*(amplitude+.14)+noise*.41);
      data[j]=clamp((sample*.84*amplitude*stress+air)*Math.min(1,j/320,(data.length-j)/320),-1,1);
      const index=Math.floor(j/data.length*peaks.length);
      peaks[index]=Math.max(peaks[index],Math.abs(data[j]));
    }
  }
  return {data,sr,peaks};
}
let source;
export const cuts=['straw','rose','blue'];
export function createVoice(api,score,contacts){
  source??=makeVoice();
  const {sr,data,peaks}=source,cloud=new GrainCloud(api.audio),random=seeded(102);
  const waiting=new Set(),beats=[];
  let counter=0,latch=null,stopped=false;
  const now=()=>api.audio.context?.currentTime||0;
  function prepare(){
    const ctx=api.audio.context;
    if(stopped||ctx?.state!=='running')return false;
    if(!cloud.buffer){
      const buffer=ctx.createBuffer(1,data.length,sr);
      buffer.copyToChannel(data,0);cloud.setBuffer(buffer);
    }
    return true;
  }
  function position(i,t){
    const sound=api.state.sound,base=sound[cuts[i]];
    if(!api.state.playing||score.pin===i||api.state.hold)return base;
    return clamp(base+.039*(1-sound.freeze)*Math.sin(t*1.3+i*2.1),.08,.92);
  }
  function grain(when,i,degree,gain,contactId,attack=false){
    const {sound:s,arp,bpm,arpRate,root}=api.state;
    const locked=score.pin===i;
    const scatter=s.scatter;
    const center=position(i,when);
    const pitch=api.quantize(degree+(arp?grainArpDegree(when,bpm,arpRate):0))-root+s.pitch+
      (random()-.5)*(.04+.52*scatter*scatter);
    const shift=root-50;
    const duration=attack?.092:.072+s.stretch*.42;
    const span=duration*2**((pitch+shift)/12);
    const offset=clamp(center*8-span*.5+(locked?0:(random()-.5)*scatter*.64),0,Math.max(0,8-span));
    const peak=peaks[Math.floor(center*peaks.length)];
    const compensation=clamp(.76/(peak+.21),.83,2.4);
    cloud.schedule(when,{duration,absoluteOffset:offset,coherent:true,pitch,bufferRootShift:shift,
      panBias:(i-1)*s.stereo*.59,stereo:s.stereo*(.21+scatter*.41),
      gain:gain*compensation,density:attack?9:14,window:i,contactId,toneCutoff:s.toneCutoff});
  }
  function onStep(_,when){
    if(!prepare())return;
    const {sound,bpm}=api.state;
    const cell=counter%24,bar=Math.floor(counter/24)%4;
    const dur=15/bpm;
    counter++;
    beats.push({cell,when});
    if(beats.length>20)beats.shift();
    // Stagger the vowel, answering third and high halo. The three rows
    // below the sheet actually gate the corresponding sample windows.
    const chord=[[0,4,9],[-2,2,7],[-3,4,6],[0,3,7]][bar];
    for(let i=0;i<3;i++){
      if(!score.rows[i][cell])continue;
      const count=Math.max(1,Math.round(dur*(9+4*sound.stretch)));
      const accent=score.rows[i][(cell+23)%24]?.83:1.12;
      for(let n=0;n<count;n++){
        const delay=(n+i*.09)*dur/count;
        const part=i===0?1:sound.choir*(i===1?.82:.65);
        if(part>.001)grain(when+delay,i,chord[i],.265*part*accent,'score');
      }
    }
  }
  function feed(q,time){
    if(!q.started){
      q.started=true;q.next=time+.006;q.serial=0;
      grain(q.next,q.lane,q.degree,.36,q.id,true);
    }
    if(q.next<time)q.next=time+.004;
    while(q.next<time+.063){
      const upper=q.serial++%3===2;
      const choir=api.state.sound.choir;
      grain(q.next,q.lane,q.degree+(upper&&choir>.01?4:0),
        (upper&&choir>.01?.245*choir:.36)/Math.sqrt(Math.max(1,contacts.size)),q.id);
      q.next+=.057;
    }
  }
  function tick(){
    if(stopped)return;
    if(!api.state.hold)latch=null;
    if(!contacts.size&&!latch&&!waiting.size)return;
    for(const q of waiting)if(performance.now()>q.expires)waiting.delete(q);
    if(!prepare())return;
    const time=now();
    for(const q of contacts.values())feed(q,time);
    if(latch)feed(latch,time);
    for(const q of waiting)feed(q,time);
    waiting.clear();
  }
  const timer=setInterval(tick,22);
  function start(){
    latch=null;
    Promise.resolve(api.audio.start()).then(ok=>{if(ok!==false&&!stopped)tick();});
    tick();
  }
  function release(q,cancelled){
    if(cancelled){
      cloud.cancelContact(q.id);
      waiting.delete(q);
      if(latch===q)latch=null;
    }else if(api.state.hold)latch=q;
    else if(!q.started){
      q.expires=performance.now()+160;
      waiting.add(q);
    }
    tick();
  }
  function setPlaying(playing){
    if(!playing){cloud.cancelContact('score');counter=0;beats.length=0;}
  }
  function cancel(){
    waiting.clear();latch=null;counter=0;beats.length=0;cloud.stop();
  }
  function activity(){
    const time=now(),levels=[0,0,0];
    for(let i=cloud.events.length-1;i>=0;i--){
      const e=cloud.events[i];
      if(time-e.when>1.2)break;
      if(time<e.when||time>=e.until)continue;
      levels[e.window]+=e.level*Math.sin(Math.PI*(time-e.when)/e.duration)**2;
    }
    return {levels,time,cell:beats.findLast(b=>b.when<=time)?.cell??-1};
  }
  return {start,release,onStep,setPlaying,cancel,activity,position,peaks,
    destroy(){stopped=true;clearInterval(timer);cancel();cloud.destroy();}};
}
