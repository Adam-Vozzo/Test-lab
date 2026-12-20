// Painted scenery and cel-shaded objects for Vesicle.
//
// The look follows hand-painted 1990s animation: a bright, milky sea that is
// pale at the surface and saturated cobalt in the deep, flat two- or three-tone
// shapes with a consistent ink line, opaque highlights and visible film grain.
// Ruined architecture, conduits and reef share one continuous space behind both
// playing surfaces. Everything here is original procedural artwork.
import {TAU,clamp,lerp,rgba,seeded} from './kit.js';

const channels=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
export const mix=(a,b,t)=>{const A=channels(a),B=channels(b);return '#'+A.map((n,i)=>Math.round(lerp(n,B[i],clamp(t))).toString(16).padStart(2,'0')).join('');};

/** One palette for the backdrop and every object, derived from the two sea colours. */
export function seaPalette(v){
 const light=v.seaLight,deep=v.seaDeep;
 return {light,deep,
  ink:mix(deep,'#07153d',.62),          // outline colour: a dark blue, never black
  far:mix(light,deep,.42),              // distant architecture
  mid:mix(light,deep,.68),              // conduits and middle ruins
  near:mix(deep,'#0b2466',.45),         // reef and foreground rock
  rim:mix(light,'#ffffff',.55),         // top-lit edges
  steel:mix(light,'#5b6f93',.6),steelDark:mix(deep,'#3c4b78',.55),
  mauve:'#8f84c9',mauveLight:'#cbc2f0',violet:'#5b4bd6',pink:'#e9c3e6',
  glow:'#8cecff',warm:'#f1dfa2'};
}

function ogive(c,x,base,width,height,spring=.5){
 // A pointed arch: straight piers to the springing line, then two arcs meeting at the apex.
 const half=width/2,sy=base-height*spring;
 c.moveTo(x-half,base);c.lineTo(x-half,sy);c.quadraticCurveTo(x-half,base-height*.9,x,base-height);
 c.quadraticCurveTo(x+half,base-height*.9,x+half,sy);c.lineTo(x+half,base);
}

function conduit(c,points,width,p,alpha=1){
 // A banded pipe: dark body, lit upper edge and evenly spaced collars.
 const path=()=>{c.beginPath();c.moveTo(points[0][0],points[0][1]);c.bezierCurveTo(points[1][0],points[1][1],points[2][0],points[2][1],points[3][0],points[3][1]);};
 c.lineCap='round';
 path();c.strokeStyle=rgba(p.ink,.5*alpha);c.lineWidth=width+3;c.stroke();
 path();c.strokeStyle=rgba(p.mid,alpha);c.lineWidth=width;c.stroke();
 c.save();c.translate(-width*.18,-width*.2);path();c.strokeStyle=rgba(p.rim,.34*alpha);c.lineWidth=width*.26;c.stroke();c.restore();
 const at=t=>{const u=1-t,a=u*u*u,b=3*u*u*t,d=3*u*t*t,e=t*t*t;return [a*points[0][0]+b*points[1][0]+d*points[2][0]+e*points[3][0],a*points[0][1]+b*points[1][1]+d*points[2][1]+e*points[3][1]];};
 for(let t=.08;t<.95;t+=.11){const [x,y]=at(t),[x2,y2]=at(t+.01),angle=Math.atan2(y2-y,x2-x);c.save();c.translate(x,y);c.rotate(angle);c.fillStyle=rgba(p.ink,.42*alpha);c.fillRect(-2,-width*.62,4,width*1.24);c.fillStyle=rgba(p.rim,.3*alpha);c.fillRect(-2,-width*.62,4,width*.3);c.restore();}
}

function branch(c,x,y,angle,length,width,depth,random){
 // Sea-fan coral: a tapering trunk that forks unevenly.
 const x2=x+Math.cos(angle)*length,y2=y+Math.sin(angle)*length;
 c.lineWidth=width;c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x+Math.cos(angle+.3)*length*.5,y+Math.sin(angle+.3)*length*.5,x2,y2);c.stroke();
 if(depth<=0){c.beginPath();c.arc(x2,y2,width*.9,0,TAU);c.fill();return;}
 const forks=depth>2?2:2+(random()>.6?1:0);
 for(let i=0;i<forks;i++)branch(c,x2,y2,angle+(i-(forks-1)/2)*.62+(random()-.5)*.35,length*(.62+random()*.2),Math.max(1,width*.68),depth-1,random);
}

/** Paint the static backdrop once per size. `left` and `right` are the two playing surfaces. */
export function paintBackdrop(c,w,h,left,right,v){
 const p=seaPalette(v),random=seeded(4107),unit=Math.min(w,h),detail=clamp(v.architecture??.8,0,1);
 // Water column: pale and warm near the surface, saturated in the deep.
 const sea=c.createLinearGradient(0,0,0,h);sea.addColorStop(0,mix(p.light,'#ffffff',.18));sea.addColorStop(.3,p.light);sea.addColorStop(.68,mix(p.light,p.deep,.6));sea.addColorStop(1,p.deep);c.fillStyle=sea;c.fillRect(0,0,w,h);
 // Gouache mottling keeps the gradient from reading as a digital ramp.
 for(let i=0;i<260;i++){const x=random()*w,y=random()*h,r=unit*(.04+random()*.16);c.fillStyle=rgba(random()>.5?'#ffffff':p.deep,.012+random()*.02);c.beginPath();c.ellipse(x,y,r*(1+random()),r*.45,random()*.6-.3,0,TAU);c.fill();}
 // Sunlight enters from the upper left.
 const sun=c.createRadialGradient(w*.16,-h*.12,0,w*.16,-h*.12,h*1.05);sun.addColorStop(0,'rgba(255,255,255,.55)');sun.addColorStop(.35,'rgba(255,255,255,.16)');sun.addColorStop(1,'rgba(255,255,255,0)');c.fillStyle=sun;c.fillRect(0,0,w,h);
 for(let i=0;i<7;i++){const x=w*(-.05+i*.11+random()*.04),spread=w*(.03+random()*.05),lean=h*.42,g=c.createLinearGradient(0,0,0,h*.95);g.addColorStop(0,`rgba(255,255,255,${.16*(v.causticLight??.5)+.03})`);g.addColorStop(1,'rgba(255,255,255,0)');c.fillStyle=g;c.beginPath();c.moveTo(x,0);c.lineTo(x+spread,0);c.lineTo(x+spread*2.6+lean,h);c.lineTo(x+lean,h);c.fill();}

 if(detail>0){
  // Far colonnade of ribbed pointed arches, fading with distance toward the left.
  const base=h*.93;
  for(let i=0;i<5;i++){
   const f=i/4,x=w*(.08+f*.34),width=unit*(.16+f*.07),height=h*(.42+f*.2),alpha=detail*(.16+f*.2);
   c.fillStyle=rgba(p.far,alpha);c.beginPath();ogive(c,x,base,width*1.24,height*1.07);c.closePath();c.fill();
   c.globalCompositeOperation='destination-out';c.fillStyle='rgba(0,0,0,.82)';c.beginPath();ogive(c,x,base,width*.86,height*.9);c.closePath();c.fill();c.globalCompositeOperation='source-over';
   c.fillStyle=rgba(mix(p.light,p.deep,.25+f*.2),.5);c.beginPath();ogive(c,x,base,width*.86,height*.9);c.closePath();c.fill();
   c.strokeStyle=rgba(p.rim,alpha*.8);c.lineWidth=1.2;c.beginPath();ogive(c,x,base,width*1.24,height*1.07);c.stroke();
  }
  // The great arch behind the right-hand surface, with nested ribs like a vaulted nave.
  const ax=right.x+right.w*.52,aw=Math.min(right.w*1.02,h*.95),ah=h*.99,ab=h*1.02;
  c.fillStyle=rgba(p.far,detail*.5);c.beginPath();ogive(c,ax,ab,aw*1.2,ah*1.06,.42);c.closePath();c.fill();
  const hollow=c.createLinearGradient(0,ab-ah,0,ab);hollow.addColorStop(0,mix(p.light,p.deep,.3));hollow.addColorStop(1,mix(p.light,p.deep,.86));c.fillStyle=hollow;c.beginPath();ogive(c,ax,ab,aw*.98,ah*.97,.42);c.closePath();c.fill();
  for(let k=0;k<4;k++){const s=1.2-k*.062;c.strokeStyle=rgba(k%2?p.rim:p.ink,detail*(k%2?.38:.3));c.lineWidth=k===0?3:1.6;c.beginPath();ogive(c,ax,ab,aw*s,ah*(1.06-k*.03),.42);c.stroke();}
  // Ribbed piers carry the arch down to the seabed.
  for(const side of[-1,1]){const x=ax+side*aw*.6,pier=unit*.026;c.fillStyle=rgba(p.far,detail*.7);c.fillRect(x-pier/2,ab-ah*.62,pier,ah*.62);c.fillStyle=rgba(p.rim,detail*.3);c.fillRect(x-pier/2,ab-ah*.62,pier*.22,ah*.62);c.fillStyle=rgba(p.ink,detail*.22);c.fillRect(x+pier*.22,ab-ah*.62,pier*.28,ah*.62);}
  // Vertebra-like knuckles along the outer rib make the stonework feel grown.
  for(const side of[-1,1])for(let k=0;k<9;k++){const t=k/8,y=ab-ah*(.08+t*.5),x=ax+side*aw*.6;c.fillStyle=rgba(p.far,detail*.8);c.beginPath();c.ellipse(x,y,unit*.018,unit*.011,0,0,TAU);c.fill();c.strokeStyle=rgba(p.ink,detail*.32);c.lineWidth=1;c.stroke();c.fillStyle=rgba(p.rim,detail*.45);c.beginPath();c.ellipse(x-unit*.004,y-unit*.004,unit*.008,unit*.003,0,0,TAU);c.fill();}
  // Rose-window hatch high in the arch: rings, spokes and a lit core.
  const hx=ax,hy=h*.3,hr=Math.min(aw*.2,h*.17);
  c.fillStyle=rgba(p.mid,detail*.62);c.beginPath();c.arc(hx,hy,hr*1.12,0,TAU);c.fill();
  c.fillStyle=rgba(p.near,detail*.5);c.beginPath();c.arc(hx,hy,hr*.94,0,TAU);c.fill();
  for(let k=0;k<12;k++){const a=k/12*TAU+.13;c.strokeStyle=rgba(k%2?p.rim:p.ink,detail*.4);c.lineWidth=k%2?1.2:2.4;c.beginPath();c.moveTo(hx+Math.cos(a)*hr*.3,hy+Math.sin(a)*hr*.3);c.lineTo(hx+Math.cos(a)*hr*.94,hy+Math.sin(a)*hr*.94);c.stroke();
   // Tracery lobes between the spokes.
   const b=a+TAU/24;c.fillStyle=rgba(mix(p.light,p.glow,.35),detail*.3);c.beginPath();c.ellipse(hx+Math.cos(b)*hr*.66,hy+Math.sin(b)*hr*.66,hr*.16,hr*.085,b,0,TAU);c.fill();}
  for(const r of[.3,.52,.94,1.12]){c.strokeStyle=rgba(r>.9?p.ink:p.rim,detail*.45);c.lineWidth=r>1?2.4:1.3;c.beginPath();c.arc(hx,hy,hr*r,0,TAU);c.stroke();}
  const core=c.createRadialGradient(hx,hy,0,hx,hy,hr*.34);core.addColorStop(0,rgba(p.warm,detail*.85));core.addColorStop(.6,rgba(p.glow,detail*.4));core.addColorStop(1,rgba(p.glow,0));c.fillStyle=core;c.beginPath();c.arc(hx,hy,hr*.34,0,TAU);c.fill();
  // Conduits leave the hatch and bury themselves in the seabed and the left-hand wall.
  const pw=Math.max(7,unit*.02);
  conduit(c,[[hx-hr*.9,hy+hr*.5],[hx-hr*2.2,hy+hr*1.3],[right.x+right.w*.06,h*.62],[right.x-w*.03,h*.97]],pw,p,detail*.85);
  conduit(c,[[hx+hr*.95,hy+hr*.4],[hx+hr*2.1,hy+hr*1.1],[right.x+right.w*.99,h*.6],[right.x+right.w*.93,h*1.0]],pw*.9,p,detail*.85);
  conduit(c,[[hx-hr*.3,hy+hr*1.05],[hx-hr*.5,h*.6],[hx-hr*1.6,h*.74],[hx-hr*1.3,h*1.0]],pw*.62,p,detail*.6);
  conduit(c,[[left.x-10,h*.2],[left.x+left.w*.16,h*.24],[left.x+left.w*.1,h*.74],[left.x+left.w*.26,h*1.0]],pw*.8,p,detail*.55);
  // Cables sag from above, a few ending in small lit pods.
  for(let i=0;i<9;i++){const x1=w*(.3+random()*.68),x2=x1+w*(random()-.5)*.2,drop=h*(.14+random()*.3);c.strokeStyle=rgba(i%3?p.ink:p.mauve,detail*(.3+random()*.25));c.lineWidth=1+random()*1.4;c.beginPath();c.moveTo(x1,-2);c.bezierCurveTo(x1,drop,x2,drop*1.15,x2,drop*.55);c.stroke();
   if(i%3===0){c.fillStyle=rgba(p.steelDark,detail*.9);c.beginPath();c.ellipse(x2,drop*.55,4,6,0,0,TAU);c.fill();c.fillStyle=rgba(p.warm,detail*.9);c.beginPath();c.arc(x2,drop*.55+3,2,0,TAU);c.fill();}}
 }

 // Seabed: two rock layers with lit crests, a natural arch at lower left and reef growth.
 const ridge=(baseY,rough,seed,colour,crest)=>{const r=seeded(seed),points=[];for(let i=0;i<=48;i++){const f=i/48;points.push([f*w,h*baseY-Math.abs(Math.sin(f*7+seed))*h*rough-(r()-.5)*h*rough*.7-Math.exp(-Math.pow((f-.02)/.09,2))*h*.2-Math.exp(-Math.pow((f-.98)/.07,2))*h*.13]);}
  c.fillStyle=colour;c.beginPath();c.moveTo(0,h);for(const q of points)c.lineTo(q[0],q[1]);c.lineTo(w,h);c.fill();c.strokeStyle=crest;c.lineWidth=2;c.beginPath();points.forEach((q,i)=>i?c.lineTo(q[0],q[1]):c.moveTo(q[0],q[1]));c.stroke();return points;};
 ridge(.93,.03,31,rgba(p.mid,.75),rgba(p.rim,.35));
 // Sea fans and grasses stand between the two rock layers.
 for(let i=0;i<11;i++){const x=w*(.03+random()*.94),y=h*(.955+random()*.03),size=unit*(.035+random()*.05),tone=i%4===0?p.mauve:i%4===1?p.pink:p.near;c.strokeStyle=c.fillStyle=rgba(tone,i%4<2?.7:.85);c.lineCap='round';branch(c,x,y,-Math.PI/2+(random()-.5)*.4,size,Math.max(2,size*.11),3,random);}
 for(let i=0;i<70;i++){const x=random()*w,y=h*(.965+random()*.03),len=unit*(.02+random()*.05),lean=(random()-.5)*len*.9;c.strokeStyle=rgba(i%5?p.near:p.rim,.5+random()*.3);c.lineWidth=1.2+random()*1.6;c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x+lean*.2,y-len*.6,x+lean,y-len);c.stroke();}
 const front=ridge(.985,.018,77,p.near,rgba(p.rim,.5));
 // Flat shadow facets give the foreground rock its cel-painted planes.
 for(let i=2;i<front.length-2;i+=3){const [x,y]=front[i];c.fillStyle=rgba(p.ink,.22);c.beginPath();c.moveTo(x,y+3);c.lineTo(x+w*.03,y+h*.012+3);c.lineTo(x+w*.012,h);c.lineTo(x-w*.02,h);c.fill();}
 // Depth haze and corner falloff.
 const haze=c.createLinearGradient(0,h*.6,0,h);haze.addColorStop(0,rgba(p.deep,0));haze.addColorStop(1,rgba(p.deep,.28));c.fillStyle=haze;c.fillRect(0,0,w,h);
 const corner=c.createRadialGradient(w*.5,h*.42,unit*.4,w*.5,h*.5,Math.hypot(w,h)*.62);corner.addColorStop(0,rgba(p.ink,0));corner.addColorStop(1,rgba(p.ink,.3));c.fillStyle=corner;c.fillRect(0,0,w,h);
}

/** A tile of light and dark specks, drawn over everything as film grain. */
export function createGrain(size=160){
 const tile=document.createElement('canvas');tile.width=tile.height=size;const g=tile.getContext('2d'),image=g.createImageData(size,size),random=seeded(88);
 for(let i=0;i<image.data.length;i+=4){const n=random(),bright=n>.5;image.data[i]=image.data[i+1]=image.data[i+2]=bright?255:8;image.data[i+3]=Math.pow(Math.abs(n-.5)*2,2.2)*150;}
 g.putImageData(image,0,0);return tile;
}

/** A soap-film bubble: milky rim, firm outline and an opaque crescent highlight. */
export function celBubble(c,x,y,r,{alpha=1,tint='#ffffff',pop=0}={}){
 if(alpha<=.01||r<=.5)return;
 if(pop>0){const n=7;c.strokeStyle=rgba('#ffffff',alpha*.9);c.lineWidth=Math.max(1,r*.09);c.lineCap='round';for(let k=0;k<n;k++){const a=k/n*TAU+.3,r1=r*(1+pop*.7),r2=r*(1.18+pop*1.3);c.beginPath();c.moveTo(x+Math.cos(a)*r1,y+Math.sin(a)*r1);c.lineTo(x+Math.cos(a)*r2,y+Math.sin(a)*r2);c.stroke();}return;}
 if(r>3){const body=c.createRadialGradient(x,y,r*.45,x,y,r);body.addColorStop(0,rgba(tint,0));body.addColorStop(.82,rgba(tint,alpha*.1));body.addColorStop(1,rgba(tint,alpha*.34));c.fillStyle=body;c.beginPath();c.arc(x,y,r,0,TAU);c.fill();}
 c.strokeStyle=rgba('#ffffff',alpha*.82);c.lineWidth=Math.max(.9,Math.min(2.2,r*.07));c.beginPath();c.arc(x,y,r,0,TAU);c.stroke();
 if(r<4){c.fillStyle=rgba('#ffffff',alpha*.9);c.beginPath();c.arc(x-r*.3,y-r*.3,Math.max(.6,r*.28),0,TAU);c.fill();return;}
 // Crescent: the region between two offset arcs on the sunlit side.
 c.fillStyle=rgba('#ffffff',alpha*.88);c.beginPath();c.arc(x,y,r*.8,Math.PI*1.04,Math.PI*1.52);c.arc(x+r*.1,y+r*.1,r*.74,Math.PI*1.5,Math.PI*1.06,true);c.closePath();c.fill();
 c.beginPath();c.arc(x+r*.42,y-r*.5,Math.max(.8,r*.07),0,TAU);c.fill();
 // Bounce light on the lower right.
 c.strokeStyle=rgba('#ffffff',alpha*.38);c.lineWidth=Math.max(.8,r*.05);c.beginPath();c.arc(x,y,r*.82,.25,1.15);c.stroke();
}

// Light gathers on a smaller, tauter patch of a high note's membrane.
export function drawFilm(c,x,y,r,tension,alpha,accent=false){
 if(r<2||alpha<.01)return;
 c.save();c.translate(x,y);c.globalAlpha=alpha;
 const rim=accent?'#ffe6ab':'#91f6ff';
 const lens=c.createRadialGradient(0,0,r*.27,0,0,r);
 lens.addColorStop(0,accent?'rgba(67,47,48,.86)':'rgba(4,30,55,.72)');
 lens.addColorStop(.72,accent?'rgba(235,127,68,.65)':'rgba(35,168,186,.35)');
 lens.addColorStop(1,rgba(rim,.6));
 c.beginPath();c.arc(0,0,r,0,TAU);c.fillStyle=lens;c.fill();
 c.lineWidth=Math.max(1,r*.045);c.strokeStyle=rim;c.stroke();
 c.lineCap='round';c.strokeStyle='#ffffff';
 c.lineWidth=Math.max(1.2,r*(.07+tension*.1));
 c.beginPath();c.arc(0,0,r*.81,3.48,5.01-tension*.65);c.stroke();
 c.beginPath();c.arc(r*.32,-r*.71,Math.max(.9,r*.065),0,TAU);c.fillStyle='#ffffff';c.fill();
 c.beginPath();c.arc(0,0,r*.91,.35,1.82);c.lineWidth=Math.max(1,r*.07);
 c.strokeStyle=accent?'#fff3d7':'#c5baff';c.stroke();
 c.restore();
}

/** The three notes held in the current share a gently bowed strand of light. */
export function drawCurrentNotes(c,slots,next,look,noteName){
 const [a,b,d]=slots,span=b.x-a.x;
 c.save();
 const fog=c.createRadialGradient(b.x,b.y,0,b.x,b.y,span*2.35);
 fog.addColorStop(0,rgba(look.seaDeep,.82));fog.addColorStop(.65,rgba(look.seaDeep,.53));fog.addColorStop(1,rgba(look.seaDeep,0));
 c.save();c.translate(b.x,b.y);c.scale(1,.57);c.translate(-b.x,-b.y);
 c.fillStyle=fog;c.fillRect(b.x-span*2.4,b.y-span*2.4,span*4.8,span*4.8);c.restore();
 c.lineCap='round';
 for(const offset of [-2,2]){
  c.beginPath();c.moveTo(a.x-span*.78,a.y+offset);
  c.bezierCurveTo(a.x,a.y+offset*3,b.x-span*.72,b.y+offset,b.x,b.y+offset);
  c.bezierCurveTo(d.x,b.y+offset,d.x,d.y+offset*3,d.x+span*.6,d.y+offset);
  c.strokeStyle=rgba('#baffff',look.bubbleOpacity*(offset<0?.72:.27));c.lineWidth=offset<0?1.25:1;c.stroke();
 }
 for(const s of slots){
  const {x,y,r,active=0}=s;
  const light=c.createRadialGradient(x,y,r*.7,x,y,r*2.05);
  light.addColorStop(0,rgba(active?'#ffcc79':'#5beaff',.48+active*.5));light.addColorStop(1,'rgba(0,160,255,0)');
  c.fillStyle=light;c.globalAlpha=look.bubbleOpacity;c.fillRect(x-r*2.1,y-r*2.1,r*4.2,r*4.2);
  drawFilm(c,x,y,r,s.tension,look.bubbleOpacity,active>.12);
  if(s.i===next){
   c.fillStyle='#ffe9b2';c.beginPath();c.arc(x,y+r+6,2.3,0,TAU);c.fill();
  }
  const name=noteName(s.midi),size=clamp(r*(name.length>2?.56:.72),8,13);
  c.globalAlpha=look.guideContrast;c.font='bold '+size+'px Consolas,monospace';c.textAlign='center';c.textBaseline='middle';
  c.strokeStyle='rgba(0,22,35,.75)';c.lineWidth=2.5;c.strokeText(name,x,y+1);c.fillStyle='#fff';c.fillText(name,x,y+1);
 }
 c.restore();
}

export function drawPop(c,{x,y,r,energy},background){
 c.save();c.translate(x,y);
 // Sample the painted architecture through a narrow magnifying annulus.
 if(background){
  c.save();c.beginPath();c.arc(0,0,r+4,0,TAU);c.arc(0,0,Math.max(0,r-6),0,TAU,true);c.clip('evenodd');
  c.globalAlpha=energy;const k=1+6/Math.max(8,r);
  c.drawImage(background,-x*k,-y*k,c.canvas.clientWidth*k,c.canvas.clientHeight*k);c.restore();
 }
 c.lineCap='round';
 for(const [size,width,colour,alpha] of [[1,5,'#6defff',.27],[1,1.5,'#efffff',.87],[.82,1,'#ffdda9',.7]]){
  c.beginPath();c.arc(0,0,r*size,0,TAU);c.lineWidth=width;c.strokeStyle=rgba(colour,alpha*energy);c.stroke();
 }
 c.fillStyle=rgba('#fff4cc',energy);
 for(let i=0;i<9;i++){
  const angle=i*2.4,d=r*(1.04+.14*Math.sin(i*13));
  c.beginPath();c.arc(Math.cos(angle)*d,Math.sin(angle)*d,1.2+i%3*.48,0,TAU);c.fill();
 }
 c.restore();
}

function ribbon(c,points,widthAt){
 // Fill a tapered band around a centre line.
 const leftSide=[],rightSide=[];
 for(let i=0;i<points.length;i++){const a=points[Math.max(0,i-1)],b=points[Math.min(points.length-1,i+1)],dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy)||1,half=widthAt(i/(points.length-1))/2;leftSide.push([points[i][0]-dy/len*half,points[i][1]+dx/len*half]);rightSide.push([points[i][0]+dy/len*half,points[i][1]-dx/len*half]);}
 c.beginPath();leftSide.forEach((q,i)=>i?c.lineTo(q[0],q[1]):c.moveTo(q[0],q[1]));for(let i=rightSide.length-1;i>=0;i--)c.lineTo(rightSide[i][0],rightSide[i][1]);c.closePath();
}

/** Slow bands of lighter water that bend toward the played position. */
export function drawCurrents(c,f,cx,cy,strength,level,clock){
 for(let i=0;i<9;i++){const phase=i*1.37,base=f.x+(i+.5)/9*f.w,points=[];
  for(let k=0;k<=24;k++){const u=k/24,y=f.y+f.h*u,pull=Math.exp(-Math.pow((y-cy)/Math.max(30,f.h*.35),2));points.push([base+Math.sin(u*4.2+phase+clock*.28)*(10+strength*26)+(cx-base)*pull*.16,y]);}
  ribbon(c,points,u=>Math.sin(u*Math.PI)*(5+(i%3)*5+strength*6));c.fillStyle=rgba('#ffffff',.045+(i%3===0?.035:0)+level*.07);c.fill();}
}

/** Whirlpool: tapered pale arms over darker counter-arms, tighter and faster as it strengthens. */
export function drawVortex(c,r,fraction,clock,shine,p){
 c.fillStyle=rgba(p.deep,.22+shine*.1);c.beginPath();c.ellipse(0,0,r*1.02,r*.8,0,0,TAU);c.fill();
 for(const [arms,tone,scale,offset]of[[3,p.deep,1,.5],[3,'#ffffff',.94,0]])for(let k=0;k<arms;k++){const points=[];for(let j=0;j<=40;j++){const u=j/40,a=u*TAU*(.75+fraction*.75)+k/arms*TAU+offset-clock*(.35+fraction*1.1),rr=r*(.12+u*.86)*scale;points.push([Math.cos(a)*rr,Math.sin(a)*rr*.78]);}
  ribbon(c,points,u=>Math.sin(Math.pow(u,.7)*Math.PI)*r*(.11+fraction*.07));c.fillStyle=rgba(tone,tone==='#ffffff'?.62+shine*.3:.4);c.fill();}
 c.fillStyle=rgba(p.ink,.75);c.beginPath();c.ellipse(0,0,r*.13,r*.1,0,0,TAU);c.fill();c.fillStyle='rgba(255,255,255,.85)';c.beginPath();c.arc(-r*.04,-r*.04,r*.03,0,TAU);c.fill();
}

/** Polyp whose lobe count follows the partial ratio. */
export function drawPolyp(c,r,value,fraction,clock,shine,p){
 const lobes=Math.max(3,Math.round(value*2)+2),squash=.6+fraction*.3,swell=.13+.05*Math.sin(clock*.9);
 const shape=(scale,phase=0)=>{c.beginPath();for(let j=0;j<=96;j++){const a=j/96*TAU,rr=r*scale*(1+swell*Math.sin(a*lobes+phase+clock*.25));const x=Math.cos(a)*rr,y=Math.sin(a)*rr*squash;j?c.lineTo(x,y):c.moveTo(x,y);}c.closePath();};
 shape(.9);c.fillStyle=rgba(p.mauve,.92);c.fill();c.strokeStyle=rgba(p.ink,.85);c.lineWidth=1.6;c.lineJoin='round';c.stroke();
 c.save();c.translate(-r*.04,-r*.05);shape(.62,.4);c.fillStyle=rgba(p.mauveLight,.9+shine*.1);c.fill();c.restore();
 shape(.3,.8);c.fillStyle=rgba(p.violet,.85);c.fill();c.strokeStyle=rgba(p.ink,.6);c.lineWidth=1;c.stroke();
 c.fillStyle=rgba(p.ink,.8);c.beginPath();c.ellipse(0,0,r*.1,r*.1*squash,0,0,TAU);c.fill();
 // Radial folds, one per lobe.
 for(let k=0;k<lobes;k++){const a=(k+.25)/lobes*TAU-clock*.25/lobes;c.strokeStyle=rgba(p.ink,.28);c.lineWidth=1;c.beginPath();c.moveTo(Math.cos(a)*r*.34,Math.sin(a)*r*.34*squash);c.lineTo(Math.cos(a)*r*.8,Math.sin(a)*r*.8*squash);c.stroke();}
 // Pearls circle the rim.
 for(let k=0;k<4;k++){const a=clock*.35+k*TAU/4;celBubble(c,Math.cos(a)*r*1.02,Math.sin(a)*r*1.02*squash,Math.max(2.5,r*.1),{alpha:.9});}
}

/** Jellyfish: three-tone bell, frilled oral arms and trailing tentacles. */
export function drawJelly(c,r,fraction,stretch,clock,pulse,p){
 const wide=r*(.66+fraction*.48),tall=r*(.72-fraction*.12),beat=Math.sin(clock*1.6)*.04;
 // Tentacles sit behind the bell.
 c.lineCap='round';
 for(let k=0;k<11;k++){const x=(k/10-.5)*wide*1.7,points=[];for(let j=0;j<=14;j++){const u=j/14;points.push([x+Math.sin(clock*1.4+k*1.3+u*4)*r*.1*u+stretch*r*.16*u*u,u*r*(.75+.35*Math.sin(k*1.7)**2)]);}
  ribbon(c,points,u=>(1-u)*2.4+.5);c.fillStyle=rgba(k%3?p.ink:p.mauve,.5);c.fill();}
 // Frilled oral arms.
 for(let k=0;k<3;k++){const x=(k-1)*wide*.34,points=[];for(let j=0;j<=18;j++){const u=j/18;points.push([x+Math.sin(clock*1.1+k*2+u*7)*r*.09+stretch*r*.1*u,u*r*(.62+k%2*.14)]);}
  ribbon(c,points,u=>(1-u*.8)*r*.16*(1+.45*Math.sin(u*26+clock*2+k)));c.fillStyle=rgba(p.pink,.86);c.fill();c.strokeStyle=rgba(p.ink,.42);c.lineWidth=1;c.stroke();}
 const bell=()=>{c.beginPath();c.moveTo(-wide,0);c.bezierCurveTo(-wide*1.04,-tall*(.9+beat),-wide*.5,-tall*(1.32+beat),0,-tall*(1.32+beat));c.bezierCurveTo(wide*.5,-tall*(1.32+beat),wide*1.04,-tall*(.9+beat),wide,0);
  const scallops=8;for(let k=0;k<scallops;k++){const x1=wide-(k+.5)/scallops*wide*2,x2=wide-(k+1)/scallops*wide*2;c.quadraticCurveTo(x1,r*.11+Math.sin(clock*2+k)*r*.015,x2,0);}c.closePath();};
 bell();c.fillStyle=rgba(mix(p.light,'#ffffff',.6),.92);c.fill();
 // Shadow band along the lower third, clipped to the bell.
 c.save();bell();c.clip();c.fillStyle=rgba(mix(p.mauve,p.light,.35),.72);c.beginPath();c.ellipse(wide*.12,tall*.1,wide*1.25,tall*.62,0,0,TAU);c.fill();
 c.fillStyle=rgba(mix(p.light,'#ffffff',.6),.92);c.beginPath();c.ellipse(-wide*.05,-tall*.5,wide*1.02,tall*.82,0,0,TAU);c.fill();
 // Four gonads glow through the bell and brighten with the sound.
 for(let k=0;k<4;k++){const a=k/4*TAU+.6,gx=Math.cos(a)*wide*.22,gy=-tall*.62+Math.sin(a)*tall*.2;c.strokeStyle=rgba(p.violet,.55+pulse*.4);c.lineWidth=Math.max(1.5,r*.035);c.beginPath();c.ellipse(gx,gy,wide*.13,tall*.1,a,0,TAU);c.stroke();}
 if(pulse>0){const g=c.createRadialGradient(0,-tall*.6,0,0,-tall*.6,wide*.7);g.addColorStop(0,rgba(p.glow,pulse*.55));g.addColorStop(1,rgba(p.glow,0));c.fillStyle=g;c.fillRect(-wide,-tall*1.4,wide*2,tall*1.5);}
 // Opaque highlight shapes.
 c.fillStyle='rgba(255,255,255,.92)';c.beginPath();c.ellipse(-wide*.42,-tall*.92,wide*.24,tall*.11,-.5,0,TAU);c.fill();c.beginPath();c.ellipse(-wide*.7,-tall*.56,wide*.06,tall*.09,-.2,0,TAU);c.fill();
 c.restore();
 bell();c.strokeStyle=rgba(p.ink,.9);c.lineWidth=1.8;c.lineJoin='round';c.stroke();
}

/** Vent nozzle releasing a stream of bubbles; the stream's length is the tail time. */
export function drawVent(c,start,length,r,clock,pulse,p){
 const bw=r*.95,bh=r*.62;
 c.fillStyle=p.steelDark;c.strokeStyle=rgba(p.ink,.9);c.lineWidth=1.6;c.beginPath();c.roundRect(start-bw,-bh/2,bw,bh,bh*.22);c.fill();c.stroke();
 c.fillStyle=p.steel;c.beginPath();c.roundRect(start-bw,-bh/2,bw,bh*.36,bh*.2);c.fill();
 for(const x of[.28,.62]){c.fillStyle=rgba(p.ink,.55);c.fillRect(start-bw+bw*x,-bh/2,2.5,bh);}
 c.fillStyle=p.steel;c.beginPath();c.roundRect(start-bw*.14,-bh*.68,bw*.26,bh*1.36,3);c.fill();c.stroke();
 c.fillStyle=rgba(p.ink,.85);c.beginPath();c.ellipse(start+bw*.12,0,bw*.06,bh*.46,0,0,TAU);c.fill();
 const count=14;for(let k=0;k<count;k++){const u=((k/count)+clock*.16)%1,x=start+bw*.2+u*length,y=Math.sin(u*9-clock*1.5+k)*r*.2*Math.sin(u*Math.PI)-u*r*.18;celBubble(c,x,y,Math.max(1.6,r*(.2-.13*u)*(1+.35*Math.sin(k*2.4))),{alpha:(1-u*.75)*(.75+pulse*.25)});}
}

/** Glass specimen capsule on the overhead manifold; the lit one sets the release rate. */
export function drawCapsule(c,b,active,clock,p,index){
 const r=b.h/2,cap=Math.max(6,b.h*.32);
 // Drop pipe from the manifold.
 c.fillStyle=p.steelDark;c.fillRect(b.x+b.w/2-3,b.y-9,6,10);c.fillStyle=rgba(p.rim,.5);c.fillRect(b.x+b.w/2-3,b.y-9,2,10);
 c.save();c.beginPath();c.roundRect(b.x,b.y,b.w,b.h,r);c.clip();
 c.fillStyle=rgba('#ffffff',.2);c.fillRect(b.x,b.y,b.w,b.h);
 const level=active?.82:.3,top=b.y+b.h*(1-level);
 c.fillStyle=active?rgba(p.glow,.9):rgba(p.deep,.38);c.beginPath();c.moveTo(b.x,b.y+b.h);c.lineTo(b.x,top);for(let x=0;x<=b.w;x+=4)c.lineTo(b.x+x,top+Math.sin(x*.16+clock*2.2+index)*1.4);c.lineTo(b.x+b.w,b.y+b.h);c.fill();
 if(active)for(let k=0;k<4;k++){const u=(clock*.5+k/4+index*.3)%1;c.fillStyle='rgba(255,255,255,.85)';c.beginPath();c.arc(b.x+cap+((k*37+index*11)%Math.max(1,Math.round(b.w-cap*2))),b.y+b.h-u*b.h*level,1.3,0,TAU);c.fill();}
 c.fillStyle='rgba(255,255,255,.6)';c.fillRect(b.x+cap+3,b.y+b.h*.12,b.w-cap*2-6,Math.max(1.5,b.h*.08));
 c.fillStyle=p.steelDark;c.fillRect(b.x,b.y,cap,b.h);c.fillRect(b.x+b.w-cap,b.y,cap,b.h);c.fillStyle=p.steel;c.fillRect(b.x,b.y,cap,b.h*.38);c.fillRect(b.x+b.w-cap,b.y,cap,b.h*.38);
 c.restore();
 c.strokeStyle=rgba(p.ink,.9);c.lineWidth=1.6;c.beginPath();c.roundRect(b.x,b.y,b.w,b.h,r);c.stroke();
 c.strokeStyle=rgba(p.ink,.5);c.lineWidth=1;for(const x of[b.x+cap,b.x+b.w-cap]){c.beginPath();c.moveTo(x,b.y+1);c.lineTo(x,b.y+b.h-1);c.stroke();}
}

/** Engraved plate carrying a control's name and value. */
export function plate(c,text,x,y,p,{size=8,alpha=1,align='center'}={}){
 c.save();c.font=`600 ${size}px "SFMono-Regular",Consolas,"Liberation Mono",monospace`;c.textAlign=align;c.textBaseline='middle';
 const width=c.measureText(text).width+10,left=align==='center'?x-width/2:align==='right'?x-width+5:x-5;
 c.fillStyle=rgba(p.ink,.56*alpha);c.beginPath();c.roundRect(left,y-size*.85,width,size*1.7,3);c.fill();
 c.fillStyle=rgba('#ffffff',.94*alpha);c.fillText(text,x,y+.5);c.restore();
}
