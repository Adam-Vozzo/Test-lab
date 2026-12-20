import { TAU, clamp, seeded, line } from '../kit.js';
import { layer, fill, stroke, grad, glow, disc, shadow } from './telemetry-mechanics.js';

const carbon='#261812', vermilion='#9a2f16';
export function chart(g,dpr) {
  const {end:w,depth:h,unit:u}=g;
  const cell=h/21, pitch=cell*1.68;
  const warp=x=>h*(.015*Math.sin(x/w*12+.2)+.008*Math.cos(x/w*23)-.069*(x/w)**9);
  const edge=new Path2D();
  for(let i=0;i<=160;i++){
    const x=w*i/160;
    edge.lineTo(x,warp(x)-h*.042*Math.exp(-5*x/w));
  }
  for(let i=160;i>=0;i--){
    const x=w*i/160;
    edge.lineTo(x,h+warp(x)+.008*h*Math.sin(29*x/w));
  }
  edge.closePath();
  const sheet=layer(w+120*u,h+150*u,dpr,c=>{
    c.translate(0,31*u);
    shadow(c,31,'#261100cb');fill(c,'#9b713d',edge);
    shadow(c,7); fill(c,'#ffe2b7',edge);shadow(c,0);
    c.clip(edge);
    fill(c,grad(c,0,-h*.03,0,h,'#deb080','#edc798','#f1cca1','#f5d8b1','#efc69b','#f8d8ae'),edge);
    fill(c,grad(c,0,0,w,0,'#48200516','#fffdeb21','#43190516','#fffabb17','#69310013','#fff6d423','#46210114','#fff5c431','#ffd1951a'),edge);
    const rng=seeded(2007);
    for(let i=0;i<Math.min(39000,w*h*.18);i++){
      const x=rng()*w,y=rng()*h;
      c.fillStyle=i%2?'#793c1215':'#fff7da44'; c.fillRect(x,y,rng()*u*4+.5,rng()*u*1.4+.45);
    }
    for(let row=1;row<20;row++){
      c.beginPath();
      for(let i=0;i<=120;i++){
        const x=w*i/120;
        c.lineTo(x,warp(x)+cell*(row+.5));
      }
      stroke(c,row%5?'#c859363e':'#bc4a2c58',Math.max(.6,u));
    }
  });
  const paper=(c,time,events,pressure)=>{
    const shift=time*g.feed;
    c.save();c.translate(0,g.top);c.drawImage(sheet,0,-31*u,w+120*u,h+150*u);c.clip(edge);
    c.beginPath();
    for(let x=-(shift%cell);x<w;x+=cell){
      const y=warp(x); c.moveTo(x,y+cell);c.lineTo(x,y+h-cell);
    }
    stroke(c,'#c954303e',Math.max(.58,u));
    const hole=cell*.267;
    for(let x=pitch-shift%pitch;x<w;x+=pitch){
      for(const y of [warp(x)+cell*(.78-.8*Math.exp(-5*x/w)),warp(x)+h-cell*.78]){
        disc(c,x,y+hole*.25,hole*1.12,'#ffebc8',hole);
        disc(c,x,y,hole,grad(c,0,y-hole,0,y+hole,'#5a2e12','#aa7941','#cba06a'),hole*.87);
      }
    }
    c.translate(0,h*.63);
    const base=x=>warp(x)*.36+Math.sin(x/w*45)*h*.0024;
    // Ink follows an absolute time axis. Each pair is inscribed by the
    // separated pens in one motion. The valve speaks as its mark passes
    // the carbon pen's registration line.
    const ink=(x,red,age,strength)=>{
      const colour=red?vermilion:carbon;
      const scale=h*(red?.13:.346)*strength*pressure;
      const spread=g.feed*(red?.017:.0068);
      const amplitude=t=>Math.exp(-t*t)-(red?.13:.23)*Math.exp(-((t-1.27)**2)/.35);
      const tip=scale*amplitude(Math.max(0,age)*g.feed/spread);
      if(x < -spread*8 || x>w+spread*5)return tip;
      const rng=seeded(red?281:178);
      const path=new Path2D();
      const n=Math.round(90+spread*4);
      for(let j=0;j<n;j++){
        const t=11*j/n-3.5, xx=x+spread*t;
        if(t>Math.max(0,age)*g.feed/spread+.05)break;
        const noise=(rng()-.5)*(.02+.41*Math.exp(-Math.abs(t-.8)*.67));
        path.lineTo(xx,base(xx)-scale*(amplitude(t)+noise));
      }
      c.lineJoin='round'; c.lineCap='round';
      const size=Math.max(.7,u)*(.3+.8*pressure);
      for(const [a,b] of [[.09,9],[.19,4],[.75,1.5]]){
        c.globalAlpha=a;stroke(c,colour,size*b,path);
      }
      c.globalAlpha=1;
      return tip;
    };
    c.beginPath();
    const rng=seeded(437);
    for(let x=-(shift%1);x<w;x+=.88)c.lineTo(x,base(x)+(rng()-.5)*h*.009*pressure);
    stroke(c,'#371910bb',Math.max(.65,u*pressure));
    const lifts=[0,0];
    for(const e of events){
      if(e.at>time)continue;
      const age=time-e.at, x=g.black-age*g.feed;
      lifts[0]=Math.max(lifts[0],ink(x,false,age,e.velocity));
      if(e.reply!=null)lifts[1]=Math.max(lifts[1],ink(g.black+(e.reply-time)*g.feed,true,age,e.level));
    }
    c.restore();
    return lifts;
  };
  return paper;
}

export function measure(c,g,ms,active) {
  const left=g.black,right=g.black+g.feed*ms/1000;
  const size=Math.max(12,29*g.unit),y=g.top+g.depth*.255;
  const centre=(left+right)*.5,ink=active?vermilion:carbon;
  c.save();
  c.font='italic '+size+'px Georgia,serif';c.textAlign='center';
  const text=ms+' ms',width=c.measureText(text).width;
  const labelX=right-left>width+size?centre:left-width*.5-size*1.06;
  c.fillStyle=ink; c.fillText(text,labelX,y-size*.47);
  const weight=Math.max(1,g.unit*1.65);
  if(labelX<left)line(c,[[labelX-width*.45,y],[left,y]],ink,weight*.55);
  line(c,[[left,y],[right,y]],ink,weight);
  for(const x of [left,right]){
    line(c,[[x,y-size*.31],[x,y+size*.65]],ink,weight*.65);
    disc(c,x,y,weight*1.33,ink);
  }
  c.restore();
}

export function filament(c,g,pitch,bloom,heat,breathe) {
  const {x,y,a,b}=g.lamp;
  c.save(); c.translate(x,y); c.scale(a/250,b/250);
  c.globalCompositeOperation='lighter';
  c.globalAlpha=(.24+.76*bloom)*(.61+heat*.39);
  disc(c,-3,6,335,glow(c,-3,6,335,'#ff5a0579','#ff42064a','#f567001b','#ff810000'));
  const bend=(pitch-4)*10+breathe*4+heat*21;
  const path=new Path2D();
  path.moveTo(-151,57);path.bezierCurveTo(-89,68,-27,44,20,-11-bend*.45);
  path.bezierCurveTo(116,-127-bend,176,-97-bend,134,0);
  path.bezierCurveTo(78,147+bend*.39,-68,36,-151,57);
  c.lineJoin='round';c.lineCap='round';
  c.save();c.rotate(.11+heat*.23);c.globalAlpha*=.16;stroke(c,'#ff6708',6,path);c.restore();
  const light=grad(c,-95,-32,-20,106,'#ffb216','#ff7e03','#ff9b02','#ff360201');
  for(const width of [87,51,31,19,12,8,5]){
    c.globalAlpha=clamp((.26+bloom*1.31)*(.7+heat*.79)*4/width);
    stroke(c,light,width,path);
  }
  c.globalAlpha=1;stroke(c,grad(c,1,0,42,90,'#fff7c9','#ffeb89','#ff690910'),3.4,path);
  c.restore();
  if(!g.tall){
    const px=g.end-20*g.unit,py=g.base;
    c.save();c.globalCompositeOperation='lighter';c.globalAlpha=bloom*(.46+.48*heat);
    disc(c,px,py,b*.76,glow(c,px,py,b*.76,'#ff8305b8','#ff530146','#ff640000'));
    c.restore();
  }
}
