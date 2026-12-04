// 3 dic · Ninguna prueba espera una foto de internet (pruebas/lib/sin-internet-precarga.cjs, que correr.mjs pone en toda prueba). El rojo de main del 3 dic
// (CI 47081578716, 59c13d6, parte 4/8): compa7f (dos veces), adm7i y pat002 vencieron a los 30 s en `page.goto` de páginas de Sabor Dominicano. El servidor
// contestaba y la base no tenía nada tomado; lo que no terminaba era la foto del negocio, que la semilla de pruebas sirve desde images.pexels.com: la red
// del corredor hacia Pexels se colgó y el «load» del goto no salía. Aquí la red hacia afuera se cuelga A PROPÓSITO (el navegador sale por un «proxy»
// local que acepta la conexión y nunca contesta; localhost va directo) y se abren las TRES páginas de aquel rojo:
//   1 · SIN la precarga (un proceso aparte sin NODE_OPTIONS): el goto vence — el defecto se reproduce (si no venciera, esta prueba no
//       probaría nada y lo dice);
//   2 · CON la precarga: cada goto carga en segundos, la foto se ve (completa, con su ancho) y su dirección sigue siendo la de la semilla; lo que no es
//       una imagen no se toca.
// Guardián pruebasSinFotosDeInternet; al revés: alrevesSinFotosDeInternet.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const { execSync, spawnSync } = require('child_process'); const net = require('net');
const B = ENT.B;
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`, { stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
let n = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const NEG = 'sabor-dominicano', DUENO = '5705550133', ADM = '5705550199';
const PAGINAS = [[ADM, `/admin/negocios/${NEG}?tab=compa`], [DUENO, `/panel/${NEG}/compa`], [DUENO, `/panel/${NEG}/cobros/patrocinio`]];

// Lo que hace cada navegador (aquí y en el proceso sin la precarga): entra con su teléfono, abre la página (goto con «load», 30 s como las pruebas) y dice
// cuánto tardó, si venció y cómo quedaron las fotos de Pexels. Una línea JSON por página.
const ABRIR = `
const { chromium } = require('playwright'), { execSync } = require('child_process'), http = require('http');
const [B, DB, puerto, paginas, tope] = JSON.parse(process.argv[1]);
// La caché del navegador, medida por quien sirve: un servidor de este proceso cuenta cuántas veces le llega /m.js («immutable»). El contexto lo carga dos
// veces como script; con la caché encendida le llega una sola. (performance.transferSize no sirve en WebKit: da los bytes también en la segunda.)
let veces = 0;
const medidor = http.createServer((q, s) => {
  if (q.url === '/m.js') { veces++; s.writeHead(200, { 'content-type': 'text/javascript', 'cache-control': 'public, max-age=31536000, immutable' }); return s.end('window.__m = (window.__m || 0) + 1;'); }
  s.writeHead(200, { 'content-type': 'text/html' }); s.end('<!doctype html><title>medidor</title>');
});
const sql = (q) => execSync('docker exec ' + DB + ' psql -U tolatino -d tolatino -At -c "' + q + '"').toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
(async () => {
  await new Promise((r) => medidor.listen(0, '127.0.0.1', r));
  const br = await chromium.launch({ proxy: { server: 'http://127.0.0.1:' + puerto, bypass: 'localhost,127.0.0.1' } });
  for (const [tel, url] of paginas) {
    const c = await br.newContext({ viewport: { width: 1360, height: 900 } }), p = await c.newPage();
    await p.goto(B + '/entrar', { waitUntil: 'domcontentloaded' }); sql('delete from otp_codes');
    const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba });
    // Cada foto de Pexels que la página pide (en <img> o de fondo en el CSS): si terminó, con qué estado y cuántos bytes.
    const fotos = new Map(), dePexels = (r) => /^https:\\/\\/images\\.pexels\\.com\\//.test(r.url());
    p.on('request', (r) => { if (dePexels(r)) fotos.set(r, { src: r.url().slice(0, 120), tipo: r.resourceType(), termino: false }); });
    p.on('requestfinished', async (r) => { const f = fotos.get(r); if (!f) return; const x = await r.response().catch(() => null); f.termino = true; f.estado = x?.status() ?? 0; f.bytes = (await x?.body().catch(() => null))?.length ?? 0; });
    p.on('requestfailed', (r) => { const f = fotos.get(r); if (f) f.fallo = r.failure()?.errorText ?? 'falló'; });
    const t0 = Date.now(); let vencio = false;
    try { await p.goto(B + url, { timeout: tope }); } catch (e) { if (e.name !== 'TimeoutError') throw e; vencio = true; }
    const ms = Date.now() - t0;
    await p.waitForTimeout(300);
    // La dirección que la página pinta sigue siendo la de la semilla (el fondo o el src): nada se reescribe.
    const enLaPagina = await p.evaluate(() => [...document.querySelectorAll('*')].some((el) => /images\\.pexels\\.com/.test(getComputedStyle(el).backgroundImage) || /images\\.pexels\\.com/.test(el.currentSrc || el.src || '')));
    const texto = (await p.innerText('body').catch(() => '')).replace(/\\s+/g, ' ').slice(0, 4000);
    // La caché del navegador (lo que no es una foto de afuera no se toca): en ESTE contexto, una página del medidor (127.0.0.1, va directo) carga dos veces
    // el mismo script «immutable»; la segunda sale de la caché y al medidor le llega una vez (cache 0). Una ruta de Playwright en el contexto la apaga (y
    // para toda petición), en Chromium y en WebKit: así cayeron svc4h2, tra4w y compa7e (CI 47112016905) y, en WebKit, tra4w y fe4ia (CI 47199074230).
    veces = 0;
    const q = await c.newPage(); await q.goto('http://127.0.0.1:' + medidor.address().port + '/');
    const cargas = await q.evaluate(async () => { for (let i = 0; i < 2; i++) await new Promise((ok) => { const x = document.createElement('script'); x.onload = x.onerror = ok; x.src = '/m.js'; document.head.appendChild(x); }); return window.__m ?? 0; });
    const cache = cargas === 2 ? veces - 1 : -1; // -1: el script no corrió dos veces (la medida no sirve)
    console.log(JSON.stringify({ url, ms, vencio, fotos: [...fotos.values()], enLaPagina, texto, cache }));
    await c.close();
  }
  await br.close(); medidor.close();
})().catch((e) => { console.log(JSON.stringify({ error: String(e.message).slice(0, 300) })); process.exit(1); });`;
const abrir = (sinPrecarga, puerto, tope, paginas = PAGINAS) => {
  // Sin la precarga: el proceso sin NODE_OPTIONS (ni esta ni la del dispositivo, que en WebKit daría por buena una página a la que solo le falta lo de
  // afuera): Chromium como hasta hoy. Con ella: el NODE_OPTIONS que puso correr.mjs, tal cual.
  const env = { ...process.env };
  if (sinPrecarga) delete env.NODE_OPTIONS;
  const r = spawnSync(process.execPath, ['-e', ABRIR, JSON.stringify([B, ENT.DB, puerto, paginas, tope])], { env, encoding: 'utf8', timeout: 240000 });
  const filas = String(r.stdout).trim().split('\n').filter((l) => l.startsWith('{')).map((l) => JSON.parse(l));
  if (r.status !== 0 || filas.some((f) => f.error)) throw new Error(`el navegador de la prueba falló (${r.status}): ${(filas.find((f) => f.error)?.error ?? String(r.stderr).slice(-400))}`);
  return filas;
};

(async () => {
  // Que Sabor Dominicano tenga fotos de Pexels (la semilla) y que su página las pida: si no, no hay nada que colgar.
  ok(+sql(`select count(*) from media where owner_kind = 'business' and owner_id = '${NEG}' and url like 'https://images.pexels.com/%' and status = 'visible'`) > 0, 'Sabor Dominicano tiene fotos de images.pexels.com en la semilla');
  // La red hacia afuera, colgada: acepta la conexión y nunca contesta (ni el CONNECT del proxy).
  const colgadas = [];
  const srv = net.createServer((s) => { colgadas.push(s); s.on('error', () => {}); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const puerto = srv.address().port;
  try {
    console.log('1 · Sin la precarga (como hasta hoy): con Pexels colgado, el goto no termina');
    const [sin] = abrir(true, puerto, 12000, PAGINAS.slice(0, 1)); // la de compa7f (la que cayó dos veces)
    ok(sin.vencio && sin.ms >= 11000, `${sin.url}: el goto vence (${sin.ms} ms) — es el rojo de la parte 4/8`);
    ok(sin.fotos.length > 0 && sin.fotos.some((f) => !f.termino), '  … y lo que falta es la foto de Pexels (pedida y sin terminar)');
    ok(sin.cache === 0, `  … y, sin nada en medio, un script «immutable» cargado dos veces le llega una sola vez al medidor (la segunda, de la caché del navegador; ${sin.cache} de más): la medida de abajo sirve`);

    console.log('2 · Con la precarga (correr.mjs la pone en toda prueba): las tres páginas del rojo cargan y la foto se ve');
    ok((process.env.NODE_OPTIONS ?? '').includes('pruebas/lib/sin-internet-precarga.cjs'), 'correr.mjs puso la precarga en esta prueba (NODE_OPTIONS)');
    const con = abrir(false, puerto, 30000);
    ok(con.length === PAGINAS.length, 'las tres páginas');
    ok(con.every((f) => f.cache === 0), `lo que no es una foto de afuera no se toca: con la precarga la caché del navegador sigue encendida (${con.map((f) => f.cache).join(', ')} cargas de más por la red; una ruta de Playwright la apaga y para toda petición: CI 47112016905)`);
    for (const f of con) {
      ok(!f.vencio && f.ms < 15000, `${f.url}: carga en ${f.ms} ms con Pexels colgado`);
      ok(f.fotos.length > 0 && f.fotos.every((x) => x.termino && x.estado === 200 && x.bytes > 100) && f.enLaPagina, `  … sus ${f.fotos.length} foto(s) de Pexels terminan al momento (200, una foto propia) y la página sigue pidiendo la dirección de la semilla`);
    }
    ok(/RESPUESTAS AUTOMÁTICAS/.test(con[0].texto), '  … y el 360° del negocio pinta El Compa (lo que compa7f esperaba)');
    ok(/PRUÉBALO|TU PREGUNTA/i.test(con[1].texto), '  … y el panel pinta El Compa (lo que adm7i esperaba)');
    ok(/puestos libres|Patrocin/i.test(con[2].texto), '  … y Cobros › Patrocinio pinta (lo que pat002 esperaba)');
  } finally {
    for (const s of colgadas) s.destroy();
    srv.close();
  }
  console.log(`\nfotosfuera9t: ${n} comprobaciones en verde`);
})().catch((e) => { console.error(e); process.exit(1); });
