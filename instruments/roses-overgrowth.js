import {clamp,seeded,rgba} from './kit.js';

// One continuous ecosystem, deliberately crossing the console and sculpture seams.
export function createOvergrowth(canvas,api){
 const c=canvas.getContext('2d'),terrain=document.createElement('canvas'),g=terrain.getContext('2d');
 let key='',vines=[],spores=[],drops=[];
 const snap=(n,p)=>Math.round(n/p)*p;
 function rebuild(v,layout){
  const w=canvas.width,h=canvas.height,p=Math.max(1,v.pixelScale||2),random=seeded(7834),left=layout.left;
  terrain.width=w;terrain.height=h;vines=[];spores=[];
  // Broken copper traces, solder pads and stratified substrate under the growth.
  for(let i=0;i<Math.min(110,w*h/11000);i++){
   const x=random()*w,y=random()*h,len=20+random()*100;
   g.strokeStyle=rgba(i%4?'#4e7465':'#825277',.10+random()*.15);g.lineWidth=1;g.beginPath();g.moveTo(x,y);g.lineTo(x+len*.4,y);g.lineTo(x+len*.6,y+len*.22);g.lineTo(x+len,y+len*.22);g.stroke();
   g.fillStyle='#426b5d36';g.fillRect(x-1,y-1,3,3);
  }
  // Ruined machine ribs, offset slivers, exposed traces; no enclosing frame.
  const {wide,gap}=layout,seam=(wide?left.x+left.w:left.y+left.h)+gap*.5,span=wide?h:w;
  g.save();
  if(!wide)g.transform(0,1,1,0,0,0);
  for(let k=0;k<span/24;k++){
   const y=k*24,xx=seam+Math.sin(k*.8)*(wide?8:2),ww=(wide?9:2)+random()*(wide?16:5);
   g.fillStyle=k%3?'#17312f':'#2e293e';g.fillRect(snap(xx-ww/2,p),snap(y,p),ww,4+random()*13);
   g.fillStyle='#63ad8636';g.fillRect(xx,y,ww*.5,1);
   if(k%3===0){g.strokeStyle='#5a87894a';g.beginPath();g.moveTo(xx,y);g.lineTo(xx-8,y+8);g.lineTo(xx-8,y+20);g.stroke();}
  }
  g.restore();
  // Keep tendrils on the margins. Two shoots cross the stacked join.
  const sx=seam/w,sy=seam/h;
  const anchors=wide?[
   [.002,.99,.021,.39],[sx,.99,sx-.004,.35],[.017,.94,.004,.68],
   [sx,.83,sx+.025,.56],[sx,.97,sx+.012,.30],[sx,0,sx-.012,.58],
   [.99,.03,.991,.56],[.99,.02,.95,.08],[.85,0,.99,.03],
   [.002,.03,.18,.016],[.01,.41,.02,.13],[.995,.99,.981,.70]
  ]:[
   [.012,.99,.02,.68],[.99,1,.98,.72],[.012,.90,.01,.59],
   [.99,sy+.07,.94,sy],[.004,sy+.23,.019,sy-.08],[.99,sy+.11,.99,sy-.16],
   [.01,sy,.20,sy+.018],[.99,.99,.89,.97],[.99,.01,.99,.29],
   [.01,.99,.21,.975],[.99,sy,.75,sy+.01],[.99,.95,.976,.78]
  ];
  for(let a=0;a<anchors.length;a++){
   const [ax,ay,bx,by]=anchors[a],points=[];const length=48;
   for(let j=0;j<=length;j++){
    const f=j/length,bend=Math.sin(f*Math.PI)*(wide?11:5),
     x=(ax+(bx-ax)*f)*w+Math.sin(f*8+a)*bend,
     y=(ay+(by-ay)*f)*h+Math.sin(f*9+a)*bend;
    points.push({x:snap(x,p),y:snap(y,p),f});
   }
   vines.push({points,phase:random()*6.28,type:a%4,thick:a%3===0,seed:random(),branches:Array.from({length:24},()=>random())});
  }
  for(let i=0;i<150;i++)spores.push({x:random()*w,y:random()*h,phase:random()*6.28,speed:3+random()*12,seed:random()});
  // Dense moss colonies with scalloped, uneven silhouettes rooted in the floor and seams.
  for(let i=0;i<Math.min(34000,w*h/24)*(v.growthDensity??1);i++){
   const x=random()*w,y=random()*h;
   const margin=Math.min(x,w-x),floor=Math.exp(-(h-y)/68-margin/(wide?34:17)),
    edge=Math.exp(-Math.abs((wide?x:y)-seam)/(wide?14:5))*(wide?.25+.75*Math.sin(y*.011)**2:.08+.92*Math.exp(-margin/54)),
    ceiling=Math.exp(-y/30-margin/24);
   if(random()>Math.max(floor*.9,edge*.7,ceiling*.7))continue;
   const colour=['#183c34','#295743','#4b7d59','#326675','#603655','#906293'][Math.floor(random()*6)];
   g.fillStyle=rgba(colour,.55+random()*.4);g.fillRect(snap(x,p),snap(y,p),p*(1+Math.floor(random()*3)),p*(1+Math.floor(random()*4)));
  }
 }
 function draw(v,t,snapShot,layout){
  const w=canvas.width,h=canvas.height,p=Math.max(1,v.pixelScale||2),density=v.growthDensity??1,glow=v.bioGlow??.8,life=clamp(snapShot.rms*9),mt=api.reducedMotion?0:t*(v.growthMotion??.45);
  const next=[w,h,p,density,layout.wide,layout.left.w,layout.left.h,layout.gap].join('/');if(next!==key){key=next;rebuild(v,layout);}
  c.clearRect(0,0,w,h);c.drawImage(terrain,0,0);
  // Quiet bioluminescent fog sits behind bright, individually resolved pixel tips.
  for(const q of [[.49,.7,120,'#26d6bc'],[.05,.91,120,'#68ab6c'],[.95,.09,110,'#d94d9e']]){
   const r=q[2]*Math.min(w/1000,1),a=c.createRadialGradient(q[0]*w,q[1]*h,0,q[0]*w,q[1]*h,r);a.addColorStop(0,rgba(q[3],(.045+life*.04)*glow));a.addColorStop(1,'transparent');c.fillStyle=a;c.fillRect(q[0]*w-r,q[1]*h-r,r*2,r*2);
  }
  for(let n=0;n<Math.min(vines.length,Math.ceil(vines.length*density));n++){
   const vine=vines[n],pts=vine.points;c.beginPath();
   for(let j=0;j<pts.length;j++){const q=pts[j],sway=Math.sin(mt+vine.phase+q.f*4)*q.f*5,x=q.x+sway,y=q.y;if(j){c.lineTo(x,pts[j-1].y);c.lineTo(x,y);}else c.moveTo(x,y);}
   c.strokeStyle=rgba('#0d2220',.98);c.lineWidth=(vine.thick?3:2)*p;c.stroke();
   c.strokeStyle=rgba(v.mossColour||'#62a58c',.48+life*.2);c.lineWidth=p;c.stroke();
   for(let j=3;j<pts.length-2;j+=1){
    const q=pts[j],f=q.f;
    // Bare weathered spans alternate with dense colonies; the plant has a hierarchy.
    const colony=n===0||n===2?f<.55:n===4?f<.40:n===9?f>.12&&f<.8:n===6?f>.35&&f<.72:n===11?f<.5:(j%7===0);
    if(!colony)continue;
    const sway=Math.sin(mt+vine.phase+f*4)*f*5,x=q.x+sway,y=q.y,side=j%4===1?-1:1,r=vine.branches[j%24],length=(15+r*32)*(1-f*.35)*Math.min(w/1050,h/620,1);
    if(vine.type===2){ // thin hanging roots with luminous terminal seed pods
     c.strokeStyle=rgba(v.mossColour,.42);c.lineWidth=p;c.beginPath();c.moveTo(x,y);c.lineTo(x+side*length*.5,y+length*.3);c.lineTo(x+side*length*.5,y+length);c.stroke();
     const xx=x+side*length*.5,yy=y+length;c.fillStyle=rgba('#8fe2bc',(.5+.3*Math.sin(mt*2+j))*glow);c.fillRect(xx-p,yy,3*p,2*p);
    }else if(vine.type===3){ // branching pink coral / fungal cups
     c.fillStyle=rgba('#543450',.9);c.fillRect(x+side*length*.3,y-3*p,length*.6,4*p);c.fillStyle=rgba('#d775b5',.6*glow);c.fillRect(x+side*length*.3,y-4*p,length*.6,p);c.fillStyle='#6e4879';c.fillRect(x+side*length*.3+p*2,y-5*p,length*.6-p*4,p);if(j%4===0){c.shadowBlur=10;c.shadowColor='#ef60bb';c.fillStyle=rgba('#ffc2e7',.9*glow);c.fillRect(x+side*length*.3,y-4*p,p*2,p);c.shadowBlur=0;}
    }else{
     for(const dir of [-1,1]){
      const ll=length*(dir===1?1:.7),offset=j%2?5:-3;
      for(let k=0;k<ll;k+=p){const f2=k/ll,ww=Math.max(p,Math.sin(f2*Math.PI)*ll*.48),xx=x+dir*k*.88,yy=y-k*.5+offset;
       c.fillStyle=rgba('#142e2a',.98);c.fillRect(snap(xx-ww/2,p)-p,snap(yy,p),snap(ww,p)+p*2,p*2);
       c.fillStyle=rgba(j%5?'#34654c':'#534267',.9);c.fillRect(snap(xx-ww/2,p),snap(yy,p),snap(ww,p),p*2);
       c.fillStyle=rgba(v.mossColour,.65);c.fillRect(snap(xx,p),snap(yy,p),p,p);
       if(k%(p*3)===0){c.fillStyle=rgba('#a4d6a0',.5*glow);c.fillRect(snap(xx+ww*.25,p),snap(yy,p),p,p);c.fillStyle=rgba('#79b299',.45);c.fillRect(snap(xx-ww*.3,p),snap(yy+p,p),p,p);}
      }
     }
    }
    // Rare high-luminance tips, not a uniform global glow.
    if(j%13===3){const a=(.75+.25*Math.sin(mt*1.5+vine.phase+j))*glow;const tint=n%3?'#45ffd0':'#ff72c2';const halo=c.createRadialGradient(x,y,0,x,y,17);halo.addColorStop(0,rgba(tint,.32*a));halo.addColorStop(1,'transparent');c.fillStyle=halo;c.fillRect(x-17,y-17,34,34);c.shadowBlur=12;c.shadowColor=tint;c.fillStyle=rgba(n%3?'#c8ffe7':'#ffe0f4',a);c.fillRect(snap(x,p),snap(y,p),p*3,p*2);c.shadowBlur=0;}
   }
  }
  // Slowly drifting fragments emerge from broken traces. No full-screen strobes.
  if(density>0)for(let i=0;i<Math.min(spores.length,50+density*60);i++){
   const s=spores[i],x=(s.x+Math.sin(mt*.5+s.phase)*18+w)%w,y=(s.y-mt*s.speed%h+h)%h,a=(.12+.35*Math.pow(Math.sin(mt+s.phase),4))*glow;
   c.fillStyle=rgba(i%5?'#80ddbd':'#f0a3e1',a);if(i%7===0){c.font='9px monospace';c.fillText(['+','∴','┐','0','░'][i%5],x,y);}else c.fillRect(snap(x,p),snap(y,p),p,p);
  }
  const glitch=v.corrosion??.55;
  if(!api.reducedMotion&&glitch>0){const beat=Math.floor(t*7),r=seeded(beat+221);if(r()<glitch*.38){const y=r()*h,x=r()*w;for(let k=0;k<9;k++){c.fillStyle=rgba(k%2?'#86e9cc':'#dd569c',.16+r()*.24);c.fillRect(x+r()*65,y+k*2,2+r()*35,1);}}}
 }
 function rain(snapshot,layout,geom,points,colours){
  const {left,right:box,wide}=layout,now=snapshot.time;
  drops=drops.filter(d=>now-d.impact<.61);
  for(const d of drops){
   const age=now-d.impact;
   if(now<d.when)continue;
   const point=points[d.petal],pod=geom['step'+d.seed],colour=colours[d.flower];
   if(!point?.visible)continue;
   const x=box.x+point.x,y=box.y+point.y,originX=left.x+pod.x,originY=left.y+pod.y;
   const f=clamp((now-d.when)/(d.impact-d.when)),fade=clamp(1-age/.61);
   // Water travels from a memory pod through the seam, then falls with
   // the wind. The path is reprojected every frame when the camera moves.
   const seamX=left.x+left.w+layout.gap/2,seamY=left.y+left.h+layout.gap/2;
   const bx=x-d.wind*Math.min(box.w*.34,140),by=box.y+Math.min(point.y*.18,20);
   const lift=wide?.52:.32;
   const route=t=>{
    if(t<lift){
     const q=t/lift,s=1-q,ax=wide?seamX:originX,ay=wide?originY:seamY;
     return {x:s*s*s*originX+3*s*s*q*ax+3*s*q*q*(wide?seamX:bx)+q*q*q*bx,
             y:s*s*s*originY+3*s*s*q*ay+3*s*q*q*by+q*q*q*by};
    }
    const q=(t-lift)/(1-lift);
    return {x:bx+(x-bx)*q,y:by+(y-by)*q*(.35+.65*q)};
   };
   c.save();
   if(!api.reducedMotion){
    c.beginPath();c.moveTo(originX,originY);
    for(let k=1;k<=36;k++){const q=route(k/36*f);c.lineTo(q.x,q.y);}
    c.strokeStyle=rgba(colour,.58*fade);c.lineWidth=1;c.setLineDash([2,5]);c.stroke();c.setLineDash([]);
    const head=age<0?f:1-clamp(age/.42);
    for(let k=5;k>=0;k--){
     const travel=head+(age<0?-1:1)*k*.014;
     if(travel<0||travel>1)continue;
     const q=route(travel),size=k?2:4+d.velocity*3;
     c.fillStyle=rgba(k?colour:'#edfff9',(1-k/6)*fade);
     if(!k){c.shadowBlur=10;c.shadowColor=colour;}
     c.fillRect(Math.round(q.x-size/2),Math.round(q.y-size/2),size,size);
    }
    if(age<0&&head>lift){
     const tip=route(head),tail=route(Math.max(lift,head-.07));
     c.strokeStyle=rgba('#d8fff4',.86);c.lineWidth=2;
     c.beginPath();c.moveTo(tip.x,tip.y);c.lineTo(tail.x,tail.y);c.stroke();
    }
   }
   if(age>=0&&point.x>=0&&point.x<=box.w&&point.y>=0&&point.y<=box.h){
    const radius=api.reducedMotion?12:5+age*(28+26*d.velocity);
    c.shadowBlur=7;c.shadowColor=colour;
    c.strokeStyle=rgba('#f4fff7',fade);c.lineWidth=1.5;
    c.beginPath();c.ellipse(x,y,radius,radius*.56,0,0,Math.PI*2);c.stroke();
    c.fillStyle=rgba(colour,fade);c.fillRect(x-3,y-3,6,6);
   }
   c.restore();
  }
 }
 return{draw,
  queue(petal,when,velocity,impact,seed,flower,wind){
   drops.push({petal,when,velocity,impact,seed,flower,wind});
   if(drops.length>36)drops.shift();
  },
  rain,
  clear(){drops=[];},
  destroy(){terrain.width=terrain.height=0;vines=[];spores=[];drops=[];}
 };
}
