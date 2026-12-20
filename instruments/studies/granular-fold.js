import {clamp,lerp,seeded,TAU} from '../kit.js';

// Longitudinal seams of the two halves of a folded sheet. Each column
// starts at the common throat. Across the sheet the seams turn back in
// depth, so their projected tangents gather light into fine ridges.
const seams=[
  [
    [.56,.555,.525,.465,.412,.41,.409,.371,.326,.34,.417],
    [.56,.572,.558,.548,.579,.616,.628,.607,.54,.457,.382],
    [.56,.526,.434,.329,.321,.364,.413,.441,.412,.36,.393],
    [.56,.626,.687,.723,.71,.681,.625,.56,.46,.38,.37],
    [.56,.55,.519,.43,.404,.438,.407,.376,.327,.355,.411],
    [.56,.596,.668,.711,.652,.58,.491,.425,.392,.371,.423]
  ],[
    [.56,.495,.513,.529,.368,.339,.35,.345,.392,.358,.322],
    [.56,.601,.658,.679,.637,.534,.503,.514,.52,.535,.476],
    [.56,.436,.386,.355,.319,.27,.257,.314,.37,.367,.336],
    [.56,.806,.839,.813,.777,.726,.657,.652,.683,.639,.526],
    [.56,.578,.625,.642,.616,.54,.509,.486,.396,.377,.392],
    [.56,.69,.754,.731,.685,.598,.533,.539,.591,.564,.492]
  ]
];
const colours=[
  [[255,242,211],[255,229,202],[255,217,121],[217,134,174],[255,247,220],[255,150,121]],
  [[255,185,197],[247,164,197],[255,140,168],[151,200,255],[181,221,255],[248,123,161]]
];
const curve=(a,b,c,d,u)=>b+.5*u*(c-a+u*(2*a-5*b+4*c-d+u*(3*(b-c)+d-a)));
function sample(arr,x){
  const i=Math.floor(x),m=arr.length-1;
  return curve(arr[Math.max(0,i-1)],arr[i],arr[Math.min(m,i+1)],arr[Math.min(m,i+2)],x-i);
}

// One bounded point mesh, rasterised together. Using a software splat keeps
// fractional-size square grains sharp on both Retina and 1x displays, even
// when there is no WebGL context. No path or canvas state change per grain.
export function createFold(){
  let pixels,background,texture,rows,cols;
  function prepare(w,h,density){
    if(pixels?.width!==w||pixels.height!==h){
      pixels=new ImageData(w,h);
      background=new Uint32Array(pixels.data.buffer);
    }
    const step=clamp(Math.sqrt(w*h/950000),.68,1.6)/Math.sqrt(density);
    const nextCols=Math.max(2,Math.round(w/(12.2*step))),nextRows=Math.max(2,Math.round(h/(3.47*step)));
    if(cols===nextCols&&rows===nextRows)return;
    rows=nextRows;cols=nextCols;
    const rand=seeded(183);
    texture=new Float32Array(cols*rows*2*5);
    for(let i=0;i<texture.length;i+=5){
      const loose=rand()**14;
      texture[i]=(rand()-.5)*(1+loose*22);
      texture[i+1]=(rand()-.5)*(1+loose*33);
      texture[i+2]=rand();
      texture[i+3]=rand();
      texture[i+4]=loose;
    }
  }
  const paths=new Float32Array(6),depth=new Float32Array(6);
  return function draw(ctx,layout,look,sound,clock,energy,pulls,peaks){
    const {dpr,top,bottom}=layout;
    const w=Math.max(1,Math.round(layout.w*dpr)),h=Math.max(1,Math.round((bottom-top)*dpr));
    prepare(w,h,look.pointDensity);
    background.fill(0xff1d021e);
    const data=pixels.data;
    const spacing=Math.sqrt(w*h/(Math.max(1,cols*rows)*2));
    const size=spacing*.565*look.pointSize;
    const portrait=layout.portrait;
    const throatX=look.knotX,throatY=look.knotY;
    const twist=look.twist,scatter=sound.scatter;
    let k=0;
    for(let side=0;side<2;side++){
      const reach=side?1-throatX:-throatX;
      const palette=colours[side];
      for(let i=0;i<cols;i++){
        const u=((i+.5)/cols)**1.16;
        const s=Math.min(1,u*5),vibrate=Math.sin(clock*1.9-u*12+side);
        const signal=peaks[Math.floor(u*(peaks.length-1))];
        const wave=clock*.87-u*6.5+side*3.7;
        const turn=twist*Math.sin(3.8*u+side*1.3)+.14*Math.sin(wave);
        const bend=Math.sin(wave*.74)*.023+energy*(.036+.035*signal)*vibrate;
        const flow=u+.018*Math.sin(wave*1.2)*Math.sin(u*Math.PI);
        const pinch=(1-u)**3;
        const centre=lerp(.528,throatY,pinch);
        const level=1+energy*.14+.07*Math.sin(wave);
        // One shared deformation and envelope for this whole latitude.
        for(let n=0;n<6;n++){
          const angle=n*1.39+u*4.6+wave*.36+side;
          const z=Math.cos(angle)*.13*s;
          const y=(sample(seams[side][n],flow*10)-.56)*1.57;
          depth[n]=z*Math.cos(turn)-y*.5*Math.sin(turn);
          paths[n]=centre+look.width*(y*Math.cos(turn)+z*Math.sin(turn))+
            s*(bend+.018*Math.sin(angle+clock*.69)+.009*Math.sin(wave*2.4+n));
        }
        const grain=size*(.48+.57*Math.min(1,u*3.6));
        const spread=spacing*(.049+scatter**3*1.44+u**6*1.34);
        const edge=clamp(1.65-u*.98);
        const flutter=Math.sin(wave*1.7);
        for(let j=0;j<rows;j++,k+=5){
          const r=texture[k+2],light=texture[k+3],loose=texture[k+4];
          const v=j/(rows-1),q=v*5,n=Math.min(4,q|0),f=q-n;
          const z=sample(depth,q);
          let y=sample(paths,q);
          let x=throatX+reach*flow+z*.034+s*.006*flutter*Math.sin(v*TAU);
          // The low hem slips behind the throat before turning towards
          // the listener. It remains a continuous sheet at the crossing.
          if(side&&y>centre)x-=(y-centre)*(.24-.16*Math.sin(q*2.7))*Math.max(0,1-u*2.1);
          if(portrait){
            y+=s*(side?.011:-.024)*Math.sin(4*u);
            x+=z*.11;
          }
          x+=texture[k]*spread/w;
          y+=texture[k+1]*spread/h;
          for(let a=0;a<pulls.length;a++){
            const p=pulls[a],dx=(x-p.x)*layout.w/(bottom-top),dy=y-p.y;
            const amount=p.strength/(1+45*(dx*dx+dy*dy));
            x+=amount*(-dx*.56-dy*.35)*((bottom-top)/layout.w);
            y+=amount*(dx*.48-dy*.63);
          }
          const fade=clamp(Math.min(y,1-y)*16)*edge*(.94-.19*u**4);
          if(!fade||x<0||x>=1)continue;
          const shine=(.47+.53*light)*(.85+z*1.29+.16*Math.cos(q*TAU))*(1-.26*loose);
          const alpha=clamp((shine+.22)*level*fade);
          const tint=clamp((.18-u)*5.6);
          const c=palette[n],d=palette[n+1];
          const red=lerp(lerp(c[0],d[0],f),255,tint);
          const green=lerp(lerp(c[1],d[1],f),177,tint);
          const blue=lerp(lerp(c[2],d[2],f),134,tint);
          const diameter=grain*(.63+.62*r+z*.57)*(.93+.16*light);
          const x0=x*w-diameter*.5,y0=y*h-diameter*.5,x1=x0+diameter,y1=y0+diameter;
          for(let iy=Math.max(0,y0|0);iy<y1&&iy<h;iy++){
            const opacity=alpha*(Math.min(iy+1,y1)-Math.max(iy,y0));
            for(let ix=Math.max(0,x0|0);ix<x1&&ix<w;ix++){
              const at=4*(iy*w+ix),a=opacity*(Math.min(ix+1,x1)-Math.max(ix,x0));
              data[at]+=a*(red-data[at]*.81);
              data[at+1]+=a*(green-data[at+1]*.81);
              data[at+2]+=a*(blue-data[at+2]*.81);
            }
          }
        }
      }
    }
    ctx.putImageData(pixels,0,Math.round(top*dpr));
  };
}
