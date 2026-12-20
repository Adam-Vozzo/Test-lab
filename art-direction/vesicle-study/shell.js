// A clear, suspended membrane. The animal, water and drifting particles are
// separate layers behind this one. The host owns the clock and invalidation.
(() => {
  'use strict';
  const vertex = `
    attribute vec2 position;
    varying vec2 uv;
    void main(){
      gl_Position = vec4(position, 0., 1.);
      uv = vec2(.5 + .5 * position.x, .5 - .5 * position.y);
    }`;

  const fragment = `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
    #else
    precision mediump float;
    #endif
    varying vec2 uv;
    uniform float pixel, clock, breath, reply, pitch, energy;
    uniform vec2 gaze;
    uniform vec4 waves[4];
    uniform int count;

    // Widths are measured in radii. Conserve the light in subpixel threads.
    float line(float x, float w) {
      float s = max(w, pixel);
      float t = x / s;
      return (w / s) / (1. + t*t);
    }
    float spot(float x) { return 1. / (1. + x*x); }
    vec3 prism(float phase) {
      // Nacre shifts between honey, shell pink, violet and ice blue.
      vec3 band = .58 + .42*cos(phase + vec3(0., 2.10, 4.19));
      band.r += .55*band.g*band.g;
      band.b += .18*band.g;
      return band;
    }
    float hash(vec2 p){
      vec3 v = fract(p.xyx*vec3(.1031,.1030,.0973));
      v += dot(v,v.yzx+33.33);
      return fract((v.x+v.y)*v.z);
    }
    const vec3 pearl = vec3(1., .886, .76);
    const vec3 gold = vec3(1., .535, .162);
    const vec3 blue = vec3(.24, .76, 1.);

    void main(){
      vec2 q = (uv - vec2(.5,.507)) / vec2(.435,.465);
      q.x /= 1. + .05*q.y;
      float r = length(q);
      if (r > 1.09 || r < .61) { gl_FragColor = vec4(0.); return; }
      vec2 n = q/r;
      float a = atan(n.y,n.x);
      float join = max(0.,-n.y) * spot(28.*n.x);
      float eye = dot(n,gaze);
      float lit = max(0., eye);
      float touch = lit*lit*lit;
      touch *= touch*touch;
      float tide = (breath - .5) * .009 + reply*.005;
      float surface = 1. + .063*join*join + tide*(1.-join);
      float wave = 0., crest = 0.;
      // Two travelling fronts meet on the opposite side. Chord distance
      // keeps neighbouring fragments coherent at the angle wrap.
      for(int i=0; i<4; i++){
        if(i>=count) break;
        vec4 strike = waves[i];
        float travel = length(n - strike.xy) - 2.05*strike.z;
        float packet = strike.w * spot(travel*5.);
        wave += packet * cos(19.*travel);
        crest += packet;
      }
      float d = surface - r + .012*wave*(1.-join);
      if(d < -.04) { gl_FragColor = vec4(0.); return; }

      // The projected key and its dimmer back reflection slide across the
      // curvature as the larva breathes, turns and answers.
      vec2 key = normalize(vec2(-.62,-.79) + .24*gaze +
                           vec2(.052*breath, -.12*reply));
      float face = dot(n,key);
      float caustic = face*face;
      caustic *= caustic;
      float beam = .27 + .73*caustic + .66*touch + .55*crest;
      float drift = clock*.22;
      float slant = sin(3.*a + drift) + .38*cos(7.*a - drift);
      float bend = .012*eye + .013*wave + .005*reply*slant;
      float thickness = d - .063*join*join + bend + .007*slant;
      float tilt = 2.*a + drift + .36*eye + .38*reply;
      float arc = sin(tilt);
      float fold = thickness - .042 - .024*arc - .011*sin(5.*a-drift);
      float lace = thickness - .086 + .041*arc - .016*slant;
      float spectrum = 144.*thickness + 3.*slant + 2.*arc + 1.5*wave + 3.*energy*pitch;
      float grain = hash(floor(gl_FragCoord.xy));
      float stria = .55*sin(43.*a + 2.*slant) + .24*cos(93.*a + 5.*arc);
      spectrum += .67*stria + .18*grain + .48*cos(21.*a + 218.*thickness);
      float facet = .81 + .23*stria + .08*grain + .13*sin(21.*a+arc);
      beam *= facet;
      vec3 foil = prism(spectrum);
      vec3 tint = mix(gold, blue, pitch);
      tint = mix(tint, vec3(1.,.47,.62), 4.*pitch*(1.-pitch));
      vec3 light = mix(pearl, tint, .6*energy + .29*reply);

      // Glass lip, fine external reflection and lens flare at the join.
      float cut = 1. - smoothstep(-pixel, pixel, -d);
      float glint = spot(15.*sin(5.*a + 1.3 + bend*39. + .1*drift));
      float flash = spot(8.5*sin(8.*a + .38*slant + .45*arc + bend*25.));
      float spark = .7*glint + .53*flash + .51*join;
      float flake = spot(22.*sin(11.*a + 3.*slant + .2*arc + 12.*bend + .16*stria));
      float fragment = spot(13.*sin(27.*a + 5.*slant + .25*arc + 29.*bend + 3.*d));
      vec3 rgb = pearl * (line(d,.0024)*(.26+.32*beam)*(.84+.22*grain) +
                   line(d-.007,.0011)*(.26+.21*slant));
      rgb += line(d-.014-.002*slant,.0031)*(.17 + .29*beam)*facet*light;
      rgb += line(d,.013)*(.05+.11*beam)*mix(blue,pearl,.65);
      rgb += spark*beam*(gold*line(d-.015,.013)*.7 + pearl*line(d-.013,.003)*1.6);

      // Multiple reflected paths through the wall, including a faint
      // secondary caustic well inside the lip. Their crossings separate
      // in colour and change depth as the incident wave passes.
      float filament = .57*line(fold,.0045) + .3*line(fold+.007,.0019)
                     + .28*line(lace,.003) + .19*line(lace-.006,.0012);
      float mist = .25*line(fold,.020) + .13*line(lace,.023);
      float fracture = .56 + .44*cos(13.*a + 3.*slant + 70.*thickness);
      rgb += cut*beam*(foil*(filament*(.69+.68*fracture) + mist)
               + .31*line(fold-.001,.002)*pearl
               + spark*(1.5*line(fold,.005)*light +
                         .53*line(lace,.008)*gold + mist*gold));
      float interior = cut*spot(8.*d) * (1. - smoothstep(.24,.39,d));
      float shell = cut*spot(17.*d);
      float ribs = .5 + .5*cos(277.*thickness + 3.*cos(7.*a+85.*d));
      rgb += interior * beam * (.052*light + .112*ribs*foil + .055*blue);
      rgb += shell*.105*pearl;
      // Fine mineral flecks and a displaced ray cluster along the inner
      // meniscus. Only their incident light moves, not the grain itself.
      float vein = lace - .046 + .022*sin(9.*a+18.*bend);
      float dust = pow(grain, 55.)*spot(9.*d);
      float ember = line(vein,.006)*flake;
      rgb += cut * (gold*(.4*ember + .3*dust + .51*mist*fragment) +
             light*(.15*line(vein,.0015) + .054*line(vein-.007,.0009))*beam +
             line(fold,.013)*(.86*fragment + .68*flake)*pearl*beam +
             line(lace,.007)*(.87*flake + .20*fragment)*gold);
      rgb += cut*gold*line(vein,.020)*(.14*flake+.032*fragment);
      rgb += interior*(.04*pearl + .038*blue)*(.55+.45*slant);
      // An impact lights the inner wall behind each travelling front.
      float pulse = min(1.,1.55*crest + .55*touch*energy);
      rgb += cut*pulse*tint*(.58*line(lace,.015) + .23*line(vein,.038)
             + .20*interior + .19*line(fold,.013));
      rgb *= (.947 + .111*grain) * smoothstep(-.04,-.01,d) * (1.-smoothstep(.235,.36,d));
      float edge = .155*shell + .055*interior;
      // Retain a clear central window. Light is emitted in premultiplied
      // colour so highlights do not acquire black fringes on dark water.
      // Compress overlaps between bright notes without bleaching their hue.
      float hot = max(rgb.r,max(rgb.g,rgb.b));
      rgb /= 1. + .46*max(0.,hot-1.);
      float alpha = clamp(hot + edge,0.,1.);
      gl_FragColor = vec4(rgb,alpha);
    }`;

  function compile(gl, type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const error = gl.getShaderInfoLog(shader);
      gl.deleteShader(shader);
      throw new Error(error);
    }
    return shader;
  }

  class VesicleShell {
    constructor(canvas) {
      this.canvas = canvas;
      this.fronts = new Float32Array(16);
      this.size = canvas.width;
      canvas.addEventListener('webglcontextlost', event => {
        event.preventDefault();
        this.usePaint();
      });
      canvas.addEventListener('webglcontextrestored', () => this.setup());
      this.gl = canvas.getContext('webgl', {
        alpha: true, premultipliedAlpha: true, antialias: false,
        depth: false, stencil: false, powerPreference: 'low-power'
      });
      this.setup();
    }

    setup() {
      const g = this.gl;
      if (!g) return this.usePaint();
      try {
        const program = g.createProgram();
        for (const [type, source] of [[g.VERTEX_SHADER, vertex], [g.FRAGMENT_SHADER, fragment]]) {
          const shader = compile(g, type, source);
          g.attachShader(program, shader);
          g.deleteShader(shader);
        }
        g.linkProgram(program);
        if (!g.getProgramParameter(program,g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(program));
        g.useProgram(program);
        const pos = g.getAttribLocation(program,'position');
        g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
        g.bufferData(g.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),g.STATIC_DRAW);
        g.enableVertexAttribArray(pos);
        g.vertexAttribPointer(pos,2,g.FLOAT,false,0,0);
        this.u = {};
        for (const name of ['pixel','clock','breath','reply','pitch','energy','gaze','waves[0]','count']) {
          this.u[name] = g.getUniformLocation(program,name);
        }
        if (this.overlay) {
          this.canvas.style.visibility = this.visibility;
          this.overlay.remove();
        }
        this.overlay = this.paint = null;
        this.resize(this.size);
        if (this.last) this.draw(this.last);
      } catch (error) {
        console.warn('Using painted glass', error);
        this.usePaint();
      }
    }

    usePaint() {
      if (this.paint) return;
      // A canvas that already has a GL context cannot switch to Canvas2D.
      if (this.gl) {
        this.overlay = this.canvas.cloneNode(false);
        this.overlay.removeAttribute('id');
        this.canvas.after(this.overlay);
        this.visibility = this.canvas.style.visibility;
        this.canvas.style.visibility = 'hidden';
      }
      this.paint = (this.overlay || this.canvas).getContext('2d');
      this.resize(this.size);
      if (this.last) this.draw(this.last);
    }

    resize(pixels) {
      this.size = Math.max(1, Math.min(1024, Math.round(pixels)));
      const target = this.overlay || this.canvas;
      if (target.width !== this.size || target.height !== this.size) {
        target.width = target.height = this.size;
      }
      if (!this.paint) this.gl.viewport(0, 0, this.size, this.size);
    }

    draw(s) {
      this.last = s;
      const {time, breath, energy, pitch, reply, focusX, focusY, ripples, still} = s;
      const fx = focusX-.5, fy = focusY-.507;
      const scale = (.47 + .53*energy) / Math.max(.44, Math.hypot(fx,fy));
      const gx = fx*scale, gy = fy*scale;
      const count = Math.min(4,ripples.length);
      for (let i=0; i<count; i++) {
        const {angle, age, power} = ripples[ripples.length - count + i];
        const k = i*4;
        this.fronts[k] = Math.cos(angle);
        this.fronts[k+1] = Math.sin(angle);
        this.fronts[k+2] = still ? 0 : age;
        this.fronts[k+3] = power*Math.exp(-2.23*age) * (still ? .28 : 1);
      }
      if (this.paint) return this.paintShell(s, gx, gy, count);
      const g = this.gl, u = this.u;
      g.uniform1f(u.pixel, 1.7/this.size);
      g.uniform1f(u.clock, still ? 0 : time % (20*Math.PI/.22));
      g.uniform1f(u.breath, still ? .5 : breath);
      g.uniform1f(u.energy, energy);
      g.uniform1f(u.pitch, pitch);
      g.uniform1f(u.reply, reply);
      g.uniform2f(u.gaze, gx, gy);
      g.uniform1i(u.count,count);
      if (count) g.uniform4fv(u['waves[0]'],this.fronts);
      g.drawArrays(g.TRIANGLES,0,3);
    }

    // The backup renderer samples the same displaced contour, then strokes
    // its outer lip and two inner reflected paths with iridescent gradients.
    paintShell(s, gx, gy, count) {
      const c = this.paint, size = this.size;
      const turn = Math.PI*2, segments = 240;
      const drift = s.still ? 0 : s.time*.22;
      const tide = (s.still ? 0 : (s.breath-.5)*.009) + s.reply*.005;
      const lip = new Path2D(), fold = new Path2D(), lace = new Path2D();
      c.setTransform(size,0,0,size,0,0);
      c.clearRect(0,0,1,1);
      c.globalCompositeOperation = 'lighter';
      const glints = [], lights = [];
      for (let i=0; i<segments; i++) {
        const a = turn*i/segments, x = Math.cos(a), y = Math.sin(a);
        const join = Math.max(0,-y)/(1+1296*x*x);
        let wave = 0, crest = 0;
        for (let j=0; j<count; j++) {
          const k = 4*j, w = this.fronts;
          const t = Math.hypot(x-w[k],y-w[k+1])-2.05*w[k+2];
          const packet = w[k+3]/(1+25*t*t);
          wave += packet*Math.cos(19*t);
          crest += packet;
        }
        const r = 1 + (tide+.012*wave)*(1-join);
        const eye = x*gx + y*gy;
        const slant = Math.sin(3*a+drift) + .38*Math.cos(7*a-drift);
        const arc = Math.sin(2*a+drift+.36*eye+.38*s.reply);
        const bend = .012*eye+.013*wave+.005*s.reply*slant;
        const wall = r + bend + .007*slant;
        const X = .435*x*(1+.05*y), Y = .465*y;
        const radius = r + .063*join*join;
        lip.lineTo(.5+X*radius,.507+Y*radius);
        const inner = Math.min(r-.005,wall-.042-.024*arc-.011*Math.sin(5*a-drift));
        fold.lineTo(.5+X*inner,.507+Y*inner);
        const band = Math.min(r-.005,wall-.086+.041*arc-.016*slant);
        lace.lineTo(.5+X*band,.507+Y*band);
        const flash = Math.sin(8*a+.38*slant+.45*arc+25*bend);
        if (crest>.13 && i%4===0) lights.push([.5+X*band,.507+Y*band,crest]);
        if (Math.abs(flash)<.135 || join>.85) {
          const light = .31 + .62*Math.pow(.62*x+.79*y,4) + crest + .75*Math.max(eye,0)**7;
          glints.push([.5+X*(inner+.005),.507+Y*(inner+.005), light/(1+56*flash*flash)]);
        }
      }
      lip.closePath();
      fold.closePath();
      lace.closePath();
      const warm = s.pitch < .25 ? '#ff9f59' : s.pitch < .75 ? '#ff80ab' : '#88d4ff';
      const palette = ['#ffbc66','#ff79af','#9171ff','#52bcff','#ffdd9b','#fffad8','#ffb76c','#cd87fe'];
      const gradient = c.createConicGradient
        ? c.createConicGradient(drift*.5 + .15*gx + .27*s.reply,.5,.507)
        : c.createLinearGradient(.15,.05,.88,.91);
      for (let i=0; i<=32; i++) gradient.addColorStop(i/32,palette[i%palette.length]);
      function stroke(path,width,color,opacity) {
        c.globalAlpha = Math.min(1,opacity);
        c.strokeStyle = color;
        c.lineWidth = width;
        c.stroke(path);
      }
      c.lineJoin = 'round';
      stroke(lip,.011,'#f3d4b1',.105);
      stroke(lip,.0017,'#ffedcd',.62);
      c.save();
      c.clip(lip);
      stroke(lip,.025,gradient,.2);
      stroke(lip,.012,warm,.11+.18*s.energy);
      stroke(lip,.0045,'#bad6fe',.24);
      stroke(fold,.050,gradient,.06);
      stroke(fold,.018,gradient,.12+.13*s.energy);
      stroke(fold,.007,gradient,.3);
      stroke(fold,.002,gradient,.33);
      stroke(fold,.001,'#fff1e3',.49);
      stroke(lace,.017,gradient,.065);
      stroke(lace,.003,gradient,.18);
      stroke(lace,.00095,'#fff3b6',.23);
      for (const [x,y,strength] of lights) {
        c.globalAlpha = Math.min(.54,strength*.67);
        const g = c.createRadialGradient(x,y,0,x,y,.068);
        g.addColorStop(0,warm);
        g.addColorStop(1,warm+'00');
        c.fillStyle = g;
        c.fillRect(x-.069,y-.069,.138,.138);
      }
      c.restore();
      for (const [x,y,strength] of glints) {
        c.globalAlpha = Math.min(1,strength);
        const g = c.createRadialGradient(x,y,0,x,y,.033);
        g.addColorStop(0,'#fffbed');
        g.addColorStop(.12,'#ffcf87e0');
        g.addColorStop(.33,'#ffab5966');
        g.addColorStop(1,'#ff955500');
        c.fillStyle = g;
        c.fillRect(x-.034,y-.034,.068,.068);
      }
      c.globalAlpha = 1;
      c.globalCompositeOperation = 'source-over';
    }
  }
  window.VesicleShell = VesicleShell;
})();
