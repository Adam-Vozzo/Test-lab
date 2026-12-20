// Grove • the evening round. The five performers ARE the score. Their
// coordinates are the sound parameters, so a panel edit also moves a singer.
import {createSurface,bindPointers,clamp,label} from '../kit.js';
import {valley,river,weather,light,perch} from './grove-valley.js';
import {creature,silhouette} from './grove-wildlife.js';
const {sin,cos,abs,min,max,round,PI}=Math;
const names=['Finch','Frog','Bee','Hare','Firefly'];
const home=[[.295,.292],[.653,.683],[.467,.51],[.151,.704],[.86,.511]];
const range=(key,label,min,max,step,section,description,unit='')=>({key,label,min,max,step,section,description,unit});
const initial={gain:.76,echo:.19,delayTime:.369,feedback:.31,shine:.56,answers:.53};
const soundControls=[
  range('shine','Brilliance',0,1,.01,'Clearing','Bring out the brass in the song, the reed in the croak and the upper parts of the glass chimes.'),
  range('answers','Bird replies',0,1,.01,'Clearing','A second finch replies from across the water one beat later.'),
  range('echo','Valley echo',0,.49,.01,'Clearing','Send the ensemble through a short stereo delay.'),
  range('feedback','Echo tail',0,.58,.01,'Clearing','Keep the reflections in the valley for longer.'),
  range('delayTime','Echo time',.05,.8,.001,'Clearing','Seconds between reflections.','s')
];
for(const [i,name] of names.entries()){
  const [x,y]=home[i];
  initial[name+'X']=x;initial[name+'Y']=y;initial[name+'On']=true;initial[name+'Level']=.83;
  soundControls.push({key:name+'On',label:'Sing',kind:'toggle',section:name,description:'Include this player in the round. Tap its silhouette to change this.'},
    range(name+'Level','Voice level',0,1,.01,name,'Adjust the level of this part.'),
    range(name+'X','Across the valley',.068,.934,.001,name,'Move sideways to shift the phrase in sixteenths and pan its sound.'),
    range(name+'Y','Perch height',.19,.789,.001,name,'Lower values raise the animal, moving its tune up the current scale.'));
}
export const definition={
  id:'grove',name:'Grove',layoutMode:'single',commonSoundControls:false,keyboardNotes:true,trimDb:4,bpm:81,
  theme:{bg:'#1d1620',fg:'#fff0c5',accent:'#ffbe54',muted:'#c6a2a1'},
  defaultSound:initial,soundControls,
  defaultAppearance:{hour:18+50/60,afterglow:.84,wind:.83,scale:1},
  appearanceControls:[
    range('hour','Hour',14,23,1/60,'Sunset','Drag the sun to change the hour. The frog and fireflies take over the song after sunset.','h'),
    range('afterglow','Afterglow',.05,1.27,.01,'Sunset','Light shafts and glints on the water.'),
    range('wind','Breeze',0,1.7,.01,'Sunset','Drives the drifting clouds and ripples in the river.'),
    range('scale','Wildlife size',.74,1.2,.01,'Sunset','Size and touch area of the five performers.')
  ]
};
const part=[
  [[0,4],[2,6],[3,7],[6,9],[9,7],[11,4],[14,2]],
  [[0,0],[6,4],[8,0],[11,2],[14,4]],
  [[0,0],[7,4],[12,2]],
  [[0,0],[3,4],[4,0],[7,4],[10,0],[12,4],[15,2]],
  [[1,4],[5,7],[8,6],[10,4],[13,2],[15,0]]
];
const voice=(i,b)=>[
  {waveform:'sine',attack:.012,decay:.14,sustain:.46,release:.34,ratio:2,index:.08+.56*b,cutoff:3900+b*4500},
  {waveform:'triangle',attack:.009,decay:.19,sustain:.55,release:.27,cutoff:390+490*b,resonance:3.1,ratio:1,index:1.43+.6*b},
  {waveform:'wavetable',attack:.112,decay:.46,sustain:.57,release:1.25,tablePosition:.11+.25*b,tableWarp:.22,cutoff:1080+b*830,detune:5},
  {waveform:'resonator',material:.2,damping:.77,brightness:.25+b*.46,strike:.26,excitation:.3,attack:.003,decay:.08,sustain:.09,release:.17,cutoff:1870+1860*b},
  {waveform:'roses',roseGlass:.45+.5*b,roseBody:.12,roseDecay:.73,roseWidth:.31,attack:.003,decay:.43,sustain:.21,release:1.34,cutoff:8200}
][i];
const pitch=(i,y)=>round((home[i][1]-y)*12);
const shift=(i,x)=>round((x-home[i][0])*16);
const register=[1,-1,0,0,2];
const clock=h=>[Math.floor(round(h*60)/60),round(h*60)%60].map(x=>String(x).padStart(2,'0')).join(':');

export function mount(host,api) {
  const surface=createSurface(host,{label:'Grove. Carry an animal up to raise its voice or across to shift its rhythm. Drag the sun for dusk. Tap a silhouette to mute it.',desynchronized:false});
  const {ctx:c,canvas}=surface;
  let v,shape='',t=0,last=-1,bar=-1,selected=2,notices=[],sun=null;
  const hands=new Map();
  const sound=()=>api.state.sound,look=()=>api.state.appearance;
  const pos=i=>{
    const key=names[i],s=sound();
    return [s[key+'X'],s[key+'Y']];
  };
  function actors(){
    const w=v.w;
    const cast=names.map((name,i)=>{
      const [nx,ny]=pos(i);
      const d=[.088,.078,.064,.069,.036][i]*clamp(w,875,1830)*look().scale;
      const active=[...hands.values()].some(p=>p.index===i);
      const x=clamp(nx*w,d*.58,w-d*.58)+(active?0:i===2?sin(t*1.76)*d*.184:i===4?sin(t*1.04)*d*.52:0);
      const y=ny*900+(active?0:i===2?sin(t*3.66)*d*.092:i===4?cos(t*1.81)*d*.56:0);
      return {i,name,x,y,d,active};
    });
    // Coincident notes are legal. Keep both animals reachable without
    // quantising their positions back into a different pitch or beat.
    for(let pass=0;pass<3;pass++)for(const a of cast)for(const b of cast){
      if(b.i<=a.i)continue;
      const dx=b.x-a.x,dy=b.y-a.y,r=Math.hypot(dx,dy);
      const overlap=.5*(a.d+b.d)-r;
      if(overlap<=0)continue;
      const ux=r?dx/r:1,uy=r?dy/r:0;
      for(const actor of [a,b]){
        const d=(actor===a?-1:1)*overlap*.5;
        actor.x=clamp(actor.x+ux*d,actor.d*.58,w-actor.d*.58);
        actor.y=clamp(actor.y+uy*d,143,755);
      }
    }
    return cast;
  }
  const degree=(i,n=0)=>api.quantize(pitch(i,pos(i)[1])+n,register[i]);
  function options(i,velocity){
    const s=sound(),x=pos(i)[0];
    return {...voice(i,s.shine),gain:s.gain,velocity:clamp(velocity*s[names[i]+'Level']),pan:(x-.5)*1.3,glide:.047,minGate:.092};
  }
  function show(i,when,midi){
    notices.push({i,when,midi}); if(notices.length>48)notices.shift();
  }
  function playStep(step,when){
    if(step===0)bar=(bar+1)%4;
    const night=clamp((dayHour()-17)/4.8);
    const transpose=[0,-2,2,-1][max(0,bar)];
    const beat=60/api.state.bpm;
    for(let i=0;i<5;i++){
      const name=names[i];
      if(!sound()[name+'On'])continue;
      const k=(step-shift(i,pos(i)[0])+32)%16;
      const hit=part[i].find(([n])=>n===k);
      const borrow=night>.55&&i===1&&[3,9].includes(k);
      const loud=[.73-.44*night,.54+.36*night,.48-.33*night,.52,.18+.6*night][i];
      if(hit||borrow){
        const n=transpose+(borrow?(k===3?7:4):hit[1]);
        const midi=degree(i,n);
        const option=options(i,loud*((k%4===0)?1:.83));
        const len=[.25,.56,1.56,.11,.24][i]*beat;
        api.audio.pulse('grove-'+i,midi,option,when,len);
        if(i===2)api.audio.pulse('grove-air',degree(i,n+4),{...option,detune:-6,pan:-option.pan,velocity:option.velocity*.71},when+.021,len);
        show(i,when,midi);
      }
      // Schedule replies on their own step, so pause never leaves a pending echo.
      if(i===0&&sound().answers>.01){
        const old=part[0].find(([j])=>j===k-4);
        if(old){
          const opt=options(0,loud*sound().answers*.74);
          api.audio.pulse('grove-far',degree(0,transpose+old[1]),{...opt,pan:-opt.pan,cutoff:2550},when,.18*beat);
        }
      }
    }
  }

  function geometry(){
    const {width,height}=surface.resize();
    const key=round(width)+':'+round(height);
    if(key!==shape){
      shape=key;v=valley(width,height);
    }
  }
  function dayHour(){return sun?.value??look().hour;}
  function arc(){
    const start=v.w*(v.portrait?.434:.592), span=v.w*(v.portrait?.5:.312);
    const u=(dayHour()-14)/9;
    return {start,span,x:start+span*u,y:92-49*sin(u*PI)};
  }
  function tracks(){
    const step=min(v.w*.16,900/surface.height*83);
    return names.map((name,i)=>v.w*.5+(i-2)*step);
  }
  const units=()=>900/surface.height;
  function dial(n){
    const {start,span}=arc();
    return clamp(round((14+9*(n-start)/span)*60)/60,14,23);
  }
  function point(p){return {x:p.nx*v.w,y:p.ny*900};}
  function start(p){
    geometry();
    const {x,y}=point(p),a=arc(),u=units();
    const atSun=(x>a.start-17*u&&x<a.start+a.span+17*u&&y<max(124,51*u))||
      Math.hypot(x-v.w*(.588+.217*clamp((dayHour()-14)/5.15)),y-(75+185*clamp((dayHour()-14)/6.36)**2))<max(48,24*u);
    if(atSun&&!actors().some(q=>Math.hypot(x-q.x,y-q.y)<max(q.d*.45,18*u))){
      if(sun)return false;
      const onArc=y<max(124,51*u);
      sun={value:dayHour(),id:p.id,x,initial:dayHour(),onArc};
      if(onArc)sun.value=dial(x);
      hands.set(p.id,{kind:'sun'});return;
    }
    const targets=tracks(),idx=targets.findIndex(nx=>abs(nx-x)<min((targets[1]-targets[0])*.5,max(42,22*u)));
    if(y>=900-max(80,45*u)&&idx>=0){
      hands.set(p.id,{kind:'track',idx,x,y});return;
    }
    const hit=actors().map(a=>({...a,distance:Math.hypot(x-a.x,y-a.y)}))
      .filter(a=>a.distance<max(25*u,a.d*.56)).sort((a,b)=>a.distance-b.distance)[0];
    const id='grove-hand-'+p.id;
    if(hit){
      if(hit.active)return false;
      const i=hit.i;selected=i;
      const [px,py]=pos(i);
      const midi=degree(i,part[i][0][1]);
      hands.set(p.id,{kind:'carry',index:i,id,x,y,px,py,midi});
      api.noteOn(id,midi,options(i,.94));show(i,api.audio.now,midi);
      api.setStatus(names[i]+'  '+api.noteName(midi));
      return;
    }
    hands.set(p.id,{kind:'strum',id,x,y,n:-1});move(p);
  }
  function move(p){
    const h=hands.get(p.id); if(!h)return;
    const {x,y}=point(p);
    if(h.kind==='sun'){
      if(sun) sun.value=sun.onArc?dial(x):clamp(sun.initial+14*(p.nx-sun.x/v.w)+9*(p.ny-sun.y/900),14,23);
      return;
    }
    if(h.kind==='carry'){
      if(!h.moving&&Math.hypot(h.x-x,h.y-y)<4*units())return;
      h.moving=true;
      const i=h.index, k=names[i];
      const X=clamp(h.px+(x-h.x)/v.w,.068,.934),Y=clamp(h.py+(y-h.y)/900,.19,.789);
      api.setSound({[k+'X']:X,[k+'Y']:Y});
      const midi=degree(i,part[i][0][1]);
      if(midi!==h.midi){api.noteOn(h.id,midi,options(i,.87));h.midi=midi;show(i,api.audio.now,midi);}
      else api.noteUpdate(h.id,midi,options(i,.87));
      const offset=shift(i,X);
      api.setStatus(k+'  '+api.noteName(midi)+'  '+(offset>0?'+':'')+offset+' steps');
      return;
    }
    if(h.kind==='strum'){
      h.x=x;h.y=y;
      const n=Math.floor(13*p.nx);
      if(n===h.n)return;
      h.n=n;
      const midi=api.quantize(n+round((.53-p.ny)*8));
      const {centre,half}=river(v,(y-365)/540);
      const water=y>365&&abs(x-centre)<half;
      api.noteOn(h.id,midi,{...options(water?4:3,.91),pan:p.nx*1.4-.7,attack:.006,release:.69});
      api.setStatus(api.noteName(midi));
    }
  }
  function end(p,rollback){
    const h=hands.get(p.id);if(!h)return;
    if(!rollback)move(p);
    if(h.kind==='sun'){
      if(!rollback&&sun)api.setAppearance({hour:sun.value});
      sun=null;
    }else if(h.kind==='track'&&!rollback){
      const {x,y}=point(p);
      if(Math.hypot(x-h.x,y-h.y)<16*units()){
        const k=names[h.idx]+'On';selected=h.idx;
        api.setSound({[k]:!sound()[k]});
        api.setStatus(names[h.idx]+(sound()[k]?' awake':' resting'));
      }
    }else if(h.kind==='carry'&&rollback){
      const k=names[h.index];
      api.setSound({[k+'X']:h.px,[k+'Y']:h.py});
    }
    if(h.id)(rollback?api.noteCancel:api.noteOff)(h.id);
    hands.delete(p.id);
  }
  function cancel(){
    for(const id of hands.keys())end({id},true);
    notices=[];api.setStatus('');
  }
  const detach=bindPointers(canvas,{down:start,move,up:p=>end(p,false),cancel:p=>end(p,true)});
  function frame(secs,dt){
    if(secs-last<.025&&!hands.size)return;
    if(!api.reducedMotion)t+=min(.09,secs-last);else t=0;
    last=secs;
    geometry();
    c.save();c.scale(surface.height/900,surface.height/900);
    const u=units(),w=v.w,now=api.audio.now;
    const anim=api.reducedMotion?0:t;
    const levels=names.map((_,i)=>notices.reduce((k,n)=>n.i===i&&n.when<=now?max(k,Math.exp(-(now-n.when)*6)):k,0));
    const evening=weather(c,v,anim,{...look(),hour:dayHour()});
    const cast=actors();
    for(const {i,x,y,d} of cast){
      if(i===2||i===4)continue;
      if(Math.hypot(x-home[i][0]*w,y-home[i][1]*900)>.23*d)
        perch(c,x,y,d,i,evening);
    }
    for(const a of cast) {
      const {i,x,y,d}=a;
      const p=levels[i],blink=api.reducedMotion?0:p;
      if(i===4) {
        c.save(); c.globalCompositeOperation='lighter';
        for(let j=1;j<=15;j++){
          const q=j/15;
          const xx=x-q*w*.15+17*sin(q*14+anim*.73), yy=y+q*183+13*cos(q*15+anim*.77);
          const lightness=.54+.43*sin(anim*2+j*1.27);
          c.globalAlpha=clamp(.38+.33*evening+.22*lightness+p*.3);
          light(c,xx,yy,14+lightness*16,'#ff941bbd');c.fillStyle='#fff2ab';
          const r=2.31+lightness*4.1;c.fillRect(xx-r*.5,yy-r*.5,r,r);
        }
        c.restore();
      }
      c.save();c.globalAlpha=sound()[a.name+'On']||a.active?1:.54;
      creature(c,i,x,y,d,anim,blink,a.active,evening);
      c.restore();
      if(a.active||p>.04) {
        c.save();c.globalAlpha=a.active?.92:p*.88;
        c.strokeStyle='#ffedac';c.lineWidth=1.31*u;
        c.beginPath();c.arc(x,y,d*(.63+(1-blink)*.24),0,2*PI);c.stroke();
        if(a.active){
          c.shadowColor='#1d0e18';c.shadowBlur=4;
          label(c,a.name+'  '+api.noteName(degree(i,part[i][0][1])),clamp(x,u*51,w-u*51),y-d*.74,'#fff5cb',14*u,'center');
        }
        c.restore();
      }
    }
    for(const h of hands.values())if(h.kind==='strum'){
      light(c,h.x,h.y,58,'#fff3b7ad');
      c.beginPath();c.arc(h.x,h.y,22*u,0,PI*2);c.strokeStyle='#fff4d1';c.lineWidth=u;c.stroke();
    }
    const a=arc();
    c.save(); c.shadowColor='#2a0a23'; c.shadowBlur=3;
    c.fillStyle='#fff2cc';
    for(let i=0;i<=32;i++)c.fillRect(a.start+i*a.span/32,92-49*sin(i*PI/32),max(2,2*u),max(2,2*u));
    c.beginPath();c.arc(a.x,a.y,max(10,8*u),0,PI*2);
    c.shadowColor='#ff8838';c.shadowBlur=15;c.fill();
    c.shadowBlur=4;c.shadowColor='#31132d';
    label(c,clock(dayHour()),a.x,a.y+max(28,20*u),'#fff3c9',max(16,14*u),'center');
    const icons=tracks();
    names.forEach((name,i)=>{
      const active=sound()[name+'On'];
      const x=icons[i],d=min(108,max(48,49*u));
      const y=900-max(49,24*u);
      c.fillStyle=!active?'#947b70':i===selected||levels[i]>.32?'#ffbf48':'#fff1bf';
      silhouette(c,i,x,y,d);
      if(i===selected)c.fillRect(x-d*.42,y+d*.373,d*.84,2.2*u);
    });
    c.restore();c.restore();
  }
  return {frame,onStep:playStep,keyboardOptions:()=>options(selected,.94),
    cancel,setPlaying(flag){if(!flag){bar=-1;notices=[];}},
    destroy(){cancel();detach();surface.destroy();v=null;}};
}
