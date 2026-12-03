// 3 dic · Precarga (NODE_OPTIONS=--require …) que pone pruebas/correr.mjs en TODA prueba de punta a punta: ninguna espera una FOTO de internet.
// La semilla de pruebas (infra/pruebas/semilla) trae 1129 fotos de images.pexels.com en 446 negocios (Sabor Dominicano entre ellos): el navegador de la
// prueba se las pedía a Pexels y `page.goto` espera el evento «load», que no sale hasta que TODAS las imágenes terminan. El 3 dic (CI 47081578716, main
// 59c13d6, parte 4/8) compa7f (dos veces), adm7i y pat002 vencieron a los 30 s en un goto de páginas de sabor-dominicano, cuya foto es de Pexels. Aquí:
// con la red hacia afuera colgada, ese mismo goto vence igual con el documento servido en ~0,3 s; sin colgarla, la parte 4 entera dos veces en verde y
// ninguna transacción de la base de más de 2 s (se sospechó del webhook de Stripe: no era). La clase: «una prueba depende de un host de internet».
// Aquí: cada contexto del navegador (launch → newContext / newPage, launchPersistentContext) contesta al momento, con una foto propia del repo, toda
// petición de IMAGEN a un host que no es local; lo demás que sale de la máquina sigue igual (fallback: las rutas de la prueba y la red). La dirección
// pedida no cambia (src, srcset y lo que la prueba lea siguen siendo los de la semilla). La suite visual ya cortaba lo de fuera (pruebas/visual/correr.mjs).
// No se apaga con ninguna variable: su prueba (fotosfuera9t) mide el defecto en un proceso sin NODE_OPTIONS. Guardián pruebasSinFotosDeInternet; al revés:
// alrevesSinFotosDeInternet.
const Module = require('module'), fs = require('fs'), path = require('path');
// Un host que no es esta máquina: todo http(s) salvo localhost, 127.0.0.1 y [::1] (con o sin puerto).
const EXTERNA = /^https?:\/\/(?!(?:localhost|127\.0\.0\.1|\[::1\])(?:[:/]|$))/i;
// La foto que contesta: una de las páginas de categoría del repo (WebP propio, < 160 KB, guardián sinFotosAjenasEnProduccion). Sin ella, la precarga
// no arranca (mejor un error claro al empezar que una foto que no es foto).
const FOTO = (() => {
  const d = path.resolve(__dirname, '..', '..', 'apps', 'web', 'public', 'paginas'), f = fs.readdirSync(d).filter((x) => x.endsWith('.webp')).sort()[0];
  if (!f) throw new Error(`sin-internet-precarga: no hay ninguna foto .webp en ${d}`);
  return { contentType: 'image/webp', body: fs.readFileSync(path.join(d, f)) };
})();
const contestar = async (route) => {
  if (route.request().resourceType() === 'image') return route.fulfill({ status: 200, contentType: FOTO.contentType, body: FOTO.body, headers: { 'cache-control': 'no-store' } });
  return route.fallback();
};
const conRuta = new WeakSet();
const cubrir = async (ctx) => {
  if (!ctx || conRuta.has(ctx)) return ctx;
  conRuta.add(ctx);
  await ctx.route(EXTERNA, contestar);
  return ctx;
};
const cubrirNavegador = (b) => {
  if (!b || b.__tlSinInternet) return b;
  b.__tlSinInternet = true;
  const nc = b.newContext.bind(b);
  b.newContext = async (...a) => cubrir(await nc(...a));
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
    P.launch = async function (...a) { return cubrirNavegador(await launch.apply(this, a)); };
    P.launchPersistentContext = async function (...a) { return cubrir(await persistente.apply(this, a)); };
    return pw;
  };
}
module.exports = { EXTERNA, FOTO };
