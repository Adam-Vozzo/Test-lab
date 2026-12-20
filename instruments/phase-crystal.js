// The glass block around Phase Volume's figure.
//
// The phase-space figure is treated as a sub-surface laser engraving: points of
// light suspended inside a block of optical glass that stands on a lit plinth.
// Faces behind the figure are drawn first, then the figure, then the faces and
// edges toward the viewer, so the engraving sits inside the glass.
import {clamp,rgba,line} from './kit.js';

export const reflectionColour='#ffbe83';

const FACES=[[[0,1,3,2],[-1,0,0]],[[4,5,7,6],[1,0,0]],[[0,1,5,4],[0,-1,0]],[[2,3,7,6],[0,1,0]],[[0,2,6,4],[0,0,-1]],[[1,3,7,5],[0,0,1]]];
const EDGES=[[0,1],[2,3],[4,5],[6,7],[0,2],[1,3],[4,6],[5,7],[0,4],[1,5],[2,6],[3,7]];

/** Project the block for the current view. `g` carries the figure's scale and rotation. */
export function crystalGeometry(g){
 const bx=g.sx*1.16,by=g.sy*1.2,bz=Math.max(g.zBound*1.18,g.sx*.3);
 const project=(x,y,z)=>{const xr=x*g.ca+z*g.sa,zr=z*g.ca-x*g.sa,yr=y*g.ct-zr*g.st;return{x:g.cx+xr*g.fit,y:g.cy-yr*g.fit,d:zr*g.ct+y*g.st};};
 const corners=[];for(const x of[-bx,bx])for(const y of[-by,by])for(const z of[-bz,bz])corners.push(project(x,y,z));
 const faces=FACES.map(([index,n])=>({index,points:index.map(i=>corners[i]),front:project(n[0],n[1],n[2]).d-project(0,0,0).d>0,normal:n}));
 const edges=EDGES.map(([a,b])=>({a:corners[a],b:corners[b],front:faces.some(f=>f.front&&f.index.includes(a)&&f.index.includes(b))}));
 return{corners,faces,edges,project,bx,by,bz,lowest:Math.max(...corners.map(p=>p.y)),left:Math.min(...corners.map(p=>p.x)),right:Math.max(...corners.map(p=>p.x)),top:Math.min(...corners.map(p=>p.y))};
}
const path=(c,points)=>{c.beginPath();points.forEach((p,i)=>i?c.lineTo(p.x,p.y):c.moveTo(p.x,p.y));c.closePath();};

// The handle follows the visible side of the block, including rotated looks.
// Its three notches correspond to the three playable sixteenth-note offsets.
export function drawReflection(c,k,v,spread,light){
 const side=k.project(k.bx,0,0).d>=0?k.bx:-k.bx;
 const near=k.project(side,k.by*.56,k.bz),far=k.project(side,k.by*.56,-k.bz);
 const span=Math.hypot(far.x-near.x,far.y-near.y);
 if(!v.crystal||span<30)return null;
 const at=f=>k.project(side,k.by*.56,k.bz*(1-2*f));
 const p=at(.16+spread*.7),intensity=v.crystal*(.64+.36*light);
 c.save();
 if(spread>0){
   // A thin cut through the glass marks the current delayed plane.
   const z=k.bz*(.68-1.4*spread);
   path(c,[k.project(-k.bx,k.by,z),k.project(k.bx,k.by,z),k.project(k.bx,-k.by,z),k.project(-k.bx,-k.by,z)]);
   c.strokeStyle=rgba(reflectionColour,(.09+.32*light)*v.crystal);c.lineWidth=1;c.stroke();
 }
 line(c,[near,far],rgba(reflectionColour,.6*intensity));
 for(let i=0;i<4;i++){
   const q=at(.16+i*.7/3);
   line(c,[[q.x,q.y-4],[q.x,q.y+4]],rgba(reflectionColour,intensity));
 }
 const glow=c.createRadialGradient(p.x,p.y,0,p.x,p.y,24);
 glow.addColorStop(0,rgba(reflectionColour,.7*intensity));glow.addColorStop(1,rgba(reflectionColour,0));
 c.fillStyle=glow;c.fillRect(p.x-24,p.y-24,48,48);
 c.translate(p.x,p.y);c.rotate(Math.PI/4);
 c.fillStyle=rgba('#231c17',v.crystal);c.fillRect(-6,-6,12,12);
 c.strokeStyle=rgba(reflectionColour,Math.min(1,v.crystal*1.25));c.lineWidth=1.5;c.strokeRect(-6,-6,12,12);
 c.fillStyle=rgba(reflectionColour,v.crystal);c.fillRect(-2.5,-2.5,5,5);
 c.restore();
 return {...p,travel:span*.7};
}

/** Studio backdrop, plinth, light entering the base and the far faces of the block. */
export function drawCrystalBack(c,w,h,k,v,level){
 const glass=clamp(v.crystal??.8),tone=v.phaseColour,cx=(k.left+k.right)/2,span=k.right-k.left;
 c.fillStyle=v.background;c.fillRect(0,0,w,h);
 // A pool of light on the table and a soft spot behind the block.
 const spot=c.createRadialGradient(cx,k.top+(k.lowest-k.top)*.45,0,cx,k.top+(k.lowest-k.top)*.45,Math.max(w,h)*.62);spot.addColorStop(0,rgba(tone,.1+level*.06));spot.addColorStop(.5,rgba(tone,.03));spot.addColorStop(1,rgba(tone,0));c.fillStyle=spot;c.fillRect(0,0,w,h);
 if(glass<=0)return;
 const bottom=k.faces.find(f=>f.normal[1]===-1),plinth=Math.max(14,span*.05);
 const pool=c.createRadialGradient(cx,k.lowest+plinth,0,cx,k.lowest+plinth,span*.9);pool.addColorStop(0,rgba(tone,(.22+level*.25)*glass));pool.addColorStop(1,rgba(tone,0));c.save();c.translate(0,(k.lowest+plinth)*(1-.28));c.scale(1,.28);c.fillStyle=pool;c.fillRect(cx-span,k.lowest+plinth-span,span*2,span*2);c.restore();
 // Plinth: the bottom face extruded downward, dark with a lit upper rim.
 const order=[...bottom.points].sort((a,b)=>a.x-b.x),hull=[order[0],...bottom.points.filter(p=>p!==order[0]&&p!==order[3]).sort((a,b)=>b.y-a.y).slice(0,1),order[3]];
 c.fillStyle='#090b10';c.beginPath();c.moveTo(hull[0].x,hull[0].y);for(const p of hull.slice(1))c.lineTo(p.x,p.y);for(const p of [...hull].reverse())c.lineTo(p.x,p.y+plinth);c.closePath();c.fill();
 const side=c.createLinearGradient(0,k.lowest-plinth,0,k.lowest+plinth);side.addColorStop(0,rgba(tone,.3*glass));side.addColorStop(1,rgba(tone,0));c.fillStyle=side;c.fill();
 c.strokeStyle=rgba('#ffffff',.5*glass);c.lineWidth=1;c.beginPath();c.moveTo(hull[0].x,hull[0].y);for(const p of hull.slice(1))c.lineTo(p.x,p.y);c.stroke();
 // The lit base: light enters the glass from below and fades as it climbs.
 path(c,bottom.points);const base=c.createRadialGradient(cx,(bottom.points[0].y+bottom.points[2].y)/2,0,cx,(bottom.points[0].y+bottom.points[2].y)/2,span*.6);base.addColorStop(0,rgba('#ffffff',(.5+level*.4)*glass));base.addColorStop(.4,rgba(tone,(.3+level*.3)*glass));base.addColorStop(1,rgba(tone,.03*glass));c.fillStyle=base;c.fill();
 for(const f of k.faces){if(f.front)continue;path(c,f.points);const g=c.createLinearGradient(0,k.lowest,0,k.top);g.addColorStop(0,rgba(tone,(.16+level*.12)*glass));g.addColorStop(.7,rgba(tone,.025*glass));g.addColorStop(1,rgba(tone,.05*glass));c.fillStyle=g;c.fill();}
 for(const e of k.edges){if(e.front)continue;c.strokeStyle=rgba(tone,.22*glass);c.lineWidth=1;c.beginPath();c.moveTo(e.a.x,e.a.y);c.lineTo(e.b.x,e.b.y);c.stroke();}
}

/** Near faces, bevelled edges split into colour, glints and the engraved scales. */
export function drawCrystalFront(c,k,v,level,time){
 const glass=clamp(v.crystal??.8),split=clamp(v.dispersion??.6),tone=v.phaseColour;if(glass<=0)return;
 for(const f of k.faces){if(!f.front)continue;
  path(c,f.points);const a=f.points[0],b=f.points[2],sheen=c.createLinearGradient(a.x,a.y,b.x,b.y);sheen.addColorStop(0,rgba('#ffffff',.075*glass));sheen.addColorStop(.45,rgba('#ffffff',.012*glass));sheen.addColorStop(1,rgba(tone,.06*glass));c.fillStyle=sheen;c.fill();
  // A reflected window band slides slowly across each near face.
  c.save();path(c,f.points);c.clip();const xs=f.points.map(p=>p.x),ys=f.points.map(p=>p.y),x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys),u=((time*.02+f.normal[0]*.3+f.normal[2]*.17)%1+1)%1,bx=x0+(x1-x0)*(.15+u*.6),bw=(x1-x0)*.12;
  c.fillStyle=rgba('#ffffff',.05*glass);c.beginPath();c.moveTo(bx,y0);c.lineTo(bx+bw,y0);c.lineTo(bx+bw-(y1-y0)*.35,y1);c.lineTo(bx-(y1-y0)*.35,y1);c.fill();c.fillRect(bx+bw*1.35,y0,bw*.18,y1-y0);c.restore();
 }
 c.save();c.globalCompositeOperation='lighter';c.lineCap='round';
 for(const e of k.edges){if(!e.front)continue;const dx=e.b.x-e.a.x,dy=e.b.y-e.a.y,len=Math.hypot(dx,dy)||1,nx=-dy/len,ny=dx/len;
  for(const [colour,offset]of[['#ff3b5c',-1],['#5dff9a',0],['#4d7dff',1]]){const o=offset*(.6+split*1.6);c.strokeStyle=rgba(colour,(.5+level*.2)*glass);c.lineWidth=1.3;c.beginPath();c.moveTo(e.a.x+nx*o,e.a.y+ny*o);c.lineTo(e.b.x+nx*o,e.b.y+ny*o);c.stroke();}}
 // Glints where near edges meet, breathing with the sound.
 const near=[...k.corners].sort((a,b)=>b.d-a.d).slice(0,3);near.forEach((p,i)=>{const s=(7+i*3)*(1+level*1.2+.25*Math.sin(time*1.3+i*2)),g=c.createRadialGradient(p.x,p.y,0,p.x,p.y,s*1.6);g.addColorStop(0,rgba('#ffffff',.9*glass));g.addColorStop(.25,rgba(tone,.35*glass));g.addColorStop(1,rgba(tone,0));c.fillStyle=g;c.fillRect(p.x-s*2,p.y-s*2,s*4,s*4);c.strokeStyle=rgba('#ffffff',.7*glass);c.lineWidth=.8;c.beginPath();c.moveTo(p.x-s*1.5,p.y);c.lineTo(p.x+s*1.5,p.y);c.moveTo(p.x,p.y-s*1.5);c.lineTo(p.x,p.y+s*1.5);c.stroke();});
 c.restore();
 // Engraved scales along the front lower edge (carrier) and a front upright (modulator).
 const ticks=(from,to,count,label,side)=>{const dx=to.x-from.x,dy=to.y-from.y,len=Math.hypot(dx,dy)||1,nx=-dy/len*side,ny=dx/len*side;c.strokeStyle=rgba(tone,v.guideOpacity*.75);c.lineWidth=.8;for(let i=0;i<=count;i++){const f=i/count,x=from.x+dx*f,y=from.y+dy*f,size=i%4===0?7:3.5;c.beginPath();c.moveTo(x,y);c.lineTo(x+nx*size,y+ny*size);c.stroke();}
  c.save();c.translate(from.x+dx*.5+nx*17,from.y+dy*.5+ny*17);let angle=Math.atan2(dy,dx);if(Math.abs(angle)>Math.PI/2)angle+=Math.PI;c.rotate(angle);c.font='9px "SFMono-Regular",Consolas,"Liberation Mono",monospace';c.textAlign='center';c.textBaseline='middle';c.fillStyle=rgba(tone,Math.min(1,v.guideOpacity*1.1));c.fillText(label,0,0);c.restore();};
 const frontZ=k.project(0,0,k.bz).d>k.project(0,0,-k.bz).d?k.bz:-k.bz,frontX=k.project(k.bx,0,0).d>k.project(-k.bx,0,0).d?k.bx:-k.bx;
 const a=k.project(-k.bx,-k.by,frontZ),b=k.project(k.bx,-k.by,frontZ);ticks(a.x<b.x?a:b,a.x<b.x?b:a,24,'CARRIER',1);
 ticks(k.project(frontX,-k.by,frontZ),k.project(frontX,k.by,frontZ),16,'MODULATOR',k.project(frontX,0,frontZ).x>k.project(0,0,0).x?1:-1);
}
