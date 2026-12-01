// Glyph field for the Roses control organs.
//
// Organs are painted as shaded forms into a buffer with one pixel per character
// cell, then read back as bitmap characters: dense glyphs for bright mass,
// direction-following strokes ( - / | \ ) for filaments and outlines, and a soft
// bloom of the same buffer behind the sharp characters. This is the same
// language as the rose itself, so the console and the flower are one drawing.
import {GLYPH_ROWS} from './roses-renderer.js';

const ink=rows=>rows.reduce((sum,row)=>sum+row.toString(2).replace(/0/g,'').length,0);
const RAMP=Object.keys(GLYPH_ROWS).sort((a,b)=>ink(GLYPH_ROWS[a])-ink(GLYPH_ROWS[b]));
const STROKES=['-','/','|','\\'].map(char=>RAMP.indexOf(char));
const hash=(x,y,n)=>{let h=(x*374761393+y*668265263+n*2147483647)|0;h=(h^(h>>>13))*1274126177|0;return (h^(h>>>16))>>>0;};

export function createGlyphField({cellW=6,cellH=9}={}){
 const low=document.createElement('canvas'),lc=low.getContext('2d',{willReadFrequently:true});
 const tint=document.createElement('canvas'),tc=tint.getContext('2d');
 const mask=document.createElement('canvas'),mc=mask.getContext('2d');
 const atlas=document.createElement('canvas');
 let cols=0,rows=0,scale=0,intensity=new Float32Array(0),tintImage=null;
 function buildAtlas(s){
  atlas.width=RAMP.length*5*s;atlas.height=7*s;const a=atlas.getContext('2d');a.fillStyle='#fff';
  RAMP.forEach((char,index)=>GLYPH_ROWS[char].forEach((row,y)=>{for(let x=0;x<5;x++)if(row&(16>>x))a.fillRect((index*5+x)*s,y*s,s,s);}));
 }
 return {
  cellW,cellH,
  /** Size the field and return a context that draws in CSS pixels. */
  begin(width,height,pixelScale){
   const c=Math.max(1,Math.ceil(width/cellW)),r=Math.max(1,Math.ceil(height/cellH));
   if(c!==cols||r!==rows||pixelScale!==scale){
    cols=c;rows=r;low.width=tint.width=c;low.height=tint.height=r;mask.width=c*cellW*pixelScale;mask.height=r*cellH*pixelScale;
    intensity=new Float32Array(c*r);tintImage=tc.createImageData(c,r);if(pixelScale!==scale){scale=pixelScale;buildAtlas(scale);}
   }
   lc.setTransform(1,0,0,1,0,0);lc.clearRect(0,0,cols,rows);lc.setTransform(1/cellW,0,0,1/cellH,0,0);lc.lineCap='round';lc.lineJoin='round';
   return lc;
  },
  /** Convert the painted buffer to characters and draw them, with bloom, onto `target`. */
  render(target,time,{bloom=.5,shimmer=true}={}){
   const source=lc.getImageData(0,0,cols,rows).data,out=tintImage.data,tick=Math.floor(time*5);
   for(let i=0,p=0;i<intensity.length;i++,p+=4)intensity[i]=source[p+3]/255*Math.max(source[p],source[p+1],source[p+2])/255;
   mc.setTransform(1,0,0,1,0,0);mc.globalCompositeOperation='source-over';mc.clearRect(0,0,mask.width,mask.height);
   const at=(x,y)=>x<0||y<0||x>=cols||y>=rows?0:intensity[y*cols+x],gw=5*scale,gh=7*scale,ox=Math.floor((cellW-5)*scale/2),oy=Math.floor((cellH-7)*scale/2);
   for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
    const i=y*cols+x,value=intensity[i],p=i*4;
    if(value<.045){out[p+3]=0;continue;}
    // Ridge test: a filament is bright along one axis and falls away across the other.
    const xx=at(x+1,y)+at(x-1,y)-2*value,yy=at(x,y+1)+at(x,y-1)-2*value,xy=(at(x+1,y+1)+at(x-1,y-1)-at(x+1,y-1)-at(x-1,y+1))/4;
    const spread=Math.sqrt((xx-yy)*(xx-yy)/4+xy*xy),curve=Math.abs((xx+yy)/2)+spread;
    let glyph;
    if(spread>value*.22&&curve>value*.5&&value<.9){
     // Direction of least curvature, corrected for the non-square cell.
     const across=.5*Math.atan2(2*xy,xx-yy)+((xx+yy)/2>0?Math.PI/2:0),lx=-Math.sin(across)*cellW,ly=Math.cos(across)*cellH;
     glyph=STROKES[((Math.round(Math.atan2(-ly,lx)/(Math.PI/4))%4)+4)%4];
    }else{
     glyph=Math.min(RAMP.length-1,Math.floor(Math.pow(value,.72)*RAMP.length));
     if(shimmer&&hash(x,y,tick)%9===0)glyph=Math.max(0,Math.min(RAMP.length-1,glyph+(hash(y,x,tick)%3)-1));
    }
    mc.drawImage(atlas,glyph*gw,0,gw,gh,x*cellW*scale+ox,y*cellH*scale+oy,gw,gh);
    // Characters keep their hue in the shadows and burn toward white in the highlights.
    const peak=Math.max(source[p],source[p+1],source[p+2],1),gain=(.42+.58*value)*255/peak,white=value*value*value*.8;
    out[p]=source[p]*gain*(1-white)+255*white;out[p+1]=source[p+1]*gain*(1-white)+255*white;out[p+2]=source[p+2]*gain*(1-white)+255*white;out[p+3]=255;
   }
   tc.putImageData(tintImage,0,0);
   mc.globalCompositeOperation='source-in';mc.imageSmoothingEnabled=false;mc.drawImage(tint,0,0,cols,rows,0,0,mask.width,mask.height);
   target.save();target.setTransform(1,0,0,1,0,0);
   if(bloom>0){target.imageSmoothingEnabled=true;target.imageSmoothingQuality='high';target.globalCompositeOperation='lighter';target.globalAlpha=bloom;target.drawImage(low,0,0,cols,rows,0,0,mask.width,mask.height);target.globalAlpha=bloom*.5;target.drawImage(low,0,0,cols,rows,-cellW*scale,-cellH*scale,mask.width+cellW*scale*2,mask.height+cellH*scale*2);}
   target.globalAlpha=1;target.globalCompositeOperation='source-over';target.imageSmoothingEnabled=false;target.drawImage(mask,0,0);target.restore();
  }
 };
}
