// Stationary enamel, insulators, glass and machined parts. All distances in
// the little part drawings are local to that part, including its highlights.
import { TAU, clamp, seeded, line } from '../kit.js';

export function layout(w,h) {
  const tall=w<h*1.05, unit=tall?Math.min(w/785,h/1330):Math.min(w/1672,h/941);
  const end=w*(tall?.942:.719), top=h*(tall?.245:.28), depth=h*(tall?.263:.397);
  const black=end*.619, feed=end*.89, pivot=h*(tall?.147:.127);
  const spacing=tall?w*.115:end*.093;
  const lamp=tall ? {x:w*.50,y:h*.811,a:Math.min(w*.325,h*.148),b:h*.148} :
    {x:w*.867,y:h*.46,a:Math.min(w*.105,h*.293),b:Math.min(h*.293,w*.105)};
  const keyY=h*(tall?.585:.853), radius=Math.min(spacing*.433,h*(tall?.040:.057));
  return {w,h,unit,tall,end,top,depth,base:top+depth*.63,black,feed,pivot,lamp,
    anchors:[end*.644,end*.874],spacing,keyY,radius,first:tall?w*.0975:end*.187};
}

export function layer(w,h,dpr,paint) {
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(w*dpr)); canvas.height=Math.max(1,Math.round(h*dpr));
  const c=canvas.getContext('2d'); c.scale(canvas.width/w,canvas.height/h);
  paint(c);
  return canvas;
}
export function fill(c,ink,path) { c.fillStyle=ink; path?c.fill(path):c.fill(); }
export function stroke(c,ink,width,path) { c.lineWidth=width; c.strokeStyle=ink; path?c.stroke(path):c.stroke(); }
function stops(gradient,colours) {
  colours.forEach((ink,i)=>gradient.addColorStop(i/(colours.length-1),ink));
  return gradient;
}
export function grad(c,x,y,X,Y,...inks) {return stops(c.createLinearGradient(x,y,X,Y),inks);}
export function glow(c,x,y,r,...inks) {return stops(c.createRadialGradient(x,y,0,x,y,r),inks);}
export function disc(c,x,y,r,ink,ry=r) {
  c.beginPath();c.ellipse(x,y,r,ry,0,0,TAU);fill(c,ink);
}
function box(c,x,y,w,h,r,ink) {
  c.beginPath(); c.roundRect(x,y,w,h,r); fill(c,ink);
}
function arc(c,x,y,r,a,b,ink,width) {
  c.beginPath();c.arc(x,y,r,a,b);stroke(c,ink,width);
}
export function shadow(c,amount,ink='#201000bb') {
  const size=amount*Math.hypot(c.getTransform().a,c.getTransform().b);
  c.shadowColor=amount?ink:'transparent';c.shadowBlur=size;c.shadowOffsetY=size*.78;c.shadowOffsetX=size*.27;
}
const brass=['#451f05','#9b5418','#edb060','#fff8cd','#ce802b','#9b5411','#713503','#4c2406','#a36122','#e5993d','#341607'];
const steel=['#3a291e','#9e7751','#fff6de','#d6b995','#9d7c60','#755439','#412b1c','#86654c','#302013'];
const metal=(c,x,r,silver=false)=>grad(c,x-r,0,x+r,0,...(silver?steel:brass));
const bevel=(c,r)=>grad(c,-r,-r,r*.84,r,'#371904','#995f2e','#fff5cd','#915419','#381808','#7f4b1a');

// Low-contrast mottling at several scales plus fine grit. The grain is
// baked once at layout time, including the tiny chips along the painted lip.
function stipple(c,w,h,strength,seed) {
  const rng=seeded(seed);
  const tile=document.createElement('canvas');tile.width=tile.height=192;
  const p=tile.getContext('2d'), image=p.createImageData(192,192);
  for(let i=0;i<image.data.length;i+=4){
    const n=rng();
    image.data[i]=n>.5?255:47;image.data[i+1]=n>.5?243:23;image.data[i+2]=n>.5?212:5;
    image.data[i+3]=Math.pow(Math.abs(n-.5)*2,2)*strength;
  }
  p.putImageData(image,0,0);
  c.save();
  for(const f of [1,3.3,12]){
    c.save(); c.scale(f,f); c.globalAlpha=1/Math.sqrt(f); c.fillStyle=c.createPattern(tile,'repeat');
    c.fillRect(0,0,w/f,h/f); c.restore();
  }
  c.restore();
}

function enamel(c,g) {
  const {w,h,tall,unit:u}=g;
  const r=24*u;
  box(c,0,0,w,h,r,grad(c,0,0,w*.32,h,'#877452','#bcae83','#b6ad87','#817450','#d7ccab'));
  box(c,4*u,5*u,w-9*u,h-12*u,r,glow(c,w*.38,h*.33,w*.81,'#c9c5a2','#b6b18e','#a59c76','#948564'));
  stroke(c,'#eee1bf',2*u);
  const rng=seeded(876);
  for(let i=0;i<3700;i++){
    const vertical=i%3===0,side=rng()>.5;
    const at=rng()*(vertical?h:w),edge=5*u+Math.pow(rng(),5)*u*22;
    const x=vertical?(side?edge:w-edge):at,y=vertical?at:(side?edge:h-edge);
    const n=u*rng()*9;
    c.fillStyle=rng()<.55?'#82512f61':side?'#fff5d891':'#fff5d855';
    c.fillRect(x,y,vertical?1.3*u:n,vertical?n:1.7*u);
  }
  for(const x of [0,w])for(const y of [0,h]){
    for(let i=0;i<480;i++){
      const d=rng()**3*u*60, a=rng()*TAU;
      c.fillStyle=rng()<.5?'#431e0b66':'#a8632255';
      c.fillRect(x+d*Math.sin(a),y+d*Math.cos(a),rng()*3*u,rng()*2*u);
    }
  }
  c.save();
  c.translate(w*(tall?.059:.039),h*(tall?.033:.058));c.scale(u,u);
  c.lineJoin='bevel';
  // Narrow, square-ended transfer lettering, with a little exposed enamel.
  const letters={
    T:'M0 0H18 M9 0V63',E:'M17 0H2V61H18 M2 28H15',L:'M2 -2V61H18',
    M:'M0 63V0L10 39L20 0V63',R:'M2 63V0H10Q17 0 17 8V21Q17 29 10 29H2 M9 29L18 63',
    Y:'M0 -2L9 31L18 -2 M9 30V63'
  };
  for(const ch of 'TELEMETRY'){
    stroke(c,'#24170e',5.5,new Path2D(letters[ch]));
    c.fillStyle='#b1aa8688';
    for(let i=0;i<20;i++)c.fillRect(rng()*20,rng()*63,1+rng(),rng()*1.8);
    c.translate(ch==='M'?33:30,0);
  }
  c.restore();
  stipple(c,w,h,21,4);
}

function screw(c,x,y,r,angle) {
  c.save();c.translate(x,y);c.rotate(angle);c.scale(r,r);
  disc(c,.02,.11,1.15,'#1c0b05ad');
  disc(c,0,0,1,bevel(c,1));
  disc(c,0,0,.885,glow(c,-.41,-.49,1.39,'#ffedbc','#b67935','#66320c','#321503'));
  arc(c,0,0,.78,3.52,4.85,'#ffffdf',.049);
  line(c,[[-.92,.09],[.92,.09]],'#dfa964',.205);
  line(c,[[-.96,-.02],[.96,-.02]],'#281408',.192);
  c.restore();
}
function bearing(c,x,y,u,sign) {
  c.save(); c.translate(x,y); c.scale(u*sign,u);
  const plate=new Path2D('M-52 -30Q-26 -43 -14 -60Q2 -78 19 -55Q26 -39 58 -15Q105 20 73 57Q62 70 34 63Q23 60 4 68C-58 84 -98 -1 -52 -30Z');
  shadow(c,22); fill(c,'#39220f',plate); shadow(c,0);
  c.translate(0,-5);fill(c,grad(c,-78,-50,20,45,'#4e2c0d','#6f5132','#2f2012','#21150e'),plate);
  stroke(c,bevel(c,70),2.2,plate);
  for(let r=51;r>32;r-=6){disc(c,0,0,r,bevel(c,r));disc(c,0,0,r-2,'#402209');}
  screw(c,6,-46,13,1.02);screw(c,59,37,12,.84);
  c.restore();
}
function curl(c,g) {
  const {end,top,depth,unit:u,tall}=g;
  const height=tall?depth*.21:depth*.54;
  c.save();c.translate(end,top+depth*.96);c.scale(tall?.63*u:u,height/204);
  box(c,-76,-112,156,326,42,'#eee1b7');
  box(c,-75,-115,153,325,42,grad(c,-75,0,78,0,'#391d08','#120902','#291507'));
  const fold=new Path2D('M-156 -66 Q-148 176 64 199 Q-36 155 -21 -56 Z');
  shadow(c,26);fill(c,grad(c,-116,115,-31,30,'#efc69c','#b67a48','#44210a'),fold);shadow(c,0);
  c.clip(fold);
  for(let i=-10;i<18;i++){
    const x=i*16;
    c.beginPath();c.moveTo(x,-45);c.quadraticCurveTo(x,146,x*.58+132,212);
    stroke(c,'#853d2366',1);
    line(c,[[-170,x],[80,x+16]],'#8b431f66',1);
  }
  c.restore();
}

function glass(c,{x,y,a,b}) {
  c.save();c.translate(x,y); c.scale(a/250,b/250);
  shadow(c,24);disc(c,0,0,291,'#221209');shadow(c,0);
  disc(c,0,-5,287,bevel(c,289));
  disc(c,0,-5,283,grad(c,0,-280,0,270,'#453027','#1d130f','#100905','#261309'));
  arc(c,0,-5,279,3.81,4.96,'#ffe9ca88',2);
  arc(c,0,-5,273,4.52,4.84,'#fff2e3aa',3);
  for(const i of [-1,1])for(const j of [-1,1])screw(c,i*133,j*230-4,13,-.81*i*j);
  disc(c,0,0,252,grad(c,0,-252,0,252,'#87644b','#241007','#7a340d','#190902'));
  disc(c,0,0,247,glow(c,8,-20,265,'#b14204','#812302','#541502','#311002','#1a0804'));
  c.save(); c.clip();
  const rng=seeded(991);
  for(let i=0;i<230;i++){
    const x=rng()*160-80,y=rng()*120-60,angle=rng()*TAU;
    arc(c,x,y,156+rng()*99,angle,angle+rng()*.79,i%2?'#ff94320c':'#11030018',rng()**3*9+.3);
  }
  disc(c,-137,-167,187,glow(c,-137,-167,187,'#ffe2ca3c','#ffe2ca00'));
  disc(c,146,158,140,glow(c,146,158,140,'#ff750489','#ea5f0000'));
  // Specular caustics and the two bent lead-ins behind the hot wire.
  for(let i=0;i<94;i++){
    const side=i%2?0:Math.PI,theta=side+rng()*1.38;
    arc(c,-1,0,223+rng()*24,theta,theta+rng()*.42,i%2?'#ff7e1131':'#ffce9b12',rng()*3);
  }
  for(const sign of [-1,1]){
    const post=new Path2D('M'+sign*19+' 151 Q'+sign*38+' 42 '+sign*102+' 22');
    stroke(c,'#3a110b',4,post);stroke(c,'#ff7611aa',2,post);
  }
  disc(c,-7,179,97,glow(c,-7,179,97,'#ff9318aa','#ff660000'));
  box(c,-30,130,60,83,15,grad(c,-30,0,30,0,'#431400','#ff9c1b','#7e2d07','#aa4102','#f58214','#431400'));
  for(const x of [-15,15]){line(c,[[x,130],[x,193]],'#421707',7);line(c,[[x-2,130],[x-2,193]],'#ff9a29',2);}
  for(let i=0;i<4;i++)disc(c,0,207-i*5,66-i*2,i%2?'#1d0e08':'#a44509',9);
  for(let i=0;i<3500;i++){
    const x=rng()*500-250,y=rng()*500-250;
    disc(c,x,y,.19+rng()**5*1.25,i%3?'#ffac453f':'#fff0c829');
  }
  c.rotate(-.62);c.scale(1,.275);
  disc(c,9,-682,102,'#ffe4dc23',47);disc(c,-6,-690,67,'#ffddce77',29);
  disc(c,29,-707,35,'#fff1eb82',17);disc(c,-78,-685,13,'#fff4e77f',13);
  line(c,[[-33,-726],[-36,-648]],'#51280f88',6);
  c.restore();c.restore();
}

function keycap(c,value,pressed) {
  c.translate(86,87);
  const red=value===2;
  const d=pressed?6:value?0:5;
  shadow(c,pressed?6:17);disc(c,0,5,51,'#311808');shadow(c,0);
  disc(c,0,2,50,grad(c,0,-49,0,52,'#6d3b17','#2d1507','#f8ba6e','#512400'));
  disc(c,0,d,48,'#311604');
  c.translate(0,d-5);
  disc(c,0,0,47,red?grad(c,0,-48,0,48,'#ffbb96','#b32b12','#751200'):grad(c,0,-48,0,48,'#ffebc2','#e3af6e','#9b581f'));
  disc(c,0,0,44,red?glow(c,9,29,83,'#d54629','#a7230b','#6a1004'):value?
    glow(c,12,31,86,'#f4d3a5','#e3bb86','#cca06f'):
    glow(c,10,45,94,'#f6dfb7','#c08b57','#62310c'));
  arc(c,0,0,44,value?3.56:.37,value?4.78:2.5,'#fff3ccbc',1.9);
  arc(c,0,0,41,value?3.87:.76,value?4.13:1.35,'#fff4e5bf',1.15);
  if(!value)disc(c,0,1,4,'#56321288');
  c.save();c.beginPath();c.arc(0,0,44,0,TAU);c.clip();c.translate(-48,-48);stipple(c,96,96,24,17);c.restore();
}

function roller(c) {
  c.translate(87,56);
  shadow(c,23);box(c,-35,-30,72,435,12,'#472402');shadow(c,0);
  box(c,-33,0,66,380,4,metal(c,0,34));
  for(const end of [0,380]){
    c.save();c.translate(0,end);if(end)c.scale(1,-1);
    for(const [r,y,h] of [[31,-43,22],[41,-34,21],[50,-18,33]]){
      disc(c,0,y,r,metal(c,0,r),10);box(c,-r,y,r*2,h,1,metal(c,0,r));
      disc(c,0,y+h,r,'#381700',8);arc(c,0,y+h,r,Math.PI,TAU,'#ffffff11',1);
      c.beginPath();c.ellipse(0,y,r,10,0,Math.PI,TAU);stroke(c,'#fff3c891',2);
    }
    c.restore();
  }
  const rng=seeded(241);
  for(let i=0;i<740;i++){
    c.fillStyle=i%2?'#fffbe047':'#411a0050'; c.fillRect(rng()*62-31,rng()*338+19,rng()*3,rng()*1.7);
  }
}
export function build(g,dpr) {
  const {w,h,lamp,anchors,pivot,unit:u}=g;
  const chassis=layer(w,h,dpr,c=>{
    enamel(c,g);
    glass(c,lamp);
    curl(c,g);
    anchors.forEach((x,i)=>bearing(c,x,pivot,u,i?1:-1));
  });
  const density=clamp(u*dpr*1.4,.8,2);
  const keys=Array.from({length:6},(_,i)=>layer(172,194,density,c=>keycap(c,i%3,i>=3)));
  return {chassis,keys,roller:layer(174,512,density,roller)};
}

export function controls(c,g,parts,pattern,pressed,current,bpm) {
  const {w,h,unit:u,first,keyY,spacing,radius:r,tall,end,top,depth}=g;
  const k=u*(tall?.68:1);
  c.drawImage(parts.roller,end-87*k,top-depth*56/380,174*k,depth*512/380);
  c.save();
  c.translate(tall?w*.784:w*.054,tall?h*.059:keyY); c.scale(u*.91,u);
  fill(c,'#241608',new Path2D('M-47 7L-35 -16L-23 7Z'));
  c.font='bold 45px Georgia, serif';c.fillStyle='#241608';c.fillText(bpm,0,10);c.restore();
  const f=r/49;
  pattern.forEach((v,i)=>{
    const x=first+spacing*i,hot=current===i||pressed.has(i);
    c.drawImage(parts.keys[v+(hot?3:0)],x-86*f,keyY-87*f,172*f,194*f);
    if(hot){
      disc(c,x,keyY,r,glow(c,x,keyY,r,'#ffb655bd','#ffaf3833'));
      arc(c,x,keyY,r*.88,1.1,2.1,'#fff8cd',2*f);
    }
  });
}

// The centre pivots stay bolted down. A counterweight rotates against each
// stroke, while the telescoping second link reaches the actual ink position.
export function arm(c,g,i,x,y,lift,active) {
  const {unit:u,pivot,anchors,top,depth}=g,ax=anchors[i],dir=i?1:-1;
  const elbowX=ax+(x-ax)*.57+dir*16*u-(i?13:0)*u+lift*dir*14*u;
  const elbowY=top+depth*.029-18*u*lift;
  c.save(); c.translate(ax,pivot);c.scale(u,u);
  c.save();c.scale(dir,1);c.rotate((g.tall?.065:-.095)+lift*.18+dir*(x-ax)*.00019/u);
  const reach=Math.min((i?g.w-ax:ax)/u-(g.tall?62:0),g.tall?211:(i?173:211));
  shadow(c,29);box(c,0,-10,reach,20,6,grad(c,0,-10,0,10,...brass));
  c.translate(reach,0);box(c,-54,-60,108,72,13,metal(c,0,54));shadow(c,0);
  disc(c,0,-53,54,metal(c,0,54),23);
  for(let j=0;j<22;j++){
    c.beginPath();c.ellipse(0,-51+j*3,54,22,0,Math.PI,TAU);
    stroke(c,j%3?'#50280150':'#fff1c576',.75);
  }
  disc(c,0,12,54,grad(c,-45,-1,13,51,'#401c07','#7e470f','#4e2301'),28);
  stroke(c,'#391700',1.4);c.restore();
  disc(c,0,0,36,bevel(c,37));disc(c,0,0,29,metal(c,0,29));
  c.restore();
  function link(X,Y,X2,Y2,upper) {
    const length=Math.hypot(X2-X,Y2-Y)/u;
    c.save(); c.translate(X,Y); c.rotate(Math.atan2(X-X2,Y2-Y)); c.scale(u,u);
    const r=upper?16:9;
    shadow(c,upper?16:10);
    box(c,-r,-r,r*2,length+r-(upper?0:35),r,upper?grad(c,-16,0,16,0,'#241411','#fff4dd','#b99a80','#836853','#b59c82','#462907'):metal(c,0,r,!i));
    shadow(c,0);
    if(upper){
      for(let j=42;j<length-18;j+=18)disc(c,0,j,1.7,'#5e3720');
      screw(c,0,0,16,-.32);
    }else{
      const neck=Math.max(23,length-61);
      box(c,-14,neck-10,28,23,3,metal(c,0,14));
      for(let j=0;j<6;j++)line(c,[[-13,neck-8+j*3],[13,neck-4+j*3]],'#522400aa',1);
      const tip=new Path2D();tip.moveTo(-8,neck+13);tip.lineTo(8,neck+13);tip.lineTo(1,length+1);tip.closePath();
      fill(c,grad(c,-8,0,8,0,i?'#3a0703':'#120b0a',i?'#c74517':'#756456',i?'#741907':'#130d08'),tip);
      disc(c,0,0,18,bevel(c,18));disc(c,0,0,13,'#fff0b1');
      disc(c,0,0,11,glow(c,-5,-7,17,'#ffdabf','#630620','#280111','#dc2141'));
      disc(c,-4,-5,2.8,'#fff4dd');
      if(active)disc(c,0,0,31,glow(c,0,0,31,'#ffca74bb','#ffa90000'));
    }
    c.restore();
  }
  link(ax,pivot,elbowX,elbowY,true);link(elbowX,elbowY,x,y,false);
}
