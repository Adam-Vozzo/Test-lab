import {clamp, lerp, line, rgba, TAU} from '../kit.js';
import {masts} from './receiver-field.js';

const ivory='#f8f0cf';
const ink='#bff5bd';
const font='"Courier New", Courier, monospace';

export function layout({width:w,height:h,dpr}) {
  const small=h<430, portrait=w<h*.9;
  const left=portrait?46:Math.max(60,w*.069), right=w-(portrait?12:w*.024);
  const span=right-left, water=Math.round(h*(small?.548:.573));
  const rail=Math.round(h-clamp(h*.117,small?45:61,115));
  const reflection=rail-water-(small?10:20);
  const x=dial=>left+dial*span;
  const tx=px=>clamp((px-left)/span);
  const points=masts.map(({dial,top,foot})=>({x:x(dial),y:top*water,bottom:foot*water,dial}));
  return {w,h,dpr,water,rail,reflection,left,right,span,x,tx,points,small,portrait};
}

function halo(c,x,y,r,color,strength=1){
  const g=c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,rgba(color,strength));g.addColorStop(.25,rgba(color,strength*.36));g.addColorStop(1,rgba(color,0));
  c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r);
}

function stations(c,l,v,t,levels) {
  const {water,reflection,points,small}=l;
  c.save();
  c.globalCompositeOperation='lighter';
  points.forEach(({x,y,bottom},i)=>{
    const a=levels[i], length=bottom-y;
    const strength=clamp((i===2?.46:.88)+a);
    const light=v.phosphor;
    const glint=small?3:5;
    halo(c,x,y,glint*(2+a*4),light,.29+a*.62);
    line(c,[[x-glint,y],[x+glint,y]],rgba(light,strength*.72),.8);
    line(c,[[x,y-glint*2],[x,bottom+18]],rgba(light,strength*.81),.83+a*.85);
    for(let n=0;n<3;n++){
      const py=y+n*length*.33;
      halo(c,x,py,4.3,light,strength*.55);
      c.fillStyle=rgba(light,strength);c.fillRect(x-1,py-1,2,2);
    }
    for(let k=0;k<42;k++){
      const u=k/42, b=u**6*length*.14;
      const noise=Math.sin(k*876+i*6+t*1.7);
      c.fillStyle=rgba(light,strength*(.23+.17*noise));
      for(let j=-2;j<=2;j++)c.fillRect(x+j*(.72+b)+noise,y+u*length,.8+u*1.3,1.1);
    }
    const drop=(1-y/water)*reflection;
    for(let k=0;k<drop;k+=1.75){
      const u=k/drop;
      const dx=Math.sin(3*k+t*1.4)*u*1.5;
      c.fillStyle=rgba(light,(.26+.22*Math.cos(k*734+t))*(1-u**4)*strength);
      c.fillRect(x+dx-1.5,water+k,3.1,1.1);
    }
  });
  c.restore();
}

export function stops(l,sound,dial) {
  const x=l.x(dial);
  return [Math.max(l.left,x-Math.max(17,l.span*sound.lower/100)),
          Math.min(l.right,x+Math.max(17,l.span*sound.upper/100))];
}

function calibration(c,l,sound,dial,hz,held){
  const {left,right,small,portrait,rail:y,w,h,span}=l;
  const x=l.x(dial), unit=clamp(h*.036,15,36);
  const ticks=portrait?36:w<1000?60:72;
  c.fillStyle=ivory;c.textAlign='left';c.textBaseline='middle';
  c.font=(portrait?13:clamp(w*.013,12,22))+'px '+font;
  c.fillText('SCAN',portrait?2:left*.31,y-1);
  line(c,[[left,y],[right,y]],ivory,1.2);
  for(let i=0;i<=ticks;i++){
    const long=i%(ticks/6)===0,mid=i%(ticks/12)===0;
    const px=left+i*span/ticks;
    line(c,[[px,y],[px,y-unit*(long?1:mid?.62:i%2?.28:.20)]],rgba(ivory,long?1:mid?.95:.72),long?1.7:mid?1.4:.9);
  }
  c.save();
  for(const [i,px] of stops(l,sound,dial).entries()){
    const wide=held===(i?'upper':'lower');
    const bw=wide?9:clamp(w*.0052,6,9), bh=clamp(unit*1.19,small?24:31,44);
    c.shadowColor=wide?'#ffba55':'#000';c.shadowBlur=wide?11:4;
    c.fillStyle=ivory; c.fillRect(px-bw*.5,y-bh*.5,bw,bh);
    c.fillStyle='#c7bd95';c.fillRect(px+bw*.5-1.25,y-bh*.5,1.25,bh);
    c.fillStyle='#fffcea';c.fillRect(px-bw*.5,y-bh*.5,1.5,bh);
  }
  c.restore();
  const height=clamp(h*.091,32,98);
  const red=c.createLinearGradient(x,y-height,x,y);
  red.addColorStop(0,ivory);red.addColorStop(.4,'#ff7227');red.addColorStop(1,'#ff3411');
  line(c,[[x,y-height],[x,y+unit*.8]],red,1.9);
  const sz=clamp(h*.047,small?21:26,45);
  const value=hz.toFixed(1)+'\u2009Hz';
  c.font=sz+'px '+font;c.textAlign='center';
  const half=c.measureText(value).width/2+6;
  c.save();
  c.shadowColor='#ff5100';c.fillStyle='#ffb32f';
  for(const glow of [16,5]){
    c.shadowBlur=glow*l.dpr;c.fillText(value,clamp(x,half,w-half),y+(h-y)*.53);
  }
  c.restore();
}

function channel(c,l,sound,dial,lock,index,t,snap,edit) {
  const {w,h,rail,small,portrait,points}=l;
  const x=l.x(dial), target=points[index];
  const y=lerp(l.water*.28,target.y,lock);
  const end=rail-clamp(h*.091,32,98);
  const half=clamp(w*.0185,portrait?13:10,40);
  const intensity=clamp(snap.rms*11);
  const radius=side=>half*(.39+.61*lock)*(.5+.05*sound[side]);
  const a=radius('lower'), b=radius('upper');
  const cut=c.createLinearGradient(x-a*1.23,0,x+b*1.23,0);
  for(const [p,k] of [[0,0],[.12,.92],[.32,1],[.72,1],[.9,.91],[1,0]]){
    cut.addColorStop(p,rgba('#010804',k*(.15+.85*lock)));
  }
  c.fillStyle=cut;c.fillRect(x-a*1.23,y,a*1.23+b*1.23,end-y);
  c.save();
  c.shadowColor='#a5ff86';c.shadowBlur=5*l.dpr;
  c.beginPath();c.moveTo(x,y);
  const wave=snap.waveform;
  for(let j=0;j<=end-y;j+=.72){
    const u=j/(end-y), phase=u*(small?15:26)*TAU+t*3.4;
    const carrier=wave[Math.floor(u*(wave.length-1))]||0;
    const envelope=.08+.48/(1+((u-.5)/.078)**2)+.13/(1+((u-.33)/.088)**2);
    const hiss=Math.sin(j*8231.72+t*11)*(.8+6*(1-lock));
    const tone=Math.sin(phase+2*Math.sin(13*u+1.2*t)+.92*Math.sin(u*34+t));
    const signal=lerp(tone,clamp(carrier*8,-1,1),intensity*.83);
    const dx=signal*envelope*(signal<0?a:b)+hiss;
    c.lineTo(x+dx*clamp(13*Math.min(u,1-u)),y+j);
  }
  c.lineTo(x,end);
  c.strokeStyle=rgba('#ddffca',.46+.54*lock);c.lineWidth=small?1:1.29;c.stroke();
  c.restore();
  const bracket=clamp(w*.02,15,35), height=small?5.5:8.5;
  for(const sign of [-1,1]){
    const px=x+sign*bracket;
    line(c,[[px-sign*7,y-height],[px,y-height],[px,y+height],[px-sign*7,y+height]],ivory,1.1);
  }
  const r=small?3.6:5.2;
  halo(c,x,y,r*6,'#ff4a00',.55+intensity*.22);
  halo(c,x,y,r*2.8,'#ff2700');
  c.beginPath();c.arc(x,y,r,0,TAU);c.fillStyle='#ff3b10';c.fill();
  c.beginPath();c.arc(x,y,r*.59,0,TAU);c.fillStyle='#fffcd8';c.fill();
  if(edit){
    for(let i=0;i<3;i++){
      const py=y+(i+.5)*(end-y)/3;
      const sign=x>w*.77?-1:1;
      const mark=x+sign*(Math.max(a,b)+7);
      line(c,[[mark,py],[mark+sign*9,py]],ivory,1);
      c.font=(small?13:16)+'px '+font;c.textAlign=sign>0?'left':'right';c.textBaseline='middle';
      c.fillStyle=i===edit.index?'#ffb649':ivory;
      c.save();c.shadowBlur=7;c.shadowColor='black';c.lineWidth=4;c.strokeStyle='#020b06bb';
      c.strokeText(edit.names[i],mark+sign*14,py);c.fillText(edit.names[i],mark+sign*14,py);
      c.restore();
    }
  }
}

export function drawDial(c,l,v,sound,reception,time,snap,levels,held,edit){
  const {dial,lock,index,hz}=reception;
  stations(c,l,v,time,levels);
  channel(c,l,sound,dial,lock,index,time,snap,edit);
  calibration(c,l,sound,dial,hz,held);
  c.save();
  const sz=clamp(l.w*.019,15,32);
  c.fillStyle=ink;c.textAlign='left';c.textBaseline='middle';
  c.font=sz+'px '+font;
  for(const [i,ch] of Array.from('RECEIVER').entries()){
    c.fillText(ch,l.w*.024+sz*.8*i,Math.max(16,l.h*.054));
  }
  c.restore();
}
