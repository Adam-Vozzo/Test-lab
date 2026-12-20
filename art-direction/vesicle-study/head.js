// Local anatomy for the larva. The hinge, orbit and cornea are independent
// of the caller's body pose. Finer details are drawn once at double density.
(() => {
  'use strict';
  const tau = Math.PI * 2, {sin, cos} = Math;
  const stops = (g, colors) => {
    colors.forEach(([at, color]) => g.addColorStop(at, color));
    return g;
  };
  const linear = (c, x, y, X, Y, ...colors) => stops(c.createLinearGradient(x, y, X, Y), colors);
  const radial = (c, x, y, r, ...colors) => stops(c.createRadialGradient(x, y, 0, x, y, r), colors);
  function dot(c, x, y, r, color, h = r, angle = 0) {
    c.beginPath();
    c.ellipse(x, y, r, h, angle, 0, tau);
    c.fillStyle = color;
    c.fill();
  }
  function glow(c, x, y, r, color, h = r, angle = 0) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.scale(1, h / r);
    dot(c, 0, 0, r, radial(c, 0, 0, r, [0,color], [1,color.slice(0,7)+'00']));
    c.restore();
  }
  function trace(c, d, color, width) {
    const p = typeof d === 'string' ? new Path2D(d) : d;
    if (width) {
      c.lineWidth = width;
      c.strokeStyle = color;
      c.stroke(p);
    } else {
      c.fillStyle = color;
      c.fill(p);
    }
  }
  function pearl(c, x, y, size, color, angle) {
    glow(c,x,y,size * 6,color);
    glow(c,x,y,size * 10,'#fff6f7ba',size * .62,angle);
    glow(c,x,y,size * 5,'#ffe8d897',size * .36,angle + 1.55);
    dot(c,x,y,size,'#fffbe7',size * .76,angle);
  }
  function plate(x, y, w, h, draw) {
    const image = document.createElement('canvas');
    image.width = w * 2;
    image.height = h * 2;
    const c = image.getContext('2d',{willReadFrequently:true});
    c.setTransform(2, 0, 0, 2, -2*x, -2*y);
    c.lineCap = c.lineJoin = 'round';
    draw(c);
    return ctx => ctx.drawImage(image, x, y, w, h);
  }
  function fade(c) {
    c.globalCompositeOperation = 'destination-in';
    c.fillStyle = linear(c,-37,3,28,-20,[0,'#ffffff00'],[.36,'#ffffff77'],[1,'#ffffff']);
    c.fillRect(-60,-110,300,222);
  }

  function mandible(c) {
    const bone = new Path2D('M-35 19 Q51 10 130 28 C165 38 182 21 195 32 Q201 36 194 39 C188 41 187 46 177 46 C148 49 122 63 83 63 C46 65 17 49 -32 70Z');
    trace(c,bone,linear(c,0,26,5,65,[0,'#b0728da3'],[.29,'#875573aa'],[.5,'#d4aec5bc'],
      [.72,'#7080a3bd'],[.9,'#fcd1afba'],[1,'#ffe6dcee']));
    c.save();
    c.clip(bone);
    trace(c,'M36 26 C61 73 141 50 194 38 C148 58 74 81 36 26','#f6d6bc88');
    trace(c,'M57 36 Q83 75 186 43 Q96 61 57 36','#ffeffabb');
    trace(c,'M169 39 C174 29 189 30 197 36 Q179 31 169 39','#fff6f3db');
    trace(c,'M93 37 Q142 49 170 36 C176 29 192 29 197 36','#ffe1c9ca',1.3);
    trace(c,'M82 43 Q146 42 187 46','#ffe2bb9e',1.2);
    glow(c,177,42,33,'#ffad817e',6,-.1);
    pearl(c,86,59,2.4,'#fff4cacb',.1);
    pearl(c,186,41,1.1,'#fff1cdc0',-.55);
    c.restore();
    trace(c,bone,'#ffebdfba',.94);
    c.globalCompositeOperation = 'destination-in';
    c.fillStyle = linear(c,-28,0,58,0,[0,'#ffffff00'],[.5,'#ffffff55'],[1,'#ffffff']);
    c.fillRect(-42,12,252,64);
  }

  function cranium(c, random) {
    const skull = new Path2D('M-49 -42 C-27 -89 -3 -98 47 -86 C87 -77 134 -82 164 -54 Q191 -29 201 10 C206 23 197 23 182 25 Q172 26 168 32 Q156 38 128 40 C82 42 74 47 47 43 Q2 70 -49 65Z');
    c.save();
    c.clip(skull);
    trace(c,skull,linear(c,19,-90,-4,61,[0,'#afd6ffdc'],[.075,'#fff5e7bb'],[.18,'#91a8dcc5'],
      [.36,'#855c8ea1'],[.64,'#895c7d6a'],[.84,'#edba8985'],[.96,'#7f95b8a9'],[1,'#ffdfbfca']));
    glow(c,107,-9,108,'#5567a4b2');
    glow(c,32,-39,48,'#ff676b8c');
    glow(c,37,31,55,'#ffac6f9b',32,.27);
    glow(c,189,-1,35,'#fcfaffbd',72,-.33);
    // Filigree in the two arches behind the orbit.
    for (const d of [
      'M-20 -66 C16 -50 26 -90 56 -71 C72 -58 54 -33 79 -21 C56 -45 30 -20 9 -35Z',
      'M-12 -9 C29 -25 50 -43 64 -34 C79 -5 53 23 7 21 C19 6 2 -2 -12 -9Z',
      'M32 -64 C81 -91 77 -28 73 -16 C67 30 103 33 127 38 Q55 57 34 -12Z',
      'M-16 -25 C17 -30 32 -6 31 12 C26 28 8 39 -40 50Z']) {
      trace(c,d,linear(c,22,-62,64,28,[0,'#dee5ff62'],[.51,'#a184c124'],[1,'#ffdaac6b']));
      trace(c,d,'#ffedda8f',.8);
    }
    for (let i=0;i<18;i++) {
      const x = 8 + random()*51, y = -10 - random()*32;
      trace(c,`M${x} ${y} q${random()*16-8} -27 ${random()*46-25} -43 t${random()*48-20} -29`,i%3?'#ffb8b167':'#ef424b9f',random()*.85+.34);
      trace(c,`M${x} ${y} q${random()*22-5} 43 ${random()*56} 58`,'#ffe1eb48',random()+.26);
    }
    for (const [x,y,r] of [[42,-39,15],[51,-14,11],[63,-64,5],[24,-64,7],[14,-46,4]]) {
      glow(c,x,y,r*1.7,'#ff433eaf');
      dot(c,x,y,r,radial(c,x+r*.23,y-r*.1,r*1.21,[0,'#8f111fba'],[.5,'#cb2326c3'],[.79,'#f66252b9'],[1,'#faad9984']),r*.93,-.2);
      trace(c,`M${x-r} ${y} a${r} ${r} 0 0 1 ${r*1.9} -3`,'#fff1e9a4',.88);
      glow(c,x-r*.34,y-r*.6,r*.65,'#ffb4e6d7',r*.23,-.56);
      dot(c,x-r*.36,y-r*.6,r*.12,'#fff8fc');
    }
    // Lens rim, orbital shadow and delicate rostral cartilage.
    dot(c,132,-15,66,radial(c,132,-15,66,[0,'#05111e'],[.68,'#142031'],[.74,'#3c313f'],[.8,'#a0878fba'],[.87,'#ffe0c18f'],[1,'#849cd500']));
    trace(c,'M32 -76 C112 -80 130 -66 156 -57 C189 -42 205 4 201 19 Q195 9 186 -15 C166 -64 128 -64 80 -69Z','#ffffea5c');
    trace(c,'M42 -85 C99 -68 133 -84 169 -45 Q135 -69 97 -67Z','#86c9ed70');
    glow(c,70,-73,47,'#fff2ccad',5,.1);
    glow(c,99,-69,36,'#c4f1ffe5',2.1,.045);
    glow(c,61,-72,12,'#f5b3ff8a',7,-.28);
    glow(c,104,-64,20,'#ffb764a8',5,-.24);
    glow(c,30,-17,25,'#ffc4f4a8',2.5,-.75);
    glow(c,145,35,23,'#f9c27c9e',2,-.14);
    for (let i=0;i<65;i++) {
      const x = random()*130, y = -83 + x*.13 + random()*10;
      dot(c,x,y,random()*1.9+.3,i%3?'#ffe7be9d':'#ace8ff99',random()*.9+.35,-.25);
    }
    trace(c,'M56 -50 C92 -61 107 -67 129 -68 Q78 -58 82 -16 Q76 -45 56 -50','#e9c1a659');
    trace(c,'M47 -1 C69 49 107 28 130 40 Q57 52 47 -1','#fff1de81');
    trace(c,'M163 34 Q190 -14 199 21 Q186 23 180 20 Q187 3 163 34','#f4b6abc4');
    trace(c,'M184 21 Q186 12 194 21 M173 24 Q185 11 197 21 M167 25 C189 -7 185 -16 173 -37','#fff3d7a3',1.2);
    trace(c,'M189 3 Q189 -15 176 -28 Q181 2 189 3','#8793bcce');
    dot(c,190,-3,4,'#324b66ab',5,.09);
    glow(c,190,-2,3.4,'#84dfefe8');
    for (let i=0;i<360;i++) {
      const x = random()*239-35, y = random()*143-91;
      const r = .18 + random()**3*1.29;
      dot(c,x,y,r,i%3?'#ffdfba6b':'#e9fbff8c',r*.76,x*.1);
    }
    for (const [x,y,r,a] of [[6,-49,1.6,.2],[29,-72,2,-.24],[72,-52,1.6,-.32],[35,-11,1,-.7],
      [50,16,1.6,.6],[73,29,3,.42],[120,36,2.2,-.08],[185,-10,2.3,.88],[192,19,2.2,-.36],[123,-69,3,.1]]) {
      pearl(c,x,y,r,y<-8?'#bde7ffdc':'#ffc076e3',a);
    }
    c.restore();
    trace(c,skull,'#fee8dfcc',1.07);
    trace(c,'M-9 -87 Q13 -96 53 -84 M157 -58 Q183 -38 195 -8 M165 33 Q170 24 186 24 Q201 23 202 18','#fff5e5e6',1.5);
    fade(c);
  }

  function amber(c, random) {
    dot(c,0,0,49,radial(c,0,0,49,[0,'#211219'],[.52,'#4a250f'],[.67,'#ad601a'],[.76,'#783206'],
      [.827,'#572b10'],[.847,'#f9d084'],[.866,'#17121a'],[.94,'#100d15'],[1,'#1b1120']));
    glow(c,-3,31,41,'#ffb11bed',13,-.13);
    glow(c,6,-28,32,'#ffd26faf',12,.21);
    c.save();
    for (let i=0;i<360;i++) {
      c.rotate(tau/360);
      const y = 14 + random()*11, Y = 34 + random()*7;
      trace(c,`M0 ${y} Q${random()*4-2} ${y+7} ${random()*4-2} ${Y}`,['#ffc45a80','#27130995','#481a039e','#fff6bb83'][i%4],random()*1.05+.14);
      if (i%9===0) dot(c,0,Y-2,random()+.1,'#ffd379cf');
    }
    c.restore();
    dot(c,0,0,46,linear(c,0,-40,0,34,[0,'#03122bd2'],[.4,'#1c0e1f8a'],[.81,'#210f0524'],[1,'#ffab1900']));
    pearl(c,-6,35,1.6,'#ffbf3aff',.21);
    pearl(c,9,33,1,'#ffdf7ae3',-.23);
  }

  function cornea(c) {
    dot(c,0,0,51,radial(c,0,0,51,[0,'#ffffff00'],[.75,'#f6e1e900'],[.82,'#f9f1ea33'],
      [.89,'#120f1c62'],[.92,'#161220cd'],[.96,'#f8cea58e'],[1,'#fcdebb00']));
    glow(c,-17,-28,33,'#8abaff9e',16,-.46);
    glow(c,-23,-32,15,'#f7c6d697',8,-.46);
    trace(c,'M-42 -21 Q-20 -56 17 -41 Q-20 -47 -42 -21','#fceed69f');
    trace(c,'M-36 -12 C-37 -29 -3 -42 6 -35 C-8 -34 -20 -25 -36 -12','#e3eaff34');
    trace(c,'M-21 40 Q0 51 29 35 Q3 54 -21 40','#ffdfb7cb');
    pearl(c,-22,-33,2.5,'#ffe5cfd1',-.6);
    pearl(c,22,-21,1.8,'#b7d7ffd1',-.68);
    pearl(c,-4,29,1.2,'#ffcf65d1',0);
  }

  class VesicleHead {
    constructor() {
      let seed = 9157;
      const random = () => ((seed = (Math.imul(seed,1664525)+1013904223) >>> 0) / 4294967296);
      this.jaw = plate(-42,12,252,64,mandible);
      this.face = plate(-52,-97,266,169,c=>cranium(c,random));
      this.iris = plate(-52,-52,104,104,c=>amber(c,random));
      this.lens = plate(-54,-54,108,108,cornea);
    }

    draw(c,s) {
      const {time=0, breath=.5, reply=0, energy=0, pitch=.5, still=false} = s;
      const x = still ? 0 : s.lookX || 0, y = still ? 0 : s.lookY || 0;
      const open = still ? 0 : breath*.022 + reply*(.126 - .037*pitch) + energy*.014;
      c.save();
      c.translate(58,38);
      c.rotate(open);
      c.translate(-58,-38);
      this.jaw(c);
      c.restore();
      c.save();
      this.face(c);
      c.translate(137,-14);
      dot(c,0,0,47,'#140f1a');
      c.save();
      c.clip();
      c.translate(x*4,y*4);
      this.iris(c);
      const r = still ? 22 : 22 + breath*1.2 - 4*energy - 2.5*reply;
      c.translate(x*3,y*3);
      dot(c,0,0,r+1.3,'#ffd589bb');
      dot(c,0,0,r,linear(c,0,-r,0,r,[0,'#19243d'],[.33,'#030910'],[.75,'#010407'],[1,'#182028']));
      c.restore();
      c.translate(x*.8, y*.8);
      this.lens(c);
      const sun = still ? 0 : sin(time*1.4)*1.4;
      pearl(c,-11-x*2+sun,-21-y*1.5,1.75+energy*.9,'#c9eaffcd',.68);
      if (reply || energy) {
        c.globalAlpha *= Math.min(1,reply*.62+energy*.74);
        glow(c,5,30,32,'#ffd866ce',9,-.23);
        glow(c,53,32,19,'#ffe7abcd',9,.15);
        glow(c,-94,-28,27,'#ff67457d');
      }
      c.restore();
      return {x:199-65*(1-cos(open)),y:27+68*sin(open)};
    }
  }

  window.VesicleHead = VesicleHead;
})();
