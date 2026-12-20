import {splitLayout} from '../instrument-layout.js';
import * as THREE from '../vendor/three.module.min.js';
import {TAU,clamp,lerp,createSurface,bindPointers,label,line,rgba} from './kit.js';

const range=(key,label,min,max,step,section,description,unit='')=>({key,label,min,max,step,section,description,unit});
export const definition={
  id:'structure',name:'Structural Score',batch:3,
  theme:{bg:'#080b1b',fg:'#e3e8fa',accent:'#b295ed',muted:'#919bb7'},
  defaultSound:{waveform:'triangle',attack:.005,decay:.16,sustain:.18,release:1.38,cutoff:6400,resonance:1.4,ratio:3,index:1.5,detune:2,echo:.13,delayTime:.32,feedback:.21},
  defaultAppearance:{paper:'#eeece4',ink:'#494751',loopColour:'#9573d5',signalColour:'#b3f09e',lobes:7,lobeDepth:.22,tubeWidth:.15,structureDepth:1,lineWeight:.8,historyDepth:.75,historyGain:1.15,asciiDensity:.65,rotation:.035,fieldGlow:.45,panelRotation:.1,foilStrength:.72,discTilt:.55},
  soundControls:[
    {key:'waveform',label:'String waveform',kind:'select',options:[['triangle','Triangle'],['sine','Sine'],['sawtooth','Saw'],['square','Square']],section:'Voice',description:'Oscillator used by score nodes and the spectral loop.'},
    range('cutoff','Low-pass cutoff',120,14000,20,'Voice','Brightness of every plucked score event.','Hz'),
    range('resonance','Filter resonance',.1,10,.1,'Voice','Emphasis around the cutoff frequency.','Q'),
    range('ratio','Modulator ratio',.5,8,.25,'Voice','Frequency relationship shaping each note.','×'),
    range('index','Modulation index',0,7,.05,'Voice','Harmonic detail of the score voice and loop surface.'),
    range('attack','Attack',.005,1,.005,'Envelope','Rise time of each touched or sequenced node.','s'),
    range('release','Release',.08,4,.02,'Envelope','Decay tail after a score node is released.','s'),
  ],
  appearanceControls:[
    {key:'paper',label:'Score paper',kind:'color',section:'Score',description:'Background of the truss and editable pitch matrix.'},
    {key:'ink',label:'Structure ink',kind:'color',section:'Score',description:'Truss edges, note rails and printed values.'},
    range('structureDepth','Truss depth',.3,1.7,.05,'Score','Extrusion of the printed structural cells.'),
    range('foilStrength','Disc diffraction',0,1,.01,'Filter disc','Strength of the angle-dependent spectrum reflected by the metallic filter disc.'),
    range('discTilt','Disc tilt',0,.75,.01,'Filter disc','Maximum tilt toward the filter touch; the touch mapping follows the projected disc.','rad'),
    range('lineWeight','Line weight',.4,1.5,.05,'Score','Stroke width of the structural drawing and score matrix.','px'),
    {key:'loopColour',label:'Loop material',kind:'color',section:'Spectral loop',description:'Surface colour of the continuous three-dimensional loop.'},
    range('lobes','Loop lobes',3,12,1,'Spectral loop','Number of broad folds around the continuous loop.'),
    range('lobeDepth','Fold depth',0,.55,.01,'Spectral loop','Radial depth of the loop folds.'),
    range('tubeWidth','Tube thickness',.08,.26,.01,'Spectral loop','Thickness of the continuous tubular surface.'),
    range('rotation','Ambient rotation',0,.12,.005,'Spectral loop','Slow rotation of the loop; direct orbit gestures remain independent.','rad/s'),
    range('panelRotation','Projection rotation',0,.5,.01,'Spectral loop','Angular speed of the rotating blue projection panels.','rad/s'),
    range('fieldGlow','Field glow',0,1,.05,'Spectral loop','Blue atmosphere behind the loop; scales with output level.'),
    {key:'signalColour',label:'Contact colour',kind:'color',section:'Connections',description:'Touch reticles and the connection from the selected score node.'},
    range('historyDepth','Spectrum history',.2,1,.05,'Analysis','Number of recent measured spectral slices shown above the loop.'),
    range('historyGain','Spectrum height',.3,2,.05,'Analysis','Vertical scale of measured frequency bins.'),
    range('asciiDensity','ASCII density',.25,1,.05,'Analysis','Sampling density of the live waveform text below the loop.'),
  ]
};

// Sixteen editable blocks in two bars. Each stroke starts on a sixteenth,
// with its remaining strings timed relative to that same audio-clock tick.
const original=[7,4,2,0,3,5,7,4,6,4,2,0,0,4,7,1];
const strokes=new Map([
  // tick, first block, offsets in sixteenths, pluck point, strength
  [0, [0, [0,.28,.69], .81,.92]], [3, [3,[0], .44,1]],
  [7, [4, [0,.38,.61], .32,.67]], [12,[7,[0], .7,.59]],
  [16,[8, [0,.20,.48], .19,.82]], [19,[11,[0], .54,.96]],
  [24,[12,[0,.43,1.13],.62,.88]], [29,[15,[0], .85,.46]]
]);
const nodeCount=16,U=128,V=24,MIN_DEGREE=-7,MAX_DEGREE=21,MIN_PICK_GAP=.012;
const ribU=row=>((2.25-row+8)%8)/8;
const hz=m=>440*Math.pow(2,(m-69)/12);
const random=i=>{const n=Math.sin(i*127.1+311.7)*43758.5453;return n-Math.floor(n);};

// Fourier coefficients of a triangular string displacement with its apex
// under the pick. At the centre this is the familiar triangle oscillator.
const stringTables=new Map();
function stringTable(position){
  const slot=Math.round(clamp(position,.05,.95)*48);
  if(!stringTables.has(slot)){
    const p=slot/48,real=new Float32Array(49),imag=new Float32Array(49);
    for(let n=1;n<imag.length;n++)imag[n]=2*Math.sin(n*Math.PI*p)/(Math.PI**2*p*(1-p)*n*n);
    stringTables.set(slot,{key:'structure/string/'+slot,real,imag});
  }
  return stringTables.get(slot);
}

// Both bridges favour upper partials. A stroke in the middle lets the
// fundamental carry, with a slower attack and a longer, rounder release.
function stringSound(sound,position,row,velocity){
  const edge=Math.pow(Math.abs(2*position-1),1.35),bass=row/7;
  const triangle=sound.waveform==='triangle';
  return {...sound,...(triangle?{waveform:'wavetable',tablePosition:position,tableCoefficients:stringTable}:{}),
    velocity,gain:.205+bass*.04,pan:(position-.5)*.62+(3.5-row)*.037,
    attack:sound.attack*lerp(2.25,.55,edge),decay:sound.decay*lerp(1.28,.68,edge),
    release:sound.release*lerp(1.12,.55,edge)*(.88+bass*.24),
    cutoff:sound.cutoff*lerp(.22,1,edge),index:sound.index*lerp(.22,triangle?1.35:2.85,edge)*(.7+.42*velocity)};
}

export function mount(host,api){
  const surface=createSurface(host,{label:'Structural score. Strum up or down across the strings. Pluck the soft centre or the bright ends. Drag sequence cubes vertically to edit notes. Move a waveform block along the crossing rail to change modulation ratio. Tilt the metallic disc for cutoff and resonance. Play the purple loop, orbit and zoom in its empty space.'});
  const {canvas,ctx:c}=surface;canvas.style.position='absolute';canvas.style.inset='0';canvas.style.zIndex='2';
  let discPose={x:0,y:0},discTouch=null;const foilCanvas=document.createElement('canvas');let foilReady=false;
  let pattern=original.slice(),selected=0,cameraView={yaw:.08,pitch:.24,zoom:1.15},rotationPhase=0;
  let currentTime=0,frameCount=0,gestureSerial=0,history=[],stepEvents=[],sequencePhase=0,wavePositions={sine:.18,triangle:.39,sawtooth:.64,square:.85},lastMidi=api.quantize(0),sizeKey='';
  let strummed=true,bar=0,playingIndex=0,strumStatus='';
  const strings=Array(8).fill(null);
  let contacts=new Map(),anchors=new Map(),nav=new Map(),pinch=null,levels=new Float32Array(nodeCount),webgl=null;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const vec=new THREE.Vector3(),raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2(),plane=new THREE.Plane(new THREE.Vector3(0,0,1),0);
  function layout(){const {left,right}=splitLayout(surface.width,surface.height,api.state.appearance,{pad:0,gap:12,stackPortrait:true,portraitRatio:.83});return {left,right,loop:{x:right.x+right.w*.005,y:right.y+right.h*.225,w:right.w*.77,h:right.h*.59}};}
  function soundPatch(patch){if(api.setSound)api.setSound(patch);else{Object.assign(api.state.sound,patch);api.audio.configure(api.state.sound);}}
  function timbreCircle(){const r=layout().left;return{cx:r.x+r.w*.225,cy:r.y+r.h*.77,rad:Math.min(r.w*.18,r.h*.18)};}
  function stringsRect(){const r=layout().left;return{x:r.x+r.w*.47,y:r.y+r.h*.59,w:r.w*.48,h:r.h*.345};}
  function synthesisPath(){const r=layout().left;return{a:{x:r.x+r.w*.08,y:r.y+r.h*.43},b:{x:r.x+r.w*.91,y:r.y+r.h*.12}};}
  function waveNodes(){const {a,b}=synthesisPath();return ['sine','triangle','sawtooth','square'].map(waveform=>{const fraction=waveform===api.state.sound.waveform?clamp((api.state.sound.ratio-.25)/7.75):wavePositions[waveform];return{waveform,fraction,x:lerp(a.x,b.x,fraction),y:lerp(a.y,b.y,fraction)};});}
  function cutoffRect(){const r=layout().right;return{x:r.x+r.w*.79,y:r.y+r.h*.265,w:r.w*.18,h:r.h*.50,cx:r.x+r.w*.88,cy:r.y+r.h*.365,rad:Math.min(r.w*.075,r.h*.065)};}
  function makeWebGL(){
    try{
      const renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,premultipliedAlpha:true,powerPreference:'high-performance'});
      renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));renderer.setClearColor(0,0);renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.03;
      const el=renderer.domElement;el.style.cssText='position:absolute;z-index:1;pointer-events:none;';el.setAttribute('aria-hidden','true');host.append(el);
      const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(40,1,.1,80),group=new THREE.Group();scene.add(group);
      scene.add(new THREE.AmbientLight('#c8c4ff',1.5));
      const key=new THREE.DirectionalLight('#e4dcff',3);key.position.set(-3,5,6);scene.add(key);
      const rim=new THREE.DirectionalLight('#506cff',2.7);rim.position.set(3,-2,-2);scene.add(rim);
      const fill=new THREE.PointLight('#bfa1ef',15,15,2);fill.position.set(0,-2,4);scene.add(fill);
      const geometry=new THREE.BufferGeometry(),positions=new Float32Array((U+1)*(V+1)*3),colors=new Float32Array(positions.length),uvs=new Float32Array((U+1)*(V+1)*2),indices=[];
      for(let i=0;i<=U;i++)for(let j=0;j<=V;j++){const n=i*(V+1)+j;uvs[n*2]=i/U;uvs[n*2+1]=j/V;if(i<U&&j<V){const a=n,b=n+V+1;indices.push(a,b,a+1,a+1,b,b+1);}}
      geometry.setIndex(indices);geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));geometry.setAttribute('uv',new THREE.BufferAttribute(uvs,2));geometry.boundingSphere=new THREE.Sphere(new THREE.Vector3(),3.2);
      const material=new THREE.MeshPhysicalMaterial({color:'#ffffff',vertexColors:true,roughness:.24,metalness:.13,clearcoat:1,clearcoatRoughness:.18,side:THREE.DoubleSide});
      const mesh=new THREE.Mesh(geometry,material);group.add(mesh);
      const fieldPositions=[],fieldSamples=[];
      for(let plane=0;plane<2;plane++){
        for(let row=0;row<17;row++)for(let col=0;col<32;col++)for(let end=0;end<2;end++)fieldSamples.push({plane,u:-1+(col+end)/32*2,v:-1+row/16*2});
        for(let col=0;col<23;col++)for(let row=0;row<24;row++)for(let end=0;end<2;end++)fieldSamples.push({plane,u:-1+col/22*2,v:-1+(row+end)/24*2});
      }
      for(const p of fieldSamples)fieldPositions.push(p.u*3.1,p.v*2.5,-1);
      const fieldGeometry=new THREE.BufferGeometry();fieldGeometry.setAttribute('position',new THREE.Float32BufferAttribute(fieldPositions,3));const fieldColors=[];for(const p of fieldSamples){const edge=clamp((1-Math.abs(p.u))*8)*clamp((1-Math.abs(p.v))*8),hole=clamp((Math.hypot(p.u*3.1,p.v*2.15)-.85)/.6),patch=.12+.88*Math.sqrt(clamp((Math.abs(p.u*p.v)-.02)/.2)),strength=edge*hole*patch;fieldColors.push(.08*strength,.2*strength,strength);}fieldGeometry.setAttribute('color',new THREE.Float32BufferAttribute(fieldColors,3));
      const field=new THREE.LineSegments(fieldGeometry,new THREE.LineBasicMaterial({color:'#ffffff',vertexColors:true,transparent:true,opacity:.48,blending:THREE.AdditiveBlending,depthWrite:false}));scene.add(field);field.rotation.z=.16;
      const guide=new THREE.Group();group.add(guide);
      for(let i=0;i<3;i++){
        const ring=new THREE.Mesh(new THREE.TorusGeometry(1.82+i*.047,.007+(i===1?.006:0),5,144),new THREE.MeshBasicMaterial({color:i===1?'#7299ff':'#416aff',transparent:true,opacity:i===1?.95:.74,depthWrite:false}));ring.position.z=-.08-i*.025;guide.add(ring);const halo=new THREE.Mesh(new THREE.TorusGeometry(1.82+i*.047,.029,5,144),new THREE.MeshBasicMaterial({color:'#2d55ff',transparent:true,opacity:.17,blending:THREE.AdditiveBlending,depthWrite:false}));halo.position.copy(ring.position);guide.add(halo);
      }
      const inner=new THREE.Mesh(new THREE.TorusGeometry(.86,.008,5,144),new THREE.MeshBasicMaterial({color:'#6c9cff',transparent:true,opacity:.9,depthWrite:false}));inner.position.z=.04;guide.add(inner);const innerHalo=new THREE.Mesh(new THREE.TorusGeometry(.86,.025,5,144),new THREE.MeshBasicMaterial({color:'#2b58ff',transparent:true,opacity:.2,blending:THREE.AdditiveBlending,depthWrite:false}));innerHalo.position.z=.04;guide.add(innerHalo);
      const orbit=new THREE.Line(new THREE.BufferGeometry().setFromPoints(Array.from({length:145},(_,i)=>new THREE.Vector3(Math.cos(i/144*TAU)*1.9,Math.sin(i/144*TAU)*1.9,0))),new THREE.LineBasicMaterial({color:'#618eff',transparent:true,opacity:.6,depthWrite:false}));orbit.rotation.set(.28,-.35,.15);guide.add(orbit);
      // A cached projected grid adds bounded cobalt radiance without scene-wide bloom.
      const sheetCanvas=document.createElement('canvas');sheetCanvas.width=512;sheetCanvas.height=512;const sc=sheetCanvas.getContext('2d');
      sc.strokeStyle='#476fff';sc.lineWidth=1.4;sc.shadowColor='#315bff';sc.shadowBlur=9;sc.beginPath();for(let j=0;j<=24;j++){const p=j/24*512;sc.moveTo(p,0);sc.lineTo(p,512);sc.moveTo(0,p);sc.lineTo(512,p);}sc.stroke();sc.shadowBlur=0;
      const maskCanvas=document.createElement('canvas');maskCanvas.width=512;maskCanvas.height=512;const mc=maskCanvas.getContext('2d');for(const xx of [104,408])for(const yy of [104,408]){const gradient=mc.createRadialGradient(xx,yy,10,xx,yy,158);gradient.addColorStop(0,'rgba(255,255,255,.9)');gradient.addColorStop(1,'rgba(255,255,255,0)');mc.fillStyle=gradient;mc.fillRect(0,0,512,512);}sc.globalCompositeOperation='destination-in';sc.drawImage(maskCanvas,0,0);
      const sheetTexture=new THREE.CanvasTexture(sheetCanvas);sheetTexture.colorSpace=THREE.SRGBColorSpace;
      const sheets=[];for(let i=0;i<6;i++){const sheet=new THREE.Mesh(new THREE.PlaneGeometry(2.4,1.35),new THREE.MeshBasicMaterial({map:sheetTexture,transparent:true,opacity:.6,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}));sheet.userData.angle=i/6*TAU;sheet.position.set(Math.cos(sheet.userData.angle)*1.8,Math.sin(sheet.userData.angle)*1.8,-1.2);sheet.rotation.set(.12,0,sheet.userData.angle);scene.add(sheet);sheets.push(sheet);}
      const contactGeometry=new THREE.BufferGeometry().setFromPoints(Array.from({length:65},()=>new THREE.Vector3()));
      const connection=new THREE.Line(contactGeometry,new THREE.LineBasicMaterial({color:'#b3f09e',transparent:true,opacity:.8,depthWrite:false}));scene.add(connection);connection.visible=false;
      const dot=new THREE.Mesh(new THREE.SphereGeometry(.055,12,8),new THREE.MeshBasicMaterial({color:'#b3f09e'}));scene.add(dot);dot.visible=false;
      const ribs=strings.map((_,row)=>{
        const band=new THREE.Mesh(new THREE.TorusGeometry(1,.052+row*.007,6,36),
          new THREE.MeshStandardMaterial({color:'#efc279',roughness:.28,metalness:.45}));
        band.rotation.set(Math.PI/2,0,TAU*ribU(row),'ZXY');
        const bead=new THREE.Mesh(new THREE.SphereGeometry(.068,12,8),new THREE.MeshBasicMaterial());
        group.add(band,bead);
        return {band,bead};
      });
      return {renderer,scene,camera,group,mesh,geometry,material,positions,colors,guide,field,fieldSamples,sheets,sheetTexture,connection,dot,ribs,el};
    }catch{return null;}
  }
  webgl=makeWebGL();
  function pointAt(u,v,t,appearance=api.state.appearance,out=new THREE.Vector3()){
    const a=u*TAU,b=v*TAU,lobes=Math.round(appearance.lobes??7),fold=appearance.lobeDepth??.22,width=appearance.tubeWidth??.15;
    const idx=Math.floor(((u%1)+1)%1*16),level=levels[idx]||0;
    const radial=1.28+fold*.3*Math.cos(a*lobes)+level*.07;
    const tube=width*1.65*(1+fold*1.5*(.5+.5*Math.cos(a*lobes)))*(1+level*.12),z=.06*Math.sin(a*3+t*.16)*(reduced.matches?0:1)+tube*Math.sin(b)*1.16;
    return out.set((radial+tube*Math.cos(b))*Math.cos(a),(radial+tube*Math.cos(b))*Math.sin(a),z);
  }
  function updateGeometry(t,v){
    if(!webgl)return;
    const {geometry,positions,colors,group}=webgl,base=new THREE.Color(v.loopColour),active=new THREE.Color(v.signalColour),col=new THREE.Color();
    for(let i=0;i<=U;i++){
      const slot=i/U*8-.25,nearest=Math.round(slot),hit=strings[(10-nearest)%8];
      const glow=(hit?.level||0)*Math.max(0,1-Math.abs(slot-nearest)*2.5);
      const level=levels[Math.min(15,Math.floor(i/U*16))];
      for(let j=0;j<=V;j++){
        const n=i*(V+1)+j,p=pointAt(i/U,j/V,t,v,vec);positions[n*3]=p.x;positions[n*3+1]=p.y;positions[n*3+2]=p.z;
        col.copy(base).lerp(active,Math.max(level*.32,glow*.86));col.multiplyScalar(.78+.17*Math.sin(j/V*TAU)+level*.14);colors[n*3]=col.r;colors[n*3+1]=col.g;colors[n*3+2]=col.b;
      }
    }
    // Fit each rib to the actual deformed cross-section, so orbit, folds,
    // tube thickness and pluck position all remain in the same local space.
    webgl.ribs.forEach(({band,bead},row)=>{
      const u=ribU(row),s=strings[row],level=s?.level||0;
      const outside=pointAt(u,0,t,v,vec),inside=pointAt(u,.5,t,v,band.position);
      const radius=.5*outside.distanceTo(inside)*(1.018+level*.14+displacement(s,.5)*.12);
      band.position.lerp(outside,.5);band.scale.set(radius,radius*1.16,radius);
      band.material.color.set('#efc279').lerp(active,level);
      band.material.emissive.copy(active).multiplyScalar(level*.68);
      bead.visible=!!s;
      if(s){
        const angle=(1-s.position)*Math.PI;
        bead.position.set(Math.cos(angle)*radius,Math.sin(angle)*radius*1.16,0).applyQuaternion(band.quaternion).add(band.position);
        bead.material.color.copy(active);bead.scale.setScalar(.8+level*.72);
      }
    });
    geometry.attributes.position.needsUpdate=true;geometry.attributes.color.needsUpdate=true;geometry.computeVertexNormals();
    group.rotation.set(.52+cameraView.pitch,cameraView.yaw,rotationPhase);group.updateMatrixWorld(true);
  }
  function fit(v){
    if(!webgl)return;const r=layout().loop,key=[Math.round(r.w),Math.round(r.h),Math.min(devicePixelRatio||1,1.5)].join('|');
    if(key!==sizeKey){sizeKey=key;webgl.renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));webgl.renderer.setSize(Math.max(1,r.w),Math.max(1,r.h),false);webgl.el.style.left=r.x+'px';webgl.el.style.top=r.y+'px';webgl.el.style.width=r.w+'px';webgl.el.style.height=r.h+'px';webgl.camera.aspect=r.w/r.h;webgl.camera.updateProjectionMatrix();}
    const halfVertical=THREE.MathUtils.degToRad(20),halfHorizontal=Math.atan(Math.tan(halfVertical)*webgl.camera.aspect),bound=1.28+v.lobeDepth*.3+v.tubeWidth*1.65*(1+v.lobeDepth*1.5)*1.16+.11;
    const distance=bound/Math.sin(Math.min(halfVertical,halfHorizontal))*(1.06+(1.5-cameraView.zoom)*.65);webgl.camera.position.set(0,0,distance);webgl.camera.lookAt(0,0,0);webgl.camera.updateMatrixWorld();
  }
  function pick(x,y){
    const r=layout().loop;if(x<r.x||x>r.x+r.w||y<r.y||y>r.y+r.h)return null;
    if(webgl){pointer.set((x-r.x)/r.w*2-1,1-(y-r.y)/r.h*2);raycaster.setFromCamera(pointer,webgl.camera);const hit=raycaster.intersectObject(webgl.mesh)[0];if(hit)return {u:hit.uv.x,v:hit.uv.y};return null;}
    const dx=(x-r.x-r.w/2)/(Math.min(r.w,r.h)*.36),dy=(y-r.y-r.h/2)/(Math.min(r.w,r.h)*.3),radius=Math.hypot(dx,dy);
    return radius>.72&&radius<1.25?{u:((Math.atan2(-dy,dx)/TAU)%1+1)%1,v:.25}:null;
  }
  function project(u,v){const r=layout().loop;if(webgl){const p=pointAt(u,v,currentTime);p.applyMatrix4(webgl.group.matrixWorld).project(webgl.camera);return{x:r.x+(p.x*.5+.5)*r.w,y:r.y+(.5-p.y*.5)*r.h};}const a=u*TAU;return{x:r.x+r.w/2+Math.cos(a)*Math.min(r.w,r.h)*.36,y:r.y+r.h/2-Math.sin(a)*Math.min(r.w,r.h)*.3};}
  function trussNodes(r){return Array.from({length:16},(_,i)=>{const t=((i+.5)/16+sequencePhase)%1;return{x:r.x+r.w*(.07+t*.86),y:r.y+r.h*clamp(.16+t*.28+(3.5-pattern[i])*.0085,.065,.485)};});}
  function scoreHit(p){
    const r=layout().left;if(p.x<r.x||p.x>r.x+r.w||p.y<r.y||p.y>r.y+r.h)return null;const circle=timbreCircle(),strings=stringsRect();
    if(Math.hypot(p.x-circle.cx,p.y-circle.cy)<=circle.rad*1.08)return{mode:'timbre'};
    if(p.x>=strings.x-8&&p.x<=strings.x+strings.w+8&&p.y>=strings.y-8&&p.y<=strings.y+strings.h+8)return{mode:'strings'};
    const threshold=Math.max(15,Math.min(r.w*.048,r.h*.05)),wave=waveNodes().map(n=>({...n,d:Math.hypot(p.x-n.x,p.y-n.y)})).sort((a,b)=>a.d-b.d)[0];if(wave.d<threshold*1.2)return{mode:'wave',waveform:wave.waveform};
    const node=trussNodes(r).map((n,index)=>({...n,index,d:Math.hypot(p.x-n.x,p.y-n.y)})).sort((a,b)=>a.d-b.d)[0];return node.d<threshold?{mode:'truss',index:node.index}:null;
  }
  function applyDiscTouch(){if(!discTouch)return;const cosX=Math.cos(discPose.x),cosY=Math.cos(discPose.y);let y=discTouch.y/cosX,x=(discTouch.x-Math.sin(discPose.y)*Math.sin(discPose.x)*y)/cosY;const distance=Math.hypot(x,y);if(distance>1){x/=distance;y/=distance;}const cutoff=120*Math.pow(14000/120,(x+1)/2),resonance=.1+(1-y)/2*9.9;if(Math.abs(cutoff-api.state.sound.cutoff)>.1||Math.abs(resonance-api.state.sound.resonance)>.0001)soundPatch({cutoff,resonance});}
  function editTimbre(p){const circle=timbreCircle();discTouch={x:clamp((p.x-circle.cx)/circle.rad,-1,1),y:clamp((p.y-circle.cy)/circle.rad,-1,1)};applyDiscTouch();}
  function editWave(contact,p,first=false){
    const {a,b}=synthesisPath(),dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy),fraction=first?(contact.waveform===api.state.sound.waveform?clamp((api.state.sound.ratio-.25)/7.75):wavePositions[contact.waveform]):clamp(((p.x-a.x)*dx+(p.y-a.y)*dy)/(length*length));
    if(first&&api.state.sound.waveform in wavePositions)wavePositions[api.state.sound.waveform]=clamp((api.state.sound.ratio-.25)/7.75);
    wavePositions[contact.waveform]=fraction;const patch={waveform:contact.waveform,ratio:.25+fraction*7.75};if(!first){const perpendicular=((p.x-contact.startX)*-dy+(p.y-contact.startY)*dx)/length;patch.index=clamp(contact.startIndex+perpendicular/Math.max(20,layout().left.h*.07),0,7);}soundPatch(patch);
  }
  function editCutoff(contact,p,first=false){const q=cutoffRect();if(contact.dial){const a=Math.atan2(p.y-q.cy,p.x-q.cx);if(first)contact.fraction=(a+Math.PI/2+TAU)%TAU/TAU;else{let delta=a-contact.lastAngle;if(delta>Math.PI)delta-=TAU;if(delta< -Math.PI)delta+=TAU;contact.fraction=clamp(contact.fraction+delta/TAU);}contact.lastAngle=a;soundPatch({cutoff:120*Math.pow(14000/120,contact.fraction)});}else soundPatch({cutoff:120*Math.pow(14000/120,clamp((p.x-q.x)/q.w))});}
  function strum(contact,p,first=false){
    const r=stringsRect(),now=api.audio.now??api.audio.snapshot().time??0,hits=[];
    const samples=first?[]:p.event.getCoalescedEvents?.()||[];
    function sample(x,y,time){
      const rowY=(y-r.y)*7/r.h,position=(x-r.x)/r.w;
      if(first){
        contact.lastRow=Math.round(clamp(rowY,0,7));
        hits.push({row:contact.lastRow,position:clamp(position),time,direction:0,velocity:.82});
      }else{
        const dy=rowY-contact.rowY,direction=Math.sign(dy),elapsed=Math.max(0,time-contact.time);
        // Half-open segments count a grid line only on arrival. Leave a small
        // dead band before the same wire can be picked again on the return.
        for(let i=0;i<8&&direction;i++){
          const row=direction>0?i:7-i,f=(row-contact.rowY)/dy;
          if(f<=0||f>1||row===contact.lastRow)continue;
          const point=lerp(contact.position,position,f);
          if(point<-.05||point>1.05)continue;
          const speed=clamp(Math.abs(dy)/Math.max(.001,elapsed)/34);
          hits.push({row,position:clamp(point),time:contact.time+elapsed*f,direction,velocity:.46+.54*Math.sqrt(speed)});
          contact.lastRow=row;
        }
        if(Math.abs(rowY-contact.lastRow)>.3)contact.lastRow=null;
      }
      Object.assign(contact,{position,rowY,time});
    }
    if(samples.length){
      const rect=canvas.getBoundingClientRect();
      for(const event of samples)sample(event.clientX-rect.left,event.clientY-rect.top,event.timeStamp/1000);
    }
    sample(p.x,p.y,Number.isFinite(p.event.timeStamp)?p.event.timeStamp/1000:now);
    if(!hits.length)return;
    // Reconstruct the intervals in one delivered batch on the audio clock.
    // Play its leading edge immediately, retaining a little pick separation
    // even when the browser gives every crossing the same timestamp.
    let offset=0;
    for(const hit of hits){
      hit.gap=contact.lastHit===undefined?0:Math.max(MIN_PICK_GAP,hit.time-contact.lastHit);
      if(hit!==hits[0])offset+=hit.gap;
      hit.offset=offset;contact.lastHit=hit.time;
    }
    const start=Math.max(now,(contact.lastWhen??-1)+MIN_PICK_GAP),spread=Math.min(1,Math.max(0,now+.11-start)/Math.max(.001,offset));
    for(const hit of hits){
      const {row,position,velocity}=hit,id=contact.id+'-s'+row,midi=api.quantize(7-row);
      const when=Math.min(now+.115,start+hit.offset*spread);
      const sound=stringSound(api.state.sound,position,row,velocity);
      api.noteOn(id,midi,{...sound,when,minGate:clamp(sound.attack+.04,.05,.17)});
      anchors.set(id,{...hit,when,gesture:contact.id,gap:hit.offset?hit.gap*spread:hit.gap});
      contact.notes.set(row,id);contact.lastWhen=when;
    }
  }
  function play(contact,first=false){
    const index=contact.role==='loop'?Math.min(15,Math.floor(contact.u*16)):contact.index,midi=api.quantize(pattern[index]);selected=index;lastMidi=midi;
    const options={...api.state.sound,gain:.16,pan:contact.role==='loop'?.15:-.12};
    if(first)api.noteOn(contact.id,midi,options);else api.noteUpdate(contact.id,midi,options);contact.midi=midi;
    anchors.set(contact.id,{index,u:contact.role==='loop'?contact.u:undefined,v:contact.v});
    api.setStatus(`STEP ${String(index+1).padStart(2,'0')}  ·  ${api.noteName(midi)}  ·  ${hz(midi).toFixed(2)} Hz`);
  }
  function navPair(){return [...nav.values()].slice(0,2);}
  const off=bindPointers(canvas,{
    down(p){
      const score=scoreHit(p);if(score){const contact={id:'structure-'+p.id+'-'+(++gestureSerial),role:score.mode==='truss'?'score':score.mode,index:score.index,waveform:score.waveform,startX:p.x,startY:p.y,startDegree:pattern[score.index],startIndex:api.state.sound.index,notes:new Map()};contacts.set(p.id,contact);if(contact.role==='score')play(contact,true);else if(contact.role==='wave')editWave(contact,p,true);else if(contact.role==='timbre')editTimbre(p);else strum(contact,p,true);return;}
      const q=cutoffRect();if(p.x>=q.x&&p.x<=q.x+q.w&&p.y>=q.y&&p.y<=q.y+q.h){const contact={id:'structure-control-'+(++gestureSerial),role:'cutoff',dial:Math.hypot(p.x-q.cx,p.y-q.cy)<q.rad*1.35};contacts.set(p.id,contact);editCutoff(contact,p,true);return;}
      const hit=pick(p.x,p.y);if(hit){const contact={id:'structure-'+p.id+'-'+(++gestureSerial),role:'loop',pointerX:p.x,pointerY:p.y,...hit};contacts.set(p.id,contact);play(contact,true);return;}
      const r=layout().loop;if(p.x<r.x||p.x>r.x+r.w||p.y<r.y||p.y>r.y+r.h)return false;nav.set(p.id,{x:p.x,y:p.y});if(nav.size>=2){const [a,b]=navPair();pinch={distance:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)),zoom:cameraView.zoom};}
    },
    move(p){const contact=contacts.get(p.id);if(contact){
      if(contact.role==='loop'){if(nav.size){contact.pointerX=p.x;contact.pointerY=p.y;return;}if(Math.hypot(p.x-contact.pointerX,p.y-contact.pointerY)<.75)return;contact.pointerX=p.x;contact.pointerY=p.y;const hit=pick(p.x,p.y);if(hit){contact.u=hit.u;contact.v=hit.v;play(contact);}}
      else if(contact.role==='score'){const r=layout().left;pattern[contact.index]=Math.round(clamp(contact.startDegree+(contact.startY-p.y)/(r.h*.023),MIN_DEGREE,MAX_DEGREE));play(contact);api.save();}
      else if(contact.role==='wave')editWave(contact,p);else if(contact.role==='timbre')editTimbre(p);else if(contact.role==='cutoff')editCutoff(contact,p);else strum(contact,p);return;
      }const previous=nav.get(p.id);if(!previous)return;const dx=p.x-previous.x,dy=p.y-previous.y;nav.set(p.id,{x:p.x,y:p.y});if(nav.size>=2&&pinch){const [a,b]=navPair();cameraView.zoom=clamp(pinch.zoom*Math.hypot(a.x-b.x,a.y-b.y)/pinch.distance,.55,1.5);}else{cameraView.yaw+=dx*.008;cameraView.pitch+=dy*.008;}
    },up(p){const contact=contacts.get(p.id);if(contact?.role==='strings')strum(contact,p);end(p);},cancel(p){end(p,true);}
  });
  function end(p,cancelled=false){const contact=contacts.get(p.id);if(contact){const release=cancelled?(api.noteCancel||api.noteOff):api.noteOff;if(contact.midi!==undefined)release(contact.id);for(const id of contact.notes?.values()||[]){release(id);if(cancelled)anchors.delete(id);}if(cancelled)anchors.delete(contact.id);if(contact.role==='timbre')discTouch=null;contacts.delete(p.id);}nav.delete(p.id);if(nav.size<2)pinch=null;api.save();}
  const wheel=e=>{const rect=canvas.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top,r=layout().loop;if(x<r.x||x>r.x+r.w||y<r.y||y>r.y+r.h||pick(x,y))return;e.preventDefault();cameraView.zoom=clamp(cameraView.zoom*Math.exp(-e.deltaY*.001),.55,1.5);api.save();};canvas.addEventListener('wheel',wheel,{passive:false});
  const keyIds=new Set();
  const keyDown=e=>{if(e.ctrlKey||e.metaKey||e.altKey||e.repeat)return;if(e.key==='Home'){e.preventDefault();cameraView={yaw:.08,pitch:.24,zoom:1.15};}else if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();cameraView.yaw+=(e.key==='ArrowLeft'?-.1:e.key==='ArrowRight'?.1:0);cameraView.pitch+=(e.key==='ArrowUp'?-.1:e.key==='ArrowDown'?.1:0);}};canvas.addEventListener('keydown',keyDown);
  // The score is a sheet of drafting paper pinned to a board under a desk lamp.
  const sheet=document.createElement('canvas'),sheetContext=sheet.getContext('2d');let sheetKey='';
  function drawSheet(r,v){
    const key=[Math.round(r.w),Math.round(r.h),surface.dpr,v.paper,v.ink].join('|');
    if(key!==sheetKey){sheetKey=key;sheet.width=Math.max(1,Math.round(r.w*surface.dpr));sheet.height=Math.max(1,Math.round(r.h*surface.dpr));const g=sheetContext,w=r.w,h=r.h;g.setTransform(surface.dpr,0,0,surface.dpr,0,0);
      g.fillStyle=v.paper;g.fillRect(0,0,w,h);
      // Lamp light from the upper left, falling away toward the far corner.
      const lamp=g.createRadialGradient(w*.22,h*.12,0,w*.22,h*.12,Math.hypot(w,h));lamp.addColorStop(0,'rgba(255,250,235,.55)');lamp.addColorStop(.45,'rgba(255,250,235,0)');lamp.addColorStop(1,'rgba(60,45,30,.2)');g.fillStyle=lamp;g.fillRect(0,0,w,h);
      // Paper fibre and tooth.
      for(let i=0;i<2600;i++){const x=random(i)*w,y=random(i+1000)*h,a=random(i+2000)*Math.PI,len=1+random(i+3000)*5;g.strokeStyle=i%3?'rgba(90,70,50,.05)':'rgba(255,255,255,.3)';g.lineWidth=.5;g.beginPath();g.moveTo(x,y);g.lineTo(x+Math.cos(a)*len,y+Math.sin(a)*len);g.stroke();}
      // Non-photo-blue drafting grid.
      for(let x=0,k=0;x<w;x+=12,k++){g.fillStyle=k%5?'rgba(96,160,205,.1)':'rgba(96,160,205,.22)';g.fillRect(x,0,.7,h);}for(let y=0,k=0;y<h;y+=12,k++){g.fillStyle=k%5?'rgba(96,160,205,.1)':'rgba(96,160,205,.22)';g.fillRect(0,y,w,.7);}
      // A soft fold and graphite smudges from the draughtsman's hand.
      const fold=g.createLinearGradient(w*.5-9,0,w*.5+9,0);fold.addColorStop(0,'rgba(60,45,30,0)');fold.addColorStop(.48,'rgba(60,45,30,.07)');fold.addColorStop(.52,'rgba(255,255,255,.25)');fold.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=fold;g.fillRect(w*.5-9,0,18,h);
      for(let i=0;i<5;i++){const x=w*(.2+random(i+40)*.6),y=h*(.2+random(i+50)*.7),rad=30+random(i+60)*60,sm=g.createRadialGradient(x,y,0,x,y,rad);sm.addColorStop(0,rgba(v.ink,.045));sm.addColorStop(1,rgba(v.ink,0));g.fillStyle=sm;g.fillRect(x-rad,y-rad,rad*2,rad*2);}
      // Masking tape at the corners and a title block.
      for(const [x,y,a]of[[w*.04,h*.03,-.5],[w*.96,h*.03,.5],[w*.04,h*.97,.55],[w*.96,h*.97,-.5]]){g.save();g.translate(x,y);g.rotate(a);g.fillStyle='rgba(60,45,30,.14)';g.fillRect(-27,-8,58,20);g.fillStyle='rgba(236,222,170,.82)';g.fillRect(-29,-10,58,20);g.fillStyle='rgba(255,255,255,.25)';g.fillRect(-29,-10,58,3);g.restore();}
      g.strokeStyle=rgba(v.ink,.4);g.lineWidth=.8;const bw=Math.min(150,w*.3),bh=30,bx=(w-bw)/2,by=Math.max(4,h*.008);g.strokeRect(bx,by,bw,bh);g.beginPath();g.moveTo(bx,by+bh/2);g.lineTo(bx+bw,by+bh/2);g.moveTo(bx+bw*.6,by);g.lineTo(bx+bw*.6,by+bh);g.stroke();
      g.fillStyle=rgba(v.ink,.6);g.font='7px "SFMono-Regular",Consolas,monospace';g.fillText('STRUCTURAL SCORE',bx+5,by+10);g.fillText('TRUSS · STRINGS · DISC',bx+5,by+bh-5);g.fillText('SHT 01',bx+bw*.6+5,by+10);g.fillText('1 : 16',bx+bw*.6+5,by+bh-5);
    }
    c.drawImage(sheet,r.x,r.y,r.w,r.h);
  }
  function drawScore(r,v,snap){
    const ink=v.ink,pad=r.w*.05;c.save();c.beginPath();c.rect(r.x,r.y,r.w,r.h);c.clip();drawSheet(r,v);
    label(c,'SCORE  /  16 EVENTS',r.x+pad,r.y+20,rgba(ink,.75),9);label(c,api.noteName(lastMidi)+'  '+hz(lastMidi).toFixed(1)+' Hz',r.x+r.w-pad,r.y+20,ink,9,'right');
    const nodes=trussNodes(r),cube=Math.min(r.w*.043,r.h*.048),depth=r.w*.017*v.structureDepth,sorted=nodes.map((node,index)=>({...node,index})).sort((a,b)=>a.x-b.x);
    const wood='#dcc8a0',woodLight='#f0e3c4',woodDark='#b59c70';
    function beam(a,b,width,alpha=.42){
      // A balsa strip: cast shadow, lit top face and a shaded front face.
      c.fillStyle='rgba(40,30,20,.13)';c.beginPath();c.moveTo(a.x+5,a.y+width/2+7);c.lineTo(b.x+5,b.y+width/2+7);c.lineTo(b.x+depth+9,b.y+width/2-depth+9);c.lineTo(a.x+depth+9,a.y+width/2-depth+9);c.fill();
      c.fillStyle=rgba(woodLight,.9);c.beginPath();c.moveTo(a.x,a.y-width/2);c.lineTo(b.x,b.y-width/2);c.lineTo(b.x+depth,b.y-width/2-depth);c.lineTo(a.x+depth,a.y-width/2-depth);c.fill();
      c.fillStyle=rgba(wood,.5);c.beginPath();c.moveTo(a.x,a.y-width/2);c.lineTo(b.x,b.y-width/2);c.lineTo(b.x,b.y+width/2);c.lineTo(a.x,a.y+width/2);c.fill();
      for(const sign of [-1,1]){line(c,[[a.x,a.y+sign*width/2],[b.x,b.y+sign*width/2]],rgba(ink,alpha),v.lineWeight);line(c,[[a.x+depth,a.y+sign*width/2-depth],[b.x+depth,b.y+sign*width/2-depth]],rgba(ink,alpha*.65),v.lineWeight*.7);}line(c,[[a.x,a.y-width/2],[b.x+depth,b.y+width/2-depth]],rgba(ink,.18),v.lineWeight*.6);}
    function box(p,size,active=false){const lift=active?3:0,x=p.x-size/2,y=p.y-size/2-lift;
      // A solid block: soft shadow on the sheet, grain on the front, hatching on the shaded side.
      const shade=c.createRadialGradient(p.x+size*.35,p.y+size*.62,0,p.x+size*.35,p.y+size*.62,size*(1+lift*.08));shade.addColorStop(0,`rgba(40,30,20,${active?.3:.24})`);shade.addColorStop(1,'rgba(40,30,20,0)');c.save();c.translate(0,(p.y+size*.62)*(1-.42));c.scale(1,.42);c.fillStyle=shade;c.fillRect(p.x-size,p.y-size*.6,size*2.7,size*2.5);c.restore();
      c.fillStyle=active?woodLight:wood;c.fillRect(x,y,size,size);c.fillStyle=woodLight;c.beginPath();c.moveTo(x,y);c.lineTo(x+depth,y-depth);c.lineTo(x+size+depth,y-depth);c.lineTo(x+size,y);c.fill();c.fillStyle=woodDark;c.beginPath();c.moveTo(x+size,y);c.lineTo(x+size+depth,y-depth);c.lineTo(x+size+depth,y+size-depth);c.lineTo(x+size,y+size);c.fill();
      c.strokeStyle='rgba(120,90,50,.22)';c.lineWidth=.6;for(let k=1;k<5;k++){const gy=y+size*k/5+Math.sin(p.x*.3+k)*1.2;c.beginPath();c.moveTo(x+1,gy);c.quadraticCurveTo(x+size/2,gy+Math.sin(k+p.x)*1.5,x+size-1,gy);c.stroke();}
      c.strokeStyle=rgba(ink,.3);for(let k=1;k<5;k++){const hy=y+size*k/5;c.beginPath();c.moveTo(x+size,hy);c.lineTo(x+size+depth,hy-depth);c.stroke();}
c.strokeStyle=rgba(ink,active?.9:.56);c.lineWidth=v.lineWeight*(active?1.2:1);c.strokeRect(x,y,size,size);line(c,[[x,y],[x+depth,y-depth],[x+size+depth,y-depth],[x+size,y]],rgba(ink,.65),v.lineWeight);line(c,[[x+size,y+size],[x+size+depth,y+size-depth],[x+size+depth,y-depth]],rgba(ink,.65),v.lineWeight);line(c,[[x,y+size],[x+depth,y+size-depth],[x+size+depth,y+size-depth]],rgba(ink,.2),.6);}
    for(let i=0;i<sorted.length-1;i++)beam(sorted[i],sorted[i+1],cube);
    nodes.forEach((p,i)=>{const active=api.state.playing&&i===(snap.step||0)%16;box(p,cube,active);const stem=cube*(.3+(pattern[i]-MIN_DEGREE)/(MAX_DEGREE-MIN_DEGREE));line(c,[[p.x,p.y],[p.x,p.y-stem]],rgba(ink,.65+levels[i]*.3),1);c.fillStyle=rgba(ink,.6+levels[i]*.3);c.beginPath();c.ellipse(p.x-1,p.y,2+levels[i],1.5,-.4,0,TAU);c.fill();if(active){c.strokeStyle=rgba(ink,.65);c.beginPath();c.arc(p.x,p.y,cube*.7,0,TAU);c.stroke();}if(i%4===0||active)label(c,active?api.noteName(api.quantize(pattern[i])):String(i+1).padStart(2,'0'),p.x,p.y+cube*.95,rgba(ink,.7),7,'center');});
    const path=synthesisPath();beam(path.a,path.b,cube*1.25,.64);const waveNames={sine:'SIN',triangle:'TRI',sawtooth:'SAW',square:'PLS'};
    for(const node of waveNodes()){
      const size=cube*1.55,active=api.state.sound.waveform===node.waveform;box(node,size,active);const pts=[];for(let i=0;i<26;i++){const f=i/25,val=node.waveform==='sine'?Math.sin(f*TAU):node.waveform==='triangle'?1-4*Math.abs(f-.5):node.waveform==='sawtooth'?f*2-1:f<.5?1:-1;pts.push([node.x+(f-.5)*size*.75,node.y-val*size*.21]);}line(c,pts,rgba(ink,active?.95:.5),active?1.3:.8);label(c,waveNames[node.waveform],node.x,node.y-size*.8-depth,ink,8,'center');if(active)label(c,api.state.sound.ratio.toFixed(2)+'×',node.x,node.y+size*.78,ink,7,'center');
    }
    label(c,'OSC → FM RATIO / ⟂ INDEX',path.a.x,r.y+r.h*.49,rgba(ink,.68),7);label(c,'SEQ '+String((snap.step||0)%16+1).padStart(2,'0'),r.x+r.w-pad,r.y+r.h*.49,rgba(ink,.7),8,'right');
    drawFilterDisc(v,snap);
    drawStrings(v);
    c.restore();
  }
  // Low modes of a string pulled at the contact point, slowed for the eye.
  // A central pick naturally removes the second and fourth harmonics.
  function displacement(hit,f){
    if(!hit||reduced.matches)return 0;
    const {imag}=stringTable(hit.position),phase=hit.age*(26-hit.row*1.3);
    let sum=0;
    for(let n=1;n<=4;n++)sum+=imag[n]*Math.sin(n*Math.PI*f)*Math.cos(n*phase);
    return sum*(hit.direction||1)*hit.level*hit.velocity;
  }
  function drawStrings(v){
    const {x,y,w,h}=stringsRect(),gap=h/7,ink=v.ink,unit=clamp(gap/26,.72,1.12);
    const hits=strings.filter(s=>s?.gesture).sort((a,b)=>a.started-b.started);
    const live=hits.findLast(s=>s.index===undefined),head=live||hits.at(-1),font=clamp(w/22,7,10),header=y-gap*.88;
    const arrow=head?.direction>0?'↓':head?.direction<0?'↑':'↕';
    const detail=head?[(Math.abs(.5-head.position)>.27?'BRIGHT':'SOFT'),Math.round(head.position*100)+'%',
      head.gap?Math.round(head.gap*1000)+' ms':''].filter(Boolean).join(' · '):'SOFT CENTRE · BRIGHT ENDS';
    const status=live?arrow+'  '+api.noteName(api.quantize(7-live.row))+'  ·  '+detail:'';
    if(status!==strumStatus){strumStatus=status;api.setStatus(status);}
    label(c,arrow+' STRUM',x,header,ink,font+1);
    if(w>=150)label(c,detail,x+w,header,rgba(ink,.9),font,'right');
    else label(c,head?Math.round(head.position*100)+'%':'↕',x+w,header,ink,font,'right');

    // Two wooden bridges with a shaded soundboard between the brass pins.
    const top=y-gap*.4,base=y+h+gap*.4,board=c.createLinearGradient(x,0,x+w,0);
    board.addColorStop(0,'rgba(169,104,34,.22)');board.addColorStop(.24,'rgba(214,164,98,.06)');
    board.addColorStop(.5,rgba(v.paper,.35));board.addColorStop(.76,'rgba(214,164,98,.06)');board.addColorStop(1,'rgba(169,104,34,.22)');
    c.fillStyle=board;c.fillRect(x,top,w,base-top);
    for(const yy of [top,base]){
      line(c,[[x,yy],[x+w,yy]],rgba(ink,.42),.75);
      for(let i=1;i<24;i++){
        const xx=x+w*i/24;
        line(c,[[xx,yy],[xx,yy+(yy===top?1:-1)*unit*(i%6?2:5)]],rgba(ink,i%6?.4:.72),.8);
      }
    }
    for(const px of [x,x+w]){
      const half=6*unit,wood=c.createLinearGradient(px-half,0,px+half,0);
      wood.addColorStop(0,'#937247');wood.addColorStop(.12,'#fff0c9');wood.addColorStop(.65,'#d6b37d');wood.addColorStop(1,'#927045');
      c.fillStyle='rgba(52,30,14,.18)';c.fillRect(px-half+3,top+2,half*2,base-top+3);
      c.fillStyle=wood;c.fillRect(px-half,top-2,half*2,base-top+4);
      c.strokeStyle=rgba(ink,.55);c.lineWidth=.8;c.strokeRect(px-half,top-2,half*2,base-top+4);
    }
    const amount=Math.min(11,gap*.38);
    for(let row=0;row<8;row++){
      const s=strings[row],level=s?.level||0,yy=y+row*gap,gauge=(1+row*.23)*unit;
      if(s){
        c.fillStyle=rgba(v.loopColour,.20*level);c.fillRect(x,yy-gap*.37,w,gap*.74);
        const width=font*1.85+3;
        c.fillStyle=rgba(ink,level*.98);c.fillRect(x-9-width,yy-6,width,12);
      }
      const pts=Array.from({length:s?49:2},(_,i)=>{const f=s?i/48:i;return [x+f*w,yy+amount*displacement(s,f)];});
      line(c,pts.map(q=>[q[0]+1,q[1]+3+level*2]),'rgba(40,30,20,.17)',gauge+1);
      line(c,pts,s?ink:'#604e39',gauge+level);
      line(c,pts.map(q=>[q[0],q[1]-gauge*.3]),rgba('#fff6dc',.8),Math.max(.4,gauge*.3));
      if(row>4){c.save();c.setLineDash([1.2,1.6]);line(c,pts,'rgba(40,30,20,.36)',gauge);c.restore();}
      label(c,api.noteName(api.quantize(7-row)),x-10.5,yy,level>.55?v.paper:ink,font,'right');
      for(const px of [x,x+w]){
        const pin=c.createRadialGradient(px-1.2,yy-1.4,0,px,yy,4*unit);
        pin.addColorStop(0,'#fff9dd');pin.addColorStop(.52,'#dca44a');pin.addColorStop(1,'#60481d');
        c.fillStyle=pin;c.beginPath();c.arc(px,yy,4*unit,0,TAU);c.fill();
        c.strokeStyle=rgba(ink,.8);c.stroke();
        if(s){c.fillStyle=rgba(v.signalColour,level);c.beginPath();c.arc(px,yy,3*unit,0,TAU);c.fill();}
      }
    }
    const last=new Map();
    for(const s of hits){
      const px=x+s.position*w,py=y+s.row*gap+amount*displacement(s,s.position),prev=last.get(s.gesture);
      const size=unit*(3+3*s.velocity),alpha=clamp(s.level*1.4);
      if(prev&&s.started-prev.started<.45){
        line(c,[[prev.x,prev.y],[px,py]],rgba(ink,alpha*.8),2.6*unit);
        line(c,[[prev.x,prev.y],[px,py]],rgba(v.signalColour,alpha),1.2*unit);
      }
      c.fillStyle=rgba(v.signalColour,alpha);c.strokeStyle=rgba(ink,alpha);c.lineWidth=1.4;
      c.beginPath();c.arc(px,py,size,0,TAU);c.fill();c.stroke();
      c.fillStyle=rgba(ink,alpha);c.beginPath();c.arc(px,py,size*.35,0,TAU);c.fill();
      last.set(s.gesture,{x:px,y:py,started:s.started});
    }
    if(head?.direction){
      const {x:px,y:py}=last.get(head.gesture),dy=unit*head.direction;
      line(c,[[px-5*unit,py+dy*8],[px,py+dy*12],[px+5*unit,py+dy*8]],ink,1.8);
    }
  }
  function drawFilterDisc(v,snap){
    const {cx,cy,rad}=timbreCircle(),cutoff=api.state.sound.cutoff,resonance=api.state.sound.resonance,tiltX=discPose.x,tiltY=discPose.y;
    if(!foilReady){
      foilCanvas.width=512;foilCanvas.height=512;const f=foilCanvas.getContext('2d'),gradient=f.createRadialGradient(256,256,24,256,256,250);gradient.addColorStop(0,'#e3e5de');gradient.addColorStop(.15,'#afb6b1');gradient.addColorStop(.2,'#f8f9f1');gradient.addColorStop(.4,'#ced4d0');gradient.addColorStop(.7,'#eef1e9');gradient.addColorStop(1,'#9fa9a5');f.fillStyle=gradient;f.beginPath();f.arc(256,256,250,0,TAU);f.fill();
      for(let i=39;i<248;i+=1.4){f.beginPath();f.arc(256,256,i,0,TAU);f.strokeStyle=i%3<1.5?'rgba(255,255,255,.19)':'rgba(35,47,52,.10)';f.lineWidth=.6;f.stroke();}
      f.globalCompositeOperation='destination-out';f.beginPath();f.arc(256,256,28,0,TAU);f.fill();f.globalCompositeOperation='source-over';foilReady=true;
    }
    c.save();c.translate(cx,cy+3);c.transform(Math.cos(tiltY),0,Math.sin(tiltY)*Math.sin(tiltX),Math.cos(tiltX),0,0);c.fillStyle=rgba('#18242e',.3);c.beginPath();c.arc(0,0,rad,0,TAU);c.fill();c.restore();
    c.save();c.translate(cx,cy);c.transform(Math.cos(tiltY),0,Math.sin(tiltY)*Math.sin(tiltX),Math.cos(tiltX),0,0);c.drawImage(foilCanvas,-rad,-rad,rad*2,rad*2);
    c.save();c.beginPath();c.arc(0,0,rad*.975,0,TAU);c.arc(0,0,rad*.125,0,TAU,true);c.clip('evenodd');
    const lightAngle=-.7+tiltY*2.6-tiltX*1.8,conic=c.createConicGradient?.(lightAngle,0,0)||c.createLinearGradient(-rad,-rad,rad,rad),alpha=v.foilStrength*(.22+Math.hypot(tiltX,tiltY)*.7);
    const colours=['rgba(71,141,230,0)','rgba(89,183,232,.12)','rgba(137,243,210,.9)','rgba(246,238,133,.82)','rgba(237,147,176,.7)','rgba(157,134,235,.65)','rgba(71,141,230,0)'];
    for(let repeat=0;repeat<2;repeat++)for(let i=0;i<colours.length;i++)conic.addColorStop((repeat+i/(colours.length-1))/2,colours[i]);c.globalAlpha=alpha;c.globalCompositeOperation='multiply';c.fillStyle=conic;c.fillRect(-rad,-rad,rad*2,rad*2);c.globalAlpha=1;c.globalCompositeOperation='source-over';
    const shine=c.createLinearGradient(-rad,-rad,rad,rad),sweep=clamp(.5+tiltY*.45-tiltX*.22,.18,.82);shine.addColorStop(0,'rgba(255,255,255,0)');shine.addColorStop(Math.max(0,sweep-.16),'rgba(255,255,255,0)');shine.addColorStop(sweep,'rgba(255,255,255,.82)');shine.addColorStop(Math.min(1,sweep+.12),'rgba(255,255,255,.08)');shine.addColorStop(1,'rgba(255,255,255,0)');c.fillStyle=shine;c.fillRect(-rad,-rad,rad*2,rad*2);c.restore();
    c.strokeStyle=rgba('#f8fff8',.9);c.lineWidth=1.1;c.beginPath();c.arc(0,0,rad*.975,0,TAU);c.stroke();for(const f of [.13,.17,.91]){c.strokeStyle=rgba(v.ink,f===.17?.4:.25);c.lineWidth=.7;c.beginPath();c.arc(0,0,rad*f,0,TAU);c.stroke();}
    for(let i=0;i<48;i++){const a=i/48*TAU;line(c,[[Math.cos(a)*rad*.91,Math.sin(a)*rad*.91],[Math.cos(a)*rad*(i%4===0?.965:.94),Math.sin(a)*rad*(i%4===0?.965:.94)]],rgba(v.ink,i%4===0?.6:.24),.7);}
    let dx=(Math.log(cutoff/120)/Math.log(14000/120)*2-1)*rad,dy=(1-(resonance-.1)/9.9*2)*rad,dist=Math.hypot(dx,dy);if(dist>rad){dx*=rad/dist;dy*=rad/dist;}c.strokeStyle='#344649';c.lineWidth=1;c.beginPath();c.arc(dx,dy,5,0,TAU);c.stroke();line(c,[[dx-10,dy],[dx+10,dy]],rgba('#344649',.75),.7);line(c,[[dx,dy-10],[dx,dy+10]],rgba('#344649',.75),.7);
    if(discTouch){c.strokeStyle=rgba('#445b71',.24);c.beginPath();c.arc(dx,dy,9+Math.sin(currentTime*3)*2,0,TAU);c.stroke();}c.restore();
    label(c,'X / CUTOFF  Y / Q',cx,cy-rad-13,rgba(v.ink,.7),7,'center');label(c,(cutoff/1000).toFixed(2)+' kHz / '+resonance.toFixed(2)+' Q',cx,cy+rad+13,v.ink,8,'center');
  }
  function drawAnalysis(r,v,snap){
    const x=r.x+r.w*.045,y=r.y+16,w=r.w*.91,h=r.h*.19,ink='#b2e0c3';
    c.strokeStyle=rgba(ink,.68);c.lineWidth=v.lineWeight;c.strokeRect(x,y,w,h);
    label(c,'SPECTRUM HISTORY / FFT',x+8,y+13,rgba(ink,.9),8);
    const info=[api.state.sound.waveform.toUpperCase()+' · FM '+api.state.sound.ratio.toFixed(2)+' I '+api.state.sound.index.toFixed(2), 'FC '+(api.state.sound.cutoff/1000).toFixed(2)+'k Q '+api.state.sound.resonance.toFixed(2),'A '+Math.round(api.state.sound.attack*1000)+'m R '+api.state.sound.release.toFixed(2)+'s','N '+String((snap.voices||[]).length).padStart(2,'0')+' RMS '+(snap.rms||0).toFixed(3),'STEP '+String((snap.step||0)%16+1).padStart(2,'0')+' / 16'];for(let i=0;i<info.length;i++)label(c,info[i],x+8,y+29+i*Math.min(13,h*.13),rgba(ink,.76),Math.max(6,Math.min(8,r.w*.014))); label(c,`${hz(lastMidi).toFixed(2)} Hz`,x+w-9,y+13,'#d6e5e4',11,'right');
    const slices=history.slice(-Math.max(4,Math.floor(v.historyDepth*22)));c.save();c.beginPath();c.rect(x+w*.30,y+24,w*.67,Math.max(1,h-26));c.clip();
    for(let j=0;j<slices.length;j++){
      const age=j/Math.max(1,slices.length-1),bins=slices[j],pts=[];let last=16;for(let k=0;k<bins.length;k++)if(bins[k]>.045)last=Math.max(last,k);last=Math.min(63,last+3);
      for(let i=0;i<64;i++){const val=bins[Math.floor(i/63*last)]||0;pts.push([x+w*.32+i/63*w*.57+(1-age)*w*.045,y+h*.89-(1-age)*h*.26-val*h*.46*v.historyGain]);}
      c.beginPath();c.moveTo(pts[0][0],y+h*.89-(1-age)*h*.26);for(const p of pts)c.lineTo(...p);c.lineTo(pts.at(-1)[0],y+h*.89-(1-age)*h*.26);c.closePath();c.fillStyle=rgba(v.loopColour,.18+age*.28);c.fill();line(c,pts,rgba(v.loopColour,.2+age*.75),.8);
    }
    if(!slices.length)line(c,[[x+w*.32,y+h*.88],[x+w*.93,y+h*.88]],rgba(v.loopColour,.35),.8);c.restore();
    const fc=cutoffRect(),fraction=clamp(Math.log(api.state.sound.cutoff/120)/Math.log(14000/120)),angle=fraction*TAU-Math.PI/2;
    label(c,'LOW PASS / FC',fc.cx,fc.y+8,'#a8becb',7,'center');c.strokeStyle=rgba('#86a9e8',.7);c.lineWidth=1;c.beginPath();c.arc(fc.cx,fc.cy,fc.rad,0,TAU);c.stroke();for(let i=0;i<25;i++){const a=i/24*TAU;line(c,[[fc.cx+Math.cos(a)*fc.rad*.87,fc.cy+Math.sin(a)*fc.rad*.87],[fc.cx+Math.cos(a)*fc.rad,fc.cy+Math.sin(a)*fc.rad]],rgba('#7393b8',.55),.7);}line(c,[[fc.cx,fc.cy],[fc.cx+Math.cos(angle)*fc.rad*.8,fc.cy+Math.sin(angle)*fc.rad*.8]],'#b8f1a6',1.4);label(c,(api.state.sound.cutoff/1000).toFixed(2)+' kHz',fc.cx,fc.cy+fc.rad+14,'#c3e0bc',8,'center');
    const px=fc.x,py=fc.cy+fc.rad+29,pw=fc.w,ph=r.h*.16,frequency=snap.frequency||[];c.strokeStyle=rgba('#7192b9',.4);c.strokeRect(px,py,pw,ph);const filter=[],spectrum=[];for(let i=0;i<60;i++){const f=i/59,hzValue=120*Math.pow(14000/120,f),ratio=hzValue/api.state.sound.cutoff,response=1/Math.sqrt(Math.pow(1-ratio*ratio,2)+Math.pow(ratio/Math.max(.1,api.state.sound.resonance),2)),db=20*Math.log10(Math.max(.001,response)),value=frequency[Math.floor(Math.pow(f,1.8)*Math.max(0,frequency.length-1))]||0;filter.push([px+f*pw,py+ph*(.92-clamp((db+48)/66)*.82)]);spectrum.push([px+f*pw,py+ph*(.95-value*.8)]);}line(c,spectrum,rgba(v.loopColour,.8),.7);line(c,filter,'#a8d7b1',1);label(c,'120',px,py+ph+9,'#718b91',6);label(c,'14k',px+pw,py+ph+9,'#718b91',6,'right');label(c,'Q '+api.state.sound.resonance.toFixed(2),fc.cx,py+ph+22,'#9ab3a4',7,'center');
    const wave=snap.waveform||[],chars='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ@#',font=Math.max(7,Math.min(10,r.w*.015)),rows=Math.max(3,Math.floor(r.h*.145/(font+1.4+(1-v.asciiDensity)*3))),cols=Math.max(16,Math.floor(r.w*.86/(font*.62)));
    let peak=.008;for(let i=0;i<wave.length;i++)peak=Math.max(peak,Math.abs(wave[i]));const hasSignal=peak>.009;
    c.save();c.beginPath();c.rect(x,r.y+r.h*.81835,w,r.h*.145);c.clip();c.font=`600 ${font}px ui-monospace, monospace`;
    for(let row=0;row<rows;row++){
      let text='',strength=0;
      for(let i=0;i<cols;i++){const pos=wave.length?(row*37+i*67)%wave.length:0,n=hasSignal?clamp((wave[pos]||0)/peak,-1,1):0,d=hasSignal?clamp(((wave[(pos+13)%wave.length]||0)-(wave[pos]||0))/peak,-1,1):0;strength+=Math.abs(n);text+=hasSignal?chars[Math.floor(clamp((n+1)*.42+(d+1)*.08,0,.999)*chars.length)]:' ';}
      if(!hasSignal)text=Array.from({length:7},(_,i)=>{const n=api.quantize(pattern[(row*7+i)%16]);return api.noteName(n)+' '+hz(n).toFixed(1);}).join('  ').slice(0,cols);
      c.fillStyle=rgba(strength/cols>.62?'#b9dbc6':'#ddd9f1',hasSignal?.45+strength/cols*.48:.24);c.fillText(text,x+5,r.y+r.h*.8185+row*(font+1.4));
    }c.restore();
    label(c,`N ${String((snap.voices||[]).length).padStart(2,'0')}  /  RMS ${(snap.rms||0).toFixed(3)}`,x,r.y+r.h*.818,rgba('#bdd2d2',.8),8);
    label(c,'ORBIT  ·  PINCH',x+w,r.y+r.h*.818,rgba('#9ca6c5',.6),8,'right');
  }
  function drawFallback(r,v,t){
    const cx=r.x+r.w/2,cy=r.y+r.h/2,scale=Math.min(r.w,r.h)*.28;
    const projectPoint=(u,f)=>{const p=pointAt(u,f,t,v,vec);return [cx+p.x*scale,cy+(-.8*p.y+.45*p.z)*scale];};
    for(let j=0;j<10;j++)line(c,Array.from({length:181},(_,i)=>projectPoint(i/180,j/10)),rgba(v.loopColour,.25+j/20),1.4);
    strings.forEach((s,row)=>{
      const u=ribU(row);
      line(c,Array.from({length:33},(_,i)=>projectPoint(u,i/32)),s?rgba(v.signalColour,.35+s.level):'#eac681',1+row*.1+(s?.level||0)*2);
      if(s){const [x,y]=projectPoint(u,(1-s.position)/2);c.fillStyle=v.signalColour;c.beginPath();c.arc(x,y,4,0,TAU);c.fill();}
    });
  }
  function drawSequenceTransfer(v,snap){
    const time=snap.time||0,r=layout().right,nodes=trussNodes(layout().left),destination={x:r.x+r.w*.58,y:r.y+16+r.h*.19*.76},duration=clamp(60/api.state.bpm*.9,.25,1.2);
    stepEvents=stepEvents.filter(e=>time-e.when<duration+.2);
    const sx=r.x+r.w*.045,sy=r.y+16,sw=r.w*.91,sh=r.h*.19;c.save();c.beginPath();c.rect(0,0,surface.width,surface.height);c.rect(sx,sy,sw,24);c.rect(sx,sy+24,sw*.30,Math.max(0,sh-24));c.clip('evenodd');
    for(const event of stepEvents){const age=time-event.when;if(age<0||age>duration)continue;const source=nodes[event.step%16],control={x:source.x+(destination.x-source.x)*.6,y:(source.y+destination.y)/2+r.h*.04},progress=age/duration;
      c.strokeStyle=rgba(v.signalColour,.12*(1-progress));c.lineWidth=.8;c.beginPath();c.moveTo(source.x,source.y);c.quadraticCurveTo(control.x,control.y,destination.x,destination.y);c.stroke();
      for(let j=0;j<13;j++){const f=progress-j*.016;if(f<0)continue;const inv=1-f,x=inv*inv*source.x+2*inv*f*control.x+f*f*destination.x,y=inv*inv*source.y+2*inv*f*control.y+f*f*destination.y;c.fillStyle=x<layout().left.x+layout().left.w?rgba(v.ink,.72*(1-j/15)):rgba('#b9e2fa',.95*(1-j/15));c.fillRect(x,y,j<3?2.6:1.5,j<3?2.6:1.5);}
    }c.restore();
  }
  function drawConnection(v,snap){
    const {left,loop}=layout(),nodes=trussNodes(left);const held=(snap.voices||[]).find(voice=>anchors.get(voice.id)?.u!==undefined&&(voice.level||0)>.002);const active=[...contacts.values()].find(p=>p.role==='loop')||(held?anchors.get(held.id):null);const level=Math.max(...levels),node=nodes[active?Math.min(15,Math.floor(active.u*16)):selected];
    if(!active&&level<.02){if(webgl){webgl.connection.visible=false;webgl.dot.visible=false;}return;}
    const u=active?active.u:(selected+.5)/16,vv=active?active.v:.25,point=project(u,vv),edge={x:loop.x,y:clamp(node.y,loop.y+loop.h*.12,loop.y+loop.h*.88)};
    c.save();c.strokeStyle=rgba(v.signalColour,.2+level*.5);c.lineWidth=.9;c.setLineDash([2,4]);c.beginPath();c.moveTo(node.x,node.y);c.bezierCurveTo(node.x+left.w*.2,node.y,edge.x-30,edge.y,edge.x,edge.y);c.stroke();c.setLineDash([]);c.restore();
    if(webgl){
      const {connection,dot,camera,group}=webgl;pointer.set(-1,1-(edge.y-loop.y)/loop.h*2);raycaster.setFromCamera(pointer,camera);const start=new THREE.Vector3();raycaster.ray.intersectPlane(plane,start);
      const end=pointAt(u,vv,currentTime).applyMatrix4(group.matrixWorld),control=start.clone().lerp(end,.5).add(new THREE.Vector3(0,-.18,.03));
      const curve=new THREE.QuadraticBezierCurve3(start,control,end),array=connection.geometry.attributes.position.array;
      for(let i=0;i<65;i++){const p=curve.getPoint(i/64);array[i*3]=p.x;array[i*3+1]=p.y;array[i*3+2]=p.z;}
      connection.geometry.attributes.position.needsUpdate=true;connection.geometry.computeBoundingSphere();connection.material.color.set(v.signalColour);connection.material.opacity=.3+level*.5;connection.visible=true;dot.position.copy(end);dot.material.color.set(v.signalColour);dot.visible=true;
    }else line(c,[[edge.x,edge.y],[point.x,point.y]],rgba(v.signalColour,.6),1);
    if(!webgl){c.strokeStyle=rgba(v.signalColour,.85);c.lineWidth=1;c.beginPath();c.arc(point.x,point.y,7,0,TAU);c.stroke();}
  }
  function onStep(step,when){
    const tick=60/api.state.bpm/4;
    // Scores saved before stroke phrasing keep their original sixteenth grid.
    const stroke=strummed?strokes.get(bar*16+step):[step,[0],.5,.8];
    if(step===15)bar=1-bar;
    if(!stroke)return;
    const [start,offsets,point,strength]=stroke;
    const direction=offsets.length===1?0:Math.sign(pattern[start]-pattern[start+offsets.length-1]);
    offsets.forEach((offset,i)=>{
      const index=start+i,degree=pattern[index],midi=api.quantize(degree),row=7-degree;
      const position=point-i*direction*.055,velocity=strength*(1-i*.085),time=when+offset*tick;
      const id='structure-sequence-'+index;
      const sound=strummed?stringSound(api.state.sound,position,clamp(row,0,7),velocity)
        :{...api.state.sound,gain:.15,pan:(index%8-3.5)*.055};
      const gate=strummed?clamp(tick*.65,.06,.12):tick*1.04;
      api.audio.pulse(id,midi,sound,time,gate);
      anchors.set(id,{index,row,position,velocity,when:time,direction,gesture:'score-'+start,
        gap:i?(offset-offsets[i-1])*tick:0});
      stepEvents.push({step:index,when:time});
    });
    if(stepEvents.length>64)stepEvents.splice(0,stepEvents.length-64);
  }
  function cancel(){
    const release=api.noteCancel||api.noteOff,ids=new Set(keyIds);
    for(const p of contacts.values()){
      if(p.midi!==undefined)ids.add(p.id);
      for(const id of p.notes?.values()||[])ids.add(id);
    }
    // A completed short sweep can still have pending attacks. Panic, import
    // and destruction must retract these too, even after capture was released.
    for(const [id,a] of anchors)if(a.gesture&&a.index===undefined&&(a.when>api.audio.now||api.audio.sources?.has(id)))ids.add(id);
    for(const id of ids)release(id);
    contacts.clear();anchors.clear();strings.fill(null);nav.clear();keyIds.clear();pinch=null;stepEvents=[];discTouch=null;
  }
  return {
    frame(t,dt){
      currentTime=t;surface.resize();const discAmount=api.state.appearance.discTilt??.55;discPose.x=lerp(discPose.x,discTouch?-discTouch.y*discAmount:0,1-Math.exp(-dt*9));discPose.y=lerp(discPose.y,discTouch?discTouch.x*discAmount:0,1-Math.exp(-dt*9));applyDiscTouch();const w=surface.width,h=surface.height;if(w<2||h<2)return;const v={...definition.defaultAppearance,...api.state.appearance},snap=api.audio.snapshot(),target=new Float32Array(16);
      const sounding=new Set(),pitches=Array.from({length:8},(_,i)=>api.quantize(7-i));let latest=null;
      strings.fill(null);
      for(const voice of snap.voices||[]){
        const started=voice.started??snap.time,level=Math.sqrt(clamp((voice.level||0)*4));
        if(started>snap.time)continue;
        sounding.add(voice.id);
        if(!latest||started>latest.started)latest=voice;
        const anchor=anchors.get(voice.id);
        if(anchor?.index!==undefined)target[anchor.index]=Math.max(target[anchor.index],level);
        else if(!anchor)for(let i=0;i<16;i++)if(Math.abs(voice.midi-api.quantize(pattern[i]))<.6)target[i]=Math.max(target[i],level);
        const row=pitches.indexOf(voice.midi);
        if(row<0||level<.01||started<(strings[row]?.started??-1))continue;
        const hit=anchor?.row===row&&anchor.when<=started+.001?anchor:null;
        strings[row]={position:.5,direction:0,velocity:.6,...hit,row,started,level,age:snap.time-started};
      }
      if(latest)lastMidi=latest.midi;
      if(anchors.size>256)for(const [id,a] of anchors){
        if(!sounding.has(id)&&!api.audio.sources?.has(id)&&!(a.when>snap.time)&&![...contacts.values()].some(contact=>contact.id===id))anchors.delete(id);
        if(anchors.size<=192)break;
      }
      for(let i=0;i<16;i++)levels[i]=lerp(levels[i],target[i],1-Math.exp(-dt*12));
      if(api.state.playing){
        const editing=[...contacts.values()].some(p=>p.role==='score');
        if(!editing&&!reduced.matches)sequencePhase=(sequencePhase+dt*api.state.bpm/240)%1;
        for(const event of stepEvents)if(event.when<=snap.time)playingIndex=event.step;
        if(!editing&&![...contacts.values()].some(p=>p.role==='loop'))selected=playingIndex;
      }
      if(++frameCount%5===0){const data=snap.frequency||[];history.push(Array.from({length:64},(_,i)=>data[Math.floor(Math.pow(i/63,1.7)*Math.max(0,data.length-1))]||0));if(history.length>22)history.shift();}
      if(!reduced.matches&&!nav.size)rotationPhase+=dt*v.rotation;
      const panes=layout(),display={...snap,step:playingIndex};c.clearRect(0,0,w,h);drawScore(panes.left,v,display);drawAnalysis(panes.right,v,display);
      if(webgl){
        fit(v);updateGeometry(t,v);webgl.el.style.background=`radial-gradient(ellipse at 50% 50%, ${rgba('#4653bb',v.fieldGlow*(.12+clamp(snap.rms*2,0,.3)))}, transparent 67%)`;
        const pos=webgl.field.geometry.attributes.position.array,freq=snap.frequency||[];let k=0;
        for(const p of webgl.fieldSamples){
          const a=(p.u+1)/2,bin=freq.length?(freq[Math.floor(a*freq.length*.6)]||0):0,wave=Math.sin(p.u*3+p.v*2)*.09+bin*.24;
          pos[k++]=p.u*3.1+(p.plane? p.v*.35:0);pos[k++]=p.v*2.15+(p.plane? p.u*.45:0)+wave;pos[k++]=-1.1+(p.plane?p.u*.65:p.v*.7)+wave*.4;
        }
        webgl.field.geometry.attributes.position.needsUpdate=true;webgl.field.material.opacity=.06+v.fieldGlow*.1;for(const sheet of webgl.sheets){const angle=sheet.userData.angle+(reduced.matches?0:t*v.panelRotation);sheet.position.set(Math.cos(angle)*1.85,Math.sin(angle)*1.85,-1.15);sheet.rotation.set(.16*Math.sin(angle),.14*Math.cos(angle),angle);sheet.material.opacity=.32+v.fieldGlow*.55;}
      }
      else drawFallback(panes.loop,v,t);
      drawConnection(v,snap);if(!reduced.matches)drawSequenceTransfer(v,snap);if(webgl)webgl.renderer.render(webgl.scene,webgl.camera);
    },
    onStep,cancel,
    setPlaying(playing){bar=0;if(!playing)stepEvents=[];},
    getData(){return {pattern:pattern.slice(),strummed,camera:{...cameraView},wavePositions:{...wavePositions}};},
    setData(data){cancel();if(Array.isArray(data?.pattern)&&data.pattern.length===16){strummed=data.strummed===true;pattern=data.pattern.map((v,i)=>Number.isFinite(v)?Math.round(clamp(v,MIN_DEGREE,MAX_DEGREE)):original[i]);}if(data?.wavePositions)for(const key of Object.keys(wavePositions))if(Number.isFinite(data.wavePositions[key]))wavePositions[key]=clamp(data.wavePositions[key]);if(data?.camera)for(const key of ['yaw','pitch','zoom'])if(Number.isFinite(data.camera[key]))cameraView[key]=key==='zoom'?clamp(data.camera[key],.55,1.5):data.camera[key];},
    destroy(){cancel();off();canvas.removeEventListener('wheel',wheel);canvas.removeEventListener('keydown',keyDown);if(webgl){webgl.scene.traverse(object=>{object.geometry?.dispose();if(Array.isArray(object.material))object.material.forEach(m=>m.dispose());else object.material?.dispose();});webgl.sheetTexture.dispose();webgl.renderer.dispose();webgl.renderer.forceContextLoss();webgl.el.remove();}foilCanvas.width=0;foilCanvas.height=0;surface.destroy();}
  };
}
