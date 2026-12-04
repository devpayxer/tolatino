// 3 dic · Precarga (NODE_OPTIONS=--require …) que pone pruebas/correr.mjs en TODA prueba de punta a punta: ninguna espera una FOTO de internet.
// La semilla de pruebas (infra/pruebas/semilla) trae 1129 fotos de images.pexels.com en 446 negocios (Sabor Dominicano entre ellos): el navegador de la
// prueba se las pedía a Pexels y `page.goto` espera el evento «load», que no sale hasta que TODAS las imágenes terminan. El 3 dic (CI 47081578716, main
// 59c13d6, parte 4/8) compa7f (dos veces), adm7i y pat002 vencieron a los 30 s en un goto de páginas de sabor-dominicano, cuya foto es de Pexels. Aquí:
// con la red hacia afuera colgada, ese mismo goto vence igual con el documento servido en ~0,3 s; sin colgarla, la parte 4 entera dos veces en verde y
// ninguna transacción de la base de más de 2 s (se sospechó del webhook de Stripe: no era). La clase: «una prueba depende de un host de internet».
// Aquí: cada página del navegador (launch → newContext / newPage, launchPersistentContext, y las que se abren solas) contesta al momento, con una foto
// propia del repo, toda petición de IMAGEN a un host que no es local. La dirección pedida no cambia (src, srcset y lo que la prueba lea siguen siendo los
// de la semilla). La suite visual ya cortaba lo de fuera (pruebas/visual/correr.mjs). No se apaga con ninguna variable: su prueba (fotosfuera9t) mide el
// defecto en un proceso sin NODE_OPTIONS. Guardián pruebasSinFotosDeInternet; al revés: alrevesSinFotosDeInternet.
//
// 3 dic (tarde) · SOLO las imágenes pasan por aquí; lo demás ni se toca ni se retrasa. La primera versión ponía `ctx.route(EXTERNA, …)` en cada contexto:
// una ruta de Playwright, aunque solo coincida con lo de afuera, hace que el navegador pare TODA petición (también las de localhost: documentos, acciones
// del servidor, el refresco de la pantalla) hasta que Playwright la deja seguir, y apaga la caché del navegador. Medido en el panel (el interruptor de
// Cigna de svc4h2, 4 toques): sin ruta, la pantalla muestra lo guardado ~5 ms después de la base; con la ruta, 50–80 ms después. Con eso, la corrida de
// main de c23f6f7 (CI 47112016905) cayó en svc4h2, tra4w (parte 2/8) y compa7e (6/8): tocaban la pantalla en cuanto la base cambiaba y la pantalla
// todavía no lo mostraba (el interruptor mandaba otra vez el valor viejo; «Preguntar» seguía apagado). Reproducido aquí: las tres caen con la ruta y
// pasan sin ella. Ahora, en Chromium, una sesión del protocolo del navegador por página pide parar SOLO las peticiones de tipo imagen
// (Fetch.enable con resourceType «Image»): lo que no es imagen no se para, la caché sigue encendida y lo medido vuelve a ~5 ms. fotosfuera9t lo comprueba
// de verdad (la caché del navegador sigue encendida con la precarga).
//
// 4 dic · WebKit (iPhone SE, iPad) tampoco lleva ruta de Playwright. Hasta hoy quedaba con la ruta de la primera versión, y en WebKit la ruta para también
// TODA petición (Playwright la intercepta toda y decide en este proceso) y apaga la caché: la programada del 3 dic (CI 47199074230, solo en los anchos de
// WebKit) cayó en fotosfuera9t (la caché, 3174 bytes por la red en la segunda vez), tra4w («y vuelve a salir») y fe4ia («catecismo abierto otra vez»):
// las dos últimas tocan un interruptor en cuanto la base cambia y la pantalla todavía no lo muestra, la misma clase que svc4h2/tra4w/compa7e en Chromium.
// WebKit no tiene el protocolo de Chromium; lo que sí tiene es el proxy del navegador. Cada navegador de WebKit sale a internet por un proxy de este mismo
// proceso (localhost, 127.0.0.1 y [::1] van directo, sin pasar por él): lo que va a otro host por TLS se abre aquí con un certificado propio de un día
// (los contextos de WebKit con ignoreHTTPSErrors: solo lo de afuera pasa por ese certificado; lo local es http). Una IMAGEN (Sec-Fetch-Dest «image» o
// Accept de imagen) se contesta con la foto; lo demás sigue a su destino, o al proxy que la prueba puso (fotosfuera9t cuelga la red así). Nada local se
// para, la caché sigue encendida y fotosfuera9t lo mide en los dos motores.
const Module = require('module'), fs = require('fs'), path = require('path'), os = require('os');
const http = require('http'), https = require('https'), tls = require('tls'), { execFileSync } = require('child_process');
// Un host que no es esta máquina: todo http(s) salvo localhost, 127.0.0.1 y [::1] (con o sin puerto).
const EXTERNA = /^https?:\/\/(?!(?:localhost|127\.0\.0\.1|\[::1\])(?:[:/]|$))/i;
// La foto que contesta: una de las páginas de categoría del repo (WebP propio, < 160 KB, guardián sinFotosAjenasEnProduccion). Sin ella, la precarga
// no arranca (mejor un error claro al empezar que una foto que no es foto).
const FOTO = (() => {
  const d = path.resolve(__dirname, '..', '..', 'apps', 'web', 'public', 'paginas'), f = fs.readdirSync(d).filter((x) => x.endsWith('.webp')).sort()[0];
  if (!f) throw new Error(`sin-internet-precarga: no hay ninguna foto .webp en ${d}`);
  return { contentType: 'image/webp', body: fs.readFileSync(path.join(d, f)), nombre: f };
})();
// Chromium: el navegador para solo las imágenes (http y https); de esas, la de afuera se contesta con la foto y la local sigue tal cual.
const SOLO_IMAGENES = [{ urlPattern: 'http://*', resourceType: 'Image', requestStage: 'Request' }, { urlPattern: 'https://*', resourceType: 'Image', requestStage: 'Request' }];
const CABECERAS = [{ name: 'content-type', value: FOTO.contentType }, { name: 'cache-control', value: 'no-store' }];
const CUERPO = FOTO.body.toString('base64');
const parada = (s) => (e) => {
  const r = EXTERNA.test(e.request.url)
    ? s.send('Fetch.fulfillRequest', { requestId: e.requestId, responseCode: 200, responseHeaders: CABECERAS, body: CUERPO })
    : s.send('Fetch.continueRequest', { requestId: e.requestId });
  r.catch(() => {}); // la página se cerró a mitad: nada que contestar
};
const paginas = new WeakMap();
const cubrirPagina = (page) => {
  if (!page) return Promise.resolve();
  if (!paginas.has(page)) paginas.set(page, (async () => {
    const s = await page.context().newCDPSession(page);
    s.on('Fetch.requestPaused', parada(s));
    await s.send('Fetch.enable', { patterns: SOLO_IMAGENES });
  })().catch((e) => { if (!page.isClosed()) throw e; }));
  return paginas.get(page);
};
// ── Otro motor (WebKit): el proxy del navegador ──
// Lo que va directo, sin pasar por el proxy: esta máquina (lo mismo que EXTERNA deja fuera).
const LOCALES = 'localhost,127.0.0.1,[::1]';
// Una imagen: lo que el navegador pide para pintar (<img>, srcset, fondo del CSS). WebKit manda Sec-Fetch-Dest; el Accept de imagen, por si no.
const esImagen = (req) => req.headers['sec-fetch-dest'] === 'image' || (req.headers.accept ?? '').startsWith('image/');
// El certificado del proxy: propio, de un día, hecho aquí con openssl (nada en el repo). Solo para lo de afuera; WebKit lo acepta por ignoreHTTPSErrors.
let CERT = null;
const certificado = () => {
  if (CERT) return CERT;
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'tl-sin-internet-'));
  try {
    execFileSync('openssl', ['req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:prime256v1', '-nodes', '-days', '1', '-subj', '/CN=pruebas-sin-internet',
      '-keyout', path.join(d, 'k.pem'), '-out', path.join(d, 'c.pem')], { stdio: 'ignore' });
    CERT = { key: fs.readFileSync(path.join(d, 'k.pem')), cert: fs.readFileSync(path.join(d, 'c.pem')) };
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
  return CERT;
};
// Lo que no es imagen sigue a su destino tal cual: directo, o por el proxy que la prueba le había puesto al navegador (`arriba`).
const seguir = (req, res, url, arriba) => {
  const u = new URL(url), seguro = u.protocol === 'https:', puerto = Number(u.port) || (seguro ? 443 : 80);
  const headers = { ...req.headers }; delete headers['proxy-connection'];
  const mandar = (extra) => {
    const r = (seguro ? https : http).request({ host: u.hostname, port: puerto, path: u.pathname + u.search, method: req.method, headers, servername: u.hostname, agent: false, ...extra },
      (x) => { res.writeHead(x.statusCode, x.headers); x.pipe(res); });
    r.on('error', () => res.destroy());
    req.pipe(r);
  };
  if (!arriba) return mandar({});
  const up = new URL(arriba);
  if (!seguro) return mandar({ host: up.hostname, port: Number(up.port) || 80, path: url });
  const c = http.request({ host: up.hostname, port: Number(up.port) || 80, method: 'CONNECT', path: `${u.hostname}:${puerto}` });
  c.on('connect', (r, s) => { if (r.statusCode !== 200) { s.destroy(); return res.destroy(); } mandar({ createConnection: () => tls.connect({ socket: s, servername: u.hostname }) }); });
  c.on('error', () => res.destroy());
  c.end();
};
const atender = (req, res, url, arriba) => {
  if (!EXTERNA.test(url)) { res.writeHead(502); return res.end(); } // lo local no pasa por aquí (bypass): si llega, es un error de la precarga
  if (esImagen(req)) { res.writeHead(200, { 'content-type': FOTO.contentType, 'cache-control': 'no-store', 'content-length': FOTO.body.length }); return res.end(FOTO.body); }
  seguir(req, res, url, arriba);
};
// Un proxy por navegador (con el proxy de la prueba, si puso uno). No retiene el proceso: la prueba termina cuando termina.
const proxyLocal = (arriba) => new Promise((ok, mal) => {
  const { key, cert } = certificado();
  const dentro = http.createServer((req, res) => atender(req, res, `https://${req.headers.host}${req.url}`, arriba));
  const srv = http.createServer((req, res) => atender(req, res, req.url, arriba));
  srv.on('connect', (req, sock, head) => {
    sock.on('error', () => {}); sock.unref();
    sock.write('HTTP/1.1 200 Connection Established\r\n\r\n');
    if (head?.length) sock.unshift(head);
    const t = new tls.TLSSocket(sock, { isServer: true, key, cert, ALPNProtocols: ['http/1.1'] });
    t.on('error', () => sock.destroy());
    dentro.emit('connection', t);
  });
  srv.on('connection', (s) => { s.on('error', () => {}); s.unref(); });
  srv.on('error', mal);
  srv.listen(0, '127.0.0.1', () => { srv.unref(); ok(srv.address().port); });
});
const conProxy = async (o = {}) => {
  const propio = o.proxy?.server ? (o.proxy.server.includes('://') ? o.proxy.server : `http://${o.proxy.server}`) : null;
  const puerto = await proxyLocal(propio);
  return { ...o, proxy: { server: `http://127.0.0.1:${puerto}`, bypass: [LOCALES, o.proxy?.bypass].filter(Boolean).join(',') } };
};
// El contexto de WebKit acepta el certificado del proxy (solo lo de afuera lo usa).
const conCertificado = (o) => ({ ...(o ?? {}), ignoreHTTPSErrors: true });
const cubiertos = new WeakSet();
const cubrir = async (ctx, motor) => {
  if (!ctx || cubiertos.has(ctx)) return ctx;
  cubiertos.add(ctx);
  if (motor !== 'chromium') return ctx; // WebKit: lo hace el proxy del navegador (launch), nada por página
  ctx.on('page', (p) => { cubrirPagina(p).catch(() => {}); }); // las que se abren solas (window.open, target=_blank)
  const np = ctx.newPage.bind(ctx);
  ctx.newPage = async (...a) => { const p = await np(...a); await cubrirPagina(p); return p; };
  for (const p of ctx.pages()) await cubrirPagina(p); // la primera página de launchPersistentContext
  return ctx;
};
const cubrirNavegador = (b, motor) => {
  if (!b || b.__tlSinInternet) return b;
  b.__tlSinInternet = true;
  const nc = b.newContext.bind(b);
  b.newContext = async (...a) => cubrir(await nc(...(motor === 'chromium' ? a : [conCertificado(a[0]), ...a.slice(1)])), motor);
  return b;
};
{
  const orig = Module._load;
  const hechos = new WeakSet();
  Module._load = function (request, ...r) {
    const pw = orig.call(this, request, ...r);
    if ((request !== 'playwright' && request !== 'playwright-core') || !pw?.chromium) return pw;
    const P = Object.getPrototypeOf(pw.chromium);
    if (hechos.has(P)) return pw;
    hechos.add(P);
    // En el prototipo (BrowserType): chromium, webkit y firefox, y quien lo envuelva después (dispositivo-precarga.cjs) llama a este.
    const launch = P.launch, persistente = P.launchPersistentContext;
    P.launch = async function (...a) { if (this.name() !== 'chromium') a = [await conProxy(a[0]), ...a.slice(1)]; return cubrirNavegador(await launch.apply(this, a), this.name()); };
    P.launchPersistentContext = async function (...a) { if (this.name() !== 'chromium') a = [a[0], conCertificado(await conProxy(a[1])), ...a.slice(2)]; return cubrir(await persistente.apply(this, a), this.name()); };
    return pw;
  };
}
module.exports = { EXTERNA, FOTO, SOLO_IMAGENES, LOCALES };
