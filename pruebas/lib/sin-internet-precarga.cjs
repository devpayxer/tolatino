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
// de verdad (la caché del navegador sigue encendida con la precarga). En otro motor (WebKit, sin ese protocolo) queda la ruta de Playwright de antes.
const Module = require('module'), fs = require('fs'), path = require('path');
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
// Otro motor (WebKit): la ruta de Playwright de la primera versión (para toda petición de afuera; contesta la imagen y deja seguir lo demás).
const contestar = async (route) => {
  if (route.request().resourceType() === 'image') return route.fulfill({ status: 200, contentType: FOTO.contentType, body: FOTO.body, headers: { 'cache-control': 'no-store' } });
  return route.fallback();
};
const conRuta = new WeakSet();
const cubrir = async (ctx, motor) => {
  if (!ctx || conRuta.has(ctx)) return ctx;
  conRuta.add(ctx);
  if (motor !== 'chromium') { await ctx.route(EXTERNA, contestar); return ctx; }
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
  b.newContext = async (...a) => cubrir(await nc(...a), motor);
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
    P.launch = async function (...a) { return cubrirNavegador(await launch.apply(this, a), this.name()); };
    P.launchPersistentContext = async function (...a) { return cubrir(await persistente.apply(this, a), this.name()); };
    return pw;
  };
}
module.exports = { EXTERNA, FOTO, SOLO_IMAGENES };
