import {clamp, seeded, TAU} from '../kit.js';

// Each cutting has a bud, a drop seat, a hinge, a free edge and a back.
// The order here is the order of occlusion, from the far side of the cup.
const cuts = [
  [2,387,31,370,292,'M208 176 C214 105 239 67 272 39 C304 3 315 60 353 29 Q394 -11 459 28 C512 39 516 107 548 141','Q426 255 370 315 Q238 230 208 176',30],
  [4,640,95,519,358,'M471 177 C506 109 546 43 587 78 C613 99 655 37 694 86 C712 123 758 125 752 194 Q750 217 723 228','Q662 225 652 353 Q435 400 471 177',31],
  [0,202,124,327,336,'M114 297 C91 269 123 233 116 183 C113 130 151 148 171 108 Q195 69 236 126 Q261 148 297 160','Q378 227 342 360 Q197 391 114 297',26],
  [3,448,70,514,308,'M322 190 C345 160 335 72 388 63 Q411 62 442 72 C486 81 467 99 511 111 C556 123 607 112 599 165','Q585 275 501 335 Q434 227 322 190',20],
  [1,90,239,259,458,'M31 383 C30 355 -11 313 35 262 C65 227 53 197 102 216 C138 231 169 308 203 295','Q258 315 281 482 Q102 475 31 383',28],
  [4,708,213,507,412,'M564 359 C585 252 593 232 654 219 C698 207 693 156 744 197 Q723 194 701 248 C685 294 760 305 735 369','C681 519 506 469 445 468 Q540 422 564 359',23],
  [0,247,165,333,371,'M139 313 C172 268 142 192 214 170 C254 157 253 113 320 145 Q377 170 421 215','Q375 301 357 395 Q249 435 139 313',30],
  [3,512,135,433,323,'M307 233 C324 176 376 156 404 147 C457 133 456 86 510 129 Q548 157 579 170 C603 186 564 226 578 256','Q505 342 410 339 Q377 256 307 233',23],
  [1,276,213,351,357,'M214 276 C206 215 287 228 299 189 Q311 149 356 161 C416 170 407 201 462 219','Q411 295 383 377 Q236 370 214 276',23],
  [4,478,201,427,297,'M338 284 C347 222 376 222 426 197 C463 176 480 191 511 213 Q524 227 521 255','Q469 356 384 338 Q349 310 338 284',18],
  [2,393,224,434,292,'M319 292 C315 245 342 213 382 212 C412 212 433 247 450 260','Q436 328 369 321 Q348 316 319 292',16],
  [0,407,254,398,310,'M356 279 Q360 244 395 241 C417 238 446 256 432 276 C417 299 394 285 403 269','Q384 278 412 299 Q359 318 356 279',10],
  [1,409,306,389,259,'M330 273 Q369 306 410 291 Q452 274 439 223 C476 245 473 301 421 323','Q367 344 330 273',15],
  [4,493,287,357,333,'M379 347 C451 326 493 299 484 252 Q471 212 435 201 C528 203 556 290 493 338','C447 368 394 364 379 347',18],
  [3,317,325,452,397,'M248 230 C299 240 277 314 361 332 C413 345 408 387 485 370','Q417 422 322 390 Q232 331 248 230',19],
  [2,531,344,388,398,'M363 401 C425 346 482 395 522 320 C560 246 539 194 585 175 Q561 213 579 264 C611 378 475 445 412 447','Q368 448 363 401',24],
  [0,176,314,309,459,'M65 421 C92 346 129 379 157 303 C173 259 185 255 213 308 C261 404 362 358 403 457','Q332 520 261 490 Q125 516 65 421',29],
  [1,138,409,256,524,'M2 495 C45 399 81 451 117 399 Q139 369 174 407 C236 466 273 404 342 480 C376 528 400 530 450 532','Q351 596 225 552 C138 534 65 432 2 495',32],
  [3,341,436,450,564,'M153 423 C224 423 249 482 306 429 C367 379 390 451 439 421 C484 391 507 461 514 502','C493 550 453 578 364 575 C273 578 288 495 153 423',27],
  [4,735,287,531,504,'M513 464 C614 433 631 284 683 291 Q724 199 769 289 C797 349 752 358 750 403 C741 457 695 451 670 493','C621 540 524 564 463 532 Q471 504 513 464',35],
  [0,384,519,546,467,'M233 568 C297 570 313 471 389 493 C471 521 485 418 591 398 C552 502 563 522 510 563','C441 644 388 608 326 643 Q271 662 233 568',36],
  [2,558,431,493,530,'M396 545 C358 443 459 419 526 389 C591 360 589 290 653 281 C710 272 720 310 726 342 Q696 303 651 363 C594 465 591 528 522 519','Q464 504 452 572 Q419 612 396 545',49],
];

export const cream = '#fff0d1', water = '#4bf3ff';
const path = d => new Path2D(d);
function sheet(width,height) {
  const cv=document.createElement('canvas');
  cv.width=Math.ceil(width); cv.height=Math.ceil(height);
  return cv;
}
export function stroke(c,d,ink,width,dashes=[]) {
  c.strokeStyle=ink; c.lineWidth=width; c.setLineDash(dashes);
  c.stroke(typeof d==='string'?path(d):d);
  c.setLineDash([]);
}

// Pixel punches, deliberately open on the right. Adjacent letters change
// together along a current so the grain describes the turn of the petal.
const face=[
  '00001e11101010', '00171010101010', '000e111010100c', '0e11101010110e',
  '06080810080806', '02040808101000', '06080810080806', '00040400000400',
  '000e1110101008', '00000e10040408', '000e1110100804', '0e11110e101010',
];
function screen(size,grain,seed) {
  const dx=Math.max(4,Math.round(size*grain)),dy=Math.round(dx*1.34);
  const tile=sheet(dx*48,dy*48),ctx=tile.getContext('2d'),random=seeded(seed);
  ctx.fillStyle='#fff';
  for(let j=0;j<48;j++)for(let i=0;i<48;i++){
    const bend=3*Math.cos(.39*i+.13*j)+2*Math.sin(.21*i-.24*j);
    const glyph=face[Math.floor(6+bend+random()*1.85)%face.length];
    for(let a=0;a<7;a++){
      const bits=parseInt(glyph.slice(2*a,2*a+2),16);
      for(let b=0;b<5;b++)if(bits&(16>>b)){
        const x=Math.round((.5+b)*dx/6),y=Math.round((1+a)*dy/9);
        ctx.fillRect(i*dx+x,j*dy+y,Math.max(1,dx*.256),Math.max(1,dy*.184));
      }
    }
  }
  const mask=ctx.createPattern(tile,'repeat');
  mask.setTransform(new DOMMatrix().scale(1/size));
  return mask;
}
function tint(colour,to,f) {
  const n=parseInt(colour.slice(1),16),m=parseInt(to.slice(1),16);
  return 'rgb('+[16,8,0].map(i=>Math.round(((n>>i)&255)*(1-f)+((m>>i)&255)*f)).join(',')+')';
}
function gradient(c,x,y,u,v,stops) {
  const ink=c.createLinearGradient(x,y,u,v);
  for(const [at,col] of stops)ink.addColorStop(at,col);
  return ink;
}
function maskInk(c,mask,rect) {
  c.globalCompositeOperation='destination-in'; c.fillStyle=mask; c.fillRect(...rect);
  c.globalCompositeOperation='source-over';
}

function cutting([bud,x,y,hx,hy,edge,back,width],k,scale,mask,pink) {
  const points=(edge+' '+back).match(/\d+/g).map(Number);
  const xs=points.filter((_,i)=>!(i%2)),ys=points.filter((_,i)=>i%2);
  const l=Math.min(...xs)-12,t=Math.min(...ys)-12;
  const w=Math.ceil((Math.max(...xs)+12-l)*scale),h=Math.ceil((Math.max(...ys)+12-t)*scale);
  const rect=[l,t,w/scale,h/scale],shape=path(edge+' '+back+' Z'),lip=path(edge);
  const petal=sheet(w,h),wet=sheet(w,h);
  const top=tint(pink,'#fff0f6',.4),mid=tint(pink,'#ff0022',.53),dark=tint(pink,'#030009',.85);
  for(const plate of [petal,wet]){
    const c=plate.getContext('2d');
    c.scale(scale,scale); c.translate(-l,-t);
    c.save(); c.clip(shape);
    if(plate===petal){
      c.fillStyle=gradient(c,hx,hy,x,y,[[0,dark],[.43,tint(pink,'#670013',.38)],[.77,mid],[1,pink]]);
      c.fillRect(...rect);
      stroke(c,lip,dark,width*2.85);
      stroke(c,lip,tint(pink,'#570012',.28),width*2.45);
      stroke(c,lip,pink,width*1.8);
      stroke(c,lip,k%3?top:pink,width*.8);
      stroke(c,lip,'#ffb1da',3.5);
      stroke(c,shape,'#13000f',3);
    }else if(k===21){
      const curl=path(edge+' C620 386 626 495 520 439 C488 422 454 449 430 457 Q389 488 396 545');
      c.fillStyle=gradient(c,565,360,608,451,[[0,'#ffd5f1'],[.52,'#fffaff'],[1,'#eaa4fc']]);
      c.fill(curl);stroke(c,lip,'#ffedfb',10);
    }else{
      stroke(c,lip,'#fa76ce',width*1.87);
      stroke(c,lip,'#fff9ff',width*1.56);
      stroke(c,lip,'#fffbee',width*.67);
    }
    c.restore(); maskInk(c,mask,rect);
    if(plate===wet){
      c.globalCompositeOperation='lighter';
      c.drawImage(plate,...rect);
    }else{
      c.globalCompositeOperation='destination-over';
      c.fillStyle='#080003'; c.fill(shape);
    }
  }
  return {bud,x,y,hx,hy,shape,lip,petal,wet,rect};
}

function leaf(c,x,y,a,len,green) {
  c.save();c.translate(x,y);c.rotate(a);c.scale(len/200,len/200);
  const outline=path('M0 0 Q27 -65 104 -51 Q145 -44 203 17 C148 10 98 101 0 0');
  c.clip(outline);
  c.fillStyle=gradient(c,60,-52,89,48,[[0,green],[.44,'#365e04'],[.5,'#b9ec12'],[1,'#476f13']]); c.fill(outline);
  for(let i=0;i<20;i++){
    const s=i*10;
    stroke(c,`M${s+1} -1 q8 -26 55 -65 M${s+1} 0 q12 32 51 60`,'#101800',5);
    stroke(c,`M${s} -1 q8 -26 50 -65 M${s} 0 q12 32 50 60`,i%2?green:'#85d500',2.7);
  }
  stroke(c,'M0 0 Q76 -15 200 17','#d8f63d',6); stroke(c,outline,green,7,[3,3]);
  c.restore();
}
function violet(c,x,y,r,a) {
  c.save(); c.translate(x,y); c.rotate(a); c.scale(r/100,r/100);
  for(let i=0;i<5;i++){
    c.rotate(TAU/5);
    const p=path('M-4 0 C-54 -40 -59 -99 -26 -95 Q-11 -108 6 -94 C34 -122 61 -73 32 -46 Q12 -4 -4 0');
    c.fillStyle=gradient(c,0,0,0,-100,[[0,'#410334'],[.68,'#ba23ac'],[1,'#f68dff']]);
    c.fill(p); stroke(c,p,'#fb7cff',3);
    for(let j=-1;j<2;j++)stroke(c,`M0 0 Q${j*14} -27 ${j*25} -63`,'#63006a',3);
  }
  c.restore();
}
export function budShape(c,x,y,r,pink,green,active=false) {
  c.save(); c.translate(x,y);c.scale(r/48,r/48);
  if(!active){
    stroke(c,'M0 99 L-1 51 Q-34 57 -57 31 M1 57 Q43 52 56 27 M-2 54 Q-28 66 -33 81 M0 57 Q20 59 29 77',green,6);
    stroke(c,'M-5 98 L-5 54 M3 99 L3 56 M-1 60 Q-3 43 -42 34 M2 58 Q8 44 47 32','#abdf11',3);
  }
  const body=path('M-3 56 C-65 50 -49 -17 -32 -23 Q-32 -52 -6 -54 C31 -93 26 -33 39 -19 Q70 41 -3 56');
  c.fillStyle=gradient(c,0,55,22,-50,[[0,active?'#9d8797':'#860326'],[.48,pink],[1,active?cream:tint(pink,'#ffd3e8',.31)]]);
  c.fill(body);stroke(c,body,pink,3);
  const folds='M-32 39 Q-42 -26 23 -42 C27 -13 -19 -25 -14 -50 M-7 47 C-18 -5 14 -5 30 -27 M24 -18 Q39 12 18 46 M-33 -12 Q-22 -35 -4 -42';
  stroke(c,folds,active?'#4c3043':'#5b001b',7);
  c.translate(-4,-3);stroke(c,folds,active?'#fffdfa':'#fa64b5',3);
  c.restore();
}

function herbarium(c,green,pink) {
  const trunk='M299 870 C377 745 421 747 368 602 C349 540 269 615 152 560 Q80 532 16 520 M382 772 Q424 715 530 698 C682 652 628 513 557 514 M379 809 Q380 745 204 680 M286 558 C237 482 -64 400 -78 289 C-119 78 87 170 162 34';
  stroke(c,trunk,'#687507',20);stroke(c,trunk,green,9);stroke(c,trunk,'#385200',4);
  stroke(c,'M-80 247 Q-115 193 -180 257 M-10 350 Q-49 424 -6 459 Q42 549 145 568 M497 712 Q577 744 666 643 M334 814 Q354 744 485 775 M321 857 C302 692 181 672 40 696',green,6);
  for(const [x,y,a] of [[-79,236,3.15],[163,691,2.62],[543,713,.6],[623,646,.72],[367,796,-.4],[37,134,2.9]]){
    leaf(c,x,y,a,x===163?293:x===623?190:91,green);
  }
  for(const [x,y,a] of [[-72,300,2.7],[-76,257,-.82],[-72,172,-2.4],[-22,141,-1.22],[37,131,1.14],[97,94,-2.03],[333,768,3.8],[393,802,-.4],[637,579,-.7],[550,716,1.1]]){
    c.save(); c.translate(x,y); c.rotate(a);c.fillStyle=pink;
    c.fill(path('M0 -7 Q10 -3 44 1 Q16 1 0 9')); c.restore();
  }
  for(const [x,y,r,a] of [[146,39,23,.8],[684,563,47,.8],[309,702,31,-.18]]){
    c.save();c.translate(x,y);c.rotate(a);budShape(c,0,0,r,x===684?'#d243e4':pink,green);c.restore();
  }
  violet(c,195,684,86,-.21); violet(c,515,678,105,.29);
}

export function makePrint(g,v,dpr) {
  const scale=clamp(g.s*dpr,.49,1.55),pink=v.petalColour,green=v.leafColour;
  const mask=screen(scale,7.2*v.typeSize,8);
  const parts=cuts.map((cut,k)=>cutting(cut,k,scale,mask,pink));
  const rect=[-200,0,1030,842],stem=sheet(rect[2]*scale,rect[3]*scale),c=stem.getContext('2d');
  c.scale(scale,scale);c.translate(200,0);
  herbarium(c,green,pink);
  maskInk(c,screen(scale,5.6*v.typeSize,131),rect);
  c.globalCompositeOperation='lighter';c.drawImage(stem,...rect);
  c.globalCompositeOperation='source-over';
  const random=seeded(87);
  for(const [x,y] of [[195,684],[515,678]])for(let i=0;i<27;i++){
    const r=random()*33,a=random()*TAU,u=x+Math.cos(a)*r,z=y+Math.sin(a)*r;
    stroke(c,`M${x} ${y} L${u} ${z}`,'#ffab73',1.8,[1,3]);
    c.fillStyle=i%3?cream:'#ffa764'; c.fillRect(u,z,3.4,4);
  }
  const buds=[false,true].map(active=>{
    const layer=sheet(124*scale,180*scale),b=layer.getContext('2d');
    b.scale(scale,scale);b.translate(62,78);
    budShape(b,0,0,48,active?cream:pink,green,active);
    maskInk(b,screen(scale,6*v.typeSize,33),[-62,-78,124,180]);
    b.globalCompositeOperation='lighter';b.drawImage(layer,-62,-78,124,180);
    return layer;
  });
  return {parts,stem,rect,buds};
}
