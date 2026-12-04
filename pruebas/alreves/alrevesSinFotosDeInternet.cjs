// Prueba al revés del guardián pruebasSinFotosDeInternet (3 dic): el rojo de main del 3 dic (CI 47081578716, parte 4/8: compa7f, adm7i y pat002 vencieron
// a los 30 s en un goto de sabor-dominicano) era la red del corredor hacia Pexels, de donde la semilla de pruebas sirve las fotos: el «load» esperaba
// esas fotos. Hoy pruebas/lib/sin-internet-precarga.cjs contesta al momento toda imagen de afuera en cada página del navegador y pruebas/correr.mjs la
// pone en toda prueba de punta a punta, antes que la del dispositivo (y en ninguna al revés). 3 dic (tarde, CI 47112016905: svc4h2, tra4w y compa7e): en
// Chromium sin ruta de Playwright (paraba TODA petición y apagaba la caché), con una sesión del protocolo que para solo las imágenes. Aquí:
//   - guardián: se inyecta el defecto, el guardián debe fallar con SU renglón ([pruebasSinFotosDeInternet]); se restaura;
//   - de verdad (sin servidor ni red): la precarga cargada en un proceso aparte, con un «playwright» de juguete, debe dejar en Chromium cada página con
//     la sesión que para SOLO imágenes antes de devolverla (newPage, la que se abre sola, la primera de launchPersistentContext) y ninguna ruta; la imagen
//     de afuera contestada con una foto y la local que sigue; en WebKit (4 dic, CI 47199074230), ninguna ruta: el navegador sale por el proxy de la
//     precarga (lo local directo), que contesta de verdad la imagen de afuera con la foto (http y, por TLS, https), lleva lo demás a su destino (aquí,
//     al proxy que la prueba puso) y rechaza lo local; sus contextos con ignoreHTTPSErrors. Los casos marcados «verdad» también la tienen que hacer caer.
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
  // Lo de la primera versión (una ruta para todo lo de afuera) vuelve, en los dos motores o solo en WebKit → para toda petición y apaga la caché
  // (CI 47112016905 en Chromium; CI 47199074230 en WebKit).
  [P, "  if (motor !== 'chromium') return ctx; // WebKit", "  await ctx.route(EXTERNA, (r) => r.fallback());\n  if (motor !== 'chromium') return ctx; // WebKit", true],
  [P, "  if (motor !== 'chromium') return ctx; // WebKit", "  if (motor !== 'chromium') { await ctx.route(EXTERNA, (r) => r.fallback()); return ctx; } // WebKit", true],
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
  [P, "    P.launch = async function (...a) { if (this.name() !== 'chromium') a = [await conProxy(a[0]), ...a.slice(1)]; return cubrirNavegador(await launch.apply(this, a), this.name()); };\n", "", true],
  [P, "    P.launchPersistentContext = async function (...a) { if (this.name() !== 'chromium') a = [a[0], conCertificado(await conProxy(a[1])), ...a.slice(2)]; return cubrir(await persistente.apply(this, a), this.name()); };\n", "", true],
  [P, "  b.newContext = async (...a) => cubrir(await nc(...(motor === 'chromium' ? a : [conCertificado(a[0]), ...a.slice(1)])), motor);\n", "", true],
  // WebKit: el navegador sin el proxy de la precarga; lo local por el proxy (sin bypass); el contexto sin aceptar su certificado.
  [P, "if (this.name() !== 'chromium') a = [await conProxy(a[0]), ...a.slice(1)]; ", "", true],
  [P, "bypass: [LOCALES, o.proxy?.bypass]", "bypass: [o.proxy?.bypass]", true],
  [P, "({ ...(o ?? {}), ignoreHTTPSErrors: true })", "({ ...(o ?? {}) })", true],
  // El proxy: la imagen de afuera no se contesta (sigue a la red), o solo la que trae un Accept de imagen; lo local se contesta con la foto; lo que no
  // es imagen no llega a su destino (ni al proxy de la prueba); lo de TLS no se abre.
  [P, "  if (esImagen(req)) { res.writeHead(200,", "  if (false && esImagen(req)) { res.writeHead(200,", true],
  [P, "req.headers['sec-fetch-dest'] === 'image' || (req.headers.accept", "(req.headers.accept", true],
  [P, "  if (!EXTERNA.test(url)) { res.writeHead(502); return res.end(); }", "", true],
  [P, "  if (!arriba) return mandar({});\n", "  return mandar({});\n", true],
  [P, "    dentro.emit('connection', t);\n", "    sock.destroy();\n", true],
  [P, "{\n  const orig = Module._load;", "if (process.env.PRUEBAS_FOTOS_DE_INTERNET !== '1') {\n  const orig = Module._load;", false],
  // correr.mjs: sin la precarga en el carril de punta a punta; DESPUÉS de la del dispositivo; también al carril al revés (rompe la huella del árbol).
  [C, ' : t.carril === "e2e" ? { ...ENV, NODE_OPTIONS: `${SIN_INTERNET} ${ENV.NODE_OPTIONS ?? ""}`.trim() } : ENV);', ' : ENV);', false],
  [C, 'NODE_OPTIONS: `${SIN_INTERNET} ${ENV.NODE_OPTIONS ?? ""}`.trim() }', 'NODE_OPTIONS: `${ENV.NODE_OPTIONS ?? ""} ${SIN_INTERNET}`.trim() }', false],
  [C, 'const envDe = (t) => (t.carril === "alreves" && vigia.ini ? { ...ENV,', 'const envDe = (t) => (t.carril === "alreves" && vigia.ini ? { ...ENV, _f: SIN_INTERNET,', false],
  [T, '  if (sinPrecarga) delete env.NODE_OPTIONS;', '  if (sinPrecarga) env.NODE_OPTIONS = "";', false],
  // fotosfuera9t deja de medir la caché del navegador (lo que cazó la ruta de la primera versión) o deja de comprobar que la medida sirve.
  [T, '    ok(con.every((f) => f.cache === 0), ', '    ok(true || con.every((f) => f.cache === 0), ', false],
  [T, '    ok(sin.cache === 0, ', '    ok(true || sin.cache === 0, ', false],
  // … o mide con algo que en WebKit no distingue (los bytes de transferSize), o no cuenta lo que le llega al medidor.
  [T, '    const cache = cargas === 2 ? veces - 1 : -1;', '    const cache = 0;', false],
  [T, "  if (q.url === '/m.js') { veces++; ", "  if (q.url === '/m.js') { ", false],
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
class Br { constructor(m, o) { this.m = m; this.opciones = o; } async newContext(o) { const c = new Ctx(this.m, false); c.opciones = o; return c; } }
class BT { constructor(m) { this.m = m; } name() { return this.m; } async launch(o) { return new Br(this.m, o); } async launchPersistentContext(d, o) { const c = new Ctx(this.m, true); c.opciones = o; return c; } }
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
  // WebKit: ninguna ruta; el navegador sale por el proxy de la precarga (con el proxy de la prueba arriba) y lo local va directo; el contexto acepta
  // su certificado. Lo de verdad: peticiones reales a ese proxy, como las haría el navegador.
  const http = require('http'), tls = require('tls');
  const llegaron = [];
  const arriba = http.createServer((q, s) => { llegaron.push(q.url); s.writeHead(200, { 'content-type': 'text/plain' }); s.end('arriba'); });
  await new Promise((r) => arriba.listen(0, '127.0.0.1', r));
  const wb = await webkit.launch({ proxy: { server: 'http://127.0.0.1:' + arriba.address().port } });
  const wc = await wb.newContext({ viewport: { width: 390, height: 844 } });
  if (wc.rutas.length) f.push('WebKit con ruta de Playwright (para toda petición y apaga la caché): ' + wc.rutas.length);
  if (!wc.opciones || wc.opciones.ignoreHTTPSErrors !== true || !wc.opciones.viewport) f.push('WebKit: el contexto no acepta el certificado del proxy (o pierde sus opciones): ' + JSON.stringify(wc.opciones));
  const px = wb.opciones && wb.opciones.proxy, pb = String((px && px.bypass) || '').split(',');
  const puerto = px && /^http:[/][/]127[.]0[.]0[.]1:[0-9]+$/.test(px.server) ? Number(px.server.split(':').pop()) : 0;
  if (!puerto || puerto === arriba.address().port) f.push('WebKit: el navegador no sale por el proxy de la precarga: ' + JSON.stringify(px));
  for (const h of ['localhost', '127.0.0.1', '[::1]']) if (!pb.includes(h)) f.push('WebKit: lo local pasa por el proxy (falta ' + h + ' en bypass): ' + JSON.stringify(px));
  const pc2 = await webkit.launchPersistentContext('/tmp/x', {});
  if (pc2.rutas.length || !pc2.opciones || !pc2.opciones.proxy || pc2.opciones.ignoreHTTPSErrors !== true) f.push('WebKit: launchPersistentContext sin el proxy o sin aceptar su certificado: ' + JSON.stringify(pc2.opciones));
  if (puerto) {
    const leer = (x) => new Promise((ok) => { const b = []; x.on('data', (d) => b.push(d)); x.on('end', () => ok({ estado: x.statusCode, tipo: x.headers['content-type'] || '', n: Buffer.concat(b).length, txt: Buffer.concat(b).toString('latin1').slice(0, 20) })); });
    const plano = (url, headers) => new Promise((ok) => { const q = http.request({ host: '127.0.0.1', port: puerto, path: url, headers }, (x) => leer(x).then(ok)); q.on('error', (e) => ok({ estado: 0, error: e.message })); q.setTimeout(5000, () => { q.destroy(); ok({ estado: 0, error: 'sin respuesta' }); }); q.end(); });
    const seguro = (host, ruta, headers) => new Promise((ok) => {
      const fin = (r) => ok(r);
      const c = http.request({ host: '127.0.0.1', port: puerto, method: 'CONNECT', path: host + ':443' });
      c.on('connect', (r, sock) => {
        const t = tls.connect({ socket: sock, servername: host, rejectUnauthorized: false }, () => {
          const q = http.request({ createConnection: () => t, host, path: ruta, headers: { host, ...headers } }, (x) => leer(x).then(fin));
          q.on('error', (e) => fin({ estado: 0, error: e.message })); q.end();
        });
        t.on('error', (e) => fin({ estado: 0, error: e.message }));
      });
      c.on('error', (e) => fin({ estado: 0, error: e.message }));
      c.setTimeout(5000, () => { c.destroy(); fin({ estado: 0, error: 'sin respuesta' }); });
      c.end();
    });
    const foto = (r) => r.estado === 200 && r.tipo.startsWith('image/') && r.n > 80;
    const IMG = { accept: 'image/webp,image/*;q=0.8,*/*;q=0.5', 'sec-fetch-dest': 'image' };
    let r = await plano('http://otra.example.com/x.png', IMG); if (!foto(r)) f.push('WebKit: la imagen de afuera (http) no se contesta con la foto: ' + JSON.stringify(r));
    r = await plano('http://otra.example.com/y.png', { accept: '*/*', 'sec-fetch-dest': 'image' }); if (!foto(r)) f.push('WebKit: la imagen de afuera sin Accept de imagen (Sec-Fetch-Dest) no se contesta con la foto: ' + JSON.stringify(r));
    r = await seguro('images.pexels.com', '/photos/1/a.jpeg', IMG); if (!foto(r)) f.push('WebKit: la imagen de afuera por TLS (las de la semilla) no se contesta con la foto: ' + JSON.stringify(r));
    r = await plano('http://otra.example.com/pagina', { accept: 'text/html', 'sec-fetch-dest': 'document' });
    if (r.estado !== 200 || r.txt !== 'arriba' || !llegaron.includes('http://otra.example.com/pagina')) f.push('WebKit: lo que no es imagen no sigue a su destino (aquí, el proxy de la prueba): ' + JSON.stringify(r));
    for (const u of ['http://localhost/a.png', 'http://127.0.0.1/medios/b.webp', 'http://[::1]/c']) { r = await plano(u, IMG); if (r.estado !== 502) f.push('WebKit: el proxy contesta lo local (tiene que ir directo): ' + u + ' → ' + JSON.stringify(r)); }
  }
  arriba.close();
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
  if (!soloTextos) { total++; const f = verdad(); if (!f.length) { bien++; console.log('  ✓ de verdad, sin defecto: en Chromium cada página para solo imágenes antes de usarla y sin ruta, la de afuera con la foto y la local sigue; en WebKit sin ruta, el proxy de la precarga con lo local directo'); } else console.log(`  ✗ de verdad, sin defecto, falla: ${f.join('; ').slice(0, 300)}`); }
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
