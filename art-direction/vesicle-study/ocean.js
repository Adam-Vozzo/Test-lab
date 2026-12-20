// A flooded rib vault. The stonework is constructed once per layout at the
// display scale. Light, silt, currents and animals have independent clocks.
(() => {
  'use strict';
  const {PI,sin,cos,pow,min,max,sqrt} = Math;
  const tau = PI*2;
  const sat = x => min(1,max(x,0));
  const seed = n => () => ((n=Math.imul(n,1664525)+1013904223>>>0)/4294967296);
  const swatch = (g,...stops) => {
    stops.forEach((v,i)=>g.addColorStop(i/(stops.length-1),v));
    return g;
  };
  const wash = (c,x,y,a,b,...colors) => swatch(c.createLinearGradient(x,y,a,b),...colors);
  function box(c,x,y,w,h,fill) {
    c.fillStyle=fill; c.fillRect(x,y,w,h);
  }
  function halo(c,x,y,r,colour) {
    const g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,colour);
    g.addColorStop(1,colour.slice(0,7)+'00');
    box(c,x-r,y-r,2*r,2*r,g);
  }
  function disk(c,x,y,r,fill) {
    c.beginPath(); c.arc(x,y,r,0,tau); c.fillStyle=fill; c.fill();
  }
  function line(c,p,style,width) {
    c.strokeStyle=style; c.lineWidth=width; c.stroke(p);
  }
  function paint(c,p,style) {
    c.fillStyle=style; c.fill(p);
  }
  function ring(c,x,y,r,col,weight) {
    const p=new Path2D();
    p.arc(x,y,r,0,tau); line(c,p,col,weight);
  }
  // Each half springs vertically from its pier before meeting at the keystone.
  function arch(cx,apex,rx,spring,base) {
    const p=new Path2D(), rise=spring-apex;
    p.moveTo(cx-rx,base); p.lineTo(cx-rx,spring);
    p.bezierCurveTo(cx-rx,spring-.52*rise,cx-.67*rx,apex+.24*rise,cx,apex);
    p.bezierCurveTo(cx+.67*rx,apex+.24*rise,cx+rx,spring-.52*rise,cx+rx,spring);
    p.lineTo(cx+rx,base);
    return p;
  }
  // Clusters of colonnettes, stepped capitals, metal neck rings and broken
  // joints. Height and moulding width both follow the depth of the bay.
  function pier(c,x,top,base,r,side) {
    c.save(); c.translate(x,top); c.scale(side*r,r);
    const h=(base-top)/r;
    const shade=wash(c,-1,0,1,0,'#467783','#183b4a','#092234','#081628','#051828');
    box(c,-1,0,2,h,shade);
    for(const a of [-.93,-.62,-.12,.48,.81]) {
      const w=a===-.12?.61:.34;
      box(c,a-w*.5,0,w,h,wash(c,a-w*.5,0,a+w*.5,0,
        '#081c29b0','#71bbc278','#234a59a1','#031728f5'));
    }
    for(let y=.62;y<h-1;y+=1.93) {
      box(c,-1,y,2,.023,'#01131ac7');
      box(c,-1,y+.026,1.6,.018,'#92d4c045');
    }
    const lip=wash(c,-1.4,0,1.4,0,'#80c8c8','#326573','#1e404b','#0e2332','#061423');
    for(const [y,w,t] of [[-.74,1.47,.15],[-.58,1.33,.36],[-.25,1.17,.26],[.05,1.08,.09],
      [.35,1.05,.064],[h-1.44,1.07,.11],[h-1.26,1.14,.22],[h-.94,1.21,.56],[h-.38,1.53,.39]]) {
      box(c,-w,y,w*2,t,lip);
      box(c,-w,y,w*1.64,.023,'#9ad4ce79');
      box(c,-w,y+t-.028,w*2,.038,'#04131db0');
    }
    c.restore();
  }
  function rib(c,p,w,light) {
    line(c,p,'#041929cb',w*1.17);
    line(c,p,light,w);
    line(c,p,'#08212de8',w*.79);
    line(c,p,'#254656ef',w*.49);
    line(c,p,'#091d2cec',w*.34);
    line(c,p,'#5e9ba586',max(.64,w*.055));
  }
  const petal=new Path2D('M0 -.315 C-.046 -.406 -.21 -.487 -.145 -.642 Q-.11 -.715 0 -.799 Q.11 -.715 .145 -.642 C.21 -.487 .046 -.406 0 -.315Z');
  // A hand-designed twelve-lobed wheel. Radial lancets surround a six-petal
  // centre, with a second, smaller circle of pierced stone in the spandrels.
  function wheel(c,x,y,r) {
    c.save(); c.translate(x,y); c.scale(r,r);
    const marble='#0a2d40', rim='#71afb7';
    const glass=swatch(c.createRadialGradient(-.13,-.21,0,0,0,1),
      '#f0ffdd','#a8e3de','#6ec9d2','#5295ae','#34546b');
    disk(c,0,0,1.17,'#102f41');
    disk(c,0,0,1,glass);
    for (const [v,t,col] of [[1.18,.045,'#0d2938'],[1.14,.028,'#558695'],
      [1.085,.068,'#245267'],[1.048,.014,'#81b3b2'],[1,.077,marble],[.962,.012,rim],
      [.8,.037,marble],[.786,.01,'#c2ded2'],[.34,.057,marble],[.306,.011,rim]])ring(c,0,0,v,col,t);

    const loop=new Path2D('M0 -.083 Q-.125 -.176 0 -.313 Q.125 -.176 0 -.083Z');
    for(let i=0;i<12;i++) {
      c.rotate(PI/6);
      paint(c,petal,i%2?'#cffbd66b':'#77cbea82');
      line(c,petal,marble,.034); line(c,petal,'#6eabb1',.006);
      ring(c,0,-.881,.065,marble,.019);
      disk(c,0,-.881,.035,'#c2e6cf96');
      box(c,-.006,-.773,.012,.39,'#42788698');
      c.save(); c.rotate(PI/12);
      box(c,-.017,-.97,.034,.65,marble);
      for (const a of [-1,1]) ring(c,.108*a,-.872,.08,marble,.02);
      const yoke=new Path2D('M-.172 -.615 Q-.05 -.514 0 -.595 Q.05 -.514 .172 -.615');
      line(c,yoke,marble,.016);
      c.restore();
      if (i%2) line(c,loop,marble,.019);
    }
    disk(c,0,0,.088,'#ffecd1');
    ring(c,0,0,.105,marble,.021);
    halo(c,.01,-.02,.442,'#fdf7bf80');
    c.restore();
  }
  function lancets(c,x,top,r,bottom) {
    const a=arch(x,top,r,top+r*1.65,bottom);
    paint(c,a,wash(c,x,top,x,bottom,'#71c4ce','#44849d','#1d566b','#0c3547'));
    rib(c,a,r*.17,'#599cad');
    for(const i of [-1,1]) {
      const p=arch(x+i*r*.456,top+1.54*r,.414*r,top+2.4*r,bottom);
      line(c,p,'#143544',r*.12);
    }
    ring(c,x,top+r*1.21,r*.429,'#153d4b',r*.11);
    for (let j=0;j<4;j++)ring(c,x+cos(j*PI/2)*r*.21,top+r*(1.21+.21*sin(j*PI/2)),r*.18,'#143e4e',r*.057);
    for(let i=2.7;i<(bottom-top)/r;i+=.65)box(c,x-r,top+i*r,r*2,.036*r,'#185064ae');
  }
  function aisle(c,v) {
    const {w,h,x,y,r,floor}=v;
    const a=r*1.71, base=floor, eye=base-h*.112;
    const spring=y+.52*r, crown=y-r*1.58;
    // Open water in the clerestory, with a tower of light behind the wheel.
    box(c,0,0,w,h,wash(c,0,0,0,h,'#10344b','#22607a','#195771','#0a3149','#041923'));
    halo(c,x,y,r*3.65,'#529aae9a');
    const back=arch(x,crown,a,spring,base);
    paint(c,back,wash(c,x,crown,x,base,'#071b30','#1f5264','#22607a','#153e52','#092d40'));
    rib(c,back,r*.17,'#478494');
    const sill=y+r*1.23;
    for(let k=-2;k<=2;k++){
      lancets(c,x+k*r*.529,sill+.1*r*Math.abs(k),r*.215,base-.14*r);
    }
    wheel(c,x,y,r);
    for(const side of [-1,1]) {
      // A receding gallery of pointed openings under a dark stone web.
      c.save(); c.translate(x,eye); c.scale(side,1);
      const levels=[1,1.42,2.07,3.08,4.6,6.7];
      for(let k=0;k<levels.length-1;k++){
        const f=levels[k], g=levels[k+1];
        const right=g*a, left=f*a, span=right-left;
        if (left>w)break;
        const s1=(spring-eye)*f,s2=(spring-eye)*g;
        const b1=(base-eye)*f,b2=(base-eye)*g;
        const tip=(s1+s2)*.5-r*1.04*f;
        const mid=left+span*.428;
        const port=new Path2D();
        port.moveTo(left,b1); port.lineTo(left,s1);
        port.bezierCurveTo(left,s1-.48*r*f,mid-.31*span,tip+.36*r*f,mid,tip);
        port.bezierCurveTo(mid+.34*span,tip+.12*r*f,right,s2-.37*r*g,right,s2);
        port.lineTo(right,b2);
        paint(c,port,wash(c,0,tip,0,b2,'#205269','#418497','#1d5264','#0b3141','#071e2f'));
        c.save(); c.clip(port);
        for(let j=0;j<4;j++) {
          const q=(j+.5)/4;
          const top=tip+r*.43*f+pow(.57-q,2)*r*2*f;
          lancets(c,left+q*span,top,.108*span,b1+q*(b2-b1));
        }
        c.restore();
        rib(c,port,r*.134*f,'#548295');
        // A diagonal web of ribs connects the heads of adjacent piers.
        const vault=new Path2D();
        vault.moveTo(left,s1);
        vault.bezierCurveTo(left,s1-.88*r*f,.88*left,(crown-eye)*f,0,(crown-eye)*g);
        rib(c,vault,r*.092*f,'#4d8293');
        const arc=arch(0,(crown-eye)*f,left,s1,b1);
        rib(c,arc,r*.131*f,'#427586');
        pier(c,left,s1,b1,.108*r*f,1);
      }
      c.restore();
    }
    // Depth fog unifies the distant stone before the water is lit.
    box(c,0,0,w,base,wash(c,0,0,0,base,'#0013258a','#0a354837','#0f5a6650','#1a616ba8','#0c3649e8'));
    halo(c,x,y,r*2.62,'#86e6e725');
    // A stepped sill and a processional path of receding flagstones.
    for(let j=0;j<4;j++){
      const d=r*(1.56+j*.18);
      box(c,x-d,base-r*(.133-.034*j),2*d,r*.034,'#071e3199');
      box(c,x-d,base-r*(.133-.034*j),2*d,.77,'#66939966');
    }
    box(c,0,base,w,h-base,wash(c,0,base,0,h,'#0a3549','#115269','#0c435b','#072f47','#051b2a'));
    const seams=new Path2D();
    for(let i=-13;i<=13;i++) {
      seams.moveTo(x+i*r*.36,base);
      seams.lineTo(x+i*r*.36*(h-eye)/(base-eye),h);
    }
    for(let t=1;t<7;t*=1.31) {
      seams.moveTo(0,eye+(base-eye)*t);
      seams.lineTo(w,eye+(base-eye)*t);
    }
    line(c,seams,'#081e3463',1.45);
    c.save(); c.translate(0,1.45);line(c,seams,'#57919738',.9); c.restore();
    // Two flanking bays stay in shadow. Their silhouette frames the egg.
    const flank=wash(c,0,0,w,0,'#000d1be6','#01182547','#05192117','#01142321','#010f21b9');
    box(c,0,0,w,h,flank);
    box(c,0,h*.55,w,h*.45,wash(c,0,h*.55,0,h,'#00152200','#06182512','#020f1cbb'));
    c.save();
    c.translate(x,base); c.scale(1,.22);
    halo(c,0,-r*.14,r*3.5,'#33878799');
    halo(c,.28*r,.1*r,r*2.4,'#59a69642');
    c.restore();
  }

  // Small imperfections in the stone and suspended dust at the far wall.
  // Keep the grain fixed on the architecture to prevent shimmer on phones.
  function minerals(c,v,rand) {
    const grain=document.createElement('canvas');
    grain.width=grain.height=149;
    const gc=grain.getContext('2d'), p=gc.createImageData(149,149);
    for(let i=0;i<p.data.length;i+=4) {
      const light=rand()>.61;
      p.data[i]=light?178:0;
      p.data[i+1]=light?208:6;
      p.data[i+2]=light?199:11;
      p.data[i+3]=rand()*(light?11:29);
    }
    gc.putImageData(p,0,0);
    box(c,0,0,v.w,v.h,c.createPattern(grain,'repeat'));
    for(let i=0;i<460;i++) {
      const x=v.w*rand(), y=rand()*v.h*.83;
      disk(c,x,y,.23+rand()*.67,i%5?'#a0daef3d':'#f2d19180');
    }
  }
  // The close rib frames the hanging glass. A cluster of narrow stone
  // shafts runs into the moulding, with antiqued brass stops at the spring.
  function foreground(c,v) {
    const {w,h,portrait}=v;
    const center=portrait?w*.5:w*.237;
    const radius=portrait?w*.449:min(w*.236,h*.406);
    const vertex=portrait ? .036*h:-.077*h;
    const spring=h*(portrait ? .297:.38);
    const base=h*(portrait ? .736:.788);
    const weight=min(w,h)*.028;
    const profile=arch(center,vertex,radius,spring,base);
    const key=wash(c,center-radius,0,center+radius,0,
      '#214354','#8daca3','#7ba8ac','#558998','#285772');
    rib(c,profile,weight*1.31,key);
    for(const side of [-1,1]) {
      const anchor=center+radius*side;
      pier(c,anchor,spring,base,weight*.79,side);
      for(let j=0;j<3;j++){
        const dy=j*weight*.41;
        box(c,anchor-weight*.87,spring+dy,weight*1.74,weight*.055,
          wash(c,anchor-weight*.87,0,anchor+weight*.87,0,
            '#382f2f','#b68a62','#806b51','#3e4854','#0c1b27'));
      }
    }
    // Narrow reflected ridges along the ribs, brightest near the surface.
    const high=arch(center,vertex+weight*.63,radius-weight*.49,spring,base);
    line(c,high,wash(c,0,0,0,spring,'#deb884b5','#6dbac4af','#46828d26'),max(.85,weight*.058));
    box(c,0,0,w,h,wash(c,0,0,0,h,'#01132149','#00162911','#00152825','#00192638','#01091662'));
    for(const side of [-1,1]) {
      const ax=center+radius*side;
      c.save();
      c.translate(ax,base);
      c.scale(1,.49);
      halo(c,0,0,weight*4.4,'#073042ba');
      c.restore();
    }
  }
  // Fragments of the near arcade, overgrown with fans of red sea lace.
  function shore(c,v,rand,side) {
    const {w,h,portrait}=v;
    const unit=min(w,h)/750;
    c.save(); c.translate(side<0?w:0,h); c.scale(side*unit,unit);
    const wl=w/unit, ht=h/unit;
    const extent=wl*(portrait ? .37 : side===1 ? .53 : .35);
    const level=ht*(portrait ? .119 : .17);
    const rock=new Path2D(); rock.moveTo(-32,12);
    let x=-32, y=-level*1.67;
    while(x<extent) {
      const nx=x+rand()*26+5;
      const ny=-level*(1.67-x/extent*.99)-rand()*36;
      rock.lineTo(x,y);rock.lineTo(nx,ny);
      const crack=new Path2D();
      crack.moveTo(x,y); crack.lineTo(nx,ny); crack.lineTo(nx+20,ny+39); crack.lineTo(x-7,y+8);
      paint(c,crack,'#49778788'); x=nx;y=ny;
    }
    rock.lineTo(x+60,0);
    paint(c,rock,wash(c,0,-level*1.77,0,-level*.4,'#0d2739','#041628','#020f1b'));
    const sprig=(x,y,angle,length,depth,col)=>{
      const a=angle+.39*(rand()-.5);
      const X=x+sin(a)*length, Y=y-cos(a)*length;
      const p=new Path2D();
      p.moveTo(x,y); p.quadraticCurveTo(x+length*.28*sin(angle),y-length*.49*cos(angle),X,Y);
      line(c,p,col,depth*.53+.68);
      if (depth) {
        sprig(X,Y,a+.41*(rand()-.5),length*.82,depth-1,col);
        sprig(X,Y,a+(rand()>.5?1:-1)*(.33+rand()*.57),length*(.45+.51*rand()),depth-1,col);
      } else if(rand()>.65)disk(c,X,Y,.91,'#ffaf857d');
    };
    c.lineCap='round';
    for(let i=0;i<15;i++) {
      const q=rand()*.82, x=q*extent;
      const y=-level*(1.67-q*.99)-1;
      sprig(x,y,.58*(rand()-.28),11+28*rand(),4+i%3,
        ['#061725','#031525','#0b2c39','#7f455a','#132b3d'][i%5]);
    }
    // The roots disappear behind ledges of broken basalt.
    for(let i=0;i<52;i++) {
      const q=rand()*.94, xx=q*extent, yy=-level*(1.63-q*.95)+rand()*30;
      const l=8+rand()*(portrait?31:57);
      const p=new Path2D();
      p.moveTo(xx-l,yy+3); p.lineTo(xx-.37*l,yy-.7*l);p.lineTo(xx+.6*l,yy-l*.59);
      p.lineTo(xx+l,yy);p.lineTo(xx+l*.52,yy+l*.46);p.lineTo(xx-.8*l,yy+l*.52);
      paint(c,p,wash(c,xx,yy-.73*l,xx+.2*l,yy+l*.34,'#1b4153','#0a2734','#031523','#01111c'));
      line(c,p,'#0215236b',.65);
    }
    c.restore();
  }

  // Bundles of refracted sunlight. The broad cones are drawn with a soft
  // cross section, then split into irregular glints by the rippling surface.
  function beam(c,x,y,dx,dy,w,col,strength) {
    c.save();
    c.translate(x,y);
    c.rotate(-Math.atan2(dx,dy));
    const h=Math.hypot(dx,dy);
    c.scale(w,h);
    c.globalAlpha=strength;
    const p=new Path2D();
    p.moveTo(-.32,0);p.lineTo(-1,1);p.lineTo(1,1);p.lineTo(.32,0);
    paint(c,p,wash(c,0,0,0,1,col+'a8',col+'6c',col+'32',col+'00'));
    c.restore();
  }
  function sunlight(c,v,s) {
    const {w,h,x,y,r,floor}=v;
    const t=s.time, glow=.28*s.energy+.37*s.reply;
    c.save();
    c.globalCompositeOperation='lighter';
    const hot=s.pitch<.3?'#ffd293':s.pitch<.7?'#87efd7':'#9ecaff';
    const sky=w*(v.portrait ? .24:.17)+r*.29*sin(t*.36);
    c.globalAlpha=.27+.035*sin(t*.73);
    halo(c,sky,-.11*r,2.63*r,'#ffba60');
    for(let i=0;i<19;i++) {
      const q=sin(i*2.7+t*.31);
      const source=sky+q*.75*r;
      beam(c,source,-.095*h,(.26+.12*q)*h,(.33+.14*cos(i*3.1+t*.48))*h,
        (.032+.14*(.5+.5*sin(i*1.47)))*r,'#ffcf87',.041+.039*cos(t*.86+i*4.8));
    }
    // A slowly changing shaft crosses the broken roof from the upper right.
    for(let i=0;i<31;i++) {
      const a=sin(i*46.2+t*.22)*.132;
      const b=.55+.45*sin(i*1.78+t*.87);
      const steep=.26+a+.02*cos(i*.41+t*.45);
      const start=(.52+.093*sin(i*1.47)+a*.73)*w;
      beam(c,start,-.066*h,-steep*h,(.49+.26*b)*h,(i%3===0 ? .014 : .05)*w,
        i%6===0?'#ffe5af':'#84def6',(.018+.066*b*b)*(1+glow));
    }
    // The pressure of a note catches one section of the wheel. The light
    // travels from the glass down to the floor and fades into the next bay.
    c.globalAlpha=.117+.035*sin(t*1.36)+glow*.28;
    halo(c,x,y,r*1.77,'#81d8da');
    for (let i=0;i<3;i++){
      const pulse=s.lights[i];
      if(pulse<.012) continue;
      const a=(i-1)*tau/3;
      const colour=['#ffb45f','#8ff9dc','#a6afff'][i];
      c.save();
      c.translate(x,y); c.scale(r,r); c.rotate(a);
      c.globalAlpha=.32*pulse;
      halo(c,0,-.57,.82,colour);
      c.rotate(-PI/6);
      for(const weight of [.44,.73,.44]) {
        c.globalAlpha=weight*pulse;
        paint(c,petal,colour);
        c.rotate(PI/6);
      }
      c.restore();
      c.save();
      c.translate(x+(i-1)*1.36*r,floor+.165*h);
      c.scale(1,.19);
      c.globalAlpha=.166*pulse;
      halo(c,0,0,r*1.39,colour);
      c.restore();
    }
    for(let j=-5;j<=5;j++) {
      const b=sin(t*.49+j*23.71);
      const a=j*.139+.026*b;
      const dx=r*(a*1.76-.85+.17*cos(t*.36));
      beam(c,x+r*a,y-r*(.8-.56*b),dx,(floor-y)+r*(1.6-.27*b),r*(.09+.08*b),
        j%3?'#8adbfb':hot,(.048+.028*b)*(1+glow));
    }
    c.globalAlpha=.132+glow*.31;
    halo(c,x-.11*r,y-.04*r,r*.51,'#ffe7ae');
    const fade=s.still ? 0 : .5+.5*cos(t*.82);
    for(let i=0;i<12;i++){
      const a=PI*i/6;
      const k=s.lights[(Math.floor((i+2)/4)+1)%3];
      const cx=x+sin(a)*.867*r,cy=y-cos(a)*.867*r;
      c.globalAlpha=.072+.061*fade+.4*k+.15*s.reply;
      halo(c,cx,cy,.164*r,i%2?'#83f6f6':'#ffe2ac');
      disk(c,cx,cy,.019*r,'#ffe6a7');
    }
    c.restore();
  }
  function kelp(c,v,t) {
    const {w,h}=v;
    const tall=min(w,h)*.15;
    c.save();
    for(let k=0;k<4;k++) {
      const x=w*[.015,.096,.933,.99][k],y=h*(v.portrait ? .864 : .83);
      c.save();
      c.translate(x,y);
      for(let j=0;j<7;j++) {
        const l=tall*(.63+.42*cos(k*18+j*16)), q=t*1.33+j*.94+k, b=sin(j*1.48+k*5.1);
        const end=l*(b*.38+.18*sin(q)), mid=l*(.22*b+.18*cos(q-.85)), width=l*.068;
        const blade=new Path2D();
        blade.moveTo(0,0);
        blade.bezierCurveTo(l*b*.03,-l*.39,mid-width,-l*.58,end,-l);
        blade.bezierCurveTo(mid+width,-l*.58,l*b*.03+width,-l*.39,0,0);
        paint(c,blade,wash(c,0,0,0,-l,'#010e19','#041b28ed','#164156c0'));
        line(c,blade,'#33566355',.65);
      }
      c.restore();
    }
    c.restore();
  }
  function shoal(c,v,t) {
    const {w,h,x,y,r,portrait}=v;
    c.save();
    c.fillStyle='#072231';
    for (let i=0;i<14;i++) {
      const a=sin(i*7.4), b=cos(i*21.2);
      const u=(t*.036+i*.014+.127+.055*a)%1;
      const xx=x+(u-.5)*w*(portrait?1.12:.88);
      const yy=y+r*(1.1+b*.22+.22*sin(t*.66+b))+a*r*.13;
      const scale=r*(.042+.023*(a+1));
      const tail=.19*sin(t*(5.4+b)+i);
      c.save(); c.translate(xx,yy);c.rotate(-.22+.18*cos(t*.66+b)); c.scale(scale,scale);
      c.globalAlpha=.53*sat(min(u,1-u)*6);
      c.beginPath();
      c.moveTo(1,0); c.quadraticCurveTo(.46,-.57,-.65,tail*.5-.05);
      c.lineTo(-1.15,tail-.29); c.lineTo(-.99,tail); c.lineTo(-1.17,tail+.33);
      c.lineTo(-.62,.05+tail*.5); c.quadraticCurveTo(.48,.43,1,0);c.fill();
      c.restore();
    }
    c.restore();
  }
  function drift(c,v,s,t) {
    const {w,h,x,y,r}=v;
    c.save();
    c.globalCompositeOperation='lighter';
    for(let i=0;i<72;i++) {
      const a=.5+.5*cos(i*6.66+t*.6), u=(i*.49535+.028*t)%1;
      const dx=r*(1.14*sin(i*54.48)+.12*cos(t*.91+i));
      const xx=w*(v.portrait ? .21:.17)+dx+r*u*.32,yy=u*h*.25;
      c.globalAlpha=.85*(1-u)*a;
      disk(c,xx,yy,.42+.95*a,'#ffcc87');
      if(i%4===0)halo(c,xx,yy,5.2,'#ffc4868c');
    }
    for(let i=0;i<158;i++) {
      const d=.5+.5*sin(i*34.7), z=.5+.5*cos(i*61.4);
      const u=(i*.61803399+t*.008*(1+z)+.009*sin(i*4.6+t*.81))%1;
      const xx=u*w;
      const yy=h*(1-((i*.3998+t*.011*(.55+z)+.013*cos(i*37+t*.76)+1)%1));
      const near=sat(1-Math.hypot(xx-x,yy-y)/(r*3));
      const light=(.54+.46*sin(i+t*1.83))*(.4+.39*near+.17*s.reply);
      c.globalAlpha=light;
      const rad=.41+d*d*1.08;
      if(i%9===1)halo(c,xx,yy,rad*6.8,'#ffc57758');
      disk(c,xx,yy,rad,i%3?'#90cbdeaa':'#ffdf9fed');
    }
    // Exhaled bubbles wobble laterally as they rise, with a soft cap catching
    // the light on the side facing the window.
    for(let i=0;i<22;i++) {
      const d=.5+.5*sin(i*7.65);
      const u=(t*(.061+.019*d)+i*.381)%1;
      const xx=w*(i%2 ? .931 : .464)+(sin(t*2.9+i)*.016+cos(i+u*13)*.019)*w;
      const yy=h*(.79-u*.83);
      c.globalAlpha=.37*sat(min(u,1-u)*8);
      const rad=(1.1+4.1*d*d)*min(w,h)/650;
      ring(c,xx,yy,rad,'#81c9d6a0',.74);
      disk(c,xx-rad*.32,yy-rad*.59,.27*rad,'#c3fafa');
    }
    c.restore();
  }
  class VesicleOcean {
    constructor(canvas) {
      this.c=canvas.getContext('2d',{alpha:false,willReadFrequently:true});
      this.masonry=document.createElement('canvas').getContext('2d',{alpha:false,willReadFrequently:true});
      this.seabed=new VesicleCaustic();
      this.jelly=new VesicleMedusa();
      this.flow=0;
      this.last=0;
    }
    resize(eggBase,portrait) {
      const {c,masonry:m}=this;
      const w=c.canvas.clientWidth,h=c.canvas.clientHeight;
      if (!w || !h) return;
      if (this.v?.w===w && this.v.h===h && this.v.eggBase===eggBase && this.v.portrait===portrait) return;
      const scale=min(1.5,devicePixelRatio||1,sqrt(780000/(w*h)));
      for(const layer of [c,m]) {
        layer.canvas.width=Math.floor(w*scale);
        layer.canvas.height=Math.floor(h*scale);
        layer.setTransform(layer.canvas.width/w,0,0,layer.canvas.height/h,0,0);
      }
      const floor=h*(portrait ? .695 : .586);
      const r=portrait ? min(.146*w,.064*h) : min(.096*w,.133*h);
      const x=w*(portrait ? .424 : .628);
      const y=portrait ? min(eggBase+r*1.32,h*.538) : h*.221;
      this.v={x,y,w,h,r,floor,portrait,eggBase};
      const rand=seed(165734);
      aisle(m,this.v);
      foreground(m,this.v);
      shore(m,this.v,rand,1); shore(m,this.v,rand,-1);
      minerals(m,this.v,rand);
      this.pending=true;
    }
    draw(s,ms) {
      if(!this.v)return;
      // Keep the full-screen layer on a slower cadence than the eye and jaw.
      const elapsed=ms-this.last;
      const strike=s.energy>this.energy+.22 || s.reply>this.reply+.3;
      if(!this.pending && !s.still && elapsed<46 && !strike)return;
      this.energy=s.energy;
      this.reply=s.reply;
      this.pending=false;
      this.last=ms;
      const {c,v}=this;
      const {w,h,x,floor,portrait}=v;
      const t=s.time;
      if(!s.still && this.clock!=null)this.flow+=(t-this.clock)*(.57+.79*s.current);
      this.clock=s.still?null:t;
      const flow=s.still?0:this.flow;
      c.drawImage(this.masonry.canvas,0,0,w,h);
      this.seabed.draw(c,s,w,h,x,floor);
      sunlight(c,v,s);
      shoal(c,v,flow);
      kelp(c,v,flow);
      const bell=min(portrait ? w*.119 : w*.083,h*(portrait ? .061 : .117));
      const bx=w*(portrait ? .832 : .854)+bell*(portrait ? .23:.36)*sin(flow*.66+.62);
      const by=h*(portrait ? .474 : .536)+bell*(.147*cos(flow*.88)-.044*sin(t*2.6-.8));
      this.bell={x:bx,y:by+bell*.35,r:bell*.69};
      c.save();
      c.translate(bx,by); c.scale(bell*.01,bell*.01);
      c.rotate(.17*sin(flow*.66-.72));
      c.globalAlpha=.9;
      this.jelly.draw(c,{...s,dt:min(.12,elapsed*.001)});
      c.restore();
      drift(c,v,s,flow);
    }
  }
  window.VesicleOcean=VesicleOcean;
})();
