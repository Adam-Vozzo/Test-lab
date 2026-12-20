import * as THREE from '../../vendor/three.module.min.js';
import {TAU,clamp} from '../kit.js';

export const angle=i=>i*TAU/8-Math.PI/2;
const {sin,cos,PI}=Math, N=144, M=12;
const smooth=t=>clamp(t)**2*(3-2*clamp(t));
const bell=x=>Math.exp(-x*x);

// A free end, rising bridge, overfold and heel. The centre line is also
// sampled by the pick, so a finger can follow a strip through the weave.
function spine(t,i,s,e,time,power){
  const offset=s['reed'+i]/4, phase=time*(17+i*.81)+i;
  const bend=power*e.level*(sin(phase)*.038+sin(phase*1.76-t*7)*.012)*(1-t);
  const r=.872-.76*t-.017*sin(2*PI*t)+.008*bell((t-.675)/.123)
    +(.012*cos(i*2.1)-offset*(offset<0?.035:.104))*(1-smooth(t*2.6));
  const theta=angle(i)+1.94*smooth((t-.18)/.84)+.052*sin(i*3.93)*sin(t*PI)**2+bend;
  const z=.066+.012*sin(t*17+i*.76)+.218*bell((t-.435)/.135)+.02*t+bend*.7;
  return [r*cos(theta),r*sin(theta),z];
}

// A real double-sided sheet. Width rotates around the tangent, turning
// the edge to the camera between the silver face and lacquered underside.
function sheet(i){
  const g=new THREE.BufferGeometry(),indices=[],uv=[],pos=new Float32Array(3*(N+1)*(M+1));
  for(let j=0;j<=N;j++)for(let k=0;k<=M;k++){
    uv.push(j/N,k/M*2-1);
    if(j<N&&k<M){
      const p=j*(M+1)+k,q=p+M+1;
      indices.push(p,q,p+1,q,q+1,p+1);
    }
  }
  g.setIndex(indices);
  const xyz=new THREE.BufferAttribute(pos,3).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position',xyz);
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  const rail=[];
  function flex(s,a,e,time,power){
    let j=0;
    for(;j<=N;j++)rail[j]=spine(j/N,i,s,e,time,power);
    for(j=0;j<=N;j++){
      const t=j/N,[x,y,z]=rail[j],p=rail[Math.max(0,j-1)],q=rail[Math.min(N,j+1)];
      const dx=q[0]-p[0],dy=q[1]-p[1],length=Math.hypot(dx,dy)||1;
      const tx=dx/length,ty=dy/length;
      const width=a.width*(.076+.018*bell((t-.48)/.19)-.032*smooth((t-.64)/.32));
      const arch=sin(PI*t);
      let twist=.095*sin(i*1.13+time*.39)+.2*sin(t*13+i*.48)
        +(2.57+.32*sin(i*2.17))*smooth((t-.265)/.32)-2.82*smooth((t-.65)/.32);
      for(let m=0;m<6;m++)twist+=power*(.29-.025*m)*e.modes[m]*sin((m+1)*PI*t+.6)*sin(time*(16+3*m)+i*1.2);
      for(let k=0;k<=M;k++){
        const v=k/M*2-1,w=width*v;
        const cap=width*(1-Math.sqrt(1-v*v))*(1-smooth(t/.115));
        const crown=(1-v*v)*(.0016+.003*arch);
        const cross=w*cos(twist)-crown*sin(twist);
        xyz.setXYZ(j*(M+1)+k,x+tx*cap-ty*cross,y+ty*cap+tx*cross,z+w*sin(twist)+crown*cos(twist));
      }
    }
    xyz.needsUpdate=true;
    g.computeVertexNormals();
  }
  return {g,flex,rail};
}

const vertexShader=`
  varying vec3 P, N;
  varying vec2 st;
  uniform bool fromLight;
  void main(){
    P=position; N=normal; st=uv;
    vec2 xy=P.xy;
    if(fromLight)xy+=vec2(.31,.49)*P.z;
    gl_Position=vec4(xy.x,-xy.y,-P.z*2.,1.);
  }`;

const fragmentShader=`
  varying vec3 P, N;
  varying vec2 st;
  uniform sampler2D mapZ;
  uniform float lamp, reed, level, grain, warmth, flash, strike;
  uniform bool ground;
  float hash(vec2 p){
    vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
    p3+=dot(p3,p3.yzx+33.33);
    return fract((p3.x+p3.y)*p3.z);
  }
  float gauss(float x){return exp(-x*x);}
  void main(){
    vec2 xy=(P.xy+vec2(.31,.49)*P.z)*vec2(.5,-.5)+.5;
    float z=.5-P.z;
    float shade=0.;
    for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
      float h=z-texture2D(mapZ,xy+vec2(float(i),float(j))*.0024).r;
      shade+=smoothstep(.007,.036,h)/9.;
    }
    if(ground){
      gl_FragColor=vec4(.015,.006,.002,.79*shade);
      return;
    }
    float t=st.x,v=st.y;
    float n=hash(floor(st*vec2(920.,78.)))-.5;
    float brush=hash(floor(st*vec2(33.,133.)))-.5;
    float worn=hash(floor(st*vec2(12.,63.)))-.5;
    float scratch=(n*.18+brush*.084+worn*.05)*grain;
    vec3 face=normalize(N);
    if(face.z<0.) face=-face;
    vec3 R=reflect(vec3(0.,0.,-1.),face);
    vec2 L=vec2(cos(lamp),sin(lamp));
    float u=dot(R.xy,L)+R.z*.18+.04*scratch;
    float b=dot(R.xy,vec2(-L.y,L.x));
    float wide=.79+.28*grain;
    // Long studio strip, a narrow second bounce and the cool open ceiling.
    float soft=gauss((u-.31)*3.8)+.67*gauss((b+.49)*4.2);
    float hot=gauss((u-.34)*20./wide)+.66*gauss((b+.48)*32./wide);
    float cool=gauss((u+.34)*5.);
    vec3 hue=mix(vec3(.82,.88,1.),vec3(1.,.77,.58),warmth);
    vec3 steel=vec3(.088,.065,.054)+hue*(soft*.43+max(R.z,0.)*.21)
      +vec3(.72,.77,.88)*cool*.36+vec3(1.,.918,.818)*hot*.68;
    steel*=.69+.31*smoothstep(-.6,.65,R.z);
    float red=reed==1.?1.:reed==5.?.68:.025;
    red=max(red,level);
    float under=smoothstep(.407,.52,t)*(1.-smoothstep(.69,.807,t));
    steel=mix(steel,vec3(1.15,.107,.018)*(.24+steel.r*.92+level*.65),under*red);
    steel+=vec3(1.,.27,.053)*flash*(.46+.5*hot);
    steel+=vec3(1.,.61,.36)*level*gauss((t-strike)*15.)*.55;
    float d=length(vec2((t-.084)*14.,v));
    steel=mix(steel,steel*vec3(.91,.635,.35)+vec3(.11,.036,0.),.75*(1.-smoothstep(.27,.66,d)));
    steel+=vec3(1.,.81,.52)*gauss((d-.44)*13.)*.23*max(v*2.,0.);
    steel+=scratch*(steel+.12);
    steel*=1.-shade*.66;
    float edge=min(1.-abs(v),t*14.);
    float bevel=1.-smoothstep(.0,max(fwidth(edge)*1.3,.025),edge);
    steel=mix(steel,hue*(.65+.63*soft+.47*hot+flash),bevel);
    gl_FragColor=vec4(steel,1.);
  }`;

export function steelBank(host){
  const strips=Array.from({length:8},(_,i)=>sheet(i));
  const camera=new THREE.Camera(),scene=new THREE.Scene(),ground=new THREE.Scene();
  let renderer,target,canvas,size=0;
  function material(i){
    const uniforms={};
    for(const [key,value] of Object.entries({lamp:0,reed:i,level:0,grain:1,warmth:1,flash:0,strike:0,
      ground:i<0,mapZ:target.depthTexture,fromLight:false}))uniforms[key]={value};
    return new THREE.ShaderMaterial({vertexShader,fragmentShader,uniforms,side:THREE.DoubleSide,transparent:i<0});
  }
  function add(parent,g,m){
    const mesh=new THREE.Mesh(g,m);
    mesh.frustumCulled=false;
    parent.add(mesh);
  }
  try{
    canvas=document.createElement('canvas');
    const context=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'});
    if(context){
      renderer=new THREE.WebGLRenderer({canvas,context,alpha:true,antialias:true});
      canvas.style.cssText='position:absolute;inset:50% auto auto 50%;transform:translate(-50%,-50%);pointer-events:none;';
      canvas.setAttribute('aria-hidden','true');
      host.append(canvas);
      const dim=matchMedia('(pointer: coarse)').matches?512:1024;
      target=new THREE.WebGLRenderTarget(dim,dim,{depthTexture:new THREE.DepthTexture(dim,dim)});
      for(const [i,strip] of strips.entries())add(scene,strip.g,strip.mat=material(i));
      add(ground,new THREE.PlaneGeometry(2,2),material(-1));
      scene.overrideMaterial=new THREE.ShaderMaterial({vertexShader,uniforms:{fromLight:{value:true}},
        fragmentShader:'void main(){gl_FragColor=vec4(1.);}',side:THREE.DoubleSide});
    }
  }catch{renderer?.dispose();canvas.remove();renderer=null;}
  const shadow=scene.overrideMaterial;
  function draw(c,r,dpr,s,a,voices,t,power){
    const useGL=renderer&&!renderer.getContext().isContextLost();
    if(useGL&&size!==2*r*dpr){
      size=2*r*dpr;
      canvas.style.width=canvas.style.height=2*r+'px';
      const dim=Math.min(1500,Math.ceil(size*1.22));
      renderer.setSize(dim,dim,false);
    }
    for(const [i,strip] of strips.entries()){
      const e=voices[i];
      strip.flex(s,a,e,t,power);
      if(!useGL){paintStrip(c,strip,i,a,e);continue;}
      const u=strip.mat.uniforms;
      u.lamp.value=a.light+.055*Math.sin(t*.4);
      u.level.value=e.level;
      u.grain.value=a.grain;
      u.warmth.value=a.warmth;
      u.flash.value=e.flash;
      u.strike.value=e.strike;
    }
    if(!useGL)return;
    scene.overrideMaterial=shadow;
    renderer.setRenderTarget(target);
    renderer.render(scene,camera);
    renderer.setRenderTarget(null);
    scene.overrideMaterial=null;
    renderer.render(ground,camera);
    renderer.autoClear=false;
    renderer.render(scene,camera);
    renderer.autoClear=true;
  }
  function destroy(){
    for(const s of strips){s.g.dispose();s.mat?.dispose();}
    for(const mesh of ground.children){mesh.geometry.dispose();mesh.material.dispose();}
    target?.dispose();shadow?.dispose();renderer?.dispose();renderer?.forceContextLoss();canvas?.remove();
  }
  return {strips,draw,destroy};
}

// Use the same bent rails for a canvas-only device or a lost GL context.
function paintStrip(c,strip,i,a,e){
  const p=strip.g.attributes.position;
  for(let j=N-1;j>=0;j--){
    const k=j*(M+1),n=k+M+1,t=j/N;
    const h=.5+.5*cos(t*18+i*2.4+a.light+e.level);
    c.fillStyle=i===1&&t>.46&&t<.69?'#c42705':`hsl(29,23%,${13+55*h+21*h**18+25*e.flash}%)`;
    c.beginPath();
    for(const l of [k,k+M,n+M,n])c.lineTo(p.getX(l),p.getY(l));
    c.closePath();c.lineWidth=.003;c.strokeStyle=c.fillStyle;c.fill();c.stroke();
    c.beginPath();c.moveTo(p.getX(k),p.getY(k));c.lineTo(p.getX(n),p.getY(n));
    c.strokeStyle='#efd8ba';c.stroke();
  }
}
