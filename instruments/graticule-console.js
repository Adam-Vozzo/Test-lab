// Hardware around Graticule's two displays.
//
// The sonar map is a round plan-position tube and the Lissajous plot a
// rectangular oscilloscope tube, both set into a dark instrument panel. Each
// has a machined bezel, a phosphor that glows faintly even when idle, convex
// glass that darkens toward its rim and carries a soft reflection, and slide
// controls with real slots and caps.
import {TAU,clamp,rgba,label,line} from './kit.js';

// The engraved scale and the touch surface share these endpoints, including
// the sub-octave range. Only suppress lettering when the pane is very narrow.
export const ratioMarks=[[1,4],[1,2],[1,1],[3,2],[2,1],[5,2],[3,1],[7,2],[4,1]]
 .map(([p,q])=>({p,q,ratio:p/q,text:`${p}:${q}`}));
export const ratioX=(g,ratio)=>g.left+(ratio-.25)/3.75*g.span;

export function drawRatioScale(c,g,v,ratio,cents,locked,touching){
 const ink=v.phaseColour,accent=locked?v.polarColour:ink,x=ratioX(g,ratio),y=g.rail;
 const size=g.span<335?9:11;
 line(c,[[g.left,y+10],[g.left+g.span,y+10]],rgba(ink,.31),1);
 for(const mark of ratioMarks){
  const at=ratioX(g,mark.ratio),selected=mark.ratio===ratio;
  const show=g.span>=300||mark.ratio===1.5||mark.ratio===1||mark.ratio===4||
    (g.span>156&&(mark.q===1||mark.ratio===.5))||(g.span>196&&mark.ratio>.5);
  c.fillStyle=rgba(ink,.5);c.fillRect(at-.5,y+7,1,5);
  if(show)label(c,mark.text,at,y,selected?accent:rgba(ink,.78),size,'center');
 }
 c.fillStyle=accent;c.beginPath();c.moveTo(x,y+13);c.lineTo(x-4,y+7);c.lineTo(x+4,y+7);c.fill();
 const {glass}=g,cy=g.cy-Math.sign(cents)*g.dead-cents*(g.range-g.dead)/40;
 c.save();c.beginPath();c.rect(glass.x,glass.y,glass.w,glass.h);c.clip();
 // The vertical vernier stays on the same axis while the finger bends B.
 c.strokeStyle=rgba(ink,touching?.55:.24);c.lineWidth=1;c.setLineDash([2,5]);
 c.beginPath();c.moveTo(x,glass.y);c.lineTo(x,glass.y+glass.h);c.stroke();c.setLineDash([]);
 for(const sign of [-1,1]){
  const edge=sign<0?glass.x:glass.x+glass.w;
  line(c,[[edge,g.cy],[edge-sign*12,g.cy]],rgba(ink,.82),1.6);
 }
 c.strokeStyle=rgba(ink,touching?1:.72);c.lineWidth=1.3;c.beginPath();c.arc(x,cy,touching?7:5,0,TAU);c.stroke();
 c.fillStyle=ink;c.fillRect(x-1.5,cy-1.5,3,3);c.restore();
}

// One luminous return on the XY tube. Draw it above both the WebGL and the
// canvas trace, using exactly the same quantized screen position as the dots.
export function drawStrike(c,x,y,colour,energy){
 c.save();c.globalAlpha=energy;
 const halo=c.createRadialGradient(x,y,0,x,y,19);
 halo.addColorStop(0,colour);halo.addColorStop(.3,rgba(colour,.58));halo.addColorStop(1,rgba(colour,0));
 c.fillStyle=halo;c.fillRect(x-19,y-19,38,38);
 c.strokeStyle=colour;c.lineWidth=1.4;c.beginPath();c.arc(x,y,6,0,TAU);c.stroke();
 c.fillStyle='#fff8dc';c.beginPath();c.arc(x,y,3,0,TAU);c.fill();c.restore();
}

// Reserve the selected star's caption first. At high densities a missing
// neighbour is easier to read than two pitches sharing the same pixels.
export function placeStarLabels(points,bounds,size){
 const placed=[];
 const markers=points.map(p=>({point:p,x:p.x,y:p.y,w:p.selected?16:9,h:p.selected?16:9}));
 const overlaps=(a,b)=>Math.abs(a.x-b.x)*2<a.w+b.w&&Math.abs(a.y-b.y)*2<a.h+b.h;
 for(const point of [...points].sort((a,b)=>Number(b.selected)-Number(a.selected))){
  const w=Math.ceil(point.text.length*size*.65)+4,h=size+3;
  let fallback;
  for(const [dx,dy] of [[1,-1],[-1,-1],[1,1],[-1,1]]){
   const x=point.x+dx*(7+w/2),y=point.y+dy*(4+h/2);
   if(x-w/2<bounds.left||x+w/2>bounds.right||y-h/2<bounds.top||y+h/2>bounds.bottom)continue;
   const box={...point,x,y,w,h};
   if(placed.some(other=>overlaps(box,other)))continue;
   if(markers.some(other=>other.point!==point&&overlaps(box,other))){if(point.selected)fallback??=box;continue;}
   placed.push(box);fallback=null;break;
  }
  if(fallback)placed.push(fallback);
 }
 return placed;
}

const screw=(c,x,y,r,angle)=>{const g=c.createRadialGradient(x-r*.3,y-r*.3,0,x,y,r);g.addColorStop(0,'#7b8088');g.addColorStop(.6,'#3a3e45');g.addColorStop(1,'#15171b');c.fillStyle=g;c.beginPath();c.arc(x,y,r,0,TAU);c.fill();c.strokeStyle='rgba(0,0,0,.75)';c.lineWidth=Math.max(1,r*.28);c.beginPath();c.moveTo(x-Math.cos(angle)*r*.7,y-Math.sin(angle)*r*.7);c.lineTo(x+Math.cos(angle)*r*.7,y+Math.sin(angle)*r*.7);c.stroke();};

function panel(c,r){
 // Brushed, slightly blue-black metal with a bevelled edge.
 const g=c.createLinearGradient(r.x,r.y,r.x,r.y+r.h);g.addColorStop(0,'#14171c');g.addColorStop(.5,'#0c0e12');g.addColorStop(1,'#08090c');c.fillStyle=g;c.beginPath();c.roundRect(r.x,r.y,r.w,r.h,10);c.fill();
 c.save();c.beginPath();c.roundRect(r.x,r.y,r.w,r.h,10);c.clip();for(let y=r.y;y<r.y+r.h;y+=2){c.fillStyle=`rgba(255,255,255,${.006+.012*Math.abs(Math.sin(y*12.9898)*43758.5453%1)})`;c.fillRect(r.x,y,r.w,1);}c.restore();
 c.strokeStyle='rgba(255,255,255,.09)';c.lineWidth=1;c.beginPath();c.roundRect(r.x+.5,r.y+.5,r.w-1,r.h-1,10);c.stroke();c.strokeStyle='rgba(0,0,0,.7)';c.beginPath();c.roundRect(r.x+1.5,r.y+1.5,r.w-3,r.h-3,9);c.stroke();
}

/** Panels, bezels and idle phosphor, drawn beneath the plots. */
export function drawConsoleBack(c,left,right,tube,scope,v,level){
 panel(c,left);panel(c,right);
 // Round tube: machined ring, then dark glass with warm phosphor.
 const R=tube.r*1.05,ring=Math.max(7,tube.r*.07);
 const metal=c.createLinearGradient(tube.x-R,tube.y-R,tube.x+R,tube.y+R);metal.addColorStop(0,'#5d636c');metal.addColorStop(.35,'#1d2026');metal.addColorStop(.65,'#0c0d10');metal.addColorStop(1,'#3b4048');
 c.fillStyle=metal;c.beginPath();c.arc(tube.x,tube.y,R+ring,0,TAU);c.fill();c.strokeStyle='rgba(0,0,0,.8)';c.lineWidth=2;c.beginPath();c.arc(tube.x,tube.y,R+1,0,TAU);c.stroke();c.strokeStyle='rgba(255,255,255,.14)';c.lineWidth=1;c.beginPath();c.arc(tube.x,tube.y,R+ring-.5,Math.PI*.9,Math.PI*1.7);c.stroke();
 for(let k=0;k<6;k++){const a=k/6*TAU+.52;screw(c,tube.x+Math.cos(a)*(R+ring*.5),tube.y+Math.sin(a)*(R+ring*.5),Math.max(2,ring*.22),a*2.3);}
 // Bearing marks engraved in the ring.
 for(let k=0;k<72;k++){const a=k/72*TAU,inner=R+ring*(k%6?.74:.56);c.strokeStyle=rgba(v.polarColour,k%6?.25:.55);c.lineWidth=.8;c.beginPath();c.moveTo(tube.x+Math.cos(a)*inner,tube.y+Math.sin(a)*inner);c.lineTo(tube.x+Math.cos(a)*(R+ring*.92),tube.y+Math.sin(a)*(R+ring*.92));c.stroke();}
 const glass=c.createRadialGradient(tube.x,tube.y,0,tube.x,tube.y,R);glass.addColorStop(0,rgba(v.polarColour,.11+level*.08));glass.addColorStop(.7,rgba(v.polarColour,.045));glass.addColorStop(1,'#020203');c.fillStyle='#030304';c.beginPath();c.arc(tube.x,tube.y,R,0,TAU);c.fill();c.fillStyle=glass;c.fill();
 // Rectangular tube.
 const b=Math.max(8,Math.min(scope.w,scope.h)*.03),rad=Math.min(scope.w,scope.h)*.08;
 const frame=c.createLinearGradient(scope.x,scope.y,scope.x+scope.w,scope.y+scope.h);frame.addColorStop(0,'#565c66');frame.addColorStop(.4,'#191c21');frame.addColorStop(.7,'#0b0c0f');frame.addColorStop(1,'#353a42');
 c.fillStyle=frame;c.beginPath();c.roundRect(scope.x-b,scope.y-b,scope.w+b*2,scope.h+b*2,rad+b);c.fill();
 for(const [sx,sy]of[[0,0],[1,0],[0,1],[1,1]])screw(c,scope.x-b*.5+sx*(scope.w+b),scope.y-b*.5+sy*(scope.h+b),Math.max(2,b*.24),sx+sy*2+.4);
 c.fillStyle='#030304';c.beginPath();c.roundRect(scope.x,scope.y,scope.w,scope.h,rad);c.fill();
 const glow=c.createRadialGradient(scope.x+scope.w/2,scope.y+scope.h/2,0,scope.x+scope.w/2,scope.y+scope.h/2,Math.hypot(scope.w,scope.h)*.55);glow.addColorStop(0,rgba(v.phaseColour,.1+level*.08));glow.addColorStop(.75,rgba(v.phaseColour,.035));glow.addColorStop(1,rgba(v.phaseColour,0));c.fillStyle=glow;c.fill();
}

/** Convex glass over both tubes: rim falloff, reflection and a fine aperture mask. */
export function drawConsoleFront(c,tube,scope,v,time){
 const R=tube.r*1.05;
 c.save();c.beginPath();c.arc(tube.x,tube.y,R,0,TAU);c.clip();
 const rim=c.createRadialGradient(tube.x,tube.y,R*.62,tube.x,tube.y,R);rim.addColorStop(0,'rgba(0,0,0,0)');rim.addColorStop(.85,'rgba(0,0,0,.34)');rim.addColorStop(1,'rgba(0,0,0,.82)');c.fillStyle=rim;c.fillRect(tube.x-R,tube.y-R,R*2,R*2);
 const shine=c.createRadialGradient(tube.x-R*.42,tube.y-R*.5,0,tube.x-R*.42,tube.y-R*.5,R*.75);shine.addColorStop(0,'rgba(255,255,255,.13)');shine.addColorStop(.5,'rgba(255,255,255,.03)');shine.addColorStop(1,'rgba(255,255,255,0)');c.fillStyle=shine;c.fillRect(tube.x-R,tube.y-R,R*2,R*2);
 c.strokeStyle='rgba(255,255,255,.2)';c.lineWidth=Math.max(1.5,R*.012);c.lineCap='round';c.beginPath();c.arc(tube.x,tube.y,R*.955,Math.PI*1.08,Math.PI*1.42);c.stroke();c.strokeStyle='rgba(255,255,255,.07)';c.beginPath();c.arc(tube.x,tube.y,R*.955,Math.PI*.12,Math.PI*.3);c.stroke();
 for(let y=tube.y-R;y<tube.y+R;y+=3){c.fillStyle='rgba(0,0,0,.14)';c.fillRect(tube.x-R,y,R*2,1);}
 c.restore();
 const rad=Math.min(scope.w,scope.h)*.08;
 c.save();c.beginPath();c.roundRect(scope.x,scope.y,scope.w,scope.h,rad);c.clip();
 for(const [x0,y0,x1,y1]of[[0,0,0,.16],[0,1,0,.84],[0,0,.1,0],[1,0,.9,0]]){const g=c.createLinearGradient(scope.x+scope.w*x0,scope.y+scope.h*y0,scope.x+scope.w*x1,scope.y+scope.h*y1);g.addColorStop(0,'rgba(0,0,0,.75)');g.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=g;c.fillRect(scope.x,scope.y,scope.w,scope.h);}
 const shine2=c.createLinearGradient(scope.x,scope.y,scope.x+scope.w*.55,scope.y+scope.h*.6);shine2.addColorStop(0,'rgba(255,255,255,.1)');shine2.addColorStop(.35,'rgba(255,255,255,.022)');shine2.addColorStop(1,'rgba(255,255,255,0)');c.fillStyle=shine2;c.beginPath();c.moveTo(scope.x,scope.y);c.lineTo(scope.x+scope.w*.62,scope.y);c.quadraticCurveTo(scope.x+scope.w*.2,scope.y+scope.h*.2,scope.x,scope.y+scope.h*.7);c.fill();
 for(let y=scope.y;y<scope.y+scope.h;y+=3){c.fillStyle='rgba(0,0,0,.14)';c.fillRect(scope.x,y,scope.w,1);}
 // A slow refresh bar drifts down the tube.
 const bar=scope.y+((time*.07)%1)*scope.h,band=c.createLinearGradient(0,bar-scope.h*.08,0,bar);band.addColorStop(0,rgba(v.phaseColour,0));band.addColorStop(1,rgba(v.phaseColour,.035));c.fillStyle=band;c.fillRect(scope.x,bar-scope.h*.08,scope.w,scope.h*.08);
 c.restore();
}

/** Slide control: recessed slot, lit travel and a ridged cap. */
export function drawFader(c,x,y,w,fraction,colour){
 const slot=6,top=y-slot/2;
 c.fillStyle='#020203';c.beginPath();c.roundRect(x,top,w,slot,3);c.fill();c.strokeStyle='rgba(255,255,255,.1)';c.lineWidth=1;c.beginPath();c.moveTo(x+2,top+slot+.5);c.lineTo(x+w-2,top+slot+.5);c.stroke();c.strokeStyle='rgba(0,0,0,.9)';c.beginPath();c.moveTo(x+2,top+.5);c.lineTo(x+w-2,top+.5);c.stroke();
 const lit=c.createLinearGradient(x,0,x+w*fraction,0);lit.addColorStop(0,rgba(colour,.25));lit.addColorStop(1,rgba(colour,.95));c.fillStyle=lit;c.beginPath();c.roundRect(x+1.5,top+2,Math.max(0,w*fraction-3),slot-4,1);c.fill();
 for(let k=0;k<=10;k++){c.fillStyle=rgba(colour,k%5?.2:.45);c.fillRect(x+w*k/10-.5,top+slot+3,1,k%5?2:4);}
 const cx=x+w*clamp(fraction),cw=9,ch=18;
 c.fillStyle='rgba(0,0,0,.55)';c.beginPath();c.roundRect(cx-cw/2+1,y-ch/2+2,cw,ch,2);c.fill();
 const cap=c.createLinearGradient(cx-cw/2,0,cx+cw/2,0);cap.addColorStop(0,'#8d939c');cap.addColorStop(.5,'#3c4047');cap.addColorStop(1,'#1b1d21');c.fillStyle=cap;c.beginPath();c.roundRect(cx-cw/2,y-ch/2,cw,ch,2);c.fill();
 c.fillStyle=colour;c.fillRect(cx-.75,y-ch/2+2,1.5,ch-4);c.fillStyle='rgba(255,255,255,.3)';c.fillRect(cx-cw/2,y-ch/2,cw,1);
}
