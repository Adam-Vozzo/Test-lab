import {splitLayout} from '../instrument-layout.js';
import {createOvergrowth} from './roses-overgrowth.js';
import {clamp,rgba} from './kit.js';
import {createGlyphField} from './roses-ascii.js';
const TAU=Math.PI*2;

// Alternating heights keep the sixteen editable seeds in one continuous
// runner, while separating adjacent fingers on a small screen.
export function organLayout(w,h){
 const u=Math.min(w,h),compact=u<470;
 const geom={w,h,compact,mix:{x:w*.5,y:h*.377,r:u*.244},
  rain:{x:w*.15,y:h*.14,r:u*.065},echo:{x:w*.85,y:h*.14,r:u*.07},
  filter:{x:w*.15,y:h*.54,r:u*.062},decay:{x:w*.85,y:h*.54,r:u*.056},
  regrow:{x:w*.923,y:h*.84,r:Math.max(12,u*.036)}};
 for(let i=0;i<5;i++){
  const a=(i/5)*TAU-Math.PI/2;
  geom['flower'+i]={x:geom.mix.x+Math.cos(a)*geom.mix.r*.85,y:geom.mix.y+Math.sin(a)*geom.mix.r*.78,r:Math.max(14,u*.042)};
 }
 const stepX=w*.746/15,stepY=Math.min(h*.109,56);
 for(let i=0;i<16;i++){
  const x=w*.081+i*stepX,y=h*.829+(i%2?1:-1)*stepY/2;
  geom['step'+i]={x,y,r:Math.min(stepX*.65,Math.max(11,u*.026)),
   touch:Math.min(stepX-1,Math.hypot(stepX,stepY)/2-1,25)};
 }
 for(const p of Object.values(geom)){
  if(!p?.r)continue;
  p.touch=Math.max(1,Math.min(p.touch??(p===geom.mix?p.r*.56:Math.max(21,p.r*1.25)),p.x,p.y,w-p.x,h-p.y));
 }
 return geom;
}

// A single branching instrument: gestures deform the objects carrying the sound.
export function createRoseGarden(host,api,play,regrow){
 const root=document.createElement('div');root.className='rose-garden';
 root.innerHTML=`<style>
 .rose-garden{position:absolute;inset:0;isolation:isolate;color:#c2e2cb;font:10px monospace}
 .rg-flower,.rg-console{position:absolute;min-width:0;min-height:0;overflow:visible}
 .rg-flower{background:radial-gradient(ellipse at 55% 38%,#2c092733,transparent 65%)}
 .rg-growth{position:absolute;inset:0;pointer-events:none;z-index:3}
 .rg-organ{position:absolute;inset:0;pointer-events:none}
 .rg-touch{position:absolute;appearance:none!important;-webkit-appearance:none!important;background:transparent!important;border:0!important;padding:0!important;box-shadow:none!important;outline:none;touch-action:none;border-radius:50%;cursor:crosshair;color:transparent}
 .rg-touch:focus-visible{outline:1px dotted #afffe1;outline-offset:4px}
 </style><div class="rg-flower"></div><section class="rg-console" aria-label="Living rose instrument"><canvas class="rg-organ" aria-hidden="true"></canvas></section><canvas class="rg-growth" aria-hidden="true"></canvas>`;
 host.append(root);
 const flower=root.querySelector('.rg-flower'),panel=root.querySelector('.rg-console'),canvas=root.querySelector('.rg-organ'),c=canvas.getContext('2d'),growth=root.querySelector('.rg-growth'),ecology=createOvergrowth(growth,api),abort=new AbortController(),opts={signal:abort.signal},controls=[],contacts=new Map(),timers=new Set(),events=[];
 let pattern=[0,2,1,4,3,1,0,2,4,3,1,3,4,2,1,0],selected=0,current=-1,struck=false,layout=null,geom=null,time=0,active='',serial=0,lastSound=0,pixelScale=1;const glyphs=createGlyphField();
 const colours=['#ff8298','#ffb478','#f378d2','#be93ff','#ff6187'];
 function audition(index,kind='touch'){
  const id='roses-organ-'+kind+'-'+(++serial);play(index,id,true);
  const timer=setTimeout(()=>{play(index,id,false,kind==='root-gliss');timers.delete(timer);},180);
  timers.add(timer);return id;
 }
 function read(key){return api.state.sound[key];}
 function point(e){const b=panel.getBoundingClientRect();return{x:e.clientX-b.x,y:e.clientY-b.y};}
 function change(q,p,first=false){
  const dx=(p.x-q.start.x)/Math.max(80,geom.w*.28),dy=(q.start.y-p.y)/Math.max(70,geom.h*.23),s=q.sound,k=q.control.key;
  if(k==='mix'){const g=geom.mix;api.setSound({roseGlass:clamp((p.x-g.x)/g.r*.5+.5),roseBody:clamp((g.y-p.y)/g.r*.5+.5),roseWidth:clamp(Math.abs(p.x-g.x)/g.r*.7)});}
  else if(k==='rain'){
   api.setSound({rainDensity:clamp(s.rainDensity+dy),rainWind:clamp(s.rainWind+dx*1.6,-.8,.8)});
   if(q.source)play(q.flower,q.source,true,false,'move');
  }
  else if(k==='echo')api.setSound({echo:clamp(s.echo+dy*.45,0,.45),feedback:clamp(s.feedback+dx*.6,0,.6),delayTime:clamp(.12+(1-clamp(s.feedback+dx*.6,0,.6)/.6)*.6,.08,.8)});
  else if(k==='filter')api.setSound({cutoff:clamp(s.cutoff*Math.pow(15,dy+dx*.5),800,18000),resonance:clamp(s.resonance+dx*5,0,8)});
  else if(k==='decay')api.setSound({roseDecay:clamp(s.roseDecay+dy),release:clamp(s.release+dx*4,.1,5)});
  else if(k.startsWith('step')&&!first){
   const index=q.control.index,next=Math.round(clamp(q.original+dy*5,-1,4));
   if(next!==pattern[index]){
    pattern[index]=next;const now=performance.now();
    if(next>=0&&now-(q.previewAt??-1000)>85){
     if(q.preview)api.noteCancel(q.preview);
     q.preview=audition(next,'root-gliss');q.previewAt=now;
    }
   }
  }
  if(k.startsWith('flower')){const index=q.control.index;if(first||time-lastSound>.25){selected=index;lastSound=time;}}
 }
 function add(key,label,{index,role}={}){
  const button=document.createElement('button');button.type='button';button.className='rg-touch';button.dataset.organ=key;button.setAttribute('aria-label',label);if(role)button.setAttribute('role',role);panel.append(button);const control={key,label,index,button};controls.push(control);
  button.addEventListener('pointerdown',e=>{e.preventDefault();button.setPointerCapture(e.pointerId);const p=point(e),q={control,start:p,last:p,sound:{...api.state.sound},original:pattern[index],source:null};contacts.set(e.pointerId,q);active=key;
   if(key==='regrow'){regrow();return;}
   if(key.startsWith('step'))return;
   if(key.startsWith('flower'))selected=index;
   change(q,p,true);
   // While Play is running the rain itself auditions the reservoir.
   if(key==='rain'&&api.state.playing)return;
   q.flower=selected;q.source='roses-organ-held-'+e.pointerId;play(q.flower,q.source,true,false,key==='rain'?'press':null);
  },opts);
  button.addEventListener('pointermove',e=>{const q=contacts.get(e.pointerId);if(!q)return;q.last=point(e);change(q,q.last);},opts);
  const end=e=>{const q=contacts.get(e.pointerId);if(!q)return;if(q.source){if(e.type==='pointerup')api.audio.start({completeGesture:true});play(selected,q.source,false,e.type!=='pointerup');}
   if(q.preview)api.noteCancel(q.preview);
   if(key.startsWith('step')&&e.type!=='pointerup')pattern[index]=q.original;
   if(key.startsWith('step')&&e.type==='pointerup'){if(Math.hypot(q.last.x-q.start.x,q.last.y-q.start.y)<5)pattern[index]=pattern[index]>=4?-1:pattern[index]+1;if(pattern[index]>=0)audition(pattern[index],'seed');api.save();}
   contacts.delete(e.pointerId);active='';
  };for(const type of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(type,end,opts);
  button.addEventListener('keydown',e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();if(key==='regrow')regrow();else if(key.startsWith('step')){pattern[index]=pattern[index]>=4?-1:pattern[index]+1;if(pattern[index]>=0)audition(pattern[index],'seed');api.save();}else audition(index??selected,'key');}
   const sign=e.key==='ArrowUp'||e.key==='ArrowRight'?1:e.key==='ArrowDown'||e.key==='ArrowLeft'?-1:0;if(!sign)return;e.preventDefault();
   if(key==='rain'&&(e.key==='ArrowRight'||e.key==='ArrowLeft')){api.setSound({rainWind:clamp(read('rainWind')+sign*.1,-.8,.8)});return;}
   const map={rain:['rainDensity',.05,0,1],echo:['echo',.025,0,.45],filter:['cutoff',500,800,18000],decay:['roseDecay',.05,0,1],mix:['roseGlass',.05,0,1]},m=map[key];if(m)api.setSound({[m[0]]:clamp(read(m[0])+sign*m[1],m[2],m[3])});
  },opts);return control;
 }
 add('mix','Harmonic mycelium. Drag horizontally for glass, vertically for body.',{role:'slider'});
 add('rain','Rain reservoir. Pull up for more rain. Blow left for lower petals or right for higher petals.',{role:'slider'});
 add('echo','Echo tendril. Stretch up for delay level, sideways for feedback.',{role:'slider'});
 add('filter','Filter leaf. Open upward for cutoff; sideways for resonance.',{role:'slider'});
 add('decay','Decay seed. Pull up for glass decay; sideways for release.',{role:'slider'});
 for(let i=0;i<5;i++)add('flower'+i,'Play flower '+(i+1),{index:i});
 for(let i=0;i<16;i++)add('step'+i,'Memory seed '+(i+1)+'. Tap to change flower; drag up or down to transpose.',{index:i});
 add('regrow','Regrow. Replay the plant growth and its sounds.');
 function resize(v){const r=root.getBoundingClientRect();layout=splitLayout(r.width,r.height,v,{pad:5,gap:18});for(const [el,b]of[[panel,layout.left],[flower,layout.right]])Object.assign(el.style,{left:b.x+'px',top:b.y+'px',width:b.w+'px',height:b.h+'px'});
  const w=layout.left.w,h=layout.left.h;geom=organLayout(w,h);
  for(const control of controls){const b=geom[control.key],rr=b.touch;Object.assign(control.button.style,{left:b.x-rr+'px',top:b.y-rr+'px',width:rr*2+'px',height:rr*2+'px'});}
  pixelScale=Math.min(2,Math.max(1,Math.round(devicePixelRatio||1)));if(canvas.width!==Math.ceil(w*pixelScale)||canvas.height!==Math.ceil(h*pixelScale)){canvas.width=Math.ceil(w*pixelScale);canvas.height=Math.ceil(h*pixelScale);canvas.style.width=w+'px';canvas.style.height=h+'px';}
  if(growth.width!==Math.ceil(r.width)||growth.height!==Math.ceil(r.height)){growth.width=Math.ceil(r.width);growth.height=Math.ceil(r.height);growth.style.width=r.width+'px';growth.style.height=r.height+'px';}
 }
 function label(text,x,y,colour='#95c9b1',align='center',size=9){
  c.font=`${size}px monospace`;c.textAlign=align;c.fillStyle=colour;
  c.lineWidth=3;c.strokeStyle='#000b';c.strokeText(text,x,y);c.fillText(text,x,y);
 }
 // Terminal furniture: a segmented level bar and corner brackets locate each organ.
 function gauge(x,y,fraction,colour,segments=12){const sw=3,gap=1,width=segments*(sw+gap)-gap,lit=Math.round(clamp(fraction)*segments);for(let k=0;k<segments;k++){c.fillStyle=rgba(colour,k<lit?.95:.22);c.fillRect(Math.round(x-width/2+k*(sw+gap)),Math.round(y),sw,k<lit?5:2);}}
 function brackets(x,y,rx,ry,colour,alpha=.5){c.strokeStyle=rgba(colour,alpha);c.lineWidth=1;const n=6;for(const [sx,sy]of[[-1,-1],[1,-1],[1,1],[-1,1]]){const px=Math.round(x+sx*rx)+.5,py=Math.round(y+sy*ry)+.5;c.beginPath();c.moveTo(px-sx*n,py);c.lineTo(px,py);c.lineTo(px,py-sy*n);c.stroke();}}
 function organFrame(v,t,snapshot,provenance){
  const {w,h,mix,rain,echo,filter,decay,regrow,compact}=geom,mt=api.reducedMotion?0:t,level=clamp(snapshot.rms*9),glass=read('roseGlass'),body=read('roseBody'),moss=v.mossColour,petal=v.petalColour;
  const sounding=[0,0,0,0,0];
  for(const voice of snapshot.voices){
   const source=provenance.get(voice.id);
   if(source?.flower>=0)sounding[source.flower]=Math.max(sounding[source.flower],clamp(voice.level*2));
  }
  c.setTransform(pixelScale,0,0,pixelScale,0,0);c.clearRect(0,0,w,h);
  // Everything below is painted as light into the glyph field, in CSS pixels.
  const g=glyphs.begin(w,h,pixelScale),glow=(x,y,r,colour,a)=>{const q=g.createRadialGradient(x,y,0,x,y,r);q.addColorStop(0,rgba(colour,a));q.addColorStop(1,rgba(colour,0));g.fillStyle=q;g.beginPath();g.arc(x,y,r,0,TAU);g.fill();},dot=(x,y,r,colour,a=1)=>{g.fillStyle=rgba(colour,a);g.beginPath();g.arc(x,y,r,0,TAU);g.fill();};
  // Signal limbs join each organ to the nexus; packets of light travel inward.
  for(const key of ['rain','echo','filter','decay']){const p=geom[key],bend=(f)=>({x:p.x+(mix.x-p.x)*f,y:p.y+(mix.y-p.y)*(f*f*(3-2*f))});
   g.beginPath();g.moveTo(p.x,p.y);for(let k=1;k<=24;k++){const q=bend(k/24);g.lineTo(q.x,q.y);}g.strokeStyle=rgba(moss,.3+level*.25);g.lineWidth=4;g.stroke();
   for(let k=0;k<3;k++){const q=bend((mt*.16+k/3)%1);dot(q.x,q.y,5,'#e6fff0',.75+level*.25);}
  }
  // Mycelium: filaments fan from a nexus that is dragged to balance glass against body.
  const nx=mix.x+(glass-.5)*mix.r*.7,ny=mix.y+(.5-body)*mix.r*.6;
  for(let j=0;j<24;j++){const angle=j/24*TAU,r=mix.r*(.55+glass*.3+.08*Math.sin(j*4.1)),x=mix.x+Math.cos(angle)*r,y=mix.y+Math.sin(angle)*r*.73,sway=Math.sin(mt*.5+j);
   g.beginPath();g.moveTo(nx,ny);g.bezierCurveTo(nx+Math.cos(angle+1)*r*.38,ny+Math.sin(angle)*r*.2,x+sway*12,y+Math.cos(mt*.6+j)*8,x,y);g.strokeStyle=rgba(j%5?moss:petal,.34+body*.3+level*.3);g.lineWidth=2.6;g.stroke();
   dot(x,y,3.4+Math.sin(j*3.1),j%5?'#d6ffe6':'#ffe1f0',.8+level*.2);
   // A spore of light runs out along every third filament while sound is present.
   if(j%3===0&&level>.02){const f=(mt*.9+j*.13)%1;dot(nx+(x-nx)*f,ny+(y-ny)*f,4,'#ffffff',level);}
  }
  glow(nx,ny,mix.r*.3,'#bdfbe0',.55+level*.4);dot(nx,ny,5,'#ffffff',1);
  // Five buds: tight rosettes that open and burn white while they sound.
  for(let i=0;i<5;i++){
   const p=geom['flower'+i],lit=selected===i,power=sounding[i],r=p.r*(1.32+(api.reducedMotion?0:.26*power)),spin=mt*.25+i;
   glow(p.x,p.y,r*1.6,colours[i],(lit?.28:.16)+power*.48);
   for(let k=0;k<5;k++){
    const a=k/5*TAU+spin;
    g.beginPath();g.ellipse(p.x+Math.cos(a)*r*.42,p.y+Math.sin(a)*r*.42,r*.52,r*.3,a,0,TAU);
    g.fillStyle=rgba(k%2?petal:colours[i],(lit?.66:.48)+power*.27);g.fill();
   }
   dot(p.x,p.y,r*.29,'#ffffff',(lit?.38:.16)+power);
  }
  // Rain reservoir: a hanging vessel whose liquid level is the rainfall amount.
  const rr=rain.r,fill=read('rainDensity'),vessel=()=>{g.beginPath();g.moveTo(rain.x,rain.y-rr*1.5);g.bezierCurveTo(rain.x+rr*.2,rain.y-rr*.5,rain.x+rr*1.2,rain.y,rain.x+rr*.7,rain.y+rr*.7);g.bezierCurveTo(rain.x+rr*.1,rain.y+rr*1.4,rain.x-rr*.8,rain.y+rr*.9,rain.x-rr*.8,rain.y+rr*.2);g.bezierCurveTo(rain.x-rr*.8,rain.y-rr*.3,rain.x-rr*.2,rain.y-rr*.8,rain.x,rain.y-rr*1.5);};
  const surfaceY=rain.y-rr*1.4+rr*2.5*(1-fill);
  vessel();g.fillStyle=rgba(moss,.12);g.fill();g.save();vessel();g.clip();const liquid=g.createLinearGradient(0,surfaceY,0,rain.y+rr*1.2);liquid.addColorStop(0,rgba('#8ff0cf',.5));liquid.addColorStop(1,rgba('#d8fff0',.98));g.fillStyle=liquid;g.fillRect(rain.x-rr,surfaceY,rr*2.2,rr*3);
  g.beginPath();for(let x=-rr;x<=rr*1.2;x+=3){const y=surfaceY+Math.sin(x*.12+mt*2)*2.5;x===-rr?g.moveTo(rain.x+x,y):g.lineTo(rain.x+x,y);}g.strokeStyle='#ffffff';g.lineWidth=4;g.stroke();g.restore();
  vessel();g.strokeStyle=rgba('#8fe3c9',active==='rain'?.95:.6);g.lineWidth=3.4;g.stroke();
  g.beginPath();g.moveTo(rain.x,rain.y-rr*1.5);g.lineTo(rain.x,rain.y-rr*2.3);g.strokeStyle=rgba(moss,.5);g.lineWidth=3;g.stroke();
  // Light the reservoir on departures. The wind comb shows the drift even
  // before pressing Play and stays still under reduced motion.
  const wind=read('rainWind'),departing=events.find(e=>e.hit&&e.launch<=snapshot.time&&e.when>snapshot.time);
  if(departing)glow(rain.x,surfaceY,rr,'#b0ffe1',.55);
  for(let i=-1;i<2;i++){
   const x=rain.x+rr*.41*i,y=rain.y+rr*1.08;
   g.beginPath();g.moveTo(x,y);g.lineTo(x+wind*rr*.72,y+rr*.38);
   g.lineWidth=3;g.strokeStyle=rgba('#92efde',.25+.75*fill);g.stroke();
  }
  // Echo: an unfurling tendril; repeats travel outward along it and fade.
  const amount=read('echo')/.45,feedback=read('feedback'),turn=f=>{const a=f*TAU*(1.4+feedback*2)+mt*.12,r=echo.r*(.15+f*(.8+amount*.35));return{x:echo.x+Math.cos(a)*r,y:echo.y+Math.sin(a)*r*.75};};
  for(let s=0;s<6;s++){g.beginPath();for(let i=0;i<=20;i++){const q=turn((s+i/20)/6);i?g.lineTo(q.x,q.y):g.moveTo(q.x,q.y);}g.strokeStyle=rgba('#e6b4f2',1-s*.09);g.lineWidth=4.6-s*.3;g.stroke();}
  for(let i=0;i<5;i++){const f=(mt/(read('delayTime')*6)+i/5)%1,q=turn(f);dot(q.x,q.y,5.5,'#ffe3fb',amount*(1-f*.75));}
  dot(echo.x,echo.y,4,'#ffffff',.5+amount*.5);
  // Filter leaf: two lobes that open with the cutoff, veins bright against the blade.
  const open=clamp(Math.log(read('cutoff')/800)/Math.log(18000/800)),fr=filter.r*1.15;
  g.save();g.translate(filter.x,filter.y);g.rotate(-.6);
  for(const side of[-1,1]){g.beginPath();g.moveTo(0,-fr);g.bezierCurveTo(side*fr*(.25+open),-fr*.5,side*fr*(.35+open),fr*.6,0,fr);g.closePath();const blade=g.createLinearGradient(0,0,side*fr*(.4+open),0);blade.addColorStop(0,rgba('#8fd08a',.5));blade.addColorStop(1,rgba('#3f7a4c',.1+level*open*.4));g.fillStyle=blade;g.fill();
   for(let k=0;k<5;k++){const yy=(k/4-.5)*fr*1.5;g.beginPath();g.moveTo(0,yy);g.lineTo(side*fr*(.25+open)*Math.sin((k+.6)/5*Math.PI)*.85,yy-fr*.22);g.strokeStyle=rgba('#e3ffd6',.95);g.lineWidth=3;g.stroke();}g.beginPath();g.moveTo(0,-fr);g.bezierCurveTo(side*fr*(.25+open),-fr*.5,side*fr*(.35+open),fr*.6,0,fr);g.strokeStyle=rgba('#a9e89f',.7);g.lineWidth=2.6;g.stroke();}
  g.beginPath();g.moveTo(0,-fr*1.05);g.lineTo(0,fr*1.25);g.strokeStyle='#f1ffe8';g.lineWidth=3.4;g.stroke();g.restore();
  // Decay seed: a hanging pod that lengthens with decay and sheds a tail as long as the release.
  const dr=decay.r,dec=read('roseDecay'),release=read('release'),dh=dr*(.6+dec*1.25),dw=dr*(.85-dec*.25);
  g.beginPath();g.moveTo(decay.x,decay.y-dh);g.bezierCurveTo(decay.x-dw,decay.y-dh*.3,decay.x-dw,decay.y+dh*.8,decay.x,decay.y+dh);g.bezierCurveTo(decay.x+dw,decay.y+dh*.4,decay.x+dw,decay.y,decay.x,decay.y-dh);const husk=g.createLinearGradient(decay.x-dw,decay.y-dh,decay.x+dw,decay.y+dh);husk.addColorStop(0,rgba('#ffd9ec',.95));husk.addColorStop(.6,rgba('#d680ac',.6));husk.addColorStop(1,rgba('#7a3f66',.35));g.fillStyle=husk;g.fill();g.strokeStyle=rgba('#f3b3d2',active==='decay'?1:.7);g.lineWidth=3;g.stroke();
  for(let k=0;k<12;k++){const f=k/12;dot(decay.x+Math.sin(mt*.6+f*4)*f*dr*.35,decay.y-dh-4-f*dr*(.25+release*.36),3.2*(1-f*.6),'#ffd3ea',(1-f)*(.35+dec*.65));}
  // Memory root: sixteen seed pods on one runner; the sounding pod flares.
  g.beginPath();for(let i=0;i<16;i++){const p=geom['step'+i];i?g.lineTo(p.x,p.y):g.moveTo(p.x,p.y);}g.strokeStyle=rgba(moss,.5);g.lineWidth=3.4;g.stroke();
  const pods=[];
  for(let i=0;i<16;i++){
   const p=geom['step'+i],held=[...contacts.values()].some(q=>q.control.key==='step'+i),n=pattern[i];
   const on=api.state.playing&&current===i,lit=held||on&&struck,wet=events.some(e=>e.index===i&&e.hit&&e.launch<=snapshot.time);
   const tint=colours[n]||moss,r=p.r*(n<0?.6:.9+n*.08);
   if(lit||wet)glow(p.x,p.y,p.r*2.15,tint,lit?.88:.48);
   g.beginPath();g.ellipse(p.x,p.y,r*.88,r,(i%2?1:-1)*.4,0,TAU);
   g.fillStyle=rgba(tint,n<0?.24:lit?.95:.55);g.fill();
   pods.push({p,n,on,i,lit,tint,wet});
  }
  // Regrow: a split seed with a sprout.
  for(const s of[-1,1]){g.beginPath();g.ellipse(regrow.x+s*regrow.r*.42,regrow.y,regrow.r*.5,regrow.r*.95,s*.3,0,TAU);g.fillStyle=rgba('#c58fd0',.6);g.fill();}
  g.beginPath();g.moveTo(regrow.x,regrow.y+3);g.lineTo(regrow.x,regrow.y-regrow.r*1.6);g.lineTo(regrow.x+regrow.r*.6,regrow.y-regrow.r*2);g.strokeStyle='#dcffe0';g.lineWidth=3.2;g.stroke();
  glyphs.render(c,mt,{bloom:.42+level*.2,shimmer:!api.reducedMotion});
  // Crisp terminal readouts sit over the glyph field.
  const tiny=compact?9:11,type=compact?10:12,dim='#98bbae';
  for(let i=0;i<5;i++){
   const p=geom['flower'+i],power=sounding[i];
   if(power>.05||selected===i)brackets(p.x,p.y,p.r*1.32,p.r*1.32,colours[i],.46+power);
   c.fillStyle=power>.2?'#fff9ec':'#120f14';c.beginPath();c.arc(p.x,p.y,type*.85,0,TAU);c.fill();
   c.font='bold '+type+'px monospace';c.textAlign='center';c.fillStyle=power>.2?'#211821':colours[i];c.fillText(i+1,p.x,p.y+type*.35);
  }
  label('GLASS '+Math.round(glass*100)+' / BODY '+Math.round(body*100),mix.x,mix.y+mix.r*1.05,'#a4d1bb','center',type);
  const rainY=rain.y+rr*1.97,echoY=echo.y+echo.r*1.83,lower=filter.y+filter.r*1.84;
  const weather=!fill?'DRY':fill<.35?'MIST':fill<.82?'SHOWER':'STORM';
  brackets(rain.x,rain.y-rr*.12,rr*1.23,rr*1.66,'#8fe3c9',active==='rain'?.95:.5);
  label(weather+' '+Math.round(fill*100)+'%',rain.x,rainY,'#b6f9db','center',type);
  gauge(rain.x,rainY+4,fill,'#9df2d3');
  label(wind<-.32?'↕RAIN ←LOW':wind>.32?'↕RAIN HIGH→':'↕RAIN ↔WIND',rain.x,rainY+22,dim,'center',tiny);
  brackets(echo.x,echo.y,echo.r*1.35,echo.r*1.2,'#c58fd6',active==='echo'?.9:.4);
  label('ECHO '+Math.round(amount*100)+'%',echo.x,echoY,'#e8b7ec','center',type);
  gauge(echo.x,echoY+4,amount,'#d9a3e6');
  label('↕MIX ↔REPEAT',echo.x,echoY+22,'#b192bf','center',tiny);
  brackets(filter.x,filter.y,filter.r*1.36,filter.r*1.36,'#a5ee9e',active==='filter'?.9:.4);
  label((read('cutoff')/1000).toFixed(1)+' kHz',filter.x,lower,'#c4e3b4','center',type);
  gauge(filter.x,lower+4,open,'#b8f0a8');
  label('↕ OPEN  ↔ Q',filter.x,lower+22,'#96be8f','center',tiny);
  brackets(decay.x,decay.y,dr*1.3,dr*1.62,'#f3b3d2',active==='decay'?.9:.4);
  label('DECAY '+Math.round(dec*100)+'%',decay.x,lower,'#f1b7cf','center',type);
  gauge(decay.x,lower+4,dec,'#f3b3d2');
  label('↕ RING ↔ '+release.toFixed(1)+'s',decay.x,lower+22,'#ca95ad','center',tiny);
  for(const {p,n,on,i,lit,tint,wet} of pods){
   const radius=Math.min(p.r*.65,10);
   c.fillStyle=lit?'#fff7f3':'#0c1012';c.beginPath();c.arc(p.x,p.y,radius,0,TAU);c.fill();
   if(on||wet){
    c.strokeStyle=lit?'#fff3e4':wet?tint:'#759488';c.lineWidth=lit?1.6:1;
    c.beginPath();c.arc(p.x,p.y,p.r*1.23,0,TAU);c.stroke();
   }
   c.fillStyle=lit?'#211821':tint;c.font='bold '+type+'px monospace';c.textAlign='center';c.fillText(n<0?'–':n+1,p.x,p.y+type*.35);
   const control=controls.find(q=>q.key==='step'+i);
   if(control.on!==on){control.on=on;control.button.dataset.current=on;}
   if(control.value!==n){
    control.value=n;
    control.button.setAttribute('aria-label','Memory seed '+(i+1)+': '+(n<0?'rest':'flower '+(n+1))+'. Tap to change. Drag up or down.');
   }
  }
  label('MEMORY / 16 · TAP OR DRAG SEEDS',w*.45,h*.968,dim,'center',tiny);
  label('REGROW',regrow.x,regrow.y+regrow.r*1.9,'#e5b2cf','center',tiny);
  for(const [key,val,min,max,text] of [
   ['rain',fill,0,1,weather+' '+Math.round(fill*100)+'%, wind '+wind.toFixed(2)],
   ['echo',read('echo'),0,.45],['filter',read('cutoff'),800,18000],['decay',dec,0,1],['mix',glass,0,1]
  ]){
   const control=controls.find(q=>q.key===key);
   if(control.value===val&&control.text===text)continue;
   control.value=val;control.text=text;
   control.button.setAttribute('aria-valuemin',min);control.button.setAttribute('aria-valuemax',max);
   control.button.setAttribute('aria-valuenow',val);control.button.setAttribute('aria-valuetext',text??(key+' '+val.toFixed(2)));
  }
 }
 function clearRain(){ecology.clear();events.length=0;current=-1;struck=false;}
 return{flower,root,get pattern(){return pattern;},
  setPattern(p){if(Array.isArray(p)&&p.length===16)pattern=p.map(n=>Math.round(clamp(n,-1,4)));},
  scheduleStep(index,when,hit,launch){events.push({index,when,hit,launch});},
  frame(v,t,snapshot,provenance){
   time=t;resize(v);
   while(events.length&&events[0].when<=snapshot.time){const event=events.shift();current=event.index;struck=event.hit;}
   organFrame(v,t,snapshot,provenance);ecology.draw(v,t,snapshot,layout);
  },
  queueRain(...drop){ecology.queue(...drop);},
  drawRain(snapshot,points){ecology.rain(snapshot,layout,geom,points,colours);},
  clearRain,
  cancel(){
   clearRain();
   for(const q of contacts.values()){
    if(q.source)api.noteCancel(q.source);
    if(q.control.key.startsWith('step'))pattern[q.control.index]=q.original;
   }
   contacts.clear();active='';
  },
  destroy(){this.cancel();for(const timer of timers)clearTimeout(timer);timers.clear();abort.abort();ecology.destroy();root.remove();}
 };
}
