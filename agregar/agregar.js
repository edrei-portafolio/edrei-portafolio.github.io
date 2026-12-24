/* Página privada para agregar prototipos: lee el archivo, muestra el modelo y arma la carpeta del proyecto */
const V = '20261224', REPO = 'https://github.com/edrei-portafolio/edrei-portafolio.github.io';
const $ = (s, c = document) => c.querySelector(s), $$ = (s, c = document) => [...c.querySelectorAll(s)];
const slug = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const esc = (s) => s.replace(/[\r\n]+/g, ' ').trim();
let C = null, M = null, d = null, giro = null, unidad = 'mm', glb = null, grupo = null, medidas = [], ocupado = Promise.resolve(), url = '', confirma = '';
const existentes = new Set(), usados = new Set();   // carpetas y lugares que ya ocupaste
const di = (id, t, mal = false) => { const e = $(id); e.textContent = t; e.classList.toggle('mal', mal); };
const trae = async () => { C ||= await import(`./convierte.min.js?v=${V}`); M ||= (await import(`/assets/js/visor-motor.min.js?v=${V}`)).crea(); };

/* ---------- 1. Archivo ---------- */
const suelta = $('#suelta');
['dragenter', 'dragover'].forEach((t) => addEventListener(t, (e) => { e.preventDefault(); suelta.classList.add('encima'); }));
['dragleave', 'drop'].forEach((t) => addEventListener(t, (e) => { e.preventDefault(); if (t === 'drop' || !e.relatedTarget) suelta.classList.remove('encima'); }));
addEventListener('drop', (e) => { const f = e.dataTransfer?.files?.[0]; if (f) abre(f); });
$('#archivo').addEventListener('change', (e) => { const f = e.target.files[0]; if (f) abre(f); e.target.value = ''; });

export async function abre(f) {
  di('#estado', `Leyendo ${f.name}. Un ensamble grande puede tardar un minuto.`); suelta.setAttribute('aria-busy', 'true');
  try {
    await trae(); d = await C.lee(f, new URL('./lib/', location.href).href); unidad = d.unidad; giro = null;
    $('#suelta-t').textContent = f.name; di('#estado', `${d.piezas.length === 1 ? '1 pieza' : `${d.piezas.length} piezas`}. Para cambiarlo, arrastra otro archivo.`);
    confirma = ''; if (!$('#subir').hidden) { $('#ficha').reset(); filas(); di('#estado-g', ''); lugar(); }   // el anterior ya se guardó: empieza una ficha nueva
    if (!$('#nombre').value) $('#nombre').value = f.name.replace(/\.\w+$/, '').replace(/[_-]+/g, ' ').replace(/\s+v\d+$/i, '').trim().replace(/^./, (c) => c.toUpperCase());
    for (const s of ['#ajuste', '#p-material', '#p-datos', '#p-guardar']) $(s).hidden = false; $('#subir').hidden = true;
    pintaPiezas(); await rehace(true);
  } catch (x) { console.error(x); di('#estado', x.aviso ? x.message : 'No se pudo leer el archivo. Vuelve a exportarlo desde Fusion en STEP.', true); }
  finally { suelta.removeAttribute('aria-busy'); }
}

/* Vuelve a armar el modelo y lo muestra tal como se va a publicar */
function rehace(encuadra = false) {
  return (ocupado = ocupado.then(async () => {
    const a = M.activo, vista = !encuadra && a ? { az: a.azT, elev: a.elT } : { az: -34, elev: 22 };
    const antes = url; ({ grupo, medidas } = C.arma(d, { unidad, giro })); glb = await C.aGlb(grupo, d.triangulos); url = URL.createObjectURL(new Blob([glb], { type: 'model/gltf-binary' }));
    document.body.classList.add('con-modelo'); const fig = $('#v-previa'), m = await M.carga(url); M.monta($('.visor-escena', fig), m, vista); fig.classList.add('vivo', 'usado');
    if (antes) { M.olvida(antes); URL.revokeObjectURL(antes); }   // el modelo anterior ya no hace falta
    const n = medidas.map((v) => String(v >= 100 || Math.abs(v - Math.round(v)) < .15 ? Math.round(v) : Math.round(v * 10) / 10).replace('.', ',')); $('#mide').textContent = `${n.join(' × ')} mm`;
    const dm = $('[data-k="Medidas"]'); if (dm && !dm.tocado) dm.value = `${n.join(' × ')} mm`;
    $$('#unidades button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.u === unidad)));
    const mb = glb.length / 1048576; $('#peso').textContent = `Pesa ${mb < .95 ? `${Math.max(1, Math.round(mb * 1024))} KB` : `${mb.toFixed(1).replace('.', ',')} MB`}. ${mb > 6 ? 'Es mucho para un celular: en Fusion, oculta tornillos o detalles internos y vuelve a exportar.' : 'Bien para celular.'}`;
  }).catch((x) => { console.error(x); di('#estado', 'No se pudo armar el modelo.', true); }));
}
$('#unidades').addEventListener('click', (e) => { const u = e.target.dataset.u; if (u) { unidad = u; rehace(true); } });
$$('[data-gira]').forEach((b) => b.addEventListener('click', () => { const g = C.giro(b.dataset.gira, Math.PI / 2); giro = giro ? giro.premultiply(g) : g; rehace(true); }));

/* ---------- 2. Materiales ---------- */
const opciones = (p) => `${p?.color ? '<option value="archivo">Color del archivo</option>' : ''}${Object.entries(C.MATERIALES).map(([k, v]) => `<option value="${k}">${v[3]}</option>`).join('')}`;
function pintaPiezas() {
  $('#todas').innerHTML = `<option value="">Elegir pieza por pieza</option>${opciones()}`; const caja = $('#piezas'); caja.textContent = ''; caja.hidden = d.piezas.length < 2;
  d.piezas.forEach((p, i) => { const f = document.createElement('div'); f.className = 'a-pieza f'; const n = document.createElement('span'); n.textContent = p.nombre; n.id = `pz-${i}`; const s = document.createElement('select'); s.innerHTML = opciones(p); s.value = p.mat; s.setAttribute('aria-labelledby', n.id); s.addEventListener('change', () => { p.mat = s.value; $('#todas').value = ''; rehace(); }); f.append(n, s); caja.append(f); });
}
$('#todas').addEventListener('change', (e) => { if (!e.target.value) return; d.piezas.forEach((p) => { p.mat = e.target.value; }); $$('#piezas select').forEach((s) => { s.value = e.target.value; }); rehace(); });

/* ---------- 3. Datos ---------- */
function dato(k = '', v = '', pista = '') {
  const f = document.createElement('div'); f.className = 'a-dato'; f.innerHTML = '<input type="text" maxlength="30" aria-label="Nombre del dato"><input type="text" maxlength="120" aria-label="Valor"><button type="button" aria-label="Quitar este dato"><svg class="ic" aria-hidden="true"><use href="#i-cerrar"/></svg></button>';
  const [a, b] = $$('input', f); a.value = k; b.value = v; b.placeholder = pista; if (k) b.dataset.k = k; b.addEventListener('input', () => { b.tocado = true; }); $('button', f).addEventListener('click', () => f.remove()); $('#datos').append(f); return a;
}
const filas = () => { $('#datos').textContent = ''; dato('Medidas'); dato('Material', '', 'Aluminio 6061, PETG…'); dato('Proceso', '', 'CNC, impresión 3D, corte láser…'); dato('Archivos', '', 'STEP, STL y planos en PDF'); };
filas();
$('#otro-dato').addEventListener('click', () => dato().focus());

/* ---------- Gestos sobre la vista previa ---------- */
{
  const v = $('.visor-escena', $('#v-previa')), dedos = new Map(); let dist = 0; v.style.touchAction = 'none';
  v.addEventListener('pointerdown', (e) => { if (!M?.activo) return; dedos.set(e.pointerId, [e.clientX, e.clientY]); v.setPointerCapture(e.pointerId); dist = 0; });
  v.addEventListener('pointermove', (e) => { const p = dedos.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; p[0] = e.clientX; p[1] = e.clientY; if (dedos.size === 2) { const [a, b] = [...dedos.values()], q = Math.hypot(a[0] - b[0], a[1] - b[1]); if (dist) M.acerca(q / dist); dist = q; return; } M.gira(-dx * .42, dy * .32); });
  for (const t of ['pointerup', 'pointercancel']) v.addEventListener(t, (e) => { dedos.delete(e.pointerId); dist = 0; });
}

/* ---------- 4. Guardar ---------- */
export async function archivos() {
  await ocupado; const a = M.activo, az = Math.round(((a.azT % 360) + 540) % 360 - 180), el = Math.round(a.elT); a.zoomT = a.zoom = 1; a.azT = a.az = az; a.elT = a.elev = el; a.margen = M.margenPara(a.modelo, az, el);
  const f = {}, grande = await M.captura(1200), ext = grande.type === 'image/webp' ? 'webp' : 'png'; f['modelo.glb'] = glb; f['modelo.usdz'] = new Uint8Array(await C.aUsdz(grupo));
  f[`portada.${ext}`] = new Uint8Array(await grande.arrayBuffer()); if (ext === 'webp') f['portada-600.webp'] = new Uint8Array(await (await M.captura(600)).arrayBuffer());
  const datos = $$('.a-dato').map((x) => $$('input', x).map((i) => esc(i.value))).filter(([k, v]) => k && v), nombre = esc($('#nombre').value);
  f['ficha.txt'] = [`nombre: ${nombre}`, `frase: ${esc($('#frase').value)}`, $('#estado-p').value ? `estado: ${$('#estado-p').value}` : '', ...datos.map(([k, v]) => `${k.replace(/:/g, '')}: ${v}`), `vista: ${az}, ${el}`, `orden: ${parseInt($('#orden').value, 10) || 1}`, `descripcion de la imagen: ${nombre}, modelo 3D`].filter(Boolean).join('\n') + '\n';
  return { carpeta: slug(nombre) || 'proyecto', f };
}
async function guarda(enZip) {
  if (!esc($('#nombre').value) || !esc($('#frase').value)) { const x = !esc($('#nombre').value) ? '#nombre' : '#frase'; di('#estado-g', x === '#nombre' ? 'Falta el nombre del proyecto.' : 'Falta contar qué hace.', true); $(x).focus(); return; }
  const c = slug(esc($('#nombre').value)) || 'proyecto', repetida = (donde) => { if (confirma === c) return false; confirma = c; di('#estado-g', `Ya hay una carpeta «${c}» ${donde}. Cambia el nombre del proyecto, o presiona otra vez para reemplazarla.`, true); return true; };
  if (existentes.has(c) && repetida('en tu página')) return;
  let destino = null;
  if (!enZip && window.showDirectoryPicker) {
    try { destino = await showDirectoryPicker({ id: 'prototipos', mode: 'readwrite', startIn: 'desktop' }); } catch (x) { if (x.name === 'AbortError') { di('#estado-g', 'No se guardó. Crea una carpeta nueva y elígela, o descárgala en .zip.', true); return; } }
    if (destino) { let hay = true; try { await destino.getDirectoryHandle(c); } catch { hay = false; } if (hay && repetida(`en «${destino.name}»`)) return; }
  }
  di('#estado-g', 'Preparando los archivos.');
  try {
    const { carpeta, f } = await archivos();
    if (destino) { const c = await destino.getDirectoryHandle(carpeta, { create: true }); for (const [n, x] of Object.entries(f)) { const w = await (await c.getFileHandle(n, { create: true })).createWritable(); await w.write(x); await w.close(); } di('#estado-g', `Listo: guardé la carpeta «${carpeta}» en «${destino.name}».`); $('#nombre-carpeta').textContent = `«${carpeta}», tal como quedó guardada.`; }
    else { const a = document.createElement('a'); a.href = URL.createObjectURL(C.zip(carpeta, f)); a.download = `${carpeta}.zip`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 9e4); di('#estado-g', `Listo: se descargó «${carpeta}.zip». Descomprímelo antes de subirlo.`); $('#nombre-carpeta').textContent = `«${carpeta}», ya descomprimida.`; }
    $('#subir').hidden = false; confirma = c; existentes.add(c); usados.add(parseInt($('#orden').value, 10) || 1);
  } catch (x) { console.error(x); di('#estado-g', 'No se pudo guardar. Vuelve a intentarlo.', true); }
}
$('#guardar').addEventListener('click', () => guarda(false)); $('#en-zip').addEventListener('click', () => guarda(true));
if (window.showDirectoryPicker) $('#donde').hidden = $('#en-zip').hidden = false;

/* ---------- Proyectos que ya están ---------- */
function lugar() {   // propone el primer lugar libre; los modelos de muestra no cuentan, siempre van después de los tuyos
  let n = 1; while (usados.has(n)) n++; $('#orden').value = n;
  $('#nota-orden').textContent = `El 1 sale primero y más grande.${usados.size ? ` Ya ocupaste: ${[...usados].sort((a, b) => a - b).join(', ')}.` : ''}`;
}
(async () => {
  try {
    const h = new DOMParser().parseFromString(await (await fetch('/', { cache: 'no-store' })).text(), 'text/html'), ul = $('#lista');
    $$('.proy', h).forEach((p) => { const c = ($('[data-modelo]', p)?.dataset.modelo || '').split('/').slice(1, -1).join('/'), li = document.createElement('li'), b = document.createElement('span'); existentes.add(decodeURIComponent(c.split('/')[1] || '')); b.textContent = $('h3', p).textContent; li.append(b); const g = document.createElement('div'); for (const [t, u] of [['Editar la ficha', `${REPO}/edit/main/${c}/ficha.txt`], ['Ver o borrar la carpeta', `${REPO}/tree/main/${c}`]]) { const a = document.createElement('a'); a.className = 'link'; a.textContent = t; a.href = u; a.target = '_blank'; a.rel = 'noopener'; g.append(a); } li.append(g); ul.append(li); });
    if (!ul.children.length) ul.innerHTML = '<li><span>Todavía no hay ninguno.</span></li>';
    const fichas = await Promise.all($$('[data-modelo^="/proyectos/"]', h).map((v) => fetch(v.dataset.modelo.replace(/[^/]+$/, 'ficha.txt'), { cache: 'no-store' }).then((r) => (r.ok ? r.text() : '')).catch(() => '')));
    fichas.filter((t) => t && !/^\s*estado\s*:\s*modelo de muestra/im.test(t)).forEach((t) => { const n = parseInt(t.match(/^\s*orden\s*:\s*(\d+)/im)?.[1], 10); if (n) usados.add(n); });
    if ($('#orden').value === '1') lugar();
  } catch { $('.a-lista').hidden = true; }
})();
if (/[?&]prueba/.test(location.search)) Object.assign(window, { agregarPrueba: { abre, archivos, motor: () => M, conv: () => C } });
