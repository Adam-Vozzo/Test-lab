// Engraving master in shades of grey. The stipple pass cuts out the shadows
// once at layout time, then prints the same blocks in three different inks.
import {seeded,clamp} from '../kit.js';
export const dark='#050308', bone='#ffe6b6', gold='#f5b75d', lilac='#dda4ff';
const {sin,cos,PI}=Math;
function sheet(w,h){
  const el=document.createElement('canvas');el.width=w;el.height=h;
  return el.getContext('2d',{willReadFrequently:true});
}
function rect(c,x,y,w,h,col){c.fillStyle=col;c.fillRect(x,y,w,h);}
function path(c,d,fill,pen,w){
  const p=new Path2D(d);
  if(fill){c.fillStyle=fill;c.fill(p);}
  if(pen){c.strokeStyle=pen;c.lineWidth=w;c.stroke(p);}
}
function line(c,x,y,X,Y,col,w=1){
  c.strokeStyle=col;c.lineWidth=w;c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.stroke();
}
function oval(c,x,y,rx,ry,col){
  c.beginPath();c.ellipse(x,y,rx,ry,0,0,PI*2);c.fillStyle=col;c.fill();
}
function place(c,x,y,scale,fn){
  c.save();c.translate(x,y);c.scale(scale,scale);fn(c);c.restore();
}
export function flare(c,x,y,r,col){
  const g=c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,col);g.addColorStop(1,col.slice(0,7)+'00');rect(c,x-r,y-r,2*r,2*r,g);
}
const letters={
  U:'M0 3L3 0L6 3V22L10 27L13 22V3L16 0L19 3V23L12 30L9 39L7 30L1 24V5Z',
  N:'M0 3L4 0L14 15V3L17 0L20 3L19 5V28L16 32L5 15V28L2 31L0 28L1 26V5Z',
  D:'M0 3L4 0L12 1L19 7V22L10 30L1 29L0 26L2 24V6ZM7 6V25L13 20V10Z',
  E:'M0 3L4 0L17 1L19 6L13 5H7V13L14 11L16 15L7 18V25L16 23L18 28L6 30L1 28V5Z',
  R:'M0 3L4 0L13 1L18 6V12L12 18L19 29L18 37L14 31L7 19V28L4 32L1 28V6ZM7 5V15L13 10L12 6Z',
  C:'M17 8L11 5L7 10V22L12 26L18 21L17 27L10 32L1 25V9L10 0L18 3Z',
  Y:'M0 3L3 0L6 3V12L10 16L14 12V3L17 0L20 4V13L13 20V28L10 39L7 28V20L1 14Z',
  P:'M0 3L4 0L13 1L18 6V13L7 21V28L4 34L1 28V5ZM7 5V16L13 10L12 6Z',
  T:'M0 2L6 1L10 -2L14 1L19 2L20 8L13 5V28L10 36L7 28V5L0 8Z'
};
function title(c,x,y,scale){
  place(c,x,y,scale,()=>{
    c.fillStyle=bone;
    for(const ch of 'UNDERCRYPT'){
      c.fill(new Path2D(letters[ch]),'evenodd');
      path(c,'M-1 3L4 -2L7 3L3 8Z',bone);
      c.translate(21,0);
    }
  });
}
function crypt(c,rand){
  const allot=(x,y,w,h,value=145)=>{
    const col=i=>'rgb('+[i,i,i]+')';
    for(let X=x;X<x+w-1;X+=20) for(let Y=y;Y<y+h-1;Y+=20){
      const s=Math.min(20,x+w-X),t=Math.min(20,y+h-Y);
      const v=Math.floor(value+36*rand()-18);
      rect(c,X,Y,s-1,t-1,col(v));rect(c,X,Y,s-1,1,col(v+32));
      rect(c,X,Y+t-3,s-1,2,col(v*.42|0));
      if(rand()<.27)line(c,X+3,Y+2,X+7,Y+6,'#333',1);
    }
  };
  function pillar(x,y,h,r=7){
    rect(c,x-r-1,y,2*r+2,h,'#000');
    rect(c,x-r+1,y,2*r-2,h,'#bbb');
    rect(c,x-r+3,y,2,h,'#292929');
    rect(c,x+r-4,y,2,h,'#222');
    rect(c,x,y,2,h,'#777');
    for(const z of [y,y+h-7]){
      rect(c,x-r-4,z-2,2*r+8,11,'#000');
      rect(c,x-r-3,z,2*r+6,4,'#eee');
      rect(c,x-r-2,z+6,2*r+4,2,'#aaa');
    }
  }
  function portal(x,y,r,h,shade='#000'){
    oval(c,x,y,r+1,r+1,shade);rect(c,x-r,y,2*r,h,shade);
    const n=Math.ceil(r/4);
    for(let i=0;i<n;i++){
      const a=i*PI/n+.025, b=(i+1)*PI/n-.025;
      const p=new Path2D();p.arc(x,y,r+8,PI+a,PI+b);p.arc(x,y,r,PI+b,PI+a,true);p.closePath();
      c.fillStyle=i===n>>1?'#ddd':i%3===0?'#999':'#bbb';c.fill(p);
    }
    pillar(x-r-4,y,h,6);pillar(x+r+4,y,h,6);
  }
  function cellar(x,y,w,h){
    allot(x,y,w,h,59);
    allot(x-18,y-14,w+36,14,184);allot(x-18,y,18,h,177);allot(x+w,y,18,h,174);
    allot(x-18,y+h,w+36,14,180);
  }
  return {allot,pillar,portal,cellar};
}
function idol(c){
  path(c,'M-34 0V-77L0 -109L34 -77V0ZM-27 0V-73L0 -97L27 -73V0',null,'#aca',3);
  path(c,'M0 -91L-13 -74L-10 -62L-22 -53L-20 -31L-15 -47L-10 -42L-15 -4L0 0L15 -4L10 -42L15 -47L20 -31L22 -53L10 -62L13 -74Z','#111','#bbb',2);
  path(c,'M-8 -73L0 -81L8 -73L3 -62L-3 -62Z M-15 -51L0 -47L15 -51 M-5 -40L-8 -3 M5 -40L8 -3',null,'#888',2);
  path(c,'M0 -56V-3 M-10 -43H10',null,'#eee',3);
  oval(c,0,-45,4,4,'#ddd');
  for(const x of [-37,37]) {
    path(c,'M'+(x-6)+' -86l6 -16l6 16Z','#aaa');
    rect(c,x-3,-80,6,78,'#ccc');
    for(const y of [-84,-75,-12,-6])rect(c,x-6,y,12,3,'#bbb');
  }
}
function barrels(c){
  for(const [x,y] of [[-11,-13],[13,4]]){
    oval(c,x,y,15,7,'#111');rect(c,x-15,y-28,30,28,'#000');oval(c,x,y-28,15,8,'#bbb');
    oval(c,x,y-28,12,6,'#333');oval(c,x,y-28,10,4,'#999');
    for(let i=-3;i<=3;i++)rect(c,x+i*4,y-18-i*i*.43,2,20,'#aaa');
    for(const dy of [0,-15])path(c,'M'+(x-15)+' '+(y+dy-2)+'q15 10 30 0',null,'#ddd',3);
  }
}
function coffin(c){
  path(c,'M-45 11L-38 -14H37L46 11V23L38 31H-39L-45 24Z','#222','#777',4);
  path(c,'M-40 10L-35 -11H35L40 10Z M0 -9V9 M-25 0H25 M-12 -7L12 8 M-12 8L12 -7',null,'#eee',2);
  path(c,'M-36 20H36V25H-36Z','#999');
}
function stairs(c){
  for(let k=0;k<7;k++){
    rect(c,k*4-30,25-k*8,43,9,'#111');
    rect(c,k*4-30,25-k*8,43,4,'#bbb');
    rect(c,k*4-30,25-k*8,1,9,'#999');
  }
}
export function plan(portrait){
  return portrait ? {
    w:440,h:592,bridge:[220,309], candle:[308,151], crystal:[105,188],
    idol:[76,524],stairs:[383,55],coffin:[329,484],barrels:[198,529],
    floor:[[73,306,18],[125,309,0],[188,309,1],[251,309,2],[314,309,3],[373,309,19]]
  } : {
    w:840,h:360,bridge:[361,207],candle:[731,158],crystal:[344,77],
    idol:[80,184],stairs:[637,76],coffin:[731,304],barrels:[92,324],
    floor:[[222,207,18],[289,207,0],[337,207,1],[385,207,2],[433,207,3],[496,207,19]]
  };
}
function master(v,portrait){
  const c=sheet(v.w,v.h),rand=seeded(44);
  const {allot,portal,cellar,pillar}=crypt(c,rand);
  if(portrait) {
    cellar(35,145,156,106);cellar(237,77,169,163);
    cellar(59,255,318,109);cellar(29,390,211,166);cellar(285,400,113,129);
    allot(102,238,60,34,73);allot(314,220,41,60,80);
    allot(122,353,70,111,88);allot(299,353,80,77,89);
    allot(228,468,64,57,99);
    allot(189,82,16,159,154);allot(65,121,92,20,172);
    portal(105,154,34,59,'#222');
    portal(377,295,29,49);portal(365,55,37,45);
    portal(200,440,30,55);portal(316,400,27,33);
    portal(131,275,21,21);portal(187,272,22,22);
    pillar(243,111,96);pillar(397,130,92);allot(62,102,85,17,154);allot(82,82,44,16,135);
  } else {
    cellar(24,128,146,60);cellar(162,96,112,159);
    cellar(267,22,129,111);cellar(414,18,54,141);
    cellar(191,149,336,100);cellar(46,243,187,96);
    cellar(609,71,192,189);cellar(681,251,109,83);
    cellar(592,18,80,110);cellar(545,78,48,148);
    allot(146,172,467,49,63);allot(423,242,82,83,67);allot(432,313,70,16,157);allot(496,250,20,74,174);allot(401,288,19,53,160);
    allot(255,248,149,17,177);allot(265,122,133,17,168);
    allot(119,309,106,30,95);allot(610,212,90,41,96);
    allot(689,68,121,15,191);allot(742,43,78,22,157);
    allot(137,100,34,22,142);allot(158,80,42,20,169);allot(192,65,58,24,153);
    portal(83,278,28,38);portal(218,116,26,49);
    portal(342,73,32,32,'#181818');portal(444,45,24,81);
    portal(281,300,33,50);portal(365,300,33,50);
    portal(508,145,24,77);portal(569,101,18,32);portal(568,266,32,32);
    portal(638,46,31,55);pillar(800,122,122);
  }
  const [x,y]=v.candle;
  portal(x,y-15,44,39,'#727272');allot(x-28,y+27,56,18,154);
  place(c,...v.idol,portrait?1.07:1.1,idol);
  place(c,...v.barrels,1,barrels);place(c,...v.stairs,1,stairs);place(c,...v.coffin,1,coffin);
  // Dither threshold varies between slashed burin cuts and short pits.
  const image=c.getImageData(0,0,v.w,v.h);
  const fire=sheet(v.w,v.h),ice=sheet(v.w,v.h);
  const sun=fire.createImageData(v.w,v.h),moon=ice.createImageData(v.w,v.h);
  const inks=[[4,2,7],[26,13,37],[63,34,84],[97,55,122],[145,92,168]];
  const warm=[[9,4,11],[99,51,40],[184,111,59],[237,164,83],[255,215,136]];
  const cool=[[9,4,15],[64,36,89],[132,78,166],[185,131,228],[226,185,255]];
  const put=(a,i,col)=>{a[i]=col[0];a[i+1]=col[1];a[i+2]=col[2];a[i+3]=255;};
  for(let j=0;j<v.h;j++) for(let k=0;k<v.w;k++){
    const i=(j*v.w+k)*4,src=image.data[i];
    const hatch=((j+k)%6<2 || (k-j)%9===0) ? -.27 : .12;
    const p=src/246+hatch+(rand()-.5)*.42;
    // Tool marks break up long runs of hatch without dirtying black openings.
    const idx=src<15?0:clamp(Math.round(p*4),0,4);
    put(image.data,i,inks[idx]);put(sun.data,i,warm[idx]);put(moon.data,i,cool[idx]);
  }
  c.putImageData(image,0,0);fire.putImageData(sun,0,0);ice.putImageData(moon,0,0);
  return [c.canvas,fire.canvas,ice.canvas];
}
export function printRoom(v,portrait){
  const [stone,fire,ice]=master(v,portrait);
  const lens=sheet(216,216);
  const m=lens.createImageData(216,216),rand=seeded(84);
  for(let y=0;y<216;y++)for(let x=0;x<216;x++){
    const d=Math.hypot(x-108,y-108)/108;
    m.data[(y*216+x)*4+3]=clamp(1.52-1.65*d+(.5-rand())*.49)*255;
  }
  lens.putImageData(m,0,0);
  const torch=sheet(216,216);
  function light(c,x,y,r,ghost=false){
    const R=Math.round(r);
    torch.globalCompositeOperation='copy';
    torch.drawImage(ghost?ice:fire,Math.round(x)-R,Math.round(y)-R,R*2,R*2,0,0,216,216);
    torch.globalCompositeOperation='destination-in';
    torch.drawImage(lens.canvas,0,0);
    c.drawImage(torch.canvas,Math.round(x)-R,Math.round(y)-R,R*2,R*2);
  }
  return {stone,light};
}
export function logo(c,portrait){
  if(portrait)title(c,18,13,1.29);else title(c,17,12,.963);
}

// One set of chisels is used for the four floor seals and the sixteen notes.
const forms=[
  'M0 -15L3 -4L15 0L3 3L0 15L-3 3L-15 0L-3 -4Z',
  'M-11 -13H11L3 0L11 13H-11L-3 0ZM-5 -9L0 -3L5 -9ZM-5 9H5L0 3Z',
  'M-12 -12L-8 -9V-4L-2 1V-14L2 -11V1L8 -4V-9L12 -12V-3L2 6V14H-2V6L-12 -3Z',
  'M0 -15L15 0L0 15L-15 0ZM0 -9L-9 0L0 9L9 0ZM0 -4L3 0L0 4L-3 0Z'
];
export function rune(c,n,x,y,size,lit=0,active=false){
  place(c,Math.round(x),Math.round(y),size/40,()=>{
    const edge=lit>0?gold:lit<0?lilac:'#77508b';
    rect(c,-20,-20,40,40,edge);rect(c,-18,-18,36,36,dark);
    for(let i=-16;i<=16;i+=3)for(let j=-16;j<=16;j+=3)if((i+j)%9===-5||(i+j)%9===4)rect(c,i,j,1.4,1.4,'#714681');
    rect(c,-16,-16,2,2,edge);rect(c,14,14,2,2,edge);
    if(active)flare(c,0,0,33,(lit<0?lilac:gold)+'98');
    if(n>=0){
      const p=new Path2D(forms[n]);c.lineJoin='round';
      c.strokeStyle=dark;c.lineWidth=3;c.stroke(p);
      c.fillStyle=lit<0?lilac:active?bone:gold;c.fill(p,'evenodd');
    }
  });
}
function flame(c,x,y,t,a=1,ghost=false){
  place(c,x,y,a,()=>{
    const ink=ghost?lilac:gold;
    flare(c,0,0,22,ink+'db');
    const tip=1.6*sin(t*7.8+x);
    path(c,'M-4 0Q-4 -3 '+tip+' '+(-10-1.7*cos(t*9+y))+'Q7 -1 2 2Q-2 6 -4 0',ink);
    oval(c,0,-1,1.9,4,'#fff7d8');
  });
}
export function relics(c,v,t,fire,crystal){
  const [x,y]=v.candle;
  place(c,x,y,1,()=>{
    path(c,'M-16 -1Q-16 11 0 10Q16 11 16 -1M0 -15V20M-10 20H10',null,dark,7);
    path(c,'M-16 -1Q-16 11 0 10Q16 11 16 -1M0 -15V20M-10 20H10',null,gold,3);
    for(const i of [-1,0,1]){
      const yy=i?-1:-10;
      rect(c,i*16-4,yy-15,8,16,dark);rect(c,i*16-2,yy-14,4,14,bone);
      rect(c,i*16-6,yy,12,2,gold);flame(c,i*16,yy-16,t,.69+fire*.62);
    }
  });
  place(c,...v.crystal,1,()=>{
    flare(c,0,0,39+crystal*31,'#ce83ff7d');
    for(const a of [-.8,.8,0]){
      c.save();c.translate(0,14);c.rotate(a);c.scale(a?.59:1,a?.59:1);
      path(c,'M0 -39L8 -26L7 -8L0 1L-8 -7L-8 -26Z','#6b3d9d','#e9caff',2);
      path(c,'M0 -39V-1L-8 -25Z M0 -23L8 -26L0 -37Z',lilac);
      line(c,0,-24,7,-27,bone,1);c.restore();
    }
    for(let j=0;j<7;j++) {
      const k=(j*.37+t*.33)%1;
      rect(c,19*cos(j*34)+sin(4*k),6-k*39,1.7,1.7,k<.73?lilac:'#9760b6');
    }
  });
}
// Traveller drawn in profile. The hood, hem, gait and lantern swing separately.
export function traveller(c,x,y,facing,t,ghost=false,stride=0){
  c.save(); c.translate(Math.round(x),Math.round(y));c.scale(facing,1);
  const col=ghost?lilac:bone, shade=ghost?'#884aaf':'#b97446';
  if(ghost)c.globalAlpha*=.87;
  oval(c,-2,19,19,4,'#070410bb');
  for(const side of [-1,1]) {
    const dx=side*(5+stride*3.4);
    line(c,dx,8,dx,18,col,3);rect(c,dx-2,17,9,3,col);
  }
  c.translate(0,-Math.abs(stride)*2);
  path(c,'M-6 -29L-16 -17Q-21 -8 -29 9L-19 13L-16 11L-5 15L7 14L5 -2L-2 -23Z',col,dark,2);
  path(c,'M-20 12L-10 -6L-14 12 M-7 13L-3 -1L-4 12 M-2 -4L2 8L0 0',dark);
  line(c,-24,9,-14,-11,shade,1);
  path(c,'M-1 -43Q8 -42 15 -33L10 -21Q6 -15 -4 -20L-14 -26L-10 -36Z',col,dark,2.4);
  path(c,'M10 -34L14 -31L8 -21L2 -21L1 -27L5 -33Z',dark);rect(c,7,-29,1,3,col);
  path(c,'M-7 -19L6 -12L15 -15L18 -10L6 -5L-8 -10Z',col,dark,2);
  const a=sin(t*3.17)*.073+stride*.16;
  c.translate(17,-13); c.rotate(a);
  line(c,0,0,0,6,col,2);rect(c,-6,6,12,17,dark);rect(c,-5,7,10,15,col);rect(c,-4,8,8,13,dark);
  rect(c,-7,5,14,2,col);rect(c,-7,21,14,2,col);flame(c,0,16,t,.61,ghost);
  c.restore();
}
export function border(c,w,y){
  for(let x=0;x<w;x+=20){
    for(let i=0;i<2;i++){
      const z=y+i*8;
      rect(c,x,z,9,2,bone); rect(c,x+9,z+2,11,2,bone);rect(c,x+8,z,2,4,bone);rect(c,x+19,z,2,4,bone);
    }
  }
  place(c,w*.5,y+6,.61,()=>path(c,'M0 -16L11 0L0 16L-11 0Z',dark,bone,4));
}
export function pointer(c,x,y,ghost){
  place(c,x,y,ghost?-1:1,()=>path(c,'M0 -14L2 -6L6 -4L2 -2L0 5L-2 -2L-6 -4L-2 -6Z',ghost?lilac:bone));
}
export function inventory(c,x,y,selected){
  place(c,x,y,1,()=>{
    if(selected)flare(c,0,0,25,'#e59e6458');
    path(c,'M-13 13L6 -6M-8 9L-4 13M-12 13L-8 17',null,bone,4);
    for(const [a,b] of [[1,-11],[11,-11],[11,-2]]){oval(c,a,b,6,6,bone);oval(c,a,b,3,3,dark);}
  });
  place(c,x+46,y,1,()=>{
    path(c,'M-5 -18H5V-5Q25 13 0 17Q-25 13 -5 -5Z',dark,bone,2);
    path(c,'M-10 4Q0 0 10 4Q11 15 0 15Q-11 15 -10 4Z',lilac);
    rect(c,-8,-19,16,4,gold);
  });
  place(c,x+92,y,1,()=>{
    c.rotate(.14);rect(c,-15,-18,30,36,gold); rect(c,-12,-16,25,29,dark);
    line(c,-9,-13,-9,12,gold,1);
    place(c,1,-2,.53,()=>path(c,forms[0],gold));
  });
}
