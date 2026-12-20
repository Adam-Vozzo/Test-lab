// Moon jelly in the middle distance. Local units are hundredths of the
// relaxed bell diameter. The host positions the apex in the water column.
(() => {
  'use strict';
  const {sin,cos,PI,exp}=Math;
  function stroke(c,p,colour,w) {
    c.strokeStyle=colour;
    c.lineWidth=w;
    c.stroke(p);
  }
  function halo(c,x,y,r,colour) {
    const g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,colour);
    g.addColorStop(1,colour.slice(0,7)+'00');
    c.fillStyle=g;
    c.fillRect(x-r,y-r,2*r,2*r);
  }
  function pearl(c,x,y,r,colour) {
    c.fillStyle=colour;
    c.beginPath();
    c.arc(x,y,r,0,2*PI);
    c.fill();
  }
  // Follow the tangent down each strand. Short, fixed links hold their
  // length while a contraction travels out to the tips with a delay.
  function streamers(c,t,current,h,r,flash) {
    const lines=new Path2D();
    for(let k=0;k<16;k++) {
      const a=(k+.38)*PI/8;
      let x=r*cos(a), y=h+sin(a)*6;
      lines.moveTo(x,y);
      const step=(34+38*(.5+.5*cos(k*8.77)))/14;
      for(let j=1;j<=14;j++) {
        const v=j/14;
        const theta=.26*sin(t*1.38-7*v+k)+.21*cos(a)*cos(t*2.6-6*v)
          +current*v*(.52*sin(t*.93-3*v)+.21*sin(t*2.4-10*v+a));
        x+=step*sin(theta);
        y+=step*cos(theta);
        lines.lineTo(x,y);
      }
    }
    const silk=c.createLinearGradient(0,h,0,h+75);
    silk.addColorStop(0,'#cde8ffd6');
    silk.addColorStop(.53,'#98beff80');
    silk.addColorStop(1,'#808fec09');
    stroke(c,lines,silk,.62);
    for(let k=0;k<4;k++) {
      const side=k%2?1:-1, back=k<2;
      const arm=new Path2D(), vein=new Path2D(), edge=[];
      let x=side*(back?5:12), y=h-14;
      const step=[5.4,4.87,4.54,5.08][k];
      for(let j=0;j<=21;j++) {
        const u=j/21, twist=1.34*j-2*t+k*2.6;
        const theta=.28*sin(2*t-8*u+k*4)+current*.44*u*sin(.93*t-2.8*u)
          +side*.18*cos(6*u-t*1.5);
        const w=(2.45+1.62*cos(twist)+1.1*sin(j*2.83+k))*(1-u*u);
        edge.unshift([x-w,y+sin(twist)]);
        edge.push([x+w,y-sin(twist)]);
        vein.lineTo(x+w*.63*sin(twist),y);
        x+=step*sin(theta);
        y+=step*cos(theta);
      }
      for(let j=0;j<edge.length;j++){
        const [u,v]=edge[j], [X,Y]=edge[(j+1)%edge.length];
        arm.quadraticCurveTo(u,v,(u+X)/2,(v+Y)/2);
      }
      const g=c.createLinearGradient(0,h-14,0,y);
      g.addColorStop(0,back?'#a1c8fc56':'#f1f4ffd4');
      g.addColorStop(.49,back?'#928ee892':'#ffb5c39c');
      g.addColorStop(1,'#88bdff0b');
      c.fillStyle=g;
      c.fill(arm);
      stroke(c,arm,g,.91);
      stroke(c,vein,back?'#8bdeff66':'#ffe2cf98',.71);
      if(!back)for(let j=1;j<21;j+=3)
        pearl(c,...edge[22+j],(.92+.42*flash)*(1-j/23),'#fff5ebd9');
    }
  }

  class VesicleMedusa {
    constructor() {
      this.squeeze=0;
      this.organs=new Path2D();
      for(let i=0;i<4;i++) {
        const a=i*PI/2+.48;
        const x=cos(a)*11.8,y=sin(a)*11.8;
        this.organs.moveTo(x+5.72*cos(a-2.21),y+5.72*sin(a-2.21));
        this.organs.arc(x,y,5.72,a-2.21,a+2.21);
      }
    }
    draw(c,s) {
      const t=s.still?0:s.time, flash=Math.max(s.energy,.86*s.reply);
      const beat=((1+sin(t*2.6))*.5)**3;
      const target=Math.min(1,.7*beat+.58*flash);
      this.squeeze+=(target-this.squeeze)*(1-exp(-s.dt*9));
      const pulse=s.still ? .18 : this.squeeze;
      const r=50-9*pulse, h=45+6*pulse;
      const tint=s.pitch<.5?'#ffb2a0':'#96f4ff';
      c.save();
      c.lineJoin=c.lineCap='round';
      halo(c,0,29,74,'#6094ff2e');
      streamers(c,t,s.current,h,r,flash);
      c.beginPath();
      c.ellipse(0,h,r,6,0,0,2*PI);
      c.fillStyle='#8193d756';
      c.fill();
      c.strokeStyle='#bcdfff8d';c.lineWidth=.95;c.stroke();

      // The crown stays round as the skirt narrows during propulsion.
      const rim=new Path2D(), dome=new Path2D(), veins=new Path2D(), striae=new Path2D();
      dome.moveTo(-r,h);
      dome.bezierCurveTo(-r,h*.38,-27,0,0,0);
      dome.bezierCurveTo(27,0,r,h*.38,r,h);
      for(let i=0;i<=48;i++) {
        const a=i*PI/48, x=r*cos(a);
        const y=h+6*sin(a)+1.32*sin(i*PI/4)**2;
        dome.lineTo(x,y);rim.lineTo(x,y);
        if(i%4===0) {
          veins.moveTo(0,1);
          veins.bezierCurveTo(x*.61,9,x*.96,h*.48,x,y);
        } else {
          const z=.62+.12*sin(i*5.28+2*t);
          striae.moveTo(x*(.75+z*.33),y*z);
          striae.quadraticCurveTo(x*.98,y*(.58+.41*z),x,y);
        }
      }
      const lens=c.createRadialGradient(0,39,5,0,40,r);
      for(const [v,col] of [[0,'#5842c039'],[.61,'#8e96ee68'],[.8,'#92d7ff94'],
          [.91,'#9f98fd9c'],[1,'#daecffd8']])lens.addColorStop(v,col);
      c.fillStyle=lens;c.fill(dome);
      stroke(c,dome,'#b2dfffde',1.15);
      stroke(c,veins,'#c8dbff69',.91);
      stroke(c,striae,'#edf1ff55',.45);
      stroke(c,rim,'#9dcfff58',4.4);
      stroke(c,rim,'#f7f8ffd9',1.28);
      c.save();
      c.translate(0,24+2*pulse);
      c.scale(1,.68);
      c.rotate(.11*sin(t*.7));
      halo(c,0,0,27,'#f198c987');
      stroke(c,this.organs,'#ff8fab6b',5);
      stroke(c,this.organs,'#ffcdb9ec',2.1);
      stroke(c,this.organs,'#fffbeaab',.72);
      c.restore();
      halo(c,-12+3*sin(t*.85),7,14,'#fff5e6ba');
      halo(c,0,h-8,32,tint+Math.round(65+73*flash).toString(16));
      for(let k=0;k<9;k++) {
        const a=.25+k*.75+t*.29;
        pearl(c,19*cos(a),21+15*sin(a),.36+.29*cos(k*5.6),'#e1f8ffcc');
      }
      c.beginPath();
      c.moveTo(-29,14);c.quadraticCurveTo(-20,6,-5,4);
      c.moveTo(24,10);c.quadraticCurveTo(30,13,34,20);
      c.strokeStyle='#e4faffb1';c.lineWidth=.96;c.stroke();
      for(let j=0;j<=12;j++) {
        const a=j*PI/12, x=r*cos(a), y=h+6*sin(a);
        const hot=.45+.3*sin(4*a+t*2.1)+.62*flash;
        if(hot>.5)halo(c,x,y,7*hot,tint+'87');
        pearl(c,x,y,.63+hot,'#f9fdff');
      }
      c.restore();
    }
  }
  window.VesicleMedusa=VesicleMedusa;
})();
