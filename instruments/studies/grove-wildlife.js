// Voxel cross sections cut by hand. The wing, head, ears and legs attach at
// their own pivots. A call changes the actual silhouette of each inhabitant.
import {box,light} from './grove-valley.js';
const {sin,cos,PI}=Math;
const palette={
  r:0x993117,o:0xed6121,g:0xff9b24,y:0xffcd47,a:0xffedac,
  k:0x1b101d,w:0xfff4de,b:0x582623,d:0x34202a,l:0x9f6540,
  m:0xafbc34,h:0x809528,e:0x527425,u:0x244621,p:0xee8e77,
  t:0xc78b5a,v:0x8e5037,j:0xd5b28a,i:0x503448
};
function part(rows,x,y) {
  const pixels=[];
  rows.split('/').forEach((s,j)=>[...s].forEach((key,i)=>{
    if(palette[key])pixels.push([i+x,j+y,palette[key]]);
  }));
  return (c,flat)=>{
    if(!flat) {
      c.fillStyle='#573229';
      for(const [i,j] of pixels)c.fillRect(i-.54,j-.54,1.08,1.08);
    }
    for(const [i,j,col] of pixels){
      if(flat)c.fillRect(i-.6,j-.6,1.21,1.21);
      else box(c,i,j,1.34,col,1.34);
    }
  };
}
const tuft=part('...rrrr../..rooggr./.roogggor/roogggkkobbr/roooorrkoogg/rooooookog/..roooggo/...roooo',0,-8);
const bib=part('......rrrrr/....rroooooo/....rrooggggo/...rrooogggggg/..rroojjjjgggo/.rrtjjwwwwwggj/..rtjjwwwwwjj/....tjjwaaaaj/......tjjjjj',-7,-4);
const pinion=part('......vvv/....lvvvrro/...lvrrbbvo/..vrrbwawj/.vrbbwaaj/bbbbdbb/ddd',-9,-3);
const tail=part('......llv/....vrrbv/...lvbbbd/..vvbbbd/.ibbdd/ddd',-13,0);
const legs=part('v..v/r..r/rrbrrb',-.8,4);
const frog=part('....mmh/.mmhhhheemhh/mmmhggghmhhhee/mhglkkhemmhheee/hhlgkgmeehhhheu/ehhllmeeeehmeu/.umehhhheeeeuu/..uulhheuuueu/...jawajhuu/....jjjj',-7,-5);
const thigh=part('...hhhe/.mhheeeu/hheeeeeu/eeheeeu/ueeeeeu/..uuuuu',1,0);
const toes=part('..eh....u/..eu....u/mheehmheeh',-6,4);
const pollen=part('..ygkgyy/.yggkgyyk/ygokkyggkk/ygokkyggkk/.gokkggok/..gboggk',-7,-2);
const beeHead=part('..ggg../.yggkb/gyobbkk/ggobkkk/gobbkkk/.bbbkk/..bbk',1,-3);
const wing=part('.www/wwwwa/wwaaaj/.aaaww/..jaaj/...jaa/....jj',-5,-7);
const foot=part('.b..b..b/.d..bd..bd/d....d...d',-4,3);
const fur=part('....lllll/...ltttttl/..lttttvvtl/.lttvvvltttlt/lltvvvltttjttt/llttvlttjjjjtl/ltttlttjjjjjjl/vvvvvjjjjtttj/lllvtt...ttttl',-8,-2);
const face=part('..ttytt/..ttttt/.tttttll/tttttkklt/tttttkkttk/ltjjttjjjk/.ljjjjjj/..jjjj',0,-6);
const ear=part('.t/ltl/ltl/lpl/lpl/lpl/.ll/.ll',-1,-7);
const cotton=part('.ww/www/wwj',-10,1);
const midge=part('..d..d/...dd/..bbbb/..bkkb/.ggjgbb/.gyyygb/.yawwyb/..ayyg/..yyy',-3,-3);
function joint(c,limb,x,y,a,flat){
  c.save(); c.translate(x,y); c.rotate(a);limb(c,flat);c.restore();
}
function animal(c,index,t,p,flat=false) {
  const pulse=flat?0:p;
  switch(index){
  case 0:
    legs(c,flat);tail(c,flat);bib(c,flat);
    joint(c,pinion,0,-.7,.11*pulse+.04*sin(t*2.19),flat);
    c.save(); c.rotate(-.04*sin(t*1.77)-pulse*.17); tuft(c,flat);
    if(!flat){
      box(c,6.19,-4.96,.55,0xfff1bf);
      box(c,8.94,-3.42+1.2*pulse,2.2,0xfeb726,.76);
    }
    c.restore();
    break;
  case 1:
    frog(c,flat);
    if(!flat){
      box(c,-2.91,-2.18,1.86,0x120915,2.48);box(c,-2.42,-2.9,.56,0xffffda);
      const scale=1+.49*pulse;
      for(let k=0;k<4;k++)box(c,-3.81,k+1.44,scale*(5-Math.abs(1.75-k)),0xf4cf84,1.1);
    }
    joint(c,thigh,0,0,.09*pulse,flat);toes(c,flat);break;
  case 2:
    foot(c,flat);pollen(c,flat);
    joint(c,wing,1.4,-2,.81+.44*sin(43*t),flat);
    beeHead(c,flat);
    joint(c,wing,0,-1.4,.09+.53*sin(43*t+.65),flat);
    if(!flat){
      box(c,5.8,-.7,.61,0xfff9ce);
      for(let k=0;k<2;k++){
        c.fillStyle='#38221c';c.fillRect(4+k*.95,-4.5,.33,2.1);
        box(c,4.2+k*1.6,-4.68-k*.28,.75,0x533025);
      }
    }
    break;
  case 3:
    cotton(c,flat);fur(c,flat);
    joint(c,ear,1.5,-4.8,-.43+.13*sin(t*1.72)+pulse*.33,flat);
    joint(c,ear,3,-5.31,-.12+pulse*.46,flat);
    joint(c,face,0,0,-pulse*.13,flat);
    if(!flat)box(c,5.35,-3.27,.52,0xffdddd);break;
  case 4:
    c.save();c.scale(-1,1);joint(c,wing,-.86,0,-.73+.29*sin(t*29),flat);c.restore();
    joint(c,wing,.86,0,-.73+.29*sin(t*29),flat);
    midge(c,flat);if(!flat)light(c,0,3,8+pulse*3,'#ffdc42ae');break;
  }
}
export function silhouette(c,i,x,y,d) {
  c.save();c.translate(x,y);c.scale(d/23,d/23);
  animal(c,i,0,0,true);c.restore();
}
export function creature(c,i,x,y,d,t,p,drag,night) {
  const k=d/[22,16,14,19,11][i];
  c.save(); c.translate(x,y); c.scale(k,k);
  if(i!==2&&i!==4) {
    c.fillStyle='#26121d65';c.beginPath();
    c.ellipse(-.87,7.27,8.9,1.5,0,0,PI*2);c.fill();
    c.translate(0,-p*(i===3?2.77:i===1?1.24:.5));
  }
  if(drag||p>.01||i===4){
    c.globalAlpha=.49+p*.39; light(c,0,0,17+p*6,i===4?'#ffd140bc':'#ffc655b7');c.globalAlpha=1;
  }
  if(i===2)c.rotate(-.12+.1*sin(t*3.58));
  if(i===4)c.rotate(.4+.19*sin(t*2.2));
  // A displaced silhouette catches the last gold along the edges.
  c.save(); c.translate(.38,-.41);c.fillStyle=night>.65?'#c4d7fa':'#fff2ab';animal(c,i,t,p,true);c.restore();
  animal(c,i,t,p);c.restore();
}
