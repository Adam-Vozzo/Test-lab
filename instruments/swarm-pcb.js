// Printed-circuit hardware for Machine / Swarm.
//
// The sequencer and its parameters live on a circuit board seen close up:
// dark solder mask over a glass-fibre weave, gold traces with a lit upper
// edge, drilled vias, surface-mount lamps for the steps and wire-wound
// trimmers for the parameters, all labelled in silkscreen.
const TAU=Math.PI*2;
const rgba=(hex,a)=>`rgba(${parseInt(hex.slice(1,3),16)},${parseInt(hex.slice(3,5),16)},${parseInt(hex.slice(5,7),16)},${a})`;
export const SILK='#e9e3c9';

/** Cached board: solder mask, weave, plated edge, mounting holes and ground hatching. */
export function createBoard(){
 const canvas=document.createElement('canvas'),c=canvas.getContext('2d');let key='';
 return{draw(target,r,dpr){
  const k=[Math.round(r.w),Math.round(r.h),dpr].join('|');
  if(k!==key){key=k;canvas.width=Math.max(1,Math.round(r.w*dpr));canvas.height=Math.max(1,Math.round(r.h*dpr));c.setTransform(dpr,0,0,dpr,0,0);const w=r.w,h=r.h;
   c.clearRect(0,0,w,h);c.beginPath();c.roundRect(0,0,w,h,12);c.save();c.clip();
   const mask=c.createLinearGradient(0,0,w,h);mask.addColorStop(0,'#0e1a17');mask.addColorStop(.5,'#09120f');mask.addColorStop(1,'#060c0b');c.fillStyle=mask;c.fillRect(0,0,w,h);
   // Glass-fibre weave showing faintly through the mask.
   for(let y=0;y<h;y+=3){c.fillStyle=`rgba(120,190,160,${y%6?.018:.03})`;c.fillRect(0,y,w,1);}for(let x=0;x<w;x+=3){c.fillStyle=`rgba(120,190,160,${x%6?.012:.022})`;c.fillRect(x,0,1,h);}
   // Hatched ground pour in the lower corner and a soft sheen from the lamp above.
   c.save();c.beginPath();c.rect(w*.02,h*.86,w*.5,h*.11);c.clip();c.strokeStyle='rgba(212,172,82,.12)';c.lineWidth=1;for(let x=-h;x<w;x+=5){c.beginPath();c.moveTo(x,h);c.lineTo(x+h*.2,h*.8);c.stroke();}c.restore();
   const sheen=c.createRadialGradient(w*.25,h*.1,0,w*.25,h*.1,Math.hypot(w,h)*.8);sheen.addColorStop(0,'rgba(190,255,225,.07)');sheen.addColorStop(1,'rgba(190,255,225,0)');c.fillStyle=sheen;c.fillRect(0,0,w,h);
   c.restore();
   // Plated board edge.
   c.strokeStyle='rgba(0,0,0,.8)';c.lineWidth=3;c.beginPath();c.roundRect(1.5,1.5,w-3,h-3,11);c.stroke();c.strokeStyle='rgba(226,190,96,.55)';c.lineWidth=1;c.beginPath();c.roundRect(.5,.5,w-1,h-1,12);c.stroke();
   for(const [x,y]of[[13,13],[w-13,13],[13,h-13],[w-13,h-13]]){via(c,x,y,5.5);}
   c.fillStyle=rgba(SILK,.3);c.font='7px "SFMono-Regular",Consolas,monospace';c.textAlign='right';c.fillText('DUO-SWM REV C  ·  94V-0',w-26,h-9);
  }
  target.drawImage(canvas,r.x,r.y,r.w,r.h);
 }};
}

/** Gold trace: cast shadow, plated body and a lit upper edge. `build` issues the path. */
export function trace(c,build,width=1.8,alpha=1){
 c.save();c.lineJoin='round';c.lineCap='round';
 c.translate(.6,1.1);c.beginPath();build(c);c.strokeStyle=`rgba(0,0,0,${.6*alpha})`;c.lineWidth=width+1.2;c.stroke();
 c.translate(-.6,-1.1);c.beginPath();build(c);c.strokeStyle=rgba('#a67f2c',alpha);c.lineWidth=width;c.stroke();
 c.translate(-.25,-.35);c.beginPath();build(c);c.strokeStyle=rgba('#ffe7a0',.8*alpha);c.lineWidth=Math.max(.5,width*.34);c.stroke();
 c.restore();
}

/** Plated through-hole. */
export function via(c,x,y,r=2.4){
 const g=c.createRadialGradient(x-r*.3,y-r*.35,0,x,y,r);g.addColorStop(0,'#fff1bd');g.addColorStop(.5,'#c79a3c');g.addColorStop(1,'#6e531b');
 c.fillStyle='rgba(0,0,0,.55)';c.beginPath();c.arc(x+.5,y+.9,r+.4,0,TAU);c.fill();c.fillStyle=g;c.beginPath();c.arc(x,y,r,0,TAU);c.fill();c.fillStyle='#020403';c.beginPath();c.arc(x,y,r*.42,0,TAU);c.fill();
}

/** Surface-mount lamp between two solder pads; `level` 0 is dark, 1 fully lit. */
export function lamp(c,x,y,level,enabled,size=1,emission=1){
 const w=7*size,h=4.4*size;
 if(!enabled){
  // Cut through the copper and leave the tilted blade of an open switch.
  c.fillStyle='#09120f';c.fillRect(x-w*.7,y-h*.68,w*1.4,h*1.36);
  c.strokeStyle=level>.6?'#ffbf8b':'#d59862';c.lineWidth=1.35*size;c.beginPath();
  c.moveTo(x-w*.63,y);c.lineTo(x+w*.24,y-h);c.stroke();
  for(const side of[-1,1])via(c,x+side*w*.64,y,2.15*size);
  return;
 }
 for(const side of[-1,1]){c.fillStyle='#b9bcc0';c.fillRect(x+side*w*.5-(side>0?0:1.8*size),y-h*.5,1.8*size,h);c.fillStyle='rgba(255,255,255,.55)';c.fillRect(x+side*w*.5-(side>0?0:1.8*size),y-h*.5,1.8*size,1);}
 if(level>0){const halo=c.createRadialGradient(x,y,0,x,y,(10+level*16)*size);halo.addColorStop(0,`rgba(${level>.6?'255,148,70':'170,140,255'},${(.35+level*.4)*emission})`);halo.addColorStop(1,'rgba(140,110,255,0)');c.fillStyle=halo;c.fillRect(x-30*size,y-30*size,60*size,60*size);}
 const lens=c.createLinearGradient(0,y-h*.5,0,y+h*.5);lens.addColorStop(0,level>.6?'#ffffff':'#e6dcff');lens.addColorStop(1,level>.6?'#ff9957':'#6f57d6');
 c.fillStyle='rgba(0,0,0,.6)';c.fillRect(x-w*.5+.6,y-h*.5+1,w,h);c.fillStyle=lens;c.fillRect(x-w*.5,y-h*.5,w,h);c.fillStyle='rgba(255,255,255,.5)';c.fillRect(x-w*.5,y-h*.5,w,.9);
}

/** Wire-wound trimmer: resistive element between two pads with a sprung gold wiper. */
export function trimmer(c,x0,x1,y,fraction,emission=1){
 const h=7,tip=x0+(x1-x0)*Math.max(0,Math.min(1,fraction));
 for(const x of[x0-4,x1+4]){c.fillStyle='#c9a244';c.fillRect(x-3,y-h*.5-1.5,6,h+3);c.fillStyle='rgba(255,243,196,.8)';c.fillRect(x-3,y-h*.5-1.5,6,1);}
 // Element: dark ceramic wound with fine wire.
 c.fillStyle='rgba(0,0,0,.6)';c.fillRect(x0,y-h*.5+1.2,x1-x0,h);const body=c.createLinearGradient(0,y-h*.5,0,y+h*.5);body.addColorStop(0,'#3a3640');body.addColorStop(.45,'#18161d');body.addColorStop(1,'#0a090d');c.fillStyle=body;c.fillRect(x0,y-h*.5,x1-x0,h);
 for(let x=x0+1;x<x1;x+=2.5){c.fillStyle=x<tip?`rgba(196,176,255,${.5*emission+.2})`:'rgba(255,255,255,.09)';c.fillRect(x,y-h*.5+1,1,h-2);}
 if(tip>x0+1){const lit=c.createLinearGradient(x0,0,tip,0);lit.addColorStop(0,'rgba(140,116,255,0)');lit.addColorStop(1,`rgba(170,146,255,${.45*emission})`);c.fillStyle=lit;c.fillRect(x0,y-h*.5-3,tip-x0,h+6);}
 // Wiper.
 c.fillStyle='rgba(0,0,0,.6)';c.beginPath();c.roundRect(tip-3.4,y-h*.5-3,8,h+7.5,2);c.fill();const gold=c.createLinearGradient(tip-4,0,tip+4,0);gold.addColorStop(0,'#fff0b5');gold.addColorStop(.5,'#c9a03d');gold.addColorStop(1,'#7a5c1d');c.fillStyle=gold;c.beginPath();c.roundRect(tip-4,y-h*.5-4,8,h+8,2);c.fill();c.fillStyle='rgba(0,0,0,.65)';c.fillRect(tip-.5,y-h*.5-2,1,h+4);
}
