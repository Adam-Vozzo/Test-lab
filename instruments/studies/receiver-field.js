import {clamp, lerp, seeded, rgba} from '../kit.js';
import {spectrumColumn} from '../receiver-renderer.js';

// Five transmitters. Heights are fractions of the distance down to the waterline.
export const masts = [
  {dial:.024, top:.45, foot:.625},
  {dial:.228, top:.28, foot:.465},
  {dial:.399, top:.48, foot:.61},
  {dial:.61,  top:.34, foot:.54},
  {dial:.75,  top:.185,foot:.33}
];
const bell = x => 1/(1+x*x);
const square = x => x*x;
const sheet = () => document.createElement('canvas');

// Piecewise noise at several scales gives the edges of the signal their grain.
function octave(width, count, random) {
  const samples = Float32Array.from({length:count+2},()=>random()-.5);
  return Float32Array.from({length:width},(_,i)=>{
    const x = i*count/width;
    return lerp(samples[x|0],samples[(x|0)+1],x%1);
  });
}

// Print a persistent phosphor bed at the resolution of the display, then animate
// the incident spectrum independently. No per-frame pixel readback or blur.
function engrave(canvas, geometry, appearance) {
  const {w, water, span, left, dpr} = geometry;
  const scale = Math.min(dpr, 1900/w, 1100/water);
  const W = canvas.width = Math.ceil(w*scale);
  const H = canvas.height = Math.ceil(water*scale);
  const g = canvas.getContext('2d'), pixels = g.createImageData(W,H), ink = pixels.data;
  const rng = seeded(7312);
  const [hills, rock, dust, wind, fibre] = [17,53,215,8,95].map(n=>octave(W,n,rng));
  const rows = Math.round(clamp(water/5.6, 48, 127)*appearance.ruling);
  const pitch = H/rows;
  const table = new Uint8ClampedArray(4096);
  const colour = Number.parseInt(appearance.phosphor.slice(1),16);
  const channels = [colour>>16,colour>>8&255,colour&255];
  for(let i=0;i<1024;i++){
    const v=i/255, light=1-Math.exp(-v*1.27);
    for(let k=0;k<3;k++)table[i*4+k]=[2,12,7][k]+light*channels[k]+Math.max(0,v-.75)*31;
    table[i*4+3]=255;
  }
  const tones = new Uint32Array(table.buffer), output = new Uint32Array(ink.buffer);
  const power = new Float32Array(H), crests = new Float32Array(W);
  const centres = masts.map(m=>(left+span*m.dial)/w);
  const shift = Array.from({length:rows+5},()=>rng()*2-1);
  for(let i=0;i<W;i++){
    const x=i/W, grit=hills[i]*.044+rock[i]*.029+dust[i]*.026;
    let edge=.72, spike=0, base=0;
    for(let n=0;n<5;n++){
      const dx=x-centres[n], m=masts[n];
      edge -= (.73-m.foot)*bell(dx/[.048,.095,.037,.058,.092][n]);
      spike+=.021*bell(dx/.015)+.023*bell(dx/.002);
      base+=.36*bell(dx/.008);
    }
    edge+=.059+grit-spike;
    crests[i]=edge;
    const wave=.695-.104*Math.cos((x-.205)*11.5)+.022*Math.sin(x*24+.4)+.07*wind[i]+grit*.42;
    const low=.889+.065*Math.cos(x*13.3-.9)+.04*wind[i]+.014*fibre[i];
    const curl=bell((x-.13)/.087), curl2=bell((x-.90)/.083);
    const fringe=1.2+Math.sin(44*x)*.22+wind[i]*.63;
    power.fill(0);
    for(let j=1;j<rows+3;j++){
      const z=j/rows;
      // Bend the raster back on itself to form little interference eddies.
      const warp=appearance.bend*(.106*curl*bell((z-.77)/.052)-.101*curl2*bell((z-.63)/.064)
        +.006*Math.sin(24*x+z*6)*bell((z-.62)/.21)+.002*Math.sin(54*x-z*11)*bell((z-.73)/.16));
      const y=z+warp+.002*fibre[i]+shift[j]*.0014+(rng()-.5)*.52/H;
      if(y<=0||y>=1)continue;
      const a=y-edge,b=y-wave,d=y-low;
      const ridge=1.98*bell(a/.014)+.38*bell(a/.041)+.25*bell((a-.07)/.008);
      const ridge2=1.45*bell(b/.029)+.27*bell((b+.053)/.013)+.42*bell((b-.054)/.012);
      const folds=.66*bell(d/.03)+.39*bell((d+.08)/.008)+.54*bell((y-.97)/.013);
      const line=.01+.022*y+.07*shift[j]+.14*bell((y-.78)/.16)+base*bell(a/.13);
      const breaks=1+appearance.snow*(rng()*1.7-.87+.55*Math.sin(i*2.12+shift[j]*33));
      const force=Math.max(0,(ridge+ridge2+folds+line)*fringe*breaks)*(.73+.32*shift[j])*clamp(.21+(a+.13)*4.9);
      const py=y*H, dy=Math.max(.7, pitch*(.115+rng()*.065));
      for(let k=Math.max(0,Math.floor(py-dy*2.8));k<Math.min(H,py+dy*2.8);k++){
        const nd=(k-py)/dy;
        power[k]+=force*(.78/(1+square(nd*nd))+.22*bell(nd*.65));
      }
    }
    const striation=rng()*.027;
    for(let k=0;k<H;k++){
      const y=k/H,n=rng();
      const noise=(.023+striation+(.95*bell((y-edge)/.033)+.42*bell((y-wave)/.04)+.28*bell((y-.86)/.25)))*appearance.snow;
      const value=(power[k]*(.59+.61*n)+noise*n*n*n*(rng()*2))*(.23+.77*clamp(y*2.5));
      output[k*W+i]=tones[Math.min(1023,value*235*appearance.exposure)|0];
    }
  }
  g.putImageData(pixels,0,0);
  return crests;
}

export function makeField() {
  const bed=sheet(), mirror=sheet(), history=sheet(), snow=sheet();
  history.width=384; history.height=100;
  const hg=history.getContext('2d'), row=hg.createImageData(history.width,1);
  const rng=seeded(742);
  snow.width=271; snow.height=239;
  const sg=snow.getContext('2d'), grain=sg.createImageData(snow.width,snow.height);
  for(let i=0;i<grain.data.length;i+=4){
    grain.data.set([191,255,188,Math.pow(rng(),9)*140],i);
  }
  sg.putImageData(grain,0,0);
  let cache='', crests, last=-1, pattern;
  function develop(l,v){
    const key=[l.w,l.h,l.dpr,v.ruling,v.bend,v.exposure,v.snow,v.phosphor].join();
    if(key===cache)return;
    cache=key;
    crests=engrave(bed,l,v);
    const W=mirror.width=bed.width,H=mirror.height=Math.round(bed.height*.54);
    const r=mirror.getContext('2d');
    const random=seeded(443);
    r.translate(0,H);r.scale(1,-1);
    for(let x=0;x<W;){
      const dx=random()>.7?3:1;
      r.globalAlpha=.24+.68*random();
      r.drawImage(bed,x,0,dx,bed.height,x,random()*9,dx,H);
      x+=dx;
    }
    r.setTransform(1,0,0,1,0,0);
    r.globalAlpha=.16;r.globalCompositeOperation='lighter';
    for(let k=0;k<5;k++)r.drawImage(mirror,0,k%2?3:-4);
    r.globalCompositeOperation='destination-in';r.globalAlpha=1;
    const fade=r.createLinearGradient(0,0,0,H);
    fade.addColorStop(0,'#ffffffcf');fade.addColorStop(.65,'#ffffff62');fade.addColorStop(1,'#ffffff00');
    r.fillStyle=fade;r.fillRect(0,0,W,H);
    hg.clearRect(0,0,history.width,history.height);
  }

  function record(snap,sampleRate,t,v,levels){
    if(t-last<.046)return;
    last=t;
    hg.globalCompositeOperation='copy'; hg.globalAlpha=.982;
    hg.drawImage(history,0,1);hg.globalAlpha=1;hg.globalCompositeOperation='source-over';
    const colour=parseInt(v.phosphor.slice(1),16);
    for(let i=0;i<history.width;i++){
      const x=i/history.width, index=i*4;
      const fft=spectrumColumn(snap.frequency,sampleRate,x,1/history.width);
      let amplitude=fft*fft*.75;
      for(let n=0;n<masts.length;n++)amplitude+=levels[n]*bell((x-masts[n].dial)/.031);
      row.data[index]=colour>>16;row.data[index+1]=colour>>8&255;row.data[index+2]=colour&255;
      row.data[index+3]=clamp(amplitude)*(.18+.82*rng())*255;
    }
    hg.putImageData(row,0,0);
  }
  function draw(c,l,v,t,snap,sampleRate,levels) {
    develop(l,v);
    const {w,h,water,left,span,reflection}=l;
    c.fillStyle='#020b06';c.fillRect(0,0,w,h);
    c.drawImage(bed,0,0,w,water);
    c.save();
    c.globalCompositeOperation='lighter';
    const movement=Math.sin(t*.68);
    c.globalAlpha=.10;
    c.drawImage(bed,-1,2+movement*4,w+2,water);
    c.globalAlpha=v.reflection;
    c.drawImage(mirror,0,water+1,w,reflection);
    // Short horizontal, reversing sweeps in the afterimage.
    for(let i=0;i<reflection;i+=3){
      const y=i/reflection;
      c.globalAlpha=v.reflection*(.22+.14*Math.sin(i*4321+t));
      c.drawImage(mirror,0,y*mirror.height,mirror.width,2,Math.sin(.2*i+t*1.35)*y*12,water+i,w,1.4);
    }
    record(snap,sampleRate,t||snap.time,v,levels);
    c.globalAlpha=.52*v.reflection;
    c.drawImage(history,left,water,span,reflection*.84);
    c.globalAlpha=.27*v.snow;
    c.save(); c.translate(-(t*2865%269|0),-(t*617%237|0));
    pattern ||= c.createPattern(snow,'repeat');
    c.fillStyle=pattern;c.fillRect(0,0,w+272,water+Math.floor(t*617%237));
    c.restore();
    // A new trace follows the live spectrum over the persistent signal.
    c.strokeStyle=rgba(v.phosphor,.91); c.lineWidth=.84;
    for(let pass=0;pass<6;pass++){
      c.beginPath();
      for(let i=0;i<crests.length;i+=2){
        const x=i/crests.length*w, u=(x-left)/span;
        const flutter=Math.sin(24*u+t+pass)+Math.sin(83*u+.64*t);
        let lift=0;
        for(let n=0;n<5;n++)lift+=levels[n]*bell((u-masts[n].dial)/.046);
        const y=water*(crests[i]+.011*(pass+1)*flutter-.03*lift)+pass*1.5;
        if((i+pass*7+Math.floor(t*18))%9<4)c.moveTo(x,y);else c.lineTo(x,y);
      }
      c.globalAlpha=(.21+Math.min(.4,snap.rms*6))*(1-pass/7);
      c.stroke();
    }
    c.restore();
  }
  return {draw,destroy(){for(const image of [bed,mirror,history,snow])image.width=image.height=1;}};
}
