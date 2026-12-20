import {bindPointers,clamp,createSurface,lerp,seeded,TAU} from '../kit.js';
import {createFrameGate,renderPixelRatio} from '../../render-performance.js';
import {cream,makePrint,stroke,water} from './roses-rain-print.js';

function range(key,label,min,max,step,section,description) {
  return {key,label,min,max,step,section,description};
}
export const definition={
  id:'roses-rain',name:'Roses / Rain',bpm:84,trimDb:0,layoutMode:'single',commonSoundControls:false,keyboardNotes:true,
  theme:{bg:'#000000',fg:cream,accent:'#ff4798',muted:'#b7aa8c'},
  defaultSound:{
    waveform:'roses',rainDensity:.64,rainWind:.08,roseGlass:.81,roseBody:.48,roseDecay:.62,roseWidth:.46,
    roseMotion:.29,roseLayer:0,attack:.008,decay:.29,sustain:.55,release:1.65,echo:.19,feedback:.29,
    delayTime:.538,glide:.05,gain:.84,cutoff:9800,resonance:.68,weight:21,undertone:.31,pace:'2',
  },
  soundControls:[
    range('rainDensity','Rainfall',0,1,.01,'Rain','Raise the reservoir or drag Rain to reveal passing notes. At zero only the root harmony remains.'),
    range('rainWind','Wind',-.8,.8,.01,'Rain','Blow the rain sideways to transpose its melody and move its stereo image.'),
    range('weight','Water weight',0,42,1,'Rain','Cents of downward bend for each bead on a petal. Four beads spill in a cascade.'),
    range('undertone','Roots',0,.6,.01,'Rain','Level of the slowly changing harmony below the droplets.'),
    {key:'pace',label:'Drop interval',kind:'select',options:[['1','1/16'],['2','1/8'],['4','1/4']],section:'Rain',description:'Time between consecutive stitches of the rain score.'},
    range('roseGlass','Glass',0,1,.01,'Resonance','Strength of the upper chimes. Drag a numbered bud sideways.'),
    range('roseDecay','Ring time',0,1,.01,'Resonance','Lifetime of the high modes. Pull the violet flowers up or down.'),
    range('roseBody','Body',0,1,.01,'Resonance','Warmth of the pitched body underneath each chime.'),
    range('roseWidth','Beating',0,1,.01,'Resonance','Separation of neighbouring body tones.'),
    range('echo','Echo',0,.45,.01,'Resonance','Send a proportion of each impact back through the garden.'),
    range('cutoff','Brightness',800,18000,50,'Resonance','Brightness of the ringing glass. Lift a green leaf to open the filter.'),
  ],
  defaultAppearance:{petalColour:'#ff006d',leafColour:'#bae51e',typeSize:1,sway:.65,bend:1,halo:.34},
  appearanceControls:[
    range('bend','Petal flex',0,1.6,.01,'Garden','How far the type bunches and the lip sags on impact. Drag a violet flower sideways.'),
    range('sway','Sway',0,1.5,.01,'Garden','Breathing of the open rose and its buds. Drag a green leaf sideways.'),
    range('halo','Wet light',0,1,.01,'Garden','Strength of the light around a ringing edge.'),
    range('typeSize','Letter size',.78,1.62,.04,'Print','Spacing and size of the engraved marks in each flower.'),
    {key:'petalColour',label:'Petal ink',kind:'color',section:'Print',description:'Base ink for the folded rose and its five buds.'},
    {key:'leafColour',label:'Leaf ink',kind:'color',section:'Print',description:'Pigment of the branches, roots and leaf veins.'},
  ]
};

// Five voices share a 16-pulse figure. Each pass changes the harmony under
// the same fingering. Lowering the reservoir removes the weaker subdivisions.
const phrase=[2,4,3,1,0,2,1,3,4,1,2,0,3,2,1,4];
const waterline=[0,.82,.34,.51,.2,.71,.43,.91,.12,.57,.73,.35,.22,.55,.9,.45];
const harmony=[
  [[-7,-3,2],[0,2,4,7,8]],
  [[-10,-6,0],[-1,2,4,6,9]],
  [[-9,-5,1],[-2,1,3,5,8]],
  [[-11,-7,0],[-2,0,3,4,7]],
];
const seats=[17,16,21,18,19];
const labels=['r','c','ʃ','/',';',':','·'];
const fall=.39;
const rounded=x=>Math.round(x*100)/100;

export function rainLayout(w,h){
  const tall=w/h<1.1;
  const s=tall?Math.min(w/907,h*.53/842):Math.min(w/1660,h*.925/842);
  const x=tall?w*.53-389*s:w*.757-389*s, y=tall?h*.292-385*s:h*.463-419*s;
  const r=Math.min(w*(tall?.059:.028),h*(tall?.041:.054));
  const buds=Array.from({length:5},(_,i)=>({x:w*(tall?.224+.168*i:.106+.079*i),y:h*(tall?.666:.455),r}));
  const gauge={x:w*(tall?.079:.038),y:h*(tall?.565:.19),end:h*(tall?.804:.761),r:clamp(r*.65,8,29)};
  const rain={x:w*(tall?.161:.538),y:h*(tall?.952:.952),w:w*(tall?.283:.163)};
  const wind={x:w*(tall?.66:.816),y:rain.y,w:w*(tall?.298:.156)};
  const score={x:w*(tall?.036:.027),y:h*(tall?.874:.952),w:w*(tall?.93:.397)};
  return {w,h,x,y,s,tall,buds,gauge,rain,wind,score};
}

function text(c,word,x,y,size,ink=cream,align='center',style=''){
  c.font=style+' '+size+'px "Times New Roman", Georgia, serif';
  c.textBaseline='middle'; c.textAlign=align;c.fillStyle=ink;c.fillText(word,x,y);
}
function bead(c,x,y,r,ink){
  c.save();c.translate(x,y);c.scale(r,r);
  const d=new Path2D('M0 -1.96 C-.13 -.97 -1.53 .36 -.61 .9 Q0 1.36 .63 .9 C1.6 .28 .27 -.8 0 -1.96');
  c.fillStyle='#21132c';c.fill(d);
  stroke(c,d,ink,.21,[.22,.085]);
  stroke(c,'M-.44 .49 Q-.8 .12 -.16 -.66 M.46 .5 L.28 .68 M-.08 .29 L-.1 .4',cream,.22);
  c.restore();
}
function roots(c,g,ink,t,lit){
  const {tall,w,h,buds,x,y,s}=g;
  const u=w*(tall?.51:.294),v=h*(tall?.804:.73),tx=x+146*s,ty=y+545*s;
  const q=Math.max(.7,s),rand=seeded(71);
  c.save();c.lineCap='round';
  for(const [i,b] of buds.entries()){
    const by=b.y+b.r*3.09,level=v-(tall?8:42)*q+Math.abs(i-2)*7*q;
    const stem=new Path2D();
    stem.moveTo(b.x,by);stem.bezierCurveTo(b.x,level,b.x,level,lerp(b.x,u,.6),level);
    stem.bezierCurveTo(lerp(b.x,u,.84),level,u+(i-2)*13*q,v-9*q,u,v);
    stroke(c,stem,i===lit?cream:ink,1.9*q,[1.5*q,4*q]);
    c.save();c.translate(5*q,1*q);stroke(c,stem,ink,1.2*q,[1,3*q]);c.restore();
  }
  const vine=new Path2D();
  vine.moveTo(u,v);
  if(tall){
    vine.bezierCurveTo(w*1.03,h*.833,w*.976,h*.756,w*.972,h*.621);
    vine.bezierCurveTo(w*.962,h*.5,x+697*s,y+768*s,x+515*s,y+678*s);
  }
  else vine.bezierCurveTo(w*.388,v+46*s,w*.442,ty+47*s,tx,ty);
  for(let i=0;i<5;i++){
    c.save(); c.translate(i*q,(i-2)*2.6*q); stroke(c,vine,ink,1.6*q,[1,2+rand()*3]); c.restore();
  }
  for(let i=0;i<13;i++){
    const a=rand(),xx=tall?u+(a-.6)*w*.58:lerp(u-w*.09,tx-36*s,a);
    const yy=tall?v:lerp(v-19*s,ty+15*s,a)+Math.sin(a*3.9)*45*s;
    const z=q*(tall?.36:Math.min(.9,s*1.27))*(.43+rand()*.79);
    c.save();c.translate(xx,yy);c.scale(z,z);c.rotate(.096*Math.sin(i+t)+rand()*.5);
    stroke(c,'M0 0 C-14 44 -58 13 -58 68 Q-58 89 -86 109 M-57 62 Q-85 48 -110 81 M-33 30 Q-28 45 -39 60 M-70 97 Q-69 105 -65 117',ink,2.45,[1,5]);
    c.restore();
  }
  c.restore();
}
function apparatus(c,g,sound,pattern,levels,cursor,active,t,art,look,tuning) {
  const {w,h,gauge,buds,rain,wind,score,tall}=g,b=buds[0];
  const title=tall?Math.min(32,w*.085):Math.min(w*.039,h*.077);
  c.save();
  c.letterSpacing=title*.055+'px';
  text(c,'ROSES',w*(tall?.035:.019),h*(tall?.036:.061),title,cream,'left');
  c.restore();
  const {x,y,end,r}=gauge,head=end-(end-y)*sound.rainDensity;
  const size=clamp(b.r*.79,15,35),line=Math.max(1,r/16);
  stroke(c,new Path2D('M'+(x-r)+' '+y+' h'+2*r+' v'+(end-y)+' h'+(-2*r)+' Z'),cream,line,[4,3]);
  for(const a of [-1,1]){
    c.save();c.translate(x,a===-1?y-4:end+4);c.scale(r/22,a*r/22);
    stroke(c,'M0 0 C-2 24 -34 2 -23 17 Q-15 19 -7 13 M0 0 C2 24 34 2 23 17 Q15 19 7 13 M0 0 Q-1 12 0 31 M0 37 Q-13 23 0 17 Q13 23 0 37',look.leafColour,2,[2,3]);
    c.restore();
  }
  for(let i=y+7;i<end-4;i+=Math.max(6,r*.49)){
    const wet=i>=head;
    c.fillStyle=wet?water:'#26808c';
    for(let n=-2;n<=2;n++)if(wet||Math.abs(n)===1)c.fillRect(x+(n-.4)*.3*r,i,r*.24,line);
  }
  c.save();c.shadowBlur=10;c.shadowColor=cream;bead(c,x,head,r*.72,cream);c.restore();
  for(const [i,bud] of buds.entries()){
    const {x,y,r}=bud,on=active===i;
    c.save();c.translate(x,y);c.rotate(Math.sin(t*1.7+i)*.042*look.sway);
    c.scale(r/48,r/48);if(on){c.shadowColor='#ffbfde';c.shadowBlur=6;}
    c.drawImage(art.buds[0],-62,-78,124,180);
    if(on)c.drawImage(art.buds[1],-62,-78,124,180);
    c.restore();
    text(c,String(i+1),x,y+2.57*r,size,on?water:cream);
    for(let j=0;j<levels[i];j++)bead(c,x+(j-(levels[i]-1)/2)*r*.37,y-1.74*r,r*.098,water);
    if(tuning[i])text(c,(tuning[i]>0?'+':'')+tuning[i],x+.4*r+size*.75,y+2.52*r,size*.48,water);
  }
  for(const [k,ctrl,f] of [['Rain',rain,sound.rainDensity],['Wind',wind,.5+sound.rainWind/1.6]]){
    const {x,y,w}=ctrl,sz=clamp(size*.84,13,tall?17:29);
    text(c,k,x-sz*.76,y,sz,cream,'right','italic');
    text(c,'[',x-4,y,sz);text(c,']',x+w+4,y,sz);
    for(let i=0;i<18;i++){
      const u=i/18;
      c.fillStyle=u<f?water:cream;
      c.fillRect(x+u*w,y-1,w*(u<f?.041:.012),u<f?2:1.5);
    }
    c.fillStyle=cream;c.fillRect(x+f*w-1,y-sz*.41,2.5,sz*.82);
  }
  const dx=score.w/16;
  for(let i=0;i<16;i++){
    const x=score.x+dx*(i+.5),y=score.y,p=pattern[i],on=i===cursor;
    const bright=p>=0&&sound.rainDensity>=waterline[i]&&sound.rainDensity>0;
    c.fillStyle=on?cream:bright?'#ff4399':'#803756';
    c.fillRect(x-dx*.31,y-1,p<0?dx*.17:dx*.62,on?4:2);
    if(on)c.fillRect(x-1,y+5,2,6);
    if(p>=0)text(c,String(1+p),x,y-Math.min(13,dx*.39),clamp(dx*.39,10,14),on?cream:bright?'#ff95c0':'#b7668f');
  }
}

export function mount(host,api) {
  const surface=createSurface(host,{bg:'#000',desynchronized:false,label:'Roses / Rain. Lift a petal to tune its bud. Drag sideways for glass. Raise the left reservoir, paint the score, or bend the leaves and violets.'});
  const {canvas,ctx:c}=surface,gate=createFrameGate(48),fingers=new Map();
  const random=seeded(79),rain=Array.from({length:123},()=>[random(),random(),random(),random()]);
  const drops=[],events=[],levels=new Uint8Array(5),future=new Uint8Array(5);
  const response=Array.from({length:22},()=>({v:0,y:0,energy:0,matrix:new DOMMatrix()}));
  const selected=seats.slice();
  let cursor=-1,serial=0,count=0,pattern=phrase.slice(),tuning=[0,0,0,0,0],bud=2,paintBud=2,part=21,art,g,signature='';
  surface.resize=()=>{
    const box=canvas.getBoundingClientRect(),w=Math.max(1,box.width),h=Math.max(1,box.height);
    const d=renderPixelRatio(w,h,devicePixelRatio,{maxDpr:2.15,maxPixels:2350000});
    if(g&&g.w===w&&g.h===h&&d===surface.dpr)return;
    canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);c.setTransform(d,0,0,d,0,0);
    Object.assign(surface,{width:w,height:h,dpr:d});
    g=rainLayout(w,h);art=null;
  };
  surface.resize();
  function artwork(){
    const v=api.state.appearance,key=[v.typeSize,v.petalColour,v.leafColour].join();
    if(!art||key!==signature){art=makePrint(g,v,surface.dpr);signature=key;}
    return art;
  }
  function onStep(step,when){
    const {sound,bpm}=api.state,interval=Number(sound.pace);
    if(step%interval)return;
    const i=count%16,bar=Math.floor(count++/16)%4,[chord,scale]=harmony[bar];
    const duration=15*interval/bpm,j=pattern[i],at=when+fall;
    if(i%8===0&&sound.undertone){
      for(const [v,d] of chord.entries()){
        if(i&&v===0)continue;
        api.audio.pulse('root-'+(++serial),api.quantize(d+(i&&v===2?2:0)),
          {...sound,roseLayer:1,roseBody:.96,gain:sound.undertone,velocity:.87-v*.11,attack:.29+v*.097,
            release:1.91,pan:(v-1)*.47,cutoff:1600},when+.085*v,duration*6.4);
      }
    }
    events.push({at,i});
    if(j<0||!sound.rainDensity||waterline[i]>sound.rainDensity)return;
    const depth=future[j],tip=depth===3,k=selected[j];
    future[j]=(depth+1)%4;
    const pitch=scale[j]+tuning[j]+Math.round(sound.rainWind*2.5);
    const weight=1-waterline[i],pan=clamp((j-2)*.3+.42*sound.rainWind,-1,1);
    const note=(n,delay,vel,detune)=>{
      const voice=api.audio.pulse('dew-'+(++serial),api.quantize(n),{
        ...sound,velocity:vel,detune,pan:pan*(delay?-.68:1),roseGlass:sound.roseGlass*(.7+.3*weight),
        release:delay?.79:1.56,attack:.004+.01*(1-weight),
      },at+delay,delay?.084:duration*.73);
      if(voice)drops.push({at:at+delay,k,j,wind:sound.rainWind,echo:!!delay,tip,level:future[j]});
    };
    note(pitch,0,.49+.37*weight,-depth*sound.weight);
    if(tip){
      const beat=clamp(duration*.245,.056,.109);
      [1,3,4].forEach((d,v)=>note(pitch-d,beat*(v+1),.64-v*.115,-(2-v)*sound.weight));
    }
  }
  function pick(p){
    const {x,y,s,buds,score,rain,wind,gauge}=g;
    for(const [kind,a] of [['rain',rain],['wind',wind],['step',score]]){
      if(Math.abs(p.y-a.y)<Math.min(21,g.h*.038)&&p.x>=a.x-10&&p.x<=a.x+a.w+10)
        return {kind,i:clamp(Math.floor((p.x-a.x)/a.w*16),0,15)};
    }
    if(Math.abs(p.x-gauge.x)<Math.max(gauge.r*1.6,21)&&p.y>=gauge.y-16&&p.y<=gauge.end+16)return {kind:'gauge'};
    const j=buds.findIndex(b=>Math.abs(p.x-b.x)<Math.max(21,b.r*1.32)&&p.y>b.y-1.95*b.r&&p.y<b.y+b.r*3.14);
    if(j>=0)return {kind:'bud',j,k:selected[j]};
    const {parts}=artwork(),u=(p.x-x)/s,v=(p.y-y)/s;
    c.save(); c.resetTransform();
    for(let k=parts.length-1;k>=0;k--){
      const a=response[k].matrix.inverse().transformPoint({x:u,y:v});
      if(c.isPointInPath(parts[k].shape,a.x,a.y)){
        c.restore(); return {kind:'petal',j:parts[k].bud,k};
      }
    }
    c.restore();
    if(v>560&&Math.min(Math.hypot(u-195,v-684),Math.hypot(u-515,v-678))<113)return {kind:'violet',j:u<343?1:3};
    if(v>580&&u>-190&&u<820)return {kind:'leaf',j:u<343?0:4};
    return {kind:'sky',j:Math.round(p.nx*4)};
  }
  const pitch=q=>harmony[Math.floor(Math.max(count-1,0)/16)%4][1][q.j]+tuning[q.j]+(q.kind==='leaf'?-5:q.kind==='violet'?3:0)+Math.round(api.state.sound.rainWind*2.5);
  function ring(q,first=false){
    const midi=api.quantize(pitch(q)),options={velocity:.84,minGate:.115,pan:(q.j-2)*.28,detune:-levels[q.j]*api.state.sound.weight};
    if(first)api.noteOn(q.id,midi,options);else api.noteUpdate(q.id,midi,options);
    api.setStatus(api.noteName(midi)+' · '+(q.j+1));
    response[q.k].energy=1;response[q.k].v=167;
  }
  function sound(q,key,v){
    q.before[key]??=api.state.sound[key];
    api.setSound({[key]:rounded(v)});
  }
  function move(q,p){
    const dx=p.x-q.x,dy=q.y-p.y,dist=Math.min(g.w,g.h),{gauge,wind,rain,score}=g;
    if(q.kind==='step'){
      const i=clamp(Math.floor((p.x-score.x)/score.w*16),0,15);
      for(let k=Math.min(i,q.i);k<=Math.max(i,q.i);k++){
        if(!q.old.has(k))q.old.set(k,pattern[k]);
        pattern[k]=q.paint;
      }
      q.i=i;return;
    }
    if(q.kind==='gauge')sound(q,'rainDensity',clamp((gauge.end-p.y)/(gauge.end-gauge.y)));
    else if(q.kind==='rain')sound(q,'rainDensity',clamp((p.x-rain.x)/rain.w));
    else if(q.kind==='wind')sound(q,'rainWind',clamp((p.x-wind.x)/wind.w)*1.6-.8);
    else if(q.kind==='leaf'||q.kind==='violet'){
      const leaf=q.kind==='leaf';
      q.look={[leaf?'sway':'bend']:rounded(clamp(q.base+dx*3/dist,0,leaf?1.5:1.6))};
      if(Math.abs(dy)>2)sound(q,leaf?'cutoff':'roseDecay',leaf?clamp(q.tone+dy*40000/dist,800,18000):clamp(q.tone+dy*2.15/dist));
    }else if(q.kind==='sky'){
      const j=Math.round(p.nx*4);
      if(j===q.j)return;
      api.noteOff(q.id);q.j=j;q.k=selected[j];ring(q,true);return;
    }else{
      if(Math.hypot(dx,dy)<5&&!q.edited)return;
      q.edited=true; q.pull=clamp(dy/g.s,-83,83);q.drift=clamp(dx/g.s,-67,67);
      tuning[q.j]=clamp(q.initial+Math.round(dy/Math.max(14,dist*.038)),-7,7);
      if(Math.abs(dx)>4||q.before.roseGlass!=null)sound(q,'roseGlass',clamp(q.tone+2.7*dx/dist));
    }
    ring(q);
  }
  function release(q,cancel){
    if(q.id)(cancel?api.noteCancel:api.noteOff)(q.id);
    if(cancel){
      if(q.old)for(const [i,v] of q.old)pattern[i]=v;
      if(q.edited)tuning[q.j]=q.initial;
      if(q.last!=null)selected[q.j]=q.last;
      if(q.previous)[bud,part,paintBud]=q.previous;
      if(Object.keys(q.before).length)api.setSound(q.before);
    }else{
      if(q.look)api.setAppearance(q.look);
      if(q.kind==='step'||q.edited||q.last!=null)api.save();
    }
    if(q.id)response[q.k].v=cancel?0:135;
  }
  const unbind=bindPointers(canvas,{
    down(p){
      const q=pick(p);
      if([...fingers.values()].some(a=>a.kind==='step'&&q.kind==='step'))return false;
      Object.assign(q,{x:p.x,y:p.y,before:{}});
      fingers.set(p.id,q);
      if(q.kind==='step'){
        q.old=new Map();q.paint=pattern[q.i]===paintBud?-1:paintBud;move(q,p);return;
      }
      q.j??=bud;q.k??=selected[q.j];q.id='rain-finger-'+p.id;
      q.previous=[bud,part,paintBud];
      bud=q.j;part=q.k;
      if(q.kind==='petal'||q.kind==='bud')paintBud=bud;
      if(q.kind==='petal'){q.last=selected[bud];selected[bud]=part;}
      q.initial=tuning[bud];
      const {sound,appearance}=api.state;
      q.tone=q.kind==='leaf'?sound.cutoff:q.kind==='violet'?sound.roseDecay:sound.roseGlass;
      q.base=q.kind==='leaf'?appearance.sway:appearance.bend;
      ring(q,true);
      if(['rain','gauge','wind'].includes(q.kind))move(q,p);
    },
    move(p){const q=fingers.get(p.id);if(q)move(q,p);},
    up(p){const q=fingers.get(p.id);if(q)release(q,false);fingers.delete(p.id);},
    cancel(p){const q=fingers.get(p.id);if(q)release(q,true);fingers.delete(p.id);},
  });
  function clear(){
    future.fill(0);levels.fill(0);count=0;cursor=-1;drops.length=events.length=0;
  }
  function cancel(){
    for(const q of fingers.values())release(q,true);
    fingers.clear();clear();
    for(const a of response)a.y=a.v=a.energy=0;
    api.setStatus('');
  }
  let last=0;
  function frame(t){
    if(!gate.due(t*1000)&&!fingers.size)return;
    const dt=clamp(t-last,.001,.05);last=t;
    const {parts,stem,rect}=artwork(),now=api.audio.now,{sound,appearance}=api.state;
    const {w,h,s,x,y,buds}=g,still=api.reducedMotion,look={...appearance};
    for(const q of fingers.values())Object.assign(look,q.look);
    const time=still?0:t,wind=sound.rainWind;
    while(events[0]?.at<=now)cursor=events.shift().i;
    for(let i=drops.length-1;i>=0;i--){
      const d=drops[i],age=now-d.at;
      if(age>.98){drops.splice(i,1);continue;}
      if(age>=0&&!d.landed){
        d.landed=true;
        if(!d.echo){levels[d.j]=d.level;part=d.k;bud=d.j;}
        const a=response[d.k];
        a.v+=d.echo?105:d.tip?475:219;
        a.energy=d.echo?.74:1;
      }
    }
    c.fillStyle='#000';c.fillRect(0,0,w,h);
    c.save();
    for(const [u,v,r,speed] of rain){
      if(r>sound.rainDensity)continue;
      const yy=((v+time*(.17+.29*speed))%1)*h,xx=w*((u+1+wind*.19*yy/h)%1);
      if(xx<.33*w&&yy<h*.16)continue;
      const len=(.022+.071*speed)*h;
      c.globalAlpha=.54+.44*speed;
      stroke(c,'M'+xx+' '+yy+' l'+wind*len*.23+' '+len,water,1+.78*speed,[3+speed*4,3]);
      c.fillStyle=water;c.fillRect(xx+wind*len*.23,yy+len,1.6,2.6);
    }
    c.restore();
    let light=bud,held=null;
    for(const q of fingers.values())if(q.id){held=q;light=q.j;}
    const falling=drops.find(d=>!d.echo&&!d.landed&&d.at-now<=fall);
    if(falling&&!held)light=falling.j;
    roots(c,g,look.leafColour,time*look.sway,light);
    c.save(); c.translate(x,y);c.scale(s,s);c.drawImage(stem,...rect);
    for(const [k,p] of parts.entries()){
      const a=response[k],level=selected[p.bud]===k?levels[p.bud]:0;
      const touch=[...fingers.values()].find(q=>q.k===k);
      const target=level*6.4-tuning[p.bud]*3.35;
      a.v+=(target-a.y)*158*dt;a.v*=Math.exp(-9*dt);a.y+=a.v*dt;
      a.energy*=Math.exp(-dt*3.46);
      const energy=touch?1:a.energy;
      const wave=still?0:look.sway*(Math.sin(time*1.33+k*.37)+.43*Math.sin(time*2.9+k));
      const flex=(still?0:a.y)*look.bend;
      const dx=wave*3.8+wind*4+(touch?.drift||0);
      const dy=wave*2.8+flex-(touch?.pull||0);
      const squeeze=clamp(1-Math.max(flex,0)*.0058+energy*.032,.7,1.12);
      const tilt=(wave*.64+dy*.039)*Math.sign(p.x-385);
      const matrix=new DOMMatrix().translate(p.x+dx,p.y+dy).rotate(tilt).scale(1+energy*.031,squeeze).translate(-p.x,-p.y);
      a.matrix=matrix;a.x=p.x+dx;a.tip=p.y+dy;
      c.save();c.transform(matrix.a,matrix.b,matrix.c,matrix.d,matrix.e,matrix.f);
      c.drawImage(p.petal,...p.rect);
      const lit=Math.max(energy,level*.13,k===part?1:0);
      if(lit>.02){
        c.globalAlpha=lit;
        if(lit>.57){c.shadowColor='#ffb3e9';c.shadowBlur=look.halo*16;}
        c.drawImage(p.wet,...p.rect);
      }
      c.restore();
    }
    for(const [j,k] of selected.entries()){
      const a=response[k],n=Math.max(levels[j],k===part?2:0);
      for(let i=0;i<n;i++){
        const u=a.x+(i-1)*38+20,v=a.tip+(k===21?21:8)+8*Math.sin(time*2+i);
        const reach=13+10*Math.sin(time*3+j+i*2)+i*9;
        stroke(c,'M'+u+' '+v+' v'+reach,'#ffd5f9',2.5,[3,2]);bead(c,u,v+reach+9,5+i*2,'#ffe6ff');
      }
    }
    c.restore();
    if(!still)for(const d of drops){
      const age=now-d.at;
      if(age<-fall||age>.74||d.echo&&age<0)continue;
      const a=response[d.k],u=x+s*a.x,v=y+s*a.tip,b=buds[d.j];
      if(age<0){
        const f=clamp(1+age/fall),arc=4*f*(1-f),start=b.y-1.5*b.r;
        const xx=lerp(b.x,u,f)+arc*d.wind*w*.09,yy=lerp(start,v,f)-Math.min(start,v,h*.29)*arc;
        c.save();c.shadowColor=water;c.shadowBlur=7;bead(c,xx,yy,clamp(s*8,3,9),water);c.restore();
        for(let i=1;i<8;i++){
          const q=clamp(f-i*.015),z=4*q*(1-q);
          c.fillStyle=water;c.fillRect(lerp(b.x,u,q)+z*d.wind*w*.09,lerp(start,v,q)-Math.min(start,v,h*.29)*z,2,2);
        }
      }else{
        const size=clamp(s*14,8,14);
        c.save();c.globalAlpha=clamp(1-age*1.41);
        for(let i=0;i<7;i++){
          const dx=(i-3)*age*69,dy=age*(455*age-(i*31%113)-61);
          text(c,labels[i],u+dx,v+dy,size,i%2?water:cream);
        }
        if(d.tip)bead(c,u+age*(41+d.wind*95),v+age*age*h,clamp(9*s,4,9),water);
        c.restore();
      }
    }
    apparatus(c,g,sound,pattern,levels,cursor,light,time,art,look,tuning);
    for(const q of fingers.values())if(q.edited){
      const a=response[q.k],u=clamp(x+s*a.x,40,w-40),v=clamp(y+s*a.tip-40,22,h-24);
      c.save();c.shadowColor='#000';c.shadowBlur=5;
      text(c,api.noteName(api.quantize(pitch(q))),u,v,22,cream);c.restore();
    }
  }
  return {
    frame,onStep,cancel,setPlaying:clear,resize:surface.resize,
    getData:()=>({pattern:pattern.slice(),tuning:tuning.slice(),seats:selected.slice()}),
    setData(data){
      if(data?.pattern?.length===16&&Array.isArray(data.pattern))pattern=data.pattern.map(v=>Math.round(clamp(v,-1,4)));
      if(data?.tuning?.length===5&&Array.isArray(data.tuning))tuning=data.tuning.map(v=>Math.round(clamp(v,-7,7)));
      if(Array.isArray(data?.seats))for(let i=0;i<5;i++){
        const k=data.seats[i];
        if(Number.isInteger(k)&&artwork().parts[k]?.bud===i)selected[i]=k;
      }
    },
    destroy(){cancel();unbind();art=null;surface.destroy();}
  };
}
