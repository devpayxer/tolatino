// Prueba al revés del guardián pruebasSinFotosDeInternet (3 dic): el rojo de main del 3 dic (CI 47081578716, parte 4/8: compa7f, adm7i y pat002 vencieron
// a los 30 s en un goto de sabor-dominicano) era la red del corredor hacia Pexels, de donde la semilla de pruebas sirve las fotos: el «load» esperaba
// esas fotos. Hoy pruebas/lib/sin-internet-precarga.cjs contesta al momento toda imagen de afuera en cada contexto del navegador y pruebas/correr.mjs la
// pone en toda prueba de punta a punta, antes que la del dispositivo (y en ninguna al revés). Aquí:
//   - guardián: se inyecta el defecto, el guardián debe fallar con SU renglón ([pruebasSinFotosDeInternet]); se restaura;
//   - de verdad (sin servidor ni red): la precarga cargada en un proceso aparte debe dejar la ruta en el contexto, con EXTERNA tal cual (afuera sí, local
//     no) y una foto que es una imagen; los casos marcados «verdad» también la tienen que hacer caer con su defecto.
// Con ALREVES_SOLO_TEXTOS (pruebas/alreves/textos.cjs) la precarga contesta por su cuenta el `node guardianes/run.mjs --solo X`: no hay defecto sembrado
// ni se corre lo de verdad.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync, spawnSync } = require('child_process');
const R = ENT.RAIZ;
const LOTE = require('../lib/guardian-lote.cjs');
const G = 'pruebasSinFotosDeInternet', P = 'pruebas/lib/sin-internet-precarga.cjs', C = 'pruebas/correr.mjs', T = 'pruebas/e2e/fotosfuera9t.cjs', A = 'pruebas/reparto.json';
const soloTextos = !!process.env.ALREVES_SOLO_TEXTOS;
if (!soloTextos) LOTE.preparar([G], R); // con el árbol limpio, antes del primer defecto (guardian-lote.cjs)
// [archivo, texto a cambiar, reemplazo, ¿también cae lo de verdad?]
const casos = [
  [P, "(?:localhost|127\\.0\\.0\\.1|\\[::1\\])", "(?:localhost|127\\.0\\.0\\.1|\\[::1\\]|[a-z0-9.-]*pexels\\.com)", true],
  [P, "const EXTERNA = /^https?:\\/\\/(?!", "const EXTERNA = /^https:\\/\\/images\\.pexels\\.com\\/(?!", true],
  [P, "if (route.request().resourceType() === 'image') return route.fulfill(", "if (route.request().resourceType() === 'image') return route.abort(); if (0) return route.fulfill(", false],
  [P, "  return route.fallback();\n", "  return route.continue();\n", false],
  [P, "  await ctx.route(EXTERNA, contestar);\n", "", true],
  [P, "    P.launch = async function (...a) { return cubrirNavegador(await launch.apply(this, a)); };\n", "", true],
  [P, "    P.launchPersistentContext = async function (...a) { return cubrir(await persistente.apply(this, a)); };\n", "", false],
  [P, "  b.newContext = async (...a) => cubrir(await nc(...a));\n", "", true],
  [P, "{\n  const orig = Module._load;", "if (process.env.PRUEBAS_FOTOS_DE_INTERNET !== '1') {\n  const orig = Module._load;", false],
  // correr.mjs: sin la precarga en el carril de punta a punta; DESPUÉS de la del dispositivo; también al carril al revés (rompe la huella del árbol).
  [C, ' : t.carril === "e2e" ? { ...ENV, NODE_OPTIONS: `${SIN_INTERNET} ${ENV.NODE_OPTIONS ?? ""}`.trim() } : ENV);', ' : ENV);', false],
  [C, 'NODE_OPTIONS: `${SIN_INTERNET} ${ENV.NODE_OPTIONS ?? ""}`.trim() }', 'NODE_OPTIONS: `${ENV.NODE_OPTIONS ?? ""} ${SIN_INTERNET}`.trim() }', false],
  [C, 'const envDe = (t) => (t.carril === "alreves" && vigia.ini ? { ...ENV,', 'const envDe = (t) => (t.carril === "alreves" && vigia.ini ? { ...ENV, _f: SIN_INTERNET,', false],
  [T, '  if (sinPrecarga) delete env.NODE_OPTIONS;', '  if (sinPrecarga) env.NODE_OPTIONS = "";', false],
  [A, '   "fotosfuera9t",\n', '', false],
];

// ── lo de verdad: la precarga en un proceso aparte, con un «playwright» de juguete (sin navegador ni red) ───────────────────────────────
const verdad = () => {
  if (soloTextos) return [];
  const prog = `
const Module = require('module');
const rutas = [];
class Ctx { async route(re, fn) { rutas.push([re, fn]); } }
class Br { async newContext() { return new Ctx(); } }
class BT { async launch() { return new Br(); } async launchPersistentContext() { return new Ctx(); } }
const pw = { chromium: new BT(), webkit: new BT() };
const base = Module._load;
Module._load = function (req, ...r) { return req === 'playwright' ? pw : base.call(this, req, ...r); };
require(${JSON.stringify(path.join(R, P))});
(async () => {
  const f = [];
  const { chromium, webkit } = require('playwright');
  const b = await chromium.launch(); await b.newContext(); await (await webkit.launch()).newContext(); await chromium.launchPersistentContext('/tmp/x');
  if (rutas.length !== 3) f.push('contextos con la ruta: ' + rutas.length + ' de 3');
  const re = rutas[0]?.[0];
  if (!(re instanceof RegExp)) f.push('la ruta no es la de EXTERNA');
  else {
    for (const u of ['https://images.pexels.com/photos/1/a.jpeg', 'http://otra.example.com/x.png', 'https://images.unsplash.com/y']) if (!re.test(u)) f.push('no cubre ' + u);
    for (const u of ['http://localhost/a.png', 'http://127.0.0.1/medios/b.webp', 'http://[::1]/c']) if (re.test(u)) f.push('cubre lo local ' + u);
  }
  // Una imagen de afuera: fulfill con la foto propia (200, imagen); lo demás: fallback.
  const hecho = [];
  const ruta = (tipo) => ({ request: () => ({ resourceType: () => tipo }), fulfill: async (o) => hecho.push(['fulfill', o]), fallback: async () => hecho.push(['fallback']), continue: async () => hecho.push(['continue']), abort: async () => hecho.push(['abort']) });
  if (rutas[0]) { await rutas[0][1](ruta('image')); await rutas[0][1](ruta('script')); }
  const [a, z] = hecho;
  if (!a || a[0] !== 'fulfill' || a[1].status !== 200 || !/^image\\//.test(a[1].contentType) || !(a[1].body?.length > 60)) f.push('la imagen de afuera no se contesta con la foto propia: ' + JSON.stringify(a?.[0]));
  if (!z || z[0] !== 'fallback') f.push('lo que no es imagen no sigue con fallback: ' + JSON.stringify(z?.[0]));
  console.log(JSON.stringify(f));
})().catch((e) => { console.log(JSON.stringify(['el proceso cayó: ' + String(e.message).slice(0, 200)])); });`;
  const env = { ...process.env }; delete env.NODE_OPTIONS;
  const r = spawnSync(process.execPath, ['-e', prog], { cwd: R, env, encoding: 'utf8', timeout: 60000 });
  try { return JSON.parse(String(r.stdout).trim().split('\n').pop()); } catch { return [`el proceso no contestó: ${String(r.stderr).trim().split('\n').pop()?.slice(0, 200) || 'sin salida'}`]; }
};

let bien = 0, total = 0;
const correr = () => {
  try { if (soloTextos) execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); else LOTE.correrGuardian(G, R); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; return [!!l, l]; }
};
// Sin defecto: el guardián en verde y lo de verdad en verde (si no, «cae con el defecto» no diría nada).
{
  total++; const r = correr(); if (!r[0] && !r[1]) { bien++; console.log('  ✓ sin defecto, el guardián en verde'); } else console.log(`  ✗ sin defecto, el guardián falla: ${r[1]}`);
  if (!soloTextos) { total++; const f = verdad(); if (!f.length) { bien++; console.log('  ✓ de verdad, sin defecto: cada contexto con la ruta, afuera sí y local no, la imagen con la foto propia y lo demás sigue'); } else console.log(`  ✗ de verdad, sin defecto, falla: ${f.join('; ').slice(0, 300)}`); }
}
for (const [f, a, b, conVerdad] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  total++;
  if (!orig.includes(a)) { console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 80)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r, v = null; try { r = correr(); if (conVerdad && !soloTextos) v = verdad(); } finally { fs.writeFileSync(ruta, orig); }
  console.log(`  ${r[0] ? '✓' : '✗'} ${G} al revés (${f.split('/').pop()}: ${a.trim().slice(0, 60)})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`); if (r[0]) bien++;
  if (conVerdad && !soloTextos) { total++; if (v.length) { bien++; console.log(`    ✓ de verdad también cae (${v[0].slice(0, 100)})`); } else console.log('    ✗ de verdad NO cayó con el defecto sembrado'); }
}
LOTE.cerrar();
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
