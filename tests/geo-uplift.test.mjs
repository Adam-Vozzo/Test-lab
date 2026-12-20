import test from 'node:test';
import assert from 'node:assert/strict';
import {geoTile,geoPigment,geoSample,definition,mount} from '../instruments/geo.js';
import {CollectionAudio} from '../collection-audio.js';
import {wavetableCoefficients} from '../wavetable.js';

const glass=geoTile(-1,1);
test('Geo equal pitches have seven repeatable spectra without altering the shared frame',()=>{
 const base=wavetableCoefficients(.22,.08),before=base.imag.slice();
 const tiles=Array.from({length:7},(_,i)=>geoTile(2-3*i,i));
 assert.ok(tiles.every(t=>t.degree===glass.degree));
 const spectra=tiles.map(t=>geoPigment(t).tableCoefficients(.22,.08));
 assert.equal(new Set(spectra.map(s=>s.key)).size,7);
 assert.equal(new Set(spectra.map(s=>s.imag.join(','))).size,7);
 assert.ok(spectra[0].imag[3]>.15);
 assert.ok(Math.abs(spectra[1].imag[3])<.02);
 assert.deepEqual(base.imag,before);
});

test('Geo the two sides of a seam agree and Fourier samples stay bounded through warp',()=>{
 const left=geoPigment(glass,.5),right=geoPigment(geoTile(0,1),-.5);
 assert.equal(left.color,right.color);
 for(const frame of [0,.22,.5,.75,1])for(const warp of [0,.08,.5,1]){
  const c=left.tableCoefficients(frame,warp);
  assert.deepEqual(c.imag,right.tableCoefficients(frame,warp).imag);
  assert.deepEqual(c.real,right.tableCoefficients(frame,warp).real);
  for(const phase of [0,.4,1,2,4,5,2*Math.PI]){
   const sample=geoSample(c,phase);
   const direct=c.imag.reduce((s,v,i)=>s+v*Math.sin(phase*i)+c.real[i]*Math.cos(phase*i),0);
   assert.ok(Math.abs(sample-direct)<1e-10);
   assert.ok(Math.abs(sample)<=.961);
  }
 }
});

test('Geo the shared oscillator receives the same coloured coefficients as the slice after retargeting',()=>{
 const audio=new CollectionAudio(),pigment=geoPigment(glass,.375);
 audio._context={createPeriodicWave:(real,imag,options)=>({real,imag,options})};
 const voice={carrier:{setPeriodicWave(wave){this.wave=wave;}}};
 for(const [pos,warp] of [[.22,.08],[.71,.48],[.22,.08]]){
  const opt=audio._options({...definition.defaultSound,tableCoefficients:pigment.tableCoefficients,tablePosition:pos,tableWarp:warp});
  audio._setWaveform(voice,opt);
  const c=pigment.tableCoefficients(pos,warp);
  assert.equal(voice.carrier.wave.real,c.real);
  assert.equal(voice.carrier.wave.imag,c.imag);
  assert.equal(voice.carrier.wave.options.disableNormalization,true);
  assert.equal(voice.waveKey,c.key);
 }
});

function fixture(t){
 const labels=[],arcs=[],calls=[],previous={document:globalThis.document,window:globalThis.window};
 const tracks=[],targets=[];
 const context=new Proxy({
  fillText:s=>labels.push(s),
  arc(x,y,r){arcs.push(r);if(r===3.2)targets.push({x,y});},
  fillRect(x,y,w,h){
   if(this.fillStyle==='#d8dbd1')tracks.push({x,y,w,h});
   else if(tracks.length&&tracks.at(-1).x===x&&tracks.at(-1).y===y)tracks.at(-1).fill=w;
  },
  createLinearGradient:()=>({addColorStop(){}})
 },{get:(obj,k)=>obj[k]??(()=>{})});
 const viewport={left:0,top:0,width:1252,height:720};
 class Element {
  style={};listeners={};children=[];
  append(el){this.children.push(el);}
  getContext(){return context;}
  getBoundingClientRect(){return viewport;}
  setAttribute(){}focus(){}remove(){}removeEventListener(){}
  addEventListener(type,fn){this.listeners[type]=fn;}
  emit(type,x,y,pointerId=1){
   this.listeners['pointer'+type]({pointerId,pointerType:'touch',clientX:x,clientY:y,preventDefault(){}});
  }
 }
 globalThis.document={createElement:()=>new Element(),createElementNS(){throw Error('Canvas fallback');}};
 globalThis.window={devicePixelRatio:1};
 let time=0;
 const state={playing:false,bpm:120,sound:{...definition.defaultSound},appearance:{...definition.defaultAppearance}};
 const host=new Element(),api={state,save(){},quantize:n=>n+50,noteName:String,
  noteOn:(...args)=>calls.push(['on',...args]),noteOff:id=>calls.push(['off',id]),
  noteCancel:id=>calls.push(['cancel',id]),noteUpdate:(...args)=>calls.push(['update',...args]),
  setSound:patch=>Object.assign(state.sound,patch),
  audio:{snapshot:()=>({time,voices:[]}),start:()=>true,pulse:(...args)=>calls.push(['pulse',...args])}};
 const controller=mount(host,api);
 t.after(()=>{controller.destroy();Object.assign(globalThis,previous);});
 function frame(at){time=at;arcs.length=labels.length=tracks.length=targets.length=0;controller.frame(at,.016);}
 const canvas=host.children[0];
 return {controller,canvas,calls,labels,arcs,api,frame,viewport,tracks,targets};
}

test('Geo touching each painted track endpoint preserves its value across the sound panel range',t=>{
 const {canvas,frame,api,viewport,tracks}=fixture(t);
 const values={
  attack:[.005,.014,.5,2],decay:[.02,.29,1.22,2],sustain:[0,.32,.72,1],release:[.03,.68,3.5,5],
  tablePosition:[0,.22,.81,1],tableWarp:[0,.08,.91,1],cutoff:[80,5800,14200,16000],resonance:[.1,.65,7.35,10],
 };
 for(const [width,height] of [[374,764],[1252,720]]){
  Object.assign(viewport,{width,height});
  for(let i=0;i<4;i++){
   for(const [key,points] of Object.entries(values))api.state.sound[key]=points[i];
   frame(0);
   assert.equal(tracks.length,8);
   for(const [n,key] of Object.keys(values).entries()){
    const {x,y,fill,h}=tracks[n],value=values[key][i];
    canvas.emit('down',x+fill,y+h/2);canvas.emit('up',x+fill,y+h/2);
    assert.ok(Math.abs(api.state.sound[key]-value)<1e-7,key+' at '+value);
   }
  }
 }
});

test('Geo grabbing a projected marker preserves frame and warp, including in-flight retargeting',t=>{
 const {canvas,frame,api,viewport,targets,calls}=fixture(t);
 Object.assign(viewport,{width:374,height:764});
 const sound=api.state.sound,before={...sound};
 frame(0);
 const idle=targets[0];
 canvas.emit('down',idle.x,idle.y);canvas.emit('up',idle.x,idle.y);
 assert.deepEqual(sound,before);
 canvas.emit('down',188,130);
 frame(.15);
 const {x,y}=targets[0];
 canvas.emit('down',x+4,y-3,2);
 assert.deepEqual(sound,before);
 canvas.emit('move',x+34,y-3,2);
 assert.ok(sound.tableWarp>before.tableWarp);assert.equal(sound.tablePosition,before.tablePosition);
 const warp=sound.tableWarp;
 canvas.emit('move',x+34,y-28,2);
 assert.equal(sound.tableWarp,warp);assert.ok(sound.tablePosition>before.tablePosition);
 canvas.emit('up',x+34,y-28,2);
 frame(.74);assert.equal(calls.length,0);
 frame(.75);assert.equal(calls.length,1);
 assert.equal(calls[0][3].tablePosition,sound.tablePosition);
 assert.equal(calls[0][3].tableWarp,warp);
 canvas.emit('up',188,130);
});

test('Geo keyboard levels match a root tile without writing the sequence or bypassing a first flight',t=>{
 const {controller,canvas,frame,calls,api}=fixture(t);
 const before=controller.getData(),sound={...api.state.sound,gain:.24};
 api.state.sound=sound;
 const keys=Array.from({length:8},(_,degree)=>({...sound,...controller.keyboardOptions(degree)}));
 assert.deepEqual(controller.getData(),before);
 assert.equal(sound.gain,.24);
 assert.ok(keys.every(k=>k.waveform==='wavetable'&&!k.tableCoefficients&&k.gain===keys[0].gain));
 canvas.emit('down',313,263);canvas.emit('up',313,263);
 frame(.749);assert.equal(calls.length,0);
 frame(.75);assert.equal(calls.length,1);
 const [,id,midi,tile]=calls[0];
 assert.equal(midi,50);
 const level=voice=>{
  const c=(voice.tableCoefficients||wavetableCoefficients)(voice.tablePosition,voice.tableWarp);
  return voice.gain*Math.sqrt(c.real.reduce((s,x,i)=>s+x*x+c.imag[i]**2,0));
 };
 assert.ok(Math.abs(20*Math.log10(level(keys[0])/level(tile)))<3);
 frame(1);assert.deepEqual(calls.at(-1),['off',id]);
 canvas.emit('down',432,263);canvas.emit('cancel',432,263);
 frame(2);assert.equal(calls.length,2);
});

test('Geo a sideways stroke updates one delayed note, then preserves its mix on the recorded step',t=>{
 const {controller,canvas,calls,labels,frame,api}=fixture(t);
 canvas.emit('down',252,313); // Glass. Move 27 px within the same 59.8 px tile.
 canvas.emit('move',279,313);
 frame(.25);
 assert.ok(labels.some(s=>s.includes('IN FLIGHT  0.50s')));
 assert.ok(labels.some(s=>s.includes('GLASS + IRIS')));
 assert.equal(controller.getData().editStep,1);
 canvas.emit('down',960,180,2);canvas.emit('up',960,180,2);
 frame(.749);assert.equal(calls.length,0);
 frame(.75);
 assert.equal(calls[0][0],'on');
 assert.equal(calls[0][2],50+glass.degree);
 assert.ok(labels.some(s=>s.startsWith('RX ')));
 assert.equal(calls[0][3].tablePosition,api.state.sound.tablePosition);
 canvas.emit('move',225,313);canvas.emit('up',225,313);
 assert.deepEqual(calls.map(c=>c[0]),['on','update','off']);
 const saved=controller.getData();
 assert.ok(saved.sequence[0].mix<0);
 controller.setData(saved);
 assert.deepEqual(controller.getData(),saved);
 controller.onStep(0,2);frame(2.75);
 const replay=calls.at(-1);
 assert.equal(replay[0],'pulse');assert.equal(replay[2],calls[0][2]);
 const key=call=>call[3].tableCoefficients(.22,.08).key;
 assert.equal(key(replay),key(calls[1]));assert.notEqual(key(replay),key(calls[0]));
});

test('Geo look-ahead, reduced motion, cancellation and rotation keep the same clock',t=>{
 const {controller,canvas,calls,labels,frame,arcs,api,viewport}=fixture(t);
 api.reducedMotion=true;
 controller.onStep(0,1);frame(.97);
 assert.ok(!labels.some(s=>s.includes('IN FLIGHT')));
 frame(1.2);assert.ok(labels.some(s=>s.includes('IN FLIGHT')));
 assert.deepEqual(arcs,[9,3.2],'only the static destination remains');
 canvas.emit('down',432,264);canvas.emit('cancel',432,264);
 Object.assign(viewport,{width:374,height:764});frame(1.74);
 assert.equal(calls.length,0);
 frame(1.75);frame(3);
 assert.deepEqual(calls.map(c=>c[0]),['pulse']);
 assert.equal(calls[0][4],1.75);
});

test('Geo opening alternates pigment at the same pitch and leaves rests between accents',t=>{
 const {controller,calls,frame}=fixture(t);
 for(let i=0;i<16;i++)controller.onStep(i,i*.125);
 for(let i=0;i<16;i++)frame(i*.125+.75);
 assert.ok(calls.length<16&&calls.length>=8);
 assert.equal(calls[1][2],calls[2][2]);
 assert.notEqual(calls[1][3].tableCoefficients(.22,.08).key,calls[2][3].tableCoefficients(.22,.08).key);
 assert.equal(calls[1][4]-calls[0][4],.25);
 assert.ok(calls[0][3].velocity>calls[1][3].velocity);
});

test('Geo cancelling a stroke restores its notes and keeps independently recorded colours',t=>{
 const {controller,canvas,calls,frame}=fixture(t);
 const before=controller.getData();
 canvas.emit('down',132,110);canvas.emit('move',191,110);canvas.emit('move',218,110);
 canvas.emit('cancel',218,110);
 assert.deepEqual(controller.getData(),before);
 canvas.emit('down',252,313,1);canvas.emit('move',279,313,1);
 canvas.emit('down',432,264,2);canvas.emit('move',457,264,2);canvas.emit('up',457,264,2);
 const second=controller.getData().sequence[1];
 canvas.emit('cancel',279,313,1);frame(1);
 assert.deepEqual(controller.getData().sequence[0],before.sequence[0]);
 assert.deepEqual(controller.getData().sequence[1],second);
 assert.equal(calls.length,1);
 assert.equal(calls[0][2],52);
 assert.equal(calls[0][3].tableCoefficients(.22,.08).key,geoPigment(geoTile(2,0),second.mix).tableCoefficients(.22,.08).key);
});
