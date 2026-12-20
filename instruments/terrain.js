import {splitLayout} from '../instrument-layout.js';
import * as THREE from '../vendor/three.module.min.js';
import {createSurface,bindPointers,clamp,TAU} from './kit.js';
import {study,studyPoint,readRoute,beginStroke,traceStroke,poolSize,nearestMark,inkStroke,phrase} from './terrain-route.js';

const range=(key,label,min,max,step,section,description,unit='')=>({key,label,min,max,step,section,description,unit});
export const definition={id:'terrain',name:'Timbre Terrain',batch:4,
 theme:{bg:'#f2f0e8',fg:'#403e45',accent:'#b18745',muted:'#88827a'},
 defaultSound:{waveform:'sine',attack:.025,decay:.3,sustain:.6,release:.8,cutoff:5000,resonance:2,ratio:2,index:.65,regionMix:.8,glide:.08,pitchSnap:true},
 defaultAppearance:{islandScale:.72,islandSoftness:.05,terrainHeight:.36,contourDensity:1.2,gridOpacity:.5,labelDensity:.9,terrainInk:'#dfdf58',wellGlow:.85,orbitOpacity:.5,islandOpacity:.88},
 soundControls:[{key:'pitchSnap',label:'Scale snap',kind:'toggle',section:'Note map',description:'Snap map touches to scale degrees; off allows continuous pitch.'},range('regionMix','Timbre interpolation',0,1,.01,'Regions','Influence of the coloured region under the playing contact.'),range('index','Base modulation',0,5,.05,'Voice','Modulation index before region interpolation.'),range('ratio','Base ratio',.5,8,.25,'Voice','Modulator frequency relative to the carrier.','×'),range('release','Release',.04,3,.01,'Voice','Time for a map contact to fade after release.','s')],
 appearanceControls:[range('islandScale','Region size',.6,1.5,.01,'Note map','Size of each coloured timbre region and its musical influence.'),range('islandSoftness','Region softness',0,1,.01,'Note map','Softness of coloured region edges.'),range('islandOpacity','Region opacity',.25,1,.01,'Note map','Transparency of the coloured timbre islands.'),range('gridOpacity','Map grid',.08,.85,.01,'Note map','Visibility of the note lattice.'),range('labelDensity','Note labels',0,1,.01,'Note map','Number of labelled scale degrees in the paper map.'),range('terrainHeight','Terrain relief',.2,1.6,.01,'Terrain','Vertical scale of the corresponding timbre landscape.'),range('contourDensity','Contour density',.5,1.5,.05,'Terrain','Number of sampled contour rows visible on the 3D surface.'),range('wellGlow','Well glow',0,1.5,.05,'Terrain','Soft local light around the timbre-region centers; leaves text and frames untouched.'),range('orbitOpacity','Orbital guides',0,1,.05,'Terrain','Visibility of the large orbital graticule around the contour field.'),{key:'terrainInk',label:'Terrain ink',kind:'color',section:'Terrain',description:'Colour of the three-dimensional terrain grid and selection marker.'}]
};
const regions=[
 {name:'Glass',u:.43,v:.23,color:'#b47bda',ratio:3,index:2.6,cutoff:8500,sites:[[.43,.23,.09],[.50,.29,.06],[.74,.35,.045]]},
 {name:'Reed',u:.57,v:.56,color:'#73ca72',ratio:1,index:1.2,cutoff:1700,sites:[[.57,.56,.095],[.69,.61,.07],[.08,.68,.045]]},
 {name:'Brass',u:.40,v:.57,color:'#f2cb37',ratio:2,index:2.8,cutoff:4000,sites:[[.38,.57,.09],[.47,.60,.11],[.76,.61,.085],[.21,.53,.06]]},
 {name:'Cloud',u:.29,v:.31,color:'#ef7b74',ratio:.5,index:.3,cutoff:2600,sites:[[.29,.31,.095],[.31,.43,.07],[.63,.55,.07],[.16,.20,.04],[.54,.13,.035]]},
 {name:'Pluck',u:.82,v:.79,color:'#4fcbb1',ratio:4,index:1.3,cutoff:6200,sites:[[.82,.79,.08],[.91,.83,.06],[.92,.48,.04]]}
];
function regionWeight(region,u,v,scale=1){let result=0;for(const [x,y,r]of region.sites){const du=(u-x)/(r*scale),dv=(v-y)/(r*scale),dx=du+.21*Math.sin(dv*(2.7+x)+du*.6),dy=dv+.18*Math.sin(du*(3.1+y)-dv*.4);result+=Math.exp(-(dx*dx+dy*dy)*1.7);}return result;}

function txt(c,s,x,y,color,size=10,align='left'){c.fillStyle=color;c.font=`${size}px ui-monospace,SFMono-Regular,Menlo,monospace`;c.textAlign=align;c.fillText(s,x,y);}
function rgb(hex,alpha){const n=parseInt(hex.slice(1),16);return `rgba(${n>>16},${n>>8&255},${n&255},${alpha})`;}

export function mount(host,api){
 host.style.position='relative';
 const terrainHost=document.createElement('div');terrainHost.style.cssText='position:absolute;pointer-events:none;overflow:hidden;background:#080909;';host.append(terrainHost);
 let renderer=null,scene,camera,terrain,marker,meshGeometry,lines,wells=[],resizeKey='',yaw=-.12,pitch=-.82,zoom=7.4,disposed=false,graticule=null,traversal=null;
 scene=new THREE.Scene();scene.position.set(.28,.62,-.1);scene.scale.set(.88,1.1,1.2);camera=new THREE.PerspectiveCamera(42,1,.1,40);
 const projection=new THREE.Matrix4(),projected=new THREE.Vector3();
 function updateProjection(rect){
  camera.aspect=Math.max(1,rect.w)/Math.max(1,rect.h);
  camera.updateProjectionMatrix();
    const q=new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch,yaw,0,'YXZ'));camera.quaternion.copy(q);camera.position.set(0,0,zoom).applyQuaternion(q);camera.position.x-=.2;
  camera.updateMatrixWorld();scene.updateMatrixWorld();
  projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(scene.matrixWorld);
 }
 function project(rect,point){
  const {u,v}=point;
  projected.set((u-.5)*4.6,height(u,v)+.035,(v-.5)*3.5).applyMatrix4(projection);
  return {x:rect.x+(projected.x+1)*rect.w*.5,y:rect.y+(1-projected.y)*rect.h*.5};
 }
 try{renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,premultipliedAlpha:true,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));renderer.setClearColor('#080909',1);renderer.outputColorSpace=THREE.SRGBColorSpace;terrainHost.append(renderer.domElement);renderer.domElement.style.cssText='display:block;width:100%;height:100%;';
  meshGeometry=new THREE.PlaneGeometry(4.6,3.5,48,36);terrain=new THREE.Mesh(meshGeometry,new THREE.MeshBasicMaterial({color:'#0b0d06',transparent:true,opacity:.82,side:THREE.DoubleSide}));scene.add(terrain);
  const geom=new THREE.BufferGeometry(),positions=new Float32Array(37*49*3);geom.setAttribute('position',new THREE.BufferAttribute(positions,3));lines=new THREE.LineSegments(geom,new THREE.LineBasicMaterial({color:'#e7d75e',transparent:true,opacity:.48}));scene.add(lines);
  marker=new THREE.Group();for(let i=0;i<3;i++){const pts=Array.from({length:65},(_,j)=>{const a=j/64*TAU;return new THREE.Vector3(Math.cos(a)*(.14+i*.095),0,Math.sin(a)*(.14+i*.095));});const ring=new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts),new THREE.LineBasicMaterial({color:'#e4d553',transparent:true,opacity:.65-i*.1}));marker.add(ring);}scene.add(marker);
  const lightCanvas=document.createElement('canvas');lightCanvas.width=64;lightCanvas.height=64;const lightContext=lightCanvas.getContext('2d'),glow=lightContext.createRadialGradient(32,32,0,32,32,32);glow.addColorStop(0,'#ffffbd');glow.addColorStop(.12,'#fffdf8');glow.addColorStop(.35,'#fffdef88');glow.addColorStop(1,'#75870000');lightContext.fillStyle=glow;lightContext.fillRect(0,0,64,64);const texture=new THREE.CanvasTexture(lightCanvas);
  graticule=new THREE.Group();for(let ring=0;ring<4;ring++){const pts=Array.from({length:181},(_,i)=>{const angle=i/180*TAU,r=1.9+ring*.15;return new THREE.Vector3(Math.cos(angle)*r,.015+Math.sin(angle*2+ring)*.055,Math.sin(angle)*r*.7);});const orbit=new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts),new THREE.LineBasicMaterial({color:'#b2bc4e',transparent:true,opacity:.21+ring*.025}));orbit.rotation.y=ring*.14;graticule.add(orbit);}scene.add(graticule);const flowGeometry=new THREE.BufferGeometry();flowGeometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(128*3),3).setUsage(THREE.DynamicDrawUsage));traversal=new THREE.LineSegments(flowGeometry,new THREE.LineBasicMaterial({color:'#ececc5',transparent:true,opacity:.57}));scene.add(traversal);
  wells=regions.map((region,i)=>{const group=new THREE.Group(),halo=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,color:region.color,transparent:true,opacity:.64,depthWrite:false,depthTest:false,blending:THREE.AdditiveBlending}));halo.scale.set(.6,.6,1);group.add(halo);for(let ring=0;ring<5;ring++){const pts=Array.from({length:97},(_,j)=>{const theta=j/96*TAU,r=.075+ring*.045;return new THREE.Vector3(Math.cos(theta)*r,0,Math.sin(theta)*r);});const circle=new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts),new THREE.LineBasicMaterial({color:ring%3===0?region.color:'#e1e956',transparent:true,opacity:ring%3===0 ? .9:.46}));circle.position.y=.015;group.add(circle);}scene.add(group);return group;});
 }catch{renderer?.dispose();renderer=null;terrainHost.style.display='none';}
 const surface=createSurface(host,{label:'Timbre Terrain. Play the paper note map to blend timbres. Choose Paint route, drag to write, hold to sustain, lift for a rest. Draw between two marks to revise. Drag the three-dimensional terrain to orbit and use the wheel to zoom.'});surface.canvas.style.position='relative';surface.canvas.style.zIndex='2';
 const c=surface.ctx,contacts=new Map(),played=new Map(),events=new AbortController(),mapInk=document.createElement('canvas'),mapInkContext=mapInk.getContext('2d');let mapInkKey='';let selected={u:.48,v:.48},lastMidi=api.quantize(4),lastOptions={},lastRegion='Cloud',logs=[],layout=null,lastGeometryKey='',pendingVisual=[],pinch=null;
 let route=[],phraseRoute=route,steps=phrase(route),cursor=0,brush=null,painting=false,resting=false,activeMark=null;
 const undo=[],studyRoute=[study];
 const tools=document.createElement('div');
 tools.setAttribute('role','group');tools.setAttribute('aria-label','Map composition');
 tools.style.cssText='position:absolute;z-index:3;display:flex;gap:2px;height:38px;align-items:stretch;font:11px ui-monospace,monospace;';
 host.append(tools);
 function action(title,text,run){
  const button=document.createElement('button');
  button.type='button';button.title=title;button.textContent=text;
  button.style.cssText='min-width:44px;padding:0 5px;touch-action:manipulation;border-radius:3px;outline-offset:0;';
  button.addEventListener('click',run,{signal:events.signal});
  tools.append(button);
  return button;
 }
 const undoButton=action('Undo last route change','Undo',()=>{if(!brush&&undo.length)changeRoute(undo.pop(),false);});
 const studyButton=action('Return to the figure eight','Study',()=>{if(!brush)changeRoute([]);});
 const paintButton=action('Toggle route painting','Paint route',()=>{
  if(brush)return;
  painting=!painting;
  refreshTools();
  api.toast(painting?'Drag to draw · Hold to sustain · Lift for a rest':'Touch to play freely');
 });
 function refreshTools(){
  undoButton.hidden=!undo.length;studyButton.hidden=!route.length;
  for(const b of [undoButton,studyButton,paintButton])b.disabled=!!brush;
  paintButton.textContent=painting?'Done':'Paint route';
  paintButton.setAttribute('aria-pressed',String(painting));
  paintButton.style.background=painting?'#684470':'#e4d9e8';
  paintButton.style.color=painting?'#fff9e9':'#4b3250';
  paintButton.style.padding='0 10px';
  surface.canvas.style.cursor=painting?'crosshair':'';
 }
 function changeRoute(next,remember=true){
  if(remember){undo.push(route);if(undo.length>24)undo.shift();}
  route=next;
  refreshTools();
  api.save();
 }
 function finishStroke(p){
  const rect=mapRect(layout.left);
  traceStroke(brush,pointOnMap(p),p.event.timeStamp,api.state.bpm,true);
  const next=inkStroke(route,brush,rect),revised=next?.length===route.length;
  brush=null;
  if(!next){api.toast('Route full · Undo a stroke or return to Study');refreshTools();return;}
  changeRoute(next);
  if(next.length===1&&!revised)api.toast('Draw between two marks to revise the path');
  else if(api.state.playing)api.toast('Route saved for the next pass');
 }
 refreshTools();
 const a=()=>({...definition.defaultAppearance,...api.state.appearance});
 function getLayout(){return splitLayout(surface.width,surface.height,api.state.appearance,{pad:Math.max(10,surface.width*.014),gap:Math.max(14,surface.width*.02)});}
 function mapRect(r){return{x:r.x+10,y:r.y+44,w:Math.max(1,r.w-20),h:Math.max(1,r.h*.73-49)};}
 function pointOnMap(p){
  const r=mapRect((layout||getLayout()).left);
  return {u:clamp((p.x-r.x)/r.w),v:clamp((p.y-r.y)/r.h)};
 }
 function terrainRect(r){return{x:r.x+5,y:r.y+25,w:r.w-10,h:r.h*.74-25};}
 function timbre(point){const appearance=a(),sound=api.state.sound;let sum=0,ratio=0,index=0,cutoff=0,maximum=0,dominant=regions[0];for(const region of regions){const weight=regionWeight(region,point.u,point.v,appearance.islandScale);sum+=weight;ratio+=region.ratio*weight;index+=region.index*weight;cutoff+=Math.log(region.cutoff)*weight;if(weight>maximum){maximum=weight;dominant=region;}}const influence=(sound.regionMix??.8)*Math.min(1,sum),den=Math.max(sum,.00001);return{...sound,ratio:(sound.ratio||2)*(1-influence)+ratio/den*influence,index:(sound.index??.65)*(1-influence)+index/den*influence,cutoff:Math.exp(Math.log(sound.cutoff||5000)*(1-influence)+cutoff/den*influence),gain:.7,pan:(point.u-.5)*.75,region:influence>.06?dominant.name:'Base'};}
 function midi(point){
  if(api.state.sound.pitchSnap===false)return api.state.root+point.u*20+(1-point.v)*12;
  // Browser pointer precision varies with the canvas width. Stabilise the
  // snapped bins only. Keep the study's original pitches at its two crossings.
  const original=study.includes(point);
  const u=original?point.u:Math.round(point.u*1e6)/1e6;
  const v=original?point.v:Math.round(point.v*1e6)/1e6;
  return api.quantize(Math.min(9,Math.floor(u*10))+Math.min(2,Math.floor((1-v)*3))*4);
 }
 function noteStatus(){
  api.setStatus(resting?'REST':`${api.noteName(lastMidi)} · ${lastRegion} · Cutoff ${Math.round(lastOptions.cutoff)} Hz`);
 }
 const parameters=[{key:'attack',min:.005,max:1.5},{key:'release',min:.04,max:3},{key:'ratio',min:.5,max:8},{key:'index',min:0,max:5}];
 function parameterHit(p){const r=(layout||getLayout()).left,bw=r.w-20,x=r.x+10+bw*.24,width=bw*.55,base=r.y+r.h*.78;for(let i=0;i<parameters.length;i++){const y=base+22+i*(r.h*.18/4);if(p.x>=x-12&&p.x<=x+width+12&&p.y>=y-14&&p.y<=y+7)return{...parameters[i],x,width};}return null;}
 function changeParameter(p,param){api.setSound({[param.key]:param.min+clamp((p.x-param.x)/param.width,0,1)*(param.max-param.min)});retune();api.setStatus(`${param.key.toUpperCase()} ${api.state.sound[param.key].toFixed(2)}`);}
 function play(p,update=false){
  selected=pointOnMap(p);resting=false;
  if(painting&&!update&&!brush){
   brush=beginStroke(selected,p.event.timeStamp);brush.id=p.id;
   refreshTools();
  }else if(update&&brush?.id===p.id)traceStroke(brush,selected,p.event.timeStamp,api.state.bpm);
  lastMidi=midi(selected);lastOptions=timbre(selected);lastRegion=lastOptions.region;
  played.set('geo-'+p.id,{...selected});
  if(played.size>64)played.delete(played.keys().next().value);
  (update?api.noteUpdate:api.noteOn)('geo-'+p.id,lastMidi,lastOptions);
  noteStatus();
 }
 const unbind=bindPointers(surface.canvas,{
  down(p){layout=getLayout();const parameter=parameterHit(p);if(parameter){contacts.set(p.id,{type:'parameter',parameter});changeParameter(p,parameter);return;}const r=mapRect(layout.left),tr=terrainRect(layout.right);if(p.x>=r.x&&p.x<=r.x+r.w&&p.y>=r.y&&p.y<=r.y+r.h){contacts.set(p.id,{type:'note'});play(p);return;}if(p.x>=tr.x&&p.x<=tr.x+tr.w&&p.y>=tr.y&&p.y<=tr.y+tr.h){contacts.set(p.id,{type:'orbit',x:p.x,y:p.y});const orbit=[...contacts.entries()].filter(([,v])=>v.type==='orbit');if(orbit.length===2)pinch={ids:orbit.map(([id])=>id),distance:Math.max(1,Math.hypot(orbit[0][1].x-orbit[1][1].x,orbit[0][1].y-orbit[1][1].y)),zoom};return;}return false;},
  move(p){const contact=contacts.get(p.id);if(!contact)return;if(contact.type==='note')play(p,true);else if(contact.type==='parameter')changeParameter(p,contact.parameter);else{if(pinch&&pinch.ids.includes(p.id)){contact.x=p.x;contact.y=p.y;const first=contacts.get(pinch.ids[0]),second=contacts.get(pinch.ids[1]);if(first&&second)zoom=clamp(pinch.zoom*pinch.distance/Math.max(1,Math.hypot(first.x-second.x,first.y-second.y)),3.8,9.5);}else{yaw-=(p.x-contact.x)*.007;pitch-=(p.y-contact.y)*.007;contact.x=p.x;contact.y=p.y;}}},
  up(p){
   if(contacts.get(p.id)?.type==='note'){
    api.noteOff('geo-'+p.id);
    appendLog(api.audio.snapshot().time,lastMidi,lastRegion);
    if(brush?.id===p.id)finishStroke(p);
   }
   contacts.delete(p.id);if(pinch?.ids.includes(p.id))pinch=null;api.save();
  },
  cancel(p){
   if(contacts.get(p.id)?.type==='note')(api.noteCancel||api.noteOff)('geo-'+p.id);
   if(brush?.id===p.id){brush=null;refreshTools();}
   contacts.delete(p.id);if(pinch?.ids.includes(p.id))pinch=null;
  }
 });
 surface.canvas.addEventListener('wheel',event=>{const b=surface.canvas.getBoundingClientRect(),x=event.clientX-b.left,y=event.clientY-b.top,r=terrainRect((layout||getLayout()).right);if(x>=r.x&&x<=r.x+r.w&&y>=r.y&&y<=r.y+r.h){event.preventDefault();zoom=clamp(zoom*Math.exp(event.deltaY*.001),3.8,9.5);api.save();}},{passive:false,signal:events.signal});
 function height(u,v){const aa=api.state.appearance;let z=0;for(const region of regions)z+=regionWeight(region,u,v,aa.islandScale)*(region.index*.15+.19);return Math.min(1.25,z)*aa.terrainHeight;}
 function pigment(u,v,scale){
  let best=0,color='#fffdeb';
  for(const region of regions){
   const w=regionWeight(region,u,v,scale);
   if(w>best){color=region.color;best=w;}
  }
  return color;
 }
 let paperTooth=null;
 function mapTexture(aa){
  // Timbre regions are laid down as watercolour washes: pigment pools darker along each wet edge, granulates into the paper's tooth, and blooms pale where water ran back.
  const key=[aa.islandScale,aa.islandSoftness,aa.islandOpacity].join(':');if(key===mapInkKey)return;mapInkKey=key;const n=384;mapInk.width=n;mapInk.height=n;const pixels=mapInkContext.createImageData(n,n);if(!pixels)return;
  const rgbValues=regions.map(region=>{const value=parseInt(region.color.slice(1),16);return[value>>16,value>>8&255,value&255];});
  const hash=(x,y)=>{const h=Math.sin(x*127.1+y*311.7)*43758.5453;return h-Math.floor(h);},noise=(x,y)=>{const ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy,ux=fx*fx*(3-2*fx),uy=fy*fy*(3-2*fy);return(hash(ix,iy)*(1-ux)+hash(ix+1,iy)*ux)*(1-uy)+(hash(ix,iy+1)*(1-ux)+hash(ix+1,iy+1)*ux)*uy;};
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
   // A little turbulence in the lookup makes the wet edge wander like a real wash.
   const wobble=(noise(x*.045,y*.045)-.5)*.02+(noise(x*.16+9,y*.16)-.5)*.007,u=x/(n-1)+wobble,v=y/(n-1)+wobble*.8;
   const values=regions.map(region=>regionWeight(region,u,v,aa.islandScale)),sum=values.reduce((a,b)=>a+b,0),weights=values.map(w=>w**3),den=weights.reduce((a,b)=>a+b,0)||1,i=(y*n+x)*4,depth=sum-.14;
   if(depth<=0){pixels.data[i+3]=0;continue;}
   const pool=Math.exp(-Math.pow(depth/.085,2)),grain=noise(x*.9,y*.9)*.6+noise(x*2.3+40,y*2.3)*.4,bloom=Math.pow(noise(x*.022+3,y*.022+7),3),shade=1-.26*pool-.1*(grain-.5)+.16*bloom;
   for(let k=0;k<3;k++)pixels.data[i+k]=clamp(weights.reduce((acc,w,j)=>acc+w*rgbValues[j][k],0)/den*shade+bloom*26,0,255);
   pixels.data[i+3]=Math.round(clamp(depth/(.012+aa.islandSoftness*.12),0,1)*aa.islandOpacity*clamp(.58+.36*pool+.22*(grain-.5)-.3*bloom,0,1)*255);
  }
  mapInkContext.putImageData(pixels,0,0);
  // Cold-pressed paper tooth, drawn over the washes.
  if(!paperTooth){paperTooth=document.createElement('canvas');paperTooth.width=paperTooth.height=128;const g=paperTooth.getContext('2d'),d=g.createImageData(128,128);for(let k=0;k<128*128;k++){const t=noise((k%128)*.7,Math.floor(k/128)*.7)*.5+hash(k%128,Math.floor(k/128))*.5,lit=t>.5;d.data[k*4]=d.data[k*4+1]=d.data[k*4+2]=lit?255:60;d.data[k*4+3]=Math.abs(t-.5)*46;}g.putImageData(d,0,0);}
 }
 function contourGeometry(aa){const nx=96,ny=76,values=Array.from({length:ny+1},(_,y)=>Array.from({length:nx+1},(_,x)=>height(x/nx,y/ny))),positions=[],colors=[],levels=Math.round(14+aa.contourDensity*12);for(let level=1;level<=levels;level++){const iso=level/levels*1.25*aa.terrainHeight;for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){const corners=[[x/nx,y/ny,values[y][x]],[(x+1)/nx,y/ny,values[y][x+1]],[(x+1)/nx,(y+1)/ny,values[y+1][x+1]],[x/nx,(y+1)/ny,values[y+1][x]]],hits=[];for(let edge=0;edge<4;edge++){const a=corners[edge],b=corners[(edge+1)%4];if((a[2]<iso)!==(b[2]<iso)){const t=(iso-a[2])/(b[2]-a[2]);hits.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);}}for(let n=0;n+1<hits.length;n+=2)for(const point of [hits[n],hits[n+1]]){positions.push((point[0]-.5)*4.6,iso+.008,(point[1]-.5)*3.5);const color=level%4===1?new THREE.Color(pigment(point[0],point[1],aa.islandScale)):new THREE.Color(aa.terrainInk).lerp(new THREE.Color('#fcffa4'),level/levels*.58);colors.push(color.r,color.g,color.b);}}}const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));return geo;}
 function appendLog(time,note,region){logs.unshift({time:Math.max(0,time||0),note,region});logs.length=Math.min(5,logs.length);}
 function updateTerrain(rect,snapshot){if(!renderer)return;const aa=a(),key=[rect.w,rect.h].join(':');terrainHost.style.left=rect.x+'px';terrainHost.style.top=rect.y+'px';terrainHost.style.width=rect.w+'px';terrainHost.style.height=rect.h+'px';if(key!==resizeKey){resizeKey=key;renderer.setSize(Math.max(1,rect.w),Math.max(1,rect.h),false);}
  const geomKey=[aa.terrainHeight,aa.islandScale,aa.contourDensity,aa.terrainInk].join(':');if(geomKey!==lastGeometryKey){lastGeometryKey=geomKey;const pos=meshGeometry.attributes.position;for(let i=0;i<pos.count;i++){const col=i%49,row=Math.floor(i/49),u=col/48,v=row/36;pos.setXYZ(i,(u-.5)*4.6,height(u,v),(v-.5)*3.5);}pos.needsUpdate=true;meshGeometry.computeBoundingSphere();lines.geometry.dispose();lines.geometry=contourGeometry(aa);lines.material.vertexColors=true;lines.material.color.set('#ffffff');lines.material.opacity=.88;marker.children.forEach(child=>child.material.color.set(aa.terrainInk));wells.forEach((well,i)=>{const region=regions[i];well.position.set((region.u-.5)*4.6,height(region.u,region.v)+.025,(region.v-.5)*3.5);});}
  wells.forEach((well,i)=>{
   const weight=regionWeight(regions[i],selected.u,selected.v,aa.islandScale);
   const strength=resting?0:clamp(weight*(1+(api.reducedMotion?0:snapshot.rms*3)));
   well.children[0].material.opacity=Math.min(1,(.36+strength*.64)*aa.wellGlow);
   well.children[0].scale.setScalar(.45+strength*.48);
  });
  graticule.children.forEach((line,i)=>line.material.opacity=aa.orbitOpacity*(.42+i*.05));
  const flow=traversal.geometry.attributes.position;for(let axis=0;axis<2;axis++)for(let i=0;i<32;i++){const a=i/32,b=(i+1)/32;for(let endpoint=0;endpoint<2;endpoint++){const value=endpoint?b:a,u=axis?selected.u:value,v=axis?value:selected.v;flow.setXYZ((axis*64+i*2+endpoint),(u-.5)*4.6,height(u,v)+.035,(v-.5)*3.5);}}flow.needsUpdate=true;
  marker.position.set((selected.u-.5)*4.6,height(selected.u,selected.v)+.035,(selected.v-.5)*3.5);
  marker.visible=traversal.visible=!resting;
  marker.scale.setScalar(api.reducedMotion?1:1+Math.min(.3,snapshot.rms*2));
  renderer.render(scene,camera);
 }
 function frame(t){
  if(disposed)return;
  surface.resize();layout=getLayout();
  const {left,right}=layout,aa=a(),snapshot=api.audio.snapshot();
  if(!api.state.playing&&(pendingVisual.length||activeMark))resetPlayback();
  while(pendingVisual.length&&pendingVisual[0].when<=snapshot.time){
   activeMark=pendingVisual.shift();
   if(!activeMark.rest)appendLog(activeMark.when,activeMark.note,activeMark.options.region);
  }
  if(activeMark&&![...contacts.values()].some(contact=>contact.type==='note')){
   resting=!!activeMark.rest;
   if(!resting){
    selected=activeMark.point;lastMidi=activeMark.note;
    lastOptions=activeMark.options;lastRegion=lastOptions.region;
   }
   if(![...contacts.values()].some(contact=>contact.type==='parameter'))noteStatus();
  }
  c.clearRect(0,0,surface.width,surface.height);
  c.fillStyle='#f2f0e8';c.fillRect(left.x,left.y,left.w,left.h);
  c.fillStyle='#080909';c.fillRect(right.x,right.y,right.w,right.h);
  drawMap(left,aa,snapshot);
  const tr=terrainRect(right);
  updateProjection(tr);
  if(renderer){c.clearRect(tr.x,tr.y,tr.w,tr.h);updateTerrain(tr,snapshot);}
  else drawFallback(tr,aa);
  drawPath(tr,snapshot,true);
  drawAnalysis(right,snapshot,aa,t);
 }
 function disc(x,y,r,color){
  c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,TAU);c.fill();
 }
 function drawPath(rect,snapshot,model=false){
  const xy=model?p=>project(rect,p):p=>({x:rect.x+p.u*rect.w,y:rect.y+p.v*rect.h});
  c.save();c.beginPath();c.rect(rect.x,rect.y,rect.w,rect.h);c.clip();
  const custom=route.length>0,ink=model?'#fff9fa':'#572955',paper=model?'#130919':'#fff9ec';
  const guide=custom?route:studyRoute;
  c.lineJoin='round';c.lineCap='round';
  function trace(line,closed,wet){
   c.beginPath();
   for(let i=0;i<line.length+(closed?1:0);i++){
    const p=line[i%line.length];
    if(!i){const pos=xy(p);c.moveTo(pos.x,pos.y);continue;}
    // Follow the actual height field along each segment, even on tall ridges.
    if(closed||(model&&!wet)){
     const prev=line[i-1],n=closed?10:4;
     for(let j=1;j<n;j++){
      const pos=xy(closed?studyPoint(i-1+j/n):{u:prev.u+(p.u-prev.u)*j/n,v:prev.v+(p.v-prev.v)*j/n});
      c.lineTo(pos.x,pos.y);
     }
    }
    const pos=xy(p);c.lineTo(pos.x,pos.y);
   }
   c.strokeStyle=paper;c.lineWidth=wet?5:3.5;c.stroke();
   c.strokeStyle=ink;c.lineWidth=wet?2.6:custom?1.8:1.15;c.stroke();
  }
  // Edits are audible at the next pass. Leave the *sounding* line in pencil
  // until the first new onset reaches the audio clock.
  if(activeMark&&activeMark.route!==route){
   c.globalAlpha=.38;c.setLineDash([3,4]);
   for(const line of activeMark.route.length?activeMark.route:studyRoute)trace(line,!activeMark.route.length,false);
   c.setLineDash([]);
  }
  for(const line of guide){
   c.globalAlpha=custom?(brush ? .52:.9):(painting ? .16:.68);
   trace(line,!custom,false);
   c.globalAlpha=custom ? .95:(painting ? .26:.8);
   line.forEach((p,i)=>{
    const {x,y}=xy(p);
    if(p.hold){
     const r=4+Math.sqrt(p.hold)*2.1;
     disc(x,y,r+2,model?'#f7c5ff44':'#63316733');
     disc(x,y,r,model?'#f7c5ffaa':'#63316799');
    }
    if(!i||p.hold){
     disc(x,y,4.4,paper);disc(x,y,3.5,ink);disc(x,y,1.45,paper);
    }else{
     disc(x,y,custom?3:2.7,paper);disc(x,y,custom?2.15:1.65,ink);
    }
   });
  }
  c.globalAlpha=1;
  if(brush){
   trace(brush.points,false,true);
   const hold=poolSize(brush,performance.now(),api.state.bpm),p=brush.points.at(-1);
   const {x,y}=xy(p);
   if(hold)disc(x,y,5+Math.sqrt(hold)*3,model?'#efb9ff99':'#56265199');
   const near=nearestMark(route,p,mapRect(layout.left));
   if(near){
    const target=xy(near.point);
    c.beginPath();c.arc(target.x,target.y,12,0,TAU);c.strokeStyle=ink;c.lineWidth=2;c.stroke();
   }
  }
  const {x,y}=xy(selected);
  if(!model&&!resting){
   c.strokeStyle='#6d435873';c.lineWidth=.75;c.beginPath();
   c.moveTo(rect.x,y);c.lineTo(rect.x+rect.w,y);c.moveTo(x,rect.y);c.lineTo(x,rect.y+rect.h);c.stroke();
  }
  const radius=(model?7:8)+(api.reducedMotion?0:Math.min(3,snapshot.rms*18));
  if(resting)c.setLineDash([2,3]);
  c.strokeStyle=ink;c.lineWidth=1.4;c.beginPath();c.arc(x,y,radius+2,0,TAU);c.stroke();
  if(!resting){
   const color=regions.find(region=>region.name===lastRegion)?.color||'#f7c074';
   disc(x,y,6.5,'#fffef4');disc(x,y,5.4,'#341c39');disc(x,y,3.6,color);
  }
  c.restore();
 }
 function mapHeading(rect){
  tools.style.top=rect.y+3+'px';tools.style.right=surface.width-rect.x-rect.w+6+'px';
  const available=rect.w-(tools.offsetWidth||100)-20;
  const title=painting?'PAINT ROUTE':'TIMBRE MAP';
  const caption=api.state.playing&&phraseRoute!==route?'Next pass · New route':
      painting?(route.length?'Join marks to revise':'Hold to sustain · Lift for a rest'):
      route.length?route.length+' stroke'+(route.length===1?'':'s'):'Figure eight';
  if(available>78){
   txt(c,title,rect.x+10,rect.y+19,'#453c49',11);
   const secondary=available>caption.length*5.6?caption:painting?'Lift for a rest':'';
   txt(c,secondary,rect.x+10,rect.y+33,'#726271',9);
  }
 }
 function drawTiming(x,y,width){
  const current=api.state.playing&&activeMark?activeMark.route:route;
  const score=current.length?current:studyRoute;
  let ticks=0;
  for(const stroke of score){
   for(const p of stroke)ticks+=p.hold+1;
   if(current.length)ticks+=2;
  }
  const step=width/ticks;
  for(const stroke of score){
   for(const p of stroke){
    const span=step*(p.hold+1),active=p===activeMark?.point;
    c.fillStyle=active?'#542850':p.hold?'#88608e':'#aea0aa';
    c.fillRect(x,y-(active?5:3),Math.max(.5,span-Math.min(step*.22,2)),active?10:6);
    x+=span;
   }
   if(current.length){
    c.fillStyle=activeMark?.rest&&activeMark.stroke===stroke?'#542850':'#bab0a9';
    c.fillRect(x+step*.4,y-1,step*1.2,1.5);
    x+=2*step;
   }
  }
 }
 function drawMap(rect,aa,snapshot){
  const r=mapRect(rect),compact=r.w<430;
  mapHeading(rect);
  mapTexture(aa);c.save();c.beginPath();c.rect(r.x,r.y,r.w,r.h);c.clip();
  c.imageSmoothingEnabled=true;c.drawImage(mapInk,r.x,r.y,r.w,r.h);
  if(paperTooth){c.fillStyle=c.createPattern(paperTooth,'repeat');c.fillRect(r.x,r.y,r.w,r.h);}
  // Print each actual pitch band once. The old staggered lattice repeated the
  // same note many times, obscuring both the pigment names and the route.
  const rows=3,columns=10;
  c.strokeStyle=rgb('#806757',aa.gridOpacity*.56);c.lineWidth=.75;
  for(let i=0;i<=rows;i++){
   const y=r.y+r.h*i/rows;
   c.beginPath();c.moveTo(r.x,y);c.lineTo(r.x+r.w,y);c.stroke();
  }
  for(let i=0;i<=columns;i++){
   const x=r.x+r.w*i/columns;
   c.beginPath();c.moveTo(x,r.y);c.lineTo(x,r.y+r.h);c.stroke();
  }
  const stride=Math.max(1,Math.round(4-aa.labelDensity*3),Math.ceil(230/r.w));
  if(aa.labelDensity>.03&&r.h>75)for(let row=0;row<rows;row++)for(let col=0;col<columns;col+=stride){
   const point={u:(col+.5)/columns,v:(row+.5)/rows};
   txt(c,api.noteName(midi(point)),r.x+point.u*r.w,r.y+row/rows*r.h+(compact?10:13),'#847d78',compact?8:9,'center');
  }
  for(const region of regions){
   const x=r.x+region.u*r.w,y=r.y+region.v*r.h;
   // Keep the well name clear of a committed line and its pools.
   let nameX=x,nameY=y-14,cost=Infinity;
   for(const [dx,dy] of [[0,-17],[0,17],[30,0],[-30,0],[26,-15],[-26,-15]]){
    const px=x+dx,py=y+dy;
    if(px<r.x+17||px>r.x+r.w-17||py<r.y+6||py>r.y+r.h-6)continue;
    let score=0;
    for(const line of route.length?route:studyRoute)for(const p of line){
     if(Math.abs(r.x+p.u*r.w-px)<24&&Math.abs(r.y+p.v*r.h-py)<14)score++;
    }
    if(score<cost){nameX=px;nameY=py+3;cost=score;}
    if(!score)break;
   }
   c.font=(compact?10:11)+'px ui-monospace,monospace';c.textAlign='center';
   c.strokeStyle='#fff9ece6';c.lineWidth=2.5;c.strokeText(region.name,nameX,nameY);
   c.fillStyle='#393334';c.fillText(region.name,nameX,nameY);
   disc(x,y,3.5,'#fff9e9');disc(x,y,2.5,region.color);
  }
  c.restore();
  drawPath(r,snapshot);
  c.strokeStyle='#c3b9a9';c.lineWidth=.8;c.strokeRect(rect.x,rect.y,rect.w,rect.h);
  const by=rect.y+rect.h*.78,bw=rect.w-20;
  const mode=api.state.sound.pitchSnap===false?'CONTINUOUS':'SCALE LOCK';
  const coords=bw>335?'   X '+selected.u.toFixed(2)+'  Y '+selected.v.toFixed(2):'';
  if(route.length&&bw>164)drawTiming(rect.x+10,by-4,bw-98);
  else txt(c,mode+coords,rect.x+10,by,'#756872',9);
  txt(c,resting?'REST':api.noteName(lastMidi)+' · '+lastRegion,rect.x+rect.w-10,by,'#552d57',11,'right');
  const bars=[['ATTACK',api.state.sound.attack||.025,1.5,'#ba9dc2'],['RELEASE',api.state.sound.release||.8,3,'#a5ba9e'],['BASE RATIO',api.state.sound.ratio??2,8,'#e0b259'],['BASE INDEX',api.state.sound.index??.65,5,'#b5a0ce']];bars.forEach(([name,value,max,color],i)=>{const y=by+22+i*(rect.h*.18/4),x=rect.x+10;txt(c,name,x,y,'#817a7c',8);c.fillStyle='#d9d4cc';c.fillRect(x+bw*.24,y-6,bw*.55,4);c.fillStyle=color;c.fillRect(x+bw*.24,y-6,bw*.55*clamp(value/max),4);c.fillStyle='#62594c';c.fillRect(x+bw*.24+bw*.55*clamp(value/max)-1.5,y-9,3,10);txt(c,Number(value).toFixed(value<1?2:1),x+bw,y,'#70696f',8,'right');});
 }
 function drawAnalysis(rect,snapshot,aa,t){const ink=aa.terrainInk;c.strokeStyle=ink;c.lineWidth=1;c.strokeRect(rect.x,rect.y,rect.w,rect.h);c.fillStyle=ink;c.fillRect(rect.x,rect.y,rect.w,18);txt(c,'CONTOUR FIELD',rect.x+7,rect.y+12,'#12170b',8);txt(c,resting?'REST':`${api.noteName(lastMidi)} · ${(440*2**((lastMidi-69)/12)).toFixed(1)} Hz`,rect.x+rect.w-7,rect.y+12,'#12170b',8,'right');
  const sx=rect.x+8,sy=rect.y+30,sw=rect.w*.19,sh=rect.h*.38;c.fillStyle='#070b08e8';c.fillRect(sx,sy,sw,sh);c.strokeStyle=ink;c.lineWidth=.7;c.strokeRect(sx,sy,sw,sh);const cubeX=sx+sw*.5,cubeY=sy+sw*.42,size=sw*.27;const cube=[];for(let i=0;i<8;i++){const x=(i&1?1:-1)*size,y=(i&2?1:-1)*size,z=(i&4?1:-1)*size;cube.push([cubeX+x*.8+z*.4,cubeY+y*.66+z*.3]);}c.strokeStyle='#b9c7ae66';for(let i=0;i<8;i++)for(let bit=1;bit<8;bit*=2)if(!(i&bit)){c.beginPath();c.moveTo(...cube[i]);c.lineTo(...cube[i|bit]);c.stroke();}regions.forEach((region,i)=>{c.globalAlpha=.45+Math.min(.5,regionWeight(region,selected.u,selected.v,aa.islandScale));c.fillStyle=region.color;c.beginPath();c.ellipse(cubeX+Math.cos(i*TAU/5)*size*.35,cubeY+Math.sin(i*TAU/5)*size*.35,size*.55,size*.35,i*.8,0,TAU);c.fill();});c.globalAlpha=1;
  const weights=regions.map(region=>regionWeight(region,selected.u,selected.v,aa.islandScale)),sum=Math.max(1,weights.reduce((a,b)=>a+b,0)),rowH=Math.min(15,Math.max(10,(sh-sw*.88)/6));regions.forEach((region,i)=>{const y=sy+sw*.92+i*rowH,active=!resting&&region.name===lastRegion;if(active){c.fillStyle=ink;c.fillRect(sx+1,y-8,sw-2,rowH);}txt(c,String(i+1).padStart(2,'0')+' '+region.name,sx+4,y,active?'#18200e':ink,sw<80?8:9);c.fillStyle=region.color;c.fillRect(sx+4,y+3,(sw-8)*weights[i]/sum,2);});
  const bx=rect.x+rect.w*.28,by=rect.y+rect.h*.73,bw=rect.w*.67,bh=rect.h*.08,f=snapshot.frequency||[];for(let i=0;i<13;i++){const lo=Math.max(0,Math.round((Math.exp(i/13*Math.log(100))-1)/100*f.length*.5)),hi=Math.max(lo+1,Math.round((Math.exp((i+1)/13*Math.log(100))-1)/100*f.length*.5));let value=0;for(let j=lo;j<hi;j++)value=Math.max(value,f[j]||0);const amount=Math.ceil(value*8);for(let j=0;j<8;j++){c.fillStyle=j<amount?(j>5?'#acb8f3':'#6385d8'):'#1c2332';c.fillRect(bx+i*bw/13,by-j*bh/8,Math.max(2,bw/13-5),Math.max(2,bh/8-2));}}
  txt(c,'ORBIT / PINCH',rect.x+rect.w-8,rect.y+rect.h*.75,'#a8ac59',7,'right');const ly=rect.y+rect.h*.80,logH=rect.h*.18,lineHeight=Math.max(12,logH/5),count=Math.min(logs.length,Math.floor(logH/lineHeight));c.fillStyle=ink;c.fillRect(rect.x+1,ly,rect.w-2,logH);for(let i=0;i<count;i++){const log=logs[i],y=ly+lineHeight*(i+.78);c.strokeStyle='#777b2f';c.lineWidth=.5;c.beginPath();c.moveTo(rect.x+2,ly+lineHeight*(i+1));c.lineTo(rect.x+rect.w-2,ly+lineHeight*(i+1));c.stroke();txt(c,`${log.time.toFixed(2).padStart(7,' ')}  ${api.noteName(log.note).padEnd(4)} ${(440*2**((log.note-69)/12)).toFixed(1)} Hz  ${log.region}`,rect.x+8,y,'#303313',Math.max(7,Math.min(9,lineHeight*.58)));}if(!logs.length)txt(c,'TIME / NOTE / FREQUENCY / REGION',rect.x+8,ly+14,'#303313',8);
 }
 function drawFallback(rect,aa){
  c.save();c.beginPath();c.rect(rect.x,rect.y,rect.w,rect.h);c.clip();
  const routePoint=(u,v)=>project(rect,{u,v});
  c.strokeStyle=rgb(aa.terrainInk,.55);c.lineWidth=.8;
  for(let row=0;row<=32;row++){
   c.beginPath();
   for(let col=0;col<=60;col++){
    const p=routePoint(col/60,row/32);
    if(col)c.lineTo(p.x,p.y);else c.moveTo(p.x,p.y);
   }
   c.stroke();
  }
  for(const region of regions)for(const [u,v,r] of region.sites){
   c.strokeStyle=region.color;c.lineWidth=1.4;
   c.beginPath();
   for(let i=0;i<=48;i++){
    const theta=i/48*TAU,radius=r*aa.islandScale;
    const p=routePoint(u+Math.cos(theta)*radius,v+Math.sin(theta)*radius);
    i?c.lineTo(p.x,p.y):c.moveTo(p.x,p.y);
   }
   c.stroke();
  }
  c.restore();
 }
 function retune(){lastOptions=timbre(selected);lastRegion=lastOptions.region;lastMidi=midi(selected);for(const [id,point]of played)api.noteUpdate(id,midi(point),timbre(point));}
 function resetPlayback(){
  phraseRoute=route;steps=phrase(route);cursor=0;
  if(resting)api.setStatus('');
  pendingVisual=[];activeMark=null;resting=false;
 }
 function cancel(){
  for(const [id,contact]of contacts)if(contact.type==='note')(api.noteCancel||api.noteOff)('geo-'+id);
  contacts.clear();played.clear();pinch=null;brush=null;resetPlayback();refreshTools();
 }
 // Shape the brush notes like their pigments. Pooling sustains a single gate.
 // Lift leaves two clear steps, with only the shared delay allowed to ring out.
 function brushGate(event,options,tick){
  const {point,first,last,remaining}=event;
  const pluck=options.region==='Pluck',glass=options.region==='Glass',cloud=options.region==='Cloud';
  const length=point.hold ? .95:pluck ? .42:cloud ? .97:.78;
  const gate=tick*(point.hold+(last?Math.min(.65,length):length));
  // The shorter painted releases overlap less than the study's long tails.
  options.gain=1;
  options.velocity=first||point.hold?1:last ? .84:.78;
  options.attack=Math.min(gate*.65,options.attack*(pluck ? .24:glass ? .48:cloud?2:1));
  options.decay=Math.min(options.decay,tick*(pluck ? .6:1.6));
  options.sustain=point.hold?Math.max(.68,options.sustain):options.sustain;
  options.release=Math.min(options.release,tick*(pluck ? .65:glass?2.1:1.25),remaining*tick-gate);
  return gate;
 }
 function onStep(step,when){
  if(!cursor&&route!==phraseRoute){phraseRoute=route;steps=phrase(route);}
  const event=steps[cursor];
  cursor=(cursor+1)%steps.length;
  if(!event)return;
  if(event.rest)pendingVisual.push({when,rest:true,route:phraseRoute,stroke:event.stroke});
  else{
   const {point}=event,note=midi(point),options=timbre(point),tick=60/api.state.bpm/4;
   const gate=phraseRoute.length?brushGate(event,options,tick):tick*.7;
   api.audio.pulse('geo-step-'+step,note,options,when,gate);
   pendingVisual.push({when,point,note,options,route:phraseRoute});
  }
  if(pendingVisual.length>32)pendingVisual.shift();
 }
 retune();
 return{frame,update:retune,onStep,cancel,setPlaying:resetPlayback,
  getData(){
   const {u,v}=selected;
   return {selected:{u,v},yaw,pitch,zoom,...(route.length?{route:readRoute(route)}:{})};
  },
  setData(data){
   route=readRoute(data?.route);undo.length=0;brush=null;painting=false;
   refreshTools();resetPlayback();
   if(Number.isFinite(data?.selected?.u)&&Number.isFinite(data?.selected?.v))selected={u:clamp(data.selected.u),v:clamp(data.selected.v)};
   if(Number.isFinite(data?.yaw))yaw=data.yaw;
   if(Number.isFinite(data?.pitch))pitch=data.pitch;
   if(Number.isFinite(data?.zoom))zoom=clamp(data.zoom,3.8,9.5);
   retune();
  },
  destroy(){disposed=true;cancel();unbind();events.abort();tools.remove();surface.destroy();if(scene){scene.traverse(object=>{object.geometry?.dispose();if(Array.isArray(object.material))object.material.forEach(m=>m.dispose());else{object.material?.map?.dispose();object.material?.dispose();}});}renderer?.dispose();renderer?.forceContextLoss();terrainHost.remove();}
 };
}
