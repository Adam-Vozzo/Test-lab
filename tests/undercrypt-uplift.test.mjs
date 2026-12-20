import test from 'node:test';
import assert from 'node:assert/strict';
import {definition,mount} from '../instruments/undercrypt.js';
import {noteName} from '../instruments/kit.js';

// Exercise the real canvas input listeners, resize, renderer and scheduler.
function dungeon(t){
  const box={left:0,top:0,width:374,height:764},paint=[],pulses=[],held=new Set(),cancelled=[];
  const windowBefore=globalThis.window,documentBefore=globalThis.document;
  const host={append(canvas){this.canvas=canvas;}};
  function canvas(){
    const element=new EventTarget();
    const context={
      setTransform(){},putImageData(){},createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
      fillRect(x,y,w,h){if(element===host.canvas)paint.push({ink:this.fillStyle,x,y,w,h});},
      drawImage(image,...args){
        if(args.length===4){
          const [x,y,w,h]=args;paint.push({ink:'vault',x,y,w,h});
        }else{
          const [,,,,x,y,w,h]=args;paint.push({ink:image.getContext().fillStyle,x,y,w,h,text:true});
        }
      }
    };
    return Object.assign(element,{style:{},focus(){},remove(){},setAttribute(){},getContext:()=>context,getBoundingClientRect:()=>box});
  }
  globalThis.window={devicePixelRatio:1};
  globalThis.document={createElement:canvas};
  const state={bpm:120,root:50,playing:false,appearance:definition.defaultAppearance,sound:{cutoff:6500,...definition.defaultSound}};
  const audio={now:0,start(){},pulse(id,midi,opts,when,duration){
    const note={id,midi,opts,when,duration};pulses.push(note);return note;
  }};
  const quantize=(d,octave=0)=>state.root+[0,2,3,5,7,9,10][(d%7+7)%7]+12*(Math.floor(d/7)+octave);
  const control=mount(host,{state,audio,quantize,noteName,reducedMotion:true,save(){},
    noteOn:id=>held.add(id),noteOff:id=>held.delete(id),noteCancel(id){held.delete(id);cancelled.push(id);}});
  t.after(()=>{
    control.destroy();
    if(windowBefore===undefined)delete globalThis.window;else globalThis.window=windowBefore;
    if(documentBefore===undefined)delete globalThis.document;else globalThis.document=documentBefore;
  });
  const send=(type,details)=>{
    const event=Object.assign(new Event(type,{cancelable:true}),details);
    host.canvas.dispatchEvent(event);
    return event.defaultPrevented;
  };
  const point=(type,clientX,clientY,pointerId=1)=>send(type,{pointerType:'touch',clientX,clientY,pointerId});
  const key=(key,n=1)=>{for(let i=0;i<n;i++)send('keydown',{key});};
  function frame(time){audio.now=time;paint.length=0;control.frame(time);}
  function drag(x,y,end='pointerup'){
    point('pointerdown',187,490);point('pointermove',x,y);point(end,x,y);
  }
  return {control,data:control.getData,state,box,paint,pulses,held,cancelled,frame,key,point,drag};
}

test('inventory, log and roll remain separate from a cold phone load through rotation',t=>{
  const f=dungeon(t);
  for(const [width,height] of [[374,764],[816,327],[1252,720],[304,488],[374,764]]){
    Object.assign(f.box,{width,height});f.frame(0);
    const vault=f.paint.find(r=>r.ink==='vault'),roll=f.paint.find(r=>r.ink==='#0b1220');
    const headers=f.paint.filter(r=>r.ink==='#183c78'&&r.h===12);
    assert.equal(headers.length,2);
    const log=headers.find(r=>r.x===vault.x&&r.y>=vault.y+vault.h);
    assert.ok(log&&roll&&log.y>vault.y+vault.h+40);
    assert.ok(roll.y+roll.h<=height);
    // Include all inventory text, especially hearts, not just its backdrop.
    for(const item of f.paint.slice(f.paint.findLastIndex(r=>r.ink==='rgba(0,0,0,.16)')+1)){
      if(!item.text&&item.ink!=='vault')continue;
      assert.ok(item.x>=roll.x+roll.w||item.y+item.h<=roll.y-12);
    }
    assert.equal(f.point('pointerdown',roll.x+30,roll.y+20),false);
    assert.equal(f.point('pointerdown',vault.x+10,vault.y+10),false);
  }
  assert.equal(f.held.size,0);assert.equal(f.pulses.length,0);
});

test('the shade repeats the walked pitch four steps late, leaving rests on weak tiles',t=>{
  const f=dungeon(t);f.state.playing=true;
  for(let i=0;i<8;i++)f.control.onStep(i,i/8);
  assert.equal(f.pulses.length,4);
  assert.ok(f.pulses[0].opts.velocity>f.pulses[1].opts.velocity);
  f.control.onStep(8,1);
  const reply=f.pulses.at(-1);
  assert.equal(reply.id,'crypt-shade-.-0');
  assert.equal(reply.when,1);assert.equal(reply.midi,f.pulses[0].midi+24);
  assert.ok(reply.opts.velocity<f.pulses[0].opts.velocity);
  f.frame(.98);assert.ok(!f.paint.some(r=>r.ink==='#cbbaff'&&!r.text&&r.y>620));
  f.frame(1);assert.ok(f.paint.some(r=>r.ink==='#cbbaff'&&!r.text&&r.y>620));
  f.control.onStep(10,1.25);
  assert.equal(f.pulses.filter(n=>n.id.includes('shade')).length,1);
  f.state.playing=false;f.control.setPlaying(false);
  const n=f.pulses.length;f.frame(2);f.frame(3);assert.equal(f.pulses.length,n);
});

test('walking back reverses both the pitches and the accents of the same paving',t=>{
  const f=dungeon(t);
  f.key('ArrowRight',6);f.key('ArrowLeft',5);
  const bass=f.pulses.filter(n=>n.id==='crypt-.-0').map(n=>[n.midi,n.opts.velocity]);
  assert.equal(bass.length,11);
  assert.deepEqual(bass.slice(6),bass.slice(0,5).reverse());
});

test('only a collected rune released on explored ground spends a crystal, and the same drop reclaims it',t=>{
  const f=dungeon(t);
  f.key('ArrowRight',12);assert.equal(f.data().crystals,1);
  f.point('pointerdown',116,490);f.point('pointerup',159,97); // Potion still on the floor.
  f.drag(159,97,'pointercancel');f.drag(159,97,'lostpointercapture');
  f.drag(5,97);f.drag(289,112);f.drag(187,490);
  assert.deepEqual(f.data().imprints,[]);assert.equal(f.data().crystals,1);
  assert.equal(f.cancelled.length,2);assert.equal(f.held.size,0);
  f.drag(159,97);
  const saved=f.data();assert.equal(saved.crystals,0);assert.deepEqual(saved.imprints,[[172,'♦']]);
  f.drag(168,97);assert.deepEqual(f.data().imprints,saved.imprints);
  f.control.setData(JSON.parse(JSON.stringify(saved)));
  assert.deepEqual(f.data(),saved);
  f.drag(159,97);assert.equal(f.data().crystals,1);assert.deepEqual(f.data().imprints,[]);
});

test('revisiting an imprint replays its preview at the current tempo and key, even at a manual stop',t=>{
  const f=dungeon(t);
  f.key('ArrowRight',13);f.control.setData(f.data());f.drag(159,97);
  const preview=f.pulses.slice(-3);
  assert.deepEqual(preview.map(n=>n.midi),[62,67,74]);
  f.pulses.length=0;f.state.bpm=60;f.state.root+=2;
  f.key('ArrowLeft',4);
  assert.equal(f.data().player,172);
  for(let i=1;i<=3;i++)f.frame(i);
  assert.ok(!f.pulses.some(n=>n.id.startsWith('crypt-shade-♦')));
  f.frame(4);
  const reply=f.pulses.filter(n=>n.id.startsWith('crypt-shade-♦'));
  assert.deepEqual(reply.map(n=>n.midi),preview.map(n=>n.midi+2));
  assert.deepEqual(reply.map(n=>n.when),[4,4+1/6,4+2/6]);
  assert.ok(reply[0].opts.velocity>reply[2].opts.velocity);
  f.key('2');assert.deepEqual(f.data().imprints,[]);assert.equal(f.data().crystals,1);
  f.key('2');assert.deepEqual(f.data().imprints,[[172,'♦']]);
});

test('old saves and malformed marks stay playable, and descent returns invested crystals',t=>{
  const f=dungeon(t);
  const old={player:175,floor:1,crystals:2,vitality:2,cleared:[175],visited:[172]};
  f.control.setData(old);
  assert.equal(f.data().player,175);assert.equal(f.data().crystals,2);assert.deepEqual(f.data().imprints,[]);
  f.control.setData({...old,imprints:[null,{},[172,'w'],[172,'!'],[172,'#'],[-1,'♦'],[0,'♦'],[225,'♦'],[172,'♦']]});
  assert.deepEqual(f.data().imprints,[[172,'♦']]);
  f.control.setData({...f.data(),player:593});
  f.key('ArrowLeft');
  assert.equal(f.data().floor,2);assert.equal(f.data().vitality,2);
  assert.deepEqual(f.data().imprints,[]);assert.equal(f.data().crystals,3);
});

test('a new collected rune can replace the one underfoot without another charge',t=>{
  const f=dungeon(t);
  f.control.setData({player:175,cleared:[175,225,576],crystals:1});
  f.key('2');f.key('3');f.key('1');
  assert.deepEqual(f.data().imprints,[[175,'!']]);assert.equal(f.data().crystals,0);
  f.key('1');assert.deepEqual(f.data().imprints,[]);assert.equal(f.data().crystals,1);
});

test('pointer cancellation and panic end pending walks without spending or hanging a second contact',t=>{
  const f=dungeon(t);
  f.point('pointerdown',187,97,2);f.point('pointerdown',187,490,3);
  assert.equal(f.held.size,2);f.point('pointercancel',187,97,2);assert.equal(f.held.size,1);
  const afterCancel=f.data(),notes=f.pulses.length;f.frame(1);f.frame(2);
  assert.deepEqual(f.data(),afterCancel);assert.equal(f.pulses.length,notes);
  f.point('pointerdown',187,97,4);f.control.cancel();
  const afterPanic=f.data();f.point('pointerup',159,97,3);f.frame(3);f.frame(4);
  assert.deepEqual(f.data(),afterPanic);assert.equal(f.held.size,0);assert.equal(f.cancelled.length,3);
});
