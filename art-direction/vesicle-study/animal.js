// The profile is specified in thousandths of the capsule. Each vertebra has
// a fixed length, muscle radius and a separate span for the dorsal membrane.
(() => {
  'use strict';
  const {sin,cos,exp,PI,hypot} = Math;
  const tau = 2*PI;
  const clamp = v => Math.max(0,Math.min(1,v));
  const pulse = x => exp(-x*x);
  const rest = [
    [670,353,43,0],[615,369,57,0],[539,401,60,5],[452,432,68,19],
    [367,462,60,73],[303,506,48,118],[265,559,40,122],[253,618,37,98],
    [271,679,33,74],[312,732,32,104],[380,775,25,98],[458,808,19,85],
    [535,821,12,88],[608,810,9,91],[667,771,7,83],[696,714,6,82],
    [699,647,5,85],[671,590,4.5,79],[617,559,4,62],[556,560,3.5,49],
    [503,589,3,58],[476,638,2.5,44],[491,688,2.3,35],[534,721,2,27],
    [583,727,1.8,25],[619,705,1.6,23],[621,669,1.45,21],[594,650,1.4,17],
    [567,660,1.3,14],[562,683,1.2,9],[575,697,1.15,7],[592,695,1.1,5],
    [596,682,1,4],[589,675,.85,3],[582,678,.65,2],[583,684,.4,0]
  ];
  function skeleton() {
    const bones = [];
    let d = 0;
    rest.forEach((b,i) => {
      const a=rest[i-1]||b, f=rest[i+1]||b, g=rest[i+2]||f;
      const n=Math.max(i>20 && i<rest.length-1 ? 5 : 1,Math.ceil(hypot(f[0]-b[0],f[1]-b[1])/11));
      for (let j=0;j<n;j++) {
        const u=j/n;
        const [x,y,w,fin] = b.map((v,k) => v+.5*u*((f[k]-a[k])+u*((2*a[k]-5*v+4*f[k]-g[k])+u*(3*v-a[k]-3*f[k]+g[k]))));
        const last=bones[bones.length-1];
        const length=last ? hypot(x-last.rx,y-last.ry) : 0;
        d+=length;
        bones.push({rx:x,ry:y,w,fin,length,d,x,y});
      }
    });
    return bones;
  }

  function tint(c, x,y,r, rgb, a) {
    if (a<.018) return;
    const g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,'rgba('+rgb+','+a+')');
    g.addColorStop(.34,'rgba('+rgb+','+(a*.41)+')');
    g.addColorStop(1,'rgba('+rgb+',0)');
    c.fillStyle=g;
    c.fillRect(x-r,y-r,2*r,2*r);
  }
  function glimmer(c,x,y,r,angle) {
    c.save();
    c.translate(x,y);
    c.rotate(angle);
    tint(c,0,0,r*7,'255,186,109',.54);
    c.fillStyle='#fff3d382';
    c.beginPath();
    c.ellipse(0,0,r*6,r*.43,0,0,tau);
    c.ellipse(0,0,r*.29,r*3,0,0,tau);
    c.fill();
    bead(c,0,0,r,'#fffde1');
    c.restore();
  }
  function bead(c,x,y,r,col) {
    c.beginPath();
    c.arc(x,y,r,0,tau);
    c.fillStyle=col;
    c.fill();
  }
  function stroke(c,path,col,width) {
    c.strokeStyle=col;
    c.lineWidth=width;
    c.stroke(path);
  }
  function wash(g,...colours) {
    colours.forEach((v,i)=>g.addColorStop(i/(colours.length-1),v));
    return g;
  }
  // Dorsal is positive. The filament and all surface details follow the
  // instantaneous normal, including the final turn of the tail.
  function at(b, u, v=0) {
    const h=b.r*u+b.span*Math.max(0,v)+b.skirt*Math.min(0,v);
    return [b.x+b.nx*h,b.y+b.ny*h];
  }
  function band(c,bones,from,to,col,w) {
    const p=new Path2D();
    bones.forEach((b,i)=>p.lineTo(...from(b,i)));
    if (to) {
      for(let j=bones.length-1;j>=0;j--) p.lineTo(...to(bones[j],j));
      p.closePath();
      c.fillStyle=col;
      c.fill(p);
    } else stroke(c,p,col,w);
  }
  // Light is emitted at the mouth and propagates with distance along the spine.
  function voice(s,d) {
    let light=0;
    for(const wave of s.waves) {
      const x=wave.age-d/(wave.sung?1650:1820);
      light=Math.max(light,wave.power*pulse((x-.055)/(wave.sung ? .112 : .083)));
    }
    return light;
  }
  function pose(bones,s,rootX,rootY,roll) {
    const t=s.time, motion=s.still?0:1;
    let x=rootX,y=rootY,lastX,lastY;
    for (const b of bones) {
      const d=b.d, offset=clamp((d-45)/690);
      const u=offset*offset*(3-2*offset);
      const impulse=motion*voice(s,d);
      const drift=motion*(.45+.8*s.current);
      const ca=cos(roll*(1-u)),sa=sin(roll*(1-u));
      const dx=b.rx-620,dy=b.ry-366;
      const kick=(impulse*12*(.5+u)+s.reply*motion*11*u)*cos(.005*d-1.3);
      const tx=rootX-u*(rootX-620)*.79+dx*ca-dy*sa+drift*u*(19*sin(t*1.91-d*.006)+10*cos(t*1.25+d*.003))+kick;
      const ty=rootY-u*(rootY-366)*.87+dx*sa+dy*ca+drift*u*(18*cos(t*1.82-d*.007)+8*sin(t*1.53-d*.0035))+kick*.69;
      if (b.length) {
        // Derive the tangent from consecutive targets. A link chasing the
        // next absolute point can flip 180 degrees when the coil shortens.
        const follow=.16*b.length/(hypot(lastX-x,lastY-y)+24);
        const vx=tx-lastX+follow*(lastX-x), vy=ty-lastY+follow*(lastY-y);
        const scale=b.length/(hypot(vx,vy)||1);
        x+=vx*scale;
        y+=vy*scale;
      } else { x=tx; y=ty; }
      lastX=tx; lastY=ty;
      b.x=x; b.y=y;
      b.light=impulse;
      b.r=b.w*(1+(.088*(s.breath-.5)+.126*impulse)*(1-u));
      b.span=b.fin*(.85+.12*sin(t*2.35-d*.012)+.07*sin(d*.043+t*1.25)+.1*impulse);
      b.skirt=b.fin*(.45+.29*sin(d*.017+t*1.85))+(1-u)*b.r*.31;
    }
    bones.forEach((b,i)=>{
      const steps=b.w<1.7?1:3;
      const a=bones[Math.max(0,i-steps)], f=bones[Math.min(bones.length-1,i+steps)];
      const l=hypot(f.x-a.x,f.y-a.y)||1;
      b.nx=(a.y-f.y)/l;
      b.ny=(f.x-a.x)/l;
    });
  }
  // Draw two sheets of glass around a thin central caudal ray.
  function silk(c,B,s) {
    const g=wash(c.createLinearGradient(220,340,680,880),
      '#acfbff36','#ccb4e54f','#5796ac47','#b2ebee31','#6993c358','#f7a8834a','#7ee2ed2b');
    const rays=[new Path2D(),new Path2D(),new Path2D()];
    for (const sign of [1,-1]) {
      const edge=(b,v=1)=>at(b,sign*.63,v*sign);
      band(c,B,b=>edge(b),b=>at(b,sign*.24),g);
      band(c,B,b=>edge(b),null,sign>0?'#ebffffad':'#cff9f97a',1.35);
      band(c,B,b=>edge(b,.969),b=>edge(b,.92),'#b9e2fb26');
      band(c,B,b=>edge(b,.56+.28*sin(b.d*.012+s.time*1.5)),null,'#fff0cf50',.93);
      for(let i=0;i<B.length-1;i++){
        const b=B[i], delta=sign>0?b.span:b.skirt;
        if (delta<6) continue;
        const start=B[Math.max(0,i-Math.round(delta*.051))];
        const a=at(start,sign*.3), e=edge(b);
        const h=at(b,sign*.53,sign*.48);
        const p=rays[i%3];
        p.moveTo(...a); p.quadraticCurveTo(...h,...e);
        if(i%4===0) {
          const q=at(b,sign*.65,sign*(.46+.4*cos(s.time*2-b.d*.014)));
          bead(c,...q,1.18,'#ffdfabd6');
        }
      }
    }
    ['#f4fdff73','#fcb48e61','#a0e0ff55'].forEach((col,i)=>stroke(c,rays[i],col,1));
    // Thin-film glints split into amber and blue on the moving outer fold.
    // Slivers of mica catch the light briefly between the long radial rays.
    const foil=wash(c.createLinearGradient(200,555,690,685),
      '#cfbbf852','#98cfff38','#ffc4aa2e','#83f5ff29','#faeac745');
    const fold=b=>.39+.35*cos(b.d*.012-s.time*1.18)+.09*sin(b.d*.027+s.time*.64);
    band(c,B,b=>at(b,.56,fold(b)),b=>at(b,.56,fold(b)+.12),foil);
    band(c,B,b=>at(b,.56,fold(b)),null,'#fff4d584',1);
    for (let i=24;i<B.length;i++) {
      const b=B[i];
      if(b.span<16)continue;
      const glint=pulse(3.7*sin(b.d*.015+s.time*1.16));
      const v=.57+.31*cos(i*4.57);
      const q=at(b,.66,v);
      bead(c,...q,.78+.62*cos(i*2.45),i%3?'#ffbb83a8':'#ddfbffd8');
      if(glint>.22) {
        const p=at(b,.72,fold(b)+.06);
        tint(c,...p,b.span*.43,'117,196,255',glint*.41);
        tint(c,...at(b,.72,fold(b)+.19),b.span*.32,'255,156,76',glint*.44);
        if (i%3===1) glimmer(c,...p,glint*2.32,Math.atan2(-b.nx,b.ny));
      }
    }
  }
  function flesh(c,B,s) {
    const tissue=wash(c.createLinearGradient(277,412,526,796),
      '#b7d9f891','#678bb478','#4b6b8888','#b08aa382','#ffc49b85');
    const layers=[
      [1,-1,tissue],[.93,.73,'#c0e5ff58'],[.76,.48,'#b9c7f450'],
      [.48,.03,'#5b7faf36'],[.15,-.54,'#412e4768'],[-.5,-.82,'#ffab654c'],[-.84,-.98,'#aee8f04a']
    ];
    for(const [a,b,col] of layers)band(c,B,p=>at(p,a),p=>at(p,b),col);
    for(const [n,col,w] of [[1,'#e5f8ffbd',1.55],[-1,'#f6e3ce8c',1.5],[.73,'#aad9f5a2',.9],[-.77,'#ffe7bca2',.84]]) {
      band(c,B,b=>at(b,n),null,col,w);
    }
    // Partial segmented ribs are intentionally staggered. The bright edge
    // sweeps along one side of a rib as the animal twists.
    const ribs=new Path2D(), far=new Path2D(), high=new Path2D();
    for(let i=3;i<B.length-2;i++) {
      const b=B[i], r=b.r;
      if(r<4 || i%2) continue;
      const start=at(b,-.93), end=at(b,.96);
      const d=.61*r;
      ribs.moveTo(...start);
      ribs.quadraticCurveTo(b.x-b.ny*d,b.y+b.nx*d,...end);
      far.moveTo(...start);
      far.quadraticCurveTo(b.x+b.ny*d*.65,b.y-b.nx*d*.65,...end);
      high.moveTo(...end);
      const m=at(b,.45);
      high.quadraticCurveTo(m[0],m[1],m[0]-b.ny*d*.45,m[1]+b.nx*d*.45);
      const light=.5+.5*sin(s.time*1.56-b.d*.046);
      tint(c,...at(b,.69),r*.68,'144,216,255',light*.65);
      tint(c,...at(b,-.68),r*.74,'255,173,102',.22+light*.45);
      bead(c,...at(b,.76),.7+r*light*.032,'#fffdf7da');
      bead(c,...at(b,-.67),.62+r*light*.034,'#ffebc4da');
    }
    stroke(c,far,'#bde8ff52',1.33);
    stroke(c,ribs,'#fff7de85',1.7);
    stroke(c,high,'#ebfeffbc',1.8);
    const vein=b=>at(b,.15+.13*sin(b.d*.014+s.time*.94));
    band(c,B,b=>at(b,.15+.13*sin(b.d*.014+s.time*.94)+Math.min(.23,4/b.r)),
      b=>at(b,.15+.13*sin(b.d*.014+s.time*.94)-Math.min(.23,4/b.r)),'#ff723a53');
    band(c,B,vein,null,'#ffb671ad',2.5);
    band(c,B,vein,null,'#fff7becc',1.23);
    for(let i=1;i<B.length;i++) {
      const b=B[i], [x,y]=vein(b);
      if((i%11===1 || i%11===5 || i%11===8) && b.r>21) {
        const r=b.r*(.061+.121*(.5+.5*cos(i*4.1)));
        const gem=wash(c.createRadialGradient(x-r*.3,y-r*.4,.1,x,y,r),
          '#fff3be','#ff643b','#c21c12','#770d20','#ff8961');
        tint(c,x,y,r*2.35,'255,71,16',.43);
        bead(c,x,y,r,gem);
        bead(c,x-r*.32,y-r*.45,r*.2,'#fffddfb5');
      }
      if(i%7===2 && b.r>10) {
        glimmer(c,...at(b,.61),1.6+1.17*sin(s.time*2.1-i*.48),-.46);
      }
      if (b.light>.025 || i%5===0) {
        const a=.29*b.light*Math.min(1,b.length*.105)+.065*(.5+.5*sin(b.d*.033+s.time*1.5));
        tint(c,x,y,(19+b.r*.38)*(.83+.41*s.bloom),s.pitch>.7?'164,240,255':'255,148,60',a);
        if(b.light>.4 && i%3===1)bead(c,x,y,b.light*(1.6+b.r*.043),'#fffde8');
      }
    }
  }
  function fan(c,x,y,angle,length,width,s,phase) {
    c.save(); c.translate(x,y);
    c.rotate(angle+.063*sin(s.time*2.44+phase)+.125*s.reply*(s.still?0:1));
    const rays=new Path2D(), lights=new Path2D(), sail=new Path2D();
    const n=39, drift=sin(s.time*2.15+phase)*width*.21;
    sail.moveTo(0,0);
    for(let i=0;i<=n;i++) {
      const u=i/n, v=u-.5;
      const h=width*v*(.89+.16*s.breath);
      const tipX=length*(.68+.31*Math.sqrt(1-4*v*v)+.044*sin(16*u+s.time*1.34));
      const tipY=h+drift;
      const cp1=[length*.29,h*.38-14],cp2=[tipX*.78,tipY*.83-10];
      const p=i%4 ? rays:lights;
      p.moveTo(0,0); p.bezierCurveTo(...cp1,...cp2,tipX,tipY);
      if(i%5===2) {
        const q=.38+.33*Math.sin(i*26.8+phase);
        glimmer(c,tipX*q,tipY*q-8,1.04+.84*sin(i*7+s.time*2.5),.1);
      }
      if(i===0)sail.bezierCurveTo(...cp1,...cp2,tipX,tipY);
      else sail.lineTo(tipX,tipY);
      if(i===n)sail.bezierCurveTo(...cp2,...cp1,0,0);
    }
    c.fillStyle=wash(c.createLinearGradient(0,0,length,0),'#9fdfff16','#96b9ef67','#72cab62b','#fabca53f');
    c.fill(sail);
    stroke(c,rays,'#afdfff61',.91); stroke(c,lights,'#ffc79688',1.3);
    stroke(c,sail,'#e1fcffba',1.6);
    tint(c,length*.54,drift*.3,width*.59,'118,195,245',.24);
    c.restore();
  }
  function frond(c,x,y,L,angle,width,k,s) {
    const flex=(s.still?0:.13*(s.breath-.5)+.125*s.reply+.042*sin(s.time*2.65+k));
    c.save(); c.translate(x,y); c.rotate(angle+flex);
    const main=new Path2D(), stems=new Path2D(), villi=new Path2D(), tips=new Path2D();
    const h=u=>u*(1-u)*112+u*width*.45*sin(u*5+s.time*1.9+k);
    main.moveTo(0,0);
    for(let i=1;i<=30;i++){
      const u=i/30, a=L*u, b=h(u);
      main.lineTo(a,b);
      if(i<=4)continue;
      const w=width*sin(PI*u)*(.86+.22*cos(i*2.4));
      const dy=(h(u+.02)-h(u-.02))/(L*.04);
      for (const side of [-1,1]){
        const len=w*(.61+.4*sin(i*.94+side+k)**2);
        const du=len*(1.04+.23*cos(k+u*8+s.time*2)), dv=len*side*.82+du*dy;
        const e=a+du, f=b+dv;
        stems.moveTo(a,b); stems.quadraticCurveTo(a+.65*du,b+.29*dv,e,f);
        if(i%3===0) {
          tips.moveTo(e-.24*du,f-.29*dv);
          tips.lineTo(e,f);
          if (side>0)bead(c,e,f,.87+.45*sin(i*2.5+k),'#fffadcba');
        }
        for(let j=1;j<=3;j++) {
          const q=j*.22;
          const sx=a+du*q*(1.3-.3*q),sy=b+dv*q*(.58+.42*q);
          villi.moveTo(sx,sy); villi.lineTo(sx+len*.13,sy+side*len*.25);
          villi.moveTo(sx,sy); villi.lineTo(sx+len*.25,sy+side*len*.055);
        }
      }
    }
    const pigment=wash(c.createLinearGradient(0,0,L,0),'#982531','#ef4440','#ff644b','#ffaba1');
    stroke(c,main,'#fa372c1e',width*.37);
    stroke(c,stems,'#ff502e33',3.4);
    stroke(c,stems,pigment,1.85);
    stroke(c,villi,'#ffc1a6c4',.97);
    stroke(c,tips,'#ffefd298',1.32);
    stroke(c,main,pigment,5.5);
    stroke(c,main,'#ffdac6ed',1.75);
    glimmer(c,L*.32,h(.32),1.6+.74*sin(k*2.65+s.time*3),.5);
    tint(c,10,0,48,'255,70,20',.6);
    tint(c,L*.51,h(.51),width*1.62,'255,93,48',.3+.35*s.reply);
    bead(c,0,0,10,'#b63439b9'); bead(c,-3,-4,3.3,'#ffdad2ef');
    c.restore();
  }
  // Particles use deterministic trajectories. An attack adds twelve flecks at
  // its point of incidence, and each front expires without a particle pool.
  function plankton(c,s) {
    for(let i=0;i<108;i++) {
      const angle=i*2.4+s.time*(.02+s.current*.045)*(1+i%3*.22);
      const r=.37+.59*(.5+.5*sin(i*31.66+s.time*.36));
      const x=500+405*r*cos(angle),y=507+436*r*sin(angle);
      const a=.41+.25*sin(i*.78+s.time*1.81)+.3*s.energy;
      if(i%6===1)tint(c,x,y,12,'255,174,89',a*.56);
      bead(c,x,y,.86+.59*(i%4),'rgba(255,218,164,'+a+')');
    }
    if (s.still) return;
    for(const {angle,age,power} of s.ripples) {
      const fade=power*exp(-age*2.5);
      for(let i=0;i<12;i++) {
        const a=angle+.08*sin(i*5)+(.22+.8*s.current)*age*cos(i*.62);
        const r=.936-(.1+.18*(i%4))*(1-exp(-age*2.9));
        const x=500+416*r*cos(a), y=507+447*r*sin(a)-61*age*age;
        const rr=(3+i%6)*fade;
        if (rr<.25) continue;
        tint(c,x,y,rr*4,'255,184,83',fade*.67);
        bead(c,x,y,rr,'rgba(226,255,250,'+fade+')');
      }
    }
  }
  class VesicleAnimal {
    constructor(canvas) {
      // Keep the many small paths on a raster surface. Submitting each
      // little frond to a software WebGL device can starve the glass pass.
      this.c=canvas.getContext('2d',{willReadFrequently:true});
      this.head=new window.VesicleHead();
      this.bones=skeleton();
      this.gaze=[0,0];
    }
    resize(px) {
      const {canvas}=this.c;
      if(canvas.width!==px || canvas.height!==px)canvas.width=canvas.height=px;
      this.c.setTransform(px/1000,0,0,px/1000,0,0);
    }
    draw(s) {
      const c=this.c,B=this.bones,t=s.time;
      const fx=s.focusX-.748,fy=s.focusY-.35, d=hypot(fx,fy)+.05;
      const lag=1-exp(-s.dt*13);
      this.gaze[0]+=(fx/d-this.gaze[0])*lag;
      this.gaze[1]+=(fy/d-this.gaze[1])*lag;
      const [lookX,lookY]=s.still?[0,0]:this.gaze;
      const impulse=s.still?0:s.reply;
      const x=619+lookX*22+9*sin(t*1.58)+impulse*10;
      const y=369+lookY*22+10*cos(t*1.48)-impulse*8;
      const roll=lookY*.216+.039*sin(t*2.05)-impulse*.085;
      pose(B,s,x,y,roll);
      c.clearRect(0,0,1000,1000);
      c.save();
      c.lineJoin='round';
      c.lineCap='round';
      c.beginPath();c.ellipse(500,507,428,458,0,0,tau);c.clip();
      plankton(c,s);
      silk(c,B,s);
      let b=B[12];
      fan(c,b.x-6,b.y+14,2.18,148,92,s,1);
      b=B[3];
      fan(c,b.x-22,b.y-35,-2.86,354,162,s,2);
      flesh(c,B,s);
      b=B[19];
      fan(c,b.x+16,b.y+39,2.14,123,93,s,3);
      c.translate(x,y); c.rotate(roll);
      frond(c,15,-47,191,-1.59,36,0,s);
      const mouth=this.head.draw(c,{...s,lookX,lookY});
      frond(c,8,-49,243,-2.06,49,1,s);
      frond(c,-21,-34,292,-2.45,54,2,s);
      frond(c,-18,1,231,-2.86,41,3,s);
      frond(c,-22,5,131,3,30,4,s);
      tint(c,-17,-14,67,'255,133,71',.25+.45*s.reply);
      c.restore();
      return {x:(x+cos(roll)*mouth.x-sin(roll)*mouth.y)/1000,y:(y+sin(roll)*mouth.x+cos(roll)*mouth.y)/1000};
    }
  }
  window.VesicleAnimal=VesicleAnimal;
})();
