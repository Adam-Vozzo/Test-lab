import test from 'node:test';
import assert from 'node:assert/strict';
import {splitLayout} from '../instrument-layout.js';
import {placeStarLabels,ratioMarks,ratioX} from '../instruments/graticule-console.js';
import {
  definition,lissajousPoint,mount,openingStars,radarWaveZoom,scopeGeometry,scopeTuning,sonarArticulation,sonarGeometry,
  soundingRatio,starPitch,starsCrossed,traceStrike,traceTuning
} from '../instruments/graticule.js';

const TAU=2*Math.PI;
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} differs from ${b}`);
const panes=[
  splitLayout(1252,720),splitLayout(374,764),splitLayout(816,327),
  splitLayout(1152,720,{leftWidth:34,rightWidth:56,layoutGap:42}),
  splitLayout(816,327,{leftWidth:80,rightWidth:20})
];

test('every engraved fraction plays its labelled ratio on both the rail and the centre line',()=>{
  assert.deepEqual(ratioMarks.map(m=>m.text),['1:4','1:2','1:1','3:2','2:1','5:2','3:1','7:2','4:1']);
  for(const {right} of panes){
    const g=scopeGeometry(right);
    assert.ok(g.rail>right.y&&g.rail<g.glass.y);
    for(const mark of ratioMarks){
      const [p,q]=mark.text.split(':').map(Number),x=ratioX(g,mark.ratio);
      assert.ok(x>=g.glass.x&&x<=g.glass.x+g.glass.w);
      for(const y of [g.rail,g.cy]){
        const tuning=scopeTuning(g,Math.round(x),y,y===g.rail?g.rail:undefined);
        assert.deepEqual(tuning,{ratio:p/q,detune:0});
        const actual=soundingRatio({...definition.defaultSound,...tuning},2.718);
        close(actual,p/q);
        assert.equal(traceTuning(220,tuning.ratio,actual).locked,true);
      }
    }
    // No reversed steps, discontinuities at detents or missing end stops.
    let last=.25;
    for(let i=0;i<=10000;i++){
      const {ratio}=scopeTuning(g,g.left+g.span*i/10000,g.cy);
      assert.ok(ratio>=last&&ratio-last<.006);
      last=ratio;
    }
    assert.equal(last,4);
  }
});

test('a vertical bend preserves the fifth, separates its shared partials, and locks again at centre',()=>{
  for(const {right} of panes){
    const g=scopeGeometry(right),x=ratioX(g,1.5),hz=220;
    for(const side of [-1,1]){
      const home=scopeTuning(g,x+side*3,g.cy+side*g.dead*.9);
      assert.deepEqual(home,{ratio:1.5,detune:0});
      const bent=scopeTuning(g,x,g.cy-side*(g.dead+(g.range-g.dead)*.25));
      assert.deepEqual(bent,{ratio:1.5,detune:side*10});
      const actual=soundingRatio({...definition.defaultSound,...bent},.5);
      close(actual,1.5*2**(side/120));
      const t=traceTuning(hz,bent.ratio,actual);
      assert.equal(t.locked,false);
      close(t.beat,Math.abs(3*hz-2*hz*actual));
      close(t.slip,hz*(actual-1.5));
      assert.equal(scopeTuning(g,x,g.cy-side*2*g.range).detune,side*40);
    }
    const centred=traceTuning(hz,1.5,2**((12*Math.log2(1.5))/12));
    assert.equal(centred.locked,true);assert.equal(centred.slip,0);
  }
  assert.equal(traceTuning(220,1.642,1.642).locked,false);
  const drift={...definition.defaultSound,lfoDepth:.08,lfoRate:.25};
  close(soundingRatio(drift,1),1.5*2**(8/1200));
  close(soundingRatio(drift,3),1.5*2**(-8/1200));
});

test('locked figures close after q cycles on all four waveforms and a nudge opens the figure',()=>{
  for(const {q,ratio} of ratioMarks){
    for(const waveform of ['sine','sawtooth','triangle','square']){
      const first=lissajousPoint(.42,ratio,.17,waveform);
      const end=lissajousPoint(.42+q*TAU,ratio,.17,waveform);
      for(const key of ['x','y','z'])close(first[key],end[key]);
    }
  }
  const bent=soundingRatio({...definition.defaultSound,detune:9},0);
  assert.ok(Math.abs(lissajousPoint(2*TAU,bent).y)>.08);
});

test('a radar crossing lights just one real sample, fades, and stays still with reduced motion',()=>{
  const ping={angle:TAU*.94,born:12.3},count=1100;
  assert.equal(traceStrike(ping,12,count),null);
  const start=traceStrike(ping,12.3,count);
  assert.equal(start.sample,Math.round(.94*(count-1)));
  assert.ok(traceStrike(ping,12.5,count).sample<start.sample);
  assert.equal(traceStrike(ping,12.5,count,true).sample,start.sample);
  assert.ok(traceStrike(ping,12.8,count).energy<start.energy);
  assert.equal(traceStrike(ping,13,count),null);
});

test('the opening has two octave calls, varied gates, and room between answers',()=>{
  const stars=openingStars(),bpm=112;
  const notes=starsCrossed(stars,0,TAU).map(hit=>hit.star);
  assert.equal(notes.length,7);
  for(const i of [0,4]){
    const low=starPitch(notes[i]),high=starPitch(notes[i+1]);
    assert.equal(high.degree,low.degree);
    assert.equal(high.octave,low.octave+1);
    const a=sonarArticulation(notes[i],bpm),b=sonarArticulation(notes[i+1],bpm);
    assert.ok(a.duration>b.duration&&a.velocity>b.velocity);
    close(sonarArticulation(notes[i],bpm*2).duration,a.duration/2);
  }
  assert.ok((notes[2].angle-notes[1].angle)/TAU*16>3);
  notes[0].enabled=false;
  assert.equal(openingStars()[0].enabled,true);
});

// Exercise the actual surface handlers, transport and serialized score without a GPU.
function phone(t){
  const rect={left:8,top:8,width:374,height:764},saved=[],cancelled=[],notes=[];
  const previous={document:globalThis.document,window:globalThis.window};
  class Element extends EventTarget {
    style={};
    setAttribute(){} append(){} remove(){} focus(){}
    getContext(){return {setTransform(){}};}
    getBoundingClientRect(){return rect;}
  }
  let surface;
  globalThis.document={createElement:()=>surface=new Element(),createElementNS(){throw Error('No WebGL');}};
  globalThis.window={devicePixelRatio:1};
  const state={sound:{...definition.defaultSound},appearance:{...definition.defaultAppearance},bpm:112,hold:true};
  const controller=mount(new Element(),{
    state,quantize:(d,o=0)=>50+d+12*o,noteOn(){},noteUpdate(){},noteOff(){},
    noteCancel:id=>cancelled.push(id),save:()=>saved.push(JSON.parse(JSON.stringify(controller.getData()))),
    audio:{snapshot:()=>({time:0,voices:[]}),pulse:(id,midi)=>notes.push([id,midi])}
  });
  t.after(()=>{controller.destroy();Object.assign(globalThis,previous);});
  const g=sonarGeometry(splitLayout(rect.width,rect.height).left),radius=g.r*.9*radarWaveZoom(state.sound.waveform);
  const at=s=>[rect.left+g.x+Math.sin(s.angle)*s.radius*radius,rect.top+g.y-Math.cos(s.angle)*s.radius*radius];
  function send(type,pointerId,[clientX,clientY]=[195,199]){
    surface.dispatchEvent(Object.assign(new Event(type),{pointerId,pointerType:'touch',clientX,clientY}));
  }
  function scan(){
    notes.length=0;controller.setPlaying(false);controller.setPlaying(true);
    for(let i=0;i<16;i++)controller.onStep(i,i*60/state.bpm/4);
    return notes.slice();
  }
  return {controller,send,scan,at,saved,cancelled};
}

test('a cancelled phone tap leaves no repeating note under Hold, through Play and reload',t=>{
  const {controller,send,scan,saved,cancelled}=phone(t);
  const initial=controller.getData(),opening=scan();
  send('pointerdown',71);
  assert.equal(controller.getData().stars.length,8);
  assert.deepEqual(JSON.parse(JSON.stringify(controller.getData())),initial,'autosave during the audition');
  assert.deepEqual(scan(),opening,'look-ahead must not enqueue an unfinished star');
  send('pointercancel',71);
  assert.deepEqual(cancelled,['map-contact-71-A','map-contact-71-B']);
  assert.deepEqual(controller.getData(),initial);
  assert.deepEqual(saved.at(-1),initial);
  assert.deepEqual(scan(),opening);
  controller.setData(saved.at(-1));
  assert.equal(controller.getData().stars.length,7);
  assert.deepEqual(scan(),opening);
});

test('interrupted drag and double tap restore the original star without undoing another finger',t=>{
  const {controller,send,at,saved,cancelled}=phone(t);
  const initial=controller.getData(),first=at(initial.stars[0]),second=at(initial.stars[1]);
  send('pointerdown',1,first);send('pointerup',1,first);
  send('pointerdown',2,first);send('pointermove',2,[340,210]);
  assert.equal(controller.getData().stars[0].enabled,false);
  send('pointerdown',3,second);send('pointermove',3,[148,204]);send('pointerup',3,[148,204]);
  const moved=controller.getData().stars[1];
  assert.notDeepEqual(moved,initial.stars[1]);
  assert.deepEqual(saved.at(-1).stars[0],initial.stars[0]);
  send('lostpointercapture',2);
  assert.deepEqual(controller.getData().stars[0],initial.stars[0]);
  assert.deepEqual(controller.getData().stars[1],moved);
  assert.deepEqual(saved.at(-1),controller.getData());
  assert.deepEqual(cancelled,['map-contact-2-A','map-contact-2-B']);
  const committed=controller.getData();
  send('pointerdown',4);send('pointerdown',5,first);send('pointermove',5,[170,155]);
  controller.cancel();
  assert.deepEqual(controller.getData(),committed);
  assert.deepEqual(saved.at(-1),committed);
});

test('nearby tablet and phone pitch labels give the selected F3 first choice of space',()=>{
  for(const [x,y,gap,size] of [[378,430,8,9],[219,220,4,9],[190,180,4,7]]){
    const selected={text:'F3',x,y,selected:true},other={text:'F3',x:x+gap,y:y-1,selected:false};
    const bounds={left:0,right:x+80,top:0,bottom:y+70};
    const placed=placeStarLabels([other,selected],bounds,size);
    assert.equal(placed[0].selected,true);
    assert.equal(placed.length,2);
    const [a,b]=placed;
    assert.ok(a.x<selected.x&&b.x>other.x,'captions face away from the neighbouring point');
    assert.ok(2*Math.abs(a.x-b.x)>=a.w+b.w||2*Math.abs(a.y-b.y)>=a.h+b.h);
    assert.deepEqual(placed,placeStarLabels([selected,other],bounds,size));
  }
});
