/* Visor 3D: el espacio de los prototipos.
   Primero se ve la portada (una imagen). El 3D se descarga solo cuando hace falta:
   en computadora, al llegar al proyecto; en celular, al tocar "Girar en 3D".
   Hay un solo lienzo, que se muda al visor en uso. */
const V = '20261226', NS = 'http://www.w3.org/2000/svg';
const MOTOR = new URL(`./visor-motor.min.js?v=${V}`, import.meta.url).href;
const $ = (s, c = document) => c.querySelector(s), $$ = (s, c = document) => [...c.querySelectorAll(s)];
const raiz = document.documentElement, quieto = matchMedia('(prefers-reduced-motion: reduce)');
const comodo = matchMedia('(min-width:1024px) and (hover:hover) and (pointer:fine)');
const visores = new Map(), aLaVista = new Map();
let motor = null, pidiendo = null, actual = null, turno = 0;

const puede3D = (() => { try { const g = document.createElement('canvas').getContext('webgl2'); g?.getExtension('WEBGL_lose_context')?.loseContext(); return !!g; } catch { return false; } })();
export const ahorra = () => !puede3D || !!navigator.connection?.saveData;
export const solo = () => comodo.matches && !ahorra();   // en computadora se enciende sin tocar nada
const traeMotor = () => {
  if (motor?.perdido) motor = pidiendo = null;   // el equipo le quitó la memoria al 3D y no la devolvió: se empieza con uno nuevo
  return (pidiendo ||= import(MOTOR).then((m) => { motor = m.crea(); motor.alDibujar = alDibujar; motor.alPerder = () => actual?.suelta(); gestos(motor.lienzo); return motor; }).catch((e) => { pidiendo = null; throw e; }));
};
const el = (tag, clase, html, attrs) => { const e = document.createElement(tag); if (clase) e.className = clase; if (html) e.innerHTML = html; for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
export const medida = (v) => String(v >= 100 || Math.abs(v - Math.round(v)) < .15 ? Math.round(v) : Math.round(v * 10) / 10).replace('.', ',');   // un disco de 70 se lee 70, no 69,9
const icono = (id) => `<svg class="ic" aria-hidden="true"><use href="#${id}"/></svg>`;

class Visor {
  constructor(fig) {
    this.fig = fig; this.d = fig.dataset; this.escena = $('.visor-escena', fig); this.nombre = this.d.nombre || 'la pieza';
    this.modo = this.d.modo || 'solido'; this.sep = 0; this.vivo = this.conCotas = this.moviendo = false; this.boton = $('.visor-girar', fig); visores.set(fig, this);
    if (!puede3D) { fig.classList.add('sin-3d'); return; }
    this.boton?.addEventListener('click', () => this.activa().then((ok) => {
      const a = document.activeElement; if (ok && (!a || a === document.body || fig.contains(a))) this.escena.focus({ preventScroll: true });   // si la persona ya está en otra parte, no se le quita el cursor
    }));
    if ('barra' in this.d) this.arma();
    this.escena.addEventListener('keydown', (e) => this.tecla(e));
    ra(this);
  }

  arma() {   // herramientas, como el cajetín de un plano
    const b = el('div', 'visor-barra', '', { role: 'group', 'aria-label': `Herramientas de ${this.nombre}` });
    const modos = (this.d.modos || 'solido:Sólido,plano:Plano').split(',').map((x) => x.split(':'));
    const g = el('div', 'visor-modos', modos.map(([m, t]) => `<button type="button" data-modo="${m}" aria-pressed="${m === this.modo}">${t}</button>`).join(''), { role: 'group', 'aria-label': 'Cómo verlo' });
    g.addEventListener('click', (e) => { const x = e.target.closest('[data-modo]'); if (x) this.pideModo(x.dataset.modo); }); b.append(g);
    if (+this.d.piezas > 1) {
      const id = `sep-${this.fig.id}`, s = el('div', 'visor-separa', `<label for="${id}">Separar</label><input id="${id}" type="range" min="0" max="100" value="0" aria-label="Separar las piezas">`);
      this.rango = $('input', s); this.rango.addEventListener('input', () => this.pideSeparar(this.rango.value / 100)); b.append(s);
    }
    const alterna = (ico, texto, fn) => { const x = el('button', '', `${icono(ico)}<span>${texto}</span>`, { type: 'button', 'aria-pressed': 'false' }); x.addEventListener('click', fn); b.append(x); return x; };
    if ('anima' in this.d) this.bMover = alterna('i-mover', 'Mover', () => this.pideMover(!this.moviendo));
    this.bCotas = alterna('i-regla', 'Medidas', () => this.pideCotas(!this.conCotas));
    const x = el('div', 'visor-extra'), boton = (ico, texto, fn) => { const q = el('button', '', icono(ico), { type: 'button', 'aria-label': texto }); q.addEventListener('click', fn); x.append(q); return q; };
    boton('i-giro-i', 'Girar a la izquierda', () => this.gira(-45)); boton('i-giro-d', 'Girar a la derecha', () => this.gira(45));
    this.bPantalla = boton('i-pantalla', 'Ver en pantalla completa', () => this.completa(!this.fig.classList.contains('es-completa')));
    b.append(x); this.barra = b; this.escena.after(b);
  }

  /* Trae el 3D a este visor. discreto: sin avisos, para cargas que nadie pidió */
  activa({ discreto = false } = {}) {
    if (this.vivo) return Promise.resolve(true);
    if (!puede3D) return Promise.resolve(false);
    if (!discreto) { this.pedido = true; this.fig.classList.add('cargando'); this.avisa(''); }   // alguien lo pidió: si falla, se le avisa
    this.yo = ++turno;   // manda el último que se pidió, aunque ya estuviera cargando
    if (this.pend) return this.pend;
    this.fig.classList.remove('fallo');
    return (this.pend = (async () => {
      try {
        const m = await traeMotor(), modelo = await m.carga(this.d.modelo, (p) => this.fig.style.setProperty('--carga', p.toFixed(2)));
        if (this.yo !== turno) { this.reinicia(); return false; }
        if (actual && actual !== this) actual.suelta();
        actual = this; this.vivo = true;
        m.monta(this.escena, modelo, { az: +(this.d.az || -34), elev: +(this.d.el || 22), modo: this.modoActual(), margen: +this.d.margen || 0 });
        m.lienzo.setAttribute('aria-label', `Modelo 3D: ${this.nombre}`); this.fijaTacto();
        if (this.sep) m.separa(this.sep, true); if (this.conCotas) m.mide(true);
        for (const [k, v] of [['tabindex', '0'], ['role', 'group'], ['aria-label', `Modelo 3D de ${this.nombre}. Flechas para girarlo, más y menos para acercarlo.`]]) this.escena.setAttribute(k, v);
        const enBoton = document.activeElement === this.boton; this.fig.classList.add('vivo', 'usado'); if (enBoton) this.escena.focus({ preventScroll: true });   // el botón se esconde: el foco pasa a la pieza
        if ('vaiven' in this.d && !quieto.matches) m.vaiven(true);
        this.pintaCotas(); return true;
      } catch (e) { console.error(e); this.reinicia(); if (this.pedido) { this.fig.classList.add('fallo'); this.avisa('No se pudo cargar el 3D. Revisa tu conexión y vuelve a intentarlo.'); } return false; }
      finally { this.fig.classList.remove('cargando'); this.pend = null; this.pedido = false; }
    })());
  }
  suelta() {
    if (this.fig.classList.contains('es-completa')) this.completa(false);
    this.vivo = false; this.fig.classList.remove('vivo', 'tocado', 'arrastrando'); for (const k of ['tabindex', 'role', 'aria-label']) this.escena.removeAttribute(k);
    this.reinicia(); this.pintaCotas(); if (actual === this) { actual = null; motor?.desmonta(); }
  }
  reinicia() {   // sin 3D queda la foto: los botones vuelven a decir lo que se ve en ella
    this.sep = 0; this.moviendo = this.conCotas = false; if (!this.d.fase) this.modo = this.d.modo || 'solido';
    this.pintaModo(); this.pintaRango(); this.pintaMover(); this.bCotas?.setAttribute('aria-pressed', 'false');
  }
  avisa(t) { (this.aviso ||= this.escena.appendChild(el('p', 'visor-aviso', '', { role: 'status' }))).textContent = t; }
  modoActual() { return this.d.fase || this.modo; }
  toca() { this.fig.classList.add('tocado'); if (motor?.activo) motor.activo.tocado = true; }

  /* Órdenes: cualquiera de ellas despierta el visor */
  orden(fn) { return this.activa().then((ok) => { if (ok) { fn(motor); this.pintaCotas(); } return ok; }); }
  gira(g) { return this.orden((m) => { this.toca(); m.gira(-g, 0); }); }
  pideModo(m) { this.modo = m; this.pintaModo(); return this.orden((q) => q.modo(m, quieto.matches)); }
  pintaModo() { if (this.barra) $$('[data-modo]', this.barra).forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.modo === this.modo))); }
  pideSeparar(v) { this.sep = v; this.pintaRango(); const quita = v > 0 && this.conCotas; if (quita) { this.conCotas = false; this.bCotas?.setAttribute('aria-pressed', 'false'); } return this.orden((m) => { m.separa(v); if (quita) m.mide(false); }); }
  pideMover(si) { this.moviendo = si; this.pintaMover(); return this.orden((m) => m.mueve(si)); }
  pideCotas(si) { this.conCotas = si; this.bCotas?.setAttribute('aria-pressed', String(si)); return this.orden((m) => { if (si && this.sep) { this.sep = 0; this.pintaRango(); m.separa(0); } m.mide(si); }); }
  pintaRango() { if (this.rango) { this.rango.value = Math.round(this.sep * 100); this.rango.style.setProperty('--v', this.sep); } }
  pintaMover() { if (!this.bMover) return; this.bMover.setAttribute('aria-pressed', String(this.moviendo)); $('span', this.bMover).textContent = this.moviendo ? 'Parar' : 'Mover'; }

  /* Medidas generales, dibujadas en SVG para que siempre salgan nítidas */
  pintaCotas() {
    this.fig.classList.toggle('midiendo', !!(this.vivo && this.conCotas));
    if (!this.vivo || !this.conCotas || this.sep > .02) { this.svg?.remove(); return; }
    const s = (this.svg ||= (() => { const x = document.createElementNS(NS, 'svg'); x.setAttribute('class', 'visor-cotas'); x.setAttribute('aria-hidden', 'true'); for (let i = 0; i < 3; i++) { const g = document.createElementNS(NS, 'g'); g.innerHTML = '<path/><path class="fl"/><text text-anchor="middle" dominant-baseline="central"></text>'; x.append(g); } return x; })());
    if (!s.isConnected) this.escena.append(s); const n = (v) => v.toFixed(1);
    motor.cotas().forEach((c, i) => {
      const g = s.children[i], [a, b, a2, b2] = c.p, dx = b2[0] - a2[0], dy = b2[1] - a2[1], L = Math.hypot(dx, dy) || 1, u = [dx / L, dy / L];
      g.style.opacity = L < 30 ? 0 : 1;
      const aux = (p, q) => { const k = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, d = [(q[0] - p[0]) / k, (q[1] - p[1]) / k]; return `M${n(p[0] + d[0] * 5)} ${n(p[1] + d[1] * 5)}L${n(q[0] + d[0] * 6)} ${n(q[1] + d[1] * 6)}`; };
      const txt = `${medida(c.mm)} mm`, mx = (a2[0] + b2[0]) / 2, my = (a2[1] + b2[1]) / 2, largo = txt.length * 4 + 8, corta = L < largo * 2 + 34, hueco = corta ? 0 : largo, sx = Math.sign((a2[0] - a[0]) * -u[1] + (a2[1] - a[1]) * u[0]) || 1, fx = corta ? -u[1] * 15 * sx : 0, fy = corta ? u[0] * 15 * sx : 0;   // si no cabe en la línea, el número va afuera
      g.children[0].setAttribute('d', `${aux(a, a2)}${aux(b, b2)}M${n(a2[0])} ${n(a2[1])}L${n(mx - u[0] * hueco)} ${n(my - u[1] * hueco)}M${n(mx + u[0] * hueco)} ${n(my + u[1] * hueco)}L${n(b2[0])} ${n(b2[1])}`);
      const f = (p, k) => `M${n(p[0])} ${n(p[1])}l${n(k * u[0] * 9 - u[1] * 2.6)} ${n(k * u[1] * 9 + u[0] * 2.6)}l${n(u[1] * 5.2)} ${n(-u[0] * 5.2)}z`; g.children[1].setAttribute('d', f(a2, 1) + f(b2, -1));
      let r = Math.atan2(dy, dx) * 180 / Math.PI; if (r > 90) r -= 180; if (r < -90) r += 180;
      const t = g.children[2]; if (t.textContent !== txt) t.textContent = txt; t.setAttribute('transform', `translate(${n(mx + fx)} ${n(my + fy)}) rotate(${n(r)})`);
    });
  }

  tecla(e) {
    if (e.target !== this.escena || !this.vivo || e.ctrlKey || e.metaKey || e.altKey) return;
    const f = { ArrowLeft: () => motor.gira(15, 0), ArrowRight: () => motor.gira(-15, 0), ArrowUp: () => motor.gira(0, 10), ArrowDown: () => motor.gira(0, -10), '+': () => motor.acerca(1.2), '-': () => motor.acerca(1 / 1.2), Home: () => motor.inicio() }[e.key];
    if (f) { e.preventDefault(); this.toca(); f(); }
  }

  fijaTacto() { if (motor) motor.lienzo.style.touchAction = this.fig.classList.contains('es-completa') ? 'none' : 'pan-y'; }
  completa(si, porAtras = false) {
    const f = this.fig, b = this.bPantalla; if (si === f.classList.contains('es-completa')) return;
    if (si) {   // el botón atrás del celular cierra la pantalla completa en vez de salir de la página
      history.pushState({ visor: f.id }, ''); this.atras = () => { if (history.state?.visor !== f.id) this.completa(false, true); }; addEventListener('popstate', this.atras);
    } else { removeEventListener('popstate', this.atras); if (!porAtras) history.back(); }
    if (si) { this.hueco = el('div'); this.hueco.style.height = `${f.offsetHeight}px`; f.before(this.hueco); this.y = scrollY; } else { this.hueco?.remove(); if (motor?.activo) motor.activo.zoomT = 1; }
    f.classList.toggle('es-completa', si); raiz.classList.toggle('visor-abierto', si);
    let n = f; while (n && n !== document.body) { for (const h of n.parentElement.children) if (h !== n && !['SCRIPT', 'STYLE'].includes(h.tagName)) { if (si) { h.dataset.eraInerte = h.inert ? '1' : ''; h.inert = true; } else if ('eraInerte' in h.dataset) { h.inert = h.dataset.eraInerte === '1'; delete h.dataset.eraInerte; } } n = n.parentElement; }
    if (b) { b.innerHTML = icono(si ? 'i-cerrar' : 'i-pantalla'); b.setAttribute('aria-label', si ? 'Salir de pantalla completa' : 'Ver en pantalla completa'); }
    if (si) { this.salir = (e) => { if (e.key === 'Escape') this.completa(false); }; addEventListener('keydown', this.salir); } else { removeEventListener('keydown', this.salir); scrollTo({ top: this.y, behavior: 'instant' }); }
    this.activa().then(() => { this.fijaTacto(); motor?.ajusta(); motor?.pinta(); (si ? this.escena : b)?.focus({ preventScroll: true }); });
  }
}

function alDibujar(m) {
  const v = actual; if (!v) return; if (v.conCotas) v.pintaCotas();
  const b = $('.barre', v.fig); if (b) { b.style.animation = m.xBarrido != null ? 'none' : ''; b.style.opacity = m.xBarrido != null ? 1 : ''; b.style.transform = m.xBarrido != null ? `translateX(${m.xBarrido}px)` : ''; }
}

/* ---------- Gestos: arrastrar gira; en celular, deslizar hacia arriba o abajo sigue moviendo la página ---------- */
function gestos(c) {
  const dedos = new Map(); let dist = 0; const grande = () => actual?.fig.classList.contains('es-completa');
  c.addEventListener('pointerdown', (e) => { if (e.button) return; dedos.set(e.pointerId, [e.clientX, e.clientY]); c.setPointerCapture(e.pointerId); actual?.toca(); actual?.fig.classList.add('arrastrando'); dist = 0; });
  c.addEventListener('pointermove', (e) => {
    const p = dedos.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; p[0] = e.clientX; p[1] = e.clientY;
    if (dedos.size === 2) { const [a, b] = [...dedos.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (dist) motor.acerca(d / dist); dist = d; return; }
    motor.gira(-dx * .42, e.pointerType === 'mouse' || grande() ? dy * .32 : 0);
  });
  const fin = (e) => { dedos.delete(e.pointerId); dist = 0; if (!dedos.size) actual?.fig.classList.remove('arrastrando'); };
  c.addEventListener('pointerup', fin); c.addEventListener('pointercancel', fin);
  c.addEventListener('wheel', (e) => { if (!grande()) return; e.preventDefault(); motor.acerca(Math.exp(-e.deltaY * .0016)); }, { passive: false });
  c.addEventListener('dblclick', () => motor.inicio());
}

/* ---------- En computadora, el 3D despierta al llegar ---------- */
let reloj = 0;
function elige() {
  if (actual?.fig.classList.contains('es-completa')) return;
  if (actual && (aLaVista.get(actual.fig) || 0) < .06) actual.suelta();
  if (!comodo.matches || ahorra()) return;
  let mejor = null, area = .5; aLaVista.forEach((r, f) => { if (r > area && 'auto' in f.dataset) { area = r; mejor = f; } });
  if (mejor && (!actual || (aLaVista.get(actual.fig) || 0) < .35)) visores.get(mejor)?.activa({ discreto: true });
}
function vigila() {
  if (!puede3D || !('IntersectionObserver' in window)) return;
  const io = new IntersectionObserver((es) => { es.forEach((e) => aLaVista.set(e.target, e.intersectionRatio)); clearTimeout(reloj); reloj = setTimeout(elige, 260); }, { threshold: [0, .06, .2, .35, .5, .65, .8, 1] });
  visores.forEach((v, f) => {
    io.observe(f);
    f.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse' && comodo.matches && !ahorra() && !v.vivo && 'auto' in f.dataset) { clearTimeout(reloj); reloj = setTimeout(() => v.activa({ discreto: true }), 180); } });
  });
  document.addEventListener('visibilitychange', () => motor?.duerme(document.hidden));
}

/* ---------- Realidad aumentada: solo aparece en los celulares que pueden ---------- */
async function ra(v) {
  if (!v.barra || !('barra' in v.d)) return;
  const a = document.createElement('a');
  if (v.d.usdz && a.relList?.supports?.('ar')) {   // iPhone y iPad
    const c = el('div', 'visor-ra', '<span>Ver en tu mesa</span>'); a.rel = 'ar'; a.href = `${v.d.usdz}#allowsContentScaling=0`; a.innerHTML = '<img src="/assets/img/ra.svg" width="20" height="20" alt="Ver en tu mesa con la cámara">'; c.prepend(a); v.barra.append(c); return;
  }
  try { if (!(await navigator.xr?.isSessionSupported?.('immersive-ar'))) return; } catch { return; }
  const b = el('button', 'visor-ra', `${icono('i-ra')}<span>Ver en tu mesa</span>`, { type: 'button' }); b.addEventListener('click', () => abreRa(v)); v.barra.append(b);
}
async function abreRa(v) {   // Android con ARCore
  const d = el('dialog', 'ra', `<model-viewer alt="Modelo 3D de ${v.nombre}" ar ar-modes="webxr" ar-scale="fixed" camera-controls touch-action="pan-y" disable-zoom interaction-prompt="none" camera-orbit="-34deg 68deg auto" shadow-intensity="1" exposure="1.1"><button class="btn" slot="ar-button" style="position:absolute;left:16px;right:16px;bottom:16px;width:auto"><span>Abrir la cámara</span></button></model-viewer><div class="ra-pie"><p>Apunta al piso o a una mesa y mueve el celular despacio. La pieza aparece en su tamaño real.</p><button class="btn btn-2" type="button"><span>Cerrar</span></button></div>`);
  document.body.append(d); d.showModal(); $('.btn-2', d).addEventListener('click', () => d.close()); d.addEventListener('close', () => d.remove());
  self.ModelViewerElement = self.ModelViewerElement || {}; self.ModelViewerElement.meshoptDecoderLocation ||= '/assets/js/meshopt_decoder.js';
  try { await import(`/assets/js/model-viewer.min.js?v=${V}`); $('model-viewer', d).src = v.d.modelo; } catch { $('p', d).textContent = 'No se pudo abrir la realidad aumentada. Revisa tu conexión.'; }
}

export const de = (fig) => visores.get(fig);
export const revisa = () => { clearTimeout(reloj); reloj = setTimeout(elige, 60); };
export function init() {
  $$('[data-visor]').forEach((f) => { if (!visores.has(f)) new Visor(f); });
  const v = () => setTimeout(vigila, 150); if (document.readyState === 'complete') v(); else addEventListener('load', v, { once: true });
}
