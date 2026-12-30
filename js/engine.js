// Three.js renderer: 2.5D side-on rooms with depth parallax, dynamic light, weather and a rigged walker.
import * as THREE from '../vendor/three.module.min.js';

const A = 'assets/';
const NL = 6;
const quad = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }';
const NOISE = `
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*vn(p); p=p*2.03+7.1; a*=.5; } return s; }`;

export class Engine {
  constructor(canvas) {
    this.canvas = canvas;
    this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.r.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.r.autoClear = true;
    this.scene = new THREE.Scene();
    this.cam = new THREE.OrthographicCamera(-1, 1, .5, -.5, -10, 10);
    this.img = new Map();
    this.time = 0; this.aspect = 1.8; this.camX = .9; this.zoom = 1;
    this.mouse = { x: 0, y: 0 }; this.par = { x: 0, y: 0 };
    this.fade = 1; this.fadeTo = 1; this.shake = 0; this.glitch = 0; this.dark = 0; this.darkTo = 0;
    this.flash = 0; this.speed = 1;
    this.player = { x: .5, face: 1, phase: 0, moving: 0, target: null, h: .45, fy: .9, visible: true };
    this._build(); this.resize();
    addEventListener('resize', () => this.resize());
  }

  _build() {
    const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); blank.needsUpdate = true;
    this.lights = Array.from({ length: NL }, () => new THREE.Vector4());
    this.U = {
      tA: { value: blank }, tB: { value: blank }, tD: { value: blank }, mixv: { value: 1 }, par: { value: new THREE.Vector2() },
      asp: { value: 1.8 }, time: { value: 0 }, L: { value: this.lights }, lan: { value: new THREE.Vector4(0, 0, .5, 0) },
      amb: { value: new THREE.Vector3(.8, .8, .85) }, dark: { value: 0 }, flash: { value: 0 }
    };
    this.bg = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      uniforms: this.U, vertexShader: quad, depthTest: false, depthWrite: false,
      fragmentShader: `precision highp float; varying vec2 vUv; uniform sampler2D tA,tB,tD; uniform float mixv,asp,time,dark,flash; uniform vec2 par; uniform vec4 L[${NL}]; uniform vec4 lan; uniform vec3 amb; ${NOISE}
      void main(){
        vec2 uv=(vUv-.5)*.978+.5;
        float d=texture2D(tD,uv).r; vec2 o=par*(d-.45); d=texture2D(tD,uv+o).r; o=par*(d-.45); uv+=o;
        vec3 c=mix(texture2D(tA,uv).rgb,texture2D(tB,uv).rgb,mixv);
        float e=.004; float dx=texture2D(tD,uv+vec2(e/asp,0)).r-texture2D(tD,uv-vec2(e/asp,0)).r; float dy=texture2D(tD,uv+vec2(0,e)).r-texture2D(tD,uv-vec2(0,e)).r;
        vec3 n=normalize(vec3(-dx*5.,-dy*5.,1.));
        vec2 p=vec2(vUv.x*asp,1.-vUv.y); vec3 light=amb;
        for(int i=0;i<${NL};i++){ if(L[i].w<=0.) continue; float dd=length(p-L[i].xy)/L[i].z;
          float fl=.55*vn(vec2(time*3.1,float(i)*9.))+.45*vn(vec2(time*9.7,float(i)*17.))-.5; light+=vec3(1.,.78,.5)*fl*L[i].w*exp(-dd*dd*2.); }
        vec2 q=p-lan.xy; float r=length(q)/lan.z; float f=.93+.14*vn(vec2(time*5.,3.));
        vec3 ld=normalize(vec3(-q.x,q.y,.22)); float nl=.45+.75*max(dot(n,ld),0.);
        light+=vec3(1.05,.74,.42)*lan.w*f*nl*exp(-r*r*1.6);
        c*=light; c*=mix(vec3(1.),vec3(.22,.27,.42),dark); c+=c*flash*vec3(1.6,1.9,2.4);
        gl_FragColor=vec4(c,1.);
      }` }));
    this.bg.renderOrder = 0; this.scene.add(this.bg);

    // --- player rig
    const load = n => { const t = new THREE.TextureLoader().load(A + 'sprite/' + n + '.webp'); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; return t; };
    const SU = this.SU = { time: this.U.time, tint: { value: new THREE.Vector3(1, 1, 1) }, sway: { value: 0 }, swing: { value: 0 }, dir: { value: 1 } };
    const smat = (tex, body, dim) => new THREE.ShaderMaterial({
      uniforms: { ...SU, map: { value: tex }, dim: { value: dim } }, vertexShader: quad, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
      fragmentShader: `precision highp float; varying vec2 vUv; uniform sampler2D map; uniform vec3 tint; uniform float sway,swing,dim,time;
      void main(){ vec2 u=vUv; ${body ? `
        vec2 px=vec2(u.x*444.,(1.-u.y)*900.);
        if(px.x>318.&&px.y>322.&&px.y<610.){ vec2 q=px-vec2(385.,322.); float a=swing*smoothstep(0.,40.,q.y); q=mat2(cos(a),-sin(a),sin(a),cos(a))*q; vec2 np=q+vec2(385.,322.); if(np.x>300.) px=np; }
        else { float k=smoothstep(430.,900.,px.y); px.x+=sway*k*k; }
        u=vec2(px.x/444.,1.-px.y/900.);` : ''}
        if(u.x<0.||u.x>1.) discard;
        vec4 c=texture2D(map,u); if(c.a<.01) discard; vec3 col=c.rgb*tint*dim;
        ${body ? 'float gl=smoothstep(.55,.9,c.r)*smoothstep(330./444.,350./444.,u.x)*step(.42,1.-u.y); col=mix(col,c.rgb*1.25,gl); col+=vec3(.24,.13,.04)*c.rgb*smoothstep(.35,.8,u.x)*2.;' : ''}
        gl_FragColor=vec4(col,c.a); }` });
    const G = this.pg = new THREE.Group();
    const mk = (w, h, m, o) => { const x = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); x.renderOrder = o; return x; };
    const boot = load('boot');
    const leg = (dim, o) => { const g = new THREE.Group(); const m = mk(171, 266, smat(boot, false, dim), o); m.position.set(171 / 2 - 38, 266 / 2 - 48, 0); g.add(m); G.add(g); return g; };
    this.legB = leg(.6, 2); this.legF = leg(1, 3);
    this.body = mk(444, 900, smat(load('body'), true, 1), 4); this.body.position.set(444 / 2 - 165, 1047 - 450, 0); G.add(this.body);
    this.shadow = mk(520, 70, new THREE.ShaderMaterial({ vertexShader: quad, transparent: true, depthTest: false, depthWrite: false, fragmentShader: 'varying vec2 vUv; void main(){ vec2 p=(vUv-.5)*2.; float a=1.-dot(p,p); gl_FragColor=vec4(0.,0.,0.,max(a,0.)*.6);}' }), 1);
    G.add(this.shadow); this.scene.add(G);
    this.halo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ uniforms: { time: this.U.time }, vertexShader: quad, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, fragmentShader: `varying vec2 vUv; uniform float time; ${NOISE} void main(){ float r=length(vUv-.5)*2.; float a=exp(-r*r*9.)*.55+exp(-r*r*70.)*.5; a*=max(0.,1.-r)*(.85+.25*vn(vec2(time*6.,1.))); gl_FragColor=vec4(vec3(1.,.66,.3)*a,a);}` }));
    this.halo.renderOrder = 5; this.scene.add(this.halo);

    // --- air: fog, dust, rain
    this.airU = { time: this.U.time, asp: this.U.asp, fog: { value: 0 }, rain: { value: 0 }, lan: this.U.lan, fogc: { value: new THREE.Vector3(.35, .42, .5) } };
    this.air = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ uniforms: this.airU, vertexShader: quad, transparent: true, depthTest: false, depthWrite: false,
      fragmentShader: `precision highp float; varying vec2 vUv; uniform float time,asp,fog,rain; uniform vec4 lan; uniform vec3 fogc; ${NOISE}
      float drop(vec2 p,float s,float v){ p*=s; p.x+=p.y*.06; p.x*=5.; float id=floor(p.x*14.); float y=p.y*.9+time*v+h21(vec2(id,1.))*30.; float f=fract(y); float on=step(.8,h21(vec2(id,floor(y)))); return on*smoothstep(.0,.6,1.-f)*smoothstep(.5,.12,abs(fract(p.x*14.)-.5))*smoothstep(0.,.1,f); }
      void main(){ vec2 p=vec2(vUv.x*asp,vUv.y); vec3 c=vec3(0.); float a=0.;
        if(fog>0.){ float n=fbm(p*2.4+vec2(time*.035,time*.008))*fbm(p*4.1-vec2(time*.05,0.)); a=fog*smoothstep(.12,.42,n)*smoothstep(1.,.05,vUv.y); vec2 q=vec2(p.x,1.-p.y)-lan.xy; c=fogc+vec3(.7,.42,.18)*exp(-dot(q,q)*9.)*lan.w; }
        if(rain>0.){ float r=(drop(p,1.6,3.6)*.5+drop(p+3.,2.7,4.6)*.32+drop(p+9.,4.2,5.2)*.2)*rain; a=max(a,r*.34); c=mix(c,vec3(.72,.8,.92),r); }
        gl_FragColor=vec4(c,a); }` }));
    this.air.renderOrder = 6; this.scene.add(this.air);
    const N = 140, pos = new Float32Array(N * 3), sd = new Float32Array(N);
    for (let i = 0; i < N; i++) { pos[i * 3] = Math.random(); pos[i * 3 + 1] = Math.random(); sd[i] = Math.random(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('sd', new THREE.BufferAttribute(sd, 1));
    this.dustU = { time: this.U.time, asp: this.U.asp, size: { value: 3 }, amt: { value: 1 }, lan: this.U.lan };
    this.dust = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: this.dustU, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute float sd; uniform float time,asp,size; uniform vec4 lan; varying float a; void main(){ vec2 p=position.xy; p.x=fract(p.x+time*.006*(sd-.4)+.012*sin(time*.4+sd*40.)); p.y=fract(p.y-time*.008*(.3+sd)); vec2 w=vec2(p.x*asp,p.y); vec2 q=vec2(w.x,1.-w.y)-lan.xy; a=(.10+.75*exp(-dot(q,q)*14.)*lan.w)*(.5+.5*sin(time*.9+sd*60.)); gl_Position=projectionMatrix*viewMatrix*vec4(w.x,w.y,0.,1.); gl_PointSize=size*(.5+sd*1.3); }`,
      fragmentShader: 'varying float a; uniform float amt; void main(){ float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vec3(1.,.86,.66)*a*amt*max(0.,1.-r),1.); }' }));
    this.dust.frustumCulled = false; this.dust.renderOrder = 7; this.scene.add(this.dust);

    // --- post
    this.rt = new THREE.WebGLRenderTarget(4, 4);
    this.PU = { t: { value: this.rt.texture }, time: this.U.time, fade: { value: 0 }, gl: { value: 0 }, asp: { value: 1.7 } };
    this.pscene = new THREE.Scene(); this.pcam = new THREE.OrthographicCamera(-.5, .5, .5, -.5, -1, 1);
    this.pscene.add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ uniforms: this.PU, vertexShader: quad, depthTest: false,
      fragmentShader: `precision highp float; varying vec2 vUv; uniform sampler2D t; uniform float time,fade,gl,asp; ${NOISE}
      void main(){ vec2 u=vUv; u.x+=gl*.02*(vn(vec2(u.y*40.,time*30.))-.5); vec2 q=u-.5; float v=dot(q,q); vec2 ca=q*v*(.006+gl*.05);
        vec3 c=vec3(texture2D(t,u+ca).r,texture2D(t,u).g,texture2D(t,u-ca).b);
         c=1.-exp(-c*1.5); c=mix(c,c*c*(3.-2.*c),.22); c*=1.12; c*=1.-v*.8; float g=h21(vUv*vec2(913.,717.)+fract(time)*7.)-.5; c+=g*(.035+gl*.1);
        gl_FragColor=vec4(c*fade,1.); }` })));
  }

  loadImage(name) {
    if (!this.img.has(name)) this.img.set(name, new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => { this.img.delete(name); rej(new Error('image ' + name)); }; i.src = A + 'rooms/' + name + '.webp'; }));
    return this.img.get(name);
  }

  async compose(room, layers, patches) {
    const base = await this.loadImage(room), ls = await Promise.all(layers.map(l => this.loadImage(l)));
    const c = document.createElement('canvas'); c.width = base.width; c.height = base.height; const x = c.getContext('2d'); x.drawImage(base, 0, 0);
    ls.forEach((im, i) => { const p = patches[layers[i]]; x.drawImage(im, p[0] * c.width, p[1] * c.height, (p[2] - p[0]) * c.width, (p[3] - p[1]) * c.height); });
    const t = new THREE.CanvasTexture(c); t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; return t;
  }

  async setRoom(def, layers, patches) {
    const [tex, depth] = await Promise.all([this.compose(def.id, layers, patches), this.loadImage(def.id + '_d')]);
    const old = this.U.tB.value, oldA = this.U.tA.value, oldD = this.U.tD.value;
    this.U.tA.value = this.U.tB.value = tex; this.U.mixv.value = 1;
    const d = new THREE.Texture(depth); d.minFilter = THREE.LinearFilter; d.generateMipmaps = false; d.needsUpdate = true; this.U.tD.value = d;
    for (const t of new Set([old, oldA, oldD])) t.dispose();
    this.aspect = tex.image.width / tex.image.height; this.def = def;
    this.bg.scale.set(this.aspect, 1, 1); this.bg.position.set(this.aspect / 2, .5, 0); this.air.scale.copy(this.bg.scale); this.air.position.copy(this.bg.position);
    this.U.asp.value = this.aspect;
    this.lights.forEach((l, i) => { const s = def.lights?.[i]; s ? l.set(s[0] * this.aspect, s[1], s[2], s[3]) : l.set(0, 0, 1, 0); });
    const a = def.lit || [.84, .84, .88]; this.U.amb.value.set(...a);
    this.airU.fog.value = def.fog || 0; this.airU.rain.value = def.rain || 0; this.dustU.amt.value = def.rain ? 0 : 1;
    this.player.h = def.ph; this.player.fy = def.fy; this.player.target = null; this.layerKey = layers.join();
    this.layout(true);
  }

  async setLayers(layers, patches, dur = 1.2) {
    if (layers.join() === this.layerKey) return; this.layerKey = layers.join();
    const t = await this.compose(this.def.id, layers, patches);
    if (this.U.tA.value !== this.U.tB.value) this.U.tA.value.dispose();
    this.U.tA.value = this.U.tB.value; this.U.tB.value = t; this.U.mixv.value = 0; this.mixRate = 1 / Math.max(dur, .001);
  }

  resize() {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight; this.w = w; this.hh = h;
    const dpr = Math.min(devicePixelRatio || 1, 2, 2200 / Math.max(w, 1)); this.r.setPixelRatio(dpr); this.r.setSize(w, h, false);
    this.rt.setSize(Math.max(2, w * dpr), Math.max(2, h * dpr)); this.dustU.size.value = 3.2 * dpr * h / 800; this.PU.asp.value = w / h; this.layout(true);
  }

  layout(snap) {
    const va = this.w / this.hh; this.vh = Math.min(1, this.aspect / va); this.vw = this.vh * va;
    const m = this.vw / 2, lead = this.player.face * .06, want = this.vw >= this.aspect ? this.aspect / 2 : Math.max(m, Math.min(this.aspect - m, this.player.x * this.aspect + lead));
    this.camX = snap ? want : this.camX + (want - this.camX) * Math.min(1, this._dt * 2.2);
    // when the view is wider than the room we crop height, favouring the floor
    this.camY = this.vh / 2 + (1 - this.vh) * .12;
  }

  walkTo(x) { return new Promise(res => { this.player.target = { x, res }; }); }
  stop() { const t = this.player.target; this.player.target = null; t?.res(false); }

  // normalised room coordinates (0..1, y down) <-> css pixels
  toScreen(x, y) { return { x: ((x * this.aspect - this.camX) / this.vw + .5) * this.w, y: (.5 - ((1 - y) - this.camY) / this.vh) * this.hh }; }
  toRoom(px, py) { return { x: ((px / this.w - .5) * this.vw + this.camX) / this.aspect, y: 1 - ((.5 - py / this.hh) * this.vh + this.camY) }; }

  frame(dt) {
    dt = Math.min(dt, .1); this._dt = dt; this.time += dt; this.U.time.value = this.time;
    const k = (r) => Math.min(1, dt * r * Math.max(1, this.speed));
    this.fade += Math.sign(this.fadeTo - this.fade) * Math.min(Math.abs(this.fadeTo - this.fade), dt * 2.4 * this.speed);
    this.dark += (this.darkTo - this.dark) * k(4); this.shake *= Math.exp(-dt * 3); this.glitch *= Math.exp(-dt * 2.4); this.flash *= Math.exp(-dt * 5);
    if (this.U.mixv.value < 1) this.U.mixv.value = Math.min(1, this.U.mixv.value + dt * this.mixRate * this.speed);
    this.par.x += (this.mouse.x - this.par.x) * Math.min(1, dt * 2.5); this.par.y += (this.mouse.y - this.par.y) * Math.min(1, dt * 2.5);
    this.U.par.value.set(this.par.x * .014 + (this.camX / this.aspect - .5) * .012, -this.par.y * .008);
    // --- walk
    const P = this.player, scale = P.h / 1047; let mv = 0;
    if (P.target) {
      const dx = P.target.x - P.x, cyc = 85 * 2 / .6 * scale / this.aspect, st = cyc * 1.02 * dt * this.speed;
      if (Math.abs(dx) <= Math.max(st, .002)) { const t = P.target; P.x = t.x; P.target = null; t.res(true); }
      else { P.face = Math.sign(dx); const b = Math.floor(P.phase * 2); P.x += P.face * st; P.phase += 1.02 * dt * this.speed; mv = 1; if (Math.floor(P.phase * 2) !== b) this.onstep?.(); }
    }
    P.moving += (mv - P.moving) * Math.min(1, dt * 9);
    const foot = (g, ph, rest) => {
      ph = ((ph % 1) + 1) % 1; let x, y = 0, r; const S = 85;
      if (ph < .6) { const t = ph / .6; x = S - 2 * S * t; r = t < .18 ? .2 * (1 - t / .18) : t > .62 ? -.5 * ((t - .62) / .38) ** 1.3 : 0; y = t > .62 ? 26 * ((t - .62) / .38) ** 1.3 : 0; }
      else { const t = (ph - .6) / .4, e = t * t * (3 - 2 * t); x = -S + 2 * S * e; y = 26 * (1 - t) + 34 * Math.sin(Math.PI * t); r = -.5 + .7 * e; }
      const m = P.moving; g.position.set((x - 8) * m + rest * (1 - m), 48 + y * m, 0); g.rotation.z = r * m;
    };
    foot(this.legF, P.phase, 6); foot(this.legB, P.phase + .5, -34);
    const w = P.phase * Math.PI * 2, m = P.moving, br = Math.sin(this.time * 1.7);
    this.body.position.y = 1047 - 450 + Math.cos(w * 2) * 6 * m + br * 1.6 * (1 - m); this.body.rotation.z = -.018 * m;
    this.SU.sway.value = Math.sin(w * 2 + .6) * 13 * m + br * 2; this.SU.swing.value = Math.sin(w + 1) * .07 * m + Math.sin(this.time * 1.3) * .018;
    this.pg.visible = this.halo.visible = P.visible; this.pg.scale.set(scale * P.face, scale, 1);
    const px = P.x * this.aspect, py = 1 - P.fy; this.pg.position.set(px, py, 0); this.shadow.position.set(30, 2, 0);
    const lx = px + P.face * (385 - 165) * scale, ly = py + (1047 - 500) * scale;
    this.halo.position.set(lx, ly, 0); this.halo.scale.setScalar(P.h * 1.5);
    this.U.lan.value.set(lx, 1 - ly, P.h * 1.05, P.visible ? .62 : 0);
    this.U.dark.value = this.dark; this.U.flash.value = this.flash;
    const pl = this.def?.tint || [.72, .72, .78], dk = 1 - this.dark * .45; this.SU.tint.value.set(pl[0] * dk, pl[1] * dk, pl[2] * dk);
    // --- camera
    this.layout(false); const z = this.zoom, sx = (Math.random() - .5) * this.shake * .02, sy = (Math.random() - .5) * this.shake * .02;
    Object.assign(this.cam, { left: -this.vw / 2 / z, right: this.vw / 2 / z, top: this.vh / 2 / z, bottom: -this.vh / 2 / z }); this.cam.position.set(this.camX + sx, this.camY + sy, 1); this.cam.updateProjectionMatrix();
    this.PU.fade.value = Math.max(0, this.fade); this.PU.gl.value = this.glitch;
    this.r.setRenderTarget(this.rt); this.r.render(this.scene, this.cam); this.r.setRenderTarget(null); this.r.render(this.pscene, this.pcam);
  }
}
