import { TAU, clamp, lerp, seeded, rgba } from '../kit.js';

// Plate coordinates are in the front face, before projection. Each plate has
// its own bevels and spectral highlights, painted once, then moved as a unit.
const W=500,H=450;
function bitmap(w,h,draw){
  const image=document.createElement('canvas');
  image.width=w;image.height=h;
  draw(image.getContext('2d'));
  return image;
}
function gradient(c,x,y,X,Y,stops){
  const g=c.createLinearGradient(x,y,X,Y);
  for(const [t,col] of stops)g.addColorStop(t,col);
  return g;
}
function ray(c,x,y,X,Y,color,width){
  c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);
  c.lineWidth=width;c.strokeStyle=color;c.stroke();
}
function facet(c,points,fill,stroke){
  c.beginPath();
  points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();
  c.fillStyle=fill;c.fill();
  if(stroke){c.strokeStyle=stroke;c.lineWidth=.75;c.stroke();}
}
function light(c,x,y,w,h,color,power=1,angle=0){
  c.save();c.translate(x,y);c.rotate(angle);c.scale(w,h);
  const g=c.createRadialGradient(0,0,0,0,0,1);
  g.addColorStop(0,rgba(color,power));g.addColorStop(.22,rgba(color,power*.52));
  g.addColorStop(.55,rgba(color,power*.15));g.addColorStop(1,rgba(color,0));
  c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore();
}
function spark(c,x,y,r,color,intensity){
  light(c,x,y,r,r*.64,color,intensity*.66);
  light(c,x,y,r*1.5,r*.07,color,intensity);
  light(c,x,y,r*.05,r*.68,'#c9eaff',intensity);
  light(c,x,y,r*.16,r*.16,'#ffffff',intensity);
}
function plate(seed){
  const rand=seeded(seed);
  return bitmap(840,750,c=>{
    c.scale(1.5,1.5);c.translate(17,25);
    c.lineJoin='round';c.lineCap='round';
    // A cut edge contains a cool dark core, narrow white specular lines
    // and the repeated, slightly displaced image of the lamp.
    const spectrum=(x,y,X,Y,power)=>{
      const g=c.createLinearGradient(x,y,X,Y);
      g.addColorStop(0,'#c5efff');g.addColorStop(1,'#bbeeff');
      const bands=['#1d3758','#464566','#281739','#c45719','#ffda95','#beffff','#0099ff','#0525a7','#10253c'];
      for(let i=0;i<6;i++){
        const at=(i+.05+rand()*.3)/6,span=.038+rand()*.065;
        const a=power*(.45+.55*rand());
        for(let k=0;k<bands.length;k++)g.addColorStop(at+k/9*span,rgba(bands[k],a));
      }
      return g;
    };
    const outline='#b8e5ff88';
    facet(c,[[0,0],[22,-12],[522,-12],[500,0]],spectrum(0,0,522,0,.9),outline);
    facet(c,[[500,0],[522,-12],[522,438],[500,450]],spectrum(0,-5,0,449,.93),outline);
    facet(c,[[0,0],[22,-12],[22,438],[0,450]],spectrum(0,0,0,450,.76),'#80bcff54');
    facet(c,[[0,450],[22,438],[522,438],[500,450]],spectrum(0,0,520,0,.97),outline);
    for(const x of [0,500]){
      const side=gradient(c,0,0,22,0,[[0,'#fff0cf75'],[.06,'#ff893948'],[.19,'#4268af40'],[.54,'#0e255439'],[.68,'#04081788'],[.76,'#629cff66'],[.9,'#63f5ff1a'],[1,'#ffbf9477']]);
      c.save();c.transform(1,-12/22,0,1,x,0);c.fillStyle=side;c.fillRect(0,0,22,H);
      for(let j=0;j<4;j++){
        const y=rand()*400+25;
        light(c,11,y,18,31,'#ff6609',.43);
        light(c,11,y+8,16,12,'#ffd979',.81);
        light(c,11,y+13,15,9,'#bbfaff',1);
        light(c,11,y+23,18,24,'#0063ff',.83);
      }
      c.restore();
    }
    for(const y of [0,H]){
      const bright=y===0?.64:.95;
      for(let j=0;j<7;j++){
        const x=10+rand()*490;
        light(c,x-12,y-5,45,7,'#ff7421',bright*.68);
        light(c,x,y-5,27,7,'#ceffff',bright);
        light(c,x+13,y-5,32,8,'#008fff',bright*.96);
      }
      ray(c,1,y,500,y,spectrum(0,0,500,0,1),2.9);
      ray(c,0,y,500,y,'#ffffffc9',1.1);
      ray(c,21,y-12,521,y-12,'#ccefffaa',1.25);
      ray(c,6,y+(y?-3:3),498,y+(y?-3:3),'#7aaffb47',1.6);
      for(const x of [0,500]){
        facet(c,[[x,y],[x+21,y-12],[x+17,y-2]],'#a9eeff80','#edf9ffb0');
        spark(c,x+4,y-1,y?25:16,'#ff985a',.96);
        spark(c,x+20,y-11,11,'#89eaff',1);
      }
    }
    for(const x of [0,15,22,500,514,522]){
      ray(c,x,x>500||x===22?-12:0,x,x>500||x===22?438:450,spectrum(0,0,0,450,.85),1.6);
      ray(c,x+1,0,x+1,447,'#c0edff5a',.75);
    }
    for(const x of [0,500]){
      light(c,x+10,434,16,55,'#29abff',.55);
      spark(c,x+12,441,30,'#b9eaff',1);
      spark(c,x+20,433,19,'#ffffff',1);
    }
    light(c,246,444,295,14,'#52baff',.27);
    c.globalCompositeOperation='lighter';
    for(const u of [32,165+rand()*190,472]){
      light(c,u,444,48,9,'#006eff',.76);
      light(c,u-9,444,28,8,'#4cefff',.75);
      light(c,u-17,444,23,9,'#ff8010',.98);
      spark(c,u-8,443,16,'#ffddbf',.93);
    }
    for(const y of [0,450]){
      ray(c,18,y-10,516,y-10,'#3ca1ff88',.9);
      ray(c,0,y,499,y,'#ffd1aa7d',1.04);
    }
    for(const x of [0,500]){
      const y=86+rand()*220;
      light(c,x+8,y-14,13,24,'#ff4e00',.87);
      light(c,x+8,y-3,12,18,'#ffc43b',.9);
      light(c,x+8,y+4,12,11,'#34f7ff',.91);
      light(c,x+8,y+10,12,22,'#002dff',1);
    }
  });
}

// Grain is strongest on the shallow ridges of light in the floor. Painting
// it into a small tile keeps random sampling out of the animation loop.
function floorTexture(){
  const rand=seeded(752);
  return bitmap(384,256,c=>{
    const pixels=c.createImageData(384,256);
    for(let i=0;i<pixels.data.length;i+=4){
      const k=rand()**4;
      pixels.data.set([28,75,164,Math.round(k*66)],i);
    }
    c.putImageData(pixels,0,0);
  });
}
function ground(w,h,tile){
  return bitmap(Math.ceil(w),Math.ceil(h),c=>{
    c.fillStyle='#020611';c.fillRect(0,0,w,h);
    light(c,w*.59,h*.47,w*.62,h*.5,'#122337',.65);
    const angle=w<h?-.56:-.24;
    const rand=seeded(48);
    for(let i=0;i<24;i++){
      light(c,rand()*w,h*(.58+.53*rand()),w*(.07+rand()*.58),h*(.012+rand()*.105),'#16408c',.05+rand()*.16,angle);
    }
    for(let i=0;i<105;i++){
      const x=rand()*w,y=h*(.65+.36*rand())-x*.19;
      light(c,x,y,w*(.07+rand()*.24),h*(.005+rand()*.055),'#1446ab',.015+rand()*.12,angle+rand()*.1);
    }
    c.fillStyle=c.createPattern(tile,'repeat');c.globalAlpha=.53;c.fillRect(0,h*.45,w,h*.55);
    c.globalAlpha=1;
    c.fillStyle=gradient(c,0,h*.45,0,h,[[0,'#030916'],[.48,'#02071500'],[1,'#020612b0']]);
    c.fillRect(0,h*.45,w,h*.55);
  });
}
function caustic(seed){
  const rand=seeded(seed);
  return bitmap(470,180,c=>{
    c.translate(235,85);c.globalCompositeOperation='lighter';
    light(c,-5,3,238,65,'#003fae',.22);
    light(c,-21,4,210,17,'#0066ff',.4);
    light(c,-11,11,206,10,'#fe4a0e',.4);
    for(let i=0;i<32;i++){
      const x=rand()*320-160,y=rand()*49-25;
      light(c,x,y,rand()*94+8,rand()*6+1,['#0348ff','#00abff','#fb5700'][i%3],rand()*.29,rand()*.08);
    }
    light(c,-20,7,73,9,'#ffba60',.7);
    light(c,8,-1,105,9,'#70daff',.73);
    light(c,0,0,30,60,'#005bff',.31,1);
    spark(c,5,1,24,'#ffdcba',.48);
    for(let i=0;i<2200;i++){
      const x=(rand()+rand()-1)*199,y=(rand()+rand()-1)*64;
      c.fillStyle=rgba(y>0?'#ff6316':'#5da3ff',.38*rand()*(1-Math.abs(y)/64));
      c.fillRect(235+x,85+y,rand()*1.8,.7);
    }
  });
}
export function stack(w,h,spread,count){
  // Interpolate towards a steeper viewing angle in portrait. This keeps
  // a playable front face and exposes a strip of every older waveform.
  const portrait=clamp((1.58-w/h)/1.08);
  const fw=Math.min(w*lerp(.33,.71,portrait),h*.81);
  const fh=Math.min(h*.59,fw*lerp(1,1.12,portrait));
  const slope=lerp(.095,.145,portrait);
  const left=w*lerp(.076,.055,portrait);
  const top=h*lerp(.22,.86,portrait)-fh*portrait;
  const dx=w*.91-fw*.63-left,dy=h*.07-top;
  const separation=.38+.69*spread;
  return Array.from({length:count},(_,i)=>{
    const z=i/(count-1),q=z/(.63+.37*z),size=1-.37*q;
    const depth=.38+(q-.38)*separation;
    return {x:left+dx*depth,y:top+dy*depth,w:fw*size,h:fh*size,slope,z,q};
  });
}
export function project(p,u,v){
  return {x:p.x+u*p.w,y:p.y+u*p.w*p.slope+v*p.h};
}
export function local(p,x,y){
  return {u:(x-p.x)/p.w,v:(y-p.y-(x-p.x)*p.slope)/p.h};
}
const amber='#ff750d';
function jewel(c,x,y,r,echo,intensity){
  light(c,x,y,r*3.6,r*3.6,echo?amber:'#8bd6ff',.35+.36*intensity);
  if(echo){
    const a=[x,y-r],b=[x+r,y],d=[x-r,y],e=[x,y+r],o=[x,y];
    facet(c,[a,d,o],'#ffcc60','#fff5bd');facet(c,[a,b,o],'#ff8f0d','#ffac35');
    facet(c,[d,e,o],'#ff7500','#ffc154');facet(c,[b,e,o],'#c73a01','#ff8f18');
    spark(c,x-r*.3,y-r*.22,r*.86,'#fff3c1',1);
  }else{
    const g=c.createRadialGradient(x-r*.45,y-r*.45,0,x,y,r);
    for(const [t,col] of [[0,'#ffffff'],[.2,'#ffffff'],[.46,'#a1c0dc'],[.8,'#d7edff'],[1,'#c2b8a5']])g.addColorStop(t,col);
    c.fillStyle=g;c.beginPath();c.arc(x,y,r,0,TAU);c.fill();
    c.strokeStyle='#fff9e5';c.lineWidth=1.35;c.stroke();
    light(c,x+r*.53,y-r*.15,r*.34,r*.36,'#ffffff');
  }
}
function inscription(c,x,y,words,color,size,align='left'){
  c.save();c.font='400 '+size+'px "Segoe UI",sans-serif';c.textBaseline='middle';
  c.textAlign=align;c.shadowColor='#000817';c.shadowBlur=5;
  c.fillStyle=color;c.fillText(words,x,y);c.restore();
}
function wave(u,s,phase,z,echo){
  const a=TAU*u+phase;
  const frequency=echo?2+s.ratio:1+(s.ratio-2)*.14;
  const v=(echo?.36:.44)+(echo?.10:.246+.035*s.index-.04*z)*Math.cos(a*frequency+1.4+.12*s.index*Math.sin(s.ratio*a));
  if(!s.pull)return v;
  const d=(u-s.u)*5.3;
  return lerp(v,s.v,Math.exp(-d*d)*s.pull);
}
export function createOptics(c){
  const plates=[11,23,47,31].map(plate);
  const beams=[12,75,34].map(caustic);
  const tile=floorTexture();
  let background;
  return function draw(w,h,planes,history,settings,time,energy,echoLevel){
    if(!background||background.width!==Math.ceil(w)||background.height!==Math.ceil(h))background=ground(w,h,tile);
    c.drawImage(background,0,0,w,h);
    const {dispersion,bloom,traceColor,shadowMs,ratio}=settings;
    const front=planes[0],last=planes.at(-1),angle=Math.atan2(last.y+last.h-front.y-front.h,last.x-front.x);
    c.save();c.globalCompositeOperation='lighter';
    for(const [i,p] of planes.entries()){
      for(const u of [0,1]){
        const {x,y}=project(p,u,1);
        c.save();c.translate(x,y);c.rotate(angle);
        c.globalAlpha=clamp(dispersion*(.67+.17*Math.cos(i+time)+.3*energy));
        c.drawImage(beams[(i+u)%3],-p.w*.7,-p.h*.16,p.w*1.05,p.h*.32);
        c.rotate(.075*Math.sin(i*2.4));c.globalAlpha*=.78;
        c.drawImage(beams[(i+u+1)%3],-p.w*(.72+.24*Math.cos(i)),-p.h*.11,p.w*1.23,p.h*.55);
        c.restore();
        light(c,x,y,p.w*.08,p.h*.25,'#0069ff',.21*dispersion);
      }
    }
    c.restore();
    let diamond,pearl,returnPath;
    for(let i=planes.length-1;i>=0;i--){
      const p=planes[i],s=history[i],echo=p===last,lead=p===front;
      const {x,y,w:pw,h:ph,z}=p;
      const level=echo?echoLevel:s.energy;
      const phase=echo?-.11+s.phase*.24:s.phase-.5+.8*z;
      const yAt=u=>wave(u,s,phase,z,echo);
      c.save();c.transform(1,p.slope,0,1,x,y);
      // Absorption accumulates through overlapping faces.
      c.fillStyle=gradient(c,0,ph*.13,pw,ph*.76,[[0,lead?'#080f20ee':'#060e1b69'],[.48,lead?'#071022de':'#06132275'],[.77,lead?'#0b1729a3':'#0c1e307c'],[1,'#12355635']]);
      c.fillRect(0,0,pw,ph);
      light(c,pw*.59,ph*.97,pw*.64,ph*.15,'#4683bd',.1+.08*level);
      const path=new Path2D(),samples=Math.max(96,Math.ceil(pw*.43));
      for(let n=0;n<=samples;n++){
        const u=.02+.98*n/samples,v=yAt(u);
        if(n)path.lineTo(u*pw,v*ph);else path.moveTo(u*pw,v*ph);
      }
      const color=echo?amber:lead?'#50baff':traceColor;
      const width=Math.max(lead?3.2:1.45,pw*(lead?.014:.0078))*(1+.26*level);
      c.lineCap='round';c.lineJoin='round';c.globalCompositeOperation='lighter';
      const glow=bloom*(.78+.4*level);
      for(let n=lead?19:8;n>=1;n--){
        const scale=1+(n-1)*(lead?.57:.88);
        c.strokeStyle=rgba(color,glow*(lead?.47:.82)/scale**1.7);c.lineWidth=width*scale;c.stroke(path);
      }
      c.strokeStyle=lead?'#ffffff':echo?'#ffaf30':rgba('#9bffff',.43+.4*level);
      c.lineWidth=width*(lead?.93:.61);c.stroke(path);
      // A pinprick travels with a struck trace and its older images.
      const cursor=.54+.36*Math.sin(s.phase*2+z*2);
      if(level>.03)spark(c,pw*cursor,ph*yAt(cursor),width*6,color,level);
      c.globalCompositeOperation='source-over';
      c.globalAlpha=clamp((.32+.68*dispersion)*(lead?1:.73+.2*z));
      c.drawImage(plates[i%plates.length],-17*pw/W,-25*ph/H,560*pw/W,500*ph/H);
      c.globalAlpha=1;
      c.globalCompositeOperation='lighter';
      const glint=.51+.43*Math.sin(time*.47+i*1.42);
      spark(c,pw*glint,-ph*.007,pw*.037,'#ffb35c',dispersion*(.45+.52*level));
      light(c,pw,ph*yAt(1),pw*.024,ph*.083,color,.62+.38*level);
      if(lead){
        c.beginPath();c.arc(pw*.19,ph*.19,pw*.12,Math.PI,Math.PI*1.5);
        c.moveTo(pw*.93,ph*.8);c.arc(pw*.81,ph*.8,pw*.12,0,Math.PI*.5);
        c.lineWidth=Math.max(1,pw*.0035);c.strokeStyle='#ffe8bf';c.stroke();
        pearl=project(p,s.u,yAt(s.u));
      }
      if(echo){diamond=project(p,1,yAt(1));returnPath=path;}
      c.restore();
    }
    const r=clamp(front.w*.032,9,20);
    c.save();
    c.transform(1,last.slope,0,1,last.x,last.y);
    c.globalCompositeOperation='lighter';
    const shine=gradient(c,0,0,last.w,0,[[0,'#ff630000'],[.52,'#ff6518ba'],[1,'#ff78039c']]);
    c.strokeStyle=shine;
    for(let n=6;n>=1;n--){
      c.lineWidth=r*.16*n;c.globalAlpha=(.93+.3*echoLevel)/n**1.5;c.stroke(returnPath);
    }
    c.restore();
    jewel(c,pearl.x,pearl.y,r,false,energy);
    jewel(c,diamond.x,diamond.y,r*1.14,true,echoLevel);
    const side=history[0].u>.74?-1:1;
    inscription(c,pearl.x+side*r*1.8,pearl.y-r*1.85,Number(ratio.toFixed(2))+'∶1','#fff0cf',Math.max(17,r*1.89),side===1?'left':'right');
    const fits=w-diamond.x>Math.max(75,r*6.8);
    inscription(c,diamond.x+(fits?r*1.9:-r*.4),diamond.y-r*(fits?1:4.55),shadowMs+' ms','#ff9b28',Math.max(14,r*1.3),fits?'left':'right');
    return {diamond,pearl};
  };
}
