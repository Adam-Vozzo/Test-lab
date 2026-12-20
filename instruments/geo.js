import * as THREE from '../vendor/three.module.min.js';
import {createSurface,bindPointers,clamp,TAU,rgba} from './kit.js';
import {splitLayout} from '../instrument-layout.js';
import {BlobVolume} from './blob-volume.js';
import {wavetableCoefficients} from '../wavetable.js';
const range=(key,label,min,max,step,section,description,unit='')=>({key,label,min,max,step,section,description,unit});
const COLORS=['#f08327','#f0bd22','#c6d832','#76ce68','#68c7d0','#b27cc9','#ee89a4'];
export const definition={id:'geo',name:'GeoSynth',batch:3,theme:{bg:'#eeece5',fg:'#43463b',accent:'#b6a82e',muted:'#7b806a'},defaultSound:{waveform:'wavetable',tablePosition:.22,tableWarp:.08,attack:.014,decay:.29,sustain:.32,release:.68,cutoff:5800,resonance:.65,detune:0,echo:.14,delayTime:.375,feedback:.21,travelBeats:1.5,gate:.9},defaultAppearance:{tileSize:52,blobScale:1.1,blobMotion:.6,blobGloss:.62,tableRelief:.95,tableLines:30,wireOpacity:.6,blobOpacity:.98,mapInk:.23},soundControls:[{key:'waveform',label:'Oscillator',kind:'select',options:[['wavetable','Wavetable'],['sine','Sine'],['triangle','Triangle'],['sawtooth','Saw'],['square','Pulse']],section:'Wavetable',description:'Wavetable colours the plotted frame with the note tile’s harmonics. Slide sideways within a tile to mix its neighbour.'},range('tablePosition','Table frame',0,1,.005,'Wavetable','Vertical target position selects the interpolated wavetable frame.'),range('tableWarp','Harmonic warp',0,1,.005,'Wavetable','Horizontal target position reshapes the table harmonics.'),range('travelBeats','Transfer duration',1,8,.25,'Note transfer','Beats from a selected tile to sounding at the table target.','beats'),range('gate','Sequence gate',.1,1,.01,'Sequence','Sound duration relative to one sequence step.')],appearanceControls:[range('tileSize','Tile spacing',30,90,1,'Note map','Base size of musical tiles before map zoom.','px'),range('mapInk','Tile tint',.05,.7,.01,'Note map','Color strength of selected musical cells.'),range('blobScale','Note body size',.5,1.7,.01,'Note transfer','Radius of colored and wireframe note bodies.'),range('blobMotion','Surface motion',0,1,.01,'Note transfer','Organic deformation of the travelling bodies.'),range('blobGloss','Volume gloss',0,1,.01,'Note transfer','Surface roughness of the lit, merging three-dimensional bodies.'),range('blobOpacity','Body opacity',.2,1,.01,'Note transfer','Opacity of merged colored bodies.'),range('tableRelief','Wave height',.3,1.8,.01,'Wavetable','Vertical display gain of the actual oscillator table.'),range('tableLines','Table rows',12,40,1,'Wavetable','Number of interpolated table frames drawn.'),range('wireOpacity','Wire intensity',.15,1,.01,'Wavetable','Visibility of the table and arriving contour bodies.')]};
const inside=(p,r)=>p.x>=r.x&&p.x<=r.x+r.w&&p.y>=r.y&&p.y<=r.y+r.h;
const txt=(c,s,x,y,color,size=10,align='left')=>{c.fillStyle=color;c.font=`${size}px ui-monospace,SFMono-Regular,Menlo,monospace`;c.textAlign=align;c.fillText(s,x,y);};
const mixHex=(a,b,t)=>'#'+[1,3,5].map(i=>Math.round(parseInt(a.slice(i,i+2),16)+(parseInt(b.slice(i,i+2),16)-parseInt(a.slice(i,i+2),16))*Math.max(0,Math.min(1,t))).toString(16).padStart(2,'0')).join('');
export const geoTile=(x,y)=>({x:Math.round(x),y:Math.round(y),degree:((Math.round(x)+Math.round(y)*3)%21+21)%21,color:COLORS[((Math.round(x)-Math.round(y)*2)%7+7)%7]});
// The opening answers the same A and F in different pigments, with space between replies.
const initialTiles=[[0,0],[1,1],[-2,2],[-1,1],[0,1],[1,2],[2,0],[-2,1],[2,2]].map(([x,y])=>geoTile(x,y));
const opening=[0,null,1,null,2,3,null,4,5,null,8,5,null,6,7,null];
const families=[
 ['COPPER',[-.42,.19,-.13,.07]],     // bright brass
 ['GOLD',[.09,0,.30,0,0,0,.12]],    // octaves
 ['CITRON',[0,.46,0,0,.15,0,0,.06]],
 ['LEAF',[0,-.32,0,.19,0,-.12]],    // hollow odd partials
 ['GLASS',[.08,.09,0,-.035]],
 ['IRIS',[0,.13,0,-.33,0,.21]],
 ['ROSE',[.36,0,0,.13,0,0,0,.08]],
];
const spectra=new Map();
// Keep the printed fills, drag curves and ranges in the sound panel in sync.
const barControls={
 envelope:[
  {key:'attack',name:'ATTACK',min:.005,max:2,log:true},
  {key:'decay',name:'DECAY',min:.02,max:2,log:true},
  {key:'sustain',name:'SUSTAIN',min:0,max:1},
  {key:'release',name:'RELEASE',min:.03,max:5,log:true},
 ],
 timbre:[
  {key:'tablePosition',name:'FRAME',min:0,max:1},
  {key:'tableWarp',name:'WARP',min:0,max:1},
  {key:'cutoff',name:'CUTOFF',min:80,max:16000,log:true},
  {key:'resonance',name:'Q',min:.1,max:10},
 ],
};
function barTrack(bar,i){
 const {key,name,min,max,log}=barControls[bar.kind][i];
 const x=bar.x+i*bar.w/4,w=Math.max(1,bar.w/4-3);
 return {x,w,key,name,
  fraction:value=>clamp(log?Math.log(value/min)/Math.log(max/min):(value-min)/(max-min)),
  value:pos=>log?min*(max/min)**pos:min+(max-min)*pos,
 };
}
const mixStep=value=>Math.round(clamp(value,-.5,.5)*16)/16;

// A centre strike is pure. The two sides of a seam meet at the same 50/50 blend.
// The callback stays on the voice, so live frame / warp changes retain its ink.
export function geoPigment(tile,mix=0){
 const i=COLORS.indexOf(tile.color),k=mixStep(mix),j=(i+Math.sign(k)+7)%7,f=Math.abs(k);
 const color=mixHex(COLORS[i],COLORS[j],f);
 const name=f?families[i][0]+' + '+families[j][0]:families[i][0];
 function tableCoefficients(position,warp){
  const base=wavetableCoefficients(position,warp),key=`geo:${i}:${k}:${base.key}`;
  if(spectra.has(key))return spectra.get(key);
  const real=base.real.slice(),imag=base.imag.slice(),root=Math.hypot(real[1],imag[1]);
  let bound=0;
  for(let h=1;h<real.length;h++){
   const a=families[i][1][h-2]||0,b=families[j][1][h-2]||0;
   imag[h]+=(a+(b-a)*f)*root;
   bound+=Math.hypot(real[h],imag[h]);
  }
  const scale=.96/Math.max(1,bound);
  for(let h=1;h<real.length;h++){real[h]*=scale;imag[h]*=scale;}
  const value={real,imag,key};
  spectra.set(key,value);
  if(spectra.size>64)spectra.delete(spectra.keys().next().value);
  return value;
 }
 return {color,name,mix:k,tableCoefficients};
}

// Evaluate exactly the coefficients passed to createPeriodicWave.
export function geoSample({real,imag},phase){
 const x=Math.cos(phase),y=Math.sin(phase);
 let cs=1,sn=0,sample=0;
 for(let k=1;k<real.length;k++){
  const next=cs*x-sn*y;
  sn=sn*x+cs*y;cs=next;
  sample+=real[k]*cs+imag[k]*sn;
 }
 return sample;
}
export function mount(host,api){
 const surface=createSurface(host,{label:'Tap a tile to send a note. Slide sideways within it to mix colours. Sound starts on arrival. Select Pan to move or pinch the note map. Drag the table target to alter frame and harmonic warp.'}),c=surface.ctx,contacts=new Map(),latched=new Map();surface.canvas.style.cssText+='position:relative;z-index:2;';
 let tiles=initialTiles.map(p=>({...p})),sequence=opening.map((index,i)=>({tile:index??opening[i-1],active:index!==null})),view={x:0,y:.55,zoom:1.15},mode='select',blobs=[],serial=0,disposed=false,gestureEpoch=0,log=[],stepIndex=0,editStep=0,stepClock=[],yaw=-.2,pitch=.5,zoom=1,pinch=null;
 const app=()=>({...definition.defaultAppearance,...api.state.appearance});
 const layout=()=>splitLayout(surface.width,surface.height,api.state.appearance,{pad:5,gap:14,stackPortrait:true,portraitRatio:1.12});
 const mapRect=()=>{const r=layout().left;return{x:r.x+1,y:r.y+32,w:r.w-2,h:r.h*.76-32};};
 const tableRect=()=>{const r=layout().right;return{x:r.x+r.w*.18,y:r.y+28,w:r.w*.81-5,h:r.h*.70-28};};
 function tableStops(){const r=layout().right,top=r.y+90,h=clamp((r.h*.63-110)/7,16,25);return Array.from({length:6},(_,i)=>({x:r.x+6,y:top+i*h,w:r.w*.155,h:h-2,index:i}));}
 const seqRect=()=>{const r=layout().right;return{x:r.x+r.w*.2,y:r.y+r.h*.69,w:r.w*.77,h:r.h*.16};};
 const mapPoint=tile=>{const r=mapRect(),size=app().tileSize*view.zoom;return{x:r.x+r.w*.5+(tile.x-view.x)*size,y:r.y+r.h*.5+(tile.y-view.y)*size*.83};};
 const fromMap=p=>{const r=mapRect(),size=app().tileSize*view.zoom;return geoTile((p.x-r.x-r.w*.5)/size+view.x,(p.y-r.y-r.h*.5)/(size*.83)+view.y);};
 function bars(){const r=layout().left,h=r.h*.105;return[{x:r.x+9,y:r.y+r.h*.77,w:r.w-18,h,kind:'envelope'},{x:r.x+9,y:r.y+r.h*.885,w:r.w-18,h,kind:'timbre'}];}
 // The annotation layer sits above both the lit bodies and the wire mesh.
 const ink=createSurface(host),pen=ink.ctx;
 ink.canvas.className='geo-ink';ink.canvas.tabIndex=-1;ink.canvas.setAttribute('aria-hidden','true');
 ink.canvas.style.cssText+='position:absolute;inset:0;pointer-events:none;z-index:4;';
 let renderer=null,scene,camera,group,mesh,volumeScene,volumeCamera,volume,transitVolume,sourceSpheres,sphereDummy,sphereColor,wireMaterial,lines=[],columns=[],tableWarp=-99,tableRelief=-99,tableCount=-1,glW=0,glH=0;
 try{renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio||1,1.5));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.setClearColor('#000000',0);renderer.autoClear=false;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=.95;renderer.domElement.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:3;';host.append(renderer.domElement);scene=new THREE.Scene();camera=new THREE.PerspectiveCamera(36,1,.1,50);group=new THREE.Group();scene.add(group);const geometry=new THREE.PlaneGeometry(5,3.3,95,39);geometry.rotateX(-Math.PI/2);mesh=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({color:'#8d8b26',transparent:true,opacity:.12,side:THREE.DoubleSide,depthWrite:false}));group.add(mesh);for(let j=0;j<40;j++){const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints(Array.from({length:96},()=>new THREE.Vector3())),new THREE.LineBasicMaterial({color:'#e4dc62',transparent:true,opacity:.65}));group.add(line);lines.push(line);}for(let j=0;j<13;j++){const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints(Array.from({length:40},()=>new THREE.Vector3())),new THREE.LineBasicMaterial({color:'#b9c36c',transparent:true,opacity:.22}));group.add(line);columns.push(line);}volumeScene=new THREE.Scene();volumeCamera=new THREE.OrthographicCamera(-1,1,1,-1,.1,3000);volumeCamera.position.z=1200;volume=new BlobVolume({resolution:52});transitVolume=new BlobVolume({resolution:46});volumeScene.add(volume.mesh,transitVolume.mesh);const sphereMaterial=volume.material.clone();sphereMaterial.vertexColors=false;sourceSpheres=new THREE.InstancedMesh(new THREE.SphereGeometry(1,32,20),sphereMaterial,96);sourceSpheres.instanceMatrix.setUsage(THREE.DynamicDrawUsage);sourceSpheres.frustumCulled=false;volumeScene.add(sourceSpheres);sphereDummy=new THREE.Object3D();sphereColor=new THREE.Color();volumeScene.add(new THREE.HemisphereLight('#fff7e9','#4b465e',1.3));const keyLight=new THREE.DirectionalLight('#fff7dc',2.2);keyLight.position.set(-300,400,600);volumeScene.add(keyLight);const fillLight=new THREE.DirectionalLight('#8ac9ed',.8);fillLight.position.set(500,-150,450);volumeScene.add(fillLight);wireMaterial=new THREE.MeshBasicMaterial({vertexColors:true,wireframe:true,transparent:true,opacity:.62});}catch{renderer?.dispose();renderer?.domElement.remove();renderer=null;}
 function setupTable(){
  const r=tableRect(),v=app(),s=api.state.sound;
  camera.aspect=r.w/r.h;
  const fit=clamp(.95/camera.aspect,.68,2.7)*zoom;
  camera.position.set(Math.sin(yaw)*7.1*fit,8*Math.sin(pitch+.6)*fit,Math.cos(yaw)*7.1*fit);
  camera.lookAt(0,0,0);camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
  if(s.tableWarp!==tableWarp||v.tableRelief!==tableRelief||v.tableLines!==tableCount){
   tableWarp=s.tableWarp;tableRelief=v.tableRelief;tableCount=Math.round(v.tableLines);
   const pos=mesh.geometry.attributes.position;
   for(let row=0;row<40;row++){
    const p=1-row/39,coef=wavetableCoefficients(p,tableWarp);
    for(let i=0;i<96;i++)pos.setY(row*96+i,geoSample(coef,i/95*TAU)*v.tableRelief);
    columns.forEach((line,j)=>{
     const u=j/12;
     line.geometry.attributes.position.setXYZ(row,(u-.5)*5,geoSample(coef,u*TAU)*v.tableRelief,(.5-p)*3.3);
    });
   }
   pos.needsUpdate=true;mesh.geometry.computeBoundingSphere();
   lines.forEach((line,row)=>{
    line.visible=row<tableCount;
    if(!line.visible)return;
    const p=row/(tableCount-1),coef=wavetableCoefficients(p,tableWarp);
    for(let i=0;i<96;i++)line.geometry.attributes.position.setXYZ(i,(i/95-.5)*5,geoSample(coef,i/95*TAU)*v.tableRelief,(.5-p)*3.3);
   });
   for(const line of [...lines,...columns]){
    line.geometry.attributes.position.needsUpdate=true;line.geometry.computeBoundingSphere();
   }
  }
  for(const line of lines)line.material.opacity=v.wireOpacity;
 }
 function projectWave(r,u,p,y){
  if(renderer){
   const v=new THREE.Vector3((u-.5)*5,y,(.5-p)*3.3).project(camera);
   return {x:r.x+(v.x+1)*r.w/2,y:r.y+(1-v.y)*r.h/2};
  }
  return {x:r.x+r.w*(.05+u*.8+(1-p)*.1),y:r.y+r.h*(.74-p*.48-y*.19)};
 }
 // Hit the actual projected targets, including both the preview and received slices.
 const targets=[];
 function startTarget(p){
  const grab=targets.find(point=>Math.hypot(point.x-p.x,point.y-p.y)<=16);
  const {tableWarp,tablePosition}=api.state.sound;
  const q={type:'target',grab,x:p.x,y:p.y,tableWarp,tablePosition};
  contacts.set(p.id,q);
  if(!grab)moveTarget(p,q);
 }
 function moveTarget(p,q){
  const r=tableRect();
  const tableWarp=clamp(q.grab?q.tableWarp+(p.x-q.x)/r.w:(p.x-r.x)/r.w);
  const tablePosition=clamp(q.grab?q.tablePosition+(q.y-p.y)/r.h:1-(p.y-r.y)/r.h);
  if(q.grab&&tableWarp===api.state.sound.tableWarp&&tablePosition===api.state.sound.tablePosition)return;
  api.setSound({waveform:'wavetable',tableWarp,tablePosition});tune();
 }

 // A–K plays the base frame directly. Its stronger fundamental needs a
 // little less gain than the coloured tiles at the same pitch.
 function keyboardOptions(){
  return {gain:.7};
 }
 function opts(b){
  const s=api.state.sound;
  return {...s,tableCoefficients:b.paint.tableCoefficients,gain:b.origin==='sequence'?.97:.84,pan:.08,index:0,minGate:.08,
   velocity:b.accent,release:b.origin==='sequence'?s.release*.78:s.release};
 }
 function tune(){for(const [id,b] of latched)if(api.noteUpdate(id,api.quantize(b.tile.degree),opts(b))===false)latched.delete(id);}
 function emit(tile,when,origin,contact,mix,step){
  const duration=60/api.state.bpm*api.state.sound.travelBeats;
  const accent=origin==='manual'?1:step%8===0?1:step%2===0?.84:.64;
  const blob={id:'geo-'+(++serial),tile:{...tile},paint:geoPigment(tile,mix),born:when,arrival:when+duration,origin,accent,held:!!contact?.held,played:false,off:false};
  if(blobs.length>=64){
   const old=blobs.shift();
   if(old.played&&!old.off){(api.noteCancel||api.noteOff)(old.id);old.off=true;latched.delete(old.id);}
   old.cancelled=true;
  }
  blobs.push(blob);return blob;
 }
 function allocateTile(tile){const found=tiles.findIndex(t=>t.x===tile.x&&t.y===tile.y);if(found>=0)return found;if(tiles.length<32){tiles.push(tile);return tiles.length-1;}const referenced=new Set(sequence.map(s=>s.tile)),index=tiles.findIndex((_,i)=>!referenced.has(i));tiles[index]=tile;return index;}
 // Restore only steps still owned by this pointer. Another finger may have
 // recorded a different pitch while the first was sliding across the map.
 function undoStroke(contact){
  const {edits,originalTiles}=contact;
  if(!edits)return;
  for(let n=0;n<edits.size;n++){
   const prev=(editStep+15)%16;
   if(edits.get(prev)?.item!==sequence[prev])break;
   editStep=prev;
  }
  for(const [step,{item,original,tile}] of edits){
   if(sequence[step]===item)sequence[step]={...original,tile:allocateTile(tile)};
  }
  const used=new Set(sequence.map(s=>s.tile));
  for(let i=tiles.length-1;i>=0;i--){
   if(used.has(i)||contact.written.get(i)!==tiles[i])continue;
   if(originalTiles[i])tiles[i]=originalTiles[i];
   else if(i===tiles.length-1)tiles.pop();
  }
 }
 function sendTile(p,contact){
  if(!inside(p,mapRect()))return;
  const tile=fromMap(p),key=tile.x+':'+tile.y;
  const dx=(p.x-mapPoint(tile).x)/(app().tileSize*view.zoom);
  const mix=mixStep(Math.sign(dx)*clamp((Math.abs(dx)-.22)/.28)*.5);
  if(contact.last===key){
   if((contact.item.mix||0)===mix)return;
   if(mix)contact.item.mix=mix;else delete contact.item.mix;
   const b=contact.latest;
   if(b&&!b.cancelled){
    b.paint=geoPigment(tile,mix);
    if(b.played&&!b.off)api.noteUpdate(b.id,api.quantize(tile.degree),opts(b));
   }
   return;
  }
  contact.last=key;contact.latest=null;
  if(!contact.edits){
   contact.edits=new Map();contact.written=new Map();contact.originalTiles=tiles.slice();
  }
  const index=allocateTile(tile),item={tile:index,active:true};
  if(tiles[index]===tile)contact.written.set(index,tile);
  const previous=contact.edits.get(editStep);
  const original=previous?.original||sequence[editStep];
  contact.edits.set(editStep,{item,original,tile:previous?.tile||tiles[original.tile]});
  if(mix)item.mix=mix;
  contact.item=item;
  sequence[editStep]=item;
  editStep=(editStep+1)%16;
  const epoch=gestureEpoch,start=api.audio.start?.(),create=()=>{
   if(disposed||contact.cancelled||epoch!==gestureEpoch||!contact.held&&performance.now()-(contact.releasedAt??-Infinity)>=150)return;
   const blob=emit(tile,api.audio.snapshot().time,'manual',contact,item.mix);
   contact.blobs.push(blob);
   if(contact.blobs.length>64)contact.blobs.shift();
   if(item===contact.item)contact.latest=blob;
  };
  if(start&&typeof start.then==='function')start.then(ok=>{if(ok!==false)create();});else create();
 }
 function service(now=api.audio.snapshot().time){
  if(disposed)return;
  for(const b of blobs){
   if(b.cancelled)continue;
   if(!b.played&&now>=b.arrival){
    b.played=true;
    const midi=api.quantize(b.tile.degree);
    log.unshift({time:now,midi,paint:b.paint});log.length=Math.min(log.length,4);
    if(b.origin==='sequence'){
     api.audio.pulse(b.id,midi,opts(b),now,60/api.state.bpm/4*api.state.sound.gate);
     b.off=true;
    }else{
     api.noteOn(b.id,midi,opts(b));latched.set(b.id,b);
     if(latched.size>64)latched.delete(latched.keys().next().value);
     b.releaseAt=b.held?Infinity:now+.16;
    }
   }
   if(b.played&&!b.off&&now>=b.releaseAt){api.noteOff(b.id);b.off=true;}
  }
  blobs=blobs.filter(b=>!b.cancelled&&(now<b.arrival+Math.max(1.3,api.state.sound.release+.2)||b.held||api.state.hold&&api.audio.sources?.has(b.id)));
 }
 const timer=setInterval(service,12);timer.unref?.();
 function release(contact,cancelled){
  contact.cancelled=cancelled;contact.held=false;contact.releasedAt=performance.now();
  if(cancelled)undoStroke(contact);
  for(const b of contact.blobs){
   b.held=false;
   if(cancelled){b.cancelled=true;latched.delete(b.id);}
   if(b.played&&(!b.off||cancelled)){(cancelled?(api.noteCancel||api.noteOff):api.noteOff)(b.id);b.off=true;}
  }
 }
 function setBar(p,q){
  const {x,w,key,value}=barTrack(q.bar,q.section);
  api.setSound({[key]:value(clamp((p.x-x)/w))});tune();
 }
 function zoomMap(value,anchor){const r=mapRect(),size=app().tileSize,before=view.zoom,after=clamp(value,.55,2.8);view.x+=(anchor.x-r.x-r.w/2)/size*(1/before-1/after);view.y+=(anchor.y-r.y-r.h/2)/(size*.83)*(1/before-1/after);view.zoom=after;}
 const unbind=bindPointers(surface.canvas,{down(p){const l=layout(),m=mapRect();if(p.y<l.left.y+29&&p.x<l.left.x+l.left.w){if(p.x>l.left.x+l.left.w-49){zoomMap(view.zoom*(p.x>l.left.x+l.left.w-25?1.18:1/1.18),{x:m.x+m.w/2,y:m.y+m.h/2});api.save();return false;}mode=p.x>l.left.x+l.left.w*.48?'pan':'select';return false;}for(const bar of bars())if(inside(p,bar)){const q={type:'bar',bar,section:clamp(Math.floor((p.x-bar.x)/bar.w*4),0,3)};contacts.set(p.id,q);setBar(p,q);return;}if(inside(p,m)){if(mode==='pan'){const q={type:'pan',x:p.x,y:p.y,startPX:p.x,startPY:p.y,startX:view.x,startY:view.y};contacts.set(p.id,q);const other=[...contacts.values()].find(x=>x!==q&&x.type==='pan');if(other)pinch={ids:[p.id,[...contacts].find(([,x])=>x===other)[0]],distance:Math.hypot(p.x-other.x,p.y-other.y),zoom:view.zoom};}else{const q={type:'select',blobs:[],last:null,held:true};contacts.set(p.id,q);sendTile(p,q);}return;}const seq=seqRect();if(inside(p,seq)){const index=clamp(Math.floor((p.x-seq.x)/seq.w*16),0,15),q={type:'step',index,startY:p.y,original:{...sequence[index]},originalTile:{...tiles[sequence[index].tile]},moved:false};contacts.set(p.id,q);return;}const stop=tableStops().find(q=>inside(p,q));if(stop){const q={type:'anchor',stop};contacts.set(p.id,q);api.setSound(stop.index<5?{waveform:'wavetable',tablePosition:stop.index/4}:{tableWarp:clamp((p.x-stop.x)/stop.w)});tune();return;}const table=tableRect();if(inside(p,table)){startTarget(p);return;}if(inside(p,l.right)){contacts.set(p.id,{type:'orbit',x:p.x,y:p.y});return;}return false;},move(p){const q=contacts.get(p.id);if(!q)return;if(q.type==='select')sendTile(p,q);else if(q.type==='anchor'){if(q.stop.index===5){api.setSound({tableWarp:clamp((p.x-q.stop.x)/q.stop.w)});tune();}}else if(q.type==='bar')setBar(p,q);else if(q.type==='target')moveTarget(p,q);else if(q.type==='step'){q.moved||=Math.abs(p.y-q.startY)>5;const degree=clamp(Math.round((1-(p.y-seqRect().y)/seqRect().h)*21),0,20);let index=tiles.findIndex(t=>t.degree===degree);if(index<0)index=allocateTile(geoTile(degree,0));sequence[q.index]={tile:index,active:true};}else if(q.type==='pan'){if(pinch?.ids.includes(p.id)){q.x=p.x;q.y=p.y;const a=contacts.get(pinch.ids[0]),b=contacts.get(pinch.ids[1]);if(a&&b)zoomMap(pinch.zoom*Math.hypot(a.x-b.x,a.y-b.y)/Math.max(1,pinch.distance),{x:(a.x+b.x)/2,y:(a.y+b.y)/2});}else{view.x=q.startX-(p.x-q.startPX)/(app().tileSize*view.zoom);view.y=q.startY-(p.y-q.startPY)/(app().tileSize*view.zoom*.83);q.x=p.x;q.y=p.y;}}else if(q.type==='orbit'){yaw+=(p.x-q.x)*.006;pitch+=(p.y-q.y)*.006;q.x=p.x;q.y=p.y;}},up(p){const q=contacts.get(p.id);if(q?.type==='select')release(q,false);if(q?.type==='step'&&!q.moved)sequence[q.index].active=!sequence[q.index].active;contacts.delete(p.id);if(pinch?.ids.includes(p.id)){pinch=null;for(const other of contacts.values())if(other.type==='pan'){other.startX=view.x;other.startY=view.y;other.startPX=other.x;other.startPY=other.y;}}api.save();},cancel(p){const q=contacts.get(p.id);if(q?.type==='select'){release(q,true);api.save();}if(q?.type==='step')sequence[q.index]={...q.original,tile:allocateTile(q.originalTile)};contacts.delete(p.id);pinch=null;}});
 const wheel=e=>{e.preventDefault();const b=surface.canvas.getBoundingClientRect(),p={x:e.clientX-b.left,y:e.clientY-b.top};if(inside(p,mapRect()))zoomMap(view.zoom*Math.exp(-e.deltaY*.001),p);else if(inside(p,layout().right))zoom=clamp(zoom*Math.exp(e.deltaY*.001),.65,1.8);api.save();};surface.canvas.addEventListener('wheel',wheel,{passive:false});
 function polygon(x,y,r,t,color,opacity=1){c.beginPath();for(let i=0;i<=64;i++){const a=i/64*TAU,rr=r*(1+Math.sin(a*3+t)*.075+Math.sin(a*5-t*.7)*.045),xx=x+Math.cos(a)*rr,yy=y+Math.sin(a)*rr*.9;i?c.lineTo(xx,yy):c.moveTo(xx,yy);}c.closePath();c.fillStyle=color;c.globalAlpha=opacity;c.fill();c.globalAlpha=1;}
 function drawMerged(points,t){const a=app();c.save();for(let i=0;i<points.length;i++)for(let j=i+1;j<points.length;j++){const p=points[i],q=points[j],dx=q.x-p.x,dy=q.y-p.y,d=Math.hypot(dx,dy);if(d>p.r+q.r+Math.min(p.r,q.r)*.9||d<1)continue;const nx=-dy/d,ny=dx/d,neck=Math.min(p.r,q.r)*clamp(1-(d-p.r-q.r)/(Math.min(p.r,q.r)*1.4),.12,.8);c.beginPath();c.moveTo(p.x+nx*p.r*.75,p.y+ny*p.r*.75);c.bezierCurveTo((p.x+q.x)/2+nx*neck,(p.y+q.y)/2+ny*neck,(p.x+q.x)/2+nx*neck,(p.y+q.y)/2+ny*neck,q.x+nx*q.r*.75,q.y+ny*q.r*.75);c.lineTo(q.x-nx*q.r*.75,q.y-ny*q.r*.75);c.bezierCurveTo((p.x+q.x)/2-nx*neck,(p.y+q.y)/2-ny*neck,(p.x+q.x)/2-nx*neck,(p.y+q.y)/2-ny*neck,p.x-nx*p.r*.75,p.y-ny*p.r*.75);c.closePath();const gradient=c.createLinearGradient(p.x,p.y,q.x,q.y);gradient.addColorStop(0,p.color);gradient.addColorStop(1,q.color);c.fillStyle=gradient;c.globalAlpha=a.blobOpacity;c.fill();}for(const p of points)polygon(p.x,p.y,p.r,t*a.blobMotion+p.seed,p.color,a.blobOpacity);c.restore();}
 function drawMap(t){const r=layout().left,m=mapRect(),a=app();c.fillStyle='#f1efeb';c.fillRect(r.x,r.y,r.w,r.h);c.save();c.beginPath();c.rect(m.x,m.y,m.w,m.h);c.clip();const size=a.tileSize*view.zoom;for(let y=Math.floor(view.y-m.h/size);y<=Math.ceil(view.y+m.h/size);y++)for(let x=Math.floor(view.x-m.w/size);x<=Math.ceil(view.x+m.w/size);x++){const tile=geoTile(x,y),p=mapPoint(tile),selected=tiles.some(t=>t.x===x&&t.y===y),d=tile.degree,x0=p.x-size*.5,y0=p.y-size*.415,cw=size,ch=size*.83;
   // Layered-card relief: every tile is a plateau cut from card, its height the tile's pitch. Light comes from the upper left.
   const west=geoTile(x-1,y).degree,north=geoTile(x,y-1).degree,east=geoTile(x+1,y).degree,south=geoTile(x,y+1).degree,e=d/20,tint=e<.33?mixHex('#c9dccf','#e6e6d2',e/.33):e<.66?mixHex('#e6e6d2','#f0dfbd',(e-.33)/.33):mixHex('#f0dfbd','#fbf8f1',(e-.66)/.34);
   c.fillStyle=tint;c.fillRect(x0,y0,cw+.5,ch+.5);if(selected){c.fillStyle=rgba(tile.color,a.mapInk*1.3);c.fillRect(x0,y0,cw,ch);}
   // Card tooth, so plateaus are not flat fills.
   c.fillStyle='rgba(90,80,60,.05)';for(let k=0;k<5;k++)c.fillRect(x0,y0+ch*(k+.5)/5+((x*7+y*3+k)%3),cw,.6);
   // Shadows cast onto this tile by higher neighbours to the west and north.
   if(west>d){const h=(west-d)/20,sw=cw*Math.min(.7,.1+h*.75),g=c.createLinearGradient(x0,0,x0+sw,0);g.addColorStop(0,`rgba(52,48,38,${Math.min(.5,.16+h*.5)})`);g.addColorStop(1,'rgba(52,48,38,0)');c.fillStyle=g;c.fillRect(x0,y0,sw,ch);}
   if(north>d){const h=(north-d)/20,sh=ch*Math.min(.7,.1+h*.75),g=c.createLinearGradient(0,y0,0,y0+sh);g.addColorStop(0,`rgba(52,48,38,${Math.min(.5,.16+h*.5)})`);g.addColorStop(1,'rgba(52,48,38,0)');c.fillStyle=g;c.fillRect(x0,y0,cw,sh);}
   // Lit upper edges and the visible cut edge of the card on the far sides.
   if(d>west){c.fillStyle='rgba(255,255,255,.85)';c.fillRect(x0,y0,1.2,ch);}if(d>north){c.fillStyle='rgba(255,255,255,.85)';c.fillRect(x0,y0,cw,1.2);}
   if(d>east){const t=Math.max(1.2,Math.min(5,(d-east)/20*size*.22));c.fillStyle='rgba(120,104,74,.55)';c.fillRect(x0+cw-t,y0,t,ch);}if(d>south){const t=Math.max(1.2,Math.min(5,(d-south)/20*size*.22));c.fillStyle='rgba(120,104,74,.55)';c.fillRect(x0,y0+ch-t,cw,t);}
   if(!selected){
    c.fillStyle=rgba(tile.color,.92);
    c.fillRect(x0+cw*.39,y0+ch*.15,cw*.22,clamp(size*.05,1,4));
    if(size>=26)txt(c,api.noteName(api.quantize(d)),p.x,p.y+3,'#505548',clamp(size*.18,8,14),'center');
    if(size>43)txt(c,String(100+d*20),p.x,p.y+ch*.33,'#818171',clamp(size*.12,7,9),'center');
   }
  }
  // Neatline, coordinate ticks, north arrow and scale bar.
  c.strokeStyle='rgba(70,72,60,.75)';c.lineWidth=1.4;c.strokeRect(m.x+3,m.y+3,m.w-6,m.h-6);c.lineWidth=.6;c.strokeRect(m.x+7,m.y+7,m.w-14,m.h-14);
  for(let x=Math.floor(view.x-m.w/size);x<=Math.ceil(view.x+m.w/size);x++){const px=m.x+m.w*.5+(x-view.x)*size;if(px<m.x+12||px>m.x+m.w-12)continue;c.fillStyle='rgba(70,72,60,.75)';c.fillRect(px-.4,m.y+3,.8,x%5?4:7);c.fillRect(px-.4,m.y+m.h-3-(x%5?4:7),.8,x%5?4:7);}
  if(m.w>440&&m.h>310){const nx=m.x+26,ny=m.y+m.h-40;c.fillStyle='rgba(247,244,236,.86)';c.fillRect(m.x+10,m.y+m.h-64,112,54);c.strokeStyle='rgba(70,72,60,.6)';c.lineWidth=.6;c.strokeRect(m.x+10.5,m.y+m.h-63.5,111,53);c.fillStyle='#4a4d40';c.beginPath();c.moveTo(nx,ny-16);c.lineTo(nx+6,ny+6);c.lineTo(nx,ny+1);c.fill();c.fillStyle='#b9b6a4';c.beginPath();c.moveTo(nx,ny-16);c.lineTo(nx-6,ny+6);c.lineTo(nx,ny+1);c.fill();txt(c,'N',nx,ny+16,'#4a4d40',7,'center');
   const bar=Math.min(64,size),bx=m.x+46,by=m.y+m.h-34;for(let k=0;k<4;k++){c.fillStyle=k%2?'#f7f4ec':'#4a4d40';c.fillRect(bx+k*bar/4,by,bar/4,4);}c.strokeStyle='#4a4d40';c.strokeRect(bx+.5,by+.5,bar-1,3);txt(c,'1 TILE · 1 DEGREE',bx,by+16,'#4a4d40',7);txt(c,'RELIEF = PITCH',bx,by-7,'#4a4d40',7);}c.restore();txt(c,'GEOSYNTH',r.x+9,r.y+19,'#626b61',10);txt(c,mode==='select'?'◉ SELECT   /   PAN':'SELECT   /   ◉ PAN',r.x+r.w*.4,r.y+19,'#757769',9);txt(c,'−   +',r.x+r.w-9,r.y+19,'#747a6b',14,'right');
  for(const bar of bars()){
   const env=bar.kind==='envelope',compact=bar.h<45;
   txt(c,env?'Envelope':'Timbre',bar.x,bar.y+(compact?9:12),'#62645d',compact?9:11);
   const yy=bar.y+(compact?13:21),hh=compact?5:Math.max(8,bar.h*.24);
   for(let i=0;i<4;i++){
    const {x,w,key,name,fraction}=barTrack(bar,i),value=api.state.sound[key];
    c.fillStyle='#d8dbd1';c.fillRect(x,yy,w,hh);
    c.fillStyle=COLORS[i+(env?0:2)];c.fillRect(x,yy,w*fraction(value),hh);
    const display=env&&i!==2?(value*1000).toFixed(0)+'ms':key==='cutoff'?(value/1000).toFixed(1)+'k':value.toFixed(2);
    txt(c,`${name} ${display}`,x,yy+hh+(compact?8:12),'#56594f',Math.max(7,Math.min(9,bar.w/57)));
   }
  }
 }
 function drawTable(now,focus,next){const r=layout().right,a=app(),table=tableRect(),seq=seqRect();c.fillStyle='#080c09';c.fillRect(r.x,r.y,r.w,r.h);if(renderer){if(glW!==surface.width||glH!==surface.height){renderer.setSize(surface.width,surface.height,false);glW=surface.width;glH=surface.height;}setupTable();renderer.setScissorTest(false);renderer.clear();renderer.setScissorTest(true);renderer.setViewport(table.x,surface.height-table.y-table.h,table.w,table.h);renderer.setScissor(table.x,surface.height-table.y-table.h,table.w,table.h);renderer.render(scene,camera);}else{
   c.save();c.beginPath();c.rect(table.x,table.y,table.w,table.h);c.clip();
   const rows=Math.round(a.tableLines);
   for(let j=0;j<rows;j++){
    const p=j/(rows-1),coef=wavetableCoefficients(p,api.state.sound.tableWarp);
    c.beginPath();
    for(let i=0;i<96;i++){
     const u=i/95,pt=projectWave(table,u,p,geoSample(coef,u*TAU)*a.tableRelief);
     i?c.lineTo(pt.x,pt.y):c.moveTo(pt.x,pt.y);
    }
    c.strokeStyle=rgba('#d5d66b',a.wireOpacity);c.lineWidth=.7;c.stroke();
   }
   c.restore();
  }
  const s=api.state.sound,paint=focus?.paint,coef=spectrum(paint),color=paint?.color||'#d5d66b';
  const wavetable=s.waveform==='wavetable',small=r.w<450;
 c.strokeStyle='#b8ad39';c.lineWidth=1;c.strokeRect(r.x+.5,r.y+.5,r.w-1,r.h-1);c.fillStyle='#b9af3e';c.fillRect(r.x,r.y,r.w,19);txt(c,wavetable?'WAVETABLE / FOURIER':s.waveform.toUpperCase()+' / FIXED',r.x+8,r.y+13,'#232b1f',Math.max(8,Math.min(10,r.w/38)));const sx=r.x+7,sw=r.w*.155;txt(c,'TABLE',sx,r.y+39,'#d0c86a',10);txt(c,`${Math.round(api.state.sound.tablePosition*256).toString().padStart(3,'0')}`,sx,r.y+66,'#e1e2a2',Math.min(24,sw*.33));txt(c,'FRAME / 256',sx,r.y+80,'#999959',8);const stops=tableStops();for(const stop of stops){const i=stop.index,weight=i<5?Math.max(0,1-Math.abs(api.state.sound.tablePosition*4-i)):api.state.sound.tableWarp;c.fillStyle=i===5?'#4a522a':'#1b2419';c.fillRect(stop.x,stop.y,stop.w,stop.h);c.fillStyle=i===5?'#b5c36b':'#616434';c.fillRect(stop.x,stop.y,stop.w*weight,stop.h);txt(c,i<5?(sw<54?['SIN','TRI','SAW','PUL','FRM']:['SINE','TRI','SAW','PULSE','FORMANT'])[i]:'WARP',stop.x+4,stop.y+stop.h*.67,i<5&&weight>.01?'#f4edb0':'#adb685',Math.max(8,Math.min(10,stop.w/9)));if(stop.w>74)txt(c,i<5?Math.round(weight*100)+'%':weight.toFixed(2),stop.x+stop.w-3,stop.y+stop.h*.67,'#c6ce93',8,'right');}
  const profileY=stops.at(-1).y+stops.at(-1).h+20,profileH=Math.min(58,r.y+r.h*.66-profileY);
  if(profileH>12){
   txt(c,'HARMONICS',sx,profileY-6,'#aeb581',8);
   for(let i=1;i<=16;i++){
    const magnitude=Math.hypot(coef.real[i],coef.imag[i]);
    c.fillStyle=color;
    c.fillRect(sx+(i-1)*sw/16,profileY+profileH,Math.max(1,sw/16-1),-Math.sqrt(magnitude)*profileH);
   }
  }
  const flight=next?`${api.noteName(api.quantize(next.tile.degree))}  IN FLIGHT  ${(next.arrival-now).toFixed(2)}s`:`${s.travelBeats} BEATS  /  ${(s.travelBeats*60/api.state.bpm).toFixed(2)}s`;
  if(r.w>232)txt(c,flight,r.x+r.w-8,r.y+13,'#1c251b',small?9:11,'right');
  if(next){
   const v=clamp((now-next.born)/(next.arrival-next.born));
   c.fillStyle=next.paint.color;c.fillRect(r.x,r.y+19,r.w*v,3);
  }
  txt(c,small?'WARP →   FRAME ↑':'X / WARP →     Y / FRAME ↑',table.x+4,table.y+13,'#b3bf7e',small?8:9);
  const tag=focus?.played?'RX':next?'SEND':'FRAME';
  const voice=focus?api.noteName(api.quantize(focus.tile.degree))+'  ':'';
  const name=wavetable?(paint?.name||'BASE'):s.waveform.toUpperCase();
  txt(c,tag+'  '+voice+name,r.x+r.w-10,table.y+13,color,small?9:12,'right');
  for(let i=0;i<16;i++){
   const item=sequence[i],tile=tiles[item.tile%tiles.length],x=seq.x+i*seq.w/16,w=seq.w/16-4;
   const count=Math.max(1,Math.floor((.18+tile.degree/26)*seq.h/5));
   const current=i===stepIndex&&api.state.playing;
   c.fillStyle=!item.active?'#33444f':current?'#e4f2ff':'#729bd4';
   for(let j=0;j<count;j++)c.fillRect(x,seq.y+seq.h-j*5-3,w,3);
   if(item.active){
    c.fillStyle=item.mix?geoPigment(tile,item.mix).color:tile.color;
    c.fillRect(x,seq.y+seq.h-count*5-4,w,4);
   }
   txt(c,String(i+1).padStart(2,'0'),x+w/2,seq.y+seq.h+9,current?'#e4f2ff':'#93aecf',small?7:8,'center');
  }
  txt(c,'16 STEP / TILE ROUTE',seq.x,seq.y-5,'#b1bf9b',9);
  const ly=r.y+r.h*.88+3,lh=r.h*.105-3;
  c.fillStyle='#b9ae3f';c.fillRect(r.x+4,ly,r.w-8,lh);
  if(!log.length){
   txt(c,'TAP A TILE  /  HEAR IT LAND',r.x+12,ly+14,'#1b2419',small?10:11);
   if(lh>30)txt(c,'SLIDE WITHIN A TILE TO MIX COLOURS',r.x+12,ly+29,'#31391f',small?9:10);
  }else{
   log.forEach((entry,i)=>{
    const y=ly+14+i*14;
    if(y>ly+lh-3)return;
    c.fillStyle='#26291a';c.fillRect(r.x+11,y-9,10,10);
    c.fillStyle=entry.paint.color;c.fillRect(r.x+12,y-8,8,8);
    const hz=(440*2**((entry.midi-69)/12)).toFixed(1);
    txt(c,`${entry.time.toFixed(2)}s   ${api.noteName(entry.midi)}  ${hz} Hz   ${wavetable?entry.paint.name:s.waveform.toUpperCase()}`,r.x+28,y,'#1e2614',small?9:10);
   });
  }
 }
 function spectrum(paint){
  const s=api.state.sound;
  if(s.waveform!=='wavetable')return wavetableCoefficients(({sine:0,triangle:.25,sawtooth:.5,square:.75})[s.waveform],0);
  return (paint?.tableCoefficients||wavetableCoefficients)(s.tablePosition,s.tableWarp);
 }
 function wavePoint(tr,coef,u,relief){
  return projectWave(tr,u,api.state.sound.tablePosition,geoSample(coef,u*TAU)*relief);
 }
 function drawSlice(tr,b,preview,now,relief){
  const coef=spectrum(b?.paint),color=b?.paint.color||'#f6f697',u=api.state.sound.tableWarp;
  const point=wavePoint(tr,coef,u,relief);
  targets.push({...point,id:b?.id});
  pen.save();pen.beginPath();pen.rect(tr.x,tr.y+16,tr.w,tr.h-22);pen.clip();
  pen.beginPath();
  for(let i=0;i<=192;i++){
   const v=wavePoint(tr,coef,i/192,relief);
   i?pen.lineTo(v.x,v.y):pen.moveTo(v.x,v.y);
  }
  if(preview)pen.setLineDash([6,4]);
  pen.lineJoin='round';pen.strokeStyle='#090d0bc9';pen.lineWidth=preview?3.5:5;pen.stroke();
  pen.lineWidth=preview?1.8:b?2.8:1.4;
  pen.strokeStyle=color;pen.stroke();pen.setLineDash([]);
  const age=b?.played?now-b.arrival:Infinity;
  if(age<.65&&!api.reducedMotion){
   pen.beginPath();pen.arc(point.x,point.y,10+age*55,0,TAU);
   pen.lineWidth=2;pen.strokeStyle=rgba(color,1-age/.65);pen.stroke();
  }
  pen.beginPath();pen.arc(point.x,point.y,preview?9:6,0,TAU);
  pen.lineWidth=1.5;pen.strokeStyle=color;pen.stroke();
  pen.beginPath();pen.arc(point.x,point.y,3.2,0,TAU);
  pen.fillStyle='#fcfff2';pen.fill();pen.restore();
 }
 function stamp({tile,paint,held},size){
  const {color,mix}=paint;
  const p=mapPoint(tile),w=size-3,h=size*.83-3;
  pen.save();pen.translate(p.x-w/2,p.y-h/2);
  pen.strokeStyle='#2f322a';pen.lineWidth=3.5;pen.strokeRect(0,2,w,h);
  pen.strokeStyle=color;pen.lineWidth=3;pen.strokeRect(0,-1,w,h);
  pen.beginPath();pen.moveTo(0,h-1);pen.lineTo(0,-1);pen.lineTo(w,-1);
  pen.strokeStyle='#fffcec';pen.lineWidth=1.2;pen.stroke();
  if(held&&size>36){
   const gradient=pen.createLinearGradient(0,0,w,0);
   gradient.addColorStop(0,geoTile(tile.x-1,tile.y).color);
   gradient.addColorStop(.5,tile.color);gradient.addColorStop(1,geoTile(tile.x+1,tile.y).color);
   pen.fillStyle='#25291c';pen.fillRect(0,h-6,w,7);
   pen.fillStyle=gradient;pen.fillRect(1,h-5,w-2,5);
   pen.fillStyle='#fffef5';pen.fillRect((w-2)*(.5+mix),h-7,2,9);
  }
  pen.restore();
 }
 function drawRoute(from,to,bend,progress,color){
  const point=t=>{
   const v=t*t*(3-2*t);
   return {x:from.x+(to.x-from.x)*v,y:from.y+(to.y-from.y)*v-bend*Math.sin(v*Math.PI)};
  };
  const p=point(progress);
  pen.save();
  pen.beginPath();pen.moveTo(from.x,from.y);
  for(let i=1;i<=36;i++){const v=point(i/36);pen.lineTo(v.x,v.y);}
  pen.setLineDash([3,5]);pen.lineWidth=2.6;pen.strokeStyle='#191d1d88';pen.stroke();
  pen.lineWidth=1.3;pen.strokeStyle=color;pen.stroke();
  pen.setLineDash([]);
  if(!api.reducedMotion){
   pen.beginPath();pen.arc(p.x,p.y,4,0,TAU);pen.fillStyle=color;pen.fill();
   pen.strokeStyle='#fcfff2';pen.lineWidth=1.4;pen.stroke();
  }
  pen.restore();
  return p;
 }
 function drawTransfers(t,now,focus,next,active){
  const l=layout(),mr=mapRect(),tr=tableRect(),a=app(),size=a.tileSize*view.zoom,motionTime=api.reducedMotion?0:t,transfers=[];
  pen.save();pen.beginPath();pen.rect(mr.x,mr.y,mr.w,mr.h);pen.clip();
  if(focus?.played)stamp(focus,size);
  if(next)stamp(next,size);
  pen.restore();
  const points=tiles.map((tile,i)=>{const p=mapPoint(tile);return{...p,tile,r:size*(.33+.065*Math.sin(i*2.7+motionTime*.3)**2)*a.blobScale,color:tile.color,seed:i};}).filter(p=>p.x+p.r>mr.x&&p.x-p.r<mr.x+mr.w&&p.y+p.r>mr.y&&p.y-p.r<mr.y+mr.h);
  pen.save();pen.beginPath();pen.rect(mr.x,mr.y,mr.w,mr.h);pen.clip();
  for(const point of points){
   if(size<25)continue;
   const label=api.noteName(api.quantize(point.tile.degree)),font=clamp(size*.19,9,15);
   pen.font=`${font}px ui-monospace,SFMono-Regular,Menlo,monospace`;
   pen.textAlign='center';pen.lineWidth=3;pen.strokeStyle='#24232b99';
   pen.strokeText(label,point.x,point.y+font*.32);
   txt(pen,label,point.x,point.y+font*.32,'#fffef1',font,'center');
  }
  pen.restore();
  for(const b of active){
   if(b.played||api.reducedMotion&&b!==next)continue;
   const progress=clamp((now-b.born)/(b.arrival-b.born)),from=mapPoint(b.tile);
   const target=wavePoint(tr,spectrum(b.paint),api.state.sound.tableWarp,a.tableRelief);
   const bend=Math.min(52,l.left.h*.12)*Math.sin(b.tile.degree*.5);
   const ease=progress*progress*(3-2*progress);
   const p=b===next?drawRoute(from,target,bend,progress,b.paint.color):
    {x:from.x+(target.x-from.x)*ease,y:from.y+(target.y-from.y)*ease-bend*Math.sin(ease*Math.PI)};
   if(api.reducedMotion)continue;
   const r=(23+Math.sin(b.tile.degree)*4)*a.blobScale*(1-.52*progress);
   const transfer={...p,r,color:b.paint.color,seed:b.tile.degree};points.push(transfer);transfers.push(transfer);
  }
  targets.length=0;
  if(focus!==next||!next)drawSlice(tr,focus,false,now,a.tableRelief);
  if(next)drawSlice(tr,next,true,now,a.tableRelief);
  if(renderer){volumeCamera.left=-surface.width/2;volumeCamera.right=surface.width/2;volumeCamera.top=surface.height/2;volumeCamera.bottom=-surface.height/2;volumeCamera.updateProjectionMatrix();const settings={motion:api.reducedMotion?0:a.blobMotion,opacity:a.blobOpacity,roughness:.73-a.blobGloss*.56};// Local merging plus smooth isolated bodies keeps small silhouettes round at a bounded phone budget.
  const mapPoints=points.filter(p=>l.wide?p.x-p.r<mr.x+mr.w:p.y-p.r<mr.y+mr.h),merged=[],isolated=[];for(const point of mapPoints){const neighbour=mapPoints.some(other=>other!==point&&Math.hypot(point.x-other.x,point.y-other.y)<(point.r+other.r)*1.38);(neighbour?merged:isolated).push(point);}volume.update(merged,surface.width,surface.height,t,settings);sourceSpheres.count=isolated.length;sourceSpheres.material.opacity=a.blobOpacity;sourceSpheres.material.roughness=settings.roughness;for(let i=0;i<isolated.length;i++){const p=isolated[i],radius=p.r*(1+Math.sin(motionTime*.47+p.seed*2.19)*.065*settings.motion);sphereDummy.position.set(p.x-surface.width/2,surface.height/2-p.y,0);sphereDummy.scale.setScalar(radius);sphereDummy.updateMatrix();sourceSpheres.setMatrixAt(i,sphereDummy.matrix);sourceSpheres.setColorAt(i,sphereColor.set(p.color));}sourceSpheres.instanceMatrix.needsUpdate=true;if(sourceSpheres.instanceColor)sourceSpheres.instanceColor.needsUpdate=true;transitVolume.update(transfers,surface.width,surface.height,t,settings);renderer.setViewport(0,0,surface.width,surface.height);renderer.clearDepth();
  // Only the dotted path and its small progress point cross the controls and gap.
  for(const rect of [mr,tr]){renderer.setScissor(rect.x,surface.height-rect.y-rect.h,rect.w,rect.h);volume.mesh.visible=rect===mr&&merged.length>0;sourceSpheres.visible=rect===mr;transitVolume.mesh.visible=rect!==mr&&transfers.length>0;transitVolume.mesh.material=wireMaterial;wireMaterial.opacity=.4+a.wireOpacity*.45;renderer.render(volumeScene,volumeCamera);}volume.mesh.visible=true;transitVolume.mesh.material=transitVolume.material;renderer.setScissorTest(false);}else{c.save();c.beginPath();c.rect(mr.x,mr.y,mr.w,mr.h);c.rect(tr.x,tr.y,tr.w,tr.h);c.clip();drawMerged(points,motionTime);c.restore();}
  const touch=[...contacts.values()].find(q=>q.type==='target');
  if(touch){
   const {x,y}=targets.find(point=>point.id===touch.grab?.id)||targets.at(-1);
   c.strokeStyle='#eaf3b9aa';c.setLineDash([3,5]);c.beginPath();
   c.moveTo(x,tr.y);c.lineTo(x,tr.y+tr.h);c.moveTo(tr.x,y);c.lineTo(tr.x+tr.w,y);
   c.stroke();c.setLineDash([]);
  }
 }

 function frame(t){
  surface.resize();ink.resize();
  const {time:now,voices}=api.audio.snapshot();
  service(now);
  stepIndex=stepClock.findLast(q=>q.when<=now)?.step??stepIndex;
  const active=blobs.filter(b=>!b.cancelled&&b.born<=now);
  const next=active.find(b=>!b.played&&b.origin==='manual')||active.find(b=>!b.played);
  const sounding=new Set(voices?.map(v=>v.id));
  const landed=b=>b.played&&(sounding.has(b.id)||now-b.arrival<.16);
  const held=active.findLast(b=>b.held&&landed(b));
  const latest=active.findLast(landed);
  const focus=held||latest||next;
  c.clearRect(0,0,surface.width,surface.height);pen.clearRect(0,0,surface.width,surface.height);
  drawMap(api.reducedMotion?0:t);drawTable(now,focus,next);drawTransfers(t,now,focus,next,active);
 }
 function cancel(){gestureEpoch++;for(const q of contacts.values())if(q.type==='select')release(q,true);for(const id of latched.keys())(api.noteCancel||api.noteOff)(id);contacts.clear();blobs=[];latched.clear();pinch=null;}
 return{frame,keyboardOptions,onStep(step,when){stepClock.push({step,when});stepClock=stepClock.slice(-32);const item=sequence[step%16];if(item.active&&tiles.length)emit(tiles[item.tile%tiles.length],when,'sequence',null,item.mix,step);},setPlaying(playing){if(!playing){blobs=blobs.filter(b=>b.origin!=='sequence');stepClock=[];}},update:tune,cancel,getData(){return{version:3,tiles:tiles.map(t=>({x:t.x,y:t.y})),sequence:sequence.map(p=>({...p})),view:{...view},mode,yaw,pitch,zoom,editStep};},setData(data){const importedSequence=Array.isArray(data?.sequence)&&data.sequence.length===16?data.sequence:null;let remap=null,importLength=0;if(Array.isArray(data?.tiles)&&data.tiles.length){importLength=data.tiles.length;const imported=data.tiles.map((t,index)=>Number.isFinite(t?.x)&&Number.isFinite(t?.y)?{index,tile:geoTile(clamp(t.x,-60,60),clamp(t.y,-60,60))}:null).filter(Boolean),referenced=new Set((importedSequence||sequence).map(s=>Math.round(clamp(s.tile,0,importLength-1)))),chosen=imported.filter(t=>referenced.has(t.index));for(const t of imported)if(chosen.length<32&&!referenced.has(t.index))chosen.push(t);chosen.sort((a,b)=>a.index-b.index);remap=new Map(chosen.map((t,index)=>[t.index,index]));tiles=chosen.map(t=>t.tile);if(!tiles.length)tiles=initialTiles.map(t=>({...t}));}if(importedSequence||remap)sequence=(importedSequence||sequence).map(s=>({tile:remap?(remap.get(Math.round(clamp(s.tile,0,importLength-1)))??0):Math.round(clamp(s.tile,0,tiles.length-1)),active:s.active!==false,...(Number.isFinite(s.mix)&&mixStep(s.mix)?{mix:mixStep(s.mix)}:{})}));if(data?.view){view={x:clamp(data.view.x,-60,60),y:clamp(data.view.y,-60,60),zoom:clamp(data.view.zoom,.55,2.8)};}if(Number.isFinite(data?.editStep))editStep=Math.round(clamp(data.editStep,0,15));if(data?.mode==='pan'||data?.mode==='select')mode=data.mode;if(Number.isFinite(data?.yaw))yaw=data.yaw;if(Number.isFinite(data?.pitch))pitch=data.pitch;if(Number.isFinite(data?.zoom))zoom=clamp(data.zoom,.65,1.8);},destroy(){disposed=true;cancel();clearInterval(timer);unbind();surface.canvas.removeEventListener?.('wheel',wheel);if(renderer){scene.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});volume?.dispose();transitVolume?.dispose();sourceSpheres.geometry.dispose();sourceSpheres.material.dispose();wireMaterial?.dispose();renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove();}ink.destroy();surface.destroy();}};
}
