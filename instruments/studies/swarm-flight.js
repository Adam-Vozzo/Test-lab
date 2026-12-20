import {clamp,lerp,seeded,TAU} from '../kit.js';
import {light} from './swarm-machine.js';

// A ribbon through the lower bank, pinched at the copper neck, curling
// clockwise around the dark eye. The third coordinate is half the breadth.
const course=[
  [.315,.976,.063],[.45,.918,.111],[.62,.86,.214],[.739,.742,.19],
  [.855,.626,.158],[.799,.56,.064],[.68,.452,.088],
  [.55,.334,.145],[.489,.208,.181],[.655,.117,.189],
  [.829,.022,.195],[.958,.075,.14],[.98,.274,.1],
  [1.013,.571,.128],[.884,.562,.13],[.831,.336,.113],
];
function cubic(a,b,c,d,u){
  const v=1-u;return a*v*v*v+3*b*v*v*u+3*c*v*u*u+d*u*u*u;
}
const N=960;
function ribbon(){
  const table=[];
  for(let j=0;j<=N+1;j++){
    const a=j*5/N,i=Math.min(4,Math.floor(a)),u=a-i;
    const [p,q,r,s]=course.slice(i*3,i*3+4);
    const [x,y,width]=p.map((n,k)=>cubic(n,q[k],r[k],s[k],u));
    table.push({x,y,width});
  }
  for(let j=0;j<=N;j++){
    const a=table[j],b=table[j+1],dx=(b.x-a.x)*1.8,dy=b.y-a.y;
    const s=a.width/Math.hypot(dx,dy);
    a.nx=-dy*s/1.8;a.ny=dx*s;
  }
  return table;
}
const path=ribbon();

// Baked phases of a banking swallow. The shoulder leads the wrist and
// the outer primaries lag the downstroke, so a wing never simply scales.
function wings(){
  const sheet=document.createElement('canvas');sheet.width=96*16;sheet.height=112;
  const c=sheet.getContext('2d');
  for(let j=0;j<16;j++){
    const t=TAU*j/16;
    c.save();c.translate(48+j*96,56);
    for(const side of [-1,1]){
      c.save();c.scale(1,side);
      const elbow=16+Math.sin(t)*5,wrist=29+Math.sin(t-.64)*9,tip=38+Math.sin(t-1)*13;
      const sweep=Math.cos(t)*9;
      const g=c.createLinearGradient(0,0,0,tip);
      g.addColorStop(0,'#b8937f');g.addColorStop(.35,'#fff4dd');g.addColorStop(1,'#fffcf5');
      c.fillStyle=g;c.beginPath();c.moveTo(7,0);c.quadraticCurveTo(4+sweep,elbow,3+sweep,wrist);
      c.lineTo(-5+sweep*1.4,tip);c.quadraticCurveTo(-1+sweep,wrist,-5+sweep,elbow);
      c.lineTo(-9,3);c.closePath();c.fill();
      c.fillStyle='#dfc5ac';c.beginPath();c.moveTo(-3,1);c.lineTo(-23,8);c.lineTo(-15,1);c.fill();
      c.restore();
    }
    c.fillStyle='#fff8ed';c.beginPath();c.moveTo(-17,0);c.bezierCurveTo(2,-6,9,-5,14,0);c.bezierCurveTo(7,2,-5,3,-17,0);c.fill();
    c.restore();
  }
  return sheet;
}
function bird(c,sheet,x,y,angle,size,flap,alpha){
  c.save();c.globalAlpha=clamp(alpha);c.translate(x,y);c.rotate(angle);
  c.drawImage(sheet,(Math.floor(flap)&15)*96,0,96,112,-size*.43,-size*.5,size*.86,size);
  c.restore();
}
const ink=['#977f6c4c','#ba9b838a','#d1b49b91','#efdbc997','#f5e1cebb','#fff2e1df','#fff8ee','#ffa25cba','#ffe0aad9'];
export function flock(){
  const rand=seeded(18430),sheet=wings(),lines=ink.map(()=>[]);
  const particles=Array.from({length:7200},(_,i)=>{
    const near=i<118;
    return {
      u:rand(),band:(rand()+rand()+rand()-1.5)*(near?1.64:1.13),
      rate:.038+rand()*.028,phase:rand()*TAU,depth:rand(),near,
      x:0,y:0,dx:0,dy:0,bearing:0,visible:false,fade:rand()
    };
  });
  const motes=Array.from({length:710},()=>({u:rand(),drift:(rand()+rand()-1)*.18,stride:rand(),phase:rand()*TAU}));
  function draw(c,b,v,time,dt,touches,currents,energy,still){
    const {w,h}=b;
    const scale=clamp(Math.sqrt(w*h/1380000),.42,1.6);
    const count=Math.round(v.streakCount*clamp(scale*1.16,.64,1));
    const influence=currents.filter(e=>e.after>=0&&e.after<1.55);
    const force=v.windCoupling;
    const gust=influence.reduce((a,e)=>Math.max(a,Math.exp(-e.after*3.7)),0)*force;
    const air=force*(.55+energy*1.3),flow=dt*v.curl*(1+energy*.5);
    for(const list of lines)list.length=0;
    c.save();
    c.beginPath();c.rect(b.end,0,w-b.end,h);c.clip();
    const kTime=time*.86;
    for(let i=0;i<count;i++){
      const p=particles[i];
      p.u+=p.rate*flow;
      if(p.u>=1){p.u-=1;p.visible=false;}
      const u=p.u,depth=p.depth,phase=p.phase;
      const idx=u*N|0,pt=path[idx],q=path[idx+1],f=u*N-idx;
      const edge=clamp(Math.min(u*9,(1-u)*4));
      const fold=phase+kTime*2.4,noise=u*41-p.band*6-kTime;
      const d=p.band+.095*Math.sin(noise)+.054*Math.cos(u*79+p.band*9-kTime*2)+.024*Math.sin(fold);
      const local=lerp(pt.nx,q.nx,f)*d;
      let x=w*(lerp(pt.x,q.x,f)+local+.004*Math.sin(fold));
      let y=h*(lerp(pt.y,q.y,f)+lerp(pt.ny,q.ny,f)*d+.012*Math.cos(fold*.73));
      const neck=(u-.343)*12;
      y+=h*air*.026*Math.sin(kTime+u*31+p.band*1.5)/(1+neck*neck);
      let heat=0;
      for(const e of influence){
        const dist=(u-.345-e.after*.18)*26;
        if(Math.abs(dist)>2.4)continue;
        const wave=force*(1-e.after/1.55)/(1+dist*dist*2);
        x+=wave*h*.048*Math.sin(phase+u*14);y-=wave*h*.079*(.6+p.band);
        heat=Math.max(heat,wave);
      }
      let pushX=0,pushY=0;
      for(const t of touches){
        const rx=(x-t.x)/h,ry=(y-t.y)/h,rr=rx*rx+ry*ry;
        if(rr>.23)continue;
        const pull=t.strength*v.disturbance*(.97+Math.sqrt(t.level)*2)*h/((1+rr*56)**2);
        pushX+=(rx*.65-ry*2.5)*pull;pushY+=(ry*.65+rx*2.5)*pull;
        heat=Math.max(heat,t.strength/(1+rr*38));
      }
      const ease=still?1:1-Math.exp(-dt*8);
      p.dx+=(pushX-p.dx)*ease;p.dy+=(pushY-p.dy)*ease;
      x+=p.dx;y+=p.dy;
      const dx=(q.x-pt.x)*w,dy=(q.y-pt.y)*h;
      let vx=dx,vy=dy;
      if(p.visible&&dt>0){
        const step=Math.max(dt*p.rate*v.curl*N,.2);
        vx=dx*.3+(x-p.x)/step*.7;vy=dy*.3+(y-p.y)/step*.7;
      }
      p.x=x;p.y=y;p.visible=true;
      const length=1/(Math.sqrt(vx*vx+vy*vy)||1);
      const ux=vx*length,uy=vy*length;
      const beat=Math.sin(time*(8+depth*6)+phase);
      const bank=.55+.45*Math.cos(noise*1.75+phase*.31);
      const fade=clamp(Math.min((x-b.end)/(w*.105),(h-y)/(h*.112)));
      const veil=clamp((fade*edge-p.fade*.83)*5.9);
      const shine=veil*(.12+depth*.73+bank*.23+heat*.44);
      if(p.near){
        p.bearing=Math.atan2(vy,vx)+beat*.22;
        p.alpha=shine;p.beat=fold;
        continue;
      }
      const tone=heat>.47?7+(depth>.62):clamp(Math.floor(shine*5.4),0,6);
      if(shine<.06)continue;
      const l=(3.6+depth*9.2)*scale*v.streakLength*(1+.31*bank),bend=beat*l*.115;
      const list=lines[tone];
      list.push(x-ux*l,y-uy*l,x-ux*l*.46-uy*bend,y-uy*l*.46+ux*bend,x,y);
      if(depth>.67){
        const lift=(.11+.18*beat)*l;
        list.push(x-ux*l*.56-uy*lift,y-uy*l*.56+ux*lift,x-ux*l*.1,y-uy*l*.1,x-ux*l*.3+uy*lift,y-uy*l*.3-ux*lift);
      }
      const offset=scale*(6+phase*3);
      lines[0].push(x-ux*l*1.45-uy*offset,y-uy*l*1.45+ux*offset,x-ux*l*.5-uy*(offset+bend),y-uy*l*.5+ux*(offset+bend),x-uy*offset,y+ux*offset);
    }
    c.lineCap='round';
    for(let i=0;i<lines.length;i++){
      const a=lines[i];c.strokeStyle=ink[i];c.lineWidth=Math.max(.54,(i===0?2.5:.89+(i%7)*.277)*scale);
      c.beginPath();
      for(let j=0;j<a.length;j+=6){c.moveTo(a[j],a[j+1]);c.quadraticCurveTo(a[j+2],a[j+3],a[j+4],a[j+5]);}
      c.stroke();
    }
    for(let i=0;i<118;i++){
      const p=particles[i];
      bird(c,sheet,p.x,p.y,p.bearing,(15+25*p.depth)*scale,p.phase*4+time*(18+p.depth*9),p.alpha);
    }
    light(c,w*.745,h*.53,h*.17,'#ff5e08',v.emission*(.26+gust*.65));
    c.save();c.globalCompositeOperation='lighter';
    for(let lane=0;lane<4;lane++){
      c.strokeStyle=['#e7632966','#fe862e9e','#ffd49fdc','#fff4dc'][lane];
      c.lineWidth=Math.max(.45,scale*(.55+lane*.23));
      c.beginPath();
      for(let j=lane;j<motes.length;j+=4){
        const m=motes[j];m.u=(m.u+dt*(.13+m.stride*.27)*(1+force*.44))%1;
        const u=m.u,q=1-u;
        const spread=m.drift*(.3+force+gust*.66);
        const x=w*(.39+u*.41-u*u*.035);
        const y=h*(.45+u*.31-u*u*.23+spread*q+.012*Math.sin(u*15+m.phase));
        const d=scale*(1+m.stride*6)*(1+gust);
        c.moveTo(x,y);c.lineTo(x+d,y+d*(.55-u*.94-spread*.65+.27*Math.sin(u*13+m.phase)));
      }
      c.stroke();
    }
    c.restore();
    if(!still)for(const e of influence){
      const p=e.after;
      for(let j=0;j<13;j++){
        const r=p*(.68+j*.035),theta=e.pitch*.46+j*2.41;
        const x=w*.754+h*r*(.035+Math.cos(theta)*.13*force-r*.13);
        const y=h*(.53-r*(.12+Math.sin(theta)*.17*force));
        bird(c,sheet,x,y,theta-1.2,scale*(5+Math.min(1,p*3)*18),j*3+time*22,(1-p/1.55)*force);
      }
    }
    for(const t of touches){
      light(c,t.x,t.y,h*.154,'#ff7327',.59*t.strength);
      for(let j=0;j<8;j++){
        const th=j*TAU/8+time*2.6,r=(22+j*4)*scale;
        bird(c,sheet,t.x+r*Math.cos(th),t.y+r*Math.sin(th),th+1.8,scale*(16+j*2),j+time*18,t.strength);
      }
    }
    c.restore();
  }
  return {draw};
}
