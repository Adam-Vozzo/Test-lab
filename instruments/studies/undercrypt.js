import {createSurface,bindPointers,clamp,lerp} from '../kit.js';
import {bone,gold,lilac,dark,printRoom,plan,logo,rune,border,inventory,pointer,traveller,relics,flare} from './undercrypt-cut.js';

const {sin}=Math;
const names=['Cross','Hourglass','Fork','Eye'];
const scaleKeys=['cross','hourglass','fork','eye'];
const tuning=[0,4,2,7], sounds=['candle','crystal','idol','coffin','stairs','barrels'];
const phrases=[
  [0,-1,-1,1,-1,2,-1,-1,3,-1,2,-1,-1,1,2,-1],
  [0,-1,2,-1,1,-1,0,2,-1,3,-1,1,0,-1,-1,1],
  [3,1,-1,2,-1,-1,0,-1,2,-1,-1,1,2,-1,1,-1]
];
const adjust=(key,label,min,max,description,section='Relics',step=.01)=>({key,label,min,max,description,section,step});
export const definition={
  id:'undercrypt',name:'Undercrypt',layoutMode:'single',bpm:82,trimDb:-1,keyboardNotes:true,commonSoundControls:false,
  theme:{bg:dark,fg:bone,accent:gold,muted:'#b98cc7'},
  defaultSound:{waveform:'sine',gain:.57,attack:.01,decay:.22,sustain:.5,release:.93,cutoff:4300,ratio:2,index:.6,
    cross:0,hourglass:4,fork:2,eye:7,ember:.72,facet:.56,shade:.46,tomb:.52,depth:0,beat:.54,echo:.17,delayTime:.32,feedback:.24},
  soundControls:[
    adjust('ember','Candle resonance',0,1,'Drag the candles up for a long, open ring.'),
    adjust('facet','Crystal facets',0,1,'Lift the crystal to bring out metallic partials.'),
    adjust('shade','Violet pilgrim',0,1,'The statue sets the level of the voice four steps behind.'),
    adjust('tomb','Stone damping',0,1,'The coffin softens the upper harmonics.'),
    adjust('beat','Footfalls',0,1,'Drag the barrels to set the low pulse.'),
    adjust('depth','Vault',0,2,'Tap the stairs to change register and resonance.','Relics',1),
    ...scaleKeys.map((k,i)=>adjust(k,names[i],-7,14,'Scale degree. Drag this seal up or down on the floor.','Rune tuning',1)),
    adjust('echo','Vault return',0,.6,'Level of the repeating corridor.','Reflections'),
    adjust('feedback','Reflections',0,.56,'Number of audible repeats.','Reflections'),
    adjust('delayTime','Flight time',.09,.76,'Travel time through a stone passage.','Reflections')
  ],
  defaultAppearance:{torch:1,afterimage:.82,seal:1},
  appearanceControls:[
    adjust('torch','Light radius',.55,1.52,'How far the pilgrim and candlelight reach.','Vault'),
    adjust('afterimage','Violet ink',.17,1,'Density of the trailing spectral figure.','Vault'),
    adjust('seal','Seal size',.8,1.06,'Size of the four inlaid floor stones.','Vault')
  ]
};

function layout(w,h){
  const portrait=w<h*1.04;
  const room=plan(portrait);
  const bars=portrait?2:1, cols=16/bars;
  const rhythm=portrait?Math.min(136,Math.max(90,h*.17)):Math.max(42,Math.min(h*.159,w*.116));
  const icons=portrait?0:Math.min(w*.185,4.1*rhythm/1.6);
  const half=(w-icons)/cols/2;
  const mapH=h-rhythm;
  const score=[];
  for(let i=0;i<16;i++){
    const x=icons+half*(1+2*(i%cols));
    const y=mapH+rhythm*(.5+(Math.floor(i/cols)-(bars-1)/2)*.397);
    score.push({x,y,r:Math.min(half*.9,rhythm*(portrait ? .182 : .312))});
  }
  return {portrait,room,w,h,half,icons,rhythm,mapH,score,cols};
}
function scoreIndex(l,x,y) {
  if(y<l.mapH||x<l.icons)return -1;
  return Math.min(l.cols-1,Math.floor((x-l.icons)/(2*l.half)))+(l.portrait&&y>l.mapH+l.rhythm*.5?8:0);
}

const activeName=key=>definition.soundControls.find(control=>control.key===key)?.label;
const objectKeys=['ember','facet','shade','tomb','depth','beat'];
const home=[0,1,2,3,4,5,4,3,2,1,0,1,2,3,4,5];
function marker(v,slot) {
  if(slot<6)return v.floor[slot];
  const [x,y]=v[sounds[slot-6]];
  return [x+(slot===6||slot===9?-37:25),y+(slot===8?3:38)];
}

export function mount(host,api){
  const surface=createSurface(host,{label:'Undercrypt. Play the four gold runes. Drag up to tune or across the stones below to engrave the score. Drag a relic to change its voice.',bg:dark,desynchronized:false});
  const paper=document.createElement('canvas'), ink=paper.getContext('2d',{willReadFrequently:true});
  const contacts=new Map(), events=[];
  const sound=()=>api.state.sound;
  let page=0,score=phrases[0].slice(),selected=0;
  let model,cut,lastFrame=-10,dirty=true,serial=0;
  let lead=5,ghost=0,previous=5,back=0,travel=0,cursor=0,history=[],canon=[];
  let now=0,lastHit=-99,lastSeal=-1,visibleStep=0;
  let promptUntil=0,guide='ready';
  const needsPaint=()=>{dirty=true;};
  function resize(){
    const {width:w,height:h}=surface.resize();
    if(model?.w===w&&model.h===h)return;
    if(contacts.size)cancel();
    const next=layout(w,h);
    if(!model||next.portrait!==model.portrait){
      cut=printRoom(next.room,next.portrait);
      paper.width=next.room.w;paper.height=next.room.h;
      ink.imageSmoothingEnabled=false;
    }
    model=next;dirty=true;
  }
  function announce(text){
    promptUntil=performance.now()+1700;
    guide=text;
    api.setStatus(text);
    dirty=true;
  }
  const midi=i=>api.quantize(sound()[scaleKeys[i]]-[0,2,4][sound().depth]);
  const voice=(i,echo=false)=>{
    const s=sound();
    return {waveform:'sine',ratio:[2,3.005,1.5,2.003][i]+.013*s.depth,
      index:(echo ? .13 : .28)+s.facet*[.77,1.8,.62,.95][i],
      cutoff:(echo?2100:6000)*(1-.77*s.tomb)+480,attack:echo ? .027 : .006,
      decay:echo ? .23 : .14,sustain:.46,release:.27+s.ember*(echo?1.03:1.27),
      gain:echo ? .48*s.shade : .62,pan:echo?-.46:.17,detune:echo?-5:0,minGate:.112};
  };
  function pulse(note,opt,when,duration){
    api.audio.pulse('crypt-'+(++serial),note,opt,when,duration);
  }
  function accent(i,note,when){
    const s=sound();
    pulse(note+12,{...voice(i),attack:.003,gain:.113+s.facet*.08,detune:3,index:.21,sustain:.19,release:.18+.62*s.ember,pan:.36},when+.009,.073);
  }
  function returnNote(item,when){
    if(item && item.note!=null && sound().shade>.01)
      pulse(item.note,voice(item.seal,true),when,.16);
  }
  function onStep(step,when) {
    const seal=score[step],s=sound(),note=seal<0?null:midi(seal);
    const slot=seal<0?home[step]:seal+1;
    const trailing=canon.length===4?canon.shift():null;
    canon.push({slot,note,seal});
    const period=15/api.state.bpm;
    if(seal>=0){
      pulse(note,voice(seal),when,period*.73);
      accent(seal,note,when);
    }
    returnNote(trailing,when);
    if(!(step%4)&&s.beat>.001){
      const base=api.quantize([0,0,2,-3][step>>2]-s.depth,-1);
      pulse(base,{waveform:'triangle',ratio:1,index:.26,gain:s.beat*.79,release:.56,attack:.012,decay:.16,sustain:.47,cutoff:640},when,.14);
      if(!(step%8))pulse(base+7,{waveform:'sine',ratio:2,index:.32,gain:.32*s.beat,pan:-.28,release:.8,attack:.11,sustain:.6},when+.03,period*3.72);
    }
    events.push({step,when,slot,seal,shadow:trailing?.slot??0});
    if(events.length>24)events.shift();
  }
  function stepTo(slot,shade,seal){
    previous=lead;lead=slot;back=ghost;ghost=shade;
    travel=now;lastSeal=seal;lastHit=now;dirty=true;
  }
  function direct(f,seal,slot,note=midi(seal)){
    if(f.playing)api.noteCancel(f.key);
    f.playing=true;f.seal=seal;f.slot=slot;
    api.noteOn(f.key,note,voice(seal));
    const trailing=history.length===4?history.shift():null;
    f.footprint={slot,seal,note};
    history.push(f.footprint);
    stepTo(slot,trailing?.slot??ghost,seal);
    returnNote(trailing,api.audio.now);
    if(!api.state.playing)visibleStep=cursor;
  }
  function hitRune(f,i){
    selected=i;api.save();
    direct(f,i,i+1);
    announce(names[i]+' · '+api.noteName(midi(i))+'  ↑ ↓');
  }
  function write(f,k){
    if(f.written.has(k))return;
    f.written.add(k);
    if(f.erase)score[k]=-1;
    else{
      score[k]=selected;
      direct(f,selected,selected+1);
    }
    if(!api.state.playing)visibleStep=k;
    cursor=k;
    announce('Beat '+(k+1)+' · '+(f.erase?'Rest':names[selected]));
    api.save();
  }
  function tune(f,key,value){
    if(sound()[key]===value)return;
    api.setSound({[key]:value});
    for(const item of contacts.values())if(item.playing&&item.type==='seal') {
      item.footprint.note=midi(item.seal);
      api.noteUpdate(item.key,item.footprint.note,voice(item.seal));
    }
    if(f.type==='object'&&f.playing)api.noteUpdate(f.key,midi(f.seal),voice(f.seal));
    const pitch=scaleKeys.includes(key);
    announce(activeName(key)+' · '+(pitch?api.noteName(midi(f.seal)):Math.round(value*100)+'%'));
  }
  function floorTouch(f,x,y){
    const v=model.room;
    const X=x/model.w*v.w,Y=y/model.mapH*v.h;
    for(let i=0;i<4;i++){
      const [xx,yy]=v.floor[i+1];
      if(Math.abs(X-xx)<(model.portrait?31:24)&&Math.abs(Y-yy)<33){
        if(f.seal!==i){
          f.type='seal';f.ox=x;f.oy=y;f.origin=sound()[scaleKeys[i]];
          hitRune(f,i);
        }
        return true;
      }
    }
    return false;
  }
  function begin(p){
    const {room:v,mapH,w,icons}=model;
    const f={key:'under-'+p.id,ox:p.x,oy:p.y,seal:-1,written:new Set()};
    contacts.set(p.id,f);
    if(p.y>=mapH){
      if(p.x<icons){
        const n=Math.floor(p.x/icons*3);
        if(n===2) {
          page=(page+1)%phrases.length;score=phrases[page].slice();
          announce('Hymn '+(page+1));
        }else if(n===1){
          api.setSound({shade:sound().shade>.02?0:.52});announce(sound().shade?'Spirit awake':'Spirit asleep');
        }else { selected=(selected+1)%4;announce('Chisel · '+names[selected]); }
        api.save();
        direct(f,selected,selected+1);
        return;
      }
      const i=scoreIndex(model,p.x,p.y);
      f.type='score';f.erase=score[i]===selected;
      write(f,i);
      return;
    }
    if(floorTouch(f,p.x,p.y))return;
    const X=p.x/w*v.w,Y=p.y/mapH*v.h;
    const target=sounds.findIndex(k=>{
      const [x,y]=v[k];
      return Math.abs(X-x)<(k==='coffin'?52:41)&&Math.abs(Y-y+(k==='idol'?43:0))<(k==='idol'?63:47);
    });
    if(target>=0){
      const key=objectKeys[target];
      f.type='object';f.item=key;f.origin=sound()[key];
      if(key==='depth'){
        api.setSound({depth:(sound().depth+1)%3});
        announce('Vault '+['I','II','III'][sound().depth]);
      } else announce(activeName(key)+' · '+Math.round(sound()[key]*100)+'%  ↑ ↓');
      direct(f,[1,3,0,2,3,0][target],6+target);
      return;
    }
    // The unmarked paving writes the next beat of the walk. Horizontal
    // position chooses the rune and vertical position chooses the room.
    f.type='walk';f.lane=-1;
    walk(f,p);
  }
  function walk(f,p){
    const v=model.room;
    const X=p.x/model.w*v.w,Y=p.y/model.mapH*v.h;
    let slot=0,dist=Infinity;
    for(let i=0;i<12;i++) {
      const [x,y]=marker(v,i),d=Math.hypot(x-X,y-Y);
      if(d<dist){dist=d;slot=i;}
    }
    const n=clamp(Math.floor(p.x/model.w*4),0,3);
    if(slot===f.lane)return;
    f.lane=slot;selected=n;
    score[cursor]=n;
    direct(f,n,slot);
    announce('Beat '+(cursor+1)+' · '+names[n]);
    cursor=(cursor+1)%16;api.save();
  }
  function move(p){
    const f=contacts.get(p.id);
    if(!f)return;
    if(f.type==='score'){
      const k=scoreIndex(model,p.x,p.y);
      if(k<0)return;
      const last=[...f.written].at(-1);
      if(Math.floor(last/model.cols)===Math.floor(k/model.cols)){
        for(let j=last;j!==k;j+=k>j?1:-1)write(f,j);
      }
      write(f,k);return;
    }
    if(f.type==='seal'){
      const xx=p.x/model.w*model.room.w,yy=p.y/model.mapH*model.room.h;
      const row=model.room.floor;
      const next=row.findIndex(([x,y],i)=>i>=1&&i<=4&&Math.abs(xx-x)<(model.portrait?31:24)&&Math.abs(yy-y)<32)-1;
      if(next>=0&&next!==f.seal){
        const dir=Math.sign(next-f.seal);
        for(let i=f.seal+dir;i!==next+dir;i+=dir)hitRune(f,i);
        f.oy=p.y;f.origin=sound()[scaleKeys[next]];
        return;
      }
      const v=clamp(f.origin+Math.round((f.oy-p.y)/Math.max(model.mapH*.047,12)),-7,14);
      tune(f,scaleKeys[f.seal],v);
    }else if(f.type==='object'&&f.item!=='depth'){
      const v=clamp(f.origin+(f.oy-p.y)/(model.mapH*.33));
      tune(f,f.item,Math.round(v*100)/100);
    }else if(f.type==='walk')walk(f,p);
  }
  function end(id,forced=false){
    const f=contacts.get(id);
    if(!f)return;
    if(f.playing){
      if(forced)api.noteCancel(f.key);else api.noteOff(f.key);
    }
    contacts.delete(id);needsPaint();
  }
  const unbind=bindPointers(surface.canvas,{down:begin,move,up:p=>end(p.id),cancel:p=>end(p.id,true)});
  function cancel(){
    for(const id of contacts.keys())end(id,true);
    events.length=history.length=canon.length=0;
  }
  function pose(c,v,t,start,finish,p,shade){
    const [x0,y0]=marker(v,start),[x1,y1]=marker(v,finish);
    const x=lerp(x0,x1,p),y=lerp(y0,y1,p);
    const rise=i=>i>=1&&i<=4?-39:0;
    const height=lerp(rise(start),rise(finish),p);
    const walk=api.reducedMotion?0:Math.sin(p*Math.PI*2);
    c.save();
    if(shade)c.globalAlpha=api.state.appearance.afterimage;
    traveller(c,x,y+height,x1<x0?-1:1,t,shade,walk);
    c.restore();
  }
  function render(t){
    const {room:v,portrait,mapH,w,h,rhythm,icons,score:stones}=model;
    const a=api.state.appearance,s=sound();
    const c=surface.ctx,pc=ink;
    const p=api.reducedMotion?1:clamp((now-travel)/.136);
    const pos=(i,k)=>{const [x,y]=marker(v,i),[X,Y]=marker(v,k);return [lerp(x,X,p),lerp(y,Y,p)];};
    const [x,y]=pos(previous,lead),[gx,gy]=pos(back,ghost);
    const strike=Math.exp(-Math.max(0,now-lastHit)*5);
    const flicker=sin(t*6.3)*.022+sin(t*13.1)*.018;
    pc.drawImage(cut.stone,0,0);
    cut.light(pc,...v.candle,(73+44*s.ember+flicker*69)*a.torch);
    cut.light(pc,...v.crystal,(38+s.facet*24)*a.torch,true);
    if(s.shade>.01)cut.light(pc,gx,gy-8,48*a.torch,true);
    cut.light(pc,x+14,y-8,(66+strike*14)*a.torch);
    relics(pc,v,t,s.ember+strike*.16,s.facet);
    if(s.shade>.01)flare(pc,v.idol[0],v.idol[1]-65,17+5*s.shade,lilac+'6c');
    if(s.depth>0)flare(pc,v.stairs[0],v.stairs[1],20+s.depth*12,gold+'59');
    if(s.beat>0&&api.state.playing&&visibleStep%4===0)flare(pc,v.barrels[0],v.barrels[1]-23,26+s.beat*15,gold+'69');
    logo(pc,portrait);
    for(let i=0;i<4;i++){
      const [xx,yy]=v.floor[i+1];
      const size=(portrait?56:45)*a.seal;
      rune(pc,i,xx,yy,size,1,lastSeal===i&&strike>.14);
      if(i===selected)pointer(pc,xx,yy+size*.5+8,true);
      const distance=s[scaleKeys[i]]-tuning[i];
      if(distance){
        const dir=Math.sign(distance);
        for(let k=0;k<Math.abs(distance);k++) {
          pc.fillStyle=dir>0?bone:lilac;
          pc.fillRect(xx-size*.43+3*(k%11),yy-dir*(size*.5-3-Math.floor(k/11)*3),2,2);
        }
      }
    }
    if(s.shade>.01)pose(pc,v,t,back,ghost,p,true);
    pose(pc,v,t,previous,lead,p,false);
    c.imageSmoothingEnabled=false;
    c.drawImage(paper,0,0,w,mapH);
    c.fillStyle=dark;c.fillRect(0,mapH,w,rhythm);
    if(!portrait){
      const u=Math.min(icons/144,rhythm/71);
      c.save();c.translate(icons*.5-46*u,mapH+rhythm*.5);c.scale(u,u);
      inventory(c,0,0,selected);c.restore();
    }
    const b=rhythm*(portrait ? .006 : .0105);
    for(const dy of [0,rhythm-12*b]){
      c.save();c.translate(0,mapH+dy);c.scale(b,b);border(c,w/b,0);c.restore();
    }
    for(let i=0;i<16;i++){
      const tile=stones[i],lit=i===visibleStep?1:i===(visibleStep+12)%16&&s.shade>.01?-1:0;
      rune(c,score[i],tile.x,tile.y,tile.r*2,lit,Boolean(lit));
      if(lit){
        c.save();c.translate(tile.x,tile.y-lit*tile.r);c.scale(tile.r/19,tile.r/19);pointer(c,0,0,lit<0);c.restore();
      }
    }
    // A floating gauge sits next to the object being carved, outside the hand.
    for(const f of contacts.values()){
      if(f.type!=='object'&&f.type!=='seal')continue;
      const key=f.type==='object'?f.item:scaleKeys[f.seal];
      const pct=f.type==='object'?s[key]/(key==='depth'?2:1):(s[key]+7)/21;
      const [xx,yy]=f.type==='object'?v[sounds[objectKeys.indexOf(key)]]:v.floor[f.seal+1];
      const ux=clamp(xx/v.w*w,46,w-46),uy=clamp(yy/v.h*mapH-58,18,mapH-40);
      c.fillStyle=dark;c.fillRect(ux-42,uy-14,84,31);
      c.fillStyle=gold;c.fillRect(ux-39,uy+10,78*pct,2);
      c.fillStyle=bone;c.font='bold 13px monospace';c.textAlign='center';
      c.fillText(f.type==='seal'?api.noteName(midi(f.seal)):key==='depth'?['I','II','III'][s[key]]:Math.round(100*pct)+'%',ux,uy+4);
    }
  }
  function frame(t){
    now=t;
    if(events.length) {
      const clock=api.audio.now;
      while(events.length&&events[0].when<=clock) {
        const e=events.shift();
        visibleStep=e.step;stepTo(e.slot,e.shadow,e.seal);
      }
    }
    if(performance.now()>promptUntil&&guide!==''){
      guide='';api.setStatus('Drag a seal to tune · paint beats below');
    }
    if(!dirty&&api.reducedMotion&&t-lastHit>1&&lastFrame>lastHit+1)return;
    if(!dirty&&t-lastFrame<(api.reducedMotion ? .12 : .032))return;
    resize();lastFrame=t;dirty=false;
    render(api.reducedMotion?0:t);
  }
  resize();
  return {frame,onStep,resize,update:needsPaint,cancel,
    keyboardOptions:k=>voice(k%4),
    setPlaying(){canon.length=events.length=0;dirty=true;},
    getData:()=>({score:score.slice(),selected,page}),
    setData(d){
      if(!Array.isArray(d?.score)||d.score.length!==16)return;
      score=d.score.map(n=>Number.isInteger(n)&&n>=-1&&n<4?n:-1);
      selected=Number.isInteger(d.selected)?clamp(d.selected,0,3):0;
      page=Number.isInteger(d.page)?clamp(d.page,0,2):0;
      dirty=true;
    },
    destroy(){cancel();unbind();surface.destroy();}
  };
}
