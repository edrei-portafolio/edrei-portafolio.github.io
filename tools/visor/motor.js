/* Motor 3D del portafolio. Un solo lienzo WebGL que se muda al visor activo.
   Fuente de assets/js/visor-motor.min.js. Para compilar: tools/visor/LEEME.md */
import {
  WebGLRenderer, Scene, PerspectiveCamera, Group, Mesh, Box3, Vector2, Vector3, Color, MeshBasicMaterial, MeshStandardMaterial,
  ShaderMaterial, PMREMGenerator, PlaneGeometry, SphereGeometry, BufferGeometry, Float32BufferAttribute, OrthographicCamera,
  AnimationMixer, WebGLRenderTarget, HalfFloatType, NearestFilter, LinearFilter, RGBAFormat, NeutralToneMapping, SRGBColorSpace,
  BackSide, DoubleSide, ShaderChunk, CustomBlending, DstColorFactor, ZeroFactor, OneFactor, OneMinusSrcAlphaFactor, AddEquation, NoBlending,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

export const FOV = 24, MARGEN = .86;
const RAD = Math.PI / 180, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const suave = t => 1 - Math.pow(1 - clamp(t, 0, 1), 4);
const ESQUINAS = [0, 1, 2, 3, 4, 5, 6, 7].map(i => [i & 1, i >> 1 & 1, i >> 2 & 1]);
const COTA = .13;   // separación de las líneas de medida

/* Distancia y centro de la cámara para que todos los puntos entren en el cuadro */
function encuadra(puntos, az, el, th, tv) {
  const der = [Math.cos(az), 0, -Math.sin(az)], dir = [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)];
  const arr = [dir[1] * der[2] - dir[2] * der[1], dir[2] * der[0] - dir[0] * der[2], dir[0] * der[1] - dir[1] * der[0]];
  const por = (q, e) => q.x * e[0] + q.y * e[1] + q.z * e[2], P = puntos.map(q => [por(q, der), por(q, arr), por(q, dir)]);
  let cx = 0, cy = 0, d = 1;
  for (let i = 0; i < 5; i++) {
    d = 0; for (const [x, y, z] of P) d = Math.max(d, z + Math.abs(x - cx) / th, z + Math.abs(y - cy) / tv);
    let x0 = 9e9, x1 = -9e9, y0 = 9e9, y1 = -9e9; for (const [x, y, z] of P) { const u = (x - cx) / (d - z), v = (y - cy) / (d - z); x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v); }
    cx += (x0 + x1) / 2 * d; cy += (y0 + y1) / 2 * d;
  }
  return { d, c: new Vector3(der[0] * cx + arr[0] * cy, der[1] * cx + arr[1] * cy, der[2] * cx + arr[2] * cy) };
}

/* Reflejos de cerca: el estudio está a unos metros, no en el infinito, y así las caras planas también tienen degradado */
{
  const antes = 'vec4 envMapColor = textureLod( envMap, envMapRotation * reflectVec, roughnessToMip( roughness ) );', k = ShaderChunk.envmap_physical_pars_fragment;
  if (!k.includes(antes)) throw new Error('three.js cambió: revisar los reflejos de cerca');
  ShaderChunk.envmap_physical_pars_fragment = k.replace(antes, 'reflectVec = normalize( reflectVec + .32 * ( cameraPosition + ( vec4( - vViewPosition, 0. ) * viewMatrix ).xyz ) );' + antes);
}

/* ---------- Estudio: las mismas luces de los renders, como mapa de entorno ---------- */
function entorno(renderer) {
  const s = new Scene();
  const cielo = new Mesh(new SphereGeometry(20, 32, 24), new ShaderMaterial({
    side: BackSide, depthWrite: false,
    vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying vec3 p;void main(){float t=p.y*.5+.5;vec3 a=vec3(.018,.026,.042),b=vec3(.055,.070,.095),c=vec3(.24,.27,.31);gl_FragColor=vec4(t<.5?mix(a,b,smoothstep(.12,.5,t)):mix(b,c,smoothstep(.5,.95,t)),1.);}',
  }));
  s.add(cielo);
  const luz = (pos, w, h, rad, col) => {
    const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(...col).multiplyScalar(rad), side: DoubleSide, toneMapped: false }));
    m.position.set(pos[0], pos[2], -pos[1]); m.lookAt(0, 0, 0); s.add(m);
  };
  luz([-1.6, -2.3, 2.9], 2.4, 2.4, 7.2, [1, .985, .96]);
  luz([.4, .6, 3.4], 3.2, 1.5, 5.6, [.96, .98, 1]);
  luz([3, .9, 1.1], .7, 3.2, 11, [.82, .93, 1]);
  luz([-3, 1.6, .9], .6, 3, 9.5, [.75, 1, .9]);
  luz([1.9, -3.2, .4], 2.0, 2.6, 1.9, [.9, .96, 1]);
  luz([.3, 3.3, 1.35], 4.4, 1.3, .72, [.88, .95, 1]);   // fondo: aclara las caras de arriba, como el rebote del render
  const g = new PMREMGenerator(renderer), t = g.fromScene(s, .012, .1, 50).texture;
  g.dispose(); s.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
  return t;
}

/* ---------- Materiales de los pases ---------- */
const G_VERT = 'varying vec3 vN;varying float vZ;void main(){vN=normalMatrix*normal;vec4 p=modelViewMatrix*vec4(position,1.);vZ=-p.z;gl_Position=projectionMatrix*p;}';
const matG = new ShaderMaterial({
  uniforms: { id: { value: 0 } }, side: DoubleSide, blending: NoBlending, vertexShader: G_VERT,
  fragmentShader: 'varying vec3 vN;varying float vZ;uniform float id;void main(){vec3 n=normalize(vN);if(!gl_FrontFacing)n=-n;gl_FragColor=vec4(n.xy,vZ,id);}',
});
const PANTALLA = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';

/* Dibujo de línea: siluetas, cambios de pieza y cantos, sin líneas ocultas */
const matLinea = new ShaderMaterial({
  uniforms: { g: { value: null }, px: { value: new Vector2() }, linea: { value: new Color('#ecf1ee') }, acento: { value: new Color('#0ae98a') }, fondo: { value: new Color('#0f1d35') }, fondo2: { value: new Color('#182b49') }, grosor: { value: 1 } },
  vertexShader: PANTALLA, depthTest: false, depthWrite: false, transparent: true,
  fragmentShader: `varying vec2 v;uniform sampler2D g;uniform vec2 px;uniform vec3 linea,acento,fondo,fondo2;uniform float grosor;
  vec3 N(vec4 a){return vec3(a.xy,sqrt(max(0.,1.-dot(a.xy,a.xy))));}
  vec2 borde(vec2 p){
    vec4 c=texture2D(g,p);float e=0.,ac=step(c.w,-.5),m=0.;vec3 n=N(c);
    vec2 d[2];d[0]=vec2(px.x*grosor,0.);d[1]=vec2(0.,px.y*grosor);
    for(int i=0;i<2;i++){
      vec4 a=texture2D(g,p+d[i]),b=texture2D(g,p-d[i]);
      float ia=step(.5,abs(a.w-c.w)),ib=step(.5,abs(b.w-c.w));
      e=max(e,max(ia,ib));
      if(ia+ib<.5&&abs(c.w)>.5){
        e=max(e,smoothstep(.10,.26,max(1.-dot(n,N(a)),1.-dot(n,N(b)))));
        float k=abs(a.z+b.z-2.*c.z)/max(c.z,1e-3);e=max(e,smoothstep(.0035,.0075,k)*step(.12,n.z));
      }
      ac=max(ac,max(step(a.w,-.5)*step(a.z,c.z+1e-4)*step(.5,abs(a.w)),step(b.w,-.5)*step(b.z,c.z+1e-4)*step(.5,abs(b.w))));
    }
    return vec2(e,ac);
  }
  void main(){
    vec2 s=px*.25;vec2 b=(borde(v+s)+borde(v-s)+borde(v+vec2(s.x,-s.y))+borde(v+vec2(-s.x,s.y)))*.25;
    vec4 c=texture2D(g,v);float dentro=step(.5,abs(c.w));vec3 n=N(c);
    vec3 f=mix(fondo,fondo2,clamp(n.z*.55+n.y*.45,0.,1.));
    vec3 l=mix(linea,acento,step(.5,b.y));
    float a=max(dentro*.96,b.x);
    gl_FragColor=vec4(mix(f,l,b.x*.94),a);
    #include <colorspace_fragment>
  }`,
});

/* Sombra de contacto en pantalla: oscurece rincones y uniones */
const matAO = new ShaderMaterial({
  uniforms: { g: { value: null }, px: { value: new Vector2() }, tanF: { value: new Vector2() }, radio: { value: .16 } },
  vertexShader: PANTALLA, depthTest: false, depthWrite: false, blending: NoBlending,
  fragmentShader: `varying vec2 v;uniform sampler2D g;uniform vec2 px,tanF;uniform float radio;
  vec3 P(vec2 p,float z){return vec3((p*2.-1.)*tanF*z,-z);}
  void main(){
    vec4 c=texture2D(g,v);if(abs(c.w)<.5){gl_FragColor=vec4(1.);return;}
    vec3 n=vec3(c.xy,sqrt(max(0.,1.-dot(c.xy,c.xy)))),p=P(v,c.z)+n*.004;
    float r0=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))))*6.2831853,o=0.;
    vec2 esc=radio/(tanF*2.*c.z);
    for(int i=0;i<18;i++){
      float f=(float(i)+.5)/18.,a=r0+float(i)*2.39996;vec2 q=v+vec2(cos(a),sin(a))*sqrt(f)*esc;vec4 s=texture2D(g,q);
      if(abs(s.w)<.5)continue;vec3 d=P(q,s.z)-p;float l=length(d);o+=max(0.,dot(n,d/l)-.06)*smoothstep(radio*1.6,radio*.2,l);
    }
    gl_FragColor=vec4(vec3(clamp(1.-o/18.*2.1,0.,1.)),1.);
  }`,
});
const matMultiplica = new ShaderMaterial({
  uniforms: { a: { value: null }, g: { value: null }, px: { value: new Vector2() }, fuerza: { value: .9 } },
  vertexShader: PANTALLA, depthTest: false, depthWrite: false, transparent: true,
  blending: CustomBlending, blendEquation: AddEquation, blendSrc: DstColorFactor, blendDst: ZeroFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor,
  fragmentShader: `varying vec2 v;uniform sampler2D a,g;uniform vec2 px;uniform float fuerza;
  void main(){vec4 c=texture2D(g,v);float s=0.,w=0.;
    for(int i=-2;i<2;i++)for(int j=-2;j<2;j++){vec2 q=v+(vec2(float(i),float(j))+.5)*px;vec4 k=texture2D(g,q);float u=step(abs(k.w-c.w),.5)*exp(-abs(k.z-c.z)*60.);s+=texture2D(a,q).r*u;w+=u;}
    gl_FragColor=vec4(vec3(mix(1.,w>0.?s/w:1.,fuerza)),1.);}`,
});

const RAMPA = `vec3 rampa(float t){vec3 a=vec3(.0126,.042,.102),b=vec3(.024,.159,.287),c=vec3(.072,.716,.930),d=vec3(.738,.930,.947),e=vec3(1.,.195,.047);
  return t<.3?mix(a,b,t/.3):t<.6?mix(b,c,(t-.3)/.3):t<.82?mix(c,d,(t-.6)/.22):mix(d,e,(t-.82)/.18);}`;

function materialEsfuerzo() {
  const m = new MeshStandardMaterial({ color: 0xffffff, roughness: .5, metalness: 0 });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float _esfuerzo;varying float vE;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvE=_esfuerzo;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vE;' + RAMPA)
      .replace('#include <color_fragment>', 'vec3 kE=rampa(clamp(vE,0.,1.));diffuseColor.rgb=kE;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=kE*.55;');
  };
  return m;
}
/* Sombra suave en el piso, bajo la caja de la pieza */
const matPiso = new ShaderMaterial({
  uniforms: { m: { value: new Vector2(1, 1) }, k: { value: 1 } }, transparent: true, depthWrite: false,
  vertexShader: 'varying vec2 p;void main(){p=position.xy*3.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position*3.,1.);}',
  fragmentShader: 'varying vec2 p;uniform vec2 m;uniform float k;void main(){vec2 q=abs(p)-m*.82;float d=length(max(q,0.))+min(max(q.x,q.y),0.);float a=exp(-max(0.,d+.10)*5.2)*.62+exp(-max(0.,d+.02)*17.)*.26;gl_FragColor=vec4(0.,.004,.010,a*k*smoothstep(1.62,.7,length(p)));}',
});

const matFantasma = new MeshStandardMaterial({ color: new Color(.020, .026, .036), roughness: .42, metalness: .2 });

/* ---------- Motor ---------- */
export class Motor {
  constructor() {
    const r = this.r = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    r.toneMapping = NeutralToneMapping; r.toneMappingExposure = 1; r.outputColorSpace = SRGBColorSpace; r.autoClear = false; r.setClearColor(0, 0);
    this.lienzo = r.domElement; this.lienzo.className = 'visor-lienzo'; this.lienzo.setAttribute('role', 'img');
    this.escena = new Scene(); this.escena.environment = entorno(r);
    this.cam = new PerspectiveCamera(FOV, 1, .05, 60);
    this.mundo = new Group(); this.escena.add(this.mundo);
    this.piso = new Mesh(new PlaneGeometry(2, 2), matPiso); this.piso.rotation.x = -Math.PI / 2; this.piso.renderOrder = -1; this.escena.add(this.piso);
    const o = { type: HalfFloatType, format: RGBAFormat, minFilter: NearestFilter, magFilter: NearestFilter };
    this.rtG = new WebGLRenderTarget(4, 4, o); this.rtA = new WebGLRenderTarget(4, 4, { minFilter: LinearFilter, magFilter: LinearFilter });
    this.quadE = new Scene(); this.quad = new Mesh(new BufferGeometry().setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)).setAttribute('uv', new Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2)), matLinea);
    this.quad.frustumCulled = false; this.quadE.add(this.quad); this.quadC = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.cache = new Map(); this.activo = null; this.cuadro = 0; this.alDibujar = this.alPerder = null;
    this.paso = this.paso.bind(this); this.tam = new Vector2(1, 1);
    this.ro = new ResizeObserver(() => { this.ajusta(); this.pinta(); });
    this.perdido = false;
    this.lienzo.addEventListener('webglcontextlost', e => { e.preventDefault(); this.perdido = true; this.alPerder?.(); });
    this.lienzo.addEventListener('webglcontextrestored', () => { this.perdido = false; this.escena.environment = entorno(r); this.pinta(); });
  }

  /* Carga (con caché) y deja el modelo en unidades de radio 1, centrado */
  async carga(url, avance) {
    const c = this.cache; let m = c.get(url);
    if (!m) { const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url, e => avance?.(e.lengthComputable ? e.loaded / e.total : 0)); m = this.prepara(gltf.scene, gltf.animations); }
    c.delete(url); c.set(url, m);   // el último usado queda al final; de los más viejos se libera la memoria
    for (const [u, x] of [...c]) { if (c.size <= 4) break; if (x !== m) this.olvida(u); }
    return m;
  }
  olvida(url) {
    const m = this.cache.get(url); if (!m || m === this.activo?.modelo) return; this.cache.delete(url);
    for (const o of m.mallas) { o.geometry.dispose(); o.userData.base?.dispose(); }
  }

  prepara(raiz, clips = []) {
    raiz.updateMatrixWorld(true);
    const caja = new Box3().setFromObject(raiz, true), t = caja.getSize(new Vector3()), k = raiz.userData.marco;
    const piezas = [], mallas = []; let id = 0, esfuerzo = false;
    raiz.traverse(o => { if (o.isMesh) mallas.push(o); });
    // Cada nodo directo de la escena es una pieza que se puede separar
    const nodos = mallas.length ? [...new Set(mallas.map(o => { let n = o; while (n.parent && n.parent !== raiz) n = n.parent; return n; }))] : [];
    const cajas = nodos.map(n => new Box3().setFromObject(n, true));
    if (clips.length) {   // si se mueve, cada pieza ocupa todo su recorrido
      const q = new AnimationMixer(raiz); clips.forEach(x => q.clipAction(x).play());
      for (let i = 1; i < 8; i++) { q.setTime(clips[0].duration * i / 8); raiz.updateMatrixWorld(true); nodos.forEach((n, j) => cajas[j].union(new Box3().setFromObject(n, true))); }
      q.stopAllAction(); q.uncacheRoot(raiz); raiz.updateMatrixWorld(true);
    }
    const marco = k ? new Box3(new Vector3(...k.slice(0, 3)), new Vector3(...k.slice(3))) : cajas.reduce((m, b) => m.union(b), caja.clone());
    const c = marco.getCenter(new Vector3()), R = marco.getSize(new Vector3()).length() / 2 || 1;
    const datos = nodos.some(n => n.userData.despiece);
    for (const [i, n] of nodos.entries()) {
      const g = new Group(); raiz.add(g); g.add(n);   // sin nombre: la animación busca las piezas por nombre y movería el grupo
      let d = new Vector3();
      if (datos) d.fromArray(n.userData.despiece || [0, 0, 0]);
      else if (nodos.length > 1) {   // sin datos: se separa a lo largo del eje dominante, desde el centro
        const k = new Box3().setFromObject(n, true).getCenter(new Vector3()).sub(c), ax = Math.abs(k.x) > Math.abs(k.y) && Math.abs(k.x) > Math.abs(k.z) ? 'x' : Math.abs(k.y) > Math.abs(k.z) ? 'y' : 'z';
        d[ax] = k[ax] * 1.25;
      }
      piezas.push({ g, d, nombre: n.name, caja: cajas[i] });
    }
    for (const o of mallas) {
      id++; const verde = /^verde/.test(o.material?.name || ''), clave = verde ? -id : id;
      o.userData.base = o.material; o.material.envMapIntensity = 1; if (o.material.side !== undefined && raiz.userData.dosCaras) o.material.side = DoubleSide;
      o.userData.conEsfuerzo = !!o.geometry.attributes._esfuerzo; esfuerzo ||= o.userData.conEsfuerzo;
      o.onBeforeRender = (r, s, k, g, mat) => { if (mat === matG) { matG.uniforms.id.value = clave; matG.uniformsNeedUpdate = true; } };
    }
    const cont = new Group(), centro = new Group(); cont.add(centro); centro.add(raiz); centro.scale.setScalar(1 / R); raiz.position.sub(c);
    // esquinas de cada pieza, para encuadrar el despiece completo
    cont.updateMatrixWorld(true); const total = new Box3();
    for (const p of piezas) { const b = p.caja; b.min.sub(c).divideScalar(R); b.max.sub(c).divideScalar(R); p.dn = p.d.clone().divideScalar(R); p.esq = ESQUINAS.map(([i, j, k]) => new Vector3(i ? b.max.x : b.min.x, j ? b.max.y : b.min.y, k ? b.max.z : b.min.z)); for (const q of p.esq) total.expandByPoint(q.clone().add(p.dn)); }
    // una muestra de puntos de la superficie, para encuadrar la vista inicial
    const n = mallas.reduce((s, o) => s + o.geometry.attributes.position.count, 0), salto = Math.max(1, Math.floor(n / 40000)), puntos = [], v = new Vector3();
    for (const o of mallas) { const q = o.geometry.attributes.position; for (let i = 0; i < q.count; i += salto) { v.fromBufferAttribute(q, i).applyMatrix4(o.matrixWorld); puntos.push(v.x, v.y, v.z); } }
    const Rt = total.isEmpty() ? 1 : total.getSize(new Vector3()).length() / 2;
    const mix = clips.length ? new AnimationMixer(raiz) : null, acc = mix ? clips.map(k => mix.clipAction(k)) : [];
    const cc = caja.getCenter(new Vector3()).sub(c).divideScalar(R), suelo = ((raiz.userData.piso ?? caja.min.y) - c.y) / R;
    return { cont, raiz, piezas, mallas, puntos: new Float32Array(puntos), R, suelo, cc, medidas: [t.x * 1000, t.y * 1000, t.z * 1000], media: t.clone().divideScalar(2 * R), Rt, mix, acc, dur: clips[0]?.duration || 0, esfuerzo, separable: piezas.length > 1 };
  }

  /* Muestra un modelo dentro de un contenedor */
  /* Distancia para que la pieza entre completa, con algo de aire, en su vista inicial. Es la misma en la portada y en vivo */
  margenPara(m, az, elev) {
    const k = Math.tan(FOV * RAD / 2) * .94, a = az * RAD, e = elev * RAD, z = new Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)), x = new Vector3(Math.cos(a), 0, -Math.sin(a)), y = z.clone().cross(x), p = m.puntos;
    let d = 0; for (let i = 0; i < p.length; i += 3) { const u = Math.abs(p[i] * x.x + p[i + 2] * x.z), v = Math.abs(p[i] * y.x + p[i + 1] * y.y + p[i + 2] * y.z), w = p[i] * z.x + p[i + 1] * z.y + p[i + 2] * z.z; d = Math.max(d, w + Math.max(u, v) / k); }
    return Math.max(MARGEN, d * Math.sin(FOV * RAD / 2));
  }
  monta(el, modelo, { az = -34, elev = 22, modo = 'solido', margen = 0 } = {}) {
    margen ||= this.margenPara(modelo, az, elev);
    if (this.activo) { this.ro.unobserve(this.activo.el); this.mundo.clear(); }
    this.activo = { el, modelo, az, elev, azT: az, elT: elev, az0: az, el0: elev, zoom: 1, zoomT: 1, sep: 0, sepT: 0, modo, modoAnt: modo, barrido: 1, mover: false, t: 0, vaiven: false, tv: 0, margen, cot: 0, cotT: 0 };
    this.mundo.add(modelo.cont); el.append(this.lienzo); this.ro.observe(el); this.ajusta(); this.aplica(); this.pinta(true);
  }
  desmonta() { if (!this.activo) return; cancelAnimationFrame(this.cuadro); this.cuadro = 0; this.ro.unobserve(this.activo.el); this.mundo.clear(); this.lienzo.remove(); this.activo = null; }

  ajusta() {
    const a = this.activo; if (!a) return; const w = a.el.clientWidth || 1, h = a.el.clientHeight || 1, dpr = Math.min(devicePixelRatio || 1, 2);
    if (this.tam.x === w && this.tam.y === h && this.dpr === dpr) return;
    this.tam.set(w, h); this.dpr = dpr; this.r.setPixelRatio(dpr); this.r.setSize(w, h, false);
    const s = Math.min(2, 2.6 / dpr); this.rtG.setSize(Math.round(w * dpr * s), Math.round(h * dpr * s)); this.rtA.setSize(Math.round(w * dpr * .75), Math.round(h * dpr * .75)); this.escG = s;
  }

  aplica() {   // posición de piezas, animación y cámara
    const a = this.activo, m = a.modelo;
    for (const p of m.piezas) p.g.position.copy(p.d).multiplyScalar(a.sep);
    if (m.mix) { for (const k of m.acc) { if (!k.isRunning()) k.play(); } m.mix.setTime(a.t % (m.dur || 1)); }
    const asp = this.tam.x / this.tam.y, fv = asp >= 1 ? FOV * RAD : 2 * Math.atan(Math.tan(FOV * RAD / 2) / asp);
    const e = clamp(a.sep, 0, 1), Rr = lerp(1, Math.max(1, m.Rt), e), az = a.az * RAD, el = a.elev * RAD, c = new Vector3(), tv = Math.tan(fv / 2), th = tv * asp;
    let d = a.margen / Math.sin(FOV * RAD / 2);
    if (e > 0) { const f = encuadra(m.piezas.flatMap(p => p.esq.map(q => q.clone().addScaledVector(p.dn, e))), az, el, th * .9, tv * .86), s = suave(e); d = lerp(d, Math.max(f.d, d * .9), s); c.lerp(f.c, s); }
    if (a.cot > 0) { const x = m.media.x + COTA * 1.5, y = m.media.y + .03, z = m.media.z + COTA * 1.5, f = encuadra(ESQUINAS.map(([i, j, k]) => new Vector3(i ? x : -x, j ? y : -y, k ? z : -z).add(m.cc)), az, el, th * .97, tv * .97), s = suave(a.cot); d = lerp(d, Math.max(f.d, d), s); c.lerp(f.c, s); }
    d /= a.zoom;
    this.piso.position.set(m.cc.x, m.suelo - .004, m.cc.z); matPiso.uniforms.m.value.set(m.media.x, m.media.z); matPiso.uniforms.k.value = clamp(el / .12, 0, 1) * (1 - .45 * e);
    this.cam.fov = fv / RAD; this.cam.aspect = asp; this.cam.near = Math.max(.02, d - 4 * Math.max(1, Rr)); this.cam.far = d + 4 * Math.max(1, Rr);
    this.cam.position.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(d).add(c); this.cam.lookAt(c); this.cam.updateProjectionMatrix(); this.cam.updateMatrixWorld();
  }

  paso(ts) {
    this.cuadro = 0; const a = this.activo; if (!a || this.perdido) return; const dt = Math.min(.05, (ts - (this.ts || ts)) / 1000); this.ts = ts; let vivo = false;
    const k = 1 - Math.exp(-dt * 11);
    if (a.vaiven && !a.tocado) { a.tv += dt; a.azT = a.az0 + Math.sin(a.tv * .55) * 13; if (a.tv > 2 * Math.PI / .55 * 2) { a.vaiven = false; a.azT = a.az0; } vivo = true; }
    for (const [x, y, eps] of [['az', 'azT', .01], ['elev', 'elT', .01], ['zoom', 'zoomT', .0005], ['sep', 'sepT', .0005], ['cot', 'cotT', .0005]]) { const f = a[y] - a[x]; if (Math.abs(f) > eps) { a[x] += f * k; vivo = true; } else a[x] = a[y]; }
    if (a.barrido < 1) { a.barrido = Math.min(1, a.barrido + dt / .95); vivo = true; }
    if (a.mover) { a.t += dt; vivo = true; }
    this.aplica(); this.dibuja(); if (vivo) this.pinta(); else this.ts = 0;
  }
  pinta(ya) { if (ya && this.activo) { this.aplica(); this.dibuja(); } if (!this.cuadro && this.activo && !this.dormido) this.cuadro = requestAnimationFrame(this.paso); }
  duerme(si) { this.dormido = si; if (!si) { this.ts = 0; this.pinta(); } else { cancelAnimationFrame(this.cuadro); this.cuadro = 0; } }

  capa(modo) {   // dibuja la escena completa en un modo
    const { r, activo: a } = this, m = a.modelo;
    if (modo === 'plano') { matLinea.uniforms.g.value = this.rtG.texture; matLinea.uniforms.px.value.set(1 / this.rtG.width, 1 / this.rtG.height); matLinea.uniforms.grosor.value = this.escG * Math.max(1, this.dpr * .62); this.quad.material = matLinea; r.render(this.quadE, this.quadC); return; }
    const E = modo === 'esfuerzos';
    for (const o of m.mallas) o.material = E ? (o.userData.conEsfuerzo ? (this.mE ||= materialEsfuerzo()) : matFantasma) : o.userData.base;
    r.render(this.escena, this.cam);
    matMultiplica.uniforms.a.value = this.rtA.texture; matMultiplica.uniforms.g.value = this.rtG.texture; matMultiplica.uniforms.px.value.set(1 / this.rtA.width, 1 / this.rtA.height); matMultiplica.uniforms.fuerza.value = E ? .75 : .95;
    this.quad.material = matMultiplica; r.render(this.quadE, this.quadC);
  }

  dibuja() {
    const { r, activo: a } = this; if (!a) return; const env = this.escena.environment;
    // 1. normales, profundidad e identidad de pieza
    r.setRenderTarget(this.rtG); r.setClearColor(0, 0); r.clear(); this.piso.visible = false; this.escena.overrideMaterial = matG; this.escena.environment = null; r.render(this.escena, this.cam); this.escena.overrideMaterial = null; this.escena.environment = env; this.piso.visible = true;
    // 2. sombra de contacto
    if (a.modo !== 'plano' || a.barrido < 1) { const f = Math.tan(this.cam.fov * RAD / 2); matAO.uniforms.g.value = this.rtG.texture; matAO.uniforms.tanF.value.set(f * this.cam.aspect, f); this.quad.material = matAO; r.setRenderTarget(this.rtA); r.render(this.quadE, this.quadC); }
    // 3. imagen final, con barrido entre modos
    r.setRenderTarget(null); r.setScissorTest(false); r.clear();
    if (a.barrido < 1 && a.modoAnt !== a.modo) {
      const x = Math.round(this.tam.x * (a.barrido < .5 ? 4 * a.barrido ** 3 : 1 - (-2 * a.barrido + 2) ** 3 / 2)); r.setScissorTest(true);
      r.setScissor(0, 0, x, this.tam.y); if (x > 0) this.capa(a.modo); r.setScissor(x, 0, this.tam.x - x, this.tam.y); if (x < this.tam.x) this.capa(a.modoAnt); r.setScissorTest(false); this.xBarrido = x;
    } else { this.capa(a.modo); this.xBarrido = null; }
    this.alDibujar?.(this);
  }

  /* ---- órdenes ---- */
  modo(m, sinBarrido) { const a = this.activo; if (!a || a.modo === m) return; a.modoAnt = a.modo; a.modo = m; a.barrido = sinBarrido ? 1 : 0; this.pinta(); }
  separa(v, ya) { const a = this.activo; if (!a) return; a.sepT = v; if (ya) a.sep = v; this.pinta(); }
  mide(si) { const a = this.activo; if (!a) return; a.cotT = si ? 1 : 0; this.pinta(); }
  mueve(si) { const a = this.activo; if (!a) return; a.mover = si; this.pinta(); }
  gira(dx, dy) { const a = this.activo; if (!a) return; a.tocado = true; a.azT += dx; a.elT = clamp(a.elT + dy, -30, 88); this.pinta(); }
  vista(az, el) { const a = this.activo; if (!a) return; a.tocado = true; az += Math.round((a.azT - az) / 360) * 360; a.azT = az; a.elT = el; this.pinta(); }
  inicio() { const a = this.activo; if (!a) return; this.vista(a.az0, a.el0); a.zoomT = 1; }
  acerca(f) { const a = this.activo; if (!a) return; a.zoomT = clamp(a.zoomT * f, .7, 5); this.pinta(); }
  vaiven(si) { const a = this.activo; if (!a) return; a.vaiven = si; a.tv = 0; this.pinta(); }

  /* Punto del modelo (unidades del mundo) a píxeles del visor */
  proyecta(v) { const p = v.clone().project(this.cam); return [(p.x + 1) / 2 * this.tam.x, (1 - p.y) / 2 * this.tam.y, p.z]; }

  /* Cotas generales: tres aristas de la caja, las que no tapan la pieza */
  cotas() {
    const a = this.activo, m = a.modelo, h = m.media, cam = this.cam.position, q = COTA, out = [];
    const sx = cam.x >= 0 ? 1 : -1, sz = cam.z >= 0 ? 1 : -1, arriba = cam.y >= -.2, y = arriba ? -h.y : h.y;
    const V = (x, yy, z) => new Vector3(x, yy, z), P = v => this.proyecta(v.clone().add(m.cc));
    out.push({ mm: m.medidas[0], a: V(-h.x, y, sz * h.z), b: V(h.x, y, sz * h.z), n: V(0, 0, sz * q) });
    out.push({ mm: m.medidas[2], a: V(sx * h.x, y, -h.z), b: V(sx * h.x, y, h.z), n: V(sx * q, 0, 0) });
    // altura: la arista vertical que queda en el contorno
    let mejor = null; const c0 = P(V(0, 0, 0))[0];
    for (const [x, z] of [[-sx, sz], [sx, -sz]]) { const p = P(V(x * h.x, 0, z * h.z)); if (!mejor || Math.abs(p[0] - c0) > Math.abs(mejor.p[0] - c0) + 4) mejor = { p, x, z }; }
    const n = mejor.x === -sx ? V(-sx * q, 0, 0) : V(0, 0, -sz * q);
    out.push({ mm: m.medidas[1], a: V(mejor.x * h.x, -h.y, mejor.z * h.z), b: V(mejor.x * h.x, h.y, mejor.z * h.z), n });
    return out.map(k => ({ mm: k.mm, p: [k.a, k.b, k.a.clone().add(k.n), k.b.clone().add(k.n)].map(P) }));
  }

  captura(lado = 1200, tipo = 'image/webp', calidad = .86) {   // portada cuadrada con fondo transparente
    this.tam.set(lado / 2, lado / 2); this.dpr = 2; this.r.setPixelRatio(2); this.r.setSize(lado / 2, lado / 2, false);
    this.rtG.setSize(lado * 1.5, lado * 1.5); this.rtA.setSize(lado, lado); this.escG = 1.5; this.aplica(); this.dibuja();
    const k = document.createElement('canvas'); k.width = k.height = lado; const x = k.getContext('2d'); x.drawImage(this.lienzo, 0, 0, lado, lado); this.tam.set(0, 0); this.ajusta(); this.pinta(true);
    const q = x.getImageData(0, 0, lado, lado), p = q.data, orilla = lado * .16;   // la sombra del piso se desvanece antes del borde: la imagen no termina en una línea
    for (let i = 0, y = 0; y < lado; y++) for (let c = 0; c < lado; c++, i += 4) { const m = Math.min(c, y, lado - 1 - c, lado - 1 - y); if (m < orilla && p[i + 3] < 250 && p[i] + p[i + 1] + p[i + 2] < 60) { const f = m / orilla; p[i + 3] *= f * f * (3 - 2 * f); } }
    x.putImageData(q, 0, 0); return new Promise(ok => k.toBlob(ok, tipo, calidad));
  }
}
export function crea() { return new Motor(); }
