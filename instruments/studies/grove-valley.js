// A cutaway in oblique projection. The trees, terraces and stones are grown
// from a fixed seed. Only the sky, reflections and inhabitants move each frame.
import {clamp, seeded, lerp} from '../kit.js';
const {sin,cos,PI,max,min,round,sqrt}=Math;
export function light(c,x,y,r,col) {
  const g=c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,col);g.addColorStop(1,col.slice(0,7)+'00');
  c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r);
}
export function ramp(c,y,h,...colors) {
  const g=c.createLinearGradient(0,y,0,y+h);
  colors.forEach((col,i)=>g.addColorStop(i/(colors.length-1),col));
  return g;
}
function cut(c,color,...p) {
  c.beginPath();c.moveTo(p[0],p[1]);
  for(let i=2;i<p.length;i+=2)c.lineTo(p[i],p[i+1]);
  c.closePath();c.fillStyle=color;c.fill();
}
function canvas(w,h) {
  const e=document.createElement('canvas');e.width=Math.ceil(w);e.height=Math.ceil(h);
  return e.getContext('2d',{willReadFrequently:true});
}
function tint(rgb,k,amber=0) {
  return 'rgb('+[16,8,0].map((d,i)=>min(255,max(0,round(((rgb>>d)&255)*k+amber*[1,.64,.22][i])))).join(',')+')';
}
// Each tile has a top, a cool face and a narrow facet facing the sun. The
// little strip of reflected light on the west face separates dark neighbours.
const tiles=new Map();
function material(rgb) {
  if(tiles.has(rgb))return tiles.get(rgb);
  const c=canvas(48,48);
  cut(c,tint(rgb,.74),0,6,35,9,35,48,0,44);
  cut(c,tint(rgb,1.08,17),35,9,48,3,48,41,35,48);
  cut(c,tint(rgb,1.23,22),0,6,13,0,48,3,35,10);
  cut(c,tint(rgb,.51),0,42,35,45,35,48,0,44);
  cut(c,tint(rgb,1.39,29),34,9,36,9,36,46,34,47);
  tiles.set(rgb,c.canvas);return c.canvas;
}
export function box(c,x,y,size,color,h=size) {
  c.drawImage(material(color),x-size*.5,y-h*.5,size,h);
}
function blockLine(c,x,y,xx,yy,r,R,palette,rand){
  const count=Math.ceil(Math.hypot(xx-x,yy-y)/max(1,min(r,R)*.58));
  for(let i=0;i<=count;i++){
    const f=i/count,d=lerp(r,R,f);
    box(c,lerp(x,xx,f),lerp(y,yy,f),d*1.2,palette[round(rand()*(palette.length-1))],d);
  }
}
const leaves=[0x28371e,0x4c551f,0x77802d,0x9b932c,0xcd9924];
const grass=[0x373f1d,0x575e23,0x737127,0x9f8e29,0xd5a835];
const stone=[0x4f373b,0x6c5351,0x85615a,0x9b6960,0xc18769];
const plum=[0x462a36,0x753140,0xad5051,0xe87166,0xfbaa7a];
const bark=[0x331f23,0x492622,0x663629,0x794331];

// A moved singer grows a new mossy branch. Keep the seed tied to the
// performer so its wood and leaves stay attached through a gesture.
export function perch(c,x,y,d,i,night){
  const rand=seeded(791+i),base=y+d*[.32,.42,0,.35][i];
  const reach=max(0,665-base),sign=i===1?1:-1;
  c.save();
  c.globalAlpha=1-.35*night;
  if(reach>0){
    const root=x+sign*d*.48;
    blockLine(c,root,base+reach+d*.18,root,base+reach*.2,d*.17,d*.08,bark,rand);
    blockLine(c,root,base+reach*.2,x,base,d*.1,d*.07,bark,rand);
    for(let j=1;j<=3;j++){
      const side=j%2?1:-1,at=base+reach*(.17+j*.22);
      if(at-base<d*.29)continue;
      blockLine(c,root,at,root+side*d*.24,at-d*.12,d*.065,d*.04,bark,rand);
      tuft(c,root+side*d*.24,at-d*.13,d*.16,d*.07,grass,rand,17);
    }
  }
  for(let n=-4;n<=4;n++){
    const dx=n*d*.119,dy=d*(.082+rand()*.034);
    box(c,x+dx,base+dy,d*.17,bark[1+Math.floor(rand()*3)],d*.18);
    tuft(c,x+dx,base+dy-d*.09,d*.082,d*.046,grass,rand,8);
  }
  c.restore();
}
function tuft(c,x,y,r,size,palette,random,n=75) {
  for(let i=0;i<n;i++){
    const a=random()*6.283,b=sqrt(random()),dx=cos(a)*b,dy=sin(a)*b;
    const shade=round(4*clamp(.39+.32*dx-.33*dy+.49*(random()-.43)));
    const d=size*(.69+random()*.82);
    box(c,x+dx*r,y+dy*r*.76,d,palette[shade],d*(.78+.45*random()));
  }
}
function flower(c,x,y,d,rand,col){
  box(c,x,y-d*1.6,d*.46,0x617028,d*3.5);
  for(let k=0;k<2;k++)box(c,x+(k-.5)*d*1.36,y-d*(.58+k*.54),d,0x8b8d25,d*.66);
  for(let j=0;j<5;j++) {
    const a=j*1.257;
    box(c,x+cos(a)*d*.7,y-d*3.38+sin(a)*d*.56,d*.88,col[j%col.length]);
  }
  box(c,x,y-d*3.44,d*.63,0xf5b647);
}
export function river(v,f){
  const {w,portrait}=v;
  return {centre:w*((portrait?.864:.829)-f*(portrait?.214:.091)+sin(f*7.2-.75)*.043),half:w*((portrait?.043:.024)+f*(portrait?.331:.246))};
}
function mountains(c,v,rand){
  const {w}=v;
  const hills=[0x80577b,0x764b6c,0x684363,0x4b3b51,0x3d3440];
  for(let k=0;k<5;k++){
    const dx=3+k*.41;
    for(let x=0;x<w+dx;x+=dx){
      const u=x/w;
      const y=round((182+42*k-50*cos(u*10+k*.63)-22*sin(u*19+k*1.4)-
        13*sin(u*30+k)+76*Math.exp(-((u-.79)**2)*77))/dx)*dx;
      const rgb=hills[k];
      c.fillStyle=tint(rgb,1,rand()*8);c.fillRect(x,y,dx+1,max(0,423-y));
      for(let j=0;j<6;j++){
        const Y=y+rand()*(16+9*k)-rand()*12;
        c.fillStyle=tint(rgb,.91+rand()*.31,rand()*44);
        c.fillRect(x,Y,dx*1.23,dx*(1+rand()*2));
      }
    }
    c.fillStyle=ramp(c,105+k*36,239,'#f8ada000','#f6a68458','#efa884cb');
    c.globalCompositeOperation='source-atop'; c.fillRect(0,120+k*36,w,310); c.globalCompositeOperation='source-over';
  }
  // The gap in the orchard opens onto the first bend in the brook.
  c.fillStyle=ramp(c,357,555,'#a77d40','#a69839','#6c7329','#333719','#1a2020');
  c.fillRect(0,365,w,550);
  for(let i=0;i<70;i++){
    const x=w*rand(),y=355+rand()*116;
    if(x>w*.76&&x<w*.91)continue;
    const size=11+rand()*18;
    c.fillStyle='#65382b99';c.fillRect(x-3,y-size,5,size);
    tuft(c,x,y-size*1.19,size,size*.25,leaves,rand,42);
  }
  for(let k=0;k<6;k++){
    const x=w*(.31+.086*k),y=387+27*cos(k*.68),d=(v.portrait?29:47)*(1+.27*rand());
    cut(c,'#461f314d',x,y,x+18,y,x-w*.22,y+12,x-w*.24,y+12);
    blockLine(c,x,y,x-d*.09,y-d*1.38,d*.21,d*.13,bark,rand);
    for(let i=-1;i<=1;i++) {
      const xx=x+i*d*.64, yy=y-d*(1.42+.35*rand());
      blockLine(c,x,y-d*.68,xx,yy,8,4,bark,rand);
      tuft(c,xx,yy,d*.68,d*.28,leaves,rand,51);
      tuft(c,xx,yy-d*.18,d*.59,d*.147,plum,rand,30);
    }
  }
}
function meadow(c,v,rand) {
  const {w}=v;
  for(let j=0;j<20;j++) {
    const x=w*rand(),y=391+rand()*399;
    cut(c,'#47242a2b',x,y,x+6,y+15,x-w*.32,y+63,x-w*.34,y+55);
  }
  light(c,w*.546,509,w*.291,'#ffcd42bf');
  for(let i=0;i<w*8.1;i++) {
    const q=rand(),x=w*rand(),y=370+q*530;
    const lum=clamp(.83-q*.72+.17*sin(29*x/w+q*10)+.53*(rand()-.53));
    const d=2.4+q*8;
    if(i%3===1)box(c,x,y,d,grass[round(lum*4)],d*(1+rand()*1.71));
    else {c.fillStyle=tint(grass[round(lum*4)],1+rand()*.15);c.fillRect(x,y,d*.77,d*(1+rand()*.71));}
  }
  // Water is drawn between two independent banks in perspective.
  for(let j=0;j<=128;j++){
    const q=j/128,{centre:m,half:d}=river(v,q);
    const w=d+4*rand();
    c.fillStyle=tint(0x735170,.66+rand()*.39+(1-q)*.34);
    c.fillRect(m-w,365+q*540,w*2,5);
    for(let i=0;i<4;i++){
      const x=m+(rand()-.5)*1.89*d;
      c.fillStyle=rand()>.4?'#f0a3796d':'#412d51a6';
      c.fillRect(x,366+q*540,4+rand()*d*.16,.85+q*2);
    }
  }
  for(let j=0;j<72;j++){
    const q=j/72,{centre:m,half:d}=river(v,q),y=365+q*540;
    const s=4+q*14;
    for(const side of [-1,1]){
      const x=m+side*(d+rand()*s);
      for(let n=0;n<4;n++)box(c,x+side*n*s*.7,y-rand()*s,s*1.53,grass[round(rand()*3)],s*(1+rand()*1.8));
      if(rand()>.72) {
        for(let n=0;n<6;n++) {
          const xx=x+rand()*s*1.64,ht=(2+rand()*4)*s;
          box(c,xx,y-ht*.5,s*.27,leaves[round(rand()*3)],ht);
          if(n%3===1)box(c,xx,y-ht,s*.48,0x894334,s*1.49);
        }
      }
    }
    if(j%8===0 || j%11===0) {
      const xx=m+(rand()-.5)*1.62*d;
      c.fillStyle='#391c36a8';c.fillRect(xx-s*2,y,s*3.85,s*.85);
      for(let i=0;i<3;i++)box(c,xx+(i-1)*s,y-s*.41,s*1.53,stone[1+i],s);
    }
  }
  for(let i=0;i<7;i++) {
    const x=w*(.185+i*.066),y=470+125*sin(i*.74)**2;
    for(let j=0;j<12;j++)flower(c,x+rand()*52,y+rand()*35,3+rand()*2.39,rand,i%3?[0xd77a81,0xf4b188]:[0xbd77a3,0x9360a1]);
  }
}
function tree(c,v,rand) {
  const {w,portrait}=v;
  const sx=w*(portrait?.105:.119),scale=min(1,w/1125);
  const width=131*scale+41;
  // Bark grows in offset columns. Sunward blocks have a warm bevel.
  function bough(x0,y0,x1,y1,r0,r1){
    const n=max(2,Math.ceil(Math.hypot(x1-x0,y1-y0)/14));
    for(let i=0;i<=n;i++){
      const q=i/n,x=lerp(x0,x1,q),y=lerp(y0,y1,q),r=lerp(r0,r1,q);
      const vertical=Math.abs(x1-x0)<Math.abs(y1-y0);
      const steps=max(2,round(r/13)),d=r/steps;
      for(let j=0;j<steps;j++){
        const shade=clamp(j/steps*.88+.4*(rand()-.55)+.13*sin(.82*j+i*.4));
        const color=tint(0x67412e,.43+shade*.75,Math.max(0,shade-.59)*201);
        const off=(j-(steps-1)*.5)*d;
        const xx=vertical?x+off:x, yy=vertical?y:y-off;
        c.fillStyle=color;c.fillRect(xx-d*.6,yy-d*.5,vertical?d*1.12:22,vertical?25:d*1.2);
        c.fillStyle='#25131a55';c.fillRect(xx-d*.6,yy-d*.5+1,1.38,vertical?21:d);
        c.fillStyle=shade>.66?'#ffaf438c':'#b7784c45'; c.fillRect(xx-d*.43,yy-d*.51,vertical?d:18,1.9);
      }
    }
  }
  bough(sx,490,sx-width*.27,200,width,width*.84);
  bough(sx-width*.27,200,sx*.68,-30,width*.83,width*.66);
  bough(sx-width*.17,203,w*.242,74,width*.69,width*.39);
  bough(w*.242,74,w*.483,40,width*.39,width*.122);
  bough(w*.483,40,w*.565,-16,width*.16,width*.085);
  bough(sx,405,w*.202,portrait?299:336,width*.49,width*.226);
  bough(w*.202,portrait?299:336,w*.359,portrait?291:322,width*.226,width*.106);
  bough(w*.347,portrait?292:320,w*.392,portrait?266:279,width*.092,width*.037);
  bough(sx,481,w*.21,531,width*.94,width*.444);
  bough(w*.21,531,w*.356,691,width*.444,width*.126);
  for(let i=0;i<48;i++){
    const x=rand()*w*.54,y=35+rand()*74-119*x/w+47*sin(21*x/w);
    tuft(c,x,y,29+81*rand(),12+14*scale,leaves,rand,35);
  }
  for(let i=0;i<4;i++)tuft(c,w*(.397+i*.019),281+18*sin(i*1.8),23,14,leaves,rand,16);
  for(let i=0;i<20;i++){
    const x=rand()*w*.302;
    tuft(c,x,401+153*x/(w*.302)+rand()*78,41,11,leaves,rand,34);
  }
  for(let i=0;i<20;i++){
    const x=w*rand()*.375,y=691+117*rand();
    const r=rand()*32+21;
    box(c,x,y,r,stone[round(rand()*3)],1.21*r);
    tuft(c,x,y-r*.59,r*.67,r*.28,grass,rand,20);
  }
}
function closeBank(c,v,rand) {
  const {w}=v;
  for(let i=0;i<92;i++){
    const x=rand()*w*.49,y=633+rand()*230;
    const d=5+rand()*10;
    tuft(c,x,y,d*1.62,d*.86,grass,rand,10);
    if(i%3!==0)flower(c,x,y,d,rand,x<w*.2?[0x9c6287,0xca7491]:[0xffbd88,0xff836a]);
  }
  const x=w*v.frog[0], y=v.frog[1]*900+(v.portrait?57:66);
  for(let i=-3;i<=3;i++){
    box(c,x+21*i,y+7*cos(i),28,stone[(i+4)%4],53);
    tuft(c,x+21*i,y-26+7*cos(i),15,8,grass,rand,18);
  }
  for(let j=0;j<30;j++){
    const xx=w*rand(), yy=857+rand()*79;
    tuft(c,xx,yy,45,18,grass,rand,42);
  }
  c.fillStyle=ramp(c,706,194,'#160d2000','#29162477','#130d1be8');c.fillRect(0,706,w,194);
}
// All scene and hit coordinates use a 900 unit view height.
export function valley(width,height){
  const w=width/height*900,portrait=w<870;
  const v={w,portrait,frog:[.653,.683]};
  const scale=min(1.2,sqrt(1380000/(w*900)));
  const c=canvas(w*scale,900*scale);
  c.scale(scale,scale);
  const rand=seeded(474);
  mountains(c,v,rand);
  meadow(c,v,rand);
  for(let i=0;i<170;i++){
    const f=rand(),m=river(v,f),x=m.centre+m.half*(.7+rand()*.29)*(rand()>.5?1:-1),y=370+f*536;
    if(i%4===0)box(c,x,y,11+16*f,stone[i%4],6+15*f);
    else box(c,x,y,4+8*f,grass[i%4],3+2*f);
  }
  for(let j=0;j<41;j++) {
    const x=w*(.32+rand()*.402),y=441+155*rand();
    for(let i=0;i<6;i++)flower(c,x+rand()*31,y+rand()*13,2.5+rand()*1.74,rand,j%3?[0xff9b77,0xffb971]:[0xa75b89,0xd687a8]);
  }
  c.fillStyle=ramp(c,359,211,'#632f4a93','#b46a3944','#e2994100');c.fillRect(0,360,w,214);
  c.globalCompositeOperation='source-atop';light(c,w*.79,180,346,'#ff9965cb');c.globalCompositeOperation='source-over';
  tree(c,v,rand);closeBank(c,v,rand);
  c.globalCompositeOperation='source-atop';
  light(c,w*.78,222,512,'#ffac4e56');
  light(c,w*.33,410,267,'#ffac301f');
  c.globalCompositeOperation='source-over';
  return {...v,art:c.canvas};
}

// The light is a field over the landscape. Sun and moon travel on separate
// arcs, with the ridge occluding them at sunset. The stream follows the same
// centre line as its banks, including at the narrow portrait bend.
export function weather(c,v,time,a) {
  const {w}=v;
  const t=time,evening=clamp((a.hour-18.9)/2.38),day=clamp((18.54-a.hour)/3.5);
  const warmth=a.afterglow;
  const sx=w*(.588+.217*clamp((a.hour-14)/5.15)),sy=75+185*clamp((a.hour-14)/6.36)**2;
  c.fillStyle=ramp(c,0,378,'#805883','#ee7d78','#ffac62','#ffdd95');c.fillRect(0,0,w,450);
  c.globalAlpha=day;c.fillStyle=ramp(c,0,345,'#546ca3','#8cb9d0','#ffde93');c.fillRect(0,0,w,450);
  c.globalAlpha=evening;c.fillStyle=ramp(c,0,410,'#120f32','#303470','#734d88','#e5756b');c.fillRect(0,0,w,450);
  for(let i=0;i<157;i++){
    const x=w*(i*.754877%1),y=i*61.146%225;
    c.fillStyle='#fff4d6';c.globalAlpha=evening*(.61+.38*sin(i*.6+t*.92));
    c.fillRect(x,y,1.9,2.13);
  }
  for(let j=0;j<4;j++){
    const x=((j*.333+t*.003*a.wind+.13)%1)*w,y=59+j*28+19*cos(j*7);
    for(let k=0;k<38;k++){
      const dx=sin(k*73.16+j)*76,dy=sin(k*97.41)*10-16*(1-Math.abs(dx)/85);
      c.globalAlpha=(.023+.04*cos(k)**2)*(1-evening*.7);
      c.fillStyle='#ffdb92'; c.fillRect(x+dx,y+dy,31,9);
    }
  }
  c.globalAlpha=1-evening;
  light(c,sx,sy,243,'#ff8835fa');light(c,sx,sy,111,'#ffe05adc');
  c.fillStyle='#fff6a3';c.beginPath();c.arc(sx,sy,43,0,2*PI);c.fill();
  const mx=w*.745,my=135;
  if(evening>0){
    c.globalAlpha=evening;
    light(c,mx,my,115,'#b0bcffbc');c.fillStyle='#ebe2ff';c.beginPath();c.arc(mx,my,26,0,PI*2);c.fill();
  }
  c.globalAlpha=1;c.drawImage(v.art,0,0,w,900);
  c.globalAlpha=.94*evening;c.fillStyle=ramp(c,0,900,'#12234961','#212454d6','#0f1a47ea','#081331ff');c.fillRect(0,0,w,900);
  c.globalAlpha=.21*day;c.fillStyle='#a6d9b5';c.fillRect(0,0,w,900);c.globalAlpha=1;
  c.save();c.globalCompositeOperation='lighter';
  c.globalAlpha=(1-evening)*warmth*.39;
  light(c,sx,sy,240,'#ff7131c7');
  for(let i=0;i<15;i++) {
    const x=sx+81*sin(i*3.75+t*.14),y=sy-154;
    const len=247+180*(1+sin(21*i)),dx=-len*(1+.73*cos(i*.46));
    c.globalAlpha=(.026+.019*sin(t*.52+i))*(1-evening)*warmth;
    cut(c,ramp(c,y,len,'#fff09e','#ffad65','#ffbf4800'),x,y,x+22,y,x+dx+87,y+len,x+dx-41,y+len);
  }
  c.globalAlpha=.45+warmth*.38;
  const phase=a.wind*t;
  for(let i=0;i<257;i++){
    const f=.02+.896*((i*.61507)%1);
    const {centre,half}=river(v,f);
    const spread=.07+.38*f;
    const x=centre+half*clamp((sx-centre)*.004+spread*sin(i*15.7+phase*.47),-.84,.84);
    const y=368+f*540+f*3*sin(i+phase*2.51);
    const h=cos(i*5+phase*1.21);
    const wid=(3+f*21)*(1.52+h*.84);
    c.globalAlpha=(.35+.33*h)*(1-.4*f)*(.43+warmth*.62);
    c.fillStyle=evening>.5?'#bdb7ff':day>.6?'#fff4b5':i%4===1?'#ffce56':'#ff743a';
    c.fillRect(x-wid*.5,y,wid,.85+f*4);
    if(i%17===0)light(c,x,y,34+37*f,evening>.5?'#8c99ff66':'#ff602258');
  }
  for(let k=0;k<62;k++){
    const d=cos(k*363+t*.23), x=(1+(k*.618%1)+.041*sin(phase*.66+k))%1*w,y=243+(k*137%520)+21*sin(phase*.8+k);
    c.globalAlpha=(.31+.26*d)*(.56+evening*.48);
    c.fillStyle='#ffd67e';c.fillRect(x,y,2.38,2.38);
  }
  c.restore();
  return evening;
}
