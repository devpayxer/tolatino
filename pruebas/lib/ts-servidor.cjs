// Fotos a la medida (decisión AI) · Cargar un archivo REAL de apps/web/lib (TypeScript, «server-only») desde una prueba de Node, sin el servidor:
// se transpila con el typescript del repo (como el guardián compaTapaSecretos hace con tapar()), sin la línea «import "server-only"», y sus
// importaciones salen de `stubs` (p. ej. «./db» → una base de mentira) o de apps/web/node_modules (sharp). Así la prueba ejerce el código que
// corre en producción, no una copia.
const fs = require('fs'), path = require('path');
const RAIZ = path.resolve(__dirname, '..', '..');
const ts = require(path.join(RAIZ, 'node_modules', 'typescript'));
const WEB = path.join(RAIZ, 'apps', 'web');
const delEntorno = (n) => (process.env[n] ?? '').trim() || null;
// 9dd-3 · modoLlave: el modo declarado de las llaves del entorno (DOORDASH_LLAVES_MODO para las de DoorDash), como el lector real.
const modoDelEntorno = (n) => (!delEntorno(n) || !String(n).startsWith('DOORDASH_') ? null : ({ produccion: 'real', sandbox: 'prueba' })[(process.env.DOORDASH_LLAVES_MODO ?? '').trim()] ?? null);
const DOBLE_LLAVES = { llaveYa: delEntorno, llave: async (n) => delEntorno(n), modoLlave: modoDelEntorno, olvidarLlaves() {}, prepararLlaves: async () => {} };
// s1 · La purga del borde (lib/borde.ts) toca la base y la API de Cloudflare: sin stub, este doble no anota nada y deja pasar el borrado (las pruebas de
// las fotos de antes siguen igual). La que la mira (pruebas/e2e/fot-purga.cjs) carga la REAL en stubs ({ './borde': … } o { '../borde': … }).
const DOBLE_DRIVE = { reglaDriveDe: async () => null, congelarDrive: async () => { throw new Error('drive-dinero sin stub: pásala en stubs para pedir con DoorDash'); },
  // 0432 · cobros llama a estas dos al devolver tras un reverso de Drive: sin reverso no hay parte que anotar ni que mandar.
  anotarParteDevolucion: async () => { throw new Error('drive-dinero sin stub: pásala en stubs para devolver tras un recobro de DoorDash'); }, mandarPartesDevolucion: async () => undefined };
const DOBLE_TARJETA = { tarjetaParaCobrar: async () => ({ ok: true }), fijarTarjeta: async () => ({ ok: true }), TARJETA_QUITADA: { es: 'Esa tarjeta ya no está guardada: elige otra.', en: 'That card is no longer saved: choose another.' }, noEstaGuardada: (c) => c === 'tarjeta_quitada' || c === 'tarjeta_ajena' };
// Seguridad · S-65 · La llave de un cobro (lib/llave-servidor.ts) pregunta a la base: sin stub, este doble dice «no es de aquí» (lo que contesta para una app anterior). La de verdad
// corre con cargarApp y en el servidor (pruebas/e2e/llave-del-servidor.cjs).
const DOBLE_LLAVE = { llaveCambiada: async () => null, cerrarLlave: async () => undefined, llaveHecha: async () => null, otroMonto: (c) => ({ es: `Ya se devolvieron ${c}`, en: `Already refunded ${c}` }), llaveDentro: () => null, purgarLlaves: async () => 0 };
const DOBLE_BORDE = { encolarBorde: async () => [], purgarBordeYa() {}, rutasDelBorde: () => [] };
// 27 nov · La medida de las consultas que ejecuta la suite (pruebas/lib/consultas-medir.cjs) solo anotaba las del SERVIDOR: lib/db.ts anota si
// TOLATINO_ENTORNO=pruebas y PRUEBAS_ANOTAR_SQL (lo lee al cargarse), y las pruebas de Node (din9t…, que cargan la db.ts real) no llevan
// TOLATINO_ENTORNO. Así lo que solo ejercen ellas (cobros, suscripcion, revision-pasarela…) salía «sin ejecutar». Al cargar ESA db.ts con
// PRUEBAS_ANOTAR_SQL puesta, se le da el entorno de pruebas mientras se evalúa, y nada más: el resto del proceso sigue con el suyo.
// 27 dic · Dos conexiones, cada una con su rol. Lo que hace la PRUEBA (cargar la db.ts ella misma: sembrar, mirar, limpiar) va con el dueño de la base. Lo que hace
// el CÓDIGO DEL SERVIDOR que carga (su «./db», venga de sus importaciones o de los stubs) va con el rol de la app (tolatino_app), como en el servidor (servir.sh)
// y el sandbox: con el dueño, una función a la que le falta un permiso sale verde aquí y falla servida.
// Límite: el cliente de una transacción que la prueba abre y le pasa al código (tx(c => fn(c))) es de la prueba, y va con el dueño.
function urlDeLaApp() {
  const url = require('./entorno.cjs').DBURL, app = process.env.DATABASE_URL_APP;
  if (!url) return undefined; // db() lo dice: «Falta DATABASE_URL»
  if (!app) throw new Error('falta DATABASE_URL_APP: el código del servidor entra con el rol de la app (corre pruebas/servir/base.sh, que la escribe)');
  const a = new URL(app), d = new URL(url);
  if ((a.port || '5432') !== (d.port || '5432') || a.pathname !== d.pathname) throw new Error('DATABASE_URL_APP y DATABASE_URL son de dos bases distintas: corre con la salida de tu base (PRUEBAS_SALIDA)');
  return app;
}
const envDeLaApp = new Proxy(process.env, { get: (t, k) => (k === 'DATABASE_URL' ? urlDeLaApp() : t[k]) });
const procesoDeLaApp = new Proxy(process, { get: (t, k) => { if (k === 'env') return envDeLaApp; const v = t[k]; return typeof v === 'function' ? v.bind(t) : v; } });
// La gemela de una db.ts cargada por la prueba: el mismo archivo, con el rol de la app. Lo que la prueba le cambie a la suya (D.db = …) vale también para el código.
const GEMELAS = new WeakMap(), DE_LA_APP = new WeakSet();
function conGemela(mod, hacer) {
  const D = mod.exports, de0 = { ...D }; let G = null;
  const gemela = () => { if (!G) { G = hacer(); const fin = D.db; if (typeof fin === 'function') try { const p = fin(), e = p.end.bind(p); p.end = async (...a) => { try { await G.db().end(); } catch { /* sin abrir o ya cerrada */ } return e(...a); }; } catch { /* sin base: lo dirá quien la use */ } } return G; };
  const P = new Proxy(D, { get: (t, k) => (k in de0 && t[k] === de0[k] ? gemela()[k] : t[k]) });
  GEMELAS.set(D, P); DE_LA_APP.add(P);
}
// ¿Esta base es la del código (rol de la app)? Entonces quien pide se declara y se firma de verdad (acceso-doble.cjs): sin firma, RLS no deja ver nada.
const conRolDeLaApp = (B) => !!B && DE_LA_APP.has(B);
const paraElCodigo = (stubs) => new Proxy(stubs, { get: (t, k) => { const v = t[k]; return v && typeof v === 'object' && GEMELAS.has(v) ? GEMELAS.get(v) : v; } }); // sin copiar: lo que la prueba cambie después en sus dobles se ve
// mod.dePrueba: la db.ts la carga la prueba misma (con el dueño, y se le guarda su gemela); cualquier otra db.ts es del código.
function evaluar(rel, js, mod, req) {
  // 4 dic (9w-7b) · La db.ts REAL lee la DATABASE_URL del proceso; antes de evaluarla, la regla de la base de pruebas/lib/entorno.cjs (en un worktree, solo la
  // de SU base, la de su salida; si no, se quita del proceso y db() dice «Falta DATABASE_URL»). Guardián pruebaConfirmaSoloEnSuBase.
  if (rel.replace(/\\/g, '/').endsWith('apps/web/lib/db.ts')) require('./entorno.cjs');
  const laBase = rel.replace(/\\/g, '/').endsWith('apps/web/lib/db.ts'), proceso = laBase && !mod.dePrueba ? procesoDeLaApp : process;
  const esDb = rel.replace(/\\/g, '/').endsWith('apps/web/lib/db.ts') && !!process.env.PRUEBAS_ANOTAR_SQL;
  const antes = process.env.TOLATINO_ENTORNO;
  if (esDb) process.env.TOLATINO_ENTORNO = 'pruebas';
  try { new Function('module', 'exports', 'require', 'process', js)(mod, mod.exports, req, proceso); }
  finally { if (esDb) { if (antes === undefined) delete process.env.TOLATINO_ENTORNO; else process.env.TOLATINO_ENTORNO = antes; } }
  if (laBase && mod.dePrueba) conGemela(mod, () => { const g = { exports: {} }; evaluar(rel, js, g, req); return g.exports; });
}
function cargar(rel, stubs = {}) {
  stubs = paraElCodigo(stubs);
  const archivo = path.join(RAIZ, rel);
  const fuente = fs.readFileSync(archivo, 'utf8').replace(/^import "server-only";\n/m, '');
  const js = ts.transpileModule(fuente, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  const req = (m) => {
    if (m in stubs) return stubs[m];
    // 9t9 · El ayudante de los barridos (un elemento malo no detiene a los demás) no tiene importaciones: se carga el real, sin stub.
    if (m === './barrido-uno') return cargar('apps/web/lib/barrido-uno.ts');
    // 23 nov · La regla del fin del período de Pro (lib/periodo-pro.ts) es pura y sin importaciones: se carga la real, sin stub.
    if (m === './periodo-pro') return cargar('apps/web/lib/periodo-pro.ts');
    // 23 nov · LA regla de las direcciones de simulador (lib/origen-pruebas.ts) no tiene importaciones: se carga la real, sin stub (un doble podría
    // dejar pasar una dirección que en el servidor se ignora).
    if (/(^|\/)origen-pruebas$/.test(m)) return cargar('apps/web/lib/origen-pruebas.ts');
    // H-2 · «¿Alguien recibe citas?» (lib/recibe-citas.ts): solo importa visible-publico, que no importa nada; se cargan los reales.
    if (/(^|\/)recibe-citas$/.test(m)) return cargar('apps/web/lib/recibe-citas.ts', { './visible-publico': cargar('apps/web/lib/visible-publico.ts') });
    // 25 nov · LA regla del dinero que ve el cliente (lib/dinero-comun.ts: «$45», «$52.50») no tiene importaciones: se carga la real, sin stub.
    // 24 dic (C-4a, K1) · Quién acepta solo y los motivos de rechazar: puras, sin importaciones; se cargan las reales.
    if (/(^|\/)pedido-cancelar-comun$/.test(m)) return cargarApp('apps/web/lib/pedido-cancelar-comun.ts'); // la lista de motivos de Comida y Mercados: pura, con sus piezas puras
    if (/(^|\/)aceptar-solo$/.test(m)) return cargar('apps/web/lib/aceptar-solo.ts');
    // 24 dic · El plazo del estimado sin contestar y los textos de «No pude entrar»: citas, el panel y el Super Admin las importan para leerlas; las reales, con sus piezas reales (solo tocan la base cuando se las llama).
    if (/(^|\/)estimado-silencio$/.test(m)) return cargarApp('apps/web/lib/estimado-silencio.ts');
    if (/(^|\/)no-pude-entrar-texto$/.test(m)) return cargarApp('apps/web/lib/no-pude-entrar-texto.ts');
    if (/(^|\/)dinero-comun$/.test(m)) return cargar('apps/web/lib/dinero-comun.ts');
    // 24 dic (S-107) · El precio abierto de una cita en una consulta: no importa nada, se carga el real.
    if (/(^|\/)cita-precio$/.test(m)) return cargar('apps/web/lib/cita-precio.ts');
    // 23 dic (ADM-32) · LA comprobación de una fecha escrita a mano (lib/fecha-real.ts) no tiene importaciones: se carga la real, sin stub.
    if (/(^|\/)fecha-real$/.test(m)) return cargar('apps/web/lib/fecha-real.ts');
    // 29 nov · Las llaves hacia la base sin perder el índice (lib/llave-sql.ts: uuidONulo, enteroONulo) no tienen importaciones: se carga la real.
    if (/(^|\/)llave-sql$/.test(m)) return cargar('apps/web/lib/llave-sql.ts');
    // 30 nov (0258) · «Su propia persona» (lib/su-persona.ts: solo llave-sql) y la fábrica de los textos ES/EN (lib/dos-idiomas.ts: sin importaciones):
    // se cargan las reales. El idioma del Super Admin (lib/idioma.ts) lee la cookie de la petición, que aquí no hay: este doble devuelve SIEMPRE español
    // ('es'), así que todo texto E2 sale en español. Para el inglés, pasa tu propio doble en stubs (van antes que esto), con la llave tal como la escribe
    // el import: { './idioma': { idioma: async () => 'en' } } (o '@/lib/idioma'). Con cargarApp la llave es la ruta resuelta y este doble no aplica (carga
    // la real, que necesita la petición): { 'apps/web/lib/idioma.ts': { idioma: async () => 'en' } }, o una función que lea tu variable (SESION.lang en equipo9b).
    // 24 dic (S-114) · Lo que frena un pago a un repartidor: el real, con los dobles de quien lo carga.
    if (m === './repartidor-freno') return cargar('apps/web/lib/repartidor-freno.ts', { './zona': cargar('apps/web/lib/zona.ts'), ...stubs });
    if (/(^|\/)su-persona$/.test(m)) { const b = stubs['./db'] ?? stubs['../db'] ?? stubs['@/lib/db']; return cargar('apps/web/lib/su-persona.ts', b ? { './db': b } : {}); } // con la base de quien la carga: declara quién pide
    // Seguridad · S-99 · LA regla de lo reservado para el equipo (lib/delicado-equipo.ts) son textos de SQL y la llave sellada: se carga la real, sin stub.
    if (/(^|\/)delicado-equipo$/.test(m)) return cargar('apps/web/lib/delicado-equipo.ts', { './operacion-delicada': cargar('apps/web/lib/operacion-delicada.ts'), './cifrado': cargar('apps/web/lib/cifrado.ts') });
    if (/(^|\/)dos-idiomas$/.test(m)) return cargar('apps/web/lib/dos-idiomas.ts');
    if (/(^|\/)idioma$/.test(m)) return { idioma: async () => 'es' };
    // 23 nov · El lector de las llaves de proveedores (lib/llaves-proveedores.ts: el entorno y, si no, el llavero de la base). Sin base, su doble lee
    // SOLO el entorno, que es lo que manda también en el servidor; quien quiera otra cosa lo pasa en stubs.
    if (/(^|\/)llaves-proveedores$/.test(m)) return DOBLE_LLAVES;
    // 9w-12h1 · Leer el cuerpo con tope (lib/cuerpo-con-tope.ts) no tiene importaciones: se carga la real (el webhook de Stripe la usa).
    if (/(^|\/)cuerpo-con-tope$/.test(m)) return cargar('apps/web/lib/cuerpo-con-tope.ts');
    // 11 dic (BO) · LA cuenta del cargo de servicio y del pedido pequeño (lib/margenes-calculo.ts) no tiene importaciones: se carga la real, sin stub (un
    // doble cobraría otra cosa que la base comprueba).
    if (/(^|\/)margenes-calculo$/.test(m)) return cargar('apps/web/lib/margenes-calculo.ts');
    // 11 dic (9dd-2) · LA cuenta del dinero de DoorDash Drive (lib/drive-dinero-calculo.ts) no tiene importaciones: se carga la real, sin stub. Y lib/drive-dinero.ts
    // (base, pasarela, cobros): quien la usa de verdad la carga en stubs (pruebas/e2e/din9dd2.cjs); sin stub, este doble dice «Drive apagado» (lo de fábrica:
    // reparto.drive nace apagado) y congelar falla en voz alta (una prueba que pidió con Drive sin cargarla no pasa callada).
    if (/(^|\/)drive-dinero-calculo$/.test(m)) return cargar('apps/web/lib/drive-dinero-calculo.ts');
    if (/(^|\/)drive-dinero$/.test(m)) return DOBLE_DRIVE;
    // 12 dic (9dd-4) · Las clases de lo que DoorDash no lleva (lib/drive-clases.ts) no tienen importaciones: se carga la real, sin stub (son las de la base).
    if (/(^|\/)drive-clases$/.test(m)) return cargar('apps/web/lib/drive-clases.ts');
    // 24 dic (MER-0b) · «Llegué» y «Va por el pedido» de quien lo lleva ahora (lib/reparto-comun.ts) no tienen importaciones: se carga la real, sin stub.
    if (/(^|\/)reparto-comun$/.test(m)) return cargar('apps/web/lib/reparto-comun.ts');
    if (/(^|\/)borde$/.test(m)) return DOBLE_BORDE;
    // 23 dic · La foto nueva que sostiene un cobro (lib/foto-nueva.ts) solo usa la conexión que le pasan: se carga la real, sin stub.
    if (/(^|\/)foto-nueva$/.test(m)) return cargar('apps/web/lib/foto-nueva.ts');
    // 24 dic (MER-0a) · Pesar una línea (lib/pesar.ts: solo la conexión que le pasan y la foto nueva), lo que la persona vio (lib/monto-visto.ts) y las unidades y
    // alérgenos (lib/unidad-venta.ts), sin importaciones: se cargan las reales, sin stub.
    if (/(^|\/)pesar$/.test(m)) return cargar('apps/web/lib/pesar.ts');
    // 30 dic (C-6 y C-7a) · La línea de un pedido (lib/linea-pedido.ts) y la cuenta de la propina (lib/propina-comun.ts): puras, se cargan las reales.
    if (/(^|\/)(linea-pedido|combo-grupos|linea-menu|propina-comun|tramos-envio)$/.test(m)) return cargar(`apps/web/lib/${m.split('/').pop()}.ts`);
    // 1 ene · De quién es una ayuda (lib/de-quien-sql.ts): puro texto, la real. Lo que pasa al equipo lo de antes (lib/ayuda-de-quien.ts): aquí no hay nada de antes; lo prueba ayuda-de-su-dueno con la real.
    if (/(^|\/)de-quien-sql$/.test(m)) return cargar('apps/web/lib/de-quien-sql.ts');
    if (/(^|\/)ayuda-de-quien$/.test(m)) return { pasarLoDeAntes: async () => 0 };
    // 2 ene · De quién es lo terminado (lib/de-quien.ts): aquí ningún negocio cambió de dueño; lo prueba panel-de-su-dueno con la real.
    if (/(^|\/)de-quien$/.test(m)) return { yaEraDeOtro: async () => false, hiloDeAntes: async () => false };
    // 1 ene 2027 · Pasar a recoger (lib/pasar-a-recoger.ts): estas pruebas no tienen ningún pedido que haya cambiado; lo prueba pasar-a-recoger con la real.
    if (/(^|\/)pasar-a-recoger$/.test(m)) return { devolverLoDeRecoger: async () => false, loExplicaRecoger: async () => false, barrerRecoger: async () => 0 };
    if (/(^|\/)monto-visto$/.test(m)) return cargar('apps/web/lib/monto-visto.ts');
    if (/(^|\/)unidad-venta$/.test(m)) return cargar('apps/web/lib/unidad-venta.ts');
    // 24 dic (S-95) · Cuánto queda por devolver (lib/cobro-queda.ts) solo usa la conexión que le pasan: se carga la real, sin stub.
    if (/(^|\/)cobro-queda$/.test(m)) return cargar('apps/web/lib/cobro-queda.ts');
    // 24 dic (S-82) · Qué cobros resolvió ya el equipo (lib/cobro-revisado.ts): trozos fijos de SQL, sin importaciones.
    if (/(^|\/)cobro-revisado$/.test(m)) return cargar('apps/web/lib/cobro-revisado.ts');
    // 24 dic (S-82) · Lo que se debe devolver (lib/devolucion-sola.ts): se carga la real, con la base, los cobros y los textos que la prueba ya pasó en stubs. Sin su base
    // o sus cobros falla en voz alta (no se inventa que el dinero volvió).
    if (/(^|\/)devolucion-sola$/.test(m)) return cargar('apps/web/lib/devolucion-sola.ts', { ...(stubs['./db'] ? { './db': stubs['./db'] } : {}), ...(stubs['./cobros'] ? { './cobros': stubs['./cobros'] } : {}),
      ...(stubs['./acceso-db'] ? { './acceso-db': stubs['./acceso-db'] } : {}), ...(stubs['./avisos'] ? { './avisos': stubs['./avisos'] } : {}), ...(stubs['./dinero-alertas'] ? { './dinero-alertas': stubs['./dinero-alertas'] } : {}), './devolucion-cancelar': stubs['./devolucion-cancelar'] ?? cargar('apps/web/lib/devolucion-cancelar.ts') });
    // S-82 · Lo común de las salidas de una tienda (lib/salida-tienda.ts), con lo mismo que la prueba ya pasó.
    if (/(^|\/)salida-tienda$/.test(m)) return cargar('apps/web/lib/salida-tienda.ts', stubs);
    // 23 dic (TAR-1) · La tarjeta sigue guardada (lib/tarjeta-viva.ts) pregunta a la base a nombre de quien paga (RLS): con `cargar` la base puede ser de mentira y
    // quien paga no se declara (acceso-doble), así que sin stub este doble la da por viva. La de verdad corre con cargarApp y en el servidor (pruebas/e2e/tarjeta-quitada.cjs).
    if (/(^|\/)llave-servidor$/.test(m)) return DOBLE_LLAVE;
    if (/(^|\/)tarjeta-viva$/.test(m)) return DOBLE_TARJETA;
    // 22 dic · Quién ve la dirección en un pedido (lib/lugar-pedido.ts) no tiene importaciones: se carga la real, sin stub.
    if (/(^|\/)lugar-pedido$/.test(m)) return cargar('apps/web/lib/lugar-pedido.ts');
    // 24 dic · De quién es «Llegué» y qué cuenta como entregado (lib/reparto-comun.ts): sin importaciones, la real.
    if (/(^|\/)reparto-comun$/.test(m)) return cargar('apps/web/lib/reparto-comun.ts');
    // 24 dic · Los plazos y las horas de un pedido que va tarde (lib/pedido-tarde-comun.ts): solo textos y SQL, la real. Lo que la prueba pasó en stubs manda.
    if (/(^|\/)pedido-tarde-comun$/.test(m)) return cargar('apps/web/lib/pedido-tarde-comun.ts', { './encargos-comun': cargar('apps/web/lib/encargos-comun.ts', stubs), './entrega-tarde-comun': cargar('apps/web/lib/entrega-tarde-comun.ts', { './encargo-no-entregado-comun': cargar('apps/web/lib/encargo-no-entregado-comun.ts', stubs), ...stubs }), ...stubs });
    // 24 dic (ADM-50) · La llave de cada intento con tarjeta (lib/pagos/intento-tarjeta.ts): se carga la real, con la base que la prueba ya pasó.
    if (/(^|\/)intento-tarjeta$/.test(m)) return cargar('apps/web/lib/pagos/intento-tarjeta.ts', { '../db': stubs['../db'] });
    // 23 dic (IV) · «¿Este negocio cobra con tarjeta ahora?» (lib/cuenta-activa.ts): se carga la real, con la base y la pasarela que la prueba ya pasó en stubs.
    if (/(^|\/)cuenta-activa$/.test(m)) return cargar('apps/web/lib/cuenta-activa.ts', { './db': stubs['./db'], './pagos/pasarela': stubs['./pagos/pasarela'] });
    // 22 dic · El filtro de las notas (lib/nota-linea.ts), con sus dos piezas sin importaciones: las reales, sin stub (un doble dejaría pasar un teléfono).
    if (/(^|\/)nota-linea$/.test(m)) return cargar('apps/web/lib/nota-linea.ts', { './resenas-filtro': cargar('apps/web/lib/resenas-filtro.ts'), './texto-datos': cargar('apps/web/lib/texto-datos.ts') });
    // 9 dic · La lista blanca de formatos de las subidas (lib/formato-imagen.ts: solo sharp) se carga la real, sin stub: un doble la dejaría pasar todo.
    if (/(^|\/)formato-imagen$/.test(m)) return cargar('apps/web/lib/formato-imagen.ts');
    // 14 dic (Seguridad · S-11) · LA lista blanca de destinos de EE. UU. (lib/destino-eeuu.ts: sin importaciones) se carga la real, sin stub.
    if (/(^|\/)destino-eeuu$/.test(m)) return cargar('apps/web/lib/destino-eeuu.ts');
    // 10 dic · LA lectura del entorno (lib/entorno.ts: solo server-only) se carga la real, sin stub: lee TOLATINO_ENTORNO al llamarla (entornoActual) y un
    // doble podría decir «local» donde el servidor diría «produccion». Quien necesite otro entorno lo pasa en stubs o cambia la variable.
    if (/(^|\/)entorno$/.test(m)) return cargar('apps/web/lib/entorno.ts');
    // 10 dic (E5) · Quién pide en la base (lib/acceso-db.ts): su doble (pruebas/lib/acceso-doble.cjs), con la base de mentira que la prueba pasó como './db' o
    // '../db'. Exige la forma de quién pide como el servidor; lo que RLS deja ver lo prueba pruebas/alreves/alrevesRls.cjs contra la base.
    if (/(^|\/)acceso-db$/.test(m)) return require('./acceso-doble.cjs')(stubs['./db'] ?? stubs['../db'] ?? stubs['@/lib/db'] ?? null);
    // 24 dic (1144) · La cuenta de cobro por dueño (lib/cuenta-cobro-dueno.ts): la real, con la base que la prueba pasó.
    if (/(^|\/)cuenta-cobro-dueno$/.test(m)) return cargar('apps/web/lib/cuenta-cobro-dueno.ts', { './db': stubs['./db'] ?? stubs['../db'] ?? stubs['@/lib/db'] ?? { db: () => { throw new Error('cuenta-cobro-dueno sin ./db'); } } });
    // 24 dic (6b) · Lo que un aviso de derechos retiene (lib/derechos-retencion.ts), cuando otro archivo lo importa: el real, con la base que la prueba pasó.
    if (/(^|\/)derechos-retencion$/.test(m)) return cargar('apps/web/lib/derechos-retencion.ts', { './db': stubs['./db'] ?? stubs['../db'] ?? stubs['@/lib/db'] ?? { db: () => { throw new Error('derechos-retencion sin ./db'); } } });
    // 24 dic (IX) · Lo escrito a mano (lib/escrito-a-mano.ts y sus textos): los reales, sin stub; usan la conexión que les pasan. Y los textos de los códigos (S-94), que no importan nada.
    { const x = /(?:^|\/)(escrito-a-mano|escrito-comun|codigos-textos)$/.exec(m); if (x) return cargar(`apps/web/lib/${x[1]}.ts`, x[1] === 'escrito-a-mano' ? { './visitas-inm': { visitasDelAnuncio: (...a) => cargarApp('apps/web/lib/visitas-inm.ts').visitasDelAnuncio(...a) }, './derechos-retencion': cargar('apps/web/lib/derechos-retencion.ts', { './db': stubs['./db'] ?? stubs['../db'] ?? stubs['@/lib/db'] ?? { db: () => { throw new Error('derechos-retencion sin ./db'); } } }) } : {}); }
    // …y lo que mira si algo está retenido por derechos de autor (lib/derechos-retencion.ts), el real: escrito-a-mano no vuelve a publicar lo retenido.
    // 22 dic (CA-3) · Cómo se elige el tipo de un negocio (lib/tipo-negocio-comun.ts) no tiene importaciones: se carga la real, sin stub.
    if (/(^|\/)tipo-negocio-comun$/.test(m)) return cargar('apps/web/lib/tipo-negocio-comun.ts');
    // 22 dic (contrato de formas de cobro) · lib/cobro/<categoría>.ts son datos puros (solo un tipo): se cargan los reales, sin stub. Un doble dejaría a la prueba
    // con otra lista de formas que el servidor. Desde fuera («./cobro/auto», «@/lib/cobro/indice») y entre ellos («./auto» dentro de lib/cobro).
    { const x = /(?:^|\/)cobro\/([a-z]+)$/.exec(m) ?? (/^apps\/web\/lib\/cobro\//.test(rel) ? /^\.\/([a-z]+)$/.exec(m) : null);
      if (x) return cargar(`apps/web/lib/cobro/${x[1]}.ts`); }
    // 25 dic (dinero) · Guardar con la retención en la mano (lib/guardia-retencion.ts) y decir lo que pasó con el cobro (lib/cobro-dicho.ts): las reales, con la base, los cobros y los avisos que
    // la prueba pasó en stubs. Lo que les falte falla en voz alta: un doble diría que se soltó o que se cobró sin que pasara.
    { const x = /(?:^|\/)(guardia-retencion|cobro-dicho)$/.exec(m); if (x) return cargar(`apps/web/lib/${x[1]}.ts`, { './dinero-alertas': { alertar: async () => undefined, alertarOReabrir: async () => undefined, cerrarAlertaSola: async () => false }, ...stubs, './db': stubs['./db'] ?? { db: () => { throw new Error(`${x[1]} usó la base: pásala en stubs`); } }, './cobros': stubs['./cobros'] ?? {} }); }
    // 24 dic · Cómo se dice el depósito (lib/deposito-comun.ts) no tiene importaciones: la real.
    if (/(^|\/)deposito-comun$/.test(m)) return cargar('apps/web/lib/deposito-comun.ts');
    // Seguridad · S-47 · Lo retenido se conserva aparte (lib/retencion-legal.ts): se carga la real, con la base y el almacén que la prueba pasó en stubs (o el
    // almacén real). Un doble diría que nada está retenido.
    if (/(^|\/)cifrado$/.test(m) && (rel === 'apps/web/lib/retencion-legal.ts' || rel === 'apps/web/lib/datos/purgar.ts')) return cargar('apps/web/lib/cifrado.ts');
    if (/(^|\/)retencion-legal$/.test(m)) { const de = (n) => stubs[`./${n}`] ?? stubs[`../${n}`] ?? stubs[`@/lib/${n}`];
      return cargar('apps/web/lib/retencion-legal.ts', { './db': de('db'), './medios': de('medios') ?? cargar('apps/web/lib/medios.ts'), ...(de('fotos-privadas') ? { './fotos-privadas': de('fotos-privadas') } : {}), ...(de('acceso-db') ? { './acceso-db': de('acceso-db') } : {}) }); }
    // Seguridad · S-84 · Si una foto se ve (lib/foto-se-ve.ts): trozos de SQL puros, los reales.
    if (/(^|\/)foto-se-ve$/.test(m)) return cargar('apps/web/lib/foto-se-ve.ts');
    // Seguridad · S-84 · Mover una foto que nada visible usa (lib/archivo-publico.ts): la real, con la base y el almacén que la prueba pasó en stubs.
    if (/(^|\/)archivo-publico$/.test(m)) { const de = (n) => stubs[`./${n}`] ?? stubs[`../${n}`] ?? stubs[`@/lib/${n}`];
      const b = { './db': de('db'), './medios': de('medios') ?? cargar('apps/web/lib/medios.ts') };
      b['./fotos-variantes'] = de('fotos-variantes') ?? cargar('apps/web/lib/fotos-variantes.ts', b);
      b['./fotos-privadas'] = de('fotos-privadas') ?? cargar('apps/web/lib/fotos-privadas.ts', { ...b });
      b['./fotos-revision-copia'] = de('fotos-revision-copia') ?? cargar('apps/web/lib/fotos-revision-copia.ts', { './derechos-retencion': de('derechos-retencion') ?? cargar('apps/web/lib/derechos-retencion.ts', { './db': b['./db'] }), ...b });
      if (de('borde')) b['./borde'] = de('borde'); if (de('acceso-db')) b['./acceso-db'] = de('acceso-db');
      return cargar('apps/web/lib/archivo-publico.ts', b); }
    // 24 dic (CTA-2) · La purga cierra los traspasos del negocio con lib/negocio-cambios.ts: el real, con sus importaciones de verdad y la base de la prueba.
    if (/(^|\/)negocio-cambios$/.test(m) && rel === 'apps/web/lib/datos/purgar.ts') return cargarApp('apps/web/lib/negocio-cambios.ts', { 'apps/web/lib/db.ts': stubs['../db'] });
    // 24 dic (KR) · La purga guarda la huella del teléfono con lib/huella-baneo.ts: el real, con la base de la prueba.
    // El cambio de número (lib/perfil.ts) la mira al vuelo: la misma, con la base que le pasó su prueba.
    if (/(^|\/)huella-baneo$/.test(m) && rel === 'apps/web/lib/perfil.ts') return cargarApp('apps/web/lib/huella-baneo.ts', { 'apps/web/lib/db.ts': stubs['./db'] });
    if (/(^|\/)huella-baneo$/.test(m) && rel === 'apps/web/lib/datos/purgar.ts') return cargarApp('apps/web/lib/huella-baneo.ts', { 'apps/web/lib/db.ts': stubs['../db'] });
    // Lo mismo con la puerta de las subidas (lib/retencion-subida.ts): la real, con la base y el almacén de la prueba. Lo que solo hace falta si la foto está retenida
    // (fotos-revision) avisa si se llama sin pasarlo: nunca contesta en falso.
    if (/(^|\/)retencion-subida$/.test(m)) { const de = (n) => stubs[`./${n}`] ?? stubs[`../${n}`] ?? stubs[`@/lib/${n}`];
      const falta = (f) => async () => { throw new Error(`retencion-subida usó fotos-revision › ${f}: pásalo en stubs`); };
      return cargar('apps/web/lib/retencion-subida.ts', { './foto-propia': cargar('apps/web/lib/foto-propia.ts', { './db': de('db') }), ...stubs, './db': de('db'), './medios': de('medios') ?? cargar('apps/web/lib/medios.ts'),
        './fotos-revision': de('fotos-revision') ?? { anotarVeredicto: falta('anotarVeredicto'), guardarNoPublicada: falta('guardarNoPublicada') }, './fotos-decision': de('fotos-decision') ?? cargar('apps/web/lib/fotos-decision.ts', stubs) }); }
    // 23 dic (Hogar H-1b) · El plazo del negocio y el tope de solicitudes de una cita (lib/plazo-negocio.ts, lib/citas-tope.ts y lib/tope-persona.ts): los reales, con la base que pasó la prueba. Son fragmentos de SQL y
    // dos lecturas; un doble dejaría a la prueba con otra cuenta que la del servidor.
    if (/(^|\/)(plazo-negocio|citas-tope|tope-persona)$/.test(m)) return cargar(`apps/web/lib/${m.split('/').pop()}.ts`, { './db': stubs['./db'] ?? stubs['../db'] ?? stubs['@/lib/db'] ?? {}, './config': stubs['./config'] ?? { cfgSql: (k) => `cfg_int('${k}')` } });
    // 23 dic (Hogar H-2) · El registro de solicitudes por rubro (lib/solicitudes-comun.ts, sin importaciones) y la regla de la zona (lib/zona-llega.ts: fragmentos de SQL): los reales.
    if (/(^|\/)solicitudes-comun$/.test(m)) return cargar('apps/web/lib/solicitudes-comun.ts');
    if (/(^|\/)zona-texto$/.test(m)) return cargar('apps/web/lib/zona-texto.ts', {}); // 26 dic · lo que se dice de la zona: solo textos, los reales
    // 2 ene (OA) · De quién es la hora (lib/zona-servidor.ts: lecturas de una fila): la real, con la base de la prueba.
    if (/(^|\/)zona-servidor$/.test(m)) return cargar('apps/web/lib/zona-servidor.ts', { './zona': cargar('apps/web/lib/zona.ts'), './db': stubs['./db'] ?? stubs['../db'] ?? stubs['@/lib/db'] ?? {} });
    if (/(^|\/)zona-llega$/.test(m)) return cargar('apps/web/lib/zona-llega.ts', { './db': stubs['./db'] ?? stubs['../db'] ?? {} });
    // 23 dic (Hogar H-2) · Las opciones de un servicio (lib/opciones-svc.ts): reglas y textos, sin base; las reales, con los textos de oficios reales.
    if (/(^|\/)opciones-svc$/.test(m)) return cargar('apps/web/lib/opciones-svc.ts', { './oficios-texto': cargar('apps/web/lib/oficios-texto.ts') });
    // 23 dic (Hogar H-1b) · La cuenta de «Pagaste en total» (lib/cita-recibo.ts): un texto de SQL, la real.
    if (/(^|\/)cita-recibo$/.test(m)) return cargar('apps/web/lib/cita-recibo.ts');
    // 24 dic (S-105) · De quién es el depósito de una silla rentada (lib/dinero-silla.ts) y qué es delicado (lib/operacion-delicada.ts): textos de SQL sin importaciones; los reales. Y el freno de los reintentos de cobro (S-130, lib/cobro-freno.ts).
    { const x = /(?:^|\/)(dinero-silla|operacion-delicada|cobro-freno)$/.exec(m); if (x) return cargar(`apps/web/lib/${x[1]}.ts`); }
    // 26 dic · La visita parada de un plan (lib/plan-parada.ts): solo textos de SQL, sin importaciones; la real.
    if (/(^|\/)plan-parada$/.test(m)) return cargar('apps/web/lib/plan-parada.ts');
    // 25 dic (S-149) · Lo que un aviso del negocio dice del dinero (lib/aviso-dinero.ts): solo cuentas de texto, sin importaciones; la real.
    if (/(^|\/)aviso-dinero$/.test(m)) return cargar('apps/web/lib/aviso-dinero.ts');
    // Los papeles y constancias (lib/retencion-papel.ts): la real, con sus importaciones de verdad y la base, el almacén y el equipo de la prueba. Sin base en los
    // stubs (quien solo usa pdfActivo) también se carga: nada la llama.
    if (/(^|\/)retencion-papel$/.test(m)) { const s = {}; for (const [k, v] of Object.entries(stubs)) if (/^(?:\.{1,2}|@\/lib)\/(?:db|medios|admin|acceso-db|avisos)$/.test(k)) s[`apps/web/lib/${k.split('/').pop()}.ts`] = v;
      s['apps/web/lib/db.ts'] ??= { db: () => { throw new Error('retencion-papel usó la base: pásala en stubs'); }, tx: async () => { throw new Error('retencion-papel usó la base: pásala en stubs'); } };
      s['apps/web/lib/acceso-db.ts'] ??= require('./acceso-doble.cjs')(s['apps/web/lib/db.ts']); s['apps/web/lib/admin.ts'] ??= {};
      return cargarApp('apps/web/lib/retencion-papel.ts', s); }
    if (m.startsWith('.')) throw new Error(`${rel} importa ${m}: pásalo en stubs`);
    return require(require.resolve(m, { paths: [WEB] }));
  };
  const mod = { exports: {}, dePrueba: true };
  evaluar(archivo, js, mod, req);
  return mod.exports;
}
/* 9t · Medios en flujo · Cargar una RUTA (o un archivo de lib) con sus importaciones de la app resueltas de verdad: «@/lib/x» y «./x» se cargan
   del repo (transpilados igual que arriba) salvo los que vengan en `stubs` (la base, la cuenta, el panel…); lo demás (next/server, sharp,
   node:*) sale de apps/web/node_modules. Con `ref` (un commit) se carga el código de ESE commit (git show), para medir «antes» y «después»
   con el mismo script (scripts/carga/memoria-medios.mjs). Cada llamada tiene su propio caché de módulos. */
function cargarApp(rel, stubs = {}, o = {}) {
  stubs = paraElCodigo(stubs);
  const { execFileSync } = require('child_process');
  const cache = new Map();
  const existe = (r) => {
    if (!o.ref) return fs.existsSync(path.join(RAIZ, r));
    try { execFileSync('git', ['cat-file', '-e', `${o.ref}:${r}`], { cwd: RAIZ, stdio: 'ignore' }); return true; } catch { return false; }
  };
  const leer = (r) => (o.ref ? execFileSync('git', ['show', `${o.ref}:${r}`], { cwd: RAIZ, encoding: 'utf8', maxBuffer: 64 << 20 }) : fs.readFileSync(path.join(RAIZ, r), 'utf8'));
  const resolver = (desde, m) => {
    const base = m.startsWith('@/') ? path.posix.join('apps/web', m.slice(2)) : path.posix.normalize(path.posix.join(path.posix.dirname(desde), m));
    for (const x of [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`]) if (/\.tsx?$/.test(x) && existe(x)) return x;
    throw new Error(`${desde} importa ${m}: no está en el repo${o.ref ? ` (${o.ref})` : ''}`);
  };
  const uno = (r) => {
    if (cache.has(r)) return cache.get(r).exports;
    const mod = { exports: {}, dePrueba: r === rel };
    cache.set(r, mod);
    const fuente = leer(r).replace(/^import "server-only";\n/m, '');
    // 30 nov (sqlsq2-…) · Con el nombre del archivo (fileName) un .ts se lee como TypeScript y solo un .tsx como JSX: sin él, todo se leía como .tsx y un genérico
    // «R<DatosNino>» de lib/ninos-privado.ts salía convertido en JSX («Unexpected token ','»), así que ese archivo no se podía cargar de verdad.
    const js = ts.transpileModule(fuente, { fileName: r, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true, jsx: ts.JsxEmit.ReactJSX } }).outputText;
    const req = (m) => {
      if (m in stubs) return stubs[m];
      if (m === 'server-only') return {};
      // 30 nov · Un JSON del repo (apps/mobile/apps.json, que lee lib/app-nativa-comun.ts por la cadena admin → cuenta): se lee tal cual (del commit, con `ref`).
      if (m.startsWith('.') && m.endsWith('.json')) { const x = path.posix.normalize(path.posix.join(path.posix.dirname(r), m)); return x in stubs ? stubs[x] : JSON.parse(leer(x)); }
      if (m.startsWith('@/') || m.startsWith('.')) { const x = resolver(r, m); return x in stubs ? stubs[x] : uno(x); }
      return require(require.resolve(m, { paths: [WEB] }));
    };
    evaluar(r, js, mod, req);
    return mod.exports;
  };
  return uno(rel);
}
// La base con la que entra el código del servidor cuando la prueba le pasa D: para cortarle la conexión o perderle una respuesta (la de la prueba es otra).
const baseDelCodigo = (D) => GEMELAS.get(D) ?? D;
module.exports = { cargar, cargarApp, conRolDeLaApp, baseDelCodigo, RAIZ };
