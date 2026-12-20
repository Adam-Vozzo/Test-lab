// Three.js view of Grove: an endless voxel landscape lit by a moving sun.
//
// Terrain is meshed face by face from the heightfield, with per-vertex ambient
// occlusion and strata on exposed sides, in full detail around the island and in
// coarser columns out to a horizon hidden by haze. Water is a shader plane that
// reads the heightfield for depth tint and shoreline foam; a sky dome meets the haze.
// Animals are small voxel models with articulated parts. Sound events become
// visible: voxel notes rise from singers, ripples spread from croaks, dust
// puffs from footfalls. Camera maths works without WebGL, so picking and the
// 2D fallback share it.
import * as THREE from '../vendor/three.module.min.js';
import {SIZE,SEA,EXTENT,daylightAt,materialAt,seeded} from './grove-world.js';

const TAU=Math.PI*2,clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),lerp=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
const hash=(x,y,z)=>{const h=Math.sin(x*127.1+y*311.7+z*74.7)*43758.5453;return h-Math.floor(h);};
const rgb=hex=>{const n=parseInt(String(hex).replace('#',''),16);return[(n>>16&255)/255,(n>>8&255)/255,(n&255)/255];};
const mixc=(a,b,t)=>[lerp(a[0],b[0],t),lerp(a[1],b[1],t),lerp(a[2],b[2],t)];
const mul=(c,k)=>[c[0]*k,c[1]*k,c[2]*k];
// sRGB to linear, so vertex colours match the material colour pipeline.
const lin=c=>c.map(v=>v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4));

export const SPECIES_COLOUR={hare:'#ffcf7a',frog:'#9be86a',finch:'#ff8a9a',bee:'#ffe04a',firefly:'#e2ff7a'};
export const DEGREE_COLOURS=['#f2f0e8','#ffd34a','#ff8f5a','#ff6f9a','#c78bff','#7fb2ff','#8fe0d6'];

/** Reduced motion holds the light direction and palette between changes of phase. */
export function skyDay(day,reduced){
 if(!reduced)return day;
 if(day<.21||day>=.79)return 0;
 if(day<.3)return .26;
 if(day<.7)return .46;
 return .74;
}

/** Sky colours over the day: [zenith, horizon] keyed by time of day. */
const SKY=[[0,'#0b1430','#1c2a4a'],[.2,'#1a2350','#3a3a66'],[.25,'#5a6fb0','#f3a07a'],[.3,'#6fa6e0','#f6d6a8'],[.5,'#5fa8ec','#cfe8f6'],[.7,'#6a9ad8','#f4cfa0'],[.75,'#584e9a','#f08a6a'],[.8,'#24285a','#4a3a6a'],[1,'#0b1430','#1c2a4a']];
export function skyAt(day){for(let i=1;i<SKY.length;i++)if(day<=SKY[i][0]){const [a0,z0,h0]=SKY[i-1],[a1,z1,h1]=SKY[i],t=(day-a0)/Math.max(1e-6,a1-a0);return{zenith:mixc(rgb(z0),rgb(z1),t),horizon:mixc(rgb(h0),rgb(h1),t)};}return{zenith:rgb('#0b1430'),horizon:rgb('#1c2a4a')};}
const css=c=>`rgb(${c.map(v=>Math.round(clamp(v)*255)).join(',')})`;

/** Detailed voxels around the island; beyond, 2×2 columns that fade into the haze. */
export const FINE={min:-32,max:SIZE+32};
const isFine=(x,z)=>x>=FINE.min&&x<FINE.max&&z>=FINE.min&&z<FINE.max;
/** Height as drawn: single columns near the island, the 2×2 block's centre beyond. */
export function renderedHeight(world,x,z){
 if(x<EXTENT.min||z<EXTENT.min||x>=EXTENT.max||z>=EXTENT.max)return null;
 if(isFine(x,z))return world.height(x,z);
 const bx=x-((x-EXTENT.min)%2),bz=z-((z-EXTENT.min)%2);return world.height(bx+1,bz+1);
}

/** Face-by-face voxel mesh of the landscape with ambient occlusion and strata. */
export function buildTerrain(world,look){
 const pos=[],nor=[],col=[],idx=[],ao=clamp(look.ambientOcclusion??.8);
 const grass=rgb(look.grassColour||'#7fb24a'),dirt=rgb('#8a5c3c'),dirtDeep=rgb('#6c4532'),stone=rgb('#8d8c92'),stoneDark=rgb('#5f5b5c'),snow=rgb('#f3f6f8'),sand=rgb('#e2cc94'),bed=rgb('#b49c6e');
 const rh=(x,z)=>renderedHeight(world,x,z);
 const quad=(o,u,v,n,cs)=>{const i=pos.length/3,corners=[o,[o[0]+u[0],o[1]+u[1],o[2]+u[2]],[o[0]+u[0]+v[0],o[1]+u[1]+v[1],o[2]+u[2]+v[2]],[o[0]+v[0],o[1]+v[1],o[2]+v[2]]];for(let k=0;k<4;k++){pos.push(...corners[k]);nor.push(...n);col.push(...lin(cs[k]));}
  // Split along the brighter diagonal so occlusion gradients do not crease.
  const l=k=>cs[k][0]+cs[k][1]+cs[k][2];if(l(0)+l(2)>=l(1)+l(3))idx.push(i,i+1,i+2,i,i+2,i+3);else idx.push(i+1,i+2,i+3,i+1,i+3,i);};
 const topColour=(x,z,h)=>{const m=materialAt(h);return m==='grass'?mixc(grass,mul(grass,1.12),hash(x,h,z)*.6):m==='sand'?sand:m==='bed'?bed:m==='snow'?snow:mixc(stone,stoneDark,hash(x,h,z)*.5);};
 const sideColour=(x,y,z,h)=>{
  const m=materialAt(h),j=.93+hash(x,y,z)*.12;
  if(y===h-1)return mul(m==='grass'?mul(grass,.92):m==='snow'?snow:m==='stone'?stone:m==='bed'?bed:sand,j);
  if(m==='stone'||m==='snow'||y>=10)return mul(mixc(stone,stoneDark,hash(x,y*2,z)),j);
  if(y<2)return mul(mixc(dirtDeep,stoneDark,.5),j);
  return mul(y%3===0?dirtDeep:dirt,j*(m==='sand'||m==='bed'?1.06:1));
 };
 const occ=v=>1-(1-[.5,.68,.84,1][v])*ao;
 const SIDES=[[1,0,(x,y,z,S)=>[x+S,y,z],S=>[0,1,0],S=>[0,0,S],[1,0,0]],[-1,0,(x,y,z)=>[x,y,z],S=>[0,0,S],S=>[0,1,0],[-1,0,0]],[0,1,(x,y,z,S)=>[x,y,z+S],S=>[S,0,0],S=>[0,1,0],[0,0,1]],[0,-1,(x,y,z)=>[x,y,z],S=>[0,1,0],S=>[S,0,0],[0,0,-1]]];
 const cell=(x,z,S)=>{
  const h=rh(x,z),base=topColour(x,z,h);
  // Top face with per-corner occlusion from the neighbouring columns.
  const corner=(dx,dz)=>{const cx=x+(dx>0?S:0),cz=z+(dz>0?S:0),px=dx>0?cx:cx-1,pz=dz>0?cz-1:cz,qx=dx>0?cx-1:cx,qz=dz>0?cz:cz-1;const s1=(rh(px,pz)??h)>h,s2=(rh(qx,qz)??h)>h,c=(rh(px,qz)??h)>h;return occ(s1&&s2?0:3-(s1+s2+c));};
  quad([x,h,z],[0,0,S],[S,0,0],[0,1,0],[mul(base,corner(-1,-1)),mul(base,corner(-1,1)),mul(base,corner(1,1)),mul(base,corner(1,-1))]);
  for(const [dx,dz,o,u,v,n]of SIDES){
   // The lowest neighbour along this edge decides how far down the side shows.
   let nh=Infinity;for(let k=0;k<S;k++){const nx=dx>0?x+S:dx<0?x-1:x+k,nz=dz>0?z+S:dz<0?z-1:z+k,value=rh(nx,nz);nh=Math.min(nh,value??h);}
   if(nh>=h)continue;
   const U=u(S),V=v(S),vertical=U[1]===1;
   if(S===1){
    for(let y=nh;y<h;y++){
     let c=sideColour(x,y,z,h);const contact=y===nh?occ(1):1,lip=y===h-1?1.06:1;let upper=c;
     // Grass and snow caps hang over the side of the top voxel.
     if(y===h-1&&(materialAt(h)==='grass'||materialAt(h)==='snow')){upper=mul(base,.96);c=mixc(sideColour(x,y-1,z,h),base,.45);}
     const lo=mul(c,contact),hi=mul(upper,lip);quad(o(x,y,z,S),U,V,n,vertical?[lo,hi,hi,lo]:[lo,lo,hi,hi]);
    }
   }else{
    // Far columns: one quad per run, shaded from cap to footing.
    const run=h-nh,Ur=vertical?[0,run,0]:U,Vr=vertical?V:[0,run,0],top=materialAt(h)==='grass'?mul(grass,.85):sideColour(x,h-1,z,h),foot=mul(sideColour(x,nh,z,h),occ(1));
    quad(o(x,nh,z,S),Ur,Vr,n,vertical?[foot,top,top,foot]:[foot,foot,top,top]);
   }
  }
 };
 for(let z=EXTENT.min;z<EXTENT.max;z+=1)for(let x=EXTENT.min;x<EXTENT.max;x+=1){
  if(isFine(x,z))cell(x,z,1);
  else if((x-EXTENT.min)%2===0&&(z-EXTENT.min)%2===0)cell(x,z,2);
 }
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));g.setIndex(idx);g.computeBoundingSphere();return g;
}

/** Trees beyond the island: scenery only, in coarser voxels, thickening into forest. */
function sceneryTrees(world){
 const r=seeded(world.seed+303),out=[];
 for(let attempt=0;attempt<2600&&out.length<110;attempt++){
  const x=Math.floor(-60+r()*(SIZE+120)),z=Math.floor(-60+r()*(SIZE+120));if(x>=-2&&z>=-2&&x<SIZE+2&&z<SIZE+2)continue;
  const fine=isFine(x,z),bx=fine?x:x-((x-EXTENT.min)%2),bz=fine?z:z-((z-EXTENT.min)%2),h=renderedHeight(world,bx,bz);if(h===null||materialAt(h)!=='grass'||h<SEA+1)continue;
  const forest=Math.sin(x*.09+1.7)*Math.cos(z*.07-.4);if(r()>.25+forest*.6)continue;if(out.some(t=>(t.x-bx)**2+(t.z-bz)**2<10))continue;
  out.push({x:bx+(fine?0:.5),z:bz+(fine?0:.5),base:h,trunk:3+Math.floor(r()*3),radius:1.6+r()*1.2,kind:r()<.2?'birch':'oak',seed:Math.floor(r()*1e6),step:fine?.5:1});
 }
 return out;
}

/** Leaves and trunks as one mesh; leaves carry a sway weight for the wind shader. */
function buildTrees(world,look){
 const pos=[],nor=[],col=[],sway=[],idx=[],leaf=rgb(look.leafColour||'#4f9a3a');
 const box=(cx,cy,cz,sx,sy,sz,c,s)=>{const faces=[[[1,0,0],[0,1,0],[0,0,1]],[[-1,0,0],[0,0,1],[0,1,0]],[[0,1,0],[0,0,1],[1,0,0]],[[0,-1,0],[1,0,0],[0,0,1]],[[0,0,1],[1,0,0],[0,1,0]],[[0,0,-1],[0,1,0],[1,0,0]]];
  for(const [n,u,v]of faces){const i=pos.length/3;
   // Each face starts at its minimum corner; u and v span it with u×v along the normal.
   const ox=cx-sx/2+(n[0]>0?sx:0),oy=cy-sy/2+(n[1]>0?sy:0),oz=cz-sz/2+(n[2]>0?sz:0),U=[u[0]*sx,u[1]*sy,u[2]*sz],V=[v[0]*sx,v[1]*sy,v[2]*sz];
   const shade=n[1]>0?1.08:n[1]<0?.62:n[0]?.86:.94,cc=lin(mul(c,shade));
   for(const p of[[ox,oy,oz],[ox+U[0],oy+U[1],oz+U[2]],[ox+U[0]+V[0],oy+U[1]+V[1],oz+U[2]+V[2]],[ox+V[0],oy+V[1],oz+V[2]]]){pos.push(...p);nor.push(...n);col.push(...cc);sway.push(s);}
   idx.push(i,i+1,i+2,i,i+2,i+3);}
 };
 for(const t of[...world.trees,...sceneryTrees(world)]){
  const r=seeded(t.seed),birch=t.kind==='birch',bark=birch?rgb('#e9e4d6'):rgb('#6b4a32'),x=t.x+.5,z=t.z+.5;
  for(let y=0;y<t.trunk+1;y++){box(x,t.base+y+.5,z,.5,1,.5,birch&&y%2?rgb('#3b3633'):mul(bark,.9+r()*.15),y>t.trunk-2?.15:0);}
  const cy=t.base+t.trunk+t.radius*.6,R=t.radius,step=t.step||.5,tint=birch?mixc(leaf,rgb('#b9d65a'),.55):leaf,autumn=r()<.18;
  const filled=(i,j,k)=>{const dx=i*step/R,dy=j*step/(R*.85),dz=k*step/R;return dx*dx+dy*dy+dz*dz<1-(hash(i+t.seed,j,k)*.28);};
  const n=Math.ceil(R/step)+1;
  for(let i=-n;i<=n;i++)for(let j=-n;j<=n;j++)for(let k=-n;k<=n;k++){
   if(!filled(i,j,k))continue;
   // Interior voxels are hidden; only the shell is meshed.
   if(filled(i+1,j,k)&&filled(i-1,j,k)&&filled(i,j+1,k)&&filled(i,j-1,k)&&filled(i,j,k+1)&&filled(i,j,k-1))continue;
   const light=.78+.32*clamp((j*step/R+1)/2),c=mul(autumn&&hash(i,j,k+9)<.5?mixc(tint,rgb('#e0a040'),.6):tint,light*(.9+hash(i,j+t.seed,k)*.18));
   box(x+i*step,cy+j*step,z+k*step,step,step,step,c,.35+(j*step/R+1)*.4);
  }
 }
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));g.setAttribute('sway',new THREE.Float32BufferAttribute(sway,1));g.setIndex(idx);g.computeBoundingSphere();return g;
}

/** Distance from each water cell to the nearest land, in cells, for shoreline foam. */
const W=EXTENT.max-EXTENT.min;
/** Distance from each water cell to the nearest land, in cells, for shoreline foam. */
function shoreField(world){
 const d=new Float32Array(W*W).fill(99),queue=[];
 for(let z=0;z<W;z++)for(let x=0;x<W;x++){const i=z*W+x;if(renderedHeight(world,x+EXTENT.min,z+EXTENT.min)>=SEA){d[i]=0;queue.push(i);}}
 for(let q=0;q<queue.length;q++){const i=queue[q],x=i%W,z=(i/W)|0;for(const [dx,dz]of[[1,0],[-1,0],[0,1],[0,-1]]){const nx=x+dx,nz=z+dz;if(nx<0||nz<0||nx>=W||nz>=W)continue;const j=nz*W+nx;if(d[j]>d[i]+1){d[j]=d[i]+1;queue.push(j);}}}
 return d;
}

const waterVertex=`varying vec3 vWorld;void main(){vec4 w=modelMatrix*vec4(position,1.);vWorld=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;
const waterFragment=`uniform float time;uniform vec3 shallow,deep,sky,sunDir,sunColour,fogColour;uniform float fogNear,fogFar,size,origin,sea,sunUp;uniform sampler2D heights,shore;varying vec3 vWorld;
float wave(vec2 p){return sin(p.x*1.3+time*1.1)*.5+sin(p.y*1.7-time*.9)*.4+sin((p.x+p.y)*2.9+time*1.7)*.18+sin((p.x-p.y)*4.3-time*2.3)*.1;}
void main(){vec2 uv=(vWorld.xz-origin)/size;float h=floor(texture2D(heights,uv).r*24.+.5);if(h>=sea)discard;
 float depth=clamp((sea-h)/4.,0.,1.),s=texture2D(shore,uv).r*4.;
 vec2 p=vWorld.xz;float e=.15;vec3 n=normalize(vec3(-(wave(p+vec2(e,0.))-wave(p-vec2(e,0.)))*.35,1.,-(wave(p+vec2(0.,e))-wave(p-vec2(0.,e)))*.35));
 vec3 view=normalize(cameraPosition-vWorld);float fres=pow(1.-max(dot(n,view),0.),3.);
 vec3 c=mix(shallow,deep,smoothstep(0.,1.,depth));c=mix(c,sky,fres*.55);
 float spec=pow(max(dot(reflect(-sunDir,n),view),0.),90.)*sunUp;c+=sunColour*spec*1.4;
 float band=sin(s*9.-time*1.6+wave(p*1.7)*2.)*.5+.5,foam=smoothstep(1.05,.15,s)*(.55+.45*band);c=mix(c,vec3(.96,.98,1.),foam*.85);
 float a=mix(.62,.9,depth)+foam*.3+fres*.1;
 float dist=length(cameraPosition-vWorld);c=mix(c,fogColour,smoothstep(fogNear,fogFar,dist));
 gl_FragColor=vec4(c,clamp(a,0.,1.));}`;

const skyVertex=`varying vec3 vDir;void main(){vDir=position;vec4 w=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*w;gl_Position.z=gl_Position.w;}`;
const skyFragment=`uniform vec3 zenith,horizon,sunDir,sunColour;uniform float sunUp;varying vec3 vDir;void main(){vec3 d=normalize(vDir);float e=d.y;vec3 c=mix(horizon,zenith,smoothstep(-.02,.5,e));float s=max(dot(d,sunDir),0.);c+=sunColour*(pow(s,9.)*.22+pow(s,180.)*.9)*sunUp;gl_FragColor=vec4(c,1.);}`;

/** Small voxel animals. Parts are boxes sharing one geometry; named parts animate. */
function modelFactory(){
 const cube=new THREE.BoxGeometry(1,1,1),cache=new Map();
 const mat=(c,o={})=>{const key=c+JSON.stringify(o);if(!cache.has(key))cache.set(key,o.basic?new THREE.MeshBasicMaterial({color:c,transparent:!!o.opacity,opacity:o.opacity??1,depthWrite:!o.opacity}):new THREE.MeshStandardMaterial({color:c,roughness:o.rough??.75,metalness:0,emissive:o.emissive||'#000000',emissiveIntensity:o.glow??0,transparent:!!o.opacity,opacity:o.opacity??1}));return cache.get(key);};
 const part=(group,name,c,sx,sy,sz,x,y,z,o)=>{const m=new THREE.Mesh(cube,mat(c,o));m.scale.set(sx,sy,sz);m.position.set(x,y,z);m.castShadow=!o?.opacity&&!o?.basic;if(name)group.userData[name]=m;group.add(m);return m;};
 const pivot=(group,name,x,y,z)=>{const p=new THREE.Group();p.position.set(x,y,z);group.add(p);group.userData[name]=p;return p;};
 const build={
  hare(variant){const g=new THREE.Group(),fur=['#d9a46a','#e8d2b4','#b97f52'][variant%3];
   const body=pivot(g,'body',0,0,0);part(body,null,fur,.62,.42,.42,-.04,.3,0);part(body,null,'#efe6da',.16,.16,.16,-.38,.38,0);
   const head=pivot(body,'head',.3,.5,0);part(head,null,fur,.32,.3,.3,.04,0,0);part(head,null,'#1b1412',.05,.06,.05,.16,.05,.1);part(head,null,'#1b1412',.05,.06,.05,.16,.05,-.1);part(head,null,'#e7a0a0',.04,.04,.06,.2,-.04,0);
   const ears=pivot(head,'ears',-.02,.14,0);part(ears,null,fur,.07,.34,.09,0,.17,.08);part(ears,null,fur,.07,.34,.09,0,.17,-.08);part(ears,null,'#e8b4b0',.02,.26,.05,.035,.17,.08);part(ears,null,'#e8b4b0',.02,.26,.05,.035,.17,-.08);
   part(body,'legs',fur,.24,.12,.36,-.18,.06,0);part(body,null,fur,.1,.12,.3,.2,.06,0);return g;},
  frog(variant){const g=new THREE.Group(),skin=['#6aa84f','#5c9a6a','#8aa03c'][variant%3];
   const body=pivot(g,'body',0,0,0);part(body,null,skin,.5,.22,.44,0,.16,0);part(body,null,'#d8e6a6',.42,.06,.36,.02,.06,0);
   part(body,null,'#f4f4ea',.12,.12,.12,.14,.32,.13);part(body,null,'#f4f4ea',.12,.12,.12,.14,.32,-.13);part(body,null,'#101010',.05,.07,.07,.2,.33,.13);part(body,null,'#101010',.05,.07,.07,.2,.33,-.13);
   part(body,'throat','#f2e39a',.16,.1,.2,.2,.07,0);part(body,'legs',skin,.22,.1,.6,-.18,.06,0);part(body,null,skin,.1,.08,.5,.16,.05,0);return g;},
  finch(variant,voice=.5){const g=new THREE.Group(),plume=['#e0503a','#3f7fd8','#e8c03a','#5aa06a'][Math.floor(voice*3.99)],belly=['#f2c8a0','#e6eef6','#fff2c0','#dfe8c8'][Math.floor(voice*3.99)];
   const body=pivot(g,'body',0,0,0);part(body,null,plume,.36,.26,.26,0,.2,0);part(body,null,belly,.26,.14,.22,.03,.13,0);part(body,null,'#3a3030',.24,.04,.16,-.26,.24,0);
   const head=pivot(body,'head',.18,.34,0);part(head,null,plume,.2,.2,.2,0,0,0);part(head,null,'#111',.04,.05,.04,.06,.03,.09);part(head,null,'#111',.04,.05,.04,.06,.03,-.09);
   part(head,'beak','#f0a030',.1,.04,.07,.14,-.01,0);part(head,'jaw','#d88a20',.08,.03,.06,.13,-.05,0);
   const wl=pivot(body,'wingL',0,.26,.13),wr=pivot(body,'wingR',0,.26,-.13);part(wl,null,mul3(plume),.26,.04,.2,-.02,0,.1);part(wr,null,mul3(plume),.26,.04,.2,-.02,0,-.1);
   part(body,null,'#5a4a3a',.03,.1,.03,.02,.04,.05);part(body,null,'#5a4a3a',.03,.1,.03,.02,.04,-.05);return g;},
  bee(){const g=new THREE.Group(),body=pivot(g,'body',0,0,0);part(body,null,'#f2c230',.34,.2,.2,0,0,0);part(body,null,'#1e1a14',.06,.21,.21,-.04,0,0);part(body,null,'#1e1a14',.06,.21,.21,.08,0,0);part(body,null,'#1e1a14',.12,.14,.14,.2,.01,0);
   const wl=pivot(body,'wingL',0,.1,.06),wr=pivot(body,'wingR',0,.1,-.06);part(wl,null,'#eaf6ff',.18,.02,.2,0,0,.1,{opacity:.55});part(wr,null,'#eaf6ff',.18,.02,.2,0,0,-.1,{opacity:.55});return g;},
  firefly(){const g=new THREE.Group(),body=pivot(g,'body',0,0,0);part(body,null,'#2a2420',.16,.1,.1,.04,0,0);part(body,'glow','#e8ff7a',.14,.12,.12,-.1,0,0,{basic:true});return g;}
 };
 function mul3(hex){const c=rgb(hex).map(v=>Math.round(v*.72*255));return'#'+c.map(v=>v.toString(16).padStart(2,'0')).join('');}
 return{build,dispose(){cube.dispose();for(const m of cache.values())m.dispose();}};
}

export class GroveRenderer{
 constructor(host,{mobile=false}={}){
  this.mobile=mobile;this.ready=false;this.models=new Map();this.particles=[];this.ripples=[];this.owned=[];this.time={value:0};this.wind={value:.6};this.lookKey='';this.flowerKey='';this.view={yaw:.28,pitch:.4,zoom:1.13};this.size={w:1,h:1};
  this.camera=new THREE.PerspectiveCamera(34,1,.5,1200);this.target=new THREE.Vector3(SIZE/2,2.5,SIZE/2);this.raycaster=new THREE.Raycaster();
  try{
   const r=this.renderer=new THREE.WebGLRenderer({antialias:!mobile,alpha:true,powerPreference:'high-performance'});
   r.setClearColor(0,0);r.outputColorSpace=THREE.SRGBColorSpace;r.toneMapping=THREE.ACESFilmicToneMapping;r.toneMappingExposure=1.05;r.shadowMap.enabled=true;r.shadowMap.type=THREE.PCFSoftShadowMap;
   this.el=r.domElement;this.el.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;';this.el.setAttribute('aria-hidden','true');host.prepend(this.el);
   this.scene=new THREE.Scene();this.scene.fog=new THREE.Fog('#cfe8f6',60,170);
   this.hemi=new THREE.HemisphereLight('#cfe8ff','#5a4630',.7);this.scene.add(this.hemi);
   const key=this.key=new THREE.DirectionalLight('#fff2da',2.4);key.castShadow=true;key.shadow.mapSize.set(mobile?1024:2048,mobile?1024:2048);const sc=key.shadow.camera;sc.left=sc.bottom=-40;sc.right=sc.top=40;sc.near=1;sc.far=160;key.shadow.bias=-.0006;key.shadow.normalBias=.03;key.target.position.copy(this.target);this.scene.add(key,key.target);
   this.fill=new THREE.DirectionalLight('#9fb8ff',.35);this.fill.position.set(-30,20,-10);this.scene.add(this.fill);
   const glow=document.createElement('canvas');glow.width=glow.height=64;const gc=glow.getContext('2d'),gg=gc.createRadialGradient(32,32,0,32,32,32);gg.addColorStop(0,'rgba(255,255,255,1)');gg.addColorStop(.3,'rgba(255,255,255,.35)');gg.addColorStop(1,'rgba(255,255,255,0)');gc.fillStyle=gg;gc.fillRect(0,0,64,64);
   this.glow=this.keep(new THREE.CanvasTexture(glow));
   this.sunSprite=new THREE.Sprite(this.keep(new THREE.SpriteMaterial({map:this.glow,color:'#fff0c8',transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,fog:false})));this.sunSprite.scale.setScalar(26);this.scene.add(this.sunSprite);
   this.moonSprite=new THREE.Sprite(this.keep(new THREE.SpriteMaterial({map:this.glow,color:'#cfe0ff',transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,fog:false})));this.moonSprite.scale.setScalar(14);this.scene.add(this.moonSprite);
   this.skyMaterial=this.keep(new THREE.ShaderMaterial({uniforms:{zenith:{value:new THREE.Color()},horizon:{value:new THREE.Color()},sunDir:{value:new THREE.Vector3(0,1,0)},sunColour:{value:new THREE.Color()},sunUp:{value:1}},vertexShader:skyVertex,fragmentShader:skyFragment,side:THREE.BackSide,depthWrite:false,fog:false}));
   this.sky=new THREE.Mesh(this.keep(new THREE.SphereGeometry(500,32,16)),this.skyMaterial);this.sky.renderOrder=-10;this.sky.frustumCulled=false;this.scene.add(this.sky);
   this.models3=modelFactory();
   this.terrainMaterial=this.keep(new THREE.MeshStandardMaterial({vertexColors:true,roughness:.96,metalness:0}));
   this.leafMaterial=this.keep(this.sway(new THREE.MeshStandardMaterial({vertexColors:true,roughness:.85}),'sway'));
   this.buildStatic();
   this.ready=true;
  }catch(error){console.warn('Grove WebGL fallback',error);this.renderer?.dispose();this.el?.remove();this.renderer=null;this.ready=false;}
 }
 keep(x){this.owned.push(x);return x;}
 /** Wind sway in the vertex stage, weighted by a per-vertex attribute or by height in an instance. */
 sway(material,attribute){
  material.onBeforeCompile=shader=>{shader.uniforms.uTime=this.time;shader.uniforms.uWind=this.wind;shader.vertexShader='uniform float uTime;uniform float uWind;\n'+(attribute?`attribute float ${attribute};\n`:'')+shader.vertexShader.replace('#include <begin_vertex>',attribute?`#include <begin_vertex>
    vec3 wp=(modelMatrix*vec4(position,1.)).xyz;float w=${attribute}*uWind;transformed.x+=(sin(uTime*1.6+wp.x*.45+wp.z*.3)*.07+sin(uTime*3.1+wp.y)*.02)*w;transformed.z+=cos(uTime*1.3+wp.z*.4)*.05*w;`:`#include <begin_vertex>
    vec3 ip=vec3(instanceMatrix[3]);float w=position.y*3.*uWind;transformed.x+=sin(uTime*2.2+ip.x*.7+ip.z*.4)*.08*w;transformed.z+=cos(uTime*1.7+ip.z*.6)*.06*w;`);};
  material.customProgramCacheKey=()=>'grove-sway-'+(attribute||'instance');return material;
 }
 buildStatic(){
  // Stars, clouds and the shared particle pools do not depend on the island.
  const r=seeded(31),stars=new Float32Array(420*3);for(let i=0;i<420;i++){const a=r()*TAU,e=Math.asin(.08+r()*.92),d=160;stars[i*3]=SIZE/2+Math.cos(a)*Math.cos(e)*d;stars[i*3+1]=Math.sin(e)*d-10;stars[i*3+2]=SIZE/2+Math.sin(a)*Math.cos(e)*d;}
  const sg=this.keep(new THREE.BufferGeometry());sg.setAttribute('position',new THREE.BufferAttribute(stars,3));this.stars=new THREE.Points(sg,this.keep(new THREE.PointsMaterial({color:'#e8eeff',size:1.6,sizeAttenuation:false,transparent:true,opacity:0,depthWrite:false,fog:false})));this.scene.add(this.stars);
  const cloudMaterial=this.keep(new THREE.MeshStandardMaterial({color:'#ffffff',roughness:1,transparent:true,opacity:.85})),cube=this.keep(new THREE.BoxGeometry(1,1,1));this.clouds=[];
  for(let k=0;k<5;k++){const g=new THREE.Group();for(let i=0;i<6+k%3;i++){const m=new THREE.Mesh(cube,cloudMaterial);m.scale.set(2+r()*3,.8+r()*.8,2+r()*2.5);m.position.set((r()-.5)*5,r()*.6,(r()-.5)*3);m.castShadow=true;g.add(m);}g.userData={offset:k/5,height:26+r()*6,lane:(k%2?1:-1)*SIZE*(.45+r()*.4)};this.scene.add(g);this.clouds.push(g);}
  this.noteMesh=new THREE.InstancedMesh(cube,this.keep(new THREE.MeshBasicMaterial({color:'#ffffff',toneMapped:false})),120);this.noteMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this.noteMesh.setColorAt(0,new THREE.Color());this.noteMesh.count=0;this.noteMesh.frustumCulled=false;this.scene.add(this.noteMesh);
  const ring=this.keep(new THREE.RingGeometry(.86,1,40));ring.rotateX(-Math.PI/2);for(let i=0;i<10;i++){const m=new THREE.Mesh(ring,new THREE.MeshBasicMaterial({color:'#ffffff',transparent:true,opacity:0,depthWrite:false}));this.owned.push(m.material);m.visible=false;this.scene.add(m);this.ripples.push({mesh:m,born:-10,life:1});}
  this.selectRing=new THREE.Mesh(ring,this.keep(new THREE.MeshBasicMaterial({color:'#ffffff',transparent:true,opacity:.85,depthWrite:false})));this.selectRing.visible=false;this.scene.add(this.selectRing);
  this.carryRing=new THREE.Mesh(ring,this.keep(new THREE.MeshBasicMaterial({color:'#1a1410',transparent:true,opacity:.35,depthWrite:false})));this.carryRing.visible=false;this.scene.add(this.carryRing);
  this.halos=[];
  this.lureGroup=new THREE.Group();this.scene.add(this.lureGroup);
 }
 /** Island geometry; rebuilt only when the island or its colours change. */
 build(world,look){
  if(!this.ready)return;const key=[world.seed,look.grassColour,look.leafColour,look.waterColour,look.ambientOcclusion].join('|');if(key===this.lookKey)return;this.lookKey=key;
  for(const m of[this.terrain,this.trees,this.water,this.grass])if(m){this.scene.remove(m);m.geometry.dispose();}
  this.terrain=new THREE.Mesh(buildTerrain(world,look),this.terrainMaterial);this.terrain.castShadow=this.terrain.receiveShadow=true;this.scene.add(this.terrain);
  this.trees=new THREE.Mesh(buildTrees(world,look),this.leafMaterial);this.trees.castShadow=this.trees.receiveShadow=true;this.scene.add(this.trees);
  // Water everywhere below sea level, tinted by depth, with foam along the shores.
  const hdata=new Uint8Array(W*W*4),sdata=new Uint8Array(W*W*4),field=shoreField(world);
  for(let z=0;z<W;z++)for(let x=0;x<W;x++){const i=z*W+x;hdata[i*4]=Math.round(clamp(renderedHeight(world,x+EXTENT.min,z+EXTENT.min)/24)*255);sdata[i*4]=Math.round(clamp(field[i]/4)*255);hdata[i*4+3]=sdata[i*4+3]=255;}
  this.heightTex?.dispose();this.shoreTex?.dispose();this.heightTex=new THREE.DataTexture(hdata,W,W);this.heightTex.needsUpdate=true;this.shoreTex=new THREE.DataTexture(sdata,W,W);this.shoreTex.magFilter=this.shoreTex.minFilter=THREE.LinearFilter;this.shoreTex.needsUpdate=true;
  const water=rgb(look.waterColour||'#3fb6c8');
  this.waterMaterial?.dispose();this.waterMaterial=new THREE.ShaderMaterial({uniforms:{time:this.time,shallow:{value:new THREE.Color(...lin(mixc(water,[.85,1,.95],.25)))},deep:{value:new THREE.Color(...lin(mul(water,.32)))},sky:{value:new THREE.Color()},sunDir:{value:new THREE.Vector3(0,1,0)},sunColour:{value:new THREE.Color()},sunUp:{value:1},fogColour:{value:new THREE.Color()},fogNear:{value:60},fogFar:{value:170},size:{value:W},origin:{value:EXTENT.min},sea:{value:SEA},heights:{value:this.heightTex},shore:{value:this.shoreTex}},vertexShader:waterVertex,fragmentShader:waterFragment,transparent:true,depthWrite:false});
  const plane=new THREE.PlaneGeometry(W,W,1,1);plane.rotateX(-Math.PI/2);plane.translate(EXTENT.min+W/2,SEA-.18,EXTENT.min+W/2);this.water=new THREE.Mesh(plane,this.waterMaterial);this.water.renderOrder=2;this.scene.add(this.water);
  // Grass tufts on meadow tops, swaying with the wind.
  const r=seeded(world.seed+77),tuft=new THREE.BoxGeometry(.07,.34,.07);tuft.translate(0,.17,0);this.grassMaterial??=this.keep(this.sway(new THREE.MeshStandardMaterial({color:'#ffffff',roughness:.9})));
  const spots=[];for(let z=-16;z<SIZE+16;z++)for(let x=-16;x<SIZE+16;x++){const h=world.height(x,z),inside=x>=0&&z>=0&&x<SIZE&&z<SIZE;if(materialAt(h)!=='grass')continue;if(inside&&world.trees.some(t=>t.x===x&&t.z===z))continue;if(r()<(inside?.45:.3))spots.push([x,z,h]);}
  const per=3,grass=new THREE.InstancedMesh(tuft,this.grassMaterial,spots.length*per),m=new THREE.Matrix4(),q=new THREE.Quaternion(),s=new THREE.Vector3(),p=new THREE.Vector3(),base=rgb(look.grassColour||'#7fb24a');let n=0;
  for(const [x,z,h]of spots){for(let k=0;k<per;k++){p.set(x+.2+r()*.6,h,z+.2+r()*.6);q.setFromAxisAngle(new THREE.Vector3(0,1,0),r()*TAU);s.set(1,.7+r()*.9,1);m.compose(p,q,s);grass.setMatrixAt(n,m);grass.setColorAt(n,new THREE.Color(...lin(mul(base,.95+r()*.35))));n++;}}
  grass.count=n;grass.castShadow=false;grass.receiveShadow=true;this.grass=grass;this.scene.add(grass);
  this.flowerKey='';
 }
 /** Flowers are instanced stems and heads; a lit flower brightens while bees hum it. */
 syncFlowers(world){
  if(!this.ready)return;const key=world.flowers.map(f=>f.id).join(',');
  if(key!==this.flowerKey){this.flowerKey=key;for(const m of[this.stems,this.heads])if(m){this.scene.remove(m);m.dispose?.();}
   const stem=this.flowerStem??=this.keep(new THREE.BoxGeometry(.09,.8,.09).translate(0,.4,0)),head=this.flowerHead??=this.keep(new THREE.BoxGeometry(.42,.2,.42));
   this.stems=new THREE.InstancedMesh(stem,this.flowerStemMaterial??=this.keep(new THREE.MeshStandardMaterial({color:'#4f8a34',roughness:.9})),Math.max(1,world.flowers.length));
   this.heads=new THREE.InstancedMesh(head,this.flowerHeadMaterial??=this.keep(new THREE.MeshStandardMaterial({color:'#ffffff',roughness:.6,emissive:'#000000'})),Math.max(1,world.flowers.length));
   this.heads.setColorAt(0,new THREE.Color());this.stems.castShadow=this.heads.castShadow=true;this.scene.add(this.stems,this.heads);}
  const m=new THREE.Matrix4(),q=new THREE.Quaternion(),s=new THREE.Vector3(),p=new THREE.Vector3(),c=new THREE.Color();
  world.flowers.forEach((f,i)=>{const grow=clamp((world.time-f.born)/1.2),k=grow*(1+f.lit*.25),sway=Math.sin(this.time.value*1.8+f.x)*.06*this.wind.value;
   q.setFromEuler(new THREE.Euler(sway,0,sway*.7));p.set(f.x,f.y,f.z);s.set(1,k,1);m.compose(p,q,s);this.stems.setMatrixAt(i,m);
   p.set(f.x+sway*.8,f.y+.8*k,f.z);q.setFromAxisAngle(new THREE.Vector3(0,1,0),f.x*3);s.setScalar(k*(1+f.lit*.35));m.compose(p,q,s);this.heads.setMatrixAt(i,m);
   const base=rgb(DEGREE_COLOURS[f.degree%7]);c.setRGB(...lin(mul(base,1+f.lit*1.6)));this.heads.setColorAt(i,c);});
  this.stems.count=this.heads.count=world.flowers.length;this.stems.instanceMatrix.needsUpdate=this.heads.instanceMatrix.needsUpdate=true;if(this.heads.instanceColor)this.heads.instanceColor.needsUpdate=true;
 }
 resize(w,h){this.size={w,h};this.camera.aspect=w/Math.max(1,h);this.camera.updateProjectionMatrix();if(!this.ready)return;const d=Math.min(window.devicePixelRatio||1,this.mobile?1.6:1.75),budget=this.mobile?950000:2200000,ratio=Math.min(d,Math.sqrt(budget/(w*h)));if(this.renderer.getPixelRatio()!==ratio)this.renderer.setPixelRatio(ratio);this.renderer.setSize(w,h,false);}
 /** Fit the island's bounding sphere, then apply orbit and zoom. */
 placeCamera(){
  const {yaw,pitch,zoom}=this.view,f=this.camera.fov*Math.PI/360,half=Math.min(f,Math.atan(Math.tan(f)*this.camera.aspect)),radius=SIZE*(this.camera.aspect<1?.46:.62),distance=radius/Math.sin(half)/zoom;
  this.target.set(SIZE/2,5,SIZE/2);this.camera.position.set(this.target.x+Math.cos(yaw)*Math.cos(pitch)*distance,this.target.y+Math.sin(pitch)*distance,this.target.z+Math.sin(yaw)*Math.cos(pitch)*distance);this.camera.lookAt(this.target);this.camera.updateMatrixWorld();this.sky?.position.copy(this.camera.position);
  if(this.scene){this.scene.fog.near=distance*.55;this.scene.fog.far=distance+80;}
  this.distance=distance;
  return distance;
 }
 /** Pointer to world ray; plain objects so the simulation can march the heightfield. */
 ray(px,py){this.placeCamera();this.raycaster.setFromCamera(new THREE.Vector2(px/this.size.w*2-1,-(py/this.size.h)*2+1),this.camera);const o=this.raycaster.ray.origin,d=this.raycaster.ray.direction;return{origin:{x:o.x,y:o.y,z:o.z},dir:{x:d.x,y:d.y,z:d.z}};}
 project(x,y,z){const v=new THREE.Vector3(x,y,z).project(this.camera);return{x:(v.x+1)/2*this.size.w,y:(1-v.y)/2*this.size.h,depth:v.z,visible:v.z<1};}

 spawn(event,world){
  if(!this.ready)return;const colour=new THREE.Color(event.colour||SPECIES_COLOUR[event.species]||'#ffffff'),t=world.time,r=Math.random;
  const note=(x,y,z,size,vy,life,c=colour,spin=1)=>{this.particles.push({x,y,z,vx:(r()-.5)*.4,vy,vz:(r()-.5)*.4,born:t,life,size,colour:c.clone(),spin:spin*(r()-.5)*6});if(this.particles.length>110)this.particles.shift();};
  const ripple=(x,y,z,size,c,life=1.2)=>{const slot=this.ripples.reduce((a,b)=>a.born<b.born?a:b);slot.born=t;slot.life=life;slot.size=size;slot.mesh.position.set(x,y+.03,z);slot.mesh.material.color.copy(c);slot.mesh.visible=true;};
  const {x,y,z}=event;
  if(event.kind==='footfall'){note(x,y+.5,z,.2,1.6,1.1);for(let i=0;i<5;i++)note(x+(r()-.5)*.5,y+.05,z+(r()-.5)*.5,.09,.4,.6,new THREE.Color(event.material==='sand'?'#e8d6a4':event.material==='stone'?'#b8b6ba':event.material==='snow'?'#ffffff':'#a6c87a'),.5);ripple(x,y,z,.9,new THREE.Color('#fff4d8'),.6);}
  if(event.kind==='croak'){ripple(x,Math.max(y,SEA-.18),z,2.4,colour,1.4);note(x,y+.4,z,.24,1.1,1.3);}
  if(event.kind==='song'){note(x,y+.35,z,.18,1.8,1.6);}
  if(event.kind==='hum'){for(let i=0;i<3;i++)note(x+(r()-.5)*.4,y,z+(r()-.5)*.4,.1,.9+i*.3,1.4);ripple(x,y-.55,z,1.2,colour,1);}
  if(event.kind==='glint'){note(x,y,z,.12,.6,1);}
  if(event.kind==='land'){ripple(x,y,z,1.4,colour,.9);for(let i=0;i<4;i++)note(x+(r()-.5)*.5,y+.05,z+(r()-.5)*.5,.1,.8+r()*.6,.8);}
  if(event.kind==='lure'||event.kind==='bloom'){ripple(x,y,z,1.8,colour,1.2);note(x,y+.3,z,.18,1.4,1.4);}
 }

 /** Per-frame update and render. */
 draw(world,look,{selected=null,carried=null,reduced=false,level=0,mobile=false}={}){
  const day=skyDay(world.day,reduced),sky=skyAt(day),sunUp=daylightAt(day),motion=reduced?0:1;
  this.lastSky=sky;this.sunUp=sunUp;
  if(!this.ready){this.placeCamera();return;}
  this.time.value=world.time*motion;this.wind.value=(look.wind??.6)*motion;this.build(world,look);this.syncFlowers(world);this.placeCamera();
  // Sun and moon arcs; the key light follows whichever is up.
  const angle=(day-.25)*TAU,sun=new THREE.Vector3(Math.cos(angle)*.75,Math.sin(angle),.45).normalize(),moon=sun.clone().multiplyScalar(-1),night=1-sunUp;
  const warm=Math.exp(-(((day-.27)/.05)**2))+Math.exp(-(((day-.73)/.05)**2)),light=(look.sunlight??1);
  const keyDir=sun.y>-.05?sun:moon;this.key.position.copy(this.target).addScaledVector(keyDir,70);
  this.key.color.setRGB(...(sun.y>-.05?lin(mixc([1,.95,.86],[1,.62,.38],clamp(warm))):lin([.6,.7,1])));this.key.intensity=(sun.y>-.05?2.6*smooth(-.05,.25,sun.y):.55*smooth(-.05,.3,moon.y))*light;
  this.hemi.color.setRGB(...lin(mixc(sky.horizon,sky.zenith,.5)));this.hemi.groundColor.setRGB(...lin(mixc([.35,.27,.2],[.08,.08,.14],night)));this.hemi.intensity=.45+.45*sunUp;this.fill.intensity=.18+.25*sunUp;
  this.sunSprite.position.copy(this.target).addScaledVector(sun,150);this.sunSprite.material.opacity=smooth(-.1,.1,sun.y);this.sunSprite.material.color.setRGB(...mixc([1,.96,.84],[1,.6,.35],clamp(warm)));
  this.moonSprite.position.copy(this.target).addScaledVector(moon,150);this.moonSprite.material.opacity=smooth(-.1,.15,moon.y)*.9;
  this.stars.material.opacity=smooth(.25,.85,night)*.95;this.stars.rotation.y=world.time*.004*motion;
  this.scene.fog.color.setRGB(...lin(sky.horizon));
  const fogAmount=clamp(look.atmosphere??.5);this.scene.fog.near=this.distance*(.85-fogAmount*.6);this.scene.fog.far=this.distance+110-fogAmount*55;
  const su=this.skyMaterial.uniforms;su.zenith.value.setRGB(...lin(sky.zenith));su.horizon.value.setRGB(...lin(sky.horizon));su.sunDir.value.copy(sun);su.sunColour.value.setRGB(...lin(mixc([1,.95,.8],[1,.55,.3],clamp(warm))));su.sunUp.value=smooth(-.1,.15,sun.y);
  const u=this.waterMaterial.uniforms;u.sky.value.setRGB(...lin(mixc(sky.horizon,sky.zenith,.4)));u.sunDir.value.copy(keyDir);u.sunColour.value.copy(this.key.color);u.sunUp.value=Math.max(sunUp,.25*night);u.fogColour.value.copy(this.scene.fog.color);u.fogNear.value=this.scene.fog.near;u.fogFar.value=this.scene.fog.far;
  this.renderer.toneMappingExposure=1.05+.25*night;
  for(const g of this.clouds){const k=((world.time*.008*motion+g.userData.offset)%1),x=-70+k*(SIZE+140);g.position.set(x,g.userData.height,SIZE/2+g.userData.lane);g.visible=(look.clouds??.7)>0;g.children.forEach(m=>{m.material.opacity=(look.clouds??.7)*.9;});}
  for(const m of this.clouds[0]?.children||[])m.material.color.setRGB(...lin(mixc([1,1,1],mixc(sky.horizon,[.4,.45,.7],.5),night*.85)));
  this.syncAnimals(world,look,{selected,carried,reduced,sunUp});
  this.syncLures(world);
  this.updateParticles(world,reduced?{notes:0}:look);
  this.renderer.render(this.scene,this.camera);
 }
 syncAnimals(world,look,{selected,carried,reduced,sunUp}){
  const living=new Set();
  for(const a of world.animals){
   living.add(a.id);let model=this.models.get(a.id);
   if(!model){model=this.models3.build[a.species](a.seed%7,a.traits.voice);// Named parts are registered on the pivot that holds them; gather them on the root.
    model.traverse(o=>{if(o!==model)for(const [k,v]of Object.entries(o.userData))if(v?.isObject3D)model.userData[k]=v;});this.scene.add(model);this.models.set(a.id,model);model.userData.voice=a.traits.voice;
    if(a.species==='firefly'){const halo=new THREE.Sprite(new THREE.SpriteMaterial({map:this.glow,color:'#e8ff7a',transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));halo.scale.setScalar(1.6);model.add(halo);model.userData.halo=halo;}}
   if(a.species==='finch'&&Math.abs(model.userData.voice-a.traits.voice)>.24){this.scene.remove(model);this.models.delete(a.id);continue;}
   const base={hare:2.7,frog:2.5,finch:2.8,bee:2.8,firefly:2.4}[a.species],scale=base*(.75+a.traits.size*.6),t=world.time*(reduced?0:1),d=model.userData;
   const hover=!reduced&&!a.carried&&!a.move&&(a.species==='bee'||a.species==='firefly')?Math.sin(t*3+a.phase)*.12:0;
   model.position.set(a.x,a.y+hover,a.z);model.rotation.y=-a.heading;model.scale.setScalar(scale);
   const moving=!!a.move,hop=moving&&!reduced?Math.sin(clamp((world.time-a.move.start)/Math.max(.01,a.move.end-a.move.start))*Math.PI):0;
   if(a.species==='hare'){d.body.scale.set(1+hop*.08,1-hop*.06+(a.sounding*.08),1);d.ears.rotation.z=a.asleep?-1.1:.1+Math.sin(t*3+a.phase)*.08-hop*.35;d.body.position.y=a.asleep?-.06:0;d.legs.rotation.z=-hop*.6;}
   if(a.species==='frog'){d.throat.scale.set(.16*(1+a.sounding*.8),.1*(1+a.sounding*2.4),.2*(1+a.sounding*.9));d.legs.rotation.z=-hop*.8;d.body.scale.y=1-a.sounding*.08;}
   if(a.species==='finch'){const flap=moving&&a.move.flight?Math.sin(t*28):Math.sin(t*2+a.phase)*.05;d.wingL.rotation.x=-.2-flap*.9;d.wingR.rotation.x=.2+flap*.9;d.jaw.rotation.z=-a.sounding*.5;d.head.rotation.z=a.asleep?-.5:Math.sin(t*1.3+a.phase)*.15+a.sounding*.25;d.body.position.y=a.asleep?-.04:Math.abs(Math.sin(t*6))*a.sounding*.06;}
   if(a.species==='bee'){const flap=Math.sin(t*60);d.wingL.rotation.x=-.4-flap*.6;d.wingR.rotation.x=.4+flap*.6;d.body.rotation.z=Math.sin(t*4+a.phase)*.15;model.visible=!a.asleep||moving;}
   if(a.species==='firefly'){const pulse=a.asleep?0:clamp(.25+.35*(Math.sin(t*2.3+a.phase)*.5+.5)+a.blink*1.2);d.glow.material.color.setRGB(...lin(mixc([.35,.4,.2],[.95,1,.55],pulse)));d.halo.material.opacity=pulse*(1-sunUp*.8);d.halo.scale.setScalar(1.2+a.blink*1.8);model.visible=!a.asleep;}
   if(carried===a.id){model.rotation.z=Math.sin(t*5)*.12;}else model.rotation.z=0;
  }
  for(const [id,model]of this.models)if(!living.has(id)){this.scene.remove(model);this.models.delete(id);}
  const pick=world.animals.find(a=>a.id===(carried||selected));
  if(pick){const ring=carried?this.carryRing:this.selectRing,other=carried?this.selectRing:this.carryRing;other.visible=false;ring.visible=true;const gy=world.surface(pick.x,pick.z);ring.position.set(pick.x,(carried?gy:pick.y)+.04,pick.z);ring.scale.setScalar(carried?.7+Math.sin(this.time.value*4)*.05:.9+Math.sin(this.time.value*3)*.06);}
  else this.selectRing.visible=this.carryRing.visible=false;
 }
 syncLures(world){
  const ids=world.lures.map(l=>l.id).join(',');
  if(ids!==this.lureKey){this.lureKey=ids;this.lureGroup.clear();const cube=this.lureCube??=this.keep(new THREE.BoxGeometry(.12,.12,.12)),seed=this.lureMaterial??=this.keep(new THREE.MeshStandardMaterial({color:'#e8b84a',roughness:.6,emissive:'#5a3a08'}));
   for(const l of world.lures){const g=new THREE.Group();g.position.set(l.x,l.y,l.z);const r=seeded(l.x*100+l.z);for(let i=0;i<9;i++){const m=new THREE.Mesh(cube,seed);m.position.set((r()-.5)*.6,.06+r()*.06,(r()-.5)*.6);m.rotation.y=r()*3;m.castShadow=true;g.add(m);}
    const beam=new THREE.Sprite(new THREE.SpriteMaterial({map:this.glow,color:'#ffd27a',transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));beam.position.y=.4;beam.scale.set(1.6,1.6,1);g.add(beam);g.userData={born:l.born,until:l.until,beam};this.lureGroup.add(g);}}
  for(const g of this.lureGroup.children){const left=clamp((g.userData.until-world.time)/6);g.userData.beam.material.opacity=(.35+.25*Math.sin(this.time.value*3))*left;}
 }
 updateParticles(world,look){
  const show=clamp(look.notes??1),m=new THREE.Matrix4(),q=new THREE.Quaternion(),s=new THREE.Vector3(),p=new THREE.Vector3(),e=new THREE.Euler();let n=0;
  this.particles=this.particles.filter(o=>world.time-o.born<o.life);
  for(const o of this.particles){const age=world.time-o.born,k=age/o.life;if(age<0)continue;p.set(o.x+o.vx*age,o.y+o.vy*age-age*age*.25*(o.size<.12?1:0),o.z+o.vz*age);e.set(age*o.spin*.5,age*o.spin,0);q.setFromEuler(e);s.setScalar(o.size*(k<.12?k/.12:1-smooth(.55,1,k))*show);m.compose(p,q,s);this.noteMesh.setMatrixAt(n,m);this.noteMesh.setColorAt(n,o.colour);n++;}
  this.noteMesh.count=n;this.noteMesh.instanceMatrix.needsUpdate=true;if(this.noteMesh.instanceColor)this.noteMesh.instanceColor.needsUpdate=true;
  for(const r of this.ripples){const k=(world.time-r.born)/r.life;if(k<0||k>1){r.mesh.visible=false;continue;}r.mesh.visible=show>0;r.mesh.scale.setScalar(.2+k*r.size);r.mesh.material.opacity=(1-k)*.7*show;}
 }

 /** Paint the same heightfield the pointer hits, including exposed banks.
  * Clip in blocks and remember sampled heights so orbiting never rebuilds the noise. */
 paintFallbackGround(c,world,look){
  const {min,max}=EXTENT,eye=this.camera.position;
  if(this.fallbackWorld!==world){this.fallbackWorld=world;this.fallbackHeights=new Uint8Array(W*W);}
  const heights=this.fallbackHeights,height=(x,z)=>{
   if(x<min||x>=max||z<min||z>=max)return 0;
   const i=(z-min)*W+x-min;
   return heights[i]||=world.height(x,z);
  };
  const frustum=new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(this.camera.projectionMatrix,this.camera.matrixWorldInverse));
  const box=new THREE.Box3(),cells=[];
  for(let bz=min;bz<max;bz+=8)for(let bx=min;bx<max;bx+=8){
   box.min.set(bx,0,bz);box.max.set(bx+8,24,bz+8);
   if(!frustum.intersectsBox(box))continue;
   for(let z=bz;z<bz+8;z++)for(let x=bx;x<bx+8;x++){
    const level=height(x,z),y=Math.max(SEA-.15,level),dx=eye.x>x+.5?1:-1,dz=eye.z>z+.5?1:-1;
    const sideX=Math.max(SEA-.15,height(x+dx,z)),sideZ=Math.max(SEA-.15,height(x,z+dz));
    box.min.set(x,Math.min(y,sideX,sideZ),z);box.max.set(x+1,y,z+1);
    if(!frustum.intersectsBox(box))continue;
    cells.push({x,z,level,y,sideX,sideZ,dx,dz,distance:(x+.5-eye.x)**2+(z+.5-eye.z)**2});
   }
  }
  cells.sort((a,b)=>b.distance-a.distance);
  const palette={grass:rgb(look.grassColour||'#7fb24a'),bed:rgb(look.waterColour||'#3fb6c8'),sand:rgb('#e2cc94'),stone:rgb('#8d8c92'),snow:rgb('#f3f6f8')};
  const colours={};
  const face=(p0,p1,p2,p3,colour)=>{
   c.beginPath();c.moveTo(p0.x,p0.y);c.lineTo(p1.x,p1.y);c.lineTo(p2.x,p2.y);c.lineTo(p3.x,p3.y);c.closePath();
   c.fillStyle=c.strokeStyle=colour;c.fill();c.stroke();
  };
  c.lineWidth=.65;
  for(const {x,z,level,y,distance,dx,dz,sideX,sideZ} of cells){
   const fog=Math.round(20*smooth(this.distance*.92,this.distance+65,Math.sqrt(distance)));
   const shade=Math.floor(hash(x,level,z)*8),material=materialAt(level),key=material+(fog*8+shade);
   if(!colours[key]){
    const col=mixc(mul(palette[material],.86+.02*shade),[.8,.85,.86],fog*.04);
    colours[key]=[css(col),css(mul(col,.69)),css(mul(col,.54))];
   }
   const ink=colours[key];
   const a=this.project(x,y,z),b=this.project(x+1,y,z),d=this.project(x+1,y,z+1),e=this.project(x,y,z+1);
   face(a,b,d,e,ink[0]);
   if(sideX<y){
    const edge=dx>0?x+1:x;
    face(dx>0?b:a,dx>0?d:e,this.project(edge,sideX,z+1),this.project(edge,sideX,z),ink[1]);
   }
   if(sideZ<y){
    const edge=dz>0?z+1:z;
    face(dz>0?e:a,dz>0?d:b,this.project(x+1,sideZ,edge),this.project(x,sideZ,edge),ink[2]);
   }
  }
 }

 drawFallback(c,world,look){
  this.placeCamera();const sky=this.lastSky||skyAt(world.day),{w,h}=this.size,g=c.createLinearGradient(0,0,0,h);
  // Reuse the landscape through clock changes, calls and direct touches.
  const layer=this.fallbackLayer??=document.createElement('canvas');
  const key=[w,h,this.view.yaw,this.view.pitch,this.view.zoom,look.grassColour,look.waterColour].join('|');
  if(key!==this.fallbackKey||world!==this.fallbackWorld){
   layer.width=Math.ceil(w);layer.height=Math.ceil(h);
   this.paintFallbackGround(layer.getContext('2d'),world,look);this.fallbackKey=key;
  }
  c.save();c.drawImage(layer,0,0,w,h);
  c.globalCompositeOperation='source-atop';c.fillStyle=`rgba(8,18,49,${.55*(1-(this.sunUp??world.daylight))})`;c.fillRect(0,0,w,h);
  c.globalCompositeOperation='destination-over';g.addColorStop(0,css(sky.zenith));g.addColorStop(1,css(sky.horizon));c.fillStyle=g;c.fillRect(0,0,w,h);c.restore();
  for(const a of world.animals){if(a.asleep&&(a.species==='bee'||a.species==='firefly'))continue;const p=this.project(a.x,a.y+.4,a.z);c.fillStyle=SPECIES_COLOUR[a.species];c.beginPath();c.arc(p.x,p.y,4+a.traits.size*3,0,TAU);c.fill();}
 }
 dispose(){for(const m of this.models.values())this.scene?.remove(m);this.models.clear();this.models3?.dispose();for(const x of this.owned)x.dispose?.();for(const m of[this.terrain,this.trees,this.water,this.grass,this.stems,this.heads])m?.geometry?.dispose();this.waterMaterial?.dispose();this.heightTex?.dispose();this.shoreTex?.dispose();this.renderer?.dispose();this.renderer?.forceContextLoss?.();this.el?.remove();}
}
