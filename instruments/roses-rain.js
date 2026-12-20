import {bindPointers,clamp,createSurface,seeded,TAU} from './kit.js';
import {definition as roses,rainScore,RAIN_FALL,rosePetalDegree} from './roses.js';
import {renderPixelRatio,createFrameGate} from '../render-performance.js';

// A separate edition. Use the original glass instrument and rain phrase but
// give this print its own defaults, score, control definitions and storage ID.
export const definition={
  id:'roses-rain',name:'Roses / Rain',layoutMode:'single',commonSoundControls:false,keyboardNotes:true,
  theme:{bg:'#030304',fg:'#fff2d1',accent:'#ff4c98',muted:'#aaab98'},
  defaultSound:{...roses.defaultSound,roseGlass:.84,roseBody:.36,roseDecay:.51,bedLevel:.18,rainDensity:.75,rainWind:0},
  soundControls:roses.soundControls.filter(c=>c.key!=='growthVoice').map(c=>({...c})),
  defaultAppearance:{petalColour:'#ff087e',leafColour:'#b2e23d',typeSize:1},
  appearanceControls:[
    {key:'petalColour',label:'Petal ink',kind:'color',section:'Print',description:'Ink used for the buds and rose.'},
    {key:'leafColour',label:'Root ink',kind:'color',section:'Print',description:'Ink used for stems, leaves and roots.'},
    {key:'typeSize',label:'Type size',min:.8,max:1.5,step:.05,section:'Print',description:'Size of the individual characters in the print.'}
  ]
};
const PAPER='#ffeed1',WATER='#62f1fc',PATTERN=[2,1,0,2,3,4,1,2,4,2,0,1,2,4,3,0];
const SPILL=4;

export function rainLayout(w,h) {
  const tall=w/h<1.12;
  const radius=tall?Math.min(w*.434,h*.252):Math.min(w*.22,h*.438);
  const bloom={x:w*(tall?.5:.743),y:h*(tall?.29:.365),r:radius};
  const buds=Array.from({length:5},(_,i)=>({
    x:w*(tall?.22+i*.17:.12+i*.076),y:h*(tall?.681:.456),r:Math.min(w*(tall?.061:.028),h*.053)
  }));
  const gauge={x:w*(tall?.077:.045),top:h*(tall?.574:.195),bottom:h*(tall?.79:.739)};
  const wind={x:w*(tall?.23:.745),y:h*(tall?.952:.926),width:w*(tall?.7:.215)};
  const steps=Array.from({length:16},(_,i)=>({
    x:w*(tall?.076+i*.0566:.046+i*.039),y:h*(tall?.861:.926)
  }));
  return {w,h,tall,bloom,buds,gauge,wind,steps};
}

// Collected water lowers and darkens each successive impact. The fourth tips
// the cup into a three-note descending run on the same sample clock.
export function collectRain(fill,flower,degree) {
  const depth=fill[flower];
  fill[flower]=(depth+1)%SPILL;
  const notes=[{degree,detune:-depth*29,offset:0}];
  if(depth===SPILL-1)for(let i=1;i<=3;i++)notes.push({degree:degree-i,detune:0,offset:i*.083});
  return notes;
}

function paper(w,h) {
  const canvas=document.createElement('canvas');
  canvas.width=w;canvas.height=h;
  return canvas;
}
function lettering(c,text,x,y,size,colour=PAPER,align='center'){
  c.fillStyle=colour;c.font=size+'px Georgia,serif';c.textAlign=align;c.textBaseline='middle';c.fillText(text,x,y);
}

// Print the silhouettes through a reusable stencil. Only this small repeating
// tile needs fillText for the hundreds of rows of individual marks.
function stencil(c,spacing,screenScale) {
  const side=Math.round(spacing*32),tile=paper(side,Math.round(side*1.37)),ink=tile.getContext('2d');
  const marks='/:+r{?%l|!;}/(s<*~,^rcf//i)',rnd=seeded(13);
  ink.fillStyle='#fff';ink.textBaseline='middle';ink.textAlign='center';
  ink.font='bold '+side/23+'px monospace';
  for(let j=0;j<32;j++)for(let i=0;i<32;i++){
    const n=(i*.19+Math.sin(j*.27)*1.9+rnd()*.83)*3;
    ink.globalAlpha=.85+.15*rnd();
    ink.fillText(marks[Math.floor(Math.abs(n))%marks.length],(i+.5)*side/32,(j+.55)*tile.height/32);
  }
  // Give small glyphs a hard, inked centre even on 1× screens.
  ink.globalAlpha=1;ink.globalCompositeOperation='lighter';
  ink.drawImage(tile,0,0);ink.drawImage(tile,0,0);
  const pattern=c.createPattern(tile,'repeat');
  pattern.setTransform(new DOMMatrix().scale(1/screenScale));
  return pattern;
}

// Local petal coordinates put the curled upper lip at y=-1. The outer
// silhouette and its folded edge are different cuts of the same print.
const petals=[
  'M-.05 -.12 C-.34 -.16 -.57 -.53 -.56 -.78 C-.54 -.98 -.29 -1.06 -.03 -1 C.22 -.94 .48 -1.14 .59 -.88 Q.71 -.53 .22 -.18 Z',
  'M0 -.12 Q-.59 -.29 -.66 -.77 C-.57 -.98 -.27 -.94 -.13 -1.02 C.16 -1.14 .32 -.96 .56 -.89 Q.62 -.44 .26 -.18 Z',
  'M0 -.15 C-.3 -.24 -.47 -.67 -.55 -.86 Q-.42 -1.15 -.07 -.99 C.28 -.84 .53 -1 .61 -.83 Q.64 -.37 0 -.15'
];
function printPlate(s,g,v) {
  const {w,h,bloom:b,buds,tall}=g,plate=paper(s.canvas.width,s.canvas.height),c=plate.getContext('2d');
  const d=s.dpr,rnd=seeded(27),green=v.leafColour,pink=v.petalColour,parts=[];
  c.scale(d,d);
  const tile=stencil(c,Math.max(3.6,b.r/49)*v.typeSize*d,d);
  const stroke=(path,width,ink)=>{
    c.strokeStyle=ink;c.lineWidth=width;c.stroke(new Path2D(path));
  };
  const rootX=tall?w*.5:w*.303,rootY=tall?h*.565:h*.716;
  const x=b.x-b.r*.18,y=b.y+b.r*.28;
  stroke(`M${rootX} ${rootY} C${b.x-b.r} ${rootY} ${x} ${y+b.r*.7} ${x} ${y}`,b.r*.053,green);
  // Five thin branching roots carry the melody to the bloom.
  for(const [i,bud] of buds.entries()){
    const by=bud.y+(tall?-1:1)*bud.r*(tall?1.62:2.96);
    const bend=rootY+(tall?-1:1)*(i-2)*bud.r*.19;
    stroke(`M${bud.x} ${by} C${bud.x} ${bend} ${bud.x} ${bend} ${rootX} ${bend} Q${rootX+bud.r} ${bend} ${rootX} ${rootY}`,Math.max(2.3,b.r*.014),green);
  }
  for(let i=0;i<13;i++){
    const length=b.r*(.18+rnd()*.7),sign=rnd()<.5?-1:1;
    c.save();c.translate(rootX,rootY);c.rotate((tall?-1:1)*rnd()*.5*sign);c.scale(sign*length,length);
    stroke('M0 0 Q.26 -.07 .44 .025 T.87 .038 L1 0',.016,green);
    stroke('M.44 .025 Q.58 .16 .8 .15 M.67 .12 L.81 .27 M.86 .035 L.94 -.067',.01,green);
    c.restore();
  }
  function leaf(x,y,r,a){
    c.save();c.translate(x,y);c.rotate(a);c.scale(r,r);
    c.fillStyle=green;c.globalAlpha=.69;
    c.fill(new Path2D('M0 0 Q.2 -.4 .64 -.18 L1 0 Q.63 .34 .25 .21 Q.05 .15 0 0'));
    c.globalAlpha=1;stroke('M0 0 Q.5 .1 1 0',.026,PAPER);
    for(let i=1;i<=7;i++){
      const t=i/10,reach=Math.sin(t*Math.PI)*.22;
      stroke(`M${t+.13} ${reach} L${t} .035 L${t+.16} ${-reach}`,.023,'#132301');
    }
    c.restore();
  }
  const branchY=b.y+b.r*.82;
  leaf(b.x-b.r*.21,branchY,b.r*.84,2.76);
  leaf(b.x+b.r*.41,branchY,b.r*.59,.48);
  c.save();c.translate(b.x,b.y);c.scale(b.r,b.r);
  stroke('M-.38 .67 C-1.46 .14 -1.21 -.58 -.61 -.81',.033,green);
  stroke('M-.74 .06 C-.98 .18 -.92 .65 -1.24 .72 M.07 .5 Q.16 .82 .68 .76',.024,green);
  c.fillStyle=pink;c.fill(new Path2D('M-1.09 -.31 l-.135 -.14 .113 .025 Z M-1.014 .01 l-.15 .08 .1 -.14 Z M-.89 -.68 l-.07 -.13 .115 .105 Z'));
  c.restore();
  // Five-petalled satellites under the main rose.
  for(const [dx,dy,scale] of [[-.52,.854,.21],[.34,.918,.254],[.87,.697,.145]]) {
    c.save();c.translate(b.x+b.r*dx,b.y+b.r*dy);c.scale(b.r*scale,b.r*scale);c.rotate(dx*2);
    for(let n=0;n<5;n++){
      c.rotate(TAU/5);
      const grad=c.createLinearGradient(0,0,0,-1);
      grad.addColorStop(0,'#200529');grad.addColorStop(.75,'#dd4bd6');grad.addColorStop(1,'#ff97e2');
      c.fillStyle=grad;c.fill(new Path2D('M0 0 Q-.86 -.84 -.28 -1 Q0 -1.1 .42 -.93 Q.85 -.48 0 0'));
      stroke('M0 0 L.09 -.34 M0 0 L-.11 -.26',.05,PAPER);
    }
    c.restore();
  }
  c.save();c.translate(b.x,b.y);c.scale(b.r,b.r*.78);c.rotate(-.26);
  for(let row=0;row<7;row++){
    const count=row===0?7:row<3?6:5;
    for(let i=0;i<count;i++){
      const angle=i*TAU/count+row*.79+(rnd()-.5)*.28;
      const size=(1-row*.15)*(.9+rnd()*.14);
      c.save();c.translate(0,-.039*row);c.rotate(angle);c.scale(size*(count===7?.97:1.29),size);c.transform(1,0,-.23,1,0,0);
      const petal=new Path2D(petals[(i+row)%3]),shape=new Path2D();
      const matrix=new DOMMatrix().scale(1/d).multiply(c.getTransform());
      shape.addPath(petal,matrix);
      const tip=matrix.transformPoint({x:0,y:-.94}),lip=new Path2D();
      lip.addPath(new Path2D('M-.5 -.76 Q-.38 -1.11 -.06 -.989 Q.24 -.94 .56 -.87 C.42 -.72 .02 -.64 -.5 -.76'),matrix);
      parts.push({shape,lip,x:tip.x,y:tip.y,flower:(i+row)%5,row});
      const shade=c.createLinearGradient(-.09,-.24,.14,-1.08);
      shade.addColorStop(0,'#080008');shade.addColorStop(.59,'#5e0022');
      shade.addColorStop(.85,pink);shade.addColorStop(.992,'#ff65af');shade.addColorStop(1,pink);
      c.fillStyle=shade;c.fill(petal);
      c.strokeStyle='#23000e';c.lineWidth=.036;c.stroke(petal);
      c.clip(petal);
      stroke('M-.6 -.97 C-.19 -.72 .31 -1.17 .64 -.77',.058,'#ff58a7');
      stroke('M-.56 -.83 C-.28 -.7 .24 -.95 .61 -.73',.018,'#930027');
      c.restore();
    }
  }
  c.restore();
  for(const {x,y,r} of buds){
    c.save();c.translate(x,y);c.scale(r,r);
    stroke('M0 1.95 L0 .92 Q-.9 1.1 -1.13 .28 M0 1 Q1.13 1.03 1.06 .41',.17,green);
    const shade=c.createLinearGradient(0,1,0,-1.4);
    shade.addColorStop(0,'#770033');shade.addColorStop(.62,pink);shade.addColorStop(1,'#fc80bd');
    c.fillStyle=shade;c.fill(new Path2D('M0 1 C-1.8 .85 -.9 -1.29 .21 -1.55 C.84 -1.17 1.69 .83 0 1'));
    stroke('M-.52 .81 Q-.98 -.37 .61 -.94 M.3 .83 Q.9 -.22 .1 -.6 M-.4 .68 Q-.5 -.05 .33 -.57',.12,'#300019');
    c.restore();
  }
  c.globalCompositeOperation='destination-in';c.fillStyle=tile;c.fillRect(0,0,w,h);
  c.globalCompositeOperation='source-over';
  lettering(c,'R O S E S',w*.031,Math.min(w*.059,h*.064),clamp(b.r*.126,16,40),PAPER,'left');
  const white=paper(plate.width,plate.height),wc=white.getContext('2d');
  wc.drawImage(plate,0,0);wc.globalCompositeOperation='source-in';wc.fillStyle='#fff6e3';wc.fillRect(0,0,white.width,white.height);
  return {plate,white,parts};
}

function drawControls(c,g,sound,pattern,fill,seed,active) {
  const {w,buds,gauge,wind,steps}=g;
  const labelSize=clamp(buds[0].r*.79,12,26),gap=steps[1].x-steps[0].x;
  c.save();c.strokeStyle=PAPER;c.setLineDash([4,3]);c.lineWidth=1;
  const x=gauge.x,y=gauge.bottom-sound.rainDensity*(gauge.bottom-gauge.top),r=clamp(w*.014,8,18);
  c.strokeRect(x-r,gauge.top,2*r,gauge.bottom-gauge.top);c.fillStyle=WATER;
  for(let i=gauge.top+6;i<gauge.bottom-2;i+=7)c.fillRect(x-r*.75,i,i>y?r*1.5:r*.42,1.55);
  c.setLineDash([]);c.fillStyle=PAPER;c.beginPath();c.moveTo(x,y-r);
  c.bezierCurveTo(x-r*2.1,y+r,x+r*2.1,y+r,x,y-r);c.fill();
  lettering(c,'Rain',x,gauge.bottom+labelSize,labelSize*.86);
  for(const [i,b] of buds.entries()){
    lettering(c,String(i+1),b.x,b.y+b.r*2.42,labelSize,i===active?WATER:PAPER);
    c.fillStyle=WATER;
    for(let j=0;j<fill[i];j++)c.fillRect(b.x+(j-(fill[i]-1)*.5)*5-1.4,b.y-b.r*1.91,3,3);
  }
  for(const [i,p] of steps.entries()){
    c.fillStyle=i===seed?PAPER:pattern[i]<0?'#746170':'#ff459c';
    c.fillRect(p.x-gap*.27,p.y-1,gap*.54,pattern[i]<0?1:3);
    if(i===seed)c.fillRect(p.x-1,p.y+3,2,8);
    if(pattern[i]>=0)lettering(c,String(pattern[i]+1),p.x,p.y-11,clamp(gap*.34,10,14),i===seed?PAPER:'#f8a4ca');
  }
  lettering(c,'Wind',wind.x-13,wind.y,labelSize*.82,PAPER,'right');
  c.setLineDash([6,3]);c.strokeStyle=WATER;c.lineWidth=2;c.beginPath();c.moveTo(wind.x,wind.y);
  c.lineTo(wind.x+wind.width,wind.y);c.stroke();
  c.fillStyle=PAPER;c.fillRect(wind.x+wind.width*(.5+sound.rainWind/1.6)-1.5,wind.y-9,3,18);
  c.restore();
}

export function mount(host,api) {
  const s=createSurface(host,{bg:'#000',desynchronized:false,label:'Roses / Rain. Play the rose or five buds. Raise the water at left, drag Wind, and tap beats to mute or plant the last bud.'});
  const {canvas,ctx:c}=s,gate=createFrameGate(30),contacts=new Map();
  const fill=new Uint8Array(5),shown=new Uint8Array(5);
  const trails=[],beats=[],random=seeded(35);
  const drizzle=Array.from({length:46},()=>[random(),random(),random()]);
  let g,print,cursor=0,serial=0,seed=-1,selected=2,pattern=PATTERN.slice();
  function clearPrint(){
    if(print){print.white.width=print.plate.width=1;print=null;}
  }
  s.resize=()=>{
    const rect=canvas.getBoundingClientRect(),w=Math.max(1,rect.width),h=Math.max(1,rect.height);
    const d=renderPixelRatio(w,h,window.devicePixelRatio,{maxDpr:1.75,maxPixels:900000});
    if(g&&w===s.width&&h===s.height&&d===s.dpr)return;
    Object.assign(s,{width:w,height:h,dpr:d});
    canvas.width=Math.max(1,Math.round(w*d));canvas.height=Math.max(1,Math.round(h*d));
    c.setTransform(d,0,0,d,0,0);
    g=rainLayout(w,h);clearPrint();
  };
  s.resize();
  function artwork(){
    return print??=printPlate(s,g,{...definition.defaultAppearance,...api.state.appearance});
  }
  function hit(p){
    const {buds,steps,gauge,wind}=g;
    const i=steps.findIndex(q=>Math.abs(q.x-p.x)<=(steps[1].x-steps[0].x)/2);
    if(i>=0&&Math.abs(p.y-steps[i].y+4)<19)return {kind:'step',i};
    if(Math.abs(p.x-gauge.x)<Math.max(g.w*.026,22)&&p.y>gauge.top-14&&p.y<gauge.bottom+14)return {kind:'rain'};
    if(Math.abs(p.y-wind.y)<19&&p.x>=wind.x-13&&p.x<=wind.x+wind.width+13)return {kind:'wind'};
    const bud=buds.findIndex(b=>Math.abs(p.x-b.x)<Math.max(22,b.r*1.21)&&Math.abs(p.y-b.y)<b.r*2.9);
    if(bud>=0)return {kind:'note',flower:bud,part:artwork().parts.findIndex(a=>a.flower===bud)};
    const {parts}=artwork();
    for(let i=parts.length-1;i>=0;i--)if(c.isPointInPath(parts[i].shape,p.x*s.dpr,p.y*s.dpr))return {kind:'note',flower:parts[i].flower,part:i};
    const flower=Math.round(clamp(p.x/g.w)*4);
    return {kind:'note',flower,part:flower,leaf:true};
  }
  function schedule(step,when){
    const {bpm,sound}=api.state,pace=Number(sound.scanRate),beat=60/bpm;
    if(step%pace)return;
    const n=cursor++,i=n%16,flower=pattern[i],at=when+RAIN_FALL;
    const notes=rainScore(n,flower,sound);
    beats.push({i,at,flower,filled:notes.length?(fill[flower]+1)%SPILL:null});
    for(const [pair,{petal,...strike}] of notes.entries()){
      const degree=rosePetalDegree(petal,flower)-3;
      const run=pair?[{degree,offset:0,detune:0}]:collectRain(fill,flower,degree);
      for(const note of run){
        const spill=note.offset>0;
        const options={...sound,...strike,detune:note.detune,velocity:strike.velocity*(spill?.58:1)};
        const voice=api.audio.pulse('rain-'+(++serial),api.quantize(note.degree),options,at+note.offset,spill?.076:beat*.25*pace*sound.gate);
        if(voice)trails.push({flower,part:pair?7+(flower+4)%5:flower,at:at+note.offset,wind:sound.rainWind,spill});
      }
    }
    if(!step&&sound.bedLevel>0){
      const chord=[[0,4,6],[-2,2,5],[-4,0,4]][Math.floor(n/16)%3];
      for(const degree of chord)api.audio.pulse('rain-bed-'+degree,api.quantize(degree),{...sound,roseLayer:1,roseBody:.9,attack:.65,release:1.4,gain:sound.bedLevel,velocity:.75},when,beat*3.5);
    }
    if(trails.length>48)trails.splice(0,trails.length-48);
    if(beats.length>16)beats.shift();
  }
  function play(q,p){
    if(q.kind==='step'){
      pattern[q.i]=pattern[q.i]<0?selected:-1;
      return;
    }
    if(q.kind==='rain'||q.kind==='wind'){
      q.previous={rainDensity:api.state.sound.rainDensity,rainWind:api.state.sound.rainWind};
      adjust(q,p);
    }
    const flower=q.flower??selected;
    q.flower=flower;selected=flower;
    q.part??=flower;
    q.id='rain-finger-'+p.id;
    const midi=api.quantize(q.leaf?flower:4+2*flower+(artwork().parts[q.part].row%3));
    api.noteOn(q.id,midi,{velocity:.79,pan:(flower-2)*.22,minGate:.075,detune:-shown[flower]*29});
    api.setStatus(api.noteName(midi)+' · Bud '+(flower+1));
  }
  function adjust(q,p){
    if(q.kind==='rain')api.setSound({rainDensity:clamp((g.gauge.bottom-p.y)/(g.gauge.bottom-g.gauge.top))});
    else api.setSound({rainWind:1.6*clamp((p.x-g.wind.x)/g.wind.width)-.8});
  }
  function release(q,cancel){
    if(q.id)(cancel?api.noteCancel:api.noteOff)(q.id);
    if(cancel&&q.previous)api.setSound(q.previous);
    if(cancel&&q.kind==='step')pattern[q.i]=q.old;
  }
  const unbind=bindPointers(canvas,{
    down(p){
      const q=hit(p);
      if(q.kind==='step')q.old=pattern[q.i];
      contacts.set(p.id,q);play(q,p);
    },
    move(p){
      const q=contacts.get(p.id);if(!q||q.kind==='step')return;
      if(q.kind!=='note'){
        adjust(q,p);
        api.noteUpdate(q.id,api.quantize(4+2*q.flower+Math.round(api.state.sound.rainWind)),{velocity:.31+.5*api.state.sound.rainDensity,pan:api.state.sound.rainWind});
        return;
      }
      const next=hit(p);
      if(next.kind==='note'&&(q.part!==next.part||q.leaf!==next.leaf)){
        release(q,false);contacts.set(p.id,next);play(next,p);
      }
    },
    up(p){
      const q=contacts.get(p.id);if(!q)return;
      release(q,false);contacts.delete(p.id);if(q.kind==='step')api.save();
      else {
        if(trails.length>=48)trails.shift();
        trails.push({at:api.audio.now,part:q.part,flower:q.flower,live:true});
      }
    },
    cancel(p){const q=contacts.get(p.id);if(q)release(q,true);contacts.delete(p.id);}
  });
  function clearSequence(){
    cursor=0;beats.length=trails.length=0;fill.fill(0);shown.fill(0);seed=-1;
  }
  function cancel(){for(const q of contacts.values())release(q,true);contacts.clear();clearSequence();}
  function frame(t){
    if(!gate.due(t*1000)&&!contacts.size)return;
    const {plate,white,parts}=artwork(),{w,h,buds}=g,now=api.audio.now,{sound}=api.state;
    const still=api.reducedMotion;
    while(beats.length&&beats[0].at<=now){
      const beat=beats.shift();seed=beat.i;
      if(beat.filled!==null)shown[beat.flower]=beat.filled;
    }
    c.fillStyle='#000';c.fillRect(0,0,w,h);
    c.save();c.strokeStyle=WATER;c.lineWidth=1;c.setLineDash([3,4]);
    c.beginPath();
    for(const [x,y,r] of drizzle){
      if(r>sound.rainDensity)continue;
      const yy=h*((y+(still?0:t)*(.15+.21*r))%1),xx=w*((x+.08*sound.rainWind*yy/h+1)%1);
      c.moveTo(xx,yy);c.lineTo(xx+sound.rainWind*5,yy+h*(.024+.08*r));
    }
    c.globalAlpha=.56;c.stroke();c.restore();
    c.drawImage(plate,0,0,w,h);
    let active=-1;
    function flash(p,alpha){
      const b=buds[p.flower];
      c.save();c.globalAlpha=Math.min(1,alpha*1.34);
      const clip=new Path2D(parts[p.part].lip);
      clip.rect(b.x-b.r*1.25,b.y-b.r*1.75,b.r*2.5,b.r*2.85);
      c.clip(clip);c.drawImage(white,0,0,w,h);c.restore();
      active=p.flower;
    }
    for(let j=trails.length-1;j>=0;j--){
      const q=trails[j],age=now-q.at,part=parts[q.part];
      if(age>.44){trails.splice(j,1);continue;}
      if(age>=0)flash(q,clamp(1-age/.44));
      if(!still&&age>=-RAIN_FALL&&age<.35&&!q.live){
        const y=age<0?part.y*(1+age/RAIN_FALL)**2:part.y+h*age*age*1.9;
        const x=part.x+(q.wind||0)*(y-part.y)*.27;
        const behind=age<0&&parts.some((other,i)=>i>q.part&&c.isPointInPath(other.shape,x*s.dpr,y*s.dpr));
        if(!behind&&(!q.spill||age>0)){
          c.fillStyle=age<0?WATER:PAPER;c.beginPath();c.ellipse(x,y,2.4,4,0,0,TAU);c.fill();
          c.fillRect(x-.65,y-14,1.3,8);
        }
      }
    }
    for(const q of contacts.values())if(q.id)flash(q,1);
    drawControls(c,g,sound,pattern,shown,seed,active);
  }
  return {
    frame,onStep:schedule,cancel,resize:s.resize,
    setPlaying(){clearSequence();},
    update(key,kind){if(kind==='appearance')clearPrint();},
    getData:()=>({pattern:pattern.slice()}),
    setData(data){if(Array.isArray(data?.pattern)&&data.pattern.length===16)pattern=data.pattern.map(n=>Math.round(clamp(n,-1,4)));},
    destroy(){cancel();unbind();clearPrint();s.destroy();}
  };
}
