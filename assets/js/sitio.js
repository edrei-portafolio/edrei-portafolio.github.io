/* Edrei · comportamiento del sitio: navegación, portada, pasos y contacto.
   El visor 3D vive en visor.js y el motor 3D (pesado) solo se descarga cuando hace falta. */
import * as visor from './visor.js?v=20261224';

const CFG = Object.assign({ nombre: 'Edrei', whatsapp: '', correo: '', foto: '', redes: {} }, window.EJEZ_CONFIG || {});
const $ = (s, c = document) => c.querySelector(s), $$ = (s, c = document) => [...c.querySelectorAll(s)];
const raiz = document.documentElement, quieto = matchMedia('(prefers-reduced-motion: reduce)'), pc = matchMedia('(min-width:1024px)');
const numero = String(CFG.whatsapp || '').replace(/\D/g, '');
const wa = (t) => `https://wa.me/${numero}?text=${encodeURIComponent(t)}`;
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------- Datos de config.js ---------- */
function datos() {
  $$('[data-anio]').forEach((e) => { e.textContent = new Date().getFullYear(); });
  $$('[data-necesita]').forEach((e) => { e.hidden = !CFG[e.dataset.necesita]; });
  $$('[data-correo]').forEach((a) => { if (CFG.correo) { a.textContent = CFG.correo; a.href = `mailto:${CFG.correo}`; } });
  const pie = $('[data-pie-contacto]'); if (!pie) return;
  const pon = (t, href) => { const li = document.createElement('li'), a = document.createElement('a'); a.textContent = t; a.href = href; if (/^http/.test(href)) { a.target = '_blank'; a.rel = 'noopener'; } li.append(a); pie.append(li); };
  if (numero) pon('WhatsApp', wa(`Hola, ${CFG.nombre}. Quiero información sobre tus servicios.`));
  if (CFG.correo) pon(CFG.correo, `mailto:${CFG.correo}`);
  for (const [k, t] of [['linkedin', 'LinkedIn'], ['instagram', 'Instagram'], ['tiktok', 'TikTok'], ['youtube', 'YouTube']]) if (CFG.redes?.[k]) pon(t, CFG.redes[k]);
  const sobre = $('#sobre-mi .sobre-g > div');
  if (CFG.foto && sobre) { const i = new Image(680, 850); i.src = CFG.foto; i.alt = `Retrato de ${CFG.nombre}`; i.loading = 'lazy'; i.className = 'sobre-foto'; sobre.before(i); sobre.parentElement.classList.add('con-foto'); }
}

/* ---------- Dónde estás: barra lateral, pestañas y avance ---------- */
function navegacion() {
  const secs = $$('[data-spy]'), items = $$('[data-item], .proy'), ramas = $$('.arbol [data-sec]'), pest = $$('[data-pest]'), raya = $('.pest-raya');
  const enlace = new Map($$('.rama [data-item]').map((a) => [a.dataset.item, a]));
  let medidas = [], actual = null, ultimo = scrollY, pausa = 0, heroFin = 0, contactoIni = Infinity;
  const cot = $('[data-cotiza]'), hero = $('.hero-ir .btn, .s-ir .btn'), contacto = $('#contacto, .cierre');
  const mide = () => {
    const y = scrollY, caja = (e) => { const r = e.getBoundingClientRect(); return { e, a: r.top + y, b: r.bottom + y }; };
    medidas = { secs: secs.map(caja), items: items.map(caja) }; heroFin = hero ? caja(hero).b : 0; contactoIni = contacto ? caja(contacto).a : Infinity; pinta();
  };
  const activa = (id) => {
    if (id === actual) return; actual = id;
    ramas.forEach((li) => { const si = li.dataset.sec === id; li.classList.toggle('abierta', si); const a = li.firstElementChild; if (si) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
    const pid = id === 'servicios' || id === 'proyectos' || id === 'como-trabajo' || id === 'contacto' ? id : id === 'preguntas' ? 'contacto' : id === 'sobre-mi' ? 'como-trabajo' : '';
    let x = 0, w = 0; pest.forEach((a) => { const si = a.dataset.pest === pid; if (si) { a.setAttribute('aria-current', 'true'); x = a.offsetLeft; w = a.offsetWidth; } else a.removeAttribute('aria-current'); });
    if (raya) { if (w) raya.style.setProperty('--x', `${x}px`); raya.style.setProperty('--w', w / 100); }
  };
  const pinta = () => {
    if (!medidas.secs) return; const y = scrollY, h = innerHeight, m = y + h * .42;
    if (secs.length && performance.now() > pausa) { let s = medidas.secs[0]; for (const q of medidas.secs) if (q.a <= m) s = q; if (y + h > raiz.scrollHeight - 4) s = medidas.secs.at(-1); activa(s.e.dataset.spy); }
    for (const q of medidas.items) { const a = enlace.get(q.e.id); if (!a) continue; const d = m >= q.a && m < q.b, v = d ? Math.min(1, (m - q.a) / (q.b - q.a)).toFixed(3) : '0'; if (a.p !== v) { a.p = v; a.style.setProperty('--p', v); if (d) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); } }
    if (cot) {   // un solo botón verde a la vista: se esconde en contacto y, en celular, al bajar
      const d = y - ultimo; if (Math.abs(d) > 6) { cot.baja = d > 0; ultimo = y; }
      const enContacto = y + h * .8 > contactoIni, conHero = heroFin && y + (pc.matches ? 0 : 64) < heroFin;
      const fuera = !!(enContacto || conHero || (!pc.matches && cot.baja)); if (cot.fuera !== fuera) { cot.fuera = fuera; cot.classList.toggle('oculto', fuera); cot.toggleAttribute('inert', fuera); raiz.classList.toggle('con-cotiza', !fuera); }
    }
  };
  let c = 0; const pide = () => { if (!c) c = requestAnimationFrame(() => { c = 0; pinta(); }); };
  addEventListener('scroll', pide, { passive: true });
  let t = 0; const remide = () => { clearTimeout(t); t = setTimeout(mide, 120); };
  addEventListener('resize', () => { actual = null; remide(); }, { passive: true }); new ResizeObserver(remide).observe(document.body);
  document.fonts?.ready.then(() => { actual = null; mide(); }); mide();
  // al elegir una sección, el menú responde de inmediato
  document.addEventListener('click', (e) => { const a = e.target.closest('.pest a, .arbol > ul > li > a'); if (!a) return; const id = a.dataset.pest || a.parentElement.dataset.sec; if (!document.getElementById(id)) return; pausa = performance.now() + 900; activa(id); setTimeout(pide, 950); });
}

/* ---------- Portada: la misma pieza en diseño, simulación y fabricación ---------- */
const NOTAS = {
  plano: 'Primero el modelo en la computadora: 128 mm de ancho y cada agujero en su sitio.',
  esfuerzos: 'Con unos 600 kg encima, la zona naranja es la que más trabaja. El soporte resiste 3,5 veces eso antes de quedar deformado.',
  solido: 'Soporte de rodamiento en aluminio con tapa anodizada. Es un modelo de muestra.',
};
function portada() {
  const fig = $('#v-portada'); if (!fig) return;
  const botones = $$('[data-fase-ir]'), nota = $('#fase-nota span'), esc = $('.visor-escena', fig), barre = $('.barre', fig);
  let turno = 0;
  const pon = (f, suave = true) => {
    fig.classList.toggle('sin-paso', !suave); if (!suave) void fig.offsetWidth;
    const cambia = fig.dataset.fase !== f; fig.dataset.fase = f; botones.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.faseIr === f)));
    if (cambia && suave && !quieto.matches && !fig.classList.contains('vivo')) { barre.style.setProperty('--ancho', `${esc.clientWidth}px`); fig.classList.remove('pasa'); void barre.offsetWidth; fig.classList.add('pasa'); }
  };
  botones.forEach((b) => b.addEventListener('click', () => {
    turno++; const f = b.dataset.faseIr; nota.textContent = NOTAS[f]; pon(f); const v = visor.de(fig); if (v?.vivo) v.pideModo(f);
  }));
  if (visor.solo()) fig.classList.add('se-enciende');
  const vivo = () => { fig.dataset.auto = ''; visor.revisa(); };   // en computadora la portada pasa a 3D real sin que se note
  const imgs = $$('.capa', fig).map((i) => i.decode().catch(() => {}));
  const animar = !quieto.matches && scrollY < 60 && !location.hash;
  (async () => {
    if (animar) {
      const yo = ++turno; await Promise.race([Promise.all(imgs), espera(2600)]);
      if (yo === turno && scrollY < 200 && $$('.capa', fig).every((i) => i.complete && i.naturalWidth)) {
        pon('plano', false); await espera(700); if (yo === turno) pon('esfuerzos'); await espera(1500); if (yo === turno) pon('solido'); await espera(1000);
      }
    }
    await Promise.race([new Promise((r) => (document.readyState === 'complete' ? r() : addEventListener('load', r, { once: true }))), espera(6000)]);
    ('requestIdleCallback' in window ? requestIdleCallback : setTimeout)(vivo, { timeout: 1500 });
  })();
}

/* ---------- Cómo trabajo: la lámina cambia con cada paso ---------- */
function pasos() {
  const txt = $$('.paso-txt'), img = $$('.paso-img'); if (!txt.length) return;
  let n = -1; const va = (i) => { if (i === n) return; n = i; txt.forEach((e, k) => e.classList.toggle('ahora', k === i)); img.forEach((e, k) => e.classList.toggle('ya', k <= i)); };
  va(0); if (!('IntersectionObserver' in window)) return;
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) va(txt.indexOf(e.target)); }), { rootMargin: '-50% 0px -50% 0px' }); txt.forEach((e) => io.observe(e));
  // las cinco láminas se piden juntas poco antes de llegar
  new IntersectionObserver((es, o) => { if (es.some((e) => e.isIntersecting)) { o.disconnect(); $$('img', $('.pasos')).forEach((i) => { i.loading = 'eager'; }); } }, { rootMargin: '900px 0px' }).observe($('.pasos'));
}

/* ---------- Contacto: arma el mensaje ---------- */
const FALTA = { nombre: 'Escribe tu nombre.', medio: 'Déjame un WhatsApp o un correo para responderte.', detalle: 'Cuéntame en una línea qué necesitas.' };
function contacto() {
  // de qué parte del sitio viene la persona
  let origen = ''; try { origen = sessionStorage.getItem('origen') || ''; } catch { /* sin permiso */ }
  document.addEventListener('click', (e) => { const a = e.target.closest('[data-proyecto],[data-servicio]'); if (!a) return; const d = a.dataset, o = JSON.stringify({ proyecto: d.proyecto, servicio: d.servicio, tipo: d.tipo }); origen = o; try { sessionStorage.setItem('origen', o); } catch { /* sin permiso */ } aplica(); });
  const f = $('#mensaje'), caja = $('#origen'), dato = () => { try { return JSON.parse(origen || '{}'); } catch { return {}; } };
  const aplica = () => {
    if (!f) return; const o = dato(), r = o.tipo && $(`[data-tipo="${o.tipo}"]`, f); if (r) r.checked = true;
    caja.hidden = !(o.proyecto || o.servicio); if (!caja.hidden) { $('span span', caja).textContent = o.proyecto ? 'Parecido a:' : 'Servicio:'; $('b', caja).textContent = o.proyecto || o.servicio; }   // lo que va en el mensaje siempre está a la vista
    arma();
  };
  const val = (n) => (f.elements[n]?.value || '').trim();
  const mensaje = () => { const o = dato(); return [`Hola, ${CFG.nombre}. Quiero cotizar un proyecto.`, '', `Necesito: ${val('tipo')}`, o.servicio ? `Servicio que vi: ${o.servicio}` : '', o.proyecto ? `Parecido a: ${o.proyecto}` : '', val('detalle') ? `Mi proyecto: ${val('detalle')}` : '', '', `Nombre: ${val('nombre')}`, `Contacto: ${val('medio')}`].filter((l, i) => l || i === 1 || i === 6).join('\n'); };
  const arma = () => { if (f && numero) $('#por-whatsapp').href = wa(mensaje()); };
  if (!f) return;
  const bWa = $('#por-whatsapp'), bCo = $('#copiar'), est = $('#estado');
  $('button', caja).addEventListener('click', (e) => { origen = ''; try { sessionStorage.removeItem('origen'); } catch { /* sin permiso */ } aplica(); if (!e.detail) f.elements.detalle.focus(); });
  const adj = $('#adjuntos'); adj.hidden = !(numero || CFG.correo); adj.textContent = numero ? 'Las fotos, planos o archivos los adjuntas en el chat de WhatsApp, junto con este mensaje.' : 'Las fotos, planos o archivos los adjuntas en el correo.';
  bWa.hidden = !numero; $('#sin-numero').hidden = !!(numero || CFG.correo); bCo.classList.toggle('btn-2', !!numero);
  const di = (t, mal = false) => { est.textContent = t; est.classList.toggle('mal', mal); };
  const marca = (n, mal) => { const e = f.elements[n], er = $(`#err-${n}`); e.classList.toggle('mal', mal); if (mal) { e.setAttribute('aria-invalid', 'true'); e.setAttribute('aria-describedby', er.id); } else { e.removeAttribute('aria-invalid'); e.removeAttribute('aria-describedby'); } er.textContent = mal ? FALTA[n] : ''; };
  const valida = () => { const falta = Object.keys(FALTA).filter((n) => !val(n)); Object.keys(FALTA).forEach((n) => marca(n, falta.includes(n))); if (!falta.length) return true; di(falta.length === 1 ? 'Falta un dato.' : `Faltan ${falta.length} datos.`, true); f.elements[falta[0]].focus(); return false; };
  f.addEventListener('input', (e) => { if (e.target.classList.contains('mal') && e.target.value.trim()) marca(e.target.name, false); arma(); });
  f.addEventListener('change', arma);
  f.addEventListener('submit', (e) => { e.preventDefault(); (numero ? bWa : bCo).click(); });
  f.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing && e.target.matches('input[type="text"]')) { e.preventDefault(); (numero ? bWa : bCo).click(); } });
  bWa.addEventListener('click', (e) => { arma(); if (!valida()) { e.preventDefault(); return; } di('Se abrió WhatsApp con tu mensaje. Ahí puedes adjuntar fotos.'); });
  bCo.addEventListener('click', async () => {
    if (!valida()) return; const t = mensaje(); let ok = false;
    try { await navigator.clipboard.writeText(t); ok = true; } catch { const a = document.createElement('textarea'); a.value = t; a.setAttribute('readonly', ''); a.style.cssText = 'position:fixed;left:-9999px;top:0'; document.body.append(a); a.select(); try { ok = document.execCommand('copy'); } catch { ok = false; } a.remove(); }
    di(ok ? (CFG.correo ? `Mensaje copiado. Pégalo en un correo a ${CFG.correo}.` : 'Mensaje copiado.') : 'No se pudo copiar. Selecciona tu texto y cópialo a mano.', !ok);
  });
  aplica();
}

/* ---------- Circuito neumático: mantener presionado mueve el cilindro ---------- */
function circuito() {
  const c = $('#circuito'), b = $('#probar'); if (!c || !b) return; b.hidden = false;
  const pon = (si) => { c.classList.toggle('on', si); b.setAttribute('aria-pressed', String(si)); b.firstElementChild.textContent = si ? 'Suelta el botón' : 'Presiona el botón'; };
  // un toque corto también se alcanza a ver: el cilindro sale por lo menos un segundo
  let desde = 0, reloj = 0; const aprieta = () => { clearTimeout(reloj); desde = performance.now(); pon(true); }, suelta = () => { clearTimeout(reloj); reloj = setTimeout(() => pon(false), Math.max(0, 1100 - performance.now() + desde)); };
  b.addEventListener('pointerdown', (e) => { b.setPointerCapture(e.pointerId); aprieta(); });
  for (const t of ['pointerup', 'pointercancel', 'blur']) b.addEventListener(t, suelta);
  b.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat) aprieta(); } });
  b.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') suelta(); });
  b.addEventListener('click', (e) => { if (!e.detail && !c.classList.contains('on')) { aprieta(); suelta(); } });   // lectores de pantalla
  b.addEventListener('contextmenu', (e) => e.preventDefault());
}

for (const fn of [datos, navegacion, () => visor.init(), portada, pasos, contacto, circuito]) { try { fn(); } catch (e) { console.error(e); } }
