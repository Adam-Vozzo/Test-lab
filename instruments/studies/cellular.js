import {clamp,lerp,seeded,bindPointers} from '../kit.js';
import {optics} from './cellular-optics.js';

const {sin,cos,min,max,hypot,round,floor,sqrt}=Math;
const N=96, mod=n=>((n%N)+N)%N, key=(x,y)=>mod(y)*N+mod(x);
const pipes=[0,2,4,7,9,5,11,-3,-7];
const range=(key,label,min,max,step,section,description)=>({key,label,min,max,step,section,description});
export const definition={
  id:'cellular',name:'Cellular / Automata',layoutMode:'single',bpm:96,trimDb:1,
  theme:{bg:'#06080c',fg:'#f3e9db',accent:'#7cd7ef',muted:'#a0b0bc'},
  commonSoundControls:false,keyboardNotes:true,
  defaultSound:{waveform:'wavetable',attack:.055,decay:.28,sustain:.73,release:.48,
    cutoff:6800,resonance:.7,gain:.55,glide:.054,echo:.19,feedback:.28,delayTime:.397,
    tablePosition:.46,tableWarp:.21,air:.26,spread:.65,division:2,voices:4,register:0,
    ...Object.fromEntries(pipes.map((v,k)=>['pipe'+k,v]))},
  defaultAppearance:{lensX:.28,lensY:.5,diameter:1,zoom:1.49,thread:.83,breath:.7,
    etching:.46,stain:1,pitch:1},
  soundControls:[
    range('register','Register',-7,7,1,'Organ','Scale steps for the entire colony. Raise the grooved centre to lift the organ.'),
    range('tablePosition','Upper pipes',0,1,.01,'Organ','Introduce the octave and a fifth above it. Pull the centre towards the red field.'),
    range('tableWarp','Reed',0,1,.01,'Organ','Open the brassier ranks of the organ.'),
    range('air','Breath',0,1,.01,'Organ','A short rush of air at the leading valve of each chord.'),
    range('spread','Stereo arc',0,1,.01,'Organ','Spread the pipes from left to right.'),
    range('gain','Pressure',0,.88,.01,'Organ','Wind pressure for keys, contacts and births.'),
    range('division','Steps per generation',1,8,1,'Colony','Sixteenths between successive generations of Conway’s Life.'),
    range('voices','Birth voices',1,5,1,'Colony','New valves opened with each generation. One surviving birth can tie over.'),
    range('attack','Intake',.008,.43,.001,'Colony','Seconds to open a valve. Fast generation clocks shorten this.'),
    range('release','Exhale',.055,1.7,.005,'Colony','Seconds for a closing valve to fall silent.'),
    range('echo','Gallery echo',0,.55,.01,'Colony','Level of the distant reflected organ.'),
    ...pipes.map((_,i)=>range('pipe'+i,'Pipe '+(i+1),-10,18,1,'Tuning','Scale step of this blue body. Pull the body vertically to tune its next birth.'))
  ],
  appearanceControls:[
    range('diameter','Lens size',.56,1.22,.01,'Lens','Pull the graduated glass rim in or out.'),
    range('zoom','Magnification',1,2.8,.01,'Lens','Enlarge the engraved slide under the blue objective.'),
    range('thread','Capillaries',0,1,.01,'Lens','Visibility of the filaments converging on the electrode.'),
    range('breath','Breathing',0,1,.01,'Lens','Motion of the cell walls, inclusions and organelles.'),
    range('lensX','Along slide',.13,.87,.01,'Slide','Location of the grooved centre along the longer axis.'),
    range('lensY','Across slide',.12,.88,.01,'Slide','Location of the grooved centre along the shorter axis.'),
    range('pitch','Grid spacing',.73,1.6,.01,'Slide','Size of the field. Drag two fingers on red to travel beyond the screen.'),
    range('stain','Ruby diameter',.63,1.18,.01,'Slide','Radius of the corpuscles on the living plate.'),
    range('etching','Lattice',0,1,.01,'Slide','Light on the ruled lines and corner marks.')
  ]
};

// A finite periodic lattice keeps the cost of an unbounded slide predictable.
// The camera never reaches a border. Only births in the field of view sing.
export function advance(board) {
  const cells=new Uint8Array(N*N), births=[];
  for(let y=0;y<N;y++){
    const a=mod(y-1)*N,b=y*N,c=mod(y+1)*N;
    for(let x=0;x<N;x++){
      const l=mod(x-1),r=mod(x+1),i=b+x;
      const count=board[a+l]+board[a+x]+board[a+r]+board[b+l]+board[b+r]+board[c+l]+board[c+x]+board[c+r];
      if(count===3 || (board[i] && count===2)){
        cells[i]=1;
        if(!board[i])births.push(i);
      }
    }
  }
  return {cells,births};
}
function seedSlide() {
  const random=seeded(8079);
  let board=Uint8Array.from({length:N*N},()=>random()<.32?1:0);
  for(let n=0;n<4;n++)board=advance(board).cells;
  return board;
}

// Fourier coefficients of a stopped flute with selectively coupled ranks.
const spectra=new Map();
export function ranks(octave,reed) {
  const a=round(octave*24),b=round(reed*20),name='colony-'+a+'-'+b;
  if(spectra.has(name))return spectra.get(name);
  const real=new Float32Array(20),imag=new Float32Array(20);
  const x=a/24,y=b/20;
  const partials=[0,.86,.56*x,.21+.07*y,.26*x,.12*y,.11*x*y,.061*y,.085*x,.046*y,.024*x,.019*y];
  for(let j=1;j<partials.length;j++){
    const phase=.54*sin(j*2.83);
    const amp=partials[j]/(1.04+.29*x+.1*y);
    real[j]=amp*sin(phase); imag[j]=amp*cos(phase);
  }
  const value={key:name,real,imag};spectra.set(name,value);
  return value;
}

const positions=[
  [-.17,-.54,.174],[.17,-.197,.154],[.608,-.072,.155],[.651,.395,.189],
  [.214,.411,.116],[-.341,.251,.183],[-.624,-.016,.145],[-.706,.48,.155],[-.512,-.52,.111]
];
const chords=[[8,0,2,6,4],[2,5,3,6],[1,7,2,4,6],[6,2,5],[7,0,3,5,6],[4,5,2],[1,8,0,6],[2,3,6],[8,0,2,3],[5,1,2],[7,0,2,6,3],[4,1,3],[5,8,2,4],[2,7,0,6],[1,2,4],[0,8,3]];
function camera(w,h,look,slide) {
  const wide=w>=h;
  const pitch=max(13,min(min(w,h)/18.8,max(w,h)/46),max(w,h)/68)*look.pitch;
  const X=Math.ceil(w/pitch)+3,Y=Math.ceil(h/pitch)+3;
  const ax=w*.5/pitch+slide.x,ay=h*.5/pitch+slide.y;
  const gx=floor(ax)+1,gy=floor(ay)+1;
  const offsetX=(ax-gx)*pitch,offsetY=(ay-gy)*pitch;
  const cx=w*(wide?look.lensX:look.lensY),cy=h*(wide?look.lensY:look.lensX);
  const r=min(max(w,h)*.31,min(w,h)*.558)*look.diameter;
  const index=(j,i)=>key(j-gx+N/2,i-gy+N/2);
  const point=(x,y)=>[floor((x-offsetX)/pitch),floor((y-offsetY)/pitch)];
  const project=n=>({x:offsetX+(mod(n%N+gx-N/2)+.5)*pitch,y:offsetY+(mod(floor(n/N)+gy-N/2)+.5)*pitch});
  return {w,h,cx,cy,r,wide,pitch,offsetX,offsetY,X,Y,index,point,project};
}
function choose(ids,v,count,gen) {
  const out=[],{w,h,cx,cy,r,pitch}=v;
  const pool=[];
  for(const n of ids) {
    const {x,y}=v.project(n);
    if(x<pitch*.4||y<pitch*.4||x>w-pitch*.4||y>h-pitch*.4||hypot(x-cx,y-cy)<r+pitch*.7)continue;
    pool.push({n,x,y});
  }
  // Disperse sounding cells so each single ivory centre is easy to see.
  for(let i=0;i<count&&pool.length;i++){
    let j=0,score=-1;
    for(let k=0;k<pool.length;k++){
      const p=pool[k];
      const d=out.reduce((near,q)=>min(near,hypot(q.x-p.x,q.y-p.y)),min(w,h)*.23);
      const edge=min(p.x,w-p.x,p.y,h-p.y);
      const s=d*(.63+.37*cos(p.n*91.96+gen*2.38))*clamp(edge/(pitch*3),.028,1);
      if(s>score){j=k;score=s;}
    }
    out.push(pool.splice(j,1)[0]);
  }
  return out;
}

export function mount(host,api){
  const canvas=document.createElement('canvas');
  canvas.className='instrument-canvas'; canvas.tabIndex=0;
  canvas.setAttribute('role','application');
  canvas.setAttribute('aria-label','Drag the central hub to move the lens. Pull its rim to resize. Drag a blue cell up to tune it. Paint and erase on red, or pan with two fingers.');
  canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;touch-action:none;outline-offset:-3px';
  host.append(canvas);
  const c=canvas.getContext('2d',{alpha:false,willReadFrequently:true});
  const draw=optics(),contacts=new Map(),pending=[],slide={x:0,y:0};
  const bodies=positions.map(([u,v,r],k)=>({u,v,r,k,heat:0,pull:0}));
  let w=0,h=0,v,board=seedSlide(),generation=0,marks=[],dirty=true,t=0,last=-1,redraw=true,countdown=0;
  let idle=true,preview;
  function resize() {
    const W=canvas.clientWidth||1,H=canvas.clientHeight||1;
    const scale=min(devicePixelRatio||1,1.75,sqrt(1230000/(W*H)));
    if(w!==W||h!==H){
      w=W;h=H;canvas.width=round(w*scale);canvas.height=round(h*scale);
      c.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
      dirty=redraw=true;
    }
    v=camera(w,h,api.state.appearance,slide);
  }
  function timbre(k,pan){
    const s=api.state.sound;
    return {...s,tableCoefficients:ranks,pan:pan*s.spread,detune:sin(k*1.831)*3.7,
      tablePosition:clamp(s.tablePosition+.1*cos(k*2.12)),tableWarp:s.tableWarp};
  }
  const note=k=>api.quantize(api.state.sound['pipe'+k]+api.state.sound.register);
  function commit(time) {
    while(pending.length&&pending[0].when<=time) {
      const event=pending.shift();
      board=event.cells;generation=event.generation;marks=event.marks;
      dirty=redraw=true;idle=false;
    }
  }
  function onStep(step,when){
    if(countdown>0){countdown--;return;}
    const {sound,bpm}=api.state;
    countdown=sound.division-1;
    const prev=pending.at(-1);
    const next=advance(prev?.cells||board);
    const gen=(prev?.generation??generation)+1;
    const phrase=chords[(gen-1)%chords.length];
    const voices=choose(next.births,v,min(phrase.length,sound.voices),gen);
    const span=60/bpm*sound.division*.25;
    const accent=[1,.71,.85,.61][(gen-1)%4];
    // One leading valve can remain open through the following generation.
    // Look one turn ahead, without advancing the displayed or edited board.
    const carry=(prev?.marks||marks).filter(q=>q.tied&&next.cells[q.n]&&q.start+q.span>when);
    const lit=carry.map(q=>({...q,tied:false}));
    const forecast=voices.length?advance(next.cells).cells:null;
    let tied=false;
    for(let i=0;i<voices.length;i++){
      const k=phrase[i],cell=voices[i];
      const start=when+i*min(span*.032,.011);
      const options={...timbre(k,(cell.x/w-.5)*1.77),velocity:accent*(i===0?.96:.67),
        attack:min(sound.attack,.28*span),release:min(sound.release,1.68*span)};
      const sustain=!tied&&forecast[cell.n]===1;
      const gate=span*(sustain?1.73:i===0?.97:.52+.16*sin(gen*6.72+k));
      if(api.audio.pulse('colony-'+gen+'-'+i,note(k),options,start,gate)){
        lit.push({n:cell.n,k,start,span:sustain?span*1.73:span,tied:sustain});
        if(sustain)tied=true;
        if(i===0&&sound.air>0)api.audio.pulse('valve-'+gen,note(k)+12,
          {waveform:'sine',gain:sound.gain*sound.air*.45,attack:.009,decay:.039,sustain:.12,release:.07,
            index:2.1,ratio:2.713,cutoff:5400,pan:options.pan},start,.058);
      }
    }
    pending.push({...next,when,generation:gen,marks:lit});
  }

  const pos=p=>v.point(p.x,p.y);
  function mark(p,contact,initial){
    const [a,b]=pos(p),from=contact.last||[a,b],n=v.index(a,b);
    if(!initial && a===from[0]&&b===from[1])return;
    if(initial)contact.value=board[n]?0:1;
    const distance=max(1,Math.abs(a-from[0]),Math.abs(b-from[1]));
    for(let j=1;j<=distance;j++){
      const i=v.index(round(lerp(from[0],a,j/distance)),round(lerp(from[1],b,j/distance)));
      board[i]=contact.value;
      // A stroke between look-ahead and attack edits the arriving generation too.
      for(const q of pending)q.cells[i]=contact.value;
    }
    contact.last=[a,b];
    const degree=round((1-p.ny)*14)-4+api.state.sound.register;
    const options=timbre(n,(p.nx-.5)*1.6);
    const midi=api.quantize(degree);
    options.attack=.012;options.velocity=.8;options.minGate=.072;
    if(initial)api.noteOn(contact.id,midi,options);else api.noteUpdate(contact.id,midi,options);
    contact.info=(contact.value?'Seed':'Erase')+'  ·  '+api.noteName(midi);
    dirty=redraw=true;api.save();
  }
  function down(p){
    resize();commit(api.audio.snapshot().time);
    const d=hypot(p.x-v.cx,p.y-v.cy),center=d<max(27,.123*v.r);
    const rim=Math.abs(d-v.r)<min(19,max(11,v.r*.068));
    const kind=center?'move':rim?'size':d<v.r?'tune':'paint';
    const contact={x:p.x,y:p.y,px:p.x,py:p.y,kind,id:'culture-'+p.id,info:'',r:v.r};
    contacts.set(p.id,contact);
    if(kind==='paint'){
      const other=Array.from(contacts.values()).find(q=>q!==contact&&q.kind==='paint');
      if(other){
        api.noteCancel(other.id);
        if(other.original&&other.original.gen===generation){
          const {n,value}=other.original;board[n]=value;
          for(const q of pending)q.cells[n]=value;
        }
        other.kind=contact.kind='slide';
        dirty=true;
      } else {
        const n=v.index(...pos(p));contact.original={n,value:board[n],gen:generation};
        mark(p,contact,true);
      }
    }else if(kind==='size'){
      contact.d=d;contact.start=api.state.appearance.diameter;
    }else{
      let k=0;
      if(kind==='move'){
        contact.cx=v.cx;contact.cy=v.cy;
        contact.register=api.state.sound.register;contact.octave=api.state.sound.tablePosition;
      }else{
        let score=Infinity;
        for(const b of bodies){
          const cost=hypot(b.x-p.x,b.y-p.y)-.33*b.size;
          if(cost<score){k=b.k;score=cost;}
        }
      }
      contact.k=k;contact.value=api.state.sound['pipe'+k];
      api.noteOn(contact.id,note(k),{...timbre(k,p.nx-.5),minGate:.125});
    }
    move(p);
  }
  function move(p){
    const q=contacts.get(p.id);if(!q)return;
    const dx=p.x-q.x,dy=p.y-q.y;
    if(q.kind==='paint'){
      if(hypot(dx,dy)>8)q.original=null;
      mark(p,q,false);
    }else if(q.kind==='slide'){
      const n=Array.from(contacts.values()).filter(q=>q.kind==='slide').length;
      slide.x=modFloat(slide.x+(p.x-q.px)/(n*v.pitch));
      slide.y=modFloat(slide.y+(p.y-q.py)/(n*v.pitch));
      resize();dirty=true;q.info='Move slide';api.save();
    }else if(q.kind==='size'){
      const diameter=clamp(q.start+(hypot(p.x-v.cx,p.y-v.cy)-q.d)*q.start/q.r,.56,1.22);
      if(diameter!==api.state.appearance.diameter)api.setAppearance({diameter},{history:!q.edited});
      q.edited=true;
      q.info='Lens  ·  '+round(100*diameter)+'%';
    }else{
      const s=api.state.sound;
      if(q.kind==='move'){
        const x=clamp((q.cx+dx)/w,.13,.87),y=clamp((q.cy+dy)/h,.13,.87);
        if(dx||dy||q.edited) {
          api.setAppearance({lensX:v.wide?x:y,lensY:v.wide?y:x},{history:!q.edited});
          q.edited=true;
          api.setSound({register:clamp(q.register-round(dy/h*14),-7,7),tablePosition:clamp(q.octave+dx/w)});
        }
      }else{
        const value=clamp(q.value-round(dy/v.r*8),-10,18);
        if(value!==s['pipe'+q.k])api.setSound({['pipe'+q.k]:value});
      }
      api.noteUpdate(q.id,note(q.k),timbre(q.k,p.nx-.5));
      q.info=(q.kind==='move'?'Gather':'Pipe '+(q.k+1))+'  ·  '+api.noteName(note(q.k));
    }
    q.px=p.x;q.py=p.y;
    redraw=true;
  }
  function release(p,force){
    const q=contacts.get(p.id);if(!q)return;
    if(!force)move(p);
    if(q.kind!=='slide'&&q.kind!=='size')(force?api.noteCancel:api.noteOff)(q.id);
    contacts.delete(p.id);api.save();redraw=true;
  }
  const unbind=bindPointers(canvas,{down,move,up:p=>release(p,false),cancel:p=>release(p,true)});
  function cancel(){
    for(const q of contacts.values())api.noteCancel(q.id);
    contacts.clear();pending.length=0;marks=[];countdown=0;redraw=true;
  }
  function pose(time) {
    const touches=Array.from(contacts.values());
    for(const b of bodies) {
      const target=touches.find(q=>q.kind==='tune'&&q.k===b.k);
      const amount=api.reducedMotion?0:api.state.appearance.breath;
      const u=b.u+.053*sin(.71*t+b.k*74)*amount;
      const a=b.v+.075*cos(.52*t+b.k*396)*amount;
      const x=v.cx+v.r*u,y=v.cy+v.r*a;
      b.pull=lerp(b.pull,+!!target,api.reducedMotion?1:.32);
      if(target){b.tx=target.px;b.ty=target.py;}
      b.x=lerp(x,b.tx??x,b.pull);b.y=lerp(y,b.ty??y,b.pull);
      b.heat=target?1:0;b.angle=Math.atan2(a,u);
      b.size=v.r*b.r*(1+.16*b.pull+.09*amount*cos(t*.81+b.k));
    }
    const hot=[];
    if(idle&&(dirty||!preview))preview=choose(liveIds(board),v,api.state.sound.voices,1).map((q,i)=>({k:[0,1,3,5,6][i],n:q.n}));
    const points=idle?preview:marks;
    for(const q of points){
      if(!board[q.n]||(!idle&&q.start>time))continue;
      const age=time-q.start;
      const heat=idle ? .73 : clamp(1.32-age/(q.span*1.35));
      if(heat<.01)continue;
      const {x,y}=v.project(q.n);hot.push({x,y,heat});
      bodies[q.k].heat=max(heat,bodies[q.k].heat);
    }
    return hot;
  }
  function frame(now,dt){
    const snap=api.audio.snapshot();
    commit(snap.time);
    // The HUD can reflow one frame after a screen rotation. Check the actual
    // surface even when reduced motion has suspended the idle animation.
    if(w!==canvas.clientWidth||h!==canvas.clientHeight)resize();
    if(!redraw && !contacts.size && now-last<.032)return;
    if(!redraw && api.reducedMotion&&!api.state.playing&&!contacts.size)return;
    const elapsed=last<0?dt:min(.08,now-last);
    last=now;redraw=false;
    resize();
    t=api.reducedMotion?0:t+elapsed*api.state.appearance.breath;
    const hot=pose(snap.time);
    draw(c,v,board,api.state.appearance,bodies,hot,t,clamp(snap.rms*8),dirty);
    dirty=false;
    const info=Array.from(contacts.values()).at(-1)?.info;
    if(info){
      const q=Array.from(contacts.values()).at(-1);
      c.save();
      c.font='12px "SFMono-Regular", Consolas, monospace';
      const width=c.measureText(info).width+20;
      const x=clamp(q.px,width*.5+5,w-width*.5-5),y=q.py<71?q.py+53:q.py-48;
      c.textAlign='center';c.textBaseline='middle';
      c.fillStyle='#04080ddd';c.fillRect(x-width*.5,y-12,width,24);
      c.fillStyle='#ffefce';c.fillText(info,x,y);c.restore();
    }
    api.setStatus(info||('Gen '+String(generation).padStart(3,'0')+'  ·  '+liveIds(board).length+' cells'));
  }
  function update(k,kind){
    if(kind==='appearance'){dirty=true;resize();}
    if(k==='division')countdown=0;
    if(k==='voices')preview=null;
    redraw=true;
  }
  function setData(data) {
    if(!Array.isArray(data?.live)||data.live.length>N*N||!data.live.every(n=>Number.isInteger(n)&&n>=0&&n<N*N))return;
    board.fill(0);for(const n of data.live)board[n]=1;
    generation=clamp(floor(data.generation),0,1000000000);
    slide.x=modFloat(clamp(data.x,0,N));slide.y=modFloat(clamp(data.y,0,N));
    pending.length=0;dirty=redraw=true;idle=generation===0;marks=[];
  }
  resize();pose(0);
  return {frame,onStep,update,cancel,resize,
    keyboardOptions:k=>timbre(k,(k-3.5)/6),
    setPlaying(playing){if(!playing){commit(api.audio.snapshot().time);pending.length=0;marks=[];countdown=0;redraw=true;}},
    getData:()=>({live:liveIds(board),generation,x:slide.x,y:slide.y}),
    setData,destroy(){unbind();cancel();canvas.remove();}
  };
}
function liveIds(board){
  const ids=[];
  for(let i=0;i<board.length;i++)if(board[i])ids.push(i);
  return ids;
}
function modFloat(n){return ((n%N)+N)%N;}
