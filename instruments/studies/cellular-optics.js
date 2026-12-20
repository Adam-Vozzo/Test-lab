// Live dark-field microscopy. Only the plate emulsion, fine debris and ruby
// cell cross sections are cached. The membranes and the cilia are rebuilt
// around the current pressure points on every draw.
import {TAU,clamp,seeded} from '../kit.js';
const {sin,cos,abs,exp,sqrt,min,max}=Math;

function surface(side) {
  const canvas=document.createElement('canvas');
  canvas.height=canvas.width=side;
  return canvas.getContext('2d',{willReadFrequently:true});
}
function radial(c,x,y,r,...stops) {
  const g=c.createRadialGradient(x,y,0,x,y,r);
  for(let i=0;i<stops.length;i+=2)g.addColorStop(stops[i],stops[i+1]);
  return g;
}
function disk(c,x,y,r,ink) {
  c.beginPath(); c.arc(x,y,r,0,TAU); c.fillStyle=ink; c.fill();
}
function ring(c,x,y,r,color,w,from=0,to=TAU){
  c.beginPath(); c.arc(x,y,r,from,to);c.strokeStyle=color;c.lineWidth=w;c.stroke();
}
function glow(c,x,y,r,rgb,strength) {
  c.save();
  c.globalAlpha*=clamp(strength);
  c.fillStyle=radial(c,x,y,r,0,rgb,.28,rgb+'82',.57,rgb+'2d',1,rgb+'00');
  c.fillRect(x-r,y-r,r*2,r*2);
  c.restore();
}
function stamp(c,img,x,y,r){ c.drawImage(img,x-r,y-r,2*r,2*r); }

// Nonuniform staining, inclusions and salt grains within a single corpuscle.
function corpuscle(rand,cold) {
  const c=surface(116);
  c.translate(58,58);
  glow(c,0,0,58,cold?'#006fb0':'#ff2410',.44);
  const g=radial(c,0,0,37,0,cold?'#042235':'#4e0404',.54,cold?'#003b5c':'#7f0001',
    .81,cold?'#1c5377':'#af0806',.95,cold?'#127ba2':'#eb2b0e',1,cold?'#9fdbef':'#ff8861');
  disk(c,0,0,37,g); c.clip();
  for(let i=0;i<120;i++) {
    const a=rand()*TAU,d=rand()*42,x=cos(a)*d,y=sin(a)*d;
    const radius=3+rand()*11;
    glow(c,x,y,radius,i%2?'#020213':cold?'#079dce':'#ff1005',rand()*.69);
  }
  for(let i=0;i<285;i++) {
    const a=rand()*TAU,d=sqrt(rand())*38,r=rand()**4*2.46+.51;
    disk(c,cos(a)*d,sin(a)*d,r,i%4===0?'#01010ee0':cold?'#37acf17b':'#ff4428ae');
  }
  const a=rand()*TAU;
  for(let i=0;i<5;i++)ring(c,0,0,36-i*.7,cold?'#5fd9ff61':'#ffc09763',1.3,a+.1*i,a+1.53-i*.13);
  for(let i=0;i<20;i++) {
    const q=a+rand()*1.57,r=22+rand()*16;
    disk(c,cos(q)*r,sin(q)*r,rand()*2,cold?'#c4ffffbf':'#ffba7aad');
  }
  return c.canvas;
}
function particle(rand) {
  const c=surface(72);
  glow(c,36,36,36,'#0089ce',.53);
  disk(c,36,36,20,radial(c,36,36,20,0,'#012039b6',.54,'#0468956a',.83,'#8cd6e68b',1,'#165e97'));
  ring(c,36,36,19,'#c0f6ffaf',2,-2.9,-.6);
  glow(c,26,21,11,'#acebff',.93);
  disk(c,26,21,4,'#fffde6');
  disk(c,46,49,1+rand()*2,'#aeefff');
  return c.canvas;
}
function dust(rand) {
  const c=surface(294), p=c.createImageData(294,294);
  for(let i=0;i<p.data.length;i+=4) {
    p.data[i]=194;p.data[i+1]=172;p.data[i+2]=145;p.data[i+3]=rand()**4*17;
  }
  c.putImageData(p,0,0);
  for(let i=0;i<210;i++){
    const x=rand()*294,y=rand()*294;
    if(i%19===0)glow(c,x,y,rand()*6,'#ff8041',.27);
    disk(c,x,y,rand()**3+.16,i%6===0?'#ffd6948c':'#ff6c4e42');
  }
  return c.canvas;
}
function membrane(c,k,t,energy,shine) {
  // Each cell has its own cortex. A double refracted edge and several
  // gradients share the same animated boundary, including its folds.
  const cortex=new Path2D(), edge=new Path2D(), ridge=new Path2D();
  const phase=k*4.235;
  for(let i=0;i<=76;i++){
    const a=i*TAU/76;
    const d=1+.165*sin(3*a+phase+t*.67)+.084*sin(4*a-t*.91)+.054*cos(6*a+phase+t*1.24)
      +.019*sin(9*a+phase+t)+.012*sin(18*a-t*1.61);
    const b=d-.082+.041*cos(7*a-phase+t*.73);
    const h=cos(a), v=sin(a);
    cortex.lineTo(h*d,v*d); edge.lineTo(h*b,v*b);
    if(i===0||sin(a*3.4+t+phase)<-.29)ridge.moveTo(h*d,v*d);else ridge.lineTo(h*d,v*d);
  }
  cortex.closePath();
  c.save();
  c.fillStyle=radial(c,-.26,-.27,1.54,0,'#052449a6',.36,'#137eaf63',.7,'#45c7e546',1,'#b6fdffc6');
  c.fill(cortex);c.clip(cortex);
  c.globalCompositeOperation='lighter';
  for(let j=0;j<5;j++){
    const a=phase+j*2.4+.5*sin(t*.66+j);
    const u=.79*cos(a),v=.79*sin(a);
    glow(c,u,v,.57,j%2?'#135da6':'#0984af',.24+.13*sin(t*.96+j*5.1));
  }
  // Dark granules suspended between the front and rear walls.
  c.globalCompositeOperation='source-over';
  for(let j=0;j<21;j++) {
    const a=j*2.4+phase+.08*sin(t+j),d=.56+.42*sin(j*12.64+phase);
    disk(c,cos(a)*d,sin(a)*d,.041+.04*sin(j*7.41),'#0610285c');
  }
  c.save();
  c.rotate(.12*sin(t*.4+k));
  stamp(c,shine.grains,0,0,1.24);
  c.restore();
  c.strokeStyle='#83d5e782';c.lineWidth=.018;c.stroke(edge);
  for (const [w,col] of [[.26,'#079de72b'],[.146,'#078bdf4a'],[.071,'#5fd4fa6e']]) {
    c.lineWidth=w; c.strokeStyle=col; c.stroke(cortex);
  }
  c.restore();
  c.save();c.globalCompositeOperation='lighter';
  c.strokeStyle='#50caf7bb';c.lineWidth=.018;c.stroke(cortex);
  c.strokeStyle='#f7ffefac';c.lineWidth=.024;c.stroke(ridge);
  for(let j=0;j<18;j++) {
    const a=phase+j*1.95+.149*sin(t+j),d=.63+.31*sin(j*4.21+t*.23);
    const u=d*cos(a),v=d*sin(a);
    const size=.031+.085*(.5+.5*cos(j*13.6+k*47.1));
    stamp(c,shine.mote,u,v,size);
    if(j%3===0)glow(c,u,v,.28,'#53beee',.22+energy*.22);
  }
  c.restore();
}

function stream(c,x,y,r,k,t,hot) {
  const reach=Math.hypot(x,y),a=Math.atan2(y,x);
  const thickness=r*(.98+.12*sin(t*.78+k));
  const sway=.33*sin(k*2.93+t*.49);
  c.save();c.rotate(a);c.scale(reach,thickness);
  c.globalCompositeOperation='lighter';
  c.fillStyle='#116fad3b';
  c.beginPath(); c.moveTo(0,-.7);
  c.bezierCurveTo(.32,sway+.45,.77,sway-.19,1,-.75);
  c.lineTo(1,.82);c.bezierCurveTo(.77,sway+.23,.44,sway-.14,0,.6);
  c.fill();c.restore();
  // Curves in dish coordinates keep the width of each capillary independent
  // of its length. The same curves carry motes along their actual tangents.
  c.save();c.rotate(a);c.globalCompositeOperation='lighter';
  for(let j=0;j<14;j++) {
    const u=(j-8.5)/9,v=sin(t*.64+k+j*.86);
    const y0=u*thickness*.69,y1=(sway-.29*u+.18*v)*thickness,y2=(sway+.22*u+.29*v)*thickness,y3=u*thickness;
    c.beginPath();c.moveTo(0,y0); c.bezierCurveTo(reach*.38,y1,reach*.67,y2,reach,y3);
    c.lineWidth=j%4===1?2.5:.91;
    c.strokeStyle=j%5===0?'#8fdaef70':j%3===1?'#2576cf3a':'#237fbd56';c.stroke();
    const f=(j*.768+t*(.11+.012*(j%4))+.064*k)%1,g=1-f;
    const yy=y0*g*g*g+3*y1*g*g*f+3*y2*g*f*f+y3*f*f*f;
    if(j%4===0)glow(c,reach*f,yy,r*.13,'#3db5fd',.49);
    disk(c,reach*f,yy,.65+.9*(j%3)*.6,j%4?'#80d9f4ae':'#ffdfa7');
  }
  if(hot>.04)glow(c,reach*.45,0,thickness,'#1f91b0',hot*.66);
  c.restore();
}
function nucleus(c,x,y,r,hot) {
  c.save();c.globalCompositeOperation='lighter';
  glow(c,x,y,r*4.8,'#faaf55',.56*hot);
  glow(c,x,y,r*2.3,'#ffd894',.82*hot);
  disk(c,x,y,r,radial(c,x-.17*r,y-.18*r,r*1.19,
    0,'#fffcea',.45,'#ffc875',1,'#e9964c00'));
  disk(c,x-.06*r,y-.12*r,r*.47,'#fffdeb');
  c.restore();
}
function glass(c,r,t,light,power){
  c.save();c.scale(r,r); c.globalCompositeOperation='lighter';
  const weight=1/r;
  for(let i=0;i<40;i++) {
    const f=i/40;
    const a=TAU*f+.04*sin(f*16+t*.28),b=a+.291;
    const z=.5+.5*sin(a*5+t*.67);
    ring(c,0,0,.996-.007*z,i%4?'#0455b58b':'#2983ee9c',.011,a,b);
    ring(c,0,0,.988-.012*z,i%3?'#0d66937a':'#df73408c',weight*1.5,a,b);
    ring(c,0,0,.999,'#9cf1ffdf',weight,a,a+.198);
    if(i%3===0)ring(c,0,0,1.003,'#ffa17ec9',weight*.87,a,b);
  }
  for(let i=0;i<27;i++) {
    const d=.932+.047*cos(i*4.74+t*.17);
    const a=.41*i;
    ring(c,0,0,d,i%2?'#2086bb55':'#a8d5e529',.63*weight,a,a+.34+.24*sin(i*1.07));
  }
  for(let j=0;j<3;j++) {
    const a=t*.19+2.18*j;
    glow(c,cos(a),sin(a),.122,'#1298ef',.41+power*.25);
    ring(c,0,0,.995,'#fff5bbcf',1.25*weight,a-.06,a+.038);
  }
  c.globalCompositeOperation='source-over';
  const marks=new Path2D();
  for(let j=0;j<84;j++) {
    const a=j*TAU/84,d=(j%7===0?16:j%2===0?7:3)*weight;
    if(j%2&&r<243)continue;
    marks.moveTo(cos(a)*(1+8*weight),sin(a)*(1+8*weight));
    marks.lineTo(cos(a)*(1+8*weight+d),sin(a)*(1+8*weight+d));
  }
  c.strokeStyle='#e3d5b8c7'; c.lineWidth=weight; c.stroke(marks);
  const g=c.createLinearGradient(-1,0,1,0);
  g.addColorStop(0,'#008dee32');g.addColorStop(.5,'#b1faffae');g.addColorStop(1,'#f6efde');
  c.fillStyle=g;c.fillRect(-1,-weight*.45,2,weight*.9);
  c.globalCompositeOperation='lighter';
  glow(c,1,0,.092,'#529fff',.55+light*.38);
  glow(c,1,0,.026,'#ffddb5',.8);
  c.restore();
}

export function optics(){
  const rand=seeded(817),
    red=Array.from({length:12},()=>corpuscle(rand,false)),
    cold=Array.from({length:5},()=>corpuscle(rand,true)),
    mote=particle(rand),grain=surface(202);
  for(let i=0;i<1350;i++) {
    const x=rand()*202,y=rand()*202,r=.22+rand()**5*1.5;
    disk(grain,x,y,r,i%3===0?'#08192970':i%7===0?'#ffdca4ac':'#a4eaff93');
  }
  const shine={grains:grain.canvas,mote};
  const grainTile=dust(rand);
  const floaters=Array.from({length:55},()=>[rand()*TAU,sqrt(rand())*.969,.004+rand()**4*.027]);
  const plate=surface(1);
  let texture;
  function grid(view,board,app) {
    const {w,h,pitch,offsetX,offsetY,X,Y,index}=view;
    const scale=min(1.52,devicePixelRatio||1,sqrt(910000/(w*h)));
    if(plate.canvas.width!==Math.round(w*scale)||plate.canvas.height!==Math.round(h*scale)){
      plate.canvas.width=Math.round(w*scale);plate.canvas.height=Math.round(h*scale);
    }
    plate.setTransform(scale,0,0,scale,0,0);
    plate.fillStyle='#090507';plate.fillRect(0,0,w,h);
    const g=plate.createLinearGradient(0,0,0,h);
    g.addColorStop(0,'#080307');g.addColorStop(.51,'#200506');g.addColorStop(1,'#110507');
    plate.fillStyle=g;plate.fillRect(0,0,w,h);
    plate.fillStyle=plate.createPattern(grainTile,'repeat');plate.fillRect(0,0,w,h);
    const path=new Path2D();
    for(let j=0;j<X;j++){const x=offsetX+j*pitch; path.moveTo(x,0);path.lineTo(x,h);}
    for(let i=0;i<Y;i++){const y=offsetY+i*pitch; path.moveTo(0,y);path.lineTo(w,y);}
    plate.globalAlpha=app.etching;
    plate.strokeStyle='#b13e2f';plate.lineWidth=.69;plate.stroke(path);
    plate.fillStyle='#ff8158';
    for(let i=0;i<Y;i++)for(let j=0;j<X;j++)plate.fillRect(offsetX+j*pitch-.85,offsetY+i*pitch-.85,1.7,1.7);
    for(let i=0;i<Y;i++)for(let j=0;j<X;j++){
      const n=index(j,i);
      if(!board[n])continue;
      const x=offsetX+(j+.5)*pitch,y=offsetY+(i+.5)*pitch;
      const f=.5+.5*sin(n*321.546);
      plate.globalAlpha=.63+.37*f;
      stamp(plate,red[n%red.length],x,y,pitch*(.63+.108*cos(n*1.713))*app.stain);
    }
    plate.globalAlpha=1;
    plate.fillStyle=radial(plate,w*.61,h*.51,max(w,h)*.75,0,'#09010800',.39,'#08040800',1,'#020507b7');
    plate.fillRect(0,0,w,h);
  }
  function draw(c,view,board,app,bodies,hot,t,power,dirty) {
    const {w,h,pitch,offsetX,offsetY,X,Y,index,cx,cy,r}=view;
    if(dirty)grid(view,board,app);
    c.drawImage(plate.canvas,0,0,w,h);
    for(const q of hot) {
      glow(c,q.x,q.y,pitch*1.49,'#ff3215',.86*q.heat);
      nucleus(c,q.x,q.y,pitch*.254,.33+.66*q.heat);
    }
    const exposure=c.createLinearGradient(0,cy-15,0,cy+15);
    exposure.addColorStop(0,'#ff191900');exposure.addColorStop(.5,'#ff291d65');exposure.addColorStop(1,'#ff291900');
    c.fillStyle=exposure;c.fillRect(0,cy-15,w,30);
    c.fillStyle='#ffa28c88';c.fillRect(0,cy-.5,w,1);

    c.save();c.translate(cx,cy);
    glow(c,0,0,r*1.12,'#006acf',.28);
    c.save();disk(c,0,0,r,radial(c,0,0,r,0,'#083055fa',.29,'#011425fb',.73,'#010d1bf7',.92,'#021c38fb',1,'#0b6186ff'));c.clip();
    // The engraving continues under the objective, blue and enlarged.
    const step=pitch*app.zoom,tx=(offsetX-cx)*app.zoom,ty=(offsetY-cy)*app.zoom;
    const film=new Path2D();
    for(let j=0;j<X;j++){const x=tx+j*step;film.moveTo(x,-r);film.lineTo(x,r);}
    for(let i=0;i<Y;i++){const y=ty+i*step;film.moveTo(-r,y);film.lineTo(r,y);}
    c.strokeStyle='#5599d41f';c.lineWidth=.78;c.stroke(film);
    c.globalAlpha=.094;
    for(let i=0;i<Y;i++)for(let j=0;j<X;j++){
      const n=index(j,i);if(!board[n])continue;
      const x=tx+(j+.5)*step,y=ty+(i+.5)*step;
      if(x*x+y*y>r*r*1.2)continue;
      stamp(c,cold[n%5],x,y,step*.62);
    }
    c.globalAlpha=1;
    for(const [theta,d,b] of floaters) {
      const a=theta+.08*cos(t*.33+d*100);
      stamp(c,mote,cos(a)*d*r,sin(a)*d*r,r*b);
    }
    if(!texture)texture=c.createPattern(grainTile,'repeat');
    c.fillStyle=texture;c.globalAlpha=.49;c.fillRect(-r,-r,r*2,r*2);c.globalAlpha=1;
    // A delicate lamina stretches between neighbouring membranes.
    c.save();c.globalCompositeOperation='lighter';
    for (const [i,j] of [[0,1],[1,2],[2,3],[3,4],[5,6],[6,7],[4,5],[0,8]]) {
      const a=bodies[i],b=bodies[j],ax=a.x-cx,ay=a.y-cy,bx=b.x-cx,by=b.y-cy;
      const bow=.71+.09*sin(t*.69+i*7.31);
      c.globalAlpha=app.thread;
      for(let k=0;k<6;k++){
        const m=bow+k*.039;
        c.beginPath(); c.moveTo(ax,ay);
        c.bezierCurveTo(ax*m,ay*m,bx*m,by*m,bx,by);
        c.lineWidth=k===2?.033*r:.8;c.strokeStyle=k===2?'#057eb32f':'#3d94c857';c.stroke();
      }
    }
    c.restore();
    c.globalAlpha=app.thread;
    for(let k=0;k<bodies.length;k++){
      const b=bodies[k];stream(c,b.x-cx,b.y-cy,b.size,k,t,b.heat);
    }
    c.globalAlpha=1;
    for(let k=0;k<bodies.length;k++){
      const b=bodies[k],x=b.x-cx,y=b.y-cy;
      c.save();c.translate(x,y);
      c.rotate(b.angle+.23*cos(t*.51+k));
      c.scale(b.size,b.size*(.72+.15*cos(k*7.9+t*.91)));
      membrane(c,k,t,b.heat,shine); c.restore();
      if(b.heat>0) {
        glow(c,x,y,b.size*.99,'#4cacfc',.4*b.heat);
        nucleus(c,x,y,b.size*.164,b.heat);
      }
    }
    c.restore();
    glass(c,r,t,power,power);
    c.save();c.globalCompositeOperation='lighter';
    glow(c,0,0,r*.246,'#0dacff',.51+power*.34);
    for(const s of [-1,1])glow(c,r*.098*s,0,r*.086,'#82f7ff',.76);
    c.restore();
    const knob=max(16,.09*r);
    disk(c,0,0,knob,radial(c,0,0,knob,0,'#001021',.64,'#062744',1,'#0079b3'));
    for(let i=1;i<12;i++)ring(c,0,0,knob*i/12,i%2?'#68a4ba7c':'#000914',.81);
    ring(c,0,0,knob,'#73d5eedf',.9);
    c.restore();
  }
  return draw;
}
