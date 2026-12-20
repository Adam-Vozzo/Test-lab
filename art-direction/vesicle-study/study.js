// The animal, glass, filament and sound share one performance clock.
window.mountVesicle = function mountVesicle(root,api) {
  'use strict';
  const get = id => api ? root.querySelector('[data-v="'+id+'"]') : document.getElementById(id);
  const stage = root.querySelector('main');
  const notes = [...stage.querySelectorAll('.note')];
  const egg = get('egg'), canvas = get('field');
  const animal = new VesicleAnimal(get('animal'));
  const shell = new VesicleShell(get('shell'));
  const ocean = new VesicleOcean(get('water'));
  let focus, mouth, poseTime = 0;
  const c = canvas.getContext('2d',{willReadFrequently:true}), play = get('play');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const amount = id => api ? api.state.sound[id] : Number(get(id).value) / 100;
  const tau = 2 * Math.PI, pitches = [146.832, 220, 349.228];
  const idleHint = get('cue').textContent;
  const fingers = new Map(), sources = new Set();
  let width, height, size, left, top, upright, bubbles, redraw, lastFrame = -Infinity;
  let ctx, bus, delay, wet, feedback, timer, next, step;
  let events = [];
  let lastPhrase = [0,1,2];
  const now = () => ctx?.currentTime || 0;

  // Direct contacts, scheduled playback and the animal's response all use
  // the same seconds. Suspending the page discards an unfinished performance.
  function prepare() {
    if (api) {
      if (!api.audio.context) api.audio.start();
      ctx=api.audio.context;
      bus=api.audio.output;
      return;
    }
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      bus = ctx.createGain();
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -10;
      limiter.ratio.value = 6;
      bus.connect(limiter).connect(ctx.destination);
      ctx.onstatechange = () => { if (ctx.state !== 'running') stop(); };
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => {
      stop();
      get('cue').textContent = 'Tap a bubble to start sound';
    });
    if (!delay) {
      delay = ctx.createDelay(1);
      wet = ctx.createGain();
      feedback = ctx.createGain();
      delay.delayTime.value = .327;
      delay.connect(wet).connect(bus);
      delay.connect(feedback).connect(delay);
      echo();
    }
  }
  function echo() {
    if (!wet) return;
    wet.gain.setTargetAtTime(.52 * amount('echo'), now(), .015);
    feedback.gain.setTargetAtTime(.15 + .39 * amount('echo'), now(), .015);
  }
  function partial(start, duration, pitch, attack, level, pan, changes) {
    if (sources.size >= 24) return;
    const osc = ctx.createOscillator(), env = ctx.createGain();
    const panner = ctx.createStereoPanner();
    panner.pan.value = pan;
    const end = start + duration;
    osc.frequency.setValueAtTime(pitch, start);
    for (const [offset, hz] of changes) {
      osc.frequency.exponentialRampToValueAtTime(hz, start + offset);
    }
    env.gain.value = 0;
    env.gain.setValueAtTime(0, start);
    env.gain.linearRampToValueAtTime(level * (api ? amount('pressure') : 1), start + attack);
    env.gain.exponentialRampToValueAtTime(.0001, end);
    osc.connect(env).connect(panner);
    panner.connect(bus);
    if (delay) panner.connect(delay);
    const node = {osc, env, panner};
    sources.add(node);
    osc.onended = () => {
      sources.delete(node);
      for (const n of [osc, env, panner]) n.disconnect();
    };
    osc.start(start);
    osc.stop(end + .006);
  }
  function strike(i, time) {
    const hz = pitches[i], b = amount('bloom'), pan = (i - 1) * amount('current') * .75;
    partial(time, .13, hz * .72, .003, .19, pan, [[.028, hz * .46]]);
    partial(time, .64 + .86 * b, hz * .93, .008, .21, pan, [[.022, hz], [.1, hz * 1.002]]);
    partial(time, .19 + .13 * b, hz * 1.6, .002, .073 + .04 * b, pan, [[.065, hz * 3.18]]);
    events.push({time, i, life: 1.5});
    requestDraw();
  }
  function reply(order, time, remember=true) {
    if (remember) { lastPhrase = order.slice(); api?.save(); }
    const tail = 1.15 + amount('bloom') * .7;
    for (const [k, gain] of [[.5, .21], [1, .085], [1.504, .045]]) {
      const [a,b,d] = order.map(i => pitches[i] * k);
      partial(time, tail, a * .975, .17, gain, -.25, [
        [.09, a], [.22, a], [.36, b], [.48, b], [.65, d], [.85, .992 * d]
      ]);
    }
    events.push({time, i: -1, life: Math.max(tail,1.96), tail, order: order.slice()});
    requestDraw();
  }
  function tick() {
    const t = now(), beat = 60 / 72;
    if (next < t - .12) next = t + .01;
    while (next < t + .1) {
      const order = step < 8 ? [0,1,2] : [2,1,0];
      const k = step % 8;
      if (k < 3) strike(order[k], next);
      if (k === 3) reply(order, next);
      step = (step + 1) % 16;
      next += beat / 2;
    }
  }
  function stop() {
    clearInterval(timer);
    timer = undefined;
    for (const {osc,env} of sources) {
      const t = now();
      if (env.gain.cancelAndHoldAtTime) env.gain.cancelAndHoldAtTime(t);
      else {
        const value = env.gain.value;
        env.gain.cancelScheduledValues(t);
        env.gain.setValueAtTime(value,t);
      }
      env.gain.setTargetAtTime(0, t, .004);
      osc.stop(t + .025);
    }
    if (delay) {
      const old = [delay, wet, feedback];
      wet.gain.setTargetAtTime(0, now(), .004);
      setTimeout(() => old.forEach(n => n.disconnect()), 40);
      delay = wet = feedback = null;
    }
    events = [];
    for(const id of fingers.keys()) cancelFinger(id);
    focus = null;
    play?.setAttribute('aria-pressed','false');
    requestDraw();
  }
  if (!api) {
    play.onclick = () => {
      if (timer) return stop();
      prepare();
      step = 0;
      next = now() + .012;
      tick();
      timer = setInterval(tick, 25);
      play.setAttribute('aria-pressed','true');
    };
    get('echo').oninput = echo;
    addEventListener('pagehide', stop);
    document.addEventListener('visibilitychange', () => document.hidden ? stop() : requestDraw());
    addEventListener('pageshow',requestDraw);
    reduceMotion.addEventListener('change',requestDraw);
    for (const slider of document.querySelectorAll('input')) slider.addEventListener('input',requestDraw);
    addEventListener('keydown', e => { if (e.key === 'Escape') stop(); });
  }

  let displayUntil=0, caption='', reverse=false, dirty=true;
  const clip=(v,l,h)=>Math.min(h,Math.max(l,v));
  function label(text) {
    displayUntil=performance.now()+1450;
    caption=text;
    requestDraw();
  }
  function update() {
    if (!api) return;
    const a=api.state.appearance;
    get('water').style.filter=a.waterHue ? 'hue-rotate('+a.waterHue+'deg)' : '';
    get('shell').style.opacity=a.glass;
    get('animal').style.filter=a.lustre===1 ? '' : 'brightness('+a.lustre+')';
    for (let i=0;i<3;i++) {
      const midi=api.quantize(amount('degree'+i)), name=api.noteName(midi);
      pitches[i]=440*2**((midi-69)/12);
      notes[i].textContent=name;
      notes[i].setAttribute('aria-label','Play '+name+' or drag vertically to retune');
      const b=bubbles[i];
      b.y=b.restY-clip((amount('degree'+i)-[0,4,9][i])*.009,-.09,.095)*height;
      b.button.style.top=b.y+'px';
    }
    requestDraw();
  }
  function layout() {
    for(const id of fingers.keys()) cancelFinger(id);
    focus = null;
    width = stage.clientWidth;
    height = stage.clientHeight;
    upright = width < height * 1.09;
    const scale = Math.min(devicePixelRatio || 1, 1.65, Math.sqrt(550000 / (width * height)));
    canvas.width = Math.floor(width * scale);
    canvas.height = Math.floor(height * scale);
    c.setTransform(scale, 0, 0, scale, 0, 0);
    size = upright ? Math.min(width * .88, height * .49) : Math.min(width * .48, height * .91);
    top = upright ? height * .085 : height * .55 - size * .5;
    left = (upright ? width * .5 : width * .244) - size * .5;
    Object.assign(egg.style, {width:size+'px',height:size+'px',top:top+'px',left:left+'px'});
    const density = Math.min(devicePixelRatio || 1, 2);
    animal.resize(Math.min(640,Math.round(size*density)));
    shell.resize(Math.min(512,Math.round(size*density)));
    ocean.resize(top+size*.97,upright);
    const r = upright ? Math.min(width * .125, height * .093) : Math.min(width * .064, height * .14);
    bubbles = notes.map((button,i) => {
      const radius = Math.max(22, r * [1,.88,.74][i]);
      const x = width * (upright ? .19 + i*.31 : .55 + i*.16);
      const y = height * (upright ? .85 - i*.052 : .65 - i*.135);
      Object.assign(button.style, {width:2*radius+'px',height:2*radius+'px',left:x+'px',top:y+'px',
        fontSize:Math.max(15, radius*.38)+'px'});
      return {x,y,restY:y,r:radius,button,i};
    });
    update();
    requestDraw();
  }

  function pointer(e) {
    const r = stage.getBoundingClientRect();
    return {x:e.clientX-r.left,y:e.clientY-r.top};
  }
  function cross(e) {
    const f = fingers.get(e.pointerId);
    if (!f && e.pointerType !== 'mouse') return;
    const {x,y} = pointer(e);
    focus = {x,y,until:performance.now()+1100};
    if (!f) return;
    const dx = x - f.x, dy = y - f.y;
    if (api) {
      const ax=x-f.start.x, ay=y-f.start.y;
      if (!f.mode && f.hit!=null && Math.hypot(ax,ay)>9)
        f.mode=Math.abs(ay)>1.45*Math.abs(ax) ? 'tune' : 'sweep';
      if (f.mode==='tune') {
        const i=f.hit,key='degree'+i,value=clip(f.initial[key]-Math.round(ay/Math.max(13,height*.031)),-7,18);
        if (value!==amount(key)) {
          api.setSound({[key]:value}); update();
          label('Bubble '+(i+1)+' · '+notes[i].textContent);
          if (now()>f.time+.06) strike(i,f.time=now()+.002);
        }
        return;
      }
      if (f.mode==='window'||f.mode==='jelly') {
        const echo=f.mode==='jelly';
        const patch=echo ? {echo:clip(f.initial.echo-ay/height,0,.68)} :
          {current:clip(f.initial.current+ax/(width*.42),0,1),bloom:clip(f.initial.bloom-ay/(height*.44),0,1)};
        for (const key of Object.keys(patch)) patch[key]=Math.round(patch[key]*100)/100;
        api.setSound(patch);
        label(echo ? 'Echo · '+Math.round(amount('echo')*100)+'%' :
          'Current '+Math.round(amount('current')*100)+' · Bloom '+Math.round(amount('bloom')*100));
        if (now()>f.time+.26) strike(echo?2:0,f.time=now()+.002);
        return;
      }
    }
    if (f.shell && Math.hypot(x-f.shell.x,y-f.shell.y) > size*.125) {
      f.shell={x,y};
      events.push({i:-2,time:now(),life:1,angle:Math.atan2(y-top-size*.507,x-left-size*.5)});
    }
    const hits = [];
    for (const b of bubbles) {
      if (f.order.includes(b.i)) continue;
      const t = Math.max(0, Math.min(1, ((b.x-f.x)*dx + (b.y-f.y)*dy) / (dx*dx+dy*dy || 1)));
      if (Math.hypot(f.x+t*dx-b.x,f.y+t*dy-b.y) <= b.r + 3) hits.push({i:b.i,t});
    }
    for (const {i} of hits.sort((a,b) => a.t - b.t)) {
      f.time = Math.max(f.time+.049, now()+.005);
      f.order.push(i);
      strike(i, f.time);
      if (f.order.length === 3) reply(f.order, f.time+.27,!api);
    }
    f.x=x;
    f.y=y;
  }
  stage.onpointerdown = e => {
    if (e.button !== 0) return;
    prepare();
    stage.setPointerCapture(e.pointerId);
    const p = pointer(e);
    const glass = egg.contains(e.target);
    const contains=b=>b && Math.hypot(p.x-b.x,p.y-b.y)<=Math.max(22,b.r+3);
    const hit=bubbles.find(contains)?.i;
    const mode=api && hit==null && !glass ?
      contains(ocean.bell)?'jelly':contains(ocean.v)?'window':null : null;
    fingers.set(e.pointerId, {...p,start:p,hit,mode,initial:api?{...api.state.sound}:null,
      time:-1,order:[],shell:glass ? p : null});
    if (glass) {
      events.push({i:-2,time:now(),life:1.5,angle:Math.atan2(p.y-top-size*.507,p.x-left-size*.5)});
      requestDraw();
    }
    cross(e);
  };
  stage.onpointermove = cross;
  stage.onpointerup = e => {
    const f = fingers.get(e.pointerId);
    if (!f) return;
    cross(e);
    if (api && f.order.length===3) {
      lastPhrase=f.order.slice();
      api.save();
    }
    if (f.shell && !f.order.length) reply(lastPhrase,now()+.005);
    fingers.delete(e.pointerId);
  };
  function cancelFinger(id) {
    const f=fingers.get(id);
    if (!f) return;
    fingers.delete(id);
    focus=null;
    if (!api) return;
    const keys=f.mode==='window'?['current','bloom']:f.mode==='jelly'?['echo']:f.mode==='tune'?['degree'+f.hit]:[];
    if (keys.length) {
      api.setSound(Object.fromEntries(keys.map(key=>[key,f.initial[key]])));
      displayUntil=0;
      update();
    }
  }
  stage.onpointercancel = stage.onlostpointercapture = e => cancelFinger(e.pointerId);
  egg.onclick = e => { if (!e.detail) { prepare(); reply(lastPhrase, now()+.005); } };
  notes.forEach((button,i) => {
    button.onclick = e => { if (!e.detail) { prepare(); strike(i, now()+.005); } };
  });
  function glow(x,y,r,colour) {
    const g = c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,colour);
    g.addColorStop(1,'transparent');
    c.fillStyle=g;
    c.fillRect(x-r,y-r,2*r,2*r);
  }
  function arc(x,y,r,a,b,colour,weight) {
    c.beginPath();
    c.arc(x,y,r,a,b);
    c.lineWidth=weight;
    c.strokeStyle=colour;
    c.stroke();
  }
  // Interference bands are painted only at bubble scale, without sampling the
  // framebuffer. The bright meniscus doubles as the hit target.
  function film({x,y,r,button}, age) {
    const flash = Math.exp(-age*4);
    const moving = !reduceMotion.matches && age < .86;
    const pulse = moving ? Math.sin(age*34) * flash : 0;
    button.classList.toggle('active',flash > .1);
    r *= 1 + .085*pulse;
    c.save();
    c.translate(x,y);
    const body = c.createRadialGradient(0,0,r*.13,0,0,r);
    for (const [n,col] of [[0,'#011722f9'],[.58,'#061f27eb'],[.84,'#254d6399'],[.94,'#bca6c572'],[.99,'#eefcffce'],[1,'#3b6f8799']]) body.addColorStop(n,col);
    c.fillStyle = body;
    c.beginPath();
    c.arc(0,0,r,0,tau);
    c.fill();
    for (let k=0;k<20;k++) {
      const start = k*2.4;
      arc(0,0,r*(.952+.041*Math.sin(k*2)),start,start+.12+.38*(k%3),
        ['#ffce8669','#a2ebff8b','#ff979b59','#9a98f958'][k%4],r*.023);
    }
    for (const [angle,n] of [[-2.22,.86],[.82,.91],[2.92,.96],[-.38,.95]]) {
      const sx = r*n*Math.cos(angle), sy = r*n*Math.sin(angle);
      glow(sx,sy,r*.35,'#d0ebff83');
      glow(sx,sy,r*.105,'#fffefce6');
      arc(0,0,r*n,angle-.115,angle+.1,'#fffbeaab',Math.max(1,r*.025));
      arc(0,0,r*.978,angle-.23,angle+.27,'#ebfbffde',.85);
    }
    if (flash > 0) {
      c.globalAlpha=Math.min(1,flash*1.8);
      glow(0,0,r*1.75,'#ff864292');
      arc(0,0,r,0,tau,'#ffe2ab',r*.044);
      for (let i=0; i<3 && moving; i++) {
        arc(0,0,r*(1+age*(1.4+i*.7)),0,tau,'#ffc0798e',1);
      }
      for (let i=0;i<36 && moving;i++) {
        const a=i*2.4, d=r*(1+age*(.5+i%7*.4));
        const px=d*Math.cos(a), py=d*Math.sin(a)-r*age*age;
        arc(px,py,.5+r*(i%6)*.008,0,tau,'#f9d5ab',.8);
      }
    }
    c.restore();
  }

  function thread(t) {
    const x=left+size*mouth.x, y=top+size*mouth.y;
    const path = [{x,y},...bubbles];
    const end = bubbles[2];
    path.push({x:width*.978,y:end.y-height*.012});
    c.save();
    c.strokeStyle='#feb78e88';
    c.beginPath();c.moveTo(left+.5*size,0);c.lineTo(left+.5*size,top+size*.014);
    c.stroke();
    // A curved filament threads the same screen coordinates as the controls.
    const segments = [];
    for(let k=0;k<5;k++){
      c.beginPath();c.moveTo(x,y);
      for (let j=1;j<path.length;j++) {
        const a=path[j-1], b=path[j], span=(b.x-a.x)*.5;
        const h=(k-2)*size*.004;
        const curve = j===1 && upright
          ? [x+size*.29+h,y+size*.69,b.x+size*.03,b.y-size*.225+h,b.x,b.y]
          : [a.x+span,a.y+h+(j===1?size*.095:0),b.x-span,b.y-h,b.x,b.y];
        c.bezierCurveTo(...curve);
        if(k===2) segments.push([a.x,a.y,...curve]);
      }
      c.strokeStyle=k===2?'#fff2c9b9':'#98e5fc48';
      c.lineWidth=k===2?1:.65;
      c.stroke();
    }
    for (const e of events) {
      const sec = t-e.time;
      if (e.i===-2 || sec<0 || sec>=e.life) continue;
      c.globalAlpha=1;
      if (e.i>=0) {
        if(sec>.46)continue;
        c.globalAlpha=Math.min(1,(.46-sec)*6);
        const u=reduceMotion.matches?0:Math.max(0,(1-sec*3.5)*(e.i+1));
        const s=segments[Math.floor(u)];
        const f=u%1, g=1-f;
        const point=i=>g*g*g*s[i]+3*g*g*f*s[i+2]+3*g*f*f*s[i+4]+f*f*f*s[i+6];
        glow(point(0),point(1),5+size*.02,'#ffd3a3');
        continue;
      }
      const intensity=Math.min(1,sec*7)*Math.exp(-sec*2.3);
      c.globalAlpha=intensity;
      if(!reduceMotion.matches)arc(x,y,size*sec*.55,0,tau,'#ffe7c077',1.2);
    }
    c.restore();
  }

  function state(ms,t,dt) {
    const still=reduceMotion.matches;
    if(!still)poseTime+=dt;
    const time=still?0:poseTime;
    const breath=still ? .5 : .5+.39*Math.sin(time*2.45)+.1*Math.sin(time*5.12+.6);
    let aim, pitch=.5, energy=0, reply=0;
    const waves=[],ripples=[],lights=[0,0,0];
    for (const e of events) {
      const age=t-e.time;
      if(age<0) continue;
      if(e.i===-2) {
        energy=Math.max(energy,.81*Math.exp(-age*3));
        ripples.push({age,angle:e.angle,power:.8});
      } else if(e.i>=0) {
        if(age<.77) {
          aim=bubbles[e.i];
          pitch=e.i*.5;
        }
        energy=Math.max(energy,Math.exp(-age*3.5));
        lights[e.i]=Math.max(lights[e.i],Math.exp(-age*3.7));
        const impact=bubbles[e.i];
        const angle=Math.atan2(impact.y-top-size*.507,impact.x-left-size*.5);
        ripples.push({angle,age,power:1});
        waves.push({age:age-.18,power:.7});
      } else {
        // The jaw opens at each turn of the glissando. Each inflection sends
        // a separate impulse down the vertebrae and out across the membrane.
        for(const [j,start] of [0,.28,.55].entries()) {
          const a=age-start;
          if(a<0)continue;
          const i=e.order[j];
          if(a<.55) {
            pitch=i*.5;
            aim=bubbles[i];
          }
          reply=Math.max(reply,Math.min(1,a*12)*Math.exp(-Math.max(0,a-.115)*(j===2?3.8:6)));
          lights[i]=Math.max(lights[i],Math.min(1,a*15)*Math.exp(-a*3.8));
          waves.push({age:a,sung:true,power:.97-j*.13});
          if (a<1.5) ripples.push({age:a,angle:-.36+(1-i)*.32,power:.78});
        }
      }
    }
    if(focus && (ms<focus.until || fingers.size)) aim=focus;
    return {time,dt,still,breath,pitch,energy,reply,lights,current:amount('current'),bloom:amount('bloom'),
      focusX:aim?(aim.x-left)/size:.82+.25*Math.cos(time*.76),
      focusY:aim?(aim.y-top)/size:.36+.19*Math.sin(time*.97),
      ripples:ripples.slice(-4),waves:waves.slice(-6)};
  }

  function requestDraw() {
    dirty=true;
    if (!api && !redraw && !document.hidden) redraw=requestAnimationFrame(frame);
  }
  function frame(ms) {
    redraw=0;
    if (document.hidden) return;
    const busy = events.length || fingers.size || (focus && ms < focus.until);
    if (api && reduceMotion.matches && !dirty && !busy && !displayUntil) return;
    const elapsed=ms-lastFrame;
    // Reduced motion can sleep immediately after a resize or a release.
    // Commit that last frame even if the previous one was just painted.
    if ((busy || !reduceMotion.matches) && elapsed<(busy?15:32)) return requestDraw();
    lastFrame=ms;dirty=false;
    const t=now();
    events=events.filter(e=>t<e.time+e.life).slice(-24);
    const s=state(ms,t,Math.min(.08,elapsed*.001));
    ocean.draw(s,ms);
    mouth=animal.draw(s);
    shell.draw(s);
    c.clearRect(0,0,width,height);
    thread(t);
    for(const b of bubbles){
      let age = Infinity;
      for(const e of events) if(e.i===b.i && e.time<=t) age=Math.min(age,t-e.time);
      film(b,age);
    }
    if(ms>displayUntil) displayUntil=0;
    const text = displayUntil ? caption : events.some(e=>e.i===-1 && e.time<=t && t<e.time+e.tail) ? 'The larva answers' : idleHint;
    if (get('cue').textContent!==text) get('cue').textContent=text;
    if (!s.still || events.length) requestDraw();
  }
  const resize=new ResizeObserver(layout);
  resize.observe(stage);
  layout();
  if (api) return {
    update, frame:t=>frame(t*1000), cancel:stop,
    setPlaying(playing){ reverse=false; if(!playing)stop(); },
    onStep(step,when){
      if (step%2) return;
      prepare();
      const order=reverse ? [...lastPhrase].reverse() : lastPhrase;
      const index=(step%16)/2;
      if (index<3) strike(order[index],when);
      if (index===3) reply(order,when,false);
      if (index===7) reverse=!reverse;
    },
    getData:()=>({order:lastPhrase.slice()}),
    setData(data){
      const order=data?.order;
      if (Array.isArray(order) && order.length===3 && new Set(order).size===3 &&
          order.every(i=>[0,1,2].includes(i))) lastPhrase=order.slice();
      update();
    },
    destroy(){ resize.disconnect(); stop(); root.remove(); }
  };
};
if (document.getElementById('water') && document.getElementById('egg')) window.mountVesicle(document);
