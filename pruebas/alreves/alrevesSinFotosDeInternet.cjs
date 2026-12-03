// Prueba al revés del guardián pruebasSinFotosDeInternet (3 dic): el rojo de main del 3 dic (CI 47081578716, parte 4/8: compa7f, adm7i y pat002 vencieron
// a los 30 s en un goto de sabor-dominicano) era la red del corredor hacia Pexels, de donde la semilla de pruebas sirve las fotos: el «load» esperaba
// esas fotos. Hoy pruebas/lib/sin-internet-precarga.cjs contesta al momento toda imagen de afuera en cada página del navegador y pruebas/correr.mjs la
// pone en toda prueba de punta a punta, antes que la del dispositivo (y en ninguna al revés). 3 dic (tarde, CI 47112016905: svc4h2, tra4w y compa7e): en
// Chromium sin ruta de Playwright (paraba TODA petición y apagaba la caché), con una sesión del protocolo que para solo las imágenes. Aquí:
//   - guardián: se inyecta el defecto, el guardián debe fallar con SU renglón ([pruebasSinFotosDeInternet]); se restaura;
//   - de verdad (sin servidor ni red): la precarga cargada en un proceso aparte, con un «playwright» de juguete, debe dejar en Chromium cada página con
//     la sesión que para SOLO imágenes antes de devolverla (newPage, la que se abre sola, la primera de launchPersistentContext) y ninguna ruta; la imagen
//     de afuera contestada con una foto y la local que sigue; en WebKit, la ruta de antes. Los casos marcados «verdad» también la tienen que hacer caer.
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
  // Chromium: lo de la primera versión (una ruta para todo lo de afuera) vuelve → para toda petición y apaga la caché (CI 47112016905).
  [P, "  if (motor !== 'chromium') { await ctx.route(EXTERNA, contestar); return ctx; }\n", "  await ctx.route(EXTERNA, contestar);\n  if (motor !== 'chromium') return ctx;\n", true],
  [P, "  if (motor !== 'chromium') { await ctx.route(EXTERNA, contestar); return ctx; }\n", "  await ctx.route(EXTERNA, contestar); return ctx;\n", true],
  // El navegador para más que las imágenes (todo, o todo lo de un patrón sin tipo).
  [P, "{ urlPattern: 'http://*', resourceType: 'Image', requestStage: 'Request' }, { urlPattern: 'https://*', resourceType: 'Image', requestStage: 'Request' }", "{ urlPattern: '*', requestStage: 'Request' }", true],
  [P, "{ urlPattern: 'https://*', resourceType: 'Image', requestStage: 'Request' }];", "{ urlPattern: 'https://*', requestStage: 'Request' }];", true],
  // La imagen de afuera no se contesta (sigue a la red) / la local se contesta con la foto.
  [P, "    ? s.send('Fetch.fulfillRequest',", "    ? s.send('Fetch.continueRequest',", true],
  [P, "  const r = EXTERNA.test(e.request.url)\n", "  const r = /^https?:/.test(e.request.url)\n", true],
  // Una página que la prueba usa antes de quedar cubierta; las que se abren solas; la primera de launchPersistentContext.
  [P, "const p = await np(...a); await cubrirPagina(p); return p;", "const p = await np(...a); cubrirPagina(p).catch(() => {}); return p;", true],
  [P, "  ctx.on('page', (p) => { cubrirPagina(p).catch(() => {}); }); // las que se abren solas (window.open, target=_blank)\n", "", true],
  [P, "  for (const p of ctx.pages()) await cubrirPagina(p); // la primera página de launchPersistentContext\n", "", true],
  [P, "    P.launch = async function (...a) { return cubrirNavegador(await launch.apply(this, a), this.name()); };\n", "", true],
  [P, "    P.launchPersistentContext = async function (...a) { return cubrir(await persistente.apply(this, a), this.name()); };\n", "", true],
  [P, "  b.newContext = async (...a) => cubrir(await nc(...a), motor);\n", "", true],
  // WebKit (otro motor): la ruta de antes.
  [P, "if (route.request().resourceType() === 'image') return route.fulfill(", "if (route.request().resourceType() === 'image') return route.abort(); if (0) return route.fulfill(", true],
  [P, "  return route.fallback();\n", "  return route.continue();\n", true],
  [P, "{\n  const orig = Module._load;", "if (process.env.PRUEBAS_FOTOS_DE_INTERNET !== '1') {\n  const orig = Module._load;", false],
  // correr.mjs: sin la precarga en el carril de punta a punta; DESPUÉS de la del dispositivo; también al carril al revés (rompe la huella del árbol).
  [C, ' : t.carril === "e2e" ? { ...ENV, NODE_OPTIONS: `${SIN_INTERNET} ${ENV.NODE_OPTIONS ?? ""}`.trim() } : ENV);', ' : ENV);', false],
  [C, 'NODE_OPTIONS: `${SIN_INTERNET} ${ENV.NODE_OPTIONS ?? ""}`.trim() }', 'NODE_OPTIONS: `${ENV.NODE_OPTIONS ?? ""} ${SIN_INTERNET}`.trim() }', false],
  [C, 'const envDe = (t) => (t.carril === "alreves" && vigia.ini ? { ...ENV,', 'const envDe = (t) => (t.carril === "alreves" && vigia.ini ? { ...ENV, _f: SIN_INTERNET,', false],
  [T, '  if (sinPrecarga) delete env.NODE_OPTIONS;', '  if (sinPrecarga) env.NODE_OPTIONS = "";', false],
  // fotosfuera9t deja de medir la caché del navegador (lo que cazó la ruta de la primera versión) o deja de comprobar que la medida sirve.
  [T, '    ok(con.every((f) => f.cache === 0), ', '    ok(true || con.every((f) => f.cache === 0), ', false],
  [T, '    ok(sin.cache === 0, ', '    ok(true || sin.cache === 0, ', false],
  [A, '   "fotosfuera9t",\n', '', false],
];

// ── lo de verdad: la precarga en un proceso aparte, con un «playwright» de juguete (sin navegador ni red) ───────────────────────────────
// Lo que el juguete imita: BrowserType (chromium y webkit comparten prototipo y se distinguen por name()), el navegador, el contexto (route, on('page'),
// pages(), newPage, newCDPSession solo en Chromium) y la sesión (on, send; cada envío tarda un poco, como el de verdad).
const JUGUETE = `
const Module = require('module');
const espera = (ms = 5) => new Promise((r) => setTimeout(r, ms));
class Sesion { constructor(pg) { this.pg = pg; this.h = {}; } on(ev, fn) { this.h[ev] = fn; } async send(m, a) { await espera(); this.pg.envios.push([m, a]); if (m === 'Fetch.enable') this.pg.patrones = a.patterns; return {}; } }
class Page { constructor(ctx) { this.ctx = ctx; this.envios = []; this.patrones = null; this.sesion = null; } context() { return this.ctx; } isClosed() { return false; } }
class Ctx {
  constructor(motor, conPagina) { this.motor = motor; this.rutas = []; this.h = {}; this.paginas = conPagina ? [new Page(this)] : []; }
  async route(re, fn) { this.rutas.push([re, fn]); }
  on(ev, fn) { (this.h[ev] ??= []).push(fn); }
  pages() { return this.paginas; }
  async newCDPSession(pg) { if (this.motor !== 'chromium') throw new Error('solo en Chromium'); await espera(); return (pg.sesion = new Sesion(pg)); }
  abrir() { const p = new Page(this); this.paginas.push(p); for (const f of this.h.page ?? []) f(p); return p; }
  async newPage() { await espera(); return this.abrir(); }
}
class Br { constructor(m) { this.m = m; } async newContext() { return new Ctx(this.m, false); } }
class BT { constructor(m) { this.m = m; } name() { return this.m; } async launch() { return new Br(this.m); } async launchPersistentContext() { return new Ctx(this.m, true); } }
const pw = { chromium: new BT('chromium'), webkit: new BT('webkit') };
const base = Module._load;
Module._load = function (req, ...r) { return req === 'playwright' ? pw : base.call(this, req, ...r); };
require(process.argv[1]);
(async () => {
  const f = [];
  const { chromium, webkit } = require('playwright');
  const LOCAL = ['http://localhost/a.png', 'http://localhost:3240/medios/b.webp', 'http://127.0.0.1/medios/b.webp', 'http://[::1]/c'];
  const AFUERA = ['https://images.pexels.com/photos/1/a.jpeg', 'http://otra.example.com/x.png', 'https://images.unsplash.com/y'];
  const soloImagenes = (pg, quien) => {
    const pt = pg?.patrones;
    if (!pt) return f.push(quien + ': sin la sesión que para las imágenes cuando la prueba la tiene');
    const urls = pt.map((x) => x.urlPattern).sort().join(' ');
    if (pt.length !== 2 || urls !== 'http://* https://*' || !pt.every((x) => x.resourceType === 'Image')) f.push(quien + ': el navegador para más que las imágenes: ' + JSON.stringify(pt));
  };
  // Chromium: newContext → newPage (cubierta al devolverla), ninguna ruta; la que se abre sola; la primera de launchPersistentContext.
  const ctx = await (await chromium.launch()).newContext();
  const pg = await ctx.newPage();
  soloImagenes(pg, 'newPage');
  if (ctx.rutas.length) f.push('Chromium con ruta de Playwright (para toda petición y apaga la caché): ' + ctx.rutas.length);
  const sola = ctx.abrir(); await espera(60); soloImagenes(sola, 'la que se abre sola');
  const pc = await chromium.launchPersistentContext('/tmp/x'); await espera(60); soloImagenes(pc.pages()[0], 'la primera de launchPersistentContext');
  if (pc.rutas.length) f.push('launchPersistentContext de Chromium con ruta: ' + pc.rutas.length);
  // Lo que contesta la sesión: la imagen de afuera, con la foto (200, imagen); la local sigue.
  const h = pg.sesion?.h['Fetch.requestPaused'];
  if (!h) f.push('la sesión no escucha Fetch.requestPaused');
  else {
    let id = 0; const de = {};
    for (const u of [...AFUERA, ...LOCAL]) { de[++id] = u; h({ requestId: String(id), request: { url: u } }); }
    await espera(60);
    for (const [m, a] of pg.envios.filter(([m]) => m !== 'Fetch.enable')) {
      const u = de[a.requestId], fuera = AFUERA.includes(u);
      if (fuera && (m !== 'Fetch.fulfillRequest' || a.responseCode !== 200 || !a.responseHeaders.some((x) => x.name === 'content-type' && /^image\\//.test(x.value)) || !(a.body?.length > 80))) f.push('la imagen de afuera no se contesta con la foto propia: ' + u + ' → ' + m);
      if (!fuera && m !== 'Fetch.continueRequest') f.push('la imagen local no sigue tal cual: ' + u + ' → ' + m);
    }
    if (pg.envios.filter(([m]) => m !== 'Fetch.enable').length !== AFUERA.length + LOCAL.length) f.push('no contestó todas las imágenes paradas');
  }
  // WebKit (sin ese protocolo): la ruta de antes, para lo de afuera; contesta la imagen y deja seguir lo demás.
  const wc = await (await webkit.launch()).newContext();
  const re = wc.rutas[0]?.[0];
  if (wc.rutas.length !== 1 || !(re instanceof RegExp)) f.push('WebKit sin la ruta de EXTERNA: ' + wc.rutas.length);
  else {
    for (const u of AFUERA) if (!re.test(u)) f.push('WebKit: la ruta no cubre ' + u);
    for (const u of LOCAL) if (re.test(u)) f.push('WebKit: la ruta cubre lo local ' + u);
    const hecho = [];
    const ruta = (tipo) => ({ request: () => ({ resourceType: () => tipo }), fulfill: async (o) => hecho.push(['fulfill', o]), fallback: async () => hecho.push(['fallback']), continue: async () => hecho.push(['continue']), abort: async () => hecho.push(['abort']) });
    await wc.rutas[0][1](ruta('image')); await wc.rutas[0][1](ruta('script'));
    const [a, z] = hecho;
    if (!a || a[0] !== 'fulfill' || a[1].status !== 200 || !/^image\\//.test(a[1].contentType) || !(a[1].body?.length > 60)) f.push('WebKit: la imagen de afuera no se contesta con la foto propia: ' + JSON.stringify(a?.[0]));
    if (!z || z[0] !== 'fallback') f.push('WebKit: lo que no es imagen no sigue con fallback: ' + JSON.stringify(z?.[0]));
  }
  console.log(JSON.stringify(f));
})().catch((e) => { console.log(JSON.stringify(['el proceso cayó: ' + String(e.message).slice(0, 200)])); });`;
const verdad = () => {
  if (soloTextos) return [];
  const env = { ...process.env }; delete env.NODE_OPTIONS;
  const r = spawnSync(process.execPath, ['-e', JUGUETE, path.join(R, P)], { cwd: R, env, encoding: 'utf8', timeout: 60000 });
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
  if (!soloTextos) { total++; const f = verdad(); if (!f.length) { bien++; console.log('  ✓ de verdad, sin defecto: en Chromium cada página para solo imágenes antes de usarla y sin ruta, la de afuera con la foto y la local sigue; en WebKit la ruta'); } else console.log(`  ✗ de verdad, sin defecto, falla: ${f.join('; ').slice(0, 300)}`); }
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
