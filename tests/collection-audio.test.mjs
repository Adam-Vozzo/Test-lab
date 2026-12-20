import test from 'node:test';
import assert from 'node:assert/strict';
import {CollectionAudio, midiFrequency} from '../collection-audio.js';

function fixture({suspended=false,maxVoices=16,audioSession,resumeMode='normal',useTone=false}={}) {
  let now=1, unblock, timer, clears=0,resumeCalls=0,toneStarts=0;
  const waits=new Set(),states=[];
  const resume = suspended ? new Promise(resolve=>{unblock=resolve;}) : Promise.resolve();
  class Param {
    constructor(value=0) { this.value=value;this.events=[]; }
    setValueAtTime(value,time) { this.value=value;this.events.push({kind:'set',value,time}); }
    linearRampToValueAtTime(value,time) { this.value=value;this.events.push({kind:'ramp',value,time}); }
    setTargetAtTime(value,time,duration) { this.value=value;this.events.push({kind:'target',value,time,duration}); }
    cancelScheduledValues(time) { this.events=this.events.filter(event=>event.time<time); }
  }
  class Node {
    constructor() { this.connections=[];for(const key of ['frequency','detune','gain','Q','pan','threshold','knee','ratio','attack','release','delayTime'])this[key]=new Param(); }
    connect(node) {this.connections.push(node);return node;}
    disconnect() {this.disconnected=true;this.connections=[];}
    start(time) {assert.equal(this.started,undefined);this.started=time;}
    stop(time) {this.stopped=time??now;}
    setPeriodicWave(wave) {this.periodicWave=wave;this.type='custom';}
    getFloatTimeDomainData(array) {array.fill(this.sample??0);}
    getByteFrequencyData(array) {array.fill(this.spectral??0);}
  }
  class Context {
    constructor() { this.state=suspended?'suspended':'running';this.destination=new Node();this.sampleRate=48000;this.nodes=[];this.listeners=new Map(); }
    get currentTime() {return now;}
    createGain() {const node=new Node();this.nodes.push(node);return node;}
    createOscillator() {return this.createGain();}
    createBuffer(channels,length,sampleRate){const data=Array.from({length:channels},()=>new Float32Array(length));return{channels,length,sampleRate,getChannelData:i=>data[i]};}
    createBufferSource(){return this.createGain();}
    createPeriodicWave(real,imag,options) {return {real,imag,options};}
    createBiquadFilter() {return this.createGain();}
    createWaveShaper() {return this.createGain();}
    createStereoPanner() {return this.createGain();}
    createDelay() {return this.createGain();}
    createDynamicsCompressor() {return this.createGain();}
    createAnalyser() {return this.createGain();}
    addEventListener(name,fn) {if(!this.listeners.has(name))this.listeners.set(name,new Set());this.listeners.get(name).add(fn);}
    removeEventListener(name,fn) {this.listeners.get(name)?.delete(fn);}
    emit(name) {for(const fn of [...(this.listeners.get(name)||[])])fn();}
    resume() {resumeCalls++;if(resumeMode==='stalled'||(resumeMode==='gesture'&&resumeCalls===1))return new Promise(()=>{});return(resumeMode==='normal'?resume:Promise.resolve()).then(()=>{if(this.state!=='closed'){this.state='running';this.emit('statechange');}});}
    close() {this.state='closed';this.emit('statechange');return Promise.resolve();}
  }
  const errors=[];
  const context=useTone?new Context():null,Tone=useTone?{getContext:()=>({rawContext:context}),start(){toneStarts++;return context.resume();}}:undefined;
  const audio=new CollectionAudio({AudioContext:useTone?undefined:Context,Tone,audioSession,maxVoices,wallNow:()=>now*1000,setInterval(fn){timer=fn;return 1;},clearInterval(){clears++;},setTimeout(fn){const token={fn};waits.add(token);return token;},clearTimeout(token){waits.delete(token);},onError:e=>errors.push(e),onStateChange:state=>states.push(state)});
  return {audio,errors,states,get now(){return now;},advance(seconds){now+=seconds;timer?.();},at(time){now=time;timer?.();},unblock(){unblock?.();},get clears(){return clears;},get resumeCalls(){return resumeCalls;},get toneStarts(){return toneStarts;},get pendingWaits(){return waits.size;},expire(){for(const token of [...waits])token.fn();},allowResume(){resumeMode='immediate';}};
}

test('unlock is gesture-bound and a released contact cannot sound after pending resume',async()=>{
  const f=fixture({suspended:true}),ready=f.audio.start();
  assert.ok(f.audio.context);assert.ok(f.audio.output);
  f.audio.noteOn('touch',60);f.audio.noteOff('touch');f.unblock();
  assert.equal(await ready,true);assert.deepEqual(f.audio.snapshot().voices,[]);
  await f.audio.dispose();assert.equal(f.clears,1);
});

test('Roses petals retain source expression, independent bed layering and full lifecycle cleanup',async()=>{
  const f=fixture();await f.audio.start();f.audio.configure({waveform:'roses',roseGlass:.72,roseDecay:.56},{replace:true});
  f.audio.noteOn('petal',64,{pan:.4,cutoff:8500});f.audio.noteOn('bed',55,{roseLayer:1});
  const petal=f.audio._voices.find(v=>v.id==='petal'),bed=f.audio._voices.find(v=>v.id==='bed');
  assert.ok(petal.roses&&bed.roses);assert.equal(petal.engine,petal.roses);assert.equal(petal.modulator,null);
  assert.ok(petal.roses.glass[0].gain.gain.value>0);assert.equal(bed.roses.glass[0].gain.gain.value,0);
  const initialAttack=petal.roses.glass[0].anchorTime;f.advance(.8);f.audio.configure({roseWidth:.8,roseGlass:.9});
  assert.equal(petal.roses.glass[0].anchorTime,initialAttack,'Mix/width edits never retrigger glass');
  assert.equal(petal.options.pan,.4);assert.equal(petal.options.cutoff,8500);assert.equal(bed.options.roseLayer,1);
  f.audio.configure({roseDecay:1});assert.ok(petal.roses.glass[0].anchorLevel<.5,'Decay edits continue the existing tail');
  f.audio.noteUpdate('petal',67);assert.ok(Math.abs(petal.roses.glass[0].oscillator.frequency.value-midiFrequency(67)*4)<1e-8);
  f.audio.setPerformance({hold:true});f.audio.noteOff('petal');assert.equal(f.audio.sources.has('petal'),true);
  f.audio.noteOff('bed',{force:true});f.audio.setPerformance({hold:false});f.advance(2);
  assert.equal(f.audio.sources.size,0);assert.equal(f.audio._voices.length,0);
  assert.ok(petal.roses.sources.every(source=>source.stopped!==undefined&&source.disconnected));
  await f.audio.dispose();
});

test('dispose while resume is pending cannot restart synthesis or scheduling',async()=>{
  const f=fixture({suspended:true}),ready=f.audio.start();f.audio.noteOn('touch',60);await f.audio.dispose();f.unblock();
  assert.equal(await ready,false);assert.equal(f.audio.sources.size,0);assert.equal(f.audio.context.state,'closed');assert.equal(f.clears,1);
});

test('an activation-gated pointerdown cannot block a later eligible gesture from resuming',async()=>{
  const f=fixture({suspended:true,resumeMode:'gesture'}),first=f.audio.start();
  f.audio.noteOn('released-before-unlock',60);f.audio.noteOff('released-before-unlock');
  assert.equal(f.resumeCalls,1);assert.equal(f.audio.context.state,'suspended');
  const second=f.audio.start();assert.equal(f.resumeCalls,2,'resume must run synchronously again within the new gesture');
  assert.equal(await second,true);assert.equal(await first,true);assert.deepEqual(f.audio.snapshot().voices,[]);assert.equal(f.pendingWaits,0);
  await f.audio.start();assert.equal(f.resumeCalls,3,'running contexts still receive the gesture-bound platform start');await f.audio.dispose();
});

test('stalled activation has a bounded result and a subsequent gesture can recover',async()=>{
  const f=fixture({suspended:true,resumeMode:'stalled'}),pending=f.audio.start();assert.equal(f.pendingWaits,1);f.expire();
  assert.equal(await pending,false);assert.match(f.audio.lastError.message,/activation/);assert.equal(f.pendingWaits,0);
  f.allowResume();assert.equal(await f.audio.start(),true);assert.equal(f.audio.lastError,null);await f.audio.dispose();
});

test('production Tone platform uses its standardized context and retries its start for every gesture',async()=>{
  const f=fixture({useTone:true,suspended:true,resumeMode:'gesture'}),first=f.audio.start();
  assert.equal(f.toneStarts,1);const second=f.audio.start();assert.equal(f.toneStarts,2);assert.equal(await second,true);assert.equal(await first,true);
  f.audio.noteOn('tone-platform',69);f.advance(.1);assert.equal(f.audio.snapshot().voices[0].id,'tone-platform');await f.audio.dispose();
});

test('music requests playback session type where supported and restores only its own change',async()=>{
  const session={type:'auto'},f=fixture({audioSession:session});await f.audio.start();assert.equal(session.type,'playback');await f.audio.dispose();assert.equal(session.type,'auto');
  const recording={type:'play-and-record'},g=fixture({audioSession:recording});await g.audio.start();assert.equal(recording.type,'play-and-record');await g.audio.dispose();assert.equal(recording.type,'play-and-record');
  const blocked={get type(){return'auto';},set type(value){throw new Error('unsupported');}},h=fixture({audioSession:blocked});assert.equal(await h.audio.start(),true);await h.audio.dispose();
});

test('context interruption clears notes and reports state without automatically replaying them',async()=>{
  const f=fixture();await f.audio.start();f.audio.noteOn('held',60);f.audio.setPerformance({hold:true});f.audio.noteOff('held');
  f.audio.context.state='interrupted';f.audio.context.emit('statechange');assert.deepEqual(f.states,['interrupted']);assert.equal(f.audio.sources.size,0);assert.equal(f.audio.transport.playing,false);
  assert.equal(await f.audio.start(),true);assert.deepEqual(f.audio.snapshot().voices,[]);await f.audio.dispose();
});

test('audio-time envelopes exclude future notes and preserve release tails',async()=>{
  const f=fixture();await f.audio.start();
  f.audio.pulse('step',69,{attack:.1,decay:.1,sustain:.5,release:.2,gain:1},1.1,.4);
  assert.deepEqual(f.audio.snapshot().voices,[]);
  f.at(1.15);let v=f.audio.snapshot().voices[0];assert.equal(v.id,'step');assert.ok(Math.abs(v.level-.5)<1e-8);assert.equal(v.gate,true);
  f.at(1.4);v=f.audio.snapshot().voices[0];assert.equal(v.level,.5);
  f.at(1.6);v=f.audio.snapshot().voices[0];assert.equal(v.gate,false);assert.ok(Math.abs(v.level-.25)<1e-8);
  f.at(1.74);assert.deepEqual(f.audio.snapshot().voices,[]);await f.audio.dispose();
});

test('Hold releases latched contacts independently while physical contacts continue',async()=>{
  const f=fixture();await f.audio.start();f.audio.setPerformance({hold:true});
  f.audio.noteOn('a',60);f.audio.noteOn('b',64);f.advance(.25);f.audio.noteOff('a');
  assert.equal(f.audio.sources.size,2);assert.equal(f.audio.snapshot().voices.filter(v=>v.gate).length,2);
  f.audio.setPerformance({hold:false});assert.equal(f.audio.sources.has('a'),false);assert.equal(f.audio.sources.has('b'),true);
  const voices=f.audio.snapshot().voices;assert.equal(voices.find(v=>v.id==='a').gate,false);assert.equal(voices.find(v=>v.id==='b').gate,true);
  f.audio.noteOff('b');f.advance(1);assert.deepEqual(f.audio.snapshot().voices,[]);await f.audio.dispose();
});

test('arp works while the sequence is paused, follows source IDs, and Hold keeps its note pool',async()=>{
  const f=fixture();await f.audio.start();f.audio.setPerformance({arp:true,hold:true,bpm:120,arpRate:8});
  f.audio.noteOn('low',60,{release:.03});f.audio.noteOn('high',67,{release:.03});f.audio.noteOff('low');f.audio.noteOff('high');
  assert.equal(f.audio.transport.playing,false);f.at(1.02);assert.equal(f.audio.snapshot().voices.find(v=>v.gate)?.id,'low');
  f.at(1.23);f.at(1.27);assert.equal(f.audio.snapshot().voices.find(v=>v.gate)?.id,'high');
  f.audio.setPerformance({hold:false});assert.equal(f.audio.sources.size,0);f.advance(.5);assert.deepEqual(f.audio.snapshot().voices,[]);await f.audio.dispose();
});

test('turning arp off restores sustained physical notes and removes queued arp attacks',async()=>{
  const f=fixture();await f.audio.start();f.audio.setPerformance({arp:true,bpm:220,arpRate:32});f.audio.noteOn('a',60);f.audio.noteOn('b',64);
  assert.ok(f.audio._voices.some(v=>v.start>f.now));f.audio.setPerformance({arp:false});
  assert.equal(f.audio._voices.some(v=>v.kind==='arp'&&v.start>f.now),false);
  assert.equal(f.audio.snapshot().voices.filter(v=>v.kind==='direct'&&v.gate).length,2);
  f.audio.noteOff('a');f.audio.noteOff('b');f.advance(1);assert.deepEqual(f.audio.snapshot().voices,[]);await f.audio.dispose();
});

test('rapid source release cancels every future arp note, including adjacent queued voices',async()=>{
  const f=fixture();await f.audio.start();f.audio.setPerformance({arp:true,bpm:220,arpRate:32});f.audio.noteOn('a',60);
  assert.ok(f.audio._voices.filter(v=>v.id==='a'&&v.start>f.now).length>=2);
  f.audio.noteOff('a');assert.equal(f.audio._voices.filter(v=>v.id==='a').length,0);f.advance(.2);assert.deepEqual(f.audio.snapshot().voices,[]);await f.audio.dispose();
});

test('source reuse has a fresh envelope and updates only the corresponding live identity',async()=>{
  const f=fixture();await f.audio.start();f.audio.noteOn('a',60);f.audio.noteOn('b',67);f.advance(.25);
  f.audio.noteOff('a');f.audio.noteOn('a',72,{ratio:3,index:2});f.audio.noteUpdate('a',74,{pan:.7});f.advance(.03);
  const active=f.audio.snapshot().voices.filter(v=>v.gate);assert.equal(active.find(v=>v.id==='a').midi,74);assert.equal(active.find(v=>v.id==='b').midi,67);
  const current=f.audio._voices.find(v=>v.id==='a'&&v.releaseAt===null);assert.equal(current.modulation.gain.value,midiFrequency(74)*2);assert.equal(current.pan.pan.value,.7);await f.audio.dispose();
});

test('transport look-ahead schedules audio but visual step follows actual audio time',async()=>{
  const f=fixture();await f.audio.start();const scheduled=[];
  f.audio.setTransport({playing:true,bpm:120,onStep(step,when){scheduled.push({step,when});f.audio.pulse('seq-'+step,60+step,{release:.08},when,.04);}});
  assert.equal(scheduled[0].when,1.008);assert.deepEqual(f.audio.snapshot().voices,[]);
  f.at(1.08);assert.equal(scheduled.at(-1).step,1);assert.equal(f.audio.snapshot().step,0);
  f.at(1.14);assert.equal(f.audio.snapshot().step,1);
  f.audio.noteOn('held',48);f.audio.setTransport({playing:false});assert.equal(f.audio.snapshot().voices.find(v=>v.id==='held').gate,true);
  assert.equal(f.audio._voices.some(v=>v.kind==='sequence'&&v.start>f.now),false);f.advance(.8);assert.deepEqual(f.audio.snapshot().voices.map(v=>v.id),['held']);await f.audio.dispose();
});

test('clock interruption skips missed beats without scheduling a burst',async()=>{
  const f=fixture();await f.audio.start();const events=[];f.audio.setTransport({playing:true,bpm:112,onStep:(step,when)=>events.push({step,when})});
  const count=events.length;f.advance(20);assert.equal(events.length,count+1);assert.ok(events.at(-1).when>f.now);await f.audio.dispose();
});

test('configure changes live FM/filter/shape while preserving voice and contact provenance',async()=>{
  const f=fixture();await f.audio.start();f.audio.noteOn('held',57,{index:0});f.advance(.3);
  const before=f.audio._voices[0];f.audio.configure({ratio:3,index:2,cutoff:1800,resonance:5,waveform:'sawtooth',crush:.8});
  assert.strictEqual(f.audio._voices[0],before);assert.equal(before.carrier.type,'sawtooth');assert.equal(before.filter.frequency.value,1800);assert.equal(before.filter.Q.value,5);assert.equal(before.modulator.frequency.value,midiFrequency(57)*3);assert.equal(before.modulation.gain.value,midiFrequency(57)*2);assert.ok(before.shaper.curve instanceof Float32Array);
  f.audio.setPerformance({arp:true});f.advance(.02);assert.ok(f.audio._voices.some(v=>v.kind==='arp'&&v.options.index===2));await f.audio.dispose();
});

test('zero-crush voices physically bypass the optional waveshaper and reconnect safely when edited',async()=>{
  const f=fixture();await f.audio.start();f.audio.noteOn('plain',60,{crush:0});const v=f.audio._voices[0];
  assert.deepEqual(v.filter.connections,[v.amp]);assert.deepEqual(v.shaper.connections,[]);
  f.audio.configure({crush:.7});assert.deepEqual(v.filter.connections,[v.shaper]);assert.deepEqual(v.shaper.connections,[v.amp]);
  f.audio.configure({crush:0});assert.deepEqual(v.filter.connections,[v.amp]);assert.deepEqual(v.shaper.connections,[]);await f.audio.dispose();
});

test('replacing an instrument sound resets effects omitted by the incoming instrument',async()=>{
  const f=fixture();await f.audio.start();f.audio.configure({waveform:'square',crush:.9,echo:.5,feedback:.6,delayTime:.8,index:8,customOldField:123});
  f.audio.configure({waveform:'sine',index:1.2},{replace:true});f.audio.noteOn('new',60);
  const voice=f.audio._voices[0];assert.equal(voice.options.waveform,'sine');assert.equal(voice.options.index,1.2);assert.equal(voice.options.crush,0);assert.equal(voice.shaper.curve,null);
  assert.equal(f.audio.sound.echo,.08);assert.equal(f.audio.sound.feedback,.18);assert.equal(f.audio.sound.delayTime,.23);assert.equal(f.audio.sound.customOldField,undefined);
  assert.equal(f.audio._wet.gain.value,.08);assert.equal(f.audio._feedback.gain.value,.18);assert.equal(f.audio._delay.delayTime.value,.23);
  f.audio.configure({ratio:3});assert.equal(f.audio.sound.index,1.2);assert.equal(voice.options.ratio,3);await f.audio.dispose();
});

test('gates preserve the attack and decay leading into release, including live changes',async()=>{
  const f=fixture();await f.audio.start();
  for (const gate of [.1875,.45,.55,.75,1]) {
    const v=f.audio.pulse('birth',64,{attack:.45,decay:.3,sustain:.75,release:2.2},1.06,gate);
    const check=()=>{
      const segment=v.amp.gain.events.find(e=>e.time===v.releaseAt);
      assert.equal(segment.kind,'ramp');
      assert.ok(Math.abs(segment.value-f.audio._heldLevel(v,v.releaseAt)*v.peak)<1e-8);
      assert.equal(v.amp.gain.events.at(-1).value,0);
    };
    check();f.audio._updateVoice(v,64,{...v.options,gain:.37});check();
  }
  await f.audio.dispose();
});

test('sixteen generations of scheduled five-note births survive two held notes and long tails',async()=>{
  const f=fixture();await f.audio.start();
  f.audio.noteOn('left',48);f.audio.noteOn('right',52);
  for(let generation=0;generation<16;generation++){
    const when=f.now+.06;
    const chord=Array.from({length:5},(_,i)=>f.audio.pulse('birth-'+i,55+i,{attack:.45,release:2.2},when,.1875));
    assert.ok(chord.every(v=>f.audio._voices.includes(v)));
    assert.ok(f.audio._voices.length<=16);
    assert.ok(f.audio._fading.size<=5);
    f.advance(.10);
    assert.equal(f.audio._fading.size,0);
    const active=f.audio.snapshot().voices.filter(v=>v.gate&&v.level>0);
    assert.deepEqual(active.map(v=>v.id),['left','right','birth-0','birth-1','birth-2','birth-3','birth-4']);
    f.advance(60/112/2-.10);
  }
  f.audio.panic();assert.equal(f.audio._fading.size,0);await f.audio.dispose();
});

test('a sequencer cannot displace fingers when every voice is held',async()=>{
  const f=fixture({maxVoices:2});await f.audio.start();
  f.audio.noteOn('one',55);f.audio.noteOn('two',60);
  assert.equal(f.audio.pulse('auto',63,{},f.now+.05),null);
  assert.deepEqual(f.audio.snapshot().voices.map(v=>v.id),['one','two']);
  await f.audio.dispose();
});

test('voice allocation is bounded and stolen oscillators disconnect',async()=>{
  const f=fixture({maxVoices:4});await f.audio.start();const original=f.audio.pulse('old',60,{release:4},1,.1);f.advance(.2);
  for(let i=0;i<12;i++)f.audio.noteOn('touch-'+i,60+i);
  assert.equal(f.audio._voices.length,4);assert.equal(original.disposed,true);assert.ok(original.nodes.every(n=>n.disconnected));
  f.audio.panic();assert.equal(f.audio.sources.size,0);assert.deepEqual(f.audio.snapshot().voices,[]);assert.equal(f.audio.output.gain.value,0);
  f.audio.noteOn('new',60);assert.equal(f.audio.output.gain.value,1);await f.audio.dispose();
});

test('repeated Hold touches with new pointer IDs keep the latched note pool bounded',async()=>{
  const f=fixture({maxVoices:4});await f.audio.start();f.audio.setPerformance({hold:true});
  f.audio.noteOn('physical',48);
  for(let i=0;i<30;i++){f.audio.noteOn('touch-'+i,60+i%12);f.audio.noteOff('touch-'+i);f.advance(.03);}
  assert.equal(f.audio.sources.size,4);assert.equal(f.audio.sources.has('physical'),true);assert.equal(f.audio.sources.has('touch-0'),false);assert.equal(f.audio.sources.has('touch-29'),true);
  f.audio.setPerformance({hold:false});assert.deepEqual([...f.audio.sources.keys()],['physical']);await f.audio.dispose();
});

test('meter reads actual post-master output, including external engines, independently of voice count',async()=>{
  const f=fixture();await f.audio.start();f.audio._analyser.sample=.125;f.audio._analyser.spectral=128;
  let snapshot=f.audio.snapshot();assert.equal(snapshot.voices.length,0);assert.equal(snapshot.rms,.125);assert.ok(Math.abs(snapshot.frequency[10]-128/255)<1e-7);
  f.audio.noteOn('a',60);f.audio._analyser.sample=0;snapshot=f.audio.snapshot();assert.equal(snapshot.rms,0);
  assert.ok(f.audio.output.connections.includes(f.audio._eqLow));assert.ok(f.audio._eqHigh.connections.includes(f.audio._compressor));assert.ok(f.audio._master.connections.includes(f.audio._analyser));assert.ok(f.audio._master.connections.includes(f.audio.context.destination));assert.deepEqual(f.audio._analyser.connections,[],'the analyser is never in the speaker path');await f.audio.dispose();
});

test('wavetable edits replace the held periodic waveform without stealing its voice or FM graph',async()=>{
  const f=fixture();await f.audio.start();f.audio.noteOn('table',60,{waveform:'wavetable',tablePosition:0,tableWarp:0});const voice=f.audio._voices[0],wave=voice.carrier.periodicWave;
  assert.equal(voice.carrier.type,'custom');assert.equal(wave.options.disableNormalization,true);assert.equal(wave.real[0],0);assert.equal(wave.imag[0],0);
  f.audio.configure({tablePosition:.6,tableWarp:.8});assert.strictEqual(f.audio._voices[0],voice);assert.notStrictEqual(voice.carrier.periodicWave,wave);assert.equal(voice.carrier.frequency.value,midiFrequency(60));
  for(let i=0;i<90;i++)f.audio.configure({tablePosition:i/90});assert.ok(f.audio._periodicWaves.size<=64);
  f.audio.configure({waveform:'triangle'});assert.equal(voice.carrier.type,'triangle');await f.audio.dispose();assert.equal(f.audio._periodicWaves.size,0);
});

test('EQ processes oscillator and external output before both the dry and echo paths and resets on switch',async()=>{
  const f=fixture();await f.audio.start();const a=f.audio;
  assert.deepEqual(a.output.connections,[a._eqLow]);assert.deepEqual(a._eqLow.connections,[a._eqMid]);assert.deepEqual(a._eqMid.connections,[a._eqHigh]);assert.ok(a._eqHigh.connections.includes(a._delay));
  a.configure({eqLowGain:12,eqMidGain:-9,eqMidFreq:2400,eqMidQ:3,eqHighGain:99});assert.equal(a._eqLow.gain.value,12);assert.equal(a._eqMid.gain.value,-9);assert.equal(a._eqMid.frequency.value,2400);assert.equal(a._eqMid.Q.value,3);assert.equal(a._eqHigh.gain.value,18);
  a.configure({waveform:'sine'},{replace:true});assert.equal(a._eqLow.gain.value,0);assert.equal(a._eqMid.gain.value,0);assert.equal(a._eqHigh.gain.value,0);await a.dispose();assert.ok(a._eqLow.disconnected);
});

test('cancelled contacts bypass Hold and cancel future arp voices without releasing other sources',async()=>{
 const f=fixture();await f.audio.start();f.audio.setPerformance({hold:true,arp:true,bpm:120});
 f.audio.noteOn('cancelled',60);f.audio.noteOn('latched',64);f.audio.noteOff('latched');f.audio.noteOn('physical',67);f.advance(.2);
 f.audio.noteOff('cancelled',{force:true});assert.equal(f.audio.sources.has('cancelled'),false);assert.equal(f.audio.sources.get('latched').physical,false);assert.equal(f.audio.sources.get('physical').physical,true);
 const time=f.audio.now;f.advance(.6);assert.ok(f.audio._voices.filter(v=>v.id==='cancelled').every(v=>v.start<=time&&v.releaseAt!==null));assert.ok(f.audio.sources.has('latched'));assert.ok(f.audio.sources.has('physical'));await f.audio.dispose();
});

test('eligible ending gesture auditions an unheard completed tap without starting transport',async()=>{
 const f=fixture({suspended:true,resumeMode:'gesture'}),first=f.audio.start();f.audio.noteOn('first-tap',60,{attack:.01,release:.15});
 const ending=f.audio.start({completeGesture:true});f.audio.noteOff('first-tap');assert.equal(f.audio.sources.size,0);
 assert.equal(await ending,true);assert.equal(await first,true);assert.equal(f.audio._voices.length,1);assert.equal(f.audio._voices[0].kind,'pulse');assert.equal(f.audio.transport.playing,false);assert.ok(f.audio._voices[0].releaseAt-f.audio.now<=.16);f.advance(.5);assert.equal(f.audio.snapshot().voices.length,0);await f.audio.dispose();
});

test('an eligible tap released in its first audio quantum still produces a bounded audible attack',async()=>{
 const f=fixture();await f.audio.start();f.audio.configure({waveform:'roses',attack:.02,release:.15});
 f.audio.noteOn('quantum-tap',64);assert.equal(f.audio._voices[0].start,f.audio.now);
 const ending=f.audio.start({completeGesture:true});f.audio.noteOff('quantum-tap');await ending;
 assert.equal(f.audio.sources.size,0);assert.equal(f.audio.transport.playing,false);
 const audition=f.audio._voices.find(voice=>voice.kind==='pulse');assert.ok(audition);
 assert.ok(audition.releaseAt-audition.start>=.07&&audition.releaseAt-audition.start<=.16);
 f.advance(.03);assert.ok(f.audio.snapshot().voices.some(voice=>voice.id==='quantum-tap'&&voice.level>0));
 f.advance(.5);assert.equal(f.audio._voices.length,0);await f.audio.dispose();
 const cancelled=fixture();await cancelled.audio.start();cancelled.audio.noteOn('cancel',64);
 const eligible=cancelled.audio.start({completeGesture:true});cancelled.audio.noteOff('cancel',{force:true});await eligible;
 assert.equal(cancelled.audio._voices.some(voice=>voice.kind==='pulse'),false);await cancelled.audio.dispose();
});

test('completed tap activation expires and cancellation, panic and source reuse cannot replay it',async()=>{
 for(const action of ['cancel','panic','reuse','expire']){
  const f=fixture({suspended:true});const first=f.audio.start();f.audio.noteOn('tap',60);const ending=f.audio.start({completeGesture:true});f.audio.noteOff('tap');assert.equal(f.audio._completedTaps.size,1);
  if(action==='cancel')f.audio.noteOff('tap',{force:true});if(action==='panic')f.audio.panic();if(action==='reuse'){f.audio.noteOn('tap',67);f.audio.noteOff('tap',{force:true});}if(action==='expire')f.advance(.2);
  f.unblock();await Promise.all([first,ending]);assert.equal(f.audio._completedTaps.size,0);assert.equal(f.audio._voices.length,0,action);await f.audio.dispose();
 }
});

test('output priming occurs synchronously before gesture resume and remains bounded until unlock',async()=>{
 const f=fixture({useTone:true,suspended:true,resumeMode:'stalled'}),first=f.audio.start();
 assert.equal(f.toneStarts,1);assert.equal(f.audio._primerSources.size,1);assert.equal([...f.audio._primerSources][0].started,0);assert.equal([...f.audio._primerSources][0].buffer.length,1);
 const second=f.audio.start(),third=f.audio.start();assert.equal(f.audio._primerSources.size,2);const disposed=f.audio.dispose();assert.equal(f.audio._primerSources.size,0);await disposed;assert.deepEqual(await Promise.all([first,second,third]),[false,false,false]);
});

test('Relay routes a bounded modal bank through the common output and preserves live contact identity',async()=>{
 const f=fixture({maxVoices:4});await f.audio.start();f.audio.configure({waveform:'resonator',material:.32,damping:.38,brightness:.58,strike:.28,excitation:.22,gain:.78});
 f.audio.noteOn('tine',60);const v=f.audio._voices[0];assert.ok(v.resonator);assert.equal(v.modulator,null);assert.equal(v.resonator.modes.length,6);
 assert.deepEqual(v.resonator.output.connections,[v.filter]);assert.deepEqual(v.pan.connections,[f.audio.output]);
 assert.equal(v.nodes.length,18);assert.ok(v.resonator.modes.every(m=>m.oscillator.started===1));
 f.advance(.2);f.audio.noteUpdate('tine',64,{material:.9,damping:.7,excitation:.6,pan:.5});
 assert.strictEqual(f.audio._voices[0],v);assert.equal(v.midi,64);assert.equal(v.pan.pan.value,.5);
 assert.equal(v.resonator.modes[0].oscillator.frequency.value,midiFrequency(64));
 for(let i=0;i<24;i++)f.audio.noteOn('latched-'+i,48+i);
 assert.equal(f.audio._voices.length,4);assert.equal(f.audio.sources.size,4);assert.ok(v.disposed);assert.ok(v.nodes.every(n=>n.disconnected));
 const remaining=[...f.audio._voices];await f.audio.dispose();assert.ok(remaining.every(v=>v.nodes.every(n=>n.disconnected)));
});

test('Relay supports Hold, independent arp provenance, cancelled future notes and scheduled modal release',async()=>{
 const f=fixture();await f.audio.start();f.audio.configure({waveform:'resonator',release:.08});f.audio.setPerformance({hold:true});
 f.audio.noteOn('a',60);f.audio.noteOff('a');assert.equal(f.audio.sources.get('a').physical,false);assert.equal(f.audio.snapshot().voices[0].gate,true);
 f.audio.setPerformance({arp:true,bpm:220,arpRate:32});f.audio.noteOn('b',67);f.audio.noteOff('b');f.advance(.06);
 assert.ok(f.audio._voices.some(v=>v.kind==='arp'&&v.resonator));assert.ok(f.audio._voices.some(v=>v.start>f.now));
 f.audio.noteOff('a',{force:true});assert.equal(f.audio._voices.some(v=>v.id==='a'&&v.start>f.now),false);assert.ok(f.audio.sources.has('b'));
 f.audio.setPerformance({hold:false});f.advance(.3);assert.equal(f.audio.sources.size,0);assert.equal(f.audio._voices.length,0);
 const pulse=f.audio.pulse('scheduled',72,{release:.1},f.now+.2,.1);assert.ok(pulse.resonator.modes.every(m=>m.oscillator.stopped===pulse.stopAt));
 assert.equal(f.audio.snapshot().voices.length,0);f.advance(.24);assert.equal(f.audio.snapshot().voices[0].id,'scheduled');f.advance(.25);assert.equal(f.audio._voices.length,0);await f.audio.dispose();
});


test('Receiver shares its finite noise buffer while keeping independent voices and live expression',async()=>{
 const f=fixture({maxVoices:4});await f.audio.start();f.audio.configure({waveform:'receiver',sideband:.34,spread:.22,air:.045,drift:.22,bandwidth:.68});
 f.audio.noteOn('left',55,{pan:-.5,bandwidth:.3});f.audio.noteOn('right',62,{pan:.5,bandwidth:.8});
 const [a,b]=f.audio._voices;assert.ok(a.receiver&&b.receiver);assert.equal(a.modulator,null);assert.equal(a.nodes.length,18);
 assert.equal(a.receiver.tones.length,3);assert.equal(a.receiver.sources.length,5);assert.ok(a.receiver.sources.every(s=>s.started===1));
 const noise=a.receiver.sources.at(-1);assert.strictEqual(noise.buffer,b.receiver.sources.at(-1).buffer);assert.equal(noise.buffer.length,96000);
 const samples=noise.buffer.getChannelData(0);assert.ok(samples.every(Number.isFinite));assert.ok(Math.abs(samples.reduce((s,v)=>s+v,0)/samples.length)<1e-7);
 assert.deepEqual(a.receiver.output.connections,[a.filter]);assert.deepEqual(a.pan.connections,[f.audio.output]);
 f.advance(.2);f.audio.noteUpdate('left',59,{bandwidth:.95,air:.3});assert.strictEqual(f.audio._voices[0],a);assert.equal(a.carrier.frequency.value,midiFrequency(59));assert.equal(a.options.pan,-.5);assert.equal(b.options.bandwidth,.8);
 f.audio.configure({spread:.6});assert.equal(a.options.bandwidth,.95);assert.equal(a.options.pan,-.5);assert.equal(b.options.pan,.5);
 for(let i=0;i<20;i++)f.audio.noteOn('pressure-'+i,48+i);assert.equal(f.audio._voices.length,4);assert.ok(a.disposed&&a.nodes.every(n=>n.disconnected));
 const remaining=[...f.audio._voices];await f.audio.dispose();assert.ok(remaining.every(v=>v.receiver.sources.every(s=>s.stopped!==undefined)&&v.nodes.every(n=>n.disconnected)));
});

test('Receiver Hold, arp, scheduled onset and cancellation own every noise and tonal source',async()=>{
 const f=fixture();await f.audio.start();f.audio.configure({waveform:'receiver',release:.08});f.audio.setPerformance({hold:true});
 f.audio.noteOn('a',55);f.audio.noteOff('a');assert.equal(f.audio.sources.get('a').physical,false);assert.equal(f.audio.snapshot().voices[0].gate,true);
 f.audio.setPerformance({arp:true,bpm:220,arpRate:32});f.audio.noteOn('b',62);f.audio.noteOff('b');f.advance(.06);
 assert.ok(f.audio._voices.some(v=>v.kind==='arp'&&v.receiver));f.audio.noteOff('a',{force:true});assert.equal(f.audio._voices.some(v=>v.id==='a'&&v.start>f.now),false);assert.ok(f.audio.sources.has('b'));
 f.audio.setPerformance({hold:false});f.advance(.3);assert.equal(f.audio.sources.size,0);assert.equal(f.audio._voices.length,0);
 const voice=f.audio.pulse('future',67,{release:.1},f.now+.2,.1);assert.ok(voice.receiver.sources.every(s=>s.stopped===voice.stopAt));assert.equal(f.audio.snapshot().voices.length,0);
 f.advance(.24);assert.equal(f.audio.snapshot().voices[0].id,'future');f.advance(.25);assert.equal(f.audio._voices.length,0);assert.ok(voice.nodes.every(n=>n.disconnected));await f.audio.dispose();
});

test('a fast strum gates each crossing once and cancels pending starts even after pointerup',async()=>{
 const {audio}=fixture();await audio.start();
 audio.noteOn('a',62,{when:1.03,minGate:.09});
 audio.noteOn('b',67,{when:5,minGate:.08});
 audio.noteOff('a');audio.noteOff('b');
 const [a,b]=audio._voices;
 assert.equal(audio._voices.length,2);assert.equal(audio._completedTaps.size,0);
 assert.equal(a.start,1.03);assert.equal(a.releaseAt,1.12);assert.equal(b.start,1.12);
 assert.equal(audio.sources.size,0);assert.equal(audio.snapshot().voices.length,0);
 audio.noteOff('b',{force:true});assert.ok(b.disposed);assert.equal(audio._voices.length,1);
 await audio.dispose();
});

test('a strum honours Hold until release and leaves the Arp clock in charge',async()=>{
 const f=fixture(),{audio}=f;await audio.start();
 audio.setPerformance({hold:true});audio.noteOn('a',63,{when:1.05,minGate:.08});audio.noteOff('a');
 f.advance(.15);assert.equal(audio._voices[0].releaseAt,null);assert.equal(audio.sources.get('a').physical,false);
 audio.setPerformance({hold:false,arp:true});
 audio.noteOn('b',64,{when:1.25,minGate:.4});
 const voice=audio._voices.find(v=>v.id==='b');
 assert.equal(voice.kind,'arp');assert.equal(voice.start,f.now+.005);
 audio.noteOff('b',{force:true});assert.ok(voice.disposed);
 await audio.dispose();
});

test('an instrument can supply its own wavetable coefficients on attack and updates',async()=>{
 const {audio}=fixture();await audio.start();
 const tableCoefficients=(p,w)=>({key:'test/'+p+'/'+w,real:new Float32Array(2),imag:new Float32Array([0,p])});
 audio.noteOn('a',60,{waveform:'wavetable',tableCoefficients,tablePosition:.5});
 const v=audio._voices[0];assert.equal(v.waveKey,'test/0.5/0');
 audio.noteUpdate('a',61,{tablePosition:.75});assert.equal(v.carrier.periodicWave.imag[1],.75);
 audio.noteOn('b',60,{waveform:'wavetable',tablePosition:.75});assert.notEqual(audio._voices[1].waveKey,v.waveKey);
 await audio.dispose();
});

test('switching cancels unheard starts, fades a sounding contact, and clears delay before waking',async()=>{
  const f=fixture(),{audio}=f;await audio.start();
  audio.noteOn('held',57);f.advance(.2);
  const [held]=audio._voices,old=audio._delay;
  const queued=audio.pulse('late',60,{},f.now+.2);
  const envelope=held.amp.gain.events.slice();
  audio.panic({fade:true});
  assert.ok(queued.disposed);assert.equal(audio.sources.size,0);
  assert.deepEqual(audio.snapshot().voices,[]);assert.ok(!held.disposed);
  assert.deepEqual(held.amp.gain.events,envelope);
  assert.deepEqual(held.fade.gain.events.at(-1),{kind:'ramp',value:0,time:f.now+.008});
  const priorDelay=old.delayTime.events.slice();
  audio.configure({delayTime:.42},{replace:true});
  assert.deepEqual(old.delayTime.events,priorDelay);
  audio.noteOn('new',64);assert.ok(old.disconnected);assert.notEqual(old,audio._delay);
  assert.equal(audio._delay.delayTime.value,.42);
  f.advance(.012);assert.ok(held.disposed);assert.equal(audio._fading.size,0);
  assert.equal(audio.snapshot().voices[0].id,'new');
  await audio.dispose();
});

test('output trim level-matches an instrument ahead of the compressor and survives mute',async()=>{
  const f=fixture();f.audio.setOutputTrim(6);await f.audio.start();
  const gain=f.audio.output.gain,last=()=>gain.events?.at(-1)?.value??gain.value;
  assert.ok(Math.abs(gain.value-10**(6/20))<1e-6||Math.abs(last()-10**(6/20))<1e-6);
  f.audio.setOutputTrim(-6);assert.ok(Math.abs(last()-10**(-6/20))<1e-6);
  f.audio.panic();assert.equal(last(),0);f.audio.setOutputTrim(-6);assert.equal(last(),0);
  f.audio.setOutputTrim(99);assert.ok(Math.abs(f.audio._trim-10**(24/20))<1e-6);
  await f.audio.dispose();
});
