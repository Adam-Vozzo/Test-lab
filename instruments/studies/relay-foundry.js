import {TAU,seeded,clamp} from '../kit.js';
import {angle} from './relay-steel.js';

const {sin,cos}=Math;
function circle(c,r,color,w=0){
  c.beginPath();c.arc(0,0,r,0,TAU);
  if(w){c.strokeStyle=color;c.lineWidth=w;c.stroke();}
  else{c.fillStyle=color;c.fill();}
}
const stops=(g,colors)=>{
  colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));
  return g;
};
function brushed(c,angle){
  const colors=['#30231f','#64544a','#c7b6a5','#fff0da','#967e67','#453632','#252225','#6c6361',
    '#e0c3a7','#736356','#322822','#170f0c','#9b8577','#ead5bc','#948775','#675a53','#332b28','#30231f'];
  return stops(c.createConicGradient?.(angle,0,0)||c.createLinearGradient(-1,-1,1,1),colors);
}
function groove(c,r,w,g){
  circle(c,r,'#080503',w+.01);
  circle(c,r,g,w);
  circle(c,r-w*.5+.002,'#170d08af',.003);
  circle(c,r+w*.5-.001,'#ffe7cc70',.002);
}
function bolt(c,r,g){
  circle(c,r*1.13,'#070504');circle(c,r,g);circle(c,r*.8,'#231c1b',.002);
  c.fillStyle='#1b1615';c.fillRect(-r*.73,-.002,r*1.46,.005);
}

// Graphite plate and granular standing-wave ridges. Sample whole filaments
// instead of independent particles to get the little combs at the nodes.
export function ground(c,w,h,r,dpr){
  const random=seeded(14159);
  const bg=c.createRadialGradient(w*.43,h*.42,.03*r,w*.5,h*.5,Math.hypot(w,h)*.55);
  c.fillStyle=stops(bg,['#302825','#201a19','#171313','#0e0c0b']);c.fillRect(0,0,w,h);
  const tile=document.createElement('canvas');tile.width=tile.height=359;
  const ink=tile.getContext('2d'),data=ink.createImageData(359,359),b=data.data;
  for(let i=0;i<b.length;i+=4){
    const f=random(),a=random()**3;
    b[i]=f>.54?194:4;b[i+1]=f>.54?154:3;b[i+2]=f>.54?116:3;
    b[i+3]=f>.54?a*28:a*158;
  }
  ink.putImageData(data,0,0);c.fillStyle=c.createPattern(tile,'repeat');c.fillRect(0,0,w,h);
  c.save();c.translate(w/2,h/2);c.scale(r,r);
  const grad=c.createRadialGradient(.026,.044,.84,.026,.044,1.075);
  c.fillStyle=stops(grad,['#05030000','#05030066','#020000ec','#06030000']);c.fillRect(-1.1,-1.1,2.2,2.2);
  circle(c,.985,'#100d0d');circle(c,.968,'#2a2420');
  c.fillStyle=c.createPattern(tile,'repeat');
  c.save();c.clip();c.scale(1/r,1/r);c.fillRect(-r,-r,r*2,r*2);c.restore();
  const field=(t,k)=>[.47,.745,1.20,1.59,2.03][k]+(.1+.019*k)*sin(t*(6-k)+k*3.45)
    +.047*cos(t*(13-k)+k*5.3)+.092*k*sin(t*(k+2)+.3);
  const dot=Math.max(.0021,.78/(r*dpr));
  const tones=['#130d09','#0b0704','#634f40','#a8896c','#cfb197','#fae2bd','#ffedda'];
  for(let k=0;k<5;k++){
    for(let j=0;j<1550;j++){
      const t=random()*TAU,l=field(t,k),x=l*cos(t),y=l*sin(t);
      if(Math.abs(x)>w/(2*r)+.26||Math.abs(y)>h/(2*r)+.26)continue;
      const dl=(field(t+.001,k)-l)*1000;
      const strand=t-Math.atan2(dl,l)*.61+random()*.04-.02;
      const length=(.08+.14*random())*(.59+.51*sin(14*t+2*k));
      c.globalAlpha=(.66+.23*cos(t*11+k))*(k>2?.46:.94);
      for(let n=0;n<18;n++){
        const off=(random()-.5)*length*(random()**1.8)*2;
        const a=strand+off*1.4;
        const size=dot*(.42+random()*1.18);
        c.fillStyle=tones[Math.floor(random()*tones.length)];
        c.fillRect(x+cos(a)*off+(random()-.5)*.006,y+sin(a)*off+(random()-.5)*.006,size,size);
      }
    }
  }
  c.globalAlpha=1;
  const steel=brushed(c,-.72),inner=brushed(c,.53);
  groove(c,.965,.065,steel);
  groove(c,.925,.007,inner);groove(c,.999,.008,inner);
  circle(c,.965,'#100e10a1',.048);
  for(let i=0;i<528;i++){
    c.rotate(TAU/528);
    c.fillStyle=i%11===0?'#fff3df85':'#eacbac4d';c.fillRect(-.0011,.974,.0022,i%11===0?.014:.008);
    c.fillStyle='#1c14134a';c.fillRect(-.0012,.94,.0024,.011);
  }
  for(let i=0;i<8;i++){
    c.save();c.rotate(angle(i+.5));c.translate(.959,0);c.rotate(i*3.9);
    bolt(c,.014,brushed(c,i));c.restore();
  }
  c.restore();
}

export function movement(c,voices,r,dpr,t,a){
  const px=Math.max(1.04/(r*dpr),.0031);
  for(const [i,e] of voices.entries()){
    const random=seeded(777+i*421);
    const power=Math.max(e.level,e.flash);
    const count=Math.ceil(a.filings*(90+power*620));
    c.save();c.rotate(angle(i));
    c.fillStyle='#ffe5c6';c.globalAlpha=.26+.62*power;
    for(let p=0;p<count;p++){
      const u=random(),phi=(u-.5)*.94;
      if(p%2&&Math.abs(phi)<.15)continue;
      const shift=power*(.18*sin(t*12+i)+.6);
      const radius=(p%2?.72:1.116)+.1*cos(u*6.28*(2+i%3)+shift)+(.18-.157*power)*(random()-.5)*random();
      const x=radius*cos(phi),y=radius*sin(phi),q=px*(.4+random());
      c.fillRect(x,y,q,q);
    }
    c.restore();
  }
}

// The eight little inlaid contacts are the score. The central friction
// brake has a red witness line mechanically linked to the damping setting.
export function fittings(c,s,enabled,playing,step,voices,brake){
  for(let i=0;i<8;i++){
    c.save();c.rotate(angle(i));c.translate(.959,0);
    const on=playing&&Math.floor(step/2)===i;
    c.fillStyle='#f4d5a5ae';c.fillRect(-.028,-.028,.056,.056);
    c.fillStyle='#0d0806';c.fillRect(-.028,-.029,.054,.054);
    c.fillStyle=on?'#fff3cf':enabled[i]?'#e2380d':'#251c19';
    c.fillRect(-.021,-.022,.041,.041);
    c.fillStyle=enabled[i]?'#ff9d5a':'#000';c.fillRect(-.021,-.022,.003,.041);
    c.restore();
  }
  const a=brushed(c,.94),b=brushed(c,2.67),d=brushed(c,5.5);
  c.save();c.translate(.01,.02);circle(c,.198,'#0302017e');c.restore();
  groove(c,.184,.022,b);circle(c,.174,'#140e0b');circle(c,.163,a);
  circle(c,.158,'#291a15b0',.008);circle(c,.146,'#120d0a');
  for(let i=0;i<40;i++){
    const phi=angle(i/5);
    c.save();c.rotate(phi);c.fillStyle=i%5===0?'#d7bfad':'#6e5e4e';
    c.fillRect(.129,0,i%5===0?.015:.009,.0025);
    c.restore();
  }
  c.save();c.rotate((s.damping-.5)*4.78-TAU/4);circle(c,.122,b);
  for(let j=0;j<19;j++)circle(c,.039+j*.0042,j%2?'#fff0ce30':'#2019124d',.0015);
  circle(c,.079,'#110a09',.003);
  circle(c,.074,d,.004);circle(c,.053,'#201913');
  bolt(c,.046,brake?'#e03b12':a);
  c.fillStyle='#391307';c.fillRect(.083,-.012,.042,.024);
  c.fillStyle='#ff4517';c.fillRect(.084,-.008,.041,.016);
  c.restore();
}
