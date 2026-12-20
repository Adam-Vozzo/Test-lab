import { bindPointers, clamp, createSurface, label, line, rgba, TAU } from './kit.js';
import { splitLayout } from '../instrument-layout.js';

const mint = '#a9f7cd';
const amber = '#ffc978';
const ink = '#333b33';
const rust = '#a53d20';
const early = 1/6, late = 5/6;

// The contacts are eighth notes. Scores saved before timing was editable
// used half a contact, capped at 145 ms even at very slow tempi.
function phaseAt(bpm,phase) {
  return phase ?? Math.min(.5,.145*bpm/30);
}

function dragPhase(start,travel) {
  const phase=clamp(start+travel*1.25,early,late);
  return [1/3,1/2,2/3].find(mark=>Math.abs(phase-mark)<.018) ?? phase;
}

function panel(c,x,y,w,h,r,fill) {
  c.beginPath();
  c.roundRect(x,y,w,h,r);
  c.fillStyle=fill;
  c.fill();
}

function vertical(c,y,height,stops) {
  const gradient=c.createLinearGradient(0,y,0,y+height);
  for(const [at,colour] of stops) gradient.addColorStop(at,colour);
  return gradient;
}

function caseFinish(c) {
  const tile=document.createElement('canvas');tile.width=tile.height=64;
  const paint=tile.getContext('2d');
  for(let i=0;i<340;i++){
    const x=(i*31+Math.floor(i/64)*17)%64,y=(i*i*7+i*5+Math.floor(i/8))%64;
    paint.fillStyle=i%3?'#2b352509':'#fff9da22';paint.fillRect(x,y,1,1);
  }
  return c.createPattern(tile,'repeat');
}

function housing(c,w,h,finish) {
  panel(c,0,0,w,h,10,'#42473e');
  panel(c,1,1,w-2,h-4,9,vertical(c,0,h,[[0,'#ede7d2'],[.025,'#ccc9b7'],[.76,'#c2bdab'],[1,'#9d9e8f']]));
  panel(c,2,2,w-4,h-7,8,finish);
  for(const x of [7,w-7])for(const y of [7,h-8]){
    c.beginPath();c.arc(x,y,3.3,0,TAU);c.fillStyle='#7c7f72';c.fill();
    line(c,[[x-1.7,y+1.4],[x+1.7,y-1.4]],'#41493f',1.2);
  }
}

function meter(c,value,x,y,h,colour='#d4f5a3') {
  const width=h*.56, gap=h*.14;
  const digits=String(value).padStart(3,'0');
  panel(c,x-6,y-5,3*(width+gap)+5,h+10,3,'#7e8071');
  panel(c,x-5,y-4,3*(width+gap)+3,h+8,2,'#17231c');
  const segments=[[.13,0,.87,0],[1,.1,1,.44],[1,.56,1,.90],[.13,1,.87,1],[0,.56,0,.90],[0,.1,0,.44],[.13,.50,.87,.50]];
  const masks=[63,6,91,79,102,109,125,7,127,111];
  digits.split('').forEach((digit,i)=>segments.forEach(([ax,ay,bx,by],j)=>{
    const xx=x+i*(width+gap);
    line(c,[[xx+ax*width,y+ay*h],[xx+bx*width,y+by*h]],masks[digit]&(1<<j)?colour:'#29392b',Math.max(2,h*.115));
  }));
}

export const definition = {
  id: 'telemetry', name: 'Telemetry', keyboardNotes: true,
  theme: { bg: '#091814', fg: '#daeee2', accent: mint, muted: '#759a8a' },
  defaultSound: { waveform: 'sine', gain: .50, attack: .006, decay: .13, sustain: .36, release: .34, cutoff: 2300, returnLevel: .62 },
  soundControls: [{key:'returnLevel',label:'Return transducer',section:'Pulse',min:0,max:1,step:.01,description:'Level of the delayed second heart sound and accent overtone.'}],
  defaultAppearance: { persistence: .72, halation: .8 },
  appearanceControls: [
    { key:'halation', label:'Beam halation', section:'Scope', min:0, max:1, step:.01, description:'Amount of amber light scattered around the live trace.' },
    { key:'persistence', label:'Phosphor persistence', section:'Scope', min:0, max:1, step:.01, description:'Brightness of the previous waveform traces on the scope.' }]
};

function impulse(age, valve) {
  const bell = (centre, width) => Math.exp(-Math.pow((age-centre)/width,2));
  if(valve)return bell(0,.018)-.28*bell(.034,.019)+.22*bell(.082,.034);
  return .13*bell(-.11,.028)-.18*bell(-.03,.012)+bell(0,.016)-.42*bell(.03,.021)+.24*bell(.17,.075);
}

export function mount(host, api) {
  const surface = createSurface(host,{label:'Telemetry. Tap the upper ECG trace to strike. Drag the rust return trace or use the arrow keys, left for an earlier reply and right for later. Tap contacts to edit the pattern. Drag the scope to tune pitch and harmonics.'});
  const c = surface.ctx, contacts = new Map(), beats = [], ghosts = [];
  const finish=caseFinish(c);
  let lastGeometry="";
  const pressedKeys=new Map();
  let pattern = [1,0,2,0,1,1,2,0], degree=3, harmonic=2, stamp=-1, step=0;
  let returnPhase=2/3, edit=null;
  const phase=()=>phaseAt(api.state.bpm,edit?.phase ?? returnPhase);
  const delay=()=>phase()*30/api.state.bpm;
  const layout = () => splitLayout(surface.width,surface.height,api.state.appearance,{pad:8});
  function heartbeat(strength){
    const voice=api.state.sound;
    return {waveform:'triangle',ratio:.5,index:1.15,velocity:strength,attack:voice.attack,decay:voice.decay*.85,sustain:voice.sustain*.67,release:voice.release*.43,cutoff:voice.cutoff*(.26+.40*strength)};
  }
  function strike(when,strength,index,midi,sequence=false) {
    const beat={when,strength,index,sequence};
    beats.push(beat);
    if(beats.length>96) beats.shift();
    const level=api.state.sound.returnLevel*strength;
    if(!level)return;
    // Both valve components and the second pen share one timestamp. A drag
    // affects new strikes, never the ink or audio of a pair already in flight.
    const at=when+delay(),accent=strength>.85;
    const valve=api.audio.pulse('telemetry-valve',midi+7,{
      waveform:'sine',ratio:3,index:accent?1.65:1.15,attack:.003,decay:.034,sustain:.13,release:.046,velocity:level*.91
    },at,.064);
    const ring=api.audio.pulse('telemetry-overtone',api.quantize(degree,accent?1:0),{
      waveform:'sine',ratio:harmonic,index:.23+.11*harmonic,attack:.005,decay:.085,sustain:.23,release:.105,velocity:level*(accent?.64:.41)
    },at,.095);
    if(valve===null&&ring===null)return;
    beat.reply={when:valve?.start??ring?.start??at,strength:level};
    return {beat,valve,ring};
  }
  function playPair(when,strength,index,sequence=false) {
    const midi=api.quantize(-6+index%3);
    const low=api.audio.pulse('telemetry-low',midi,heartbeat(strength),when,.105);
    if(low!==null)strike(low?.start??when,strength,index,midi,sequence);
  }
  // Keep the softer reply audible as fingers are added to the scope.
  // Rebalance only live touches. A latched note keeps its performed velocity.
  function scopeVelocity(except){
    const playing=[...contacts].filter(([,q])=>q.zone==='scope');
    const velocity=.46/Math.sqrt(Math.max(1,playing.length));
    for(const [id,q] of playing)if(id!==except&&q.velocity!==velocity){
      q.velocity=velocity;
      api.noteUpdate('telemetry-touch-'+id,q.midi,{velocity});
    }
    return velocity;
  }
  function scopeNote(p, box) {
    degree=Math.round(clamp((p.x-box.x)/box.w)*14);
    harmonic=1+Math.round(clamp(1-(p.y-box.y)/box.h)*7);
    const drive=clamp(1-(p.y-box.y)/box.h);
    return {waveform:'sine',ratio:harmonic,index:.25+drive*drive*3.4,attack:.014,sustain:.58,cutoff:api.state.sound.cutoff*(1+drive)};
  }
  function touch(p, first) {
    const {left,right} = layout();
    if(first){
      const within = q => p.x>=q.x && p.x<=q.x+q.w && p.y>=q.y && p.y<=q.y+q.h;
      if(!within(left)&&!within(right)) return false;
      const y=(p.y-left.y)/left.h;
      const onReturnMeter=y<.24&&p.x>left.x+left.w*(left.h<275 ? .3 : .6);
      if(within(left)&&((y>=.56&&y<=.77)||onReturnMeter)){
        if(edit)return false;
        edit={id:p.id,x:p.x,width:left.w,start:phase()};
        return;
      }
      const zone=within(right)?'scope':y>.8?'contacts':'strip';
      contacts.set(p.id,{zone});
    }
    if(edit?.id===p.id){
      const delta=p.x-edit.x;
      edit.phase=Math.abs(delta)<3?undefined:dragPhase(edit.start,delta/edit.width);
      return;
    }
    const contact=contacts.get(p.id);
    if(!contact)return;
    const {zone}=contact, id='telemetry-touch-'+p.id;
    if(zone==='scope'){
      const opts=scopeNote(p,right);
      contact.midi=api.quantize(degree);
      if(first)contact.velocity=scopeVelocity(p.id);
      (first?api.noteOn:api.noteUpdate)(id,contact.midi,{...opts,velocity:contact.velocity});
    } else if(first){
      const index=Math.floor(clamp((p.x-left.x)/left.w,0,.999)*8);
      if(zone==='contacts'){
        if([...pressedKeys.values()].includes(index))return;
        contact.previous=pattern[index];
        pattern[index]=(pattern[index]+1)%3;
        pressedKeys.set(p.id,index);
        if(!pattern[index])return;
      }
      const strength=zone==='contacts'?(pattern[index]===2?1:.55):clamp(1-(p.y-left.y)/left.h,.35,1);
      const midi=api.quantize(index%4-5);
      api.noteOn(id,midi,heartbeat(strength));
      contact.pending=strike(api.audio.now,strength,index,midi);
    }
  }
  function finishTouch(id,cancelled) {
    if(edit?.id===id){
      const draft=edit;
      edit=null;
      if(cancelled)return;
      if(draft.phase!==undefined){returnPhase=draft.phase;api.save();}
      if(!api.state.playing)playPair(api.audio.now,.78,0);
      return;
    }
    const contact=contacts.get(id);
    if(!contact)return;
    if(cancelled){
      if(pressedKeys.has(id))pattern[pressedKeys.get(id)]=contact.previous;
      api.noteCancel('telemetry-touch-'+id);
      const pending=contact.pending;
      if(pending&&pending.beat.reply.when>api.audio.now){
        for(const voice of [pending.valve,pending.ring]){
          if(voice?.disposed)continue;
          voice?.carrier?.stop();
          voice?.modulator?.stop();
        }
        pending.beat.reply=null;
      }
    }else{
      api.noteOff('telemetry-touch-'+id);
      api.save();
    }
    contacts.delete(id);
    if(contact.zone==='scope')scopeVelocity();
    pressedKeys.delete(id);
  }
  const unbind=bindPointers(surface.canvas,{
    down:p=>touch(p,true),move:p=>touch(p,false),
    up:p=>finishTouch(p.id,false),cancel:p=>finishTouch(p.id,true)
  });
  function nudge(event) {
    if(edit||event.altKey||event.ctrlKey||event.metaKey)return;
    if(event.key!=='ArrowLeft'&&event.key!=='ArrowRight')return;
    event.preventDefault();
    const direction=event.key==='ArrowLeft'?-1:1;
    returnPhase=clamp((Math.round(phase()*24)+direction)/24,early,late);
    api.save();
    api.toast?.('Valve return '+Math.round(delay()*1000)+' ms');
  }
  surface.canvas.addEventListener('keydown',nudge);
  function plotGrid(x,y,w,h,cols,rows,time) {
    const phase=time*cols/3;
    for(let i=0;i<=cols;i++){
      const xx=x+(i-phase%1)*w/cols;
      if(xx<x)continue;
      line(c,[[xx,y],[xx,y+h]],(i+Math.floor(phase))%4?'#c293834c':'#bd84749c');
    }
    for(let i=0;i<=rows;i++)line(c,[[x,y+i*h/rows],[x+w,y+i*h/rows]],i%3?'#c293834c':'#bd84749c');
  }
  function referenceStrip(now) {
    const entries=[],slot=30/api.state.bpm;
    for(let i=0;i*slot<3;i++){
      const strength=[0,.78,1][pattern[i%8]];
      if(!strength)continue;
      const when=now-2.72+i*slot;
      entries.push({when,strength,reply:{when:when+delay(),strength:strength*api.state.sound.returnLevel}});
    }
    return entries;
  }
  function trace(entries,now,x,top,w,h,valve,reference) {
    const travel=w*.96, base=top+h*(valve ? .835 : .405);
    const colour=valve?rust:'#37453e', scale=valve ? .225 : .315;
    const samples=new Float32Array(Math.ceil(travel)+1);
    for(const beat of entries){
      const event=valve?beat.reply:beat;
      if(!event?.strength||event.when>now)continue;
      const peak=travel+(event.when-now)*w/3;
      // Sample only the neighbourhood of each event. Keep samples at most
      // one pixel apart so even a narrow valve spike prints on a phone.
      const start=Math.max(0,Math.floor(peak-w*(valve ? .02 : .06)));
      const end=Math.min(samples.length,Math.ceil(peak+w*(valve ? .06 : .14))+1);
      for(let i=start;i<end;i++){
        const age=(Math.min(i,travel)-peak)*3/w;
        samples[i]+=event.strength*impulse(age,valve);
      }
      if(valve){
        const origin=x+travel+(beat.when-now)*w/3,rule=top+h*.605;
        line(c,[[origin,rule-4],[origin,rule],[x+peak,rule],[x+peak,rule+4]],'#9841219c',1);
      }
    }
    c.beginPath();
    let tipY=base;
    for(let i=0;i<samples.length;i++){
      tipY=base-h*scale*clamp(samples[i],-.5,1.1);
      c.lineTo(x+Math.min(i,travel),tipY);
    }
    c.strokeStyle=reference?rgba(colour,.62):colour;
    c.lineWidth=reference?1.3:1.8;
    c.stroke();
    const tipX=x+travel,pivotX=x+w+1,pivotY=top+h*(valve ? .72 : .24);
    line(c,[[pivotX,pivotY+1],[tipX+1,tipY+2]],'#514e4266',3.5);
    line(c,[[pivotX,pivotY],[tipX,tipY]],valve?'#843b25':'#5b6058',3);
    line(c,[[pivotX-1,pivotY],[tipX,tipY-1]],valve?'#f0ae7b':'#c7c8b6',1);
    panel(c,pivotX-3,pivotY-4,5,8,1,valve?'#773921':'#4e534b');
    c.fillStyle=colour;c.beginPath();c.arc(tipX,tipY,2.3,0,TAU);c.fill();
  }
  function strip(box,snapshot) {
    const {y,h}=box, x=box.x+8,w=Math.max(1,box.w-16), top=y+h*.24, bottom=y+h*.76, now=snapshot.time;
    const ms=Math.round(delay()*1000);
    const hint=!api.state.sound.returnLevel?'RETURN OFF':edit?ms+' ms':'← DRAG RETURN →';
    if(h<205||w<170||(h<275&&w<280)){
      label(c,api.state.bpm+' BPM',x+2,y+h*.1,ink,10);
      label(c,'↔ '+ms+' ms',x+w-2,y+h*(w<110 ? .16 : .1),'#74301c',10,'right');
    }else{
      const digitHeight=Math.min(36,h*.085,(w-90)/4.2),centre=y+h*.14;
      const meterWidth=digitHeight*2.1, meterY=centre-digitHeight/2;
      label(c,'ECG  /  3 SEC',x+4,y+8,ink,10);
      label(c,'VALVE RETURN',x+w-4,y+8,'#74301c',10,'right');
      meter(c,api.state.bpm,x+9,meterY,digitHeight);
      label(c,'BPM',x+meterWidth+19,centre,ink,10);
      meter(c,ms,x+w-meterWidth-30,meterY,digitHeight,edit?'#ffddb1':'#ff9868');
      label(c,'ms',x+w-5,centre,ink,11,'right');
    }
    if(h<275&&w>240)label(c,hint,x+w*.5,y+h*.13,'#74301c',10,'center');
    panel(c,x-4,top-4,w+8,bottom-top+9,4,'#54594f');
    panel(c,x-1,top-1,w+2,bottom-top+2,1,vertical(c,top,bottom-top,[[0,'#b3a88e'],[.045,'#e9dfc9'],[.90,'#f4e9d5'],[1,'#ded3b9']]));
    const reference=!beats.length&&!api.state.playing;
    const paperTime=api.reducedMotion||reference?0:now;
    if(edit){c.fillStyle='#d66d3022';c.fillRect(x,top+(bottom-top)*.6,w,(bottom-top)*.4);}
    plotGrid(x,top,w,bottom-top,32,12,paperTime);
    // The paper and registration holes travel at the same three-second speed.
    for(let i=0;i<16;i++){
      const sx=x+((i+1-(paperTime*16/3)%1)%16)*w/16;
      if(sx>x+w-4)continue;
      for(const sy of [top+3,bottom-6]){
        c.fillStyle='#baa68b';c.fillRect(sx,sy,3,3);
        c.fillStyle='#6d6355';c.fillRect(sx,sy,3,1.5);
      }
    }
    if(reference&&h>=205)label(c,'REFERENCE',x+w-4,top+13,'#696751',8,'right');
    const entries=reference?referenceStrip(now):beats;
    c.save();c.beginPath();c.rect(x,top,w+3,bottom-top);c.clip();
    trace(entries,now,x,top,w,bottom-top,false,reference);
    trace(entries,now,x,top,w,bottom-top,true,reference);
    c.restore();
    if(h>=275)label(c,hint,x+5,bottom-14,'#853218',Math.min(11,h*.029));
    if(h>=220&&w>=215)label(c,'PULSE CONTACTS   /   REST · BEAT · ACCENT',x+3,bottom+15,ink,Math.min(9,w/38));
    const cy=y+h*.90, gap=w/8;
    pattern.forEach((value,i)=>{
      const cx=box.x+box.w*(i+.5)/8, radius=Math.min(gap*.27,h*.055);
      const cap=radius*2, pressed=[...pressedKeys.values()].includes(i);
      panel(c,cx-radius-2,cy-radius-1,cap+4,cap+6,4,'#55594e');
      panel(c,cx-radius,cy-radius+(pressed?3:0),cap,cap,3,vertical(c,cy-radius,cap,[
        [0,value===2?'#ffd08e':value?'#c6cfb2':'#989f90'],
        [.16,value===2?'#cd9753':value?'#879d83':'#626f65'],
        [1,value===2?'#9c6436':value?'#52695a':'#414c43']]));
      const lit=i===step&&value&&beats.some(b=>b.index===i&&b.strength>0&&now>=b.when&&now-b.when<.14);
      panel(c,cx-radius*.55,cy+radius+5,radius*1.1,3,1,lit?'#fff0a0':i===step?'#c77d3d':'#757468');
      if(lit){c.fillStyle='#ffad4940';c.fillRect(cx-radius*.62,cy+radius+4,radius*1.24,5);}
      if(value){for(let tick=0;tick<value;tick++){const tx=cx+(tick-(value-1)/2)*4;line(c,[[tx,cy-radius*.35],[tx,cy+radius*.35]],mint,2);}}
      else{c.fillStyle='#638272';c.fillRect(cx-1,cy-1,2,2);}
    });
  }
  function drawBeam(cx,cy,r) {
    const {halation,persistence}=api.state.appearance;
    c.lineCap='round';
    c.lineJoin='round';
    ghosts.forEach(({path,peak,tipX,tipY},i)=>{
      const age=ghosts.length-1-i;
      if(age){
        c.strokeStyle=rgba('#f39a40',persistence*.38*Math.pow(.67,age-1));
        c.lineWidth=1.5;
        c.stroke(path);
        return;
      }
      if(peak<.001){
        c.fillStyle='#e7ad64';
        c.beginPath();c.arc(cx,cy,1,0,TAU);c.fill();
        return;
      }
      // Stroke the entire projected signal as a single filament so crossings
      // cannot accumulate a full-screen wash on harmonically dense notes.
      const heat=.4+.6*clamp(Math.sqrt(peak)*2.5);
      for(const [width,colour,opacity] of [
        [.15,'#ff6515',.06],[.09,'#ff7a25',.11],
        [.05,'#ff992d',.23],[.026,'#ffc159',.48]
      ]){
        c.strokeStyle=rgba(colour,halation*heat*opacity);
        c.lineWidth=Math.max(2,r*width);
        c.stroke(path);
      }
      c.strokeStyle='#ffb751';c.lineWidth=2.1;c.stroke(path);
      c.strokeStyle=rgba('#fff7cf',.55+.45*heat);c.lineWidth=1;c.stroke(path);
      if(!api.reducedMotion){
        c.fillStyle='#fff3ce';c.beginPath();c.arc(tipX,tipY,1.35,0,TAU);c.fill();
      }
    });
  }
  function scope(box,snapshot) {
    const {x,y,w,h}=box,cx=x+w*.5,cy=y+h*.49,r=Math.min(w*.44,h*.37);
    label(c,'VECTOR OSCILLOSCOPE',x+8,y+11,ink,10);
    if(w>225)for(let i=0;i<7;i++){
      const vx=x+w-12-i*6;
      panel(c,vx,y+7,3,11,1,'#dedbc9');panel(c,vx,y+7,3,9,1,'#71776c');
    }
    const bezel=c.createLinearGradient(cx-r,cy-r,cx+r,cy+r);
    bezel.addColorStop(0,'#dadac6');bezel.addColorStop(.35,'#858a7c');bezel.addColorStop(.6,'#444b43');bezel.addColorStop(1,'#9fa698');
    c.beginPath();c.arc(cx,cy,r+10,0,TAU);c.fillStyle=bezel;c.fill();
    c.beginPath();c.arc(cx,cy,r+6,0,TAU);c.fillStyle='#242d27';c.fill();
    const trace=snapshot.waveform;
    const geometry=[x,y,w,h].join('/');
    if(geometry!==lastGeometry){ghosts.length=0;stamp=-1;lastGeometry=geometry;}
    if(snapshot.time-stamp>.045){
      let peak=0;
      for(const sample of trace) peak=Math.max(peak,Math.abs(sample));
      const gain=peak>.001?Math.min(42,.84/peak):0;
      // A quarter-cycle delay gives the bass pulse a visible phase portrait.
      // Read the sounding pitch so the projection follows both hands and clock.
      const dominant=snapshot.voices.reduce((best,voice)=>!best||voice.level>best.level?voice:best,null);
      const hz=440*2**(((dominant?.midi??api.quantize(degree))-69)/12);
      const lag=Math.round(clamp((api.audio.context?.sampleRate??48000)/(4*hz),2,trace.length/3));
      const path=new Path2D();
      let tipX=cx,tipY=cy;
      for(let i=0;i<trace.length-lag;i+=2){
        const px=cx+clamp(trace[i]*gain,-1,1)*r,py=cy-clamp(trace[i+lag]*gain,-1,1)*r;
        if(i===0)path.moveTo(px,py);else path.lineTo(px,py);
        tipX=px;tipY=py;
      }
      ghosts.push({path,peak,tipX,tipY});if(ghosts.length>5)ghosts.shift();stamp=snapshot.time;
    }
    const halo=c.createRadialGradient(cx,cy,0,cx,cy,r);halo.addColorStop(0,'#46301c');halo.addColorStop(.76,'#302117');halo.addColorStop(.96,'#20160f');halo.addColorStop(1,'#4a3220');
    c.fillStyle=halo;c.beginPath();c.arc(cx,cy,r,0,TAU);c.fill();
    c.lineWidth=1;
    for(let i=1;i<=4;i++){c.beginPath();c.arc(cx,cy,r*i/4,0,TAU);c.strokeStyle=i===4?'#977a52':'#57402a';c.stroke();}
    for(let i=0;i<64;i++){const a=i*TAU/64,len=i%8===0?9:3;
      line(c,[[cx+Math.cos(a)*(r-len),cy+Math.sin(a)*(r-len)],[cx+Math.cos(a)*r,cy+Math.sin(a)*r]],'#a28459');}
    line(c,[[cx-r,cy],[cx+r,cy]],'#6a4d31');line(c,[[cx,cy-r],[cx,cy+r]],'#6a4d31');
    // The reference ellipse stays dim underneath the live time-delay projection.
    const guide=[];
    for(let i=0;i<=120;i++){const phase=i*TAU/120;guide.push([cx+r*.62*Math.sin(phase),cy-r*.55*Math.sin(phase+harmonic*.12)]);}
    line(c,guide,'#795532',1);
    label(c,'REF',cx+r*.53,cy-r*.58,'#bf9364',8);
    c.save();c.beginPath();c.arc(cx,cy,r,0,TAU);c.clip();
    const glass=c.createLinearGradient(cx-r,cy-r,cx+r,cy+r);
    glass.addColorStop(0,'#ffecd320');glass.addColorStop(.44,'#f7cf9108');glass.addColorStop(.45,'#ffffff00');glass.addColorStop(1,'#1a0d0250');
    c.fillStyle=glass;c.fillRect(cx-r,cy-r,2*r,2*r);
    drawBeam(cx,cy,r);
    c.restore();
    panel(c,cx-45,y+h*.91-10,90,21,3,'#323a31');
    label(c,api.noteName(api.quantize(degree))+'   ×'+harmonic,cx,y+h*.91,amber,16,'center');
    label(c,'X   PITCH     /     Y   FM RATIO',cx,y+h*.98,ink,9,'center');
  }
  return {
    frame(){surface.resize();const snapshot=api.audio.snapshot(),{left,right}=layout();c.clearRect(0,0,surface.width,surface.height);
      while(beats.length&&snapshot.time-beats[0].when>4)beats.shift();
      const latest=beats.reduce((best,b)=>b.when<=snapshot.time&&(!best||b.when>=best.when)?b:best,null);if(latest)step=latest.index;
      housing(c,surface.width,surface.height,finish);
      strip(left,snapshot);scope(right,snapshot);},
    onStep(n,when){
      if(n%2)return;
      const index=(n/2)%8,value=pattern[index];
      if(value)playPair(when,value===2?1:.78,index,true);
      else strike(when,0,index,null,true);
    },
    setPlaying(playing){
      if(playing)return;
      // The host cancels scheduled sequence voices on Pause, including
      // replies whose first stroke has already reached the paper.
      const now=api.audio.now;
      for(let i=beats.length-1;i>=0;i--){
        const beat=beats[i];
        if(!beat.sequence)continue;
        if(beat.when>now)beats.splice(i,1);
        else if(beat.reply?.when>now)beat.reply=null;
      }
    },
    cancel(){edit=null;for(const id of contacts.keys())finishTouch(id,true);beats.length=0;},
    getData:()=>({pattern:[...pattern],degree,harmonic,returnPhase}),
    setData(data){
      if(data?.pattern?.length===8&&Array.isArray(data.pattern))pattern=data.pattern.map(n=>Math.round(clamp(n,0,2)));
      degree=Math.round(clamp(data?.degree??3,0,14));
      harmonic=Math.round(clamp(data?.harmonic??2,1,8));
      returnPhase=Number.isFinite(data?.returnPhase)?clamp(data.returnPhase,early,late):null;
    },
    destroy(){surface.canvas.removeEventListener('keydown',nudge);unbind();surface.destroy();}
  };
}
