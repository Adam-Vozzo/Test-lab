// The drowned nursery around Vesicle's egg: a three-dimensional, fogged world.
//
// A nave of bone-like pointed ribs recedes behind the egg; an apse of curved
// ribs and a spoked hatch stands behind the playing field. Conduits with
// luminous veins, hanging lamps, a caustic-lit seabed, light shafts and
// drifting sediment give real depth. The playable controls are objects in the
// same space and light: a translucent jellyfish, an anemone, a whirl of
// sediment, a vent, glass capsules and refractive bubbles.
import * as THREE from '../vendor/three.module.min.js';

const TAU=Math.PI*2,clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
function seeded(seed){let n=seed>>>0;return()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};}

const filmVertex=`varying vec3 vN;varying vec3 vE;varying float vA;
void main(){
 #ifdef USE_INSTANCING
 vec4 mv=modelViewMatrix*instanceMatrix*vec4(position,1.);vN=normalize(normalMatrix*mat3(instanceMatrix)*normal);
 #else
 vec4 mv=modelViewMatrix*vec4(position,1.);vN=normalize(normalMatrix*normal);
 #endif
 #ifdef USE_INSTANCING_COLOR
 vA=instanceColor.r;
 #else
 vA=1.;
 #endif
 vE=normalize(-mv.xyz);gl_Position=projectionMatrix*mv;}`;
// Soap film: Fresnel rim, thin-film colour and two sharp reflections of the light above.
const filmFragment=`uniform vec3 tint;uniform float strength;varying vec3 vN;varying vec3 vE;varying float vA;
void main(){vec3 N=normalize(vN),E=normalize(vE);float f=1.-abs(dot(N,E));float rim=pow(f,2.4);
 vec3 film=.5+.5*cos(6.2832*(f*1.5+vec3(0.,.33,.67)));
 float key=pow(max(dot(reflect(-normalize(vec3(-.5,.75,.55)),N),E),0.),90.);float fill=pow(max(dot(reflect(-normalize(vec3(.55,-.5,.6)),N),E),0.),28.)*.3;
 float sky=smoothstep(.15,1.,N.y)*.1;
 vec3 colour=mix(tint,film,.4)*(rim*1.25+sky)+vec3(1.)*(key+fill);
 gl_FragColor=vec4(colour,clamp((rim*.8+sky+key+fill+.035)*vA*strength,0.,1.));}`;

const bellVertex=`uniform float time;varying vec3 vN;varying vec3 vE;varying vec3 vP;
void main(){vec3 p=position;float skirt=smoothstep(.55,-.1,p.y);p.xz*=1.+skirt*.1*sin(time*1.7);p.y+=skirt*.04*sin(time*1.7+1.2);
 vP=position;vec4 mv=modelViewMatrix*vec4(p,1.);vN=normalize(normalMatrix*normal);vE=normalize(-mv.xyz);gl_Position=projectionMatrix*mv;}`;
// Jelly tissue: translucent body, brighter where seen edge-on, with radial canals.
const bellFragment=`uniform vec3 body;uniform vec3 rimColour;uniform float glow;varying vec3 vN;varying vec3 vE;varying vec3 vP;
void main(){vec3 N=normalize(vN),E=normalize(vE);float f=1.-abs(dot(N,E));float rim=pow(f,1.6);
 float canals=pow(.5+.5*cos(atan(vP.z,vP.x)*16.),6.)*smoothstep(1.,.2,vP.y);
 float key=pow(max(dot(reflect(-normalize(vec3(-.5,.75,.55)),N),E),0.),40.);
 vec3 colour=mix(body,rimColour,rim)+rimColour*canals*.35+vec3(1.)*key*.8+rimColour*glow*(.35+canals);
 gl_FragColor=vec4(colour,clamp(.2+rim*.62+canals*.18+key+glow*.25,0.,.96));}`;

const snowVertex=`uniform float time;uniform float span;uniform float size;attribute float seed;varying float vFade;
void main(){vec3 p=position;p.y=mod(p.y+time*(.03+seed*.05)+span*.5,span)-span*.5;p.x+=sin(time*.3+seed*40.)*.08;
 vec4 mv=modelViewMatrix*vec4(p,1.);vFade=clamp(1.-(-mv.z-3.)/22.,0.,1.)*(.4+.6*seed);gl_PointSize=size*(.6+seed)/(-mv.z);gl_Position=projectionMatrix*mv;}`;
const snowFragment=`varying float vFade;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(.86,.96,1.,smoothstep(.5,.05,d)*vFade*.75);}`;

function gradientTexture(draw,width=64,height=256){const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;draw(canvas.getContext('2d'),width,height);const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;return texture;}

export class VesicleWorld {
 constructor(scene,{mobile=false}={}){
  this.scene=scene;this.mobile=mobile;this.owned=[];this.envOwned=[];this.time={value:0};this.key='';
  const keep=x=>(this.owned.push(x),x);
  scene.fog=new THREE.Fog('#0a2b45',6,24);this.distance=6;
  this.group=new THREE.Group();scene.add(this.group);
  this.env=new THREE.Group();this.group.add(this.env);
  // The egg lights its surroundings, like a lit vessel in a dark hall.
  this.eggLight=new THREE.PointLight('#8fe9ff',5,13,1.5);this.group.add(this.eggLight);
  this.hatchLight=new THREE.PointLight('#ffd9a0',5,9,1.8);this.group.add(this.hatchLight);

  // Project the most recent pressure waves onto the architecture only.
  // Keeping screen coordinates in CSS pixels makes the lens match the film at every DPR.
  this.viewport={value:new THREE.Vector2(1,1)};
  this.waves={value:Array.from({length:3},()=>new THREE.Vector4(0,0,0,0))};
  // Shared materials.
  this.bone=keep(this.weather(new THREE.MeshStandardMaterial({color:'#5b7586',roughness:.9,metalness:.03})));
  this.boneDark=keep(this.weather(new THREE.MeshStandardMaterial({color:'#31485a',roughness:.95,metalness:.02})));
  this.metal=keep(this.weather(new THREE.MeshStandardMaterial({color:'#4d5d78',roughness:.42,metalness:.5})));
  this.vein=keep(new THREE.MeshBasicMaterial({color:'#58d6ee',transparent:true,opacity:.9}));
  this.lamp=keep(new THREE.MeshBasicMaterial({color:'#ffe2ad',fog:false}));
  this.rock=keep(this.weather(new THREE.MeshStandardMaterial({color:'#223a4c',roughness:1})));
  this.coral=keep(new THREE.MeshStandardMaterial({color:'#9a86c9',roughness:.7,emissive:'#3a2a70',emissiveIntensity:.35}));
  this.coralPink=keep(new THREE.MeshStandardMaterial({color:'#d9a4c8',roughness:.7,emissive:'#6a2a55',emissiveIntensity:.3}));
  this.haloTexture=keep(gradientTexture((c,w,h)=>{const g=c.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2);g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(.25,'rgba(255,255,255,.35)');g.addColorStop(1,'rgba(255,255,255,0)');c.fillStyle=g;c.fillRect(0,0,w,h);},128,128));
  this.rayTexture=keep(gradientTexture((c,w,h)=>{const image=c.createImageData(w,h);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const u=x/(w-1),v=y/(h-1),edge=Math.pow(Math.sin(u*Math.PI),2.2),fall=Math.pow(1-v,1.35),i=(y*w+x)*4;image.data[i]=image.data[i+1]=image.data[i+2]=255;image.data[i+3]=255*edge*fall;}c.putImageData(image,0,0);}));
  this.causticTexture=keep(gradientTexture((c,w,h)=>{c.fillStyle='#000';c.fillRect(0,0,w,h);const r=seeded(51);c.lineCap='round';for(const [width,alpha]of[[9,.05],[5,.1],[2,.5]]){const q=seeded(51);c.strokeStyle=`rgba(255,255,255,${alpha})`;c.lineWidth=width;for(let i=0;i<46;i++){const x=q()*w,y=q()*h,s=20+q()*46;c.beginPath();for(let k=0;k<=6;k++){const a=k/6*TAU,rr=s*(.6+.5*Math.sin(a*3+i));const px=x+Math.cos(a)*rr,py=y+Math.sin(a)*rr*.8;k?c.lineTo(px,py):c.moveTo(px,py);}c.stroke();}}r();},256,256));
  this.causticTexture.wrapS=this.causticTexture.wrapT=THREE.RepeatWrapping;this.causticTexture.repeat.set(7,7);
  this.floorMaterial=keep(new THREE.MeshStandardMaterial({color:'#28485c',roughness:1,emissive:'#9fe6f2',emissiveMap:this.causticTexture,emissiveIntensity:.5}));
  this.rayMaterial=keep(new THREE.MeshBasicMaterial({map:this.rayTexture,color:'#cfeeff',transparent:true,opacity:.2,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide,fog:false}));

  // Bubbles: one instanced draw for every free bubble, echo chain and vent stream.
  this.bubbleCount=mobile?96:160;
  this.filmMaterial=keep(new THREE.ShaderMaterial({uniforms:{tint:{value:new THREE.Color('#d6f4ff')},strength:{value:1.9}},vertexShader:filmVertex,fragmentShader:filmFragment,transparent:true,depthWrite:false}));
  this.bubbles=new THREE.InstancedMesh(keep(new THREE.SphereGeometry(1,mobile?18:28,mobile?12:18)),this.filmMaterial,this.bubbleCount);
  this.bubbles.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this.bubbles.setColorAt(0,new THREE.Color(1,1,1));this.bubbles.instanceColor.setUsage(THREE.DynamicDrawUsage);this.bubbles.frustumCulled=false;this.bubbles.renderOrder=6;this.group.add(this.bubbles);
  this._m=new THREE.Matrix4();this._q=new THREE.Quaternion();this._v=new THREE.Vector3();this._s=new THREE.Vector3();this._c=new THREE.Color();

  this.buildJelly(keep);this.buildAnemone(keep);this.buildWhirl(keep);this.buildVent(keep);this.buildCapsules(keep);
  // Drifting sediment through the whole volume.
  const count=mobile?260:620,random=seeded(9),positions=new Float32Array(count*3),seeds=new Float32Array(count);
  for(let i=0;i<count;i++){positions[i*3]=(random()-.5)*16;positions[i*3+1]=(random()-.5)*12;positions[i*3+2]=2-random()*18;seeds[i]=random();}
  const snowGeometry=keep(new THREE.BufferGeometry());snowGeometry.setAttribute('position',new THREE.BufferAttribute(positions,3));snowGeometry.setAttribute('seed',new THREE.BufferAttribute(seeds,1));
  this.snowMaterial=keep(new THREE.ShaderMaterial({uniforms:{time:this.time,span:{value:12},size:{value:26}},vertexShader:snowVertex,fragmentShader:snowFragment,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));
  this.snow=new THREE.Points(snowGeometry,this.snowMaterial);this.snow.frustumCulled=false;this.group.add(this.snow);
 }

 /** Mottle a surface with slow, world-anchored variation so it reads as grown and weathered, not moulded. */
 weather(material){
  material.onBeforeCompile=shader=>{
   shader.uniforms.uViewport=this.viewport;shader.uniforms.uWaves=this.waves;
   shader.vertexShader='varying vec3 vWorld;uniform vec2 uViewport;uniform vec4 uWaves[3];\n'+shader.vertexShader
    .replace('#include <begin_vertex>','#include <begin_vertex>\nvWorld=(modelMatrix*vec4(transformed,1.)).xyz;')
    .replace('#include <project_vertex>',`#include <project_vertex>
     vec2 ndcToPixel=vec2(.5,-.5)*uViewport;
     vec2 pixel=gl_Position.xy/max(.01,gl_Position.w)*ndcToPixel+.5*uViewport;
     for(int i=0;i<3;i++){
      vec4 wave=uWaves[i];if(wave.w<=0.)break;
      vec2 delta=pixel-wave.xy;
      float dist=length(delta);
      float lens=1.-smoothstep(0.,max(14.,wave.z*.45),abs(dist-wave.z));
      gl_Position.xy+=delta/max(1.,dist)*lens*wave.w*gl_Position.w/ndcToPixel;
     }`);
   shader.fragmentShader='varying vec3 vWorld;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    float grain=sin(vWorld.x*7.+sin(vWorld.y*5.)*2.)*sin(vWorld.y*9.+vWorld.z*6.)*sin(vWorld.z*8.+vWorld.x*3.);float fine=sin(vWorld.x*31.+vWorld.z*17.)*sin(vWorld.y*37.);
    diffuseColor.rgb*=.72+.24*grain+.08*fine;diffuseColor.rgb+=vec3(.01,.07,.06)*smoothstep(.35,1.,grain);`);};
  material.customProgramCacheKey=()=>'weather';return material;
 }

 /** Make a material's vertices sway like tissue hanging in a current. */
 sway(material,phase,amount){
  material.onBeforeCompile=shader=>{shader.uniforms.uTime=this.time;shader.vertexShader='uniform float uTime;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>\nfloat hang=-position.y;transformed.x+=sin(position.y*5.+uTime*1.4+${phase.toFixed(2)})*${amount.toFixed(3)}*hang;transformed.z+=cos(position.y*4.+uTime*1.1+${phase.toFixed(2)})*${amount.toFixed(3)}*hang;`);};
  material.customProgramCacheKey=()=>`sway:${phase}:${amount}`;return material;
 }

 buildJelly(keep){
  const outer=this.jelly=new THREE.Group();this.group.add(outer);const jelly=this.jellyBody=new THREE.Group();outer.add(jelly);
  const profile=[];for(let i=0;i<=22;i++){const a=i/22*Math.PI*.56;profile.push(new THREE.Vector2(Math.max(.001,Math.sin(a)),Math.cos(a)));}profile.push(new THREE.Vector2(.93,-.2),new THREE.Vector2(.8,-.14),new THREE.Vector2(.55,.02));
  this.bellMaterial=keep(new THREE.ShaderMaterial({uniforms:{time:this.time,body:{value:new THREE.Color('#9fb4e8')},rimColour:{value:new THREE.Color('#e8f3ff')},glow:{value:0}},vertexShader:bellVertex,fragmentShader:bellFragment,transparent:true,depthWrite:false,side:THREE.DoubleSide}));
  this.bell=new THREE.Mesh(keep(new THREE.LatheGeometry(profile,this.mobile?32:56)),this.bellMaterial);this.bell.renderOrder=4;jelly.add(this.bell);
  // Four glowing gonads show through the bell.
  this.gonadMaterial=keep(new THREE.MeshBasicMaterial({color:'#b79cff',transparent:true,opacity:.85}));
  const ring=keep(new THREE.TorusGeometry(.17,.035,8,24));for(let k=0;k<4;k++){const a=k/4*TAU+.6,m=new THREE.Mesh(ring,this.gonadMaterial);m.position.set(Math.cos(a)*.26,.55,Math.sin(a)*.26);m.rotation.x=Math.PI/2.4;m.rotation.z=a;jelly.add(m);}
  // Frilled oral arms and fine tentacles hang and sway from the bell.
  const armGeometry=keep(new THREE.PlaneGeometry(.24,1.25,5,26));armGeometry.translate(0,-.62,0);const ap=armGeometry.attributes.position;for(let i=0;i<ap.count;i++){const y=ap.getY(i),x=ap.getX(i);ap.setZ(i,Math.sin(y*22)*.05*Math.sign(x||1)*Math.abs(x)*8);ap.setX(i,x*(1+y*.45));}armGeometry.computeVertexNormals();
  const threadGeometry=keep(new THREE.CylinderGeometry(.012,.004,1.7,5,22));threadGeometry.translate(0,-.85,0);
  this.arms=[];
  for(let k=0;k<4;k++){const material=keep(this.sway(new THREE.MeshStandardMaterial({color:'#f0c5e6',roughness:.6,emissive:'#7a3f8a',emissiveIntensity:.35,side:THREE.DoubleSide,transparent:true,opacity:.86}),k*1.7,.11)),m=new THREE.Mesh(armGeometry,material);const a=k/4*TAU;m.position.set(Math.cos(a)*.16,-.02,Math.sin(a)*.16);m.rotation.y=-a;jelly.add(m);this.arms.push(m);}
  const threadMaterials=[0,1,2].map(k=>keep(this.sway(new THREE.MeshStandardMaterial({color:'#cfd9ff',roughness:.5,emissive:'#5a6ad0',emissiveIntensity:.5}),k*2.1+.4,.16)));
  for(let k=0;k<12;k++){const a=k/12*TAU,m=new THREE.Mesh(threadGeometry,threadMaterials[k%3]);m.position.set(Math.cos(a)*.82,-.1,Math.sin(a)*.82);m.scale.y=.7+.5*Math.sin(k*1.7)**2;jelly.add(m);}
  this.jellyHalo=new THREE.Sprite(keep(new THREE.SpriteMaterial({map:this.haloTexture,color:'#a9b8ff',transparent:true,opacity:.25,blending:THREE.AdditiveBlending,depthWrite:false})));this.jellyHalo.scale.setScalar(3.2);outer.add(this.jellyHalo);
 }

 buildAnemone(keep){
  const anemone=this.anemone=new THREE.Group();this.group.add(anemone);const tilt=new THREE.Group();tilt.rotation.x=.95;anemone.add(tilt);this.anemoneTilt=tilt;
  const column=[[0,-.5],[.5,-.5],[.62,-.36],[.52,-.1],[.6,.05],[.7,.12],[.6,.18],[.2,.14],[0,.1]].map(p=>new THREE.Vector2(p[0],p[1]));
  this.columnMaterial=keep(new THREE.MeshStandardMaterial({color:'#8e7fd0',roughness:.55,emissive:'#3b2c86',emissiveIntensity:.45}));
  tilt.add(new THREE.Mesh(keep(new THREE.LatheGeometry(column,40)),this.columnMaterial));
  this.mouth=new THREE.Mesh(keep(new THREE.SphereGeometry(.15,16,10)),keep(new THREE.MeshBasicMaterial({color:'#d9c9ff'})));this.mouth.position.y=.13;this.mouth.scale.y=.4;tilt.add(this.mouth);
  // Tapered tentacles; the number shown follows the partial ratio.
  const tentacle=keep(new THREE.CylinderGeometry(.018,.075,1,7,14));tentacle.translate(0,.5,0);const tp=tentacle.attributes.position;for(let i=0;i<tp.count;i++){const y=tp.getY(i);tp.setX(i,tp.getX(i)+y*y*.28);}tentacle.computeVertexNormals();
  const tipGeometry=keep(new THREE.SphereGeometry(.045,10,8));this.tipMaterial=keep(new THREE.MeshBasicMaterial({color:'#ffd6f4'}));
  this.tentacleMaterials=[0,1].map(k=>keep(new THREE.MeshStandardMaterial({color:k?'#c7b8f5':'#a895e6',roughness:.5,emissive:'#5a3fb0',emissiveIntensity:.5})));
  this.tentacles=[];for(let k=0;k<14;k++){const holder=new THREE.Group(),m=new THREE.Mesh(tentacle,this.tentacleMaterials[k%2]),tip=new THREE.Mesh(tipGeometry,this.tipMaterial);tip.position.set(.28,1,0);holder.add(m,tip);tilt.add(holder);this.tentacles.push(holder);}
  this.anemoneHalo=new THREE.Sprite(keep(new THREE.SpriteMaterial({map:this.haloTexture,color:'#b59cff',transparent:true,opacity:.3,blending:THREE.AdditiveBlending,depthWrite:false})));this.anemoneHalo.scale.setScalar(3);anemone.add(this.anemoneHalo);
 }

 buildWhirl(keep){
  // Sediment caught in a funnel: bright grains on three spiral arms over a faint cone.
  const whirl=this.whirl=new THREE.Group();this.group.add(whirl);const tilt=new THREE.Group();tilt.rotation.x=1.0;whirl.add(tilt);this.whirlSpin=new THREE.Group();tilt.add(this.whirlSpin);
  const count=this.mobile?260:520,positions=new Float32Array(count*3),random=seeded(17);
  for(let i=0;i<count;i++){const u=Math.pow(random(),.7),arm=i%3,a=u*TAU*1.6+arm/3*TAU+(random()-.5)*.5,r=.08+u*.95;positions[i*3]=Math.cos(a)*r;positions[i*3+1]=-.55+u*u*.6+(random()-.5)*.06;positions[i*3+2]=Math.sin(a)*r;}
  const geometry=keep(new THREE.BufferGeometry());geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));
  this.whirlMaterial=keep(new THREE.PointsMaterial({color:'#dff8ff',size:.1,map:this.haloTexture,transparent:true,opacity:.9,depthWrite:false,blending:THREE.AdditiveBlending}));
  this.whirlSpin.add(new THREE.Points(geometry,this.whirlMaterial));
  const funnel=[];for(let i=0;i<=16;i++){const u=i/16;funnel.push(new THREE.Vector2(.05+u*u*1.0,-.6+u*.66));}
  this.funnelMaterial=keep(new THREE.ShaderMaterial({uniforms:{tint:{value:new THREE.Color('#8fd8f5')},strength:{value:.55}},vertexShader:filmVertex,fragmentShader:filmFragment,transparent:true,depthWrite:false,side:THREE.DoubleSide}));
  tilt.add(new THREE.Mesh(keep(new THREE.LatheGeometry(funnel,36)),this.funnelMaterial));
 }

 buildVent(keep){
  const vent=this.vent=new THREE.Group();this.group.add(vent);
  const pipe=new THREE.Mesh(keep(new THREE.CylinderGeometry(.3,.3,1.2,20)),this.metal);pipe.rotation.z=Math.PI/2;pipe.position.x=-.6;vent.add(pipe);
  const collar=keep(new THREE.TorusGeometry(.33,.07,10,24));for(const x of[-1.05,-.6,-.12]){const m=new THREE.Mesh(collar,this.metal);m.rotation.y=Math.PI/2;m.position.x=x;vent.add(m);}
  const flare=new THREE.Mesh(keep(new THREE.CylinderGeometry(.42,.3,.22,20,1,true)),this.metal);flare.rotation.z=-Math.PI/2;flare.position.x=.06;vent.add(flare);
  this.ventGlow=new THREE.Mesh(keep(new THREE.CircleGeometry(.28,20)),keep(new THREE.MeshBasicMaterial({color:'#8ff0ff',transparent:true,opacity:.8})));this.ventGlow.rotation.y=Math.PI/2;this.ventGlow.position.x=.08;vent.add(this.ventGlow);
 }

 buildCapsules(keep){
  this.capsules=[];
  const glass=keep(new THREE.CylinderGeometry(1,1,1,24,1,true)),liquid=keep(new THREE.CylinderGeometry(.8,.8,1,18)),cap=keep(new THREE.CylinderGeometry(1.12,1.12,.1,24)),stem=keep(new THREE.CylinderGeometry(.16,.16,1,8));
  this.capsuleGlass=keep(new THREE.ShaderMaterial({uniforms:{tint:{value:new THREE.Color('#cfefff')},strength:{value:1.3}},vertexShader:filmVertex,fragmentShader:filmFragment,transparent:true,depthWrite:false}));
  for(let i=0;i<4;i++){const group=new THREE.Group(),material=keep(new THREE.MeshBasicMaterial({color:'#2f5f7c',transparent:true,opacity:.9})),core=new THREE.Mesh(liquid,material),shell=new THREE.Mesh(glass,this.capsuleGlass),a=new THREE.Mesh(cap,this.metal),b=new THREE.Mesh(cap,this.metal),hanger=new THREE.Mesh(stem,this.metal);
   for(const m of[core,shell,a,b])m.rotation.z=Math.PI/2;shell.renderOrder=5;
   const halo=new THREE.Sprite(keep(new THREE.SpriteMaterial({map:this.haloTexture,color:'#8ff0ff',transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false})));
   group.add(core,shell,a,b,hanger,halo);this.group.add(group);this.capsules.push({group,core,shell,a,b,hanger,halo,material});}
 }

 tube(points,radius,material,segments=40,radial=8){const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p))),geometry=new THREE.TubeGeometry(curve,segments,radius,radial,false);this.envOwned.push(geometry);const mesh=new THREE.Mesh(geometry,material);this.env.add(mesh);return {mesh,curve};}

 /** Rebuild the architecture for the visible extents and the positions of the egg and field. */
 layout({halfW,halfH,egg,field,distance}){
  this.distance=distance;
  const key=[halfW,halfH,egg.x,egg.y,field.x,field.y].map(n=>n.toFixed(2)).join('|');if(key===this.key)return;this.key=key;
  for(const g of this.envOwned)g.dispose();this.envOwned.length=0;this.env.clear();
  const random=seeded(2207),floorY=-halfH*1.04,own=g=>(this.envOwned.push(g),g),bays=this.mobile?5:8;
  this.eggLight.position.set(egg.x,egg.y+.3,-1.4);
  // Pointed arch: two arcs struck from beyond the centre line, standing on straight piers.
  const archPoints=(cx,hw,spring,z,lean=0)=>{const pts=[[cx-hw,floorY,z],[cx-hw,(floorY+spring)/2,z],[cx-hw,spring,z]],R=hw*1.35,start=Math.PI,end=Math.acos(-.35/1.35);for(let k=1;k<=7;k++){const a=start+(end-start)*k/7;pts.push([cx+hw*.35+Math.cos(a)*R,spring+Math.sin(a)*R,z+lean*k/7]);}
   const right=pts.slice(0,-1).reverse().map(p=>[2*cx-p[0],p[1],p[2]]);return pts.concat(right);};
  const knuckle=own(new THREE.SphereGeometry(1,12,8)),lampGeometry=own(new THREE.SphereGeometry(.07,10,8));
  const hw=Math.min(1.75,halfW*.82),spring=egg.y-.1;
  for(let i=0;i<bays;i++){
   const z=-1.3-i*2.5,points=archPoints(egg.x,hw,spring,z),outer=this.tube(points,.12,this.bone,72,10);
   this.tube(archPoints(egg.x,hw*.86,spring-.05,z+.12),.05,this.boneDark,64,6);
   // Vertebrae along the rib and struts tying the inner rib to the outer.
   for(let k=1;k<26;k++){const p=outer.curve.getPointAt(k/26),m=new THREE.Mesh(knuckle,this.bone);m.position.copy(p);m.scale.set(.19,.11,.19);const t=outer.curve.getTangentAt(k/26);m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),t);this.env.add(m);}
   // A luminous vein climbs one side of each rib.
   const side=i%2?1:-1;this.tube(points.slice(side>0?10:0,side>0?17:7).map(p=>[p[0]-side*.02,p[1],p[2]+.14]),.012,this.vein,30,5);
   // Hanging lamp below the apex.
   const apex=outer.curve.getPointAt(.5),drop=.5+random()*1.1,lamp=new THREE.Mesh(lampGeometry,this.lamp);lamp.position.set(apex.x+(random()-.5)*.5,apex.y-drop,z);this.env.add(lamp);
   this.tube([[lamp.position.x,apex.y,z],[lamp.position.x,apex.y-drop*.5,z],[lamp.position.x,apex.y-drop,z]],.012,this.boneDark,6,4);
   const halo=new THREE.Sprite(new THREE.SpriteMaterial({map:this.haloTexture,color:'#ffd9a0',transparent:true,opacity:.75,blending:THREE.AdditiveBlending,depthWrite:false}));this.envOwned.push(halo.material);halo.position.copy(lamp.position);halo.scale.setScalar(1.3);this.env.add(halo);
  }
  // Spine and springing-line ribs run the length of the nave.
  const apexY=spring+hw*1.304,depth=-1.3-(bays-1)*2.5;
  this.tube([[egg.x,apexY,-1.3],[egg.x,apexY-.12,(depth-1.3)/2],[egg.x,apexY,depth]],.07,this.bone,30,8);
  for(const s of[-1,1])this.tube([[egg.x+s*hw,spring,-1.3],[egg.x+s*hw,spring-.1,(depth-1.3)/2],[egg.x+s*hw,spring,depth]],.06,this.boneDark,30,6);

  // Apse behind the playing field: ribs sweep up from the seabed to a boss above a spoked hatch.
  const hz=-8.5,hr=Math.min(2.1,halfW*.8),hy=field.y+Math.min(.5,halfH*.2),hx=field.x,ribs=this.mobile?7:11;
  for(let k=0;k<ribs;k++){const a=Math.PI*(.08+.84*k/(ribs-1)),bx=hx+Math.cos(a)*hr*2.35,bz=hz+1.6-Math.sin(a)*2.6;
   this.tube([[bx,floorY,bz+2.2],[bx,floorY+(hy-floorY)*.6,bz+1.5],[hx+Math.cos(a)*hr*1.7,hy+hr*1.05,bz+.4],[hx+Math.cos(a)*hr*.5,hy+hr*2.25,hz-.2],[hx,hy+hr*2.5,hz-.5]],.085,k%2?this.bone:this.boneDark,48,8);}
  const hatch=new THREE.Group();hatch.position.set(hx,hy,hz);this.env.add(hatch);
  for(const [r,t,m]of[[hr,.11,this.metal],[hr*.62,.05,this.bone],[hr*.3,.06,this.metal]]){const g=own(new THREE.TorusGeometry(r,t,10,56));hatch.add(new THREE.Mesh(g,m));}
  const spoke=own(new THREE.CylinderGeometry(.035,.05,hr*.7,6)),petal=own(new THREE.SphereGeometry(1,14,10));
  this.petalMaterial=new THREE.MeshStandardMaterial({color:'#5f86a8',roughness:.5,emissive:'#7fe0f5',emissiveIntensity:.22,transparent:true,opacity:.8});this.envOwned.push(this.petalMaterial);
  for(let k=0;k<12;k++){const a=k/12*TAU,m=new THREE.Mesh(spoke,this.metal);m.position.set(Math.cos(a)*hr*.65,Math.sin(a)*hr*.65,0);m.rotation.z=a-Math.PI/2;hatch.add(m);
   const b=a+TAU/24,leaf=new THREE.Mesh(petal,this.petalMaterial);leaf.position.set(Math.cos(b)*hr*.8,Math.sin(b)*hr*.8,-.05);leaf.rotation.z=b;leaf.scale.set(hr*.16,hr*.07,.03);hatch.add(leaf);}
  const disc=new THREE.Mesh(own(new THREE.CircleGeometry(hr,48)),this.boneDark);disc.position.z=-.12;hatch.add(disc);
  this.core=new THREE.Mesh(own(new THREE.SphereGeometry(hr*.22,20,14)),this.lamp);hatch.add(this.core);
  this.coreHalo=new THREE.Sprite(new THREE.SpriteMaterial({map:this.haloTexture,color:'#ffc98a',transparent:true,opacity:.9,blending:THREE.AdditiveBlending,depthWrite:false,fog:false}));this.envOwned.push(this.coreHalo.material);this.coreHalo.scale.setScalar(hr*2.6);hatch.add(this.coreHalo);
  this.hatchLight.position.set(hx,hy,hz+1.2);

  // Conduits run from the hatch and the nave into the seabed, each with a vein of light and collars.
  const collar=own(new THREE.TorusGeometry(1,.3,8,16));
  const conduit=(points,radius)=>{const {curve}=this.tube(points,radius,this.metal,60,10);for(let k=1;k<9;k++){const p=curve.getPointAt(k/9),t=curve.getTangentAt(k/9),m=new THREE.Mesh(collar,this.metal);m.position.copy(p);m.scale.setScalar(radius*1.25);m.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),t);this.env.add(m);}
   this.tube(points.map(p=>[p[0],p[1]+radius*1.05,p[2]+radius*.4]),radius*.16,this.vein,50,5);};
  conduit([[hx-hr*.95,hy-hr*.4,hz+.1],[hx-hr*1.7,hy-hr*1.3,hz+1.6],[hx-hr*1.5,floorY+.5,hz+3.2],[hx-hr*2.1,floorY-.1,hz+4.4]],.13);
  conduit([[hx+hr*.95,hy-hr*.3,hz+.1],[hx+hr*1.8,hy-hr*1.0,hz+1.4],[hx+hr*1.9,floorY+.4,hz+2.8],[hx+hr*1.5,floorY-.1,hz+4.2]],.11);
  conduit([[egg.x+hw,spring+.6,-3.6],[egg.x+hw*.6,floorY+1.1,-2.9],[egg.x+hw*.2,floorY+.25,-2.2],[egg.x-.4,floorY-.1,-1.6]],.07);
  // Seabed with caustic light, rocks and coral.
  const floorGeometry=own(new THREE.PlaneGeometry(34,30,48,40)),fp=floorGeometry.attributes.position;for(let i=0;i<fp.count;i++){const x=fp.getX(i),y=fp.getY(i);fp.setZ(i,Math.sin(x*.9)*Math.cos(y*.7)*.22+Math.sin(x*2.3+y*1.7)*.08);}floorGeometry.computeVertexNormals();
  const floor=new THREE.Mesh(floorGeometry,this.floorMaterial);floor.rotation.x=-Math.PI/2;floor.position.set(0,floorY-.15,-8);this.env.add(floor);
  const boulder=own(new THREE.IcosahedronGeometry(1,3)),bp=boulder.attributes.position;for(let i=0;i<bp.count;i++){const x=bp.getX(i),y=bp.getY(i),z=bp.getZ(i),k=1+.16*Math.sin(x*4.1+y*2.3)*Math.sin(z*3.7+x*1.9)+.07*Math.sin(y*9+z*7);bp.setXYZ(i,x*k,y*k,z*k);}boulder.computeVertexNormals();
  for(let i=0;i<(this.mobile?10:18);i++){const m=new THREE.Mesh(boulder,this.rock),s=.25+random()*.75;m.position.set((random()-.5)*halfW*3.4,floorY-.1+s*.2,.6-random()*9);m.scale.set(s*(1+random()),s*(.5+random()*.5),s);m.rotation.set(random(),random()*3,random());this.env.add(m);}
  const grow=(x,y,z,dx,dy,length,radius,depthLeft,material)=>{const x2=x+dx*length,y2=y+dy*length;this.tube([[x,y,z],[(x+x2)/2+dy*length*.12,(y+y2)/2,z],[x2,y2,z]],radius,material,5,5);if(depthLeft<=0)return;for(const turn of[-.55,.5]){const c=Math.cos(turn+(random()-.5)*.3),s=Math.sin(turn+(random()-.5)*.3);grow(x2,y2,z+(random()-.5)*.12,dx*c-dy*s,dx*s+dy*c,length*.68,radius*.7,depthLeft-1,material);}};
  for(let i=0;i<(this.mobile?4:7);i++)grow((random()-.5)*halfW*2.6,floorY-.1,-1.3-random()*4.5,(random()-.5)*.3,1,.38+random()*.3,.035,3,i%2?this.coral:this.coralPink);

  // Shafts of surface light fall from the upper left through the whole depth.
  this.rays=[];const rayGeometry=own(new THREE.PlaneGeometry(1,1));
  for(let i=0;i<(this.mobile?5:8);i++){const m=new THREE.Mesh(rayGeometry,this.rayMaterial.clone());this.envOwned.push(m.material);const z=1-i*1.7-random(),x=-halfW*1.1+random()*halfW*2.4;m.position.set(x,halfH*.35,z);m.scale.set(.7+random()*1.5,halfH*3.4+4,1);m.rotation.z=-.42-random()*.1;m.userData={x,phase:random()*TAU,base:.2+random()*.2};this.env.add(m);this.rays.push(m);}
 }

 setBubble(index,x,y,z,radius,alpha){this._s.setScalar(Math.max(radius,1e-4));this._m.compose(this._v.set(x,y,z),this._q,this._s);this.bubbles.setMatrixAt(index,this._m);this.bubbles.setColorAt(index,this._c.setRGB(alpha,alpha,alpha));}

 /** Place the playable objects and advance the scene. Positions arrive in world units. */
 update(t,level,reduced,state,look){
  const clock=reduced?0:t;this.time.value=clock;
  this.viewport.value.set(state.width,state.height);
  this.waves.value.forEach((v,i)=>{
   const wave=state.waves.at(-1-i);
   if(!reduced&&wave)v.set(wave.x,wave.y,wave.r,wave.energy*Math.min(11,wave.r*.23));
   else v.set(0,0,0,0);
  });
  this.scene.fog.color.set(look.seaDeep);this.scene.fog.near=this.distance+.3;this.scene.fog.far=this.distance+24-14*clamp(look.depthFog??.6);
  this.vein.opacity=.55+level*.45;this.eggLight.intensity=5+level*12;this.hatchLight.intensity=4+level*6;
  if(this.coreHalo)this.coreHalo.material.opacity=.7+level*.3+Math.sin(clock*.8)*.05;
  this.causticTexture.offset.set(clock*.012,clock*.019);this.floorMaterial.emissiveIntensity=.25+.5*clamp(look.causticLight??.5);
  for(const ray of this.rays||[]){ray.position.x=ray.userData.x+Math.sin(clock*.11+ray.userData.phase)*.5;ray.material.opacity=(ray.userData.base+.05*Math.sin(clock*.4+ray.userData.phase))*clamp(look.causticLight??.5)*2;}
  this.env.visible=true;
  const c=state.controls;
  // Jellyfish: bell widens with resonance; it pulses, leans when stretched and glows with the sound.
  {const o=c.index,wide=o.r*(.66+o.fraction*.48),tall=o.r*(.95-o.fraction*.2);this.jelly.position.set(o.x,o.y-o.r*.1+Math.sin(clock*.6)*o.r*.06,0);this.jelly.rotation.z=-o.stretch*.25+Math.sin(clock*.4)*.05;this.jellyBody.scale.set(wide,tall,wide);this.bellMaterial.uniforms.glow.value=o.pulse;this.gonadMaterial.opacity=.6+o.pulse*.4;
   this.jellyHalo.scale.setScalar(o.r*(2.6+o.pulse*1.2));this.jellyHalo.position.y=tall*.4;this.jellyHalo.material.opacity=.16+o.pulse*.4;}
  // Anemone: tentacle count follows the partial ratio; they curl and breathe.
  {const o=c.ratio,n=Math.max(3,Math.min(14,Math.round(o.value*3)+2)),s=o.r*1.05;this.anemone.position.set(o.x,o.y,0);this.anemone.scale.setScalar(s);this.anemoneTilt.rotation.y=clock*.12;
   this.tentacles.forEach((holder,k)=>{holder.visible=k<n;if(k>=n)return;const a=k/n*TAU;holder.position.set(Math.cos(a)*.52,.12,Math.sin(a)*.52);holder.rotation.set(0,-a,-.55-.3*Math.sin(clock*1.1+k*.9)-o.shine*.35);holder.scale.setScalar(.8+.15*Math.sin(clock*.7+k));});
   this.columnMaterial.emissiveIntensity=.4+o.shine*.9;this.anemoneHalo.material.opacity=.2+o.shine*.5;}
  // Whirl: spins faster and tightens as the current strengthens.
  {const o=c.currentStrength,s=o.r*1.15;this.whirl.position.set(o.x,o.y+o.r*.2,0);this.whirl.scale.setScalar(s);this.whirlSpin.rotation.y=-clock*(.5+o.fraction*2.4);this.whirlSpin.scale.set(1.15-o.fraction*.3,1,1.15-o.fraction*.3);this.whirlMaterial.opacity=.6+o.shine*.4;this.whirlMaterial.size=.1+o.shine*.05;}
  // Vent: fixed nozzle; its bubble stream is drawn with the shared bubble instances.
  {const o=c.release;this.vent.position.set(o.x-o.w*.33,o.y,0);this.vent.scale.setScalar(o.r*.75);this.ventGlow.material.opacity=.5+o.pulse*.5;}
  state.capsules.forEach((b,i)=>{const cap=this.capsules[i],r=b.h/2,len=b.w;cap.group.position.set(b.x,b.y,0);cap.shell.scale.set(r,len*.9,r);cap.core.scale.set(r,len*.84,r);cap.a.scale.set(r,r,r);cap.b.scale.set(r,r,r);cap.a.position.x=-len*.46;cap.b.position.x=len*.46;cap.hanger.scale.set(r,r*1.4,r);cap.hanger.position.y=r*1.6;
   cap.material.color.set(b.active?'#6fe6fb':'#234a63');cap.material.opacity=b.active?1:.75;cap.halo.material.opacity=b.active?.55+level*.3+Math.sin(clock*2+i)*.05:0;cap.halo.scale.set(len*2.2,r*7,1);});
  let n=0;const put=(x,y,z,r,a)=>{if(n<this.bubbleCount)this.setBubble(n++,x,y,z,r,a);};
  for(const b of state.bubbles)put(b.x,b.y,b.z,b.r,b.alpha);
  {const o=c.bubbleSize,r=o.r*(.48+o.fraction*.55)*(1+o.pulse*.05);put(o.x,o.y,0,r,1);}
  {const o=c.echo;for(let k=0;k<8;k++){const u=k/7;put(o.x+Math.sin(u*2.3)*o.r*(.3+o.fraction*1.5),o.y+u*o.r*(.5+o.fraction),-u*.4,o.r*(.4-u*.24),(1-u*.7)*(.85+o.shine*.15));}}
  {const o=c.release,start=o.x-o.w*.33+o.r*.2,length=o.w*(.14+o.fraction*.62);for(let k=0;k<14;k++){const u=((k/14)+clock*.16)%1;put(start+u*length,o.y+Math.sin(u*9-clock*1.5+k)*o.r*.2*Math.sin(u*Math.PI)+u*o.r*.18,Math.sin(k*1.9)*.1,Math.max(.012,o.r*(.2-.13*u)*(1+.35*Math.sin(k*2.4))),(1-u*.75)*(.75+o.pulse*.25));}}
  for(let i=n;i<this.bubbleCount;i++)this.setBubble(i,0,-999,0,1e-4,0);
  this.bubbles.instanceMatrix.needsUpdate=true;this.bubbles.instanceColor.needsUpdate=true;
 }

 dispose(){for(const x of this.owned)x.dispose?.();for(const x of this.envOwned)x.dispose?.();this.owned.length=this.envOwned.length=0;}
}
