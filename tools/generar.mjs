/* Arma las partes repetidas del sitio. No usa librerías: `node tools/generar.mjs`
   1. Lee cada carpeta de proyectos/ (ficha.txt + modelo.glb + portada) y escribe la lista en index.html
   2. Pone el mismo marco (cabecera, barra lateral, pie) en todas las páginas
   3. Escribe sitemap.xml
   En GitHub lo ejecuta solo la acción .github/workflows/proyectos.yml cada vez que subes un proyecto. */
import { readFileSync, writeFileSync, appendFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITIO = 'https://edrei-portafolio.github.io';
const V = '20261226';   // cambia este número si editas estilos o programas: así nadie ve una versión vieja
const p = (...x) => join(RAIZ, ...x);
const lee = (f) => readFileSync(p(f), 'utf8');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const llano = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const slug = (s) => llano(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const avisos = [];

/* ---------- Proyectos ---------- */
function leeFicha(texto) {
  const f = { datos: [] };
  for (const l of texto.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const m = l.match(/^\s*([^:#][^:]{0,40}?)\s*:\s*(.+?)\s*$/); if (!m) continue;
    const k = llano(m[1]);
    if (['nombre', 'frase', 'estado', 'vista', 'orden', 'descripcion de la imagen', 'publicar'].includes(k)) f[k] = m[2]; else f.datos.push([m[1].trim(), m[2]]);
  }
  return f;
}
function miraGlb(ruta) {   // cuántas piezas tiene y si se mueve
  const b = readFileSync(ruta); if (b.toString('latin1', 0, 4) !== 'glTF') throw new Error('no es un archivo GLB válido');
  const j = JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12)));
  return { piezas: (j.scenes?.[j.scene || 0]?.nodes || []).length, anima: !!j.animations?.length, mb: b.length / 1048576 };
}
const proyectos = [], carpeta = (c) => statSync(p(c)).isDirectory(), archivos = (c) => readdirSync(p(c)).filter((x) => !/^[._]/.test(x));
const busca = (c, ...nombres) => { const hay = archivos(c); for (const n of nombres) { const x = hay.find((y) => y.toLowerCase() === n); if (x) return x; } return ''; };   // da igual si vienen con mayúsculas
if (existsSync(p('proyectos'))) for (const d of readdirSync(p('proyectos')).sort()) {
  let c = join('proyectos', d); if (!carpeta(c) || /^[._]/.test(d)) continue;
  try {
    if (!busca(c, 'ficha.txt')) { const dentro = archivos(c).filter((x) => carpeta(join(c, x)) && busca(join(c, x), 'ficha.txt')); if (dentro.length === 1) c = join(c, dentro[0]); }   // al descomprimir en Windows queda una carpeta dentro de otra igual
    const OTRA = 'Ábrelo de nuevo en /agregar/, guarda la carpeta y súbela completa', hay = archivos(c), ficha = busca(c, 'ficha.txt'); if (!ficha) throw new Error(`falta ficha.txt. ${OTRA}`);
    const glb = hay.filter((x) => /\.glb$/i.test(x)), modelo = busca(c, 'modelo.glb') || (glb.length === 1 ? glb[0] : ''); if (!modelo) throw new Error(`falta modelo.glb. ${OTRA}`);
    const f = leeFicha(lee(join(c, ficha))); if (!f.nombre) throw new Error('la ficha no tiene nombre. Agrega una línea como "nombre: Soporte para cámara"');
    if (/^no$/i.test(f.publicar || '')) continue;
    const portada = busca(c, 'portada.jpg', 'portada.jpeg', 'portada.png', 'portada.webp'); if (!portada) throw new Error(`falta la imagen de portada (portada.webp, .jpg o .png). ${OTRA}`);
    const [az, el] = (f.vista || '-34, 22').split(/[,;]/).map((x) => parseFloat(x) || 0), n = parseFloat(f.orden);
    let id = slug(f.nombre) || slug(d) || 'proyecto'; while (proyectos.some((q) => q.id === id)) id += '-2';
    proyectos.push({ ...f, id, c: '/' + c.split(/[\\/]/).map(encodeURIComponent).join('/'), modelo: encodeURIComponent(modelo), portada: encodeURIComponent(portada), foto: /\.jpe?g$/i.test(portada), az, el, orden: Number.isFinite(n) ? n : 99, usdz: busca(c, 'modelo.usdz'), ...miraGlb(p(c, modelo)), peq: /\.webp$/i.test(portada) && busca(c, 'portada-800.webp') });
  } catch (e) { avisos.push(`El proyecto "${d}" no se publicó: ${e.message}.`); }
}
const muestra = (q) => /^modelo de muestra/i.test(q.estado || '');   // con el mismo número de orden, tus proyectos van antes que los de muestra
proyectos.sort((a, b) => a.orden - b.orden || muestra(a) - muestra(b) || a.c.localeCompare(b.c));

const mb = (n) => (n < .95 ? `${Math.max(1, Math.round(n * 1024))} KB` : `${n.toFixed(1).replace('.', ',')} MB`);
const visor = (q, { auto = true, barra = true, primero = false } = {}) => `<figure class="visor" id="v-${q.id}" data-visor${auto ? ' data-auto' : ''}${barra ? ' data-barra' : ''} data-nombre="${esc(q.nombre)}" data-modelo="${q.c}/${q.modelo}"${q.usdz ? ` data-usdz="${q.c}/${encodeURIComponent(q.usdz)}"` : ''} data-az="${q.az}" data-el="${q.el}" data-piezas="${q.piezas}"${q.anima ? ' data-anima' : ''}>
          <div class="visor-escena">
            <img class="visor-portada${q.foto ? ' foto' : ''}" src="${q.c}/${q.portada}"${q.peq ? ` srcset="${q.c}/${encodeURIComponent(q.peq)} 800w, ${q.c}/${q.portada} 1200w" sizes="(min-width:1100px) 680px, 100vw"` : ''} width="1200" height="1200" alt="${esc(q['descripcion de la imagen'] || q.nombre)}"${primero ? '' : ' loading="lazy"'} decoding="async">
            <button class="visor-girar" type="button">Girar en 3D <small>${mb(q.mb)}</small></button>
            <p class="visor-pista" aria-hidden="true">Arrastra para girar</p>
          </div>
        </figure>`;
const lista = proyectos.map((q) => `
      <article class="proy" id="${q.id}">
        <div class="proy-cab"><h3 class="frase-m">${esc(q.nombre)}</h3>${q.estado ? `<p class="proy-estado">${esc(q.estado)}</p>` : ''}</div>
        ${visor(q)}
        <div class="proy-info">
          <div><p class="texto">${esc(q.frase || '')}</p><a class="link" href="#contacto" data-proyecto="${esc(q.nombre)}">Tengo un proyecto parecido</a></div>
          <dl class="datos">
            ${q.datos.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('\n            ')}
          </dl>
        </div>
      </article>`).join('') + '\n      ';

/* ---------- Marco común ---------- */
const SERVICIOS = [['modelado-3d', 'Modelado 3D y planos'], ['ingenieria-inversa', 'Ingeniería inversa y repuestos'], ['simulacion', 'Simulación de esfuerzos'], ['mecanismos', 'Mecanismos y neumática'], ['impresion-3d', 'Impresión 3D de prototipos'], ['fabricacion', 'CNC, láser y metalmecánica']];
const PASOS = ['Me cuentas', 'Diseño en 3D', 'Compruebo', 'Fabrico', 'Entrego'];
const TIPOS = [['solo-diseno', 'Solo el diseño 3D'], ['con-simulacion', 'Diseño 3D + simulación'], ['con-fabricacion', 'Diseño, simulación y fabricación']];
const TIPO_DE = { 'modelado-3d': 'solo-diseno', simulacion: 'con-simulacion', mecanismos: 'con-simulacion' };   // qué opción marca el formulario al venir de cada página
const ic = (id) => `<svg class="ic" aria-hidden="true"><use href="#${id}"/></svg>`;

const cabeza = `
<link rel="icon" href="/assets/brand/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/assets/brand/icon-192.png" sizes="192x192" type="image/png">
<link rel="apple-touch-icon" href="/assets/brand/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
<link rel="preload" href="/assets/fonts/archivo.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/assets/css/estilos.css?v=${V}">
<script src="/assets/js/config.js?v=${V}" defer></script>
<script type="module" src="/assets/js/sitio.js?v=${V}" onerror="document.documentElement.classList.remove('js')"></script>
`;
const sprite = `
<svg class="sprite" aria-hidden="true" focusable="false">
  <symbol id="logo-edrei" viewBox="0 0 406 100"><path fill="currentColor" stroke="none" fill-rule="evenodd" d="M9 0L80 0L80 22L22 22L22 39L72 39L72 61L22 61L22 78L80 78L80 100L9 100L0 91L0 9ZM105 0L152 0L176 24L176 76L152 100L105 100L96 91L96 9ZM118 22L143 22L154 33L154 67L143 78L118 78ZM201 0L262 0L272 10L272 48L262 58L272 68L272 100L250 100L250 74L244 68L214 68L214 100L192 100L192 9ZM214 22L250 22L250 46L214 46ZM297 0L368 0L368 22L310 22L310 39L360 39L360 61L310 61L310 78L368 78L368 100L297 100L288 91L288 9ZM384 0L406 0L406 100L384 100Z"/></symbol>
  <symbol id="i-ir" viewBox="0 0 20 20"><path d="M3 10h13M11 5l5 5-5 5"/></symbol>
  <symbol id="i-mas" viewBox="0 0 20 20"><path d="M10 3v14M3 10h14"/></symbol>
  <symbol id="i-cerrar" viewBox="0 0 20 20"><path d="M4 4l12 12M16 4L4 16"/></symbol>
  <symbol id="i-pantalla" viewBox="0 0 20 20"><path d="M3 7.5V3h4.5M12.5 3H17v4.5M17 12.5V17h-4.5M7.5 17H3v-4.5"/></symbol>
  <symbol id="i-giro-i" viewBox="0 0 20 20"><path d="M3.4 8.2A7 7 0 1 1 3 11M3 3.6v4.8h4.8"/></symbol>
  <symbol id="i-giro-d" viewBox="0 0 20 20"><path d="M16.6 8.2A7 7 0 1 0 17 11M17 3.6v4.8h-4.8"/></symbol>
  <symbol id="i-regla" viewBox="0 0 20 20"><path d="M2.5 6.5h15v7h-15zM6 6.5v3M9.5 6.5v4M13 6.5v3"/></symbol>
  <symbol id="i-mover" viewBox="0 0 20 20"><circle cx="10" cy="10" r="3"/><path d="M10 2.5v2.8M10 14.7v2.8M2.5 10h2.8M14.7 10h2.8M4.7 4.7l2 2M13.3 13.3l2 2M15.3 4.7l-2 2M6.7 13.3l-2 2"/></symbol>
  <symbol id="i-ra" viewBox="0 0 20 20"><path d="M2.5 6V2.5H6M14 2.5h3.500V6M17.500 14v3.500H14M6 17.500H2.500V14M10 5.500l4 2.250v4.500L10 14.500l-4-2.250v-4.500zM6 7.750l4 2.250 4-2.250M10 10v4.500"/></symbol>
</svg>
`;
function lado(pag) {
  const h = pag.inicio ? '' : '/', rama = (l) => `<div class="rama"><ul>${l}</ul></div>`;
  const sec = (id, texto, n, r = '', abierta = false) => `<li data-sec="${id}"${abierta ? ' class="abierta"' : ''}><a href="${h}#${id}">${texto}${n ? `<span class="n" aria-hidden="true">${n}</span>` : ''}</a>${r}</li>`;
  const sub = pag.inicio
    ? { p: rama(proyectos.map((q) => `<li><a href="#${q.id}" data-item="${q.id}">${esc(q.nombre)}</a></li>`).join('')), t: rama(TIPOS.map(([i, t]) => `<li><a href="#${i}" data-item="${i}">${t}</a></li>`).join('')), c: rama(PASOS.map((t, i) => `<li><a href="#paso-${i + 1}" data-item="paso-${i + 1}">${t}</a></li>`).join('')) }
    : { p: '', c: '', t: rama(SERVICIOS.map(([s, t]) => `<li><a href="/servicios/${s}/"${pag.slug === s ? ' aria-current="page"' : ''}>${t}</a></li>`).join('')) };
  return `
<aside class="lado">
  <a class="lado-logo" href="/" aria-label="Edrei, ir al inicio"><svg aria-hidden="true"><use href="#logo-edrei"/></svg></a>
  <p class="lado-lema">Diseño 3D, simulación y fabricación en Lima</p>
  <nav class="arbol" aria-label="Contenido">
    <ul>
      ${sec('proyectos', 'Proyectos', pag.inicio ? proyectos.length : 0, sub.p)}
      ${sec('servicios', 'Tipos de trabajo', pag.inicio ? TIPOS.length : 0, sub.t, !pag.inicio && !!pag.slug)}
      ${sec('como-trabajo', 'Cómo trabajo', pag.inicio ? PASOS.length : 0, sub.c)}
      ${sec('sobre-mi', 'Sobre mí', 0)}
      ${sec('preguntas', 'Preguntas frecuentes', 0)}
      ${sec('contacto', 'Contacto', 0)}
    </ul>
  </nav>
  <p class="lado-pie">Firmo mis proyectos como EJE Z</p>
</aside>
`;
}
const barra = (pag) => { const h = pag.inicio ? '' : '/', s = !pag.inicio && pag.slug ? ' aria-current="true"' : ''; return `
<header class="tope">
<div class="marca"><a href="/" aria-label="Edrei, ir al inicio"><svg aria-hidden="true"><use href="#logo-edrei"/></svg></a><span>Lima, Perú</span></div>
<div class="barra">
  <a class="barra-logo" href="/" aria-label="Edrei, ir al inicio"><svg aria-hidden="true"><use href="#logo-edrei"/></svg></a>
  <nav class="pest" aria-label="Secciones">
    <a href="${h}#proyectos" data-pest="proyectos">Proyectos</a><a href="${h}#servicios" data-pest="servicios"${s}>Servicios</a><a href="${h}#como-trabajo" data-pest="como-trabajo">Proceso</a><a href="${h}#contacto" data-pest="contacto">Contacto</a><span class="pest-raya" aria-hidden="true"></span>
  </nav>
</div>
</header>
<a class="btn cotiza" href="${h}#contacto" data-cotiza${pag.slug ? ` data-servicio="${SERVICIOS.find((x) => x[0] === pag.slug)[1]}"${TIPO_DE[pag.slug] ? ` data-tipo="${TIPO_DE[pag.slug]}"` : ''}` : ''}><span>Cotiza tu proyecto</span>${ic('i-ir')}</a>
`; };
const pie = (pag) => { const h = pag.inicio ? '' : '/'; return `
<footer class="pie">
  <div class="pie-logo"><svg aria-hidden="true"><use href="#logo-edrei"/></svg><p>© <span data-anio>2026</span> Edrei · EJE Z<br>Diseño mecatrónico en Lima, Perú</p></div>
  <nav aria-label="Servicios"><h2>Servicios</h2><ul>${SERVICIOS.map(([s, t]) => `<li><a href="/servicios/${s}/">${t}</a></li>`).join('')}</ul></nav>
  <div><h2>Contacto</h2><ul data-pie-contacto><li><a href="${h}#contacto">Escribir un mensaje</a></li></ul></div>
</footer>
`; };

/* ---------- Escribir ---------- */
function region(html, nombre, contenido, archivo) {
  const a = `<!-- ${nombre} -->`, b = `<!-- /${nombre} -->`, i = html.indexOf(a), j = html.indexOf(b);
  if (i < 0 || j < 0) { if (nombre.startsWith('proyectos')) avisos.push(`No encontré la marca ${a} en ${archivo}.`); return html; }
  return html.slice(0, i + a.length) + contenido + html.slice(j);
}
const paginas = [{ ruta: '/', archivo: 'index.html', inicio: true }, ...SERVICIOS.map(([s]) => ({ ruta: `/servicios/${s}/`, archivo: `servicios/${s}/index.html`, slug: s })), { archivo: '404.html' }, { archivo: 'agregar/index.html' }].filter((x) => existsSync(p(x.archivo)));
let cambios = 0;
const guarda = (f, t) => { if (existsSync(p(f)) && lee(f) === t) return; writeFileSync(p(f), t); cambios++; console.log('  escrito', f); };
for (const g of paginas) {
  let h = lee(g.archivo);
  h = region(h, 'marco:cabeza', cabeza, g.archivo); h = region(h, 'marco:sprite', sprite, g.archivo); h = region(h, 'marco:lado', lado(g), g.archivo); h = region(h, 'marco:barra', barra(g), g.archivo); h = region(h, 'marco:pie', pie(g), g.archivo);
  if (g.inicio) h = region(h, 'proyectos:lista', lista, g.archivo);
  guarda(g.archivo, h);
}
for (const f of ['assets/js/sitio.js', 'assets/js/visor.js', 'agregar/agregar.js', 'agregar/index.html']) if (existsSync(p(f))) guarda(f, lee(f).replace(/(\?v=|const V = ')\d{8}/g, (_, a) => a + V));   // la misma versión en todos los archivos
const fecha = (g) => {   // fecha real del último cambio de cada página
  const f = g.inicio ? `"${g.archivo}" proyectos` : `"${g.archivo}"`;
  try { if (!execSync(`git status --porcelain -- ${f}`, { cwd: RAIZ }).toString().trim()) { const d = execSync(`git log -1 --format=%cI -- ${f}`, { cwd: RAIZ }).toString().trim(); if (d) return d.slice(0, 10); } } catch { /* sin git */ }
  return new Date().toISOString().slice(0, 10);
};
guarda('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${paginas.filter((g) => g.ruta).map((g) => `  <url><loc>${SITIO}${g.ruta}</loc><lastmod>${fecha(g)}</lastmod></url>`).join('\n')}\n</urlset>\n`);

console.log(`${proyectos.length} proyectos, ${paginas.length} páginas, ${cambios} archivos cambiados.`);
for (const a of avisos) console.log(process.env.GITHUB_ACTIONS ? `::warning::${a}` : `AVISO: ${a}`);
if (avisos.length && process.env.GITHUB_OUTPUT) { appendFileSync(process.env.GITHUB_OUTPUT, 'avisos=si\n'); appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## Falta corregir algo\n\n${avisos.map((a) => `- ${a}`).join('\n')}\n\nLos demás proyectos sí se publicaron.\n`); }
