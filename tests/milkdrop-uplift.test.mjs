import test from 'node:test';
import assert from 'node:assert/strict';
import {definition, milkdropOrbit, milkdropSequence, milkdropTouch, mount} from '../instruments/milkdrop.js';

const intervals = {
  dorian:[0,2,3,5,7,9,10], minor:[0,2,3,5,7,8,10], major:[0,2,4,5,7,9,11],
  pentatonic:[0,3,5,7,10], chromatic:Array.from({length:12},(_,i)=>i)
};
function point(sector,radius,w=900,h=600){
  const a=sector*Math.PI/4,r=radius*Math.min(w,h);
  return [.5+Math.sin(a)*r/w,.5-Math.cos(a)*r/h];
}

test('Orbit is circular in screen space with slack at the seam, hub and spread boundary',()=>{
  for(const [w,h] of [[1252,720],[374,764],[828,318]]){
    const at=(s,r,prev)=>milkdropOrbit(...point(s,r,w,h),w,h,prev);
    for(let i=0;i<8;i++){
      assert.equal(at(i,.2).sector,i);
      assert.equal(at(i,.2).outer,false);
      assert.equal(at(i,.36).outer,true);
    }
    const left=at(7,.2),top=at(0,.36);
    assert.equal(at(7.54,.2,left).sector,7);
    assert.equal(at(7.62,.2,left).sector,0);
    assert.equal(at(7.46,.2,top).sector,0);
    assert.equal(at(7.38,.2,top).sector,7);
    assert.equal(at(4,.01,left).sector,7);
    assert.equal(at(4,.01).sector,0);
    assert.equal(at(0,.29,left).outer,false);
    assert.equal(at(0,.27,top).outer,true);
  }
});

// Exercise the real bindPointers path with a Canvas fallback and a manual clock.
function host(t){
  const before={window:globalThis.window,document:globalThis.document};
  const labels=[],context=new Proxy({fillText(text){labels.push(text);}}, {get:(v,k)=>v[k]??(()=>{})});
  class Element {
    style={};classList={add(){}};nodes=[];selectors=new Map();attrs={};events={};
    setAttribute(k,v){this.attrs[k]=v;}
    append(node){this.nodes.push(node);}
    getBoundingClientRect(){return {left:0,top:0,width:900,height:600};}
    querySelector(k){if(!this.selectors.has(k))this.selectors.set(k,new Element());return this.selectors.get(k);}
    getContext(kind){return kind==='2d'?context:null;}
    addEventListener(k,fn){this.events[k]=fn;}
    removeEventListener(){}remove(){}replaceWith(){}focus(){}
    emit(type,id,x=0,y=0){
      this.events[type]({pointerType:'touch',pointerId:id,clientX:x*900,clientY:y*600,preventDefault(){}});
    }
  }
  globalThis.window={devicePixelRatio:1};
  globalThis.document={createElement:()=>new Element()};
  const state={sound:{...definition.defaultSound},appearance:{...definition.defaultAppearance,morphSeconds:.25,cycleSeconds:8},
    root:50,scale:'dorian',hold:false,arp:false,bpm:120};
  const sources=new Map(),events=[],sequence=[];
  const api={state,reducedMotion:false,save(){},noteName:midi=>'pitch '+midi,
    quantize(d,o=0){
      const steps=intervals[state.scale];
      return state.root+steps[d%steps.length]+12*(o+Math.floor(d/steps.length));
    },
    noteOn(id,midi,s){sources.set(id,midi);events.push({type:'on',id,midi,s});},
    noteUpdate(id,midi,s){assert.ok(sources.has(id));sources.set(id,midi);events.push({type:'update',id,midi,s});},
    noteOff(id){if(!state.hold)sources.delete(id);events.push({type:'off',id});},
    noteCancel(id){sources.delete(id);events.push({type:'cancel',id});},
    audio:{sources,snapshot:()=>({rms:0,voices:[]}),pulse:(id,midi,s,when,duration)=>sequence.push({id,midi,s,when,duration})}
  };
  const root=new Element(),controller=mount(root,api),wrapper=root.nodes[0],canvas=wrapper.nodes.at(-1);
  const button=wrapper.querySelector('[data-milkdrop-action=orbit]');
  const input=(...args)=>canvas.emit(...args);
  const preset=id=>{
    const picker=wrapper.querySelector('[data-milkdrop-preset]');picker.value=id;picker.emit('change');
  };
  const run=(frames=3)=>{for(let i=0;i<frames;i++){labels.length=0;controller.frame(0,.1);}};
  t.after(()=>{controller.destroy();Object.assign(globalThis,before);});
  return {api,state,controller,button,input,preset,run,sources,events,sequence,labels};
}

test('Only a settled, opted-in orbit accepts new polar gestures. Each held finger keeps its own mapping',t=>{
  const {state,controller,button,input,preset,run,sources,events,labels}=host(t);
  const xy=point(0,.2),right=point(2,.36);
  assert.ok(button.hidden);
  input('pointerdown',1,...xy);
  preset('orbital-ink');
  assert.equal(button.hidden,false);
  button.emit('click');
  assert.equal(button.attrs['aria-pressed'],'false');
  assert.equal(button.attrs['aria-busy'],'true');
  input('pointerdown',2,...xy);
  run();
  assert.equal(button.attrs['aria-pressed'],'true');
  assert.equal(button.attrs['aria-busy'],'false');
  assert.deepEqual([...sources.values()],[62,62]);
  assert.equal(events.length,2);
  assert.ok(labels.some(s=>s.includes('CIRCLE')));
  input('pointerdown',3,...xy);
  assert.deepEqual([...sources.values()],[62,62,50]);
  for(const id of [1,2,3])input('pointermove',id,...right);
  assert.deepEqual([...sources.values()],[67,67,65]);
  assert.equal(events.at(-1).type,'on');
  assert.equal(events[2].id,events.at(-1).id);
  assert.equal(events[3].s.cutoff,milkdropTouch(...right).cutoff);
  assert.ok(events.at(-1).s.index>events[2].s.index);
  const count=events.length;
  state.appearance.autoCycle=true;controller.update('autoCycle','appearance');run(84);
  assert.equal(button.hidden,true);
  assert.equal(controller.getData().lastPreset,'magnetic-loops');
  assert.equal(events.length,count);
  assert.deepEqual([...sources.values()],[67,67,65]);
  input('pointerdown',4,...xy);
  assert.equal(events.at(-1).midi,62);
  input('pointermove',3,...point(4,.36));
  assert.equal(events.at(-1).midi,74);
  state.hold=true;
  input('pointerup',3);
  input('pointercancel',4);input('lostpointercapture',4);
  assert.equal(events.filter(e=>e.type==='cancel').length,1);
  state.root=51;controller.update('root','performance');
  assert.deepEqual([...sources.values()],[68,68,75]);
  controller.cancel();assert.equal(sources.size,0);
  input('pointermove',1,...right);assert.equal(sources.size,0);
});

test('Saved Orbit chords respect scale and reduced motion, and leave retriggering to Arp',t=>{
  const {api,state,controller,button,input,preset,run,events,labels}=host(t);
  api.reducedMotion=true;
  preset('magnetic-loops');
  const old={version:1,lastPreset:'magnetic-loops'};
  for(const data of [old,{...old,orbitChords:'true'}]){
    controller.setData(data);
    input('pointerdown',1,...point(0,.2));
    assert.equal(events.at(-1).midi,62);
    input('pointerup',1);
  }
  button.emit('click');
  const saved=JSON.parse(JSON.stringify(controller.getData()));
  assert.deepEqual(saved,{...old,orbitChords:true});
  controller.setData(old);controller.setData(saved);
  for(const scale of Object.keys(intervals)){
    state.scale=scale;
    const third=scale==='major'?4:3,seventh=scale==='major'?11:10;
    for(const [radius,notes] of [[.2,[0,third,7,seventh,12,seventh,7,third]],[.36,[0,7,12+third,12+seventh,24,19,12+third,seventh]]]){
      const start=events.length;
      for(let i=0;i<8;i++)input(i?'pointermove':'pointerdown',2,...point(i,radius));
      assert.deepEqual(events.slice(start).map(e=>e.midi-50),notes);
      assert.ok(events.slice(start).every(e=>e.type==='on'));
      input('pointercancel',2);
    }
  }
  state.arp=true;
  input('pointerdown',3,...point(0,.2));input('pointermove',3,...point(2,.2));run();
  assert.equal(events.at(-1).type,'update');
  assert.ok(labels.includes('pitch 57'));
  state.appearance.showReadout=false;run(1);assert.deepEqual(labels,[]);
  state.appearance.autoCycle=true;controller.update('autoCycle','appearance');run(82);
  assert.equal(controller.getData().lastPreset,'magnetic-loops');
});

test('Refraction opens with a sustained pedal and articulated replies at the supplied audio times',t=>{
  const {state,controller,sequence}=host(t);
  assert.equal(state.sound.sequenceMode,'refraction');
  for(let step=0;step<16;step++)controller.onStep(step,3+step/8);
  assert.deepEqual(sequence.map(n=>(n.when-3)*8),[0,0,3,5,8,9,12]);
  assert.deepEqual(sequence.map(n=>n.midi),[38,57,64,65,43,60,53]);
  assert.ok(sequence[0].duration>sequence[1].duration);
  assert.ok(sequence[0].s.attack>sequence[1].s.attack&&sequence[0].s.release>sequence[1].s.release);
  assert.deepEqual(milkdropSequence(16,'refraction'),milkdropSequence(0,'refraction'));
  assert.deepEqual(state.sound,definition.defaultSound);
  state.sound.sequenceMode='drift';controller.onStep(0,5);
  assert.equal(sequence.at(-1).s.attack,state.sound.attack);
  assert.equal(sequence.at(-1).duration,state.sound.gate/8);
});

test('A release follows the audio clock through slow frames without reappearing on the next frame',t=>{
  const {api,input,run,labels}=host(t);
  api.audio.now=5;
  let level=.4,time=5;
  api.audio.snapshot=()=>({rms:0,time,voices:[{id:'milkdrop-touch-1',level}]});
  input('pointerdown',1,.5,.4);run(1);
  assert.ok(labels.includes('pitch 62'));
  input('pointerup',1);
  level=.12;time=5.7;run(1);
  assert.ok(labels.includes('pitch 62'));
  level=0;time=5.9;run(1);
  assert.ok(!labels.includes('pitch 62'));
  run(1);
  assert.ok(!labels.includes('pitch 62'));
});
