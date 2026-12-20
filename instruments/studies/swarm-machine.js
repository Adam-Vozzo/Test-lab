import {clamp,lerp,roundedRect,seeded,TAU} from '../kit.js';

// The same copper paths run down the phone and across a wide stage.
export function layoutFor({width,height,dpr}){
  const portrait=width<height*1.04;
  const top=clamp(height*.069,36,66),railH=clamp(height*.107,42,86);
  const railTop=height-railH,railY=height-railH*.48;
  const w=portrait?railTop-top:width,h=portrait?width:railTop;
  const pitch=portrait?h*.118:(h-top)*.111,first=portrait?h*.087:top+(h-top)*.107;
  const keyW=Math.min(pitch*.55,w*.036),lo=w*.108,hi=w*.332,end=w*.357;
  const margin=clamp(width*.036,13,58),font=clamp(Math.min(width*.025,h*.026),10,19);
  const switchW=clamp(width*.108,112,172);
  const switchX=Math.max(margin+font*10.5,(portrait?width-margin:w*.352)-switchW);
  const rails=[0,1].map(i=>{
    const start=width*.5*i+margin,x=start+font*4.35;
    return {start,x,w:width*.5-margin*2-font*4.35};
  });
  const field=portrait?{x:0,y:top+end,w:h,h:w-end}:{x:end,y:0,w:w-end,h};
  return {width,height,dpr,portrait,top,w,h,pitch,first,keyW,lo,hi,end,field,margin,font,switchX,switchW,rails,railTop,railY};
}
function gradient(g,colors){
  colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));return g;
}
const across=(c,x,y,w,h,...colors)=>gradient(c.createLinearGradient(x,y,x+w,y+h),colors);
function bead(c,x,y,r,...colors){
  c.fillStyle=gradient(c.createRadialGradient(x-r*.32,y-r*.36,0,x,y,r),colors);
  c.beginPath();c.arc(x,y,r,0,TAU);c.fill();
}
function box(c,x,y,w,h,r,fill){
  roundedRect(c,x,y,w,h,r);c.fillStyle=fill;c.fill();
}
export function light(c,x,y,r,color,amount){
  if(amount<=0||r<=0)return;
  c.save();c.globalCompositeOperation='lighter';c.globalAlpha=clamp(amount);
  c.fillStyle=gradient(c.createRadialGradient(x,y,0,x,y,r),[color,color+'59',color+'12',color+'00']);
  c.fillRect(x-r,y-r,r*2,r*2);c.restore();
}
function bolt(c,x,y,r,turn){
  c.save();c.translate(x,y);c.rotate(turn);
  bead(c,0,0,r*1.16,'#290f05','#150801','#996638');
  bead(c,0,0,r,'#fffbd8','#da984a','#87501b','#44260d','#e2a957');
  box(c,-r*.85,-r*.11,1.7*r,r*.32,r*.08,'#ffd393');
  box(c,-r*.87,-r*.17,1.74*r,r*.27,r*.08,'#2d1304');
  c.restore();
}
function coil(c,x,y,s){
  c.save();c.translate(x,y);c.scale(s,s);
  c.save();c.shadowBlur=8*s;c.shadowColor='#000';c.shadowOffsetY=6*s;
  box(c,-24,-3,48,7,3,across(c,0,-3,0,7,'#94511a','#ffe6ad','#79451e','#130c08'));
  box(c,-12,-9,25,18,4,'#271000');c.restore();
  for(const side of [-1,1])bolt(c,side*22,0,3.6,side*.7);
  const metal=across(c,0,-9,0,18,'#a46522','#fff0ba','#d6924f','#7f4918','#2a0f04','#070402','#91421a');
  const copper=across(c,0,-9,0,18,'#41200c','#ffc181','#cb622b','#6c2109','#361306','#1f0e07','#883009');
  for(let i=-8;i<=8;i++){
    const x=i*1.46;
    box(c,x-.72,-8.6,1.25,17.5,.48,Math.abs(i)>=7?metal:copper);
    c.fillStyle=i%3===0?'#fff0c7a1':'#ffe9bc66';c.fillRect(x-.53,-6,.52,4.2);
  }
  for(const x of [-10,8,-1.4])box(c,x,-9,2.1,18,.6,metal);
  c.restore();
}
function contact(c,s){
  c.save();c.scale(s,s);
  c.shadowBlur=10*s;c.shadowOffsetX=4*s;c.shadowOffsetY=10*s;c.shadowColor='#030100ed';
  box(c,-12,-18,24,39,5,'#311606');
  c.shadowColor='transparent';
  box(c,-12,-18,24,38,5,across(c,-12,0,24,0,'#cd8343','#ffdda0','#98602d','#613014'));
  box(c,-12,-19,24,37,5,across(c,-11,-16,24,30,'#fffef3','#fff6d7','#e6bd84','#a66429'));
  box(c,-11,-17.5,21.6,34.4,4.5,across(c,-11,-8,25,14,'#fff1ce','#eed9b2','#dbb88e','#f0cea2'));
  box(c,-10.5,-17,21,33.6,4.2,across(c,0,-17,0,34,'#ffffff47','#fffceb12','#ce85350a','#72370544'));
  light(c,-7,-11,9,'#fce5a1',.18);
  c.shadowColor='#411a0abb';c.shadowBlur=2*s;c.shadowOffsetY=2*s;
  bolt(c,0,0,4.7,1.35);c.restore();
}
function ruby(c,x,y,r){
  bead(c,x,y,r*1.26,'#0c0604','#060401','#b4783b');
  bead(c,x,y,r,'#300304','#520002','#9f0505','#f3230e');
  bead(c,x-r*.32,y-r*.38,r*.28,'#fffce9','#ffbc8b','#ff6b54');
}

// Fibres spread at the joint, then become tangent to the copper eddy.
function route(b,row,u,fan=0){
  const y=b.first+row*b.pitch,dy=fan*b.pitch;
  let x;
  if(u<.5){
    const t=u*2,k=t*t*(3-2*t);
    x=b.end+(b.w*.545-b.end)*t;
    const tangent=(.104-2*(row-3.5)*.011)*b.h*.8;
    return [x,lerp(y,b.h*(.56+(row-3.5)*.011),k)+dy*Math.sin(t*2)+tangent*t*t*(t-1)];
  }
  const t=u*2-1,q=1-t;
  return [b.w*(.545+.235*t-.025*t*t),b.h*(.56+q*q*(row-3.5)*.011+.104*t-.14*t*t)+dy*q*Math.sin(u*4)];
}
function filament(c,b,row,fan,stroke,width){
  c.strokeStyle=stroke;c.lineWidth=width;
  c.beginPath();
  for(let j=0;j<=64;j++){
    const [x,y]=route(b,row,j/64,fan);
    if(!j)c.moveTo(x,y);else c.lineTo(x,y);
  }
  c.stroke();
}
function boardPrint(b,v){
  const canvas=document.createElement('canvas'),{w,h,dpr,pitch,portrait,top}=b;
  const start=portrait?-top:0,full=portrait?b.height:w,cross=portrait?h:b.height;
  canvas.width=Math.ceil(full*dpr);canvas.height=Math.ceil(cross*dpr);
  const c=canvas.getContext('2d');c.scale(dpr,dpr);c.translate(-start,0);
  const rand=seeded(874);
  c.fillStyle=across(c,0,0,w*.655,h*.27,'#392509','#291c0b','#1c140b','#100d0a','#0b0908','#0c0a09');
  c.fillRect(start,0,full,cross);
  light(c,w*.035,h*.22,w*.36,'#8e560a',.21);
  light(c,w*.746,h*.54,w*.28,'#622408',.19);
  const grain=document.createElement('canvas');grain.width=grain.height=211;
  const g=grain.getContext('2d'),pixels=g.createImageData(211,211);
  for(let i=0;i<pixels.data.length;i+=4){
    const f=rand()-.5;
    pixels.data[i]=f>0?244:0;pixels.data[i+1]=f>0?176:0;pixels.data[i+2]=f>0?93:0;
    pixels.data[i+3]=f>0?f*f*53:f*f*135;
  }
  g.putImageData(pixels,0,0);
  c.fillStyle=c.createPattern(grain,'repeat');c.fillRect(start,0,full,cross);
  const s=pitch/44;
  c.fillStyle=across(c,w*.013-s,0,2*s,0,'#2a1403','#e6a34c','#1e1002');
  c.fillRect(w*.013-s,b.first-pitch*.5,s*2,pitch*8);
  for(const row of [-.5,7.5])bolt(c,w*.013,b.first+pitch*row,s*4,.7);
  for(let row=0;row<8;row++){
    const y=b.first+row*pitch,th=pitch*.158;
    c.save();c.shadowColor='#0009';c.shadowBlur=s*3;c.shadowOffsetY=s*3;
    box(c,w*.033,y-th*.5,b.end-w*.033,th,.5,across(c,0,y-th*.5,0,th,
      '#ffda84','#d18a42','#9a4219','#b95a23','#e69548','#95451a','#f9b861'));
    c.restore();
    c.fillStyle=across(c,0,0,b.end,0,'#61301140','#ffac494c','#ffedbd22','#3a13055c','#fab15a2f');
    c.fillRect(w*.033,y-th*.45,b.end-w*.033,th*.9);
    for(let k=0;k<140;k++){
      c.fillStyle=k%2?'#fff3cb2f':'#4e130b44';c.fillRect(lerp(w*.045,b.end-7*s,rand()),y+(rand()-.5)*th,rand()*7*s,.35);
    }
    coil(c,w*.056,y,Math.min(s,w*.053/25));
    for(let i=0;i<8;i++)ruby(c,lerp(b.lo,b.hi,i/7),y+th*1.2,Math.min(s*3.45,(b.hi-b.lo)/26));
    c.save();c.globalAlpha=v.wireOpacity;
    const main=across(c,b.end,0,w*.398,0,'#ffbd6d','#d66a27','#8f3b0e99','#ff9c5377','#ffaf5966','#ffa95400');
    filament(c,b,row,0,across(c,b.end,0,w*.16,0,'#c67730','#a6511922','#4d230500'),th*.88);
    for(let i=0;i<6;i++)filament(c,b,row,(rand()-.5)*.43,main,s*(.19+rand()*.73));
    filament(c,b,row,0,main,s*1.4);
    c.restore();
  }
  for(const x of [start+10*s,start+full-10*s])for(const y of [10*s,cross-10*s])bolt(c,x,y,4.8*s,x*.21);
  return canvas;
}
function inscription(c,text,x,y,size,color,align='left'){
  c.font=size+'px "Consolas",monospace';c.textAlign=align;c.textBaseline='middle';
  c.letterSpacing=(size*.145)+'px';c.fillStyle=color;c.fillText(text,x,y);
}
export function machine(){
  let panel,key,prev,wire;
  function paint(c,b,v,steps,enabled,bank,lights,currents,still){
    if(prev!==b||wire!==v.wireOpacity){
      panel=boardPrint(b,v);prev=b;wire=v.wireOpacity;
      key=document.createElement('canvas');key.width=136;key.height=172;
      const k=key.getContext('2d');k.translate(58,68);contact(k,3);
    }
    const {pitch,w,h}=b;
    c.drawImage(panel,b.portrait?-b.top:0,0,panel.width/b.dpr,panel.height/b.dpr);
    const s=b.keyW/24;
    for(let row=0;row<8;row++){
      const i=bank*8+row,y=b.first+row*pitch,x=lerp(b.lo,b.hi,steps[i]/7),a=lights[row];
      const amount=v.emission*a;
      if(a>.003){
        c.save();c.globalCompositeOperation='lighter';
        for(const [color,size,opacity] of [['#ff6209',1.52,.12],['#ff5802',.72,.34],['#ffa33d',.25,1],['#fff3b6',.05,1]]){
          const r=size*pitch*.5;
          c.fillStyle=across(c,0,y-r,0,r*2,color+'00',color,color+'00');c.globalAlpha=clamp(amount*opacity*2);
          const start=w*.088,span=b.end-start;
          c.fillRect(start,y-r,span,2*r);
          if(size>.5){
            for(let j=0;j<10;j++){
              c.globalAlpha=clamp(amount*opacity*2)*(1-j*.1);
              c.fillRect(start-r*(j+1)*.1,y-r,r*.1,2*r);
              c.fillRect(b.end+r*j*.1,y-r,r*.1,2*r);
            }
          }
        }
        c.restore();light(c,x,y,pitch*.9,'#ff6805',amount*.67);
      }
      c.save();
      if(!enabled[i]){
        c.fillStyle='#1008019e';c.fillRect(w*.018,y-pitch*.41,b.end-w*.018,pitch*.9);c.globalAlpha=.3;
      }
      c.drawImage(key,x-58*s/3,y-68*s/3+a*s,136*s/3,172*s/3);
      c.restore();
      if(a>.003)light(c,x,y,pitch*.48,'#ffb35d',amount*.46);
    }
    if(still)return;
    c.save();c.globalCompositeOperation='lighter';
    for(const e of currents){
      if(e.phase>=1)continue;
      const p=e.phase,x0=lerp(b.lo,b.hi,e.pitch/7);
      c.beginPath();
      let x,y;
      for(let i=0;i<=24;i++){
        const u=Math.max(0,p-(24-i)*.008);
        [x,y]=u<.21?[lerp(x0,b.end,u/.21),b.first+e.row*pitch]:route(b,e.row,(u-.21)/.79);
        if(!i)c.moveTo(x,y);else c.lineTo(x,y);
      }
      c.globalAlpha=v.emission;c.strokeStyle='#f5610e';c.lineWidth=3.6*s;c.stroke();
      c.strokeStyle='#ffecab';c.lineWidth=1.25*s;c.stroke();
      light(c,x,y,19*s,'#ff760b',v.emission);light(c,x,y,6*s,'#ffdf9d',1);
    }
    c.restore();
  }
  function controls(c,b,v,bank,translate,step){
    const {margin,font,top,railY,switchX,switchW}=b;
    c.save();
    inscription(c,'MACHINE / SWARM',margin,top*.56,font,'#fff3d8');
    for(let j=0;j<2;j++){
      const x=switchX+(j+.5)*switchW*.5,y=top*.56,r=font*.27;
      const active=bank===j;
      ruby(c,x-switchW*.191,y,r);
      if(active||Math.floor(step/8)===j)light(c,x-switchW*.191,y,r*4,'#ff4811',active?.94:.49);
      inscription(c,j?'09–16':'01–08',x+r*1.8,y,font*.87,active?'#fff0cd':'#b4956d','center');
    }
    for(let i=0;i<2;i++){
      const r=b.rails[i],rh=font*1.11,x=r.x,w=r.w,y=railY;
      inscription(c,i?'GUST':'PITCH',r.start,y,font*.95,'#fff0d6');
      box(c,x,y-rh*.5,w,rh,rh*.5,'#100b06eb');c.lineWidth=clamp(font*.084,1,1.7);c.strokeStyle='#f5d19c';c.stroke();
      const n=i?15:24;
      for(let j=1;j<n;j++){
        c.fillStyle=j%3===0?'#b88748':'#815128';c.fillRect(x+w*j/n,y-rh*(j%3===0?.31:.16),.9,rh*(j%3===0?.77:.62));
      }
      const tip=x+rh*.44+(w-rh*.88)*(i?v.windCoupling/1.5:(translate+12)/24);
      light(c,tip,y,rh*2.25,'#ff6d0e',.78);
      box(c,tip-1.55,y-rh*.36,3.1,rh*.72,1.5,'#fff6c7');light(c,tip,y,rh*.5,'#ffa33c',.7);
    }
    c.restore();
  }
  return {paint,controls};
}
