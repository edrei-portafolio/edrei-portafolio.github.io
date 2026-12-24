/* Convierte un archivo de Fusion (STEP, IGES, STL, 3MF, OBJ o GLB) en lo que usa el sitio:
   modelo.glb (liviano), modelo.usdz (para iPhone) y una carpeta lista para subir.
   Fuente de agregar/convierte.min.js. Para compilar: tools/visor/LEEME.md */
import { Group, Mesh, BufferGeometry, BufferAttribute, Color, MeshStandardMaterial, Box3, Vector3, Matrix4, SRGBColorSpace } from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { USDZExporter } from 'three/examples/jsm/exporters/USDZExporter.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { ThreeMFLoader } from 'three/examples/jsm/loaders/3MFLoader.js';
import { mergeVertices, mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { zipSync, strToU8 } from 'three/examples/jsm/libs/fflate.module.js';
import { WebIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { dedup, weld, meshopt, simplify } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';

/* nombre: [color, metal, rugosidad, texto]. Son los mismos materiales de los modelos de muestra */
export const MATERIALES = {
  aluminio: [[.72, .74, .76], 1, .3, 'Aluminio'], acero: [[.46, .48, .5], 1, .26, 'Acero'], 'acero-oscuro': [[.085, .09, .1], 1, .38, 'Acero pavonado (oscuro)'], laton: [[.78, .5, .16], 1, .28, 'Bronce o latón'],
  verde: [[.012, .78, .3], 1, .3, 'Anodizado verde'], naranja: [[1, .19, .045], 1, .32, 'Anodizado naranja'], blanco: [[.7, .73, .71], 0, .46, 'Plástico blanco'], gris: [[.2, .215, .23], 0, .5, 'Plástico gris'], grafito: [[.022, .026, .033], 0, .48, 'Plástico negro'],
  'verde-plastico': [[.01, .62, .25], 0, .42, 'Plástico verde'], 'naranja-plastico': [[1, .16, .03], 0, .44, 'Plástico naranja'], goma: [[.012, .013, .015], 0, .78, 'Goma'], vidrio: [[.006, .008, .012], 0, .06, 'Vidrio o pantalla'],
};
export const material = (n, propio) => { const [c, m, r] = MATERIALES[n] || [propio, 0, .45]; const x = new MeshStandardMaterial({ color: new Color(...c), metalness: m, roughness: r }); x.name = n; return x; };
/* Material que más se parece al color que trae el archivo */
function propone(c) {
  if (!c) return 'aluminio'; const k = new Color().setRGB(c[0], c[1], c[2], SRGBColorSpace), h = {}; k.getHSL(h, SRGBColorSpace);
  if (h.s < .14) return h.l < .22 ? 'grafito' : h.l > .93 ? 'blanco' : h.l < .5 ? 'acero' : 'aluminio';
  return 'archivo';
}
const lineal = (c) => { const k = new Color().setRGB(c[0], c[1], c[2], SRGBColorSpace); return [k.r, k.g, k.b]; };

/* ---------- Leer ---------- */
const aviso = (t) => Object.assign(new Error(t), { aviso: true });   // mensajes pensados para la persona; los demás errores se cuentan con otras palabras
let trabajador = null;
function occt(b, iges, base) {
  trabajador ||= new Worker(URL.createObjectURL(new Blob([`importScripts('${base}occt-import-js.js');let o;onmessage=async(e)=>{try{o=o||await occtimportjs({locateFile:(n)=>'${base}'+n});const p={linearUnit:'millimeter',linearDeflectionType:'bounding_box_ratio',linearDeflection:.0007,angularDeflection:.32},u=new Uint8Array(e.data.b);postMessage({r:e.data.iges?o.ReadIgesFile(u,p):o.ReadStepFile(u,p)})}catch(x){postMessage({error:String(x&&x.message||x)})}}`], { type: 'text/javascript' })));
  return new Promise((ok, mal) => { trabajador.onmessage = (e) => (e.data.error ? mal(new Error(e.data.error)) : ok(e.data.r)); trabajador.onerror = (e) => mal(new Error(e.message)); trabajador.postMessage({ b, iges }, [b]); });
}
const suaviza = (g) => { let x = g.index ? g.toNonIndexed() : g.clone(); for (const k of Object.keys(x.attributes)) if (!['position'].includes(k)) x.deleteAttribute(k); x = toCreasedNormals(x, .56); return mergeVertices(x, 1e-5); };

/* Devuelve {piezas:[{nombre, geo, color}], unidad} sin escalar ni girar */
export async function lee(archivo, base) {
  const ext = archivo.name.split('.').pop().toLowerCase(), b = await archivo.arrayBuffer(); let piezas = [], unidad = 'mm', arriba = 'z';
  if (['step', 'stp', 'iges', 'igs'].includes(ext)) {
    const r = await occt(b, ext[0] === 'i', base); if (!r.success) throw aviso('El archivo no se pudo leer. Vuelve a exportarlo desde Fusion.');
    const hojas = []; const baja = (n, grupo, nivel) => { for (const i of n.meshes) hojas.push({ i, nombre: r.meshes[i].name || n.name, grupo }); n.children.forEach((h) => baja(h, nivel ? grupo : h.name || `pieza ${hojas.length + 1}`, nivel + 1)); };
    let raiz = r.root; while (!raiz.meshes.length && raiz.children.length === 1) raiz = raiz.children[0]; baja(raiz, raiz.name, 0);
    const geo = (i) => { const m = r.meshes[i], g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(m.attributes.position.array), 3)); if (m.attributes.normal) g.setAttribute('normal', new BufferAttribute(new Float32Array(m.attributes.normal.array), 3)); g.setIndex(new BufferAttribute(new Uint32Array(m.index.array), 1)); if (!m.attributes.normal) g.computeVertexNormals(); return g; };
    const color = (i) => r.meshes[i].color || r.meshes[i].brep_faces?.find((f) => f.color)?.color || null;
    if (hojas.length <= 60) piezas = hojas.map((h) => ({ nombre: h.nombre, geo: geo(h.i), color: color(h.i) }));
    else { const por = new Map(); for (const h of hojas) { const k = `${h.grupo}|${color(h.i) || ''}`; if (!por.has(k)) por.set(k, { nombre: h.grupo, color: color(h.i), l: [] }); por.get(k).l.push(geo(h.i)); } piezas = [...por.values()].map((p) => ({ nombre: p.nombre, color: p.color, geo: mergeGeometries(p.l) })); }
  } else if (ext === 'stl') piezas = [{ nombre: archivo.name.replace(/\.\w+$/, ''), geo: suaviza(new STLLoader().parse(b)), color: null }];
  else if (['3mf', 'obj', 'glb'].includes(ext)) {
    let o; if (ext === '3mf') o = new ThreeMFLoader().parse(b); else if (ext === 'obj') { o = new OBJLoader().parse(new TextDecoder().decode(b)); unidad = 'cm'; } else { o = (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(b, '')).scene; unidad = 'm'; arriba = 'y'; }
    o.updateMatrixWorld(true); o.traverse((m) => {
      if (!m.isMesh) return; let g = m.geometry.clone(); if (ext === 'glb') { const q = new BufferGeometry(); for (const k of ['position', 'normal']) if (g.attributes[k]) { const a = g.attributes[k], f = new Float32Array(a.count * 3); for (let i = 0; i < a.count; i++) { f[i * 3] = a.getX(i); f[i * 3 + 1] = a.getY(i); f[i * 3 + 2] = a.getZ(i); } q.setAttribute(k, new BufferAttribute(f, 3)); } if (g.index) q.setIndex(g.index); g = q; }
      g.applyMatrix4(m.matrixWorld); if (ext !== 'glb' || !g.attributes.normal) g = suaviza(g); const mt = Array.isArray(m.material) ? m.material[0] : m.material, c = mt?.color?.clone().convertLinearToSRGB();
      piezas.push({ nombre: m.name || m.parent?.name || `pieza ${piezas.length + 1}`, geo: g, color: c && mt.name !== '' && !MATERIALES[mt.name] ? [c.r, c.g, c.b] : null, mat: MATERIALES[mt?.name] ? mt.name : null });
    });
  } else if (['f3d', 'f3z'].includes(ext)) throw aviso('Ese es el archivo propio de Fusion. Ábrelo, entra a Archivo → Exportar y elige STEP.');
  else throw aviso('Ese formato no sirve. Usa STEP, IGES, STL, 3MF, OBJ o GLB.');
  piezas = piezas.filter((p) => p.geo.attributes.position?.count > 2); if (!piezas.length) throw aviso('El archivo no tiene piezas sólidas.');
  const usados = new Map(); for (const p of piezas) { const n = (p.nombre || 'pieza').trim(), k = usados.get(n) || 0; usados.set(n, k + 1); p.nombre = k ? `${n} ${k + 1}` : n; p.mat ||= propone(p.color); if (p.color) p.propio = lineal(p.color); }
  return { piezas, unidad, arriba, triangulos: piezas.reduce((s, p) => s + (p.geo.index ? p.geo.index.count : p.geo.attributes.position.count) / 3, 0) };
}

/* ---------- Armar: escala a metros, gira y apoya la pieza en el piso ---------- */
const ESC = { mm: .001, cm: .01, m: 1, in: .0254 };
export function arma(d, { unidad = d.unidad, giro = null } = {}) {
  const M = new Matrix4().makeScale(ESC[unidad], ESC[unidad], ESC[unidad]); if (d.arriba === 'z') M.premultiply(new Matrix4().makeRotationX(-Math.PI / 2)); if (giro) M.premultiply(giro);
  const g = new Group(); g.name = 'modelo';
  for (const p of d.piezas) { const q = p.geo.clone().applyMatrix4(M), m = new Mesh(q, material(p.mat, p.propio)); m.name = p.nombre; g.add(m); }
  const c = new Box3().setFromObject(g, true), k = c.getCenter(new Vector3()); for (const m of g.children) m.geometry.translate(-k.x, -c.min.y, -k.z);
  const t = c.getSize(new Vector3()); return { grupo: g, medidas: [t.x * 1000, t.z * 1000, t.y * 1000] };
}

/* ---------- Guardar ---------- */
export async function aGlb(grupo, triangulos = 0) {
  const crudo = await new GLTFExporter().parseAsync(grupo, { binary: true, onlyVisible: false });
  await MeshoptEncoder.ready; await MeshoptDecoder.ready; await MeshoptSimplifier.ready;
  const io = new WebIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
  const doc = await io.readBinary(new Uint8Array(crudo)), pasos = [dedup(), weld()]; doc.setLogger({ debug() {}, info() {}, warn() {}, error: console.error });
  if (triangulos > 260000) pasos.push(simplify({ simplifier: MeshoptSimplifier, ratio: 240000 / triangulos, error: .0006 }));   // modelos muy densos: menos triángulos sin que se note
  await doc.transform(...pasos, meshopt({ encoder: MeshoptEncoder, level: 'medium' })); return io.writeBinary(doc);
}
export const aUsdz = (grupo) => new USDZExporter().parseAsync(grupo, { quickLookCompatible: true });
export async function usdzDeGlb(url) {   // para los modelos que ya están en el sitio
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url); scene.updateMatrixWorld(true); const g = new Group();
  scene.traverse((m) => { if (!m.isMesh) return; const q = new BufferGeometry(); for (const k of ['position', 'normal']) { const a = m.geometry.attributes[k], f = new Float32Array(a.count * 3); for (let i = 0; i < a.count; i++) { f[i * 3] = a.getX(i); f[i * 3 + 1] = a.getY(i); f[i * 3 + 2] = a.getZ(i); } q.setAttribute(k, new BufferAttribute(f, 3)); } if (m.geometry.index) q.setIndex(m.geometry.index); q.applyMatrix4(m.matrixWorld); const x = new Mesh(q, new MeshStandardMaterial({ color: m.material.color, metalness: m.material.metalness, roughness: m.material.roughness })); x.name = m.name; g.add(x); });
  const c = new Box3().setFromObject(g, true), k = c.getCenter(new Vector3()); for (const m of g.children) m.geometry.translate(-k.x, -c.min.y, -k.z); return aUsdz(g);
}
export const zip = (carpeta, archivos) => new Blob([zipSync(Object.fromEntries(Object.entries(archivos).map(([n, d]) => [`${carpeta}/${n}`, [typeof d === 'string' ? strToU8(d) : d, { level: 0 }]])))], { type: 'application/zip' });
export const giro = (eje, g) => (eje === 'x' ? new Matrix4().makeRotationX(g) : eje === 'y' ? new Matrix4().makeRotationY(g) : new Matrix4().makeRotationZ(g));
