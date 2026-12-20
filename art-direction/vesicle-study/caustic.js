// Sunlight on the nave floor. Trace rays from a periodic water surface into
// a tiny irradiance map, then project the map through a perspective camera.
(() => {
  'use strict';
  const tau=2*Math.PI;
  class VesicleCaustic {
    constructor() {
      const film=document.createElement('canvas');
      this.c=film.getContext('2d',{alpha:false,willReadFrequently:true});
      this.light=new Float32Array(128*128);
      this.phase=Array.from({length:13},()=>new Float32Array(256));
      this.row=new Float32Array(128);
      this.time=0;
      this.last=null;
    }
    surface(t) {
      const [a,b,c,d,e,f,g,h,j,k,l,m,n]=this.phase;
      for(let i=0;i<256;i++){
        const u=tau*i/256;
        a[i]=1.94*Math.sin(u+t*.90);
        b[i]=1.91*Math.sin(u-t*.82+1.73);
        c[i]=2.9*Math.sin(u+t*.57+3.4);
        d[i]=1.88*Math.sin(u+t*.75+2.45);
        e[i]=.87*Math.sin(u-t*.91+1.26);
        f[i]=1.1*Math.sin(u+t*1.07+.5);
        g[i]=.62*Math.sin(u-t*1.14+.82);
        h[i]=3.1*Math.sin(u-t*.55+4.22);
        j[i]=1.4*Math.sin(u-t*.7+1.25);
        k[i]=.88*Math.sin(u+t*.77+2.62);
        l[i]=.97*Math.sin(u+t*1.01+2.29);
        m[i]=.52*Math.sin(u+t*1.18+4.62);
        n[i]=.51*Math.sin(u-t*.99+3.64);
      }
      // Each sinusoid deflects the ray parallel to its wave vector.
      // Two interleaved rays per texel. Deposit their energy bilinearly so the folds can slide between texels.
      const L=this.light;
      L.fill(0);
      for(let y=0;y<256;y++) {
        const C=c[(3*y)&255];
        for(let x=y&1;x<256;x+=2){
          const A=a[(4*x+2*y)&255], B=b[(5*y-3*x)&255];
          const D=d[(5*x-y)&255], E=e[(6*x+6*y)&255], F=f[(2*x+7*y)&255];
          const G=g[(5*x-7*y)&255], H=h[(x-2*y)&255];
          const J=j[(2*x+4*y)&255], K=k[(3*x-3*y)&255];
          const M=m[(10*x+3*y)&255], N=n[(2*x-9*y)&255], T=l[(7*x-4*y)&255];
          const u=128+x*.5+A-.6*B+D+E+.286*F+.714*G+.5*H+.5*J+K+T+M+.222*N;
          const v=128+y*.5+A*.5+B+C-.2*D+E+F-G-H+J-K-.571*T+.3*M-N;
          const i=u|0, iy=v|0, p=u-i, q=v-iy;
          const x0=i&127, x1=(i+1)&127, y0=(iy&127)<<7, y1=((iy+1)&127)<<7;
          L[y0+x0]+=(1-p)*(1-q);
          L[y0+x1]+=p*(1-q);
          L[y1+x0]+=(1-p)*q;
          L[y1+x1]+=p*q;
        }
      }
    }
    draw(c,s,w,h,vx,horizon) {
      const depth=h-horizon;
      if(depth<=0 || w<=0)return;
      const W=Math.min(388,Math.ceil(w)), H=Math.min(148,Math.ceil(depth));
      const film=this.c.canvas;
      if(film.width!==W || film.height!==H || !this.image){
        film.width=W;
        film.height=H;
        this.image=this.c.createImageData(W,H);
        this.image.data.fill(255);
      }
      // Accumulate current as speed. A slider change never jumps in phase.
      if(!s.still && this.last!==null) this.time+=(s.time-this.last)*(.42+.77*s.current);
      this.last=s.still?null:s.time;
      const t=s.still?0:this.time;
      if(this.previous!==t) {
        this.surface(t);
        this.previous=t;
      }
      const data=this.image.data, L=this.light, row=this.row;
      const scale=Math.max(w*.41,Math.min(w,h)*.96);
      const red=2.66+s.energy*(3.4-2.7*s.pitch)+3.8*s.reply;
      const green=6.3+1.65*s.energy+1.65*s.reply;
      const blue=7.6+1.85*s.energy+.43*s.reply;
      for(let j=0;j<H;j++) {
        const d=(j+.5)/H, z=1/(.33+.67*d);
        const du=128*w*z/scale/W;
        let u=71-128*vx*z/scale+z*21;
        // Filter the irradiance vertically before drawing a scanline. The
        // kernel grows in the distance as more ripples fit inside one pixel.
        const v=26-128*depth*1.96*z/scale;
        const k=Math.floor(v), q=v-k, y0=(k&127)<<7, y1=((k+1)&127)<<7;
        const blur=Math.min(.3,Math.max(0,(.46-d)*.88));
        const ym=(y0-128)&16383, yp=(y1+128)&16383;
        const m=blur*(1-q), p=blur*q;
        const r=(1-2*blur)*(1-q)+p, b=(1-2*blur)*q+m;
        for(let x=0;x<128;x++) row[x]=m*L[ym+x]+r*L[y0+x]+b*L[y1+x]+p*L[yp+x];
        const fade=d*(1-d)*4;
        let pos=4*j*W;
        for(let i=0;i<W;i++,u+=du,pos+=4) {
          const a=Math.floor(u), p=u-a, x0=a&127,x1=(a+1)&127;
          const l=2*(row[x0]*(1-p)+row[x1]*p);
          const dx=(i/W-vx/w)*1.8;
          const light=Math.max(l-2,0)*fade/((1+dx*dx)*(1+.031*l));
          data[pos]=light*red;
          data[pos+1]=light*green;
          data[pos+2]=light*blue;
        }
      }
      this.c.putImageData(this.image,0,0);
      c.save();
      c.globalCompositeOperation='lighter';
      c.drawImage(film,0,horizon,w,depth);
      c.restore();
    }
  }
  window.VesicleCaustic=VesicleCaustic;
})();
