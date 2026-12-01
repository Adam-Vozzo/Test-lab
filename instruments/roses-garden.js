import {splitLayout} from '../instrument-layout.js';
import {createOvergrowth} from './roses-overgrowth.js';
import {clamp,rgba} from './kit.js';
import {createGlyphField} from './roses-ascii.js';
const TAU=Math.PI*2;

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
 let pattern=[0,2,1,4,3,1,0,2,4,3,1,3,4,2,1,0],selected=0,current=-1,layout=null,geom=null,time=0,active='',serial=0,lastSound=0,pixelScale=1;const glyphs=createGlyphField();
 function audition(index,kind='touch'){const id='roses-organ-'+kind+'-'+(++serial);play(index,id,true);const timer=setTimeout(()=>{play(index,id,false);timers.delete(timer);},180);timers.add(timer);}
 function read(key){return api.state.sound[key];}
 function point(e){const b=panel.getBoundingClientRect();return{x:e.clientX-b.x,y:e.clientY-b.y};}
 function change(q,p,first=false){
  const dx=(p.x-q.start.x)/Math.max(80,geom.w*.28),dy=(q.start.y-p.y)/Math.max(70,geom.h*.23),s=q.sound,k=q.control.key;
  if(k==='mix'){const g=geom.mix;api.setSound({roseGlass:clamp((p.x-g.x)/g.r*.5+.5),roseBody:clamp((g.y-p.y)/g.r*.5+.5),roseWidth:clamp(Math.abs(p.x-g.x)/g.r*.7)});}
  else if(k==='rain')api.setSound({rainDensity:clamp(s.rainDensity+dy),rainWind:clamp(s.rainWind+dx*1.6,-.8,.8)});
  else if(k==='echo')api.setSound({echo:clamp(s.echo+dy*.45,0,.45),feedback:clamp(s.feedback+dx*.6,0,.6),delayTime:clamp(.12+(1-clamp(s.feedback+dx*.6,0,.6)/.6)*.6,.08,.8)});
  else if(k==='filter')api.setSound({cutoff:clamp(s.cutoff*Math.pow(15,dy+dx*.5),800,18000),resonance:clamp(s.resonance+dx*5,0,8)});
  else if(k==='decay')api.setSound({roseDecay:clamp(s.roseDecay+dy),release:clamp(s.release+dx*4,.1,5)});
  else if(k.startsWith('step')&&!first){const index=q.control.index,next=Math.round(clamp(q.original+dy*5,-1,4));if(next!==pattern[index]){pattern[index]=next;const now=performance.now();if(next>=0&&now-(q.previewAt??-1000)>85){audition(next,'root-gliss');q.previewAt=now;}}}
  if(k.startsWith('flower')){const index=q.control.index;if(first||time-lastSound>.25){selected=index;lastSound=time;}}
 }
 function add(key,label,{index,role}={}){
  const button=document.createElement('button');button.type='button';button.className='rg-touch';button.dataset.organ=key;button.setAttribute('aria-label',label);if(role)button.setAttribute('role',role);panel.append(button);const control={key,label,index,button};controls.push(control);
  button.addEventListener('pointerdown',e=>{e.preventDefault();button.setPointerCapture(e.pointerId);const p=point(e),q={control,start:p,last:p,sound:{...api.state.sound},original:pattern[index],source:null};contacts.set(e.pointerId,q);active=key;
   if(key==='regrow'){regrow();return;}
   if(key.startsWith('step'))return;
   if(key.startsWith('flower'))selected=index;
   change(q,p,true);q.source='roses-organ-held-'+e.pointerId;play(selected,q.source,true);
  },opts);
  button.addEventListener('pointermove',e=>{const q=contacts.get(e.pointerId);if(!q)return;q.last=point(e);change(q,q.last);},opts);
  const end=e=>{const q=contacts.get(e.pointerId);if(!q)return;if(q.source){if(e.type==='pointerup')api.audio.start({completeGesture:true});play(selected,q.source,false,e.type==='pointercancel');}
   if(key.startsWith('step')&&e.type==='pointerup'){if(Math.hypot(q.last.x-q.start.x,q.last.y-q.start.y)<5)pattern[index]=pattern[index]>=4?-1:pattern[index]+1;if(pattern[index]>=0)audition(pattern[index],'seed');api.save();}
   contacts.delete(e.pointerId);active='';
  };for(const type of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(type,end,opts);
  button.addEventListener('keydown',e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();if(key==='regrow')regrow();else if(key.startsWith('step')){pattern[index]=pattern[index]>=4?-1:pattern[index]+1;if(pattern[index]>=0)audition(pattern[index],'seed');api.save();}else audition(index??selected,'key');}
   const sign=e.key==='ArrowUp'||e.key==='ArrowRight'?1:e.key==='ArrowDown'||e.key==='ArrowLeft'?-1:0;if(!sign)return;e.preventDefault();const map={rain:['rainDensity',.05,0,1],echo:['echo',.025,0,.45],filter:['cutoff',500,800,18000],decay:['roseDecay',.05,0,1],mix:['roseGlass',.05,0,1]},m=map[key];if(m)api.setSound({[m[0]]:clamp(read(m[0])+sign*m[1],m[2],m[3])});
  },opts);return control;
 }
 add('mix','Harmonic mycelium. Drag horizontally for glass, vertically for body.',{role:'slider'});
 add('rain','Rain reservoir. Pull up for more rain; sideways for wind.',{role:'slider'});
 add('echo','Echo tendril. Stretch up for delay level, sideways for feedback.',{role:'slider'});
 add('filter','Filter leaf. Open upward for cutoff; sideways for resonance.',{role:'slider'});
 add('decay','Decay seed. Pull up for glass decay; sideways for release.',{role:'slider'});
 for(let i=0;i<5;i++)add('flower'+i,'Play flower '+(i+1),{index:i});
 for(let i=0;i<16;i++)add('step'+i,'Memory seed '+(i+1)+'. Tap to change flower; drag up or down to transpose.',{index:i});
 add('regrow','Regrow. Replay the plant growth and its sounds.');
 function resize(v){const r=root.getBoundingClientRect();layout=splitLayout(r.width,r.height,v,{pad:5,gap:18});for(const [el,b]of[[panel,layout.left],[flower,layout.right]])Object.assign(el.style,{left:b.x+'px',top:b.y+'px',width:b.w+'px',height:b.h+'px'});
  const w=layout.left.w,h=layout.left.h,unit=Math.min(w,h);geom={w,h,mix:{x:w*.5,y:h*.43,r:unit*.245},rain:{x:w*.15,y:h*.15,r:unit*.075},echo:{x:w*.84,y:h*.17,r:unit*.08},filter:{x:w*.16,y:h*.68,r:unit*.075},decay:{x:w*.83,y:h*.67,r:unit*.07},regrow:{x:w*.92,y:h*.90,r:Math.max(13,unit*.035)}};
  for(let i=0;i<5;i++){const a=(i/5)*TAU-Math.PI/2;geom['flower'+i]={x:geom.mix.x+Math.cos(a)*geom.mix.r*.86,y:geom.mix.y+Math.sin(a)*geom.mix.r*.72,r:Math.max(15,unit*.04)};}
  for(let i=0;i<16;i++){const f=i/15;geom['step'+i]={x:w*(.08+f*.73),y:h*(.85+Math.sin(f*TAU*1.25)*.035+(i%2? .028:0)),r:Math.max(11,unit*.024)};}
  for(const control of controls){const b=geom[control.key],rr=control.key==='mix'?b.r*.59:Math.max(17,b.r*1.2);Object.assign(control.button.style,{left:b.x-rr+'px',top:b.y-rr+'px',width:rr*2+'px',height:rr*2+'px'});}
  pixelScale=Math.min(2,Math.max(1,Math.round(devicePixelRatio||1)));if(canvas.width!==Math.ceil(w*pixelScale)||canvas.height!==Math.ceil(h*pixelScale)){canvas.width=Math.ceil(w*pixelScale);canvas.height=Math.ceil(h*pixelScale);canvas.style.width=w+'px';canvas.style.height=h+'px';}
  if(growth.width!==Math.ceil(r.width)||growth.height!==Math.ceil(r.height)){growth.width=Math.ceil(r.width);growth.height=Math.ceil(r.height);growth.style.width=r.width+'px';growth.style.height=r.height+'px';}
 }
 function label(text,x,y,colour='#95c9b1',align='center',size=9){c.font=`${size}px monospace`;c.textAlign=align;c.fillStyle=colour;c.fillText(text,x,y);}
 // Terminal furniture: a segmented level bar and corner brackets locate each organ.
 function gauge(x,y,fraction,colour,segments=12){const sw=3,gap=1,width=segments*(sw+gap)-gap,lit=Math.round(clamp(fraction)*segments);for(let k=0;k<segments;k++){c.fillStyle=rgba(colour,k<lit?.95:.22);c.fillRect(Math.round(x-width/2+k*(sw+gap)),Math.round(y),sw,k<lit?5:2);}}
 function brackets(x,y,rx,ry,colour,alpha=.5){c.strokeStyle=rgba(colour,alpha);c.lineWidth=1;const n=6;for(const [sx,sy]of[[-1,-1],[1,-1],[1,1],[-1,1]]){const px=Math.round(x+sx*rx)+.5,py=Math.round(y+sy*ry)+.5;c.beginPath();c.moveTo(px-sx*n,py);c.lineTo(px,py);c.lineTo(px,py-sy*n);c.stroke();}}
 const hex=fraction=>'0x'+Math.round(clamp(fraction)*255).toString(16).toUpperCase().padStart(2,'0');
 function organFrame(v,t,snapshot){
  const {w,h,mix,rain,echo,filter,decay,regrow}=geom,mt=api.reducedMotion?0:t,level=clamp(snapshot.rms*9),glass=read('roseGlass'),body=read('roseBody'),moss=v.mossColour,petal=v.petalColour,small=h<400;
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
  const sounding=snapshot.voices.some(q=>q.id.includes('organ')&&q.level>.02);
  for(let i=0;i<5;i++){const p=geom['flower'+i],lit=selected===i,playing=sounding&&lit,r=p.r*(playing?1.75:1.4),spin=mt*.5+i;
   glow(p.x,p.y,r*1.5,petal,lit?.5:.2);
   for(let k=0;k<5;k++){const a=k/5*TAU+spin;g.beginPath();g.ellipse(p.x+Math.cos(a)*r*.42,p.y+Math.sin(a)*r*.42,r*.52,r*.3,a,0,TAU);g.fillStyle=rgba(petal,lit?.85:.42);g.fill();}
   dot(p.x,p.y,r*.3,'#ffffff',playing?1:lit?.8:.3);
  }
  // Rain reservoir: a hanging vessel whose liquid level is the rainfall amount.
  const rr=rain.r,fill=read('rainDensity'),vessel=()=>{g.beginPath();g.moveTo(rain.x,rain.y-rr*1.5);g.bezierCurveTo(rain.x+rr*.2,rain.y-rr*.5,rain.x+rr*1.2,rain.y,rain.x+rr*.7,rain.y+rr*.7);g.bezierCurveTo(rain.x+rr*.1,rain.y+rr*1.4,rain.x-rr*.8,rain.y+rr*.9,rain.x-rr*.8,rain.y+rr*.2);g.bezierCurveTo(rain.x-rr*.8,rain.y-rr*.3,rain.x-rr*.2,rain.y-rr*.8,rain.x,rain.y-rr*1.5);};
  const surfaceY=rain.y-rr*1.4+rr*2.5*(1-fill);
  vessel();g.fillStyle=rgba(moss,.12);g.fill();g.save();vessel();g.clip();const liquid=g.createLinearGradient(0,surfaceY,0,rain.y+rr*1.2);liquid.addColorStop(0,rgba('#8ff0cf',.5));liquid.addColorStop(1,rgba('#d8fff0',.98));g.fillStyle=liquid;g.fillRect(rain.x-rr,surfaceY,rr*2.2,rr*3);
  g.beginPath();for(let x=-rr;x<=rr*1.2;x+=3){const y=surfaceY+Math.sin(x*.12+mt*2)*2.5;x===-rr?g.moveTo(rain.x+x,y):g.lineTo(rain.x+x,y);}g.strokeStyle='#ffffff';g.lineWidth=4;g.stroke();g.restore();
  vessel();g.strokeStyle=rgba('#8fe3c9',active==='rain'?.95:.6);g.lineWidth=3.4;g.stroke();
  g.beginPath();g.moveTo(rain.x,rain.y-rr*1.5);g.lineTo(rain.x,rain.y-rr*2.3);g.strokeStyle=rgba(moss,.5);g.lineWidth=3;g.stroke();
  if(api.state.playing)for(let i=0;i<5;i++){const f=(mt*.7+i/5)%1;dot(rain.x+Math.sin(i*2.4)*rr*.4+f*read('rainWind')*30,rain.y+rr*1.1+f*rr*1.6,3,'#e2fff4',1-f);}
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
  for(let k=0;k<12;k++){const f=k/12;dot(decay.x+Math.sin(mt*.6+f*4)*f*dr*.35,decay.y+dh+6+f*dr*(.5+release*.5),3.2*(1-f*.6),'#ffd3ea',(1-f)*(.35+dec*.65));}
  // Memory root: sixteen seed pods on one runner; the sounding pod flares.
  g.beginPath();for(let i=0;i<16;i++){const p=geom['step'+i];i?g.lineTo(p.x,p.y):g.moveTo(p.x,p.y);}g.strokeStyle=rgba(moss,.5);g.lineWidth=3.4;g.stroke();
  const pods=[];
  for(let i=0;i<16;i++){const base=geom['step'+i],held=[...contacts.values()].some(q=>q.control.key==='step'+i),p={...base,y:base.y-(held?base.r*.4:0)},n=pattern[i],on=(api.state.playing&&current===i)||held,r=p.r*(n<0?.5:.78+n*.09)*(held?1.4:1);
   if(on)glow(p.x,p.y,p.r*2.6,'#e0ffc8',.9);
   g.beginPath();g.ellipse(p.x,p.y,r*.8,r,(i%2?1:-1)*.4,0,TAU);g.fillStyle=n<0?rgba(moss,.3):rgba(petal,on?1:.38+n*.1);g.fill();if(on)dot(p.x,p.y,r*.5,'#ffffff',1);
   pods.push({p,n,on,i});
  }
  // Regrow: a split seed with a sprout.
  for(const s of[-1,1]){g.beginPath();g.ellipse(regrow.x+s*regrow.r*.42,regrow.y,regrow.r*.5,regrow.r*.95,s*.3,0,TAU);g.fillStyle=rgba('#c58fd0',.6);g.fill();}
  g.beginPath();g.moveTo(regrow.x,regrow.y+3);g.lineTo(regrow.x,regrow.y-regrow.r*1.6);g.lineTo(regrow.x+regrow.r*.6,regrow.y-regrow.r*2);g.strokeStyle='#dcffe0';g.lineWidth=3.2;g.stroke();
  glyphs.render(c,mt,{bloom:.42+level*.2,shimmer:!api.reducedMotion});
  // Crisp terminal readouts sit over the glyph field.
  const tiny=small?7:8,dim='#6f9a8a';
  for(let i=0;i<5;i++){const p=geom['flower'+i];label(String(i+1).padStart(2,'0'),p.x,p.y-p.r*1.75,selected===i?'#ffe6f2':'#b98aa5','center',tiny);}
  label('GLASS '+glass.toFixed(2)+' / BODY '+body.toFixed(2),mix.x,mix.y+mix.r*.99,'#a4d1bb','center',small?8:9);
  brackets(rain.x,rain.y-rr*.2,rr*1.25,rr*1.75,'#8fe3c9',active==='rain'?.9:.4);label('RAIN '+Math.round(fill*100)+'%',rain.x,rain.y+rr*1.95);gauge(rain.x,rain.y+rr*1.95+5,fill,'#9df2d3');label('↕ DENSITY · ↔ WIND  '+hex(fill),rain.x,rain.y+rr*1.95+22,dim,'center',tiny);
  brackets(echo.x,echo.y,echo.r*1.35,echo.r*1.2,'#c58fd6',active==='echo'?.9:.4);label('ECHO '+Math.round(amount*100)+'%',echo.x,echo.y+echo.r*1.6);gauge(echo.x,echo.y+echo.r*1.6+5,amount,'#d9a3e6');label('↕ LEVEL · ↔ FEEDBACK  '+hex(feedback/.6),echo.x,echo.y+echo.r*1.6+22,'#9c78a0','center',tiny);
  brackets(filter.x,filter.y,filter.r*1.45,filter.r*1.45,'#a5ee9e',active==='filter'?.9:.4);label((read('cutoff')/1000).toFixed(1)+' kHz',filter.x,filter.y+filter.r*1.85);gauge(filter.x,filter.y+filter.r*1.85+5,open,'#b8f0a8');label('↕ OPEN · ↔ Q  '+hex(read('resonance')/8),filter.x,filter.y+filter.r*1.85+22,'#7ea276','center',tiny);
  brackets(decay.x,decay.y+dr*.3,dr*1.3,dr*2.1,'#f3b3d2',active==='decay'?.9:.4);label('DECAY '+dec.toFixed(2)+' / '+release.toFixed(1)+'s',decay.x,decay.y-dr*2.35);gauge(decay.x,decay.y-dr*2.35+5,dec,'#f3b3d2');label('↕ GLASS · ↔ RELEASE',decay.x,decay.y-dr*2.35+22,'#9c7890','center',tiny);
  for(const {p,n,on,i} of pods){label(n<0?'·':n+1,p.x,p.y-p.r*1.35,on?'#f4ffe4':'#c9a9bd','center',tiny);const control=controls.find(q=>q.key==='step'+i);control.button.dataset.current=on;control.button.setAttribute('aria-label','Memory seed '+(i+1)+': '+(n<0?'rest':'flower '+(n+1))+'. Tap to change; drag up or down.');}
  label('MEMORY / 16 · TAP OR DRAG SEEDS',w*.43,h*.965,'#8dab95','center',small?7:9);
  label('REGROW',regrow.x,regrow.y+regrow.r*1.9,'#e5b2cf','center',tiny);
  for(const key of ['rain','echo','filter','decay','mix']){const control=controls.find(q=>q.key===key),val={rain:read('rainDensity'),echo:read('echo'),filter:read('cutoff'),decay:read('roseDecay'),mix:glass}[key];control.button.setAttribute('aria-valuenow',val);control.button.setAttribute('aria-valuetext',key+' '+val.toFixed(2));}
 }
 return{flower,root,get pattern(){return pattern;},setPattern(p){if(Array.isArray(p)&&p.length===16)pattern=p.map(n=>Math.round(clamp(n,-1,4)));},scheduleStep(index,when){events.push({index,when});},
  frame(v,t,snapshot){time=t;resize(v);while(events.length&&events[0].when<=snapshot.time)current=events.shift().index;organFrame(v,t,snapshot);ecology.draw(v,t,snapshot,layout,null);},
  queueRain(petal,when,velocity){ecology.queue(petal,when,velocity);},drawRain(v,t,snapshot,points,impact){ecology.rain(v,t,snapshot,layout.right,points,impact);},clearRain(){ecology.clear();},
  cancel(){ecology.clear();for(const q of contacts.values())if(q.source)api.noteCancel(q.source);contacts.clear();events.length=0;active='';},
  destroy(){this.cancel();for(const timer of timers)clearTimeout(timer);timers.clear();abort.abort();ecology.destroy();root.remove();}
 };
}
