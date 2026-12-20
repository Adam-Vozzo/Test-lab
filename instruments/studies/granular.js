import {bindPointers,clamp,createSurface,lerp,rgba,seeded,TAU} from '../kit.js';
import {createFold} from './granular-fold.js';
import {createVoice,cuts} from './granular-voice.js';

const ink=['#ffef97','#ffb4c7','#acd9ff'],paper='#fff3e7',film='#1e021d';
const faders=['freeze','stretch','scatter'];
const range=(key,label,min,max,step,section,description,unit='')=>({key,label,min,max,step,section,description,unit});
export const definition={
  id:'granular',name:'Past / Future',commonSoundControls:false,layoutMode:'single',bpm:84,trimDb:5,
  theme:{bg:film,fg:paper,muted:'#c69fb8',accent:ink[0]},
  defaultSound:{freeze:.36,stretch:.81,scatter:.46,choir:.74,pitch:0,stereo:.63,toneCutoff:5100,
    straw:.202,rose:.518,blue:.838,echo:.18,feedback:.29,delayTime:.33},
  soundControls:[
    range('freeze','Freeze',0,1,.01,'Time','Slow the free windows and suspend the fabric. A pinned window stays put.'),
    range('stretch','Stretch',0,1,.01,'Time','Lengthen the overlapping fragments from 72 to 492 milliseconds.'),
    range('scatter','Scatter',0,1,.01,'Time','Spread loose grains through the sample, pitch and stereo field.'),
    range('choir','Choir',0,1,.01,'Time','Bring up the answering voices. Spread two fingers on the fold.'),
    range('pitch','Transpose',-12,12,1,'Time','Lift or lower the knot to tune the whole choir.','st'),
    range('stereo','Stereo width',0,1,.01,'Time','Pull the orbiting cluster sideways to separate the voices.'),
    range('toneCutoff','Air',600,11000,25,'Time','Roll off the upper harmonics and consonants.','Hz'),
    ...cuts.map((key,i)=>range(key,['Straw','Rose','Blue'][i],.08,.92,.001,'Source',
      'Centre of this cut in the eight-second voice. Drag to scrub or tap its frame to pin.'))
  ],
  defaultAppearance:{knotX:.514,knotY:.528,twist:0,width:1,pointSize:1,pointDensity:1,orbit:.54},
  appearanceControls:[
    range('knotX','Knot across',.16,.84,.001,'Fold','Drag the waist of the fold to move the twist through time.'),
    range('knotY','Knot height',.17,.83,.001,'Fold','Position of the suspended point between ruler and score.'),
    range('twist','Torsion',-1.3,1.3,.01,'Fold','Turn two fingers to roll the sheet through its depth.'),
    range('width','Billow',.45,1.24,.01,'Fold','Spread two fingers to open the folds.'),
    range('pointSize','Grain size',.55,1.6,.05,'Fold','Width of each square on the suspended sheet.'),
    range('pointDensity','Thread count',.35,1.6,.05,'Fold','Number of visible squares. Sound and pin stay intact.'),
    range('orbit','Arc height',0,1,.01,'Fold','Drag the orbiting cluster vertically to lift its dotted trail.')
  ]
};

function bounds(surface){
  const {width:w,height:h,dpr}=surface;
  const portrait=h>w*1.12,short=h<435,narrow=w<560;
  const pad=Math.max(10,w*.02),span=w-2*pad;
  const mid=short?h*.163:h*.14;
  const band=short?Math.max(29,h*.097):clamp(h*.093,42,93);
  const rule=mid+band*.5+(short?5:10);
  const top=rule+3,bottom=h*(portrait?.713:short?.85:.873);
  const beatW=portrait?span*.96:clamp(w*.222,172,w*.31);
  const beatX=portrait?(w-beatW)/2:pad+w*.012;
  const beatY=h*(portrait?.732:short?.722:.742),beatH=h*(portrait?.054:short?.05:.046);
  const faderY=h-(narrow?36:Math.max(21,h*.07));
  const faderW=span/3;
  const font=clamp(Math.min(w/78,h/42),11,23);
  const tracks=faders.map((key,i)=>{
    const left=pad+i*faderW;
    const start=left+(narrow?faderW*.09:faderW*.08+font*5.95);
    return {key,left,start,end:left+faderW*.91,y:faderY+(narrow?10:0)};
  });
  return {w,h,dpr,portrait,narrow,short,pad,span,mid,band,rule,top,bottom,beatW,beatH,beatX,beatY,tracks,font,faderY};
}
function square(c,x,y,d){
  c.fillRect(x-d/2,y-d/2,d,d);
}
function type(c,str,x,y,size,bold=false,spacing=.1){
  c.font=(bold?'bold ':'')+size+'px "SFMono-Regular", Consolas, monospace';
  c.textBaseline='middle';
  for(const ch of str){
    c.fillText(ch,x,y);
    x+=size*(.61+spacing);
  }
  return x;
}
function drawTime(c,L,windows,pin,levels,peaks){
  const {w,h,pad,span,short,rule,mid,band}=L;
  const size=clamp(Math.min(h*.027,w*.038),short?11:13,28);
  c.fillStyle=paper;
  const end=type(c,'PAST / ',pad,short?13:h*.051,size,false,.18);
  type(c,'FUTURE',end,short?13:h*.051,size,true,.18);
  const divisions=span>600?52:28;
  c.fillStyle=rgba(paper,.49);
  c.fillRect(pad,rule,span,.9);
  for(let i=0;i<=divisions;i++){
    const d=i%4===0?band*.33:band*.076;
    c.fillRect(pad+span*i/divisions,rule-d*.5,1,d);
  }
  for(const {x,width,i} of windows){
    const left=x-width/2,y=mid-band*.5;
    c.fillStyle=rgba(ink[i],.11+clamp(levels[i])*.18+(pin===i?.052:0));
    c.fillRect(left,y,width,band);
    c.strokeStyle=ink[i];c.lineWidth=clamp(w*.0013,1.25,2.4);
    c.strokeRect(left,y,width,band);
    if(pin===i){
      const s=clamp(band*.25,short?10:14,22);
      c.fillStyle=ink[i];
      c.beginPath();
      for(const [a,b] of [[-.4,-1.27],[.4,-1.27],[.4,-1.04],[.25,-1.04],[.28,-.62],[.51,-.43],[.51,-.27],[.06,-.27],[0,.28],[-.06,-.27],[-.51,-.27],[-.51,-.43],[-.28,-.62],[-.25,-1.04],[-.4,-1.04]])c.lineTo(x+a*s,y+b*s);
      c.fill();
    }
  }
  const count=Math.min(320,Math.floor(span/clamp(band/16,2.7,L.portrait?3.1:6)));
  const dx=span/count,dy=Math.min(band/12,dx*1.26);
  const dot=Math.min(dx,dy)*.706;
  for(let j=0;j<count;j++){
    const x=pad+(j+.5)*dx;
    const lane=windows.find(b=>Math.abs(x-b.x)<=b.width*.5);
    c.fillStyle=lane?ink[lane.i]:paper;
    const a=peaks[Math.floor((j+.5)*peaks.length/count)];
    const n=Math.round(a**1.44*band*.39/dy);
    for(let k=-n;k<=n;k++)square(c,x,mid+dy*k,dot);
  }
}

function drawScore(c,L,rows,cell,pin,sound){
  const {beatX,beatY,beatH,beatW,narrow,tracks,font,h}=L;
  const pitch=beatW/24,d=pitch*.58;
  for(let row=0;row<3;row++){
    const y=beatY+beatH*row;
    for(let i=0;i<24;i++){
      const x=beatX+(i+.5)*pitch;
      c.fillStyle=i===cell?paper:ink[pin??0];
      if(rows[row][i])square(c,x,y,i===cell?d*1.48:d);
      else{c.globalAlpha=.62;c.fillRect(x-pitch/2,y+d*.84,pitch,.85);c.globalAlpha=1;}
      if(i===cell){c.fillStyle=ink[row];c.fillRect(x-pitch*.42,y+d*1.36,pitch*.84,1.6);}
    }
  }
  for(const {key,left,start,end,y} of tracks){
    c.fillStyle=paper;
    const text=key[0].toUpperCase()+key.slice(1);
    type(c,text,narrow?start:left+font*1.38,narrow?y-22:y,font);
    c.fillStyle=rgba(paper,.72);c.fillRect(start,y,end-start,1);
    c.fillStyle=paper;
    square(c,lerp(start,end,sound[key]),y+.5,clamp(font*.76,9,16));
    if(key!=='freeze'){
      c.fillStyle=rgba(paper,.55);c.fillRect(left,y-Math.min(14,h*.017),1,Math.min(28,h*.034));
    }
  }
}

const random=seeded(155);
const dust=Array.from({length:84},()=>[random(),random()-.5,random()]);
function drawAir(c,L,windows,pin,clock,look,sound,levels,pulls,drag){
  const {w,top,bottom,mid,band}=L,h=bottom-top;
  const x=w*look.knotX,y=top+h*look.knotY;
  const scale=clamp(Math.sqrt(w*h/940000),.51,1.4);
  const lane=pin??0;
  // A little falling thread physically joins the chosen syllable to its fold.
  const seed=windows[lane].x;
  const target=pulls.find(p=>p.from===lane);
  const tx=target?target.x*w:lerp(seed,x,.135);
  const ty=target?top+target.y*h:top+h*(lane===2?.214:.32);
  const start=mid+band*.5;
  c.fillStyle=ink[lane];
  for(const [phase,drift,sz] of dust.slice(0,target?65:23)){
    const u=(phase+clock*.33)%1;
    const dx=Math.sin(u*4+clock+phase*3)*u;
    const px=lerp(seed,tx,u*u)+(drift*.115+dx*.024)*Math.sin(u*2.5)*w;
    c.globalAlpha=1-u*.56;
    square(c,px,lerp(start,ty,u),scale*(3.4+sz*3+levels[lane]));
  }
  c.globalAlpha=1;
  const reach=w*(.18+sound.stereo*.14);
  const crest=top+h*(.17-.152*look.orbit);
  const orbit=u=>({x:x+reach*(u-.238),y:crest+(y-crest)*(u- .61)**2*2.24});
  for(let i=0;i<42;i++){
    const u=i/42,p=orbit(u);
    c.fillStyle=rgba(paper,clamp(1.58-u*1.55));
    square(c,p.x,p.y,scale*(3.45-1.3*u));
  }
  const ball=drag?{x:drag.px,y:drag.py}:orbit(.218+.13*Math.sin(clock*.94));
  const radius=scale*(23+levels[lane]*9);
  for(let j=-5;j<=5;j++)for(let k=-5;k<=5;k++){
    const r=(k*k+j*j)/27;
    if(r>1)continue;
    const dx=(k+.24*Math.sin(clock*2+j*3))/5;
    c.fillStyle=dx<-.18?ink[lane]:dx>.47?ink[(lane+1)%3]:paper;
    c.globalAlpha=.92-r*.36;
    square(c,ball.x+dx*radius,ball.y+(j+.26*Math.cos(clock*2+k))/5*radius,scale*(4.5-r*2.3));
  }
  c.globalAlpha=1;
  for(const p of pulls){
    const px=p.x*w,py=top+p.y*h;
    c.fillStyle=ink[p.lane];
    for(const [phase,drift,sz] of dust){
      const angle=phase*TAU+clock*3.5;
      const r=(18+drift*32)*scale*p.strength;
      c.globalAlpha=clamp(p.strength*(1-Math.abs(drift)));
      square(c,px+Math.cos(angle)*r,py+Math.sin(angle)*r,scale*(1.7+sz*3));
    }
    c.globalAlpha=1;
  }
  return ball;
}

export function mount(host,api){
  const surface=createSurface(host,{bg:film,desynchronized:false,
    label:'Tap a window to pin it, drag to scrub or pull it into the fold. Move the knot to tune. Spread two fingers to open the choir. Paint the three rhythm rows.'});
  const {canvas,ctx:c}=surface;
  const score={pin:0,rows:['111100011111001000100001','111100011111010001001000','111000011111001000110001'].map(str=>Array.from(str,Number))};
  const contacts=new Map(),trails=[],fold=createFold(),voice=createVoice(api,score,contacts);
  let L=bounds(surface),clock=0,ball=null,energy=0,serial=0,gesture=null;
  function windows(time){
    return cuts.map((key,i)=>({i,key,x:L.pad+L.span*voice.position(i,time),width:L.span*.156}));
  }
  function scoreHit(p){
    const row=Math.round((p.y-L.beatY)/L.beatH);
    const cell=Math.floor((p.x-L.beatX)/L.beatW*24);
    return row>=0&&row<3&&cell>=0&&cell<24?{row,cell}:null;
  }
  function edit(q,p){
    const hit=scoreHit(p);
    if(!hit)return;
    q.lane=hit.row;
    const row=score.rows[hit.row];
    q.paint??=1-row[hit.cell];
    const last=q.last?.row===hit.row?q.last.cell:hit.cell;
    row.fill(q.paint,Math.min(last,hit.cell),Math.max(last,hit.cell)+1);
    q.last=hit;
  }
  function updatePair(){
    const pair=[...contacts.values()].filter(q=>q.role==='fold'||q.role==='slice');
    if(pair.length<2){gesture=null;return;}
    const [a,b]=pair,dx=a.px-b.px,dy=a.py-b.py;
    const angle=Math.atan2(dy,dx),dist=Math.hypot(dx,dy);
    const {appearance,sound}=api.state;
    if(!gesture){
      gesture={angle,dist,width:appearance.width,twist:appearance.twist,choir:sound.choir};
      return;
    }
    const delta=(dist-gesture.dist)/Math.min(L.w,L.h);
    const turn=angle-gesture.angle;
    api.setAppearance({width:gesture.width+delta*1.63,twist:gesture.twist+Math.atan2(Math.sin(turn),Math.cos(turn))},{history:false});
    api.setSound({choir:gesture.choir+delta*2});
  }
  function change(q,p){
    q.px=p.x;q.py=p.y;
    const dx=p.x-q.startX,dy=p.y-q.startY;
    const x=clamp(p.x/L.w),y=clamp((p.y-L.top)/(L.bottom-L.top));
    q.x=x;q.y=y;
    if(Math.hypot(dx,dy)>4)q.moved=true;
    if(q.role==='score'){edit(q,p);return;}
    if(q.role==='scale'){
      const {key,start,end}=q.track;
      api.setSound({[key]:clamp((p.x-start)/(end-start))});
      return;
    }
    if(q.role==='orbit'){
      api.setSound({stereo:q.stereo+dx*2.7/L.w});
      api.setAppearance({orbit:q.orbit-dy*3/L.h},{history:!q.recorded});
      q.recorded=true;return;
    }
    if(q.role==='slice'&&p.y<=L.rule+10){
      if(q.moved||q.outside){
        const value=clamp(q.position+dx/L.span,.08,.92);
        api.setSound({[cuts[q.lane]]:value});
      }
      return;
    }
    if(q.role==='slice')q.from=q.lane;
    q.pull=true;
    if(gesture){updatePair();return;}
    if(!q.moved){q.degree=Math.round((.528-y)*9);return;}
    const pitch=Math.round((.528-y)*25);
    q.degree=0;
    api.setAppearance({knotX:x,knotY:y},{history:!q.recorded});
    api.setSound({pitch});
    api.setStatus(api.noteName(api.state.root+pitch)+' · '+Math.round(api.state.sound[cuts[q.lane]]*8000)+' ms');
    q.recorded=true;
  }
  function down(p){
    surface.resize();L=bounds(surface);
    const {sound,appearance}=api.state;
    const q={id:'finger'+(++serial),lane:score.pin??0,role:'fold',startX:p.x,startY:p.y,
      px:p.x,py:p.y,degree:0,strength:1};
    if(p.y<L.rule+9){
      const closest=windows(voice.activity().time).sort((a,b)=>Math.abs(a.x-p.x)-Math.abs(b.x-p.x))[0];
      q.role='slice';q.lane=closest.i;
      q.outside=Math.abs(closest.x-p.x)>closest.width*.5;
      q.position=q.outside?(p.x-L.pad)/L.span:sound[closest.key];
    }else if(p.y>=L.faderY-(L.narrow?23:Math.min(25,L.h*.05))){
      q.role='scale';q.track=L.tracks[clamp(Math.floor((p.x-L.pad)*3/L.span),0,2)];
    }else if(scoreHit(p)){
      q.role='score';
    }else if(ball&&Math.hypot(p.x-ball.x,p.y-ball.y)<Math.max(21,L.w*.019)){
      q.role='orbit';q.orbit=appearance.orbit;q.stereo=sound.stereo;
    }
    contacts.set(p.id,q);
    updatePair();change(q,p);voice.start();
  }
  function end(p,cancelled=false){
    const q=contacts.get(p.id);
    if(!q)return;
    if(!cancelled&&q.role==='slice'&&!q.moved&&!q.outside){
      const pin=score.pin===q.lane?null:q.lane;
      if(pin!==null)api.setSound({[cuts[pin]]:voice.position(pin,voice.activity().time)});
      score.pin=pin;
      api.setStatus(pin===null?'Scanning':cuts[pin].toUpperCase()+' · PINNED');
    }
    if(q.pull&&!cancelled)trails.push(q);
    contacts.delete(p.id);
    gesture=null;updatePair();
    voice.release(q,cancelled);api.save();
  }
  const unbind=bindPointers(canvas,{down,move(p){const q=contacts.get(p.id);if(q)change(q,p);},
    up:p=>end(p),cancel:p=>end(p,true)});
  function cancel(){contacts.clear();trails.length=0;gesture=null;voice.cancel();}
  return {
    frame(t,dt){
      surface.resize();L=bounds(surface);
      const {sound,appearance}=api.state;
      const {levels,time,cell}=voice.activity();
      const boxes=windows(time);
      energy=lerp(energy,clamp(levels[0]+levels[1]+levels[2]),1-Math.exp(-dt*9));
      clock+=dt*(api.reducedMotion?0:(.47+energy*.36)*(1-sound.freeze*.93));
      for(let i=trails.length-1;i>=0;i--){
        trails[i].strength*=Math.exp(-dt*(5.5-sound.stretch*3));
        if(trails[i].strength<.025)trails.splice(i,1);
      }
      const pulls=[...contacts.values()].filter(q=>q.pull).concat(trails).slice(0,5);
      c.fillStyle=film;c.fillRect(0,0,L.w,L.h);
      fold(c,L,appearance,sound,clock,energy,pulls,voice.peaks);
      drawTime(c,L,boxes,score.pin,levels,voice.peaks);
      const drag=[...contacts.values()].find(q=>q.role==='orbit');
      ball=drawAir(c,L,boxes,score.pin,clock,appearance,sound,levels,pulls,drag);
      drawScore(c,L,score.rows,cell,score.pin,sound);
    },
    onStep:voice.onStep,setPlaying:voice.setPlaying,cancel,
    getData(){return {pin:score.pin,rows:score.rows.map(row=>row.slice())};},
    setData(data){
      if([0,1,2,null].includes(data?.pin))score.pin=data.pin;
      if(Array.isArray(data?.rows)&&data.rows.length===3&&data.rows.every(row=>Array.isArray(row)&&row.length===24))
        score.rows=data.rows.map(row=>row.map(n=>n===1?1:0));
    },
    destroy(){cancel();unbind();voice.destroy();surface.destroy();}
  };
}
