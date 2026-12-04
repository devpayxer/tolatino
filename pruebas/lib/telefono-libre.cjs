// 9b-2 · Un teléfono de prueba (siempre 555, el repo es público) que NO tenga cuenta todavía. Las pruebas que necesitan «un número nuevo» lo sacaban de la hora
// (los últimos 3 o 4 dígitos) y a veces caía en una cuenta que otra prueba ya había creado: «entra con un número nuevo» fallaba una de cada tantas corridas.
// 29 nov · LAUNCH 9b (herramientas) · Solo hay 10 000 números 570-555-XXXX y la base local compartida los va ocupando (cada corrida deja cuentas): el 29 nov
// había 9 884 ocupados y din9t4 y fusion9b fallaron con «no queda un teléfono libre». Ahora (1) UNA consulta saca los libres desde un punto al azar (antes
// eran hasta 400 consultas al azar que fallaban a veces con la base casi llena); (2) al pasar del 90 % ocupado avisa, una vez por proceso, con la orden
// exacta que recrea la base local; (3) el error final dice esa misma orden. Los números de cuentas purgadas o fusionadas ya se reutilizan solos: la purga
// y la fusión dejan users.phone vacío (0134, D5) y la llave única solo cuenta los números que hay. Las de «borrado pedido» conservan el suyo (30 días).
// Las 11 pruebas que armaban su propio telNuevo con el mismo bucle lo piden ahora de aquí (guardián telefonoPruebaAvisaLlena).
const { execSync, execFileSync } = require('child_process');
const ENT = require('./entorno.cjs');
const { esFijo } = require('./telefonos-fijos.cjs');

// 3 dic · TOTAL, UMBRAL, SQL_OCUPADOS y ordenRecrear viven en telefono-base.cjs (sin efectos al cargarse: scripts/ci/subir.mjs los lee sin cargar entorno.cjs).
const TB = require('./telefono-base.cjs');
const { TOTAL, UMBRAL, PREFIJO, SQL_OCUPADOS } = TB;
const VENTANA = 400; // los números que tienen un dueño por su número (esFijo: 240, hasta 100 seguidos) no valen: una ventana tiene que ser mayor que cualquier racha de ellos
const ordenRecrear = () => TB.ordenRecrear(process.env); // la orden que recrea la base local de pruebas, con las variables PRUEBAS_* que esta corrida usa
const mensajeSinLibres = (ocupados) => `no queda un teléfono 570-555 libre (${ocupados ?? '?'} de ${TOTAL} ocupados en la base local ${ENT.DB}). Recrea la base local: ${ordenRecrear()}`;
// El aviso: una vez por proceso, solo si pasa del 90 %. `escribir` es para la prueba al revés.
let revisado = false;
function avisarSiLlena(ocupados, escribir = (t) => console.warn(t)) {
  if (revisado) return false;
  revisado = true;
  if (!(ocupados >= TOTAL * UMBRAL)) return false;
  escribir(`⚠ teléfonos 570-555: ${ocupados} de ${TOTAL} ocupados en la base local ${ENT.DB} (${Math.round((ocupados / TOTAL) * 100)} %); al llenarse, las pruebas que piden un número nuevo fallan. Recrea la base local: ${ordenRecrear()}`);
  return true;
}
const reiniciarAviso = () => { revisado = false; }; // solo para la prueba al revés
const yaRevisado = () => revisado;
// 30 nov · Lo que ya se entregó en ESTE proceso (y puede no estar todavía en users): ningún asignador lo vuelve a dar. fusion9b toma 50 de golpe y los
// usa poco a poco; el telLibre de negocio-nuevo.cjs elegía al azar uno libre EN LA BASE que podía ser de esa pila → «users_phone_key» (main
// 46363417182, al revés 1/6). Todos los asignadores lo miran (entregados) y anotan lo que dan (entregar). Guardián telefonoPruebaAvisaLlena.
const entregados = new Set();
const entregar = (t) => { entregados.add(String(t).replace(/^\+1/, '')); return t; };
const yaEntregado = (t) => entregados.has(String(t).replace(/^\+1/, ''));
// Los libres desde el punto k (con vuelta al principio), hasta `limite`: una sola consulta. prefijo = los dígitos fijos; el resto (largo 10) se recorre.
function sqlLibres(prefijo, k, limite = VENTANA) {
  if (!/^\d{1,9}$/.test(prefijo)) throw new Error('prefijo de teléfono no válido: ' + prefijo);
  const L = 10 - prefijo.length, N = 10 ** L;
  return `select coalesce(string_agg(n, ',' order by o), '') from (select lpad(g::text, ${L}, '0') as n, ((g - ${k} + ${N}) % ${N}) as o from generate_series(0, ${N - 1}) g
    where not exists (select 1 from users u where u.phone = '+1${prefijo}' || lpad(g::text, ${L}, '0')) order by o limit ${limite}) z`;
}
// El psql del equipo contra DATABASE_URL (~45 ms) cuando existe; si no, el del contenedor (`docker exec`, ~140 ms: fusion9b pide ~25 teléfonos por corrida).
// 4 dic (9w-7b) · La URL por ENT.DBURL (base-explicita.cjs: en un worktree, solo la de SU base); si se niega, el del contenedor (ENT.DB, que también se niega).
const urlBase = () => { try { return ENT.DBURL; } catch { return ''; } };
let psqlLocal = !!urlBase();
const conexion = () => { const u = new URL(urlBase()); return { PGHOST: u.hostname, PGPORT: u.port || '5432', PGUSER: decodeURIComponent(u.username), PGPASSWORD: decodeURIComponent(u.password), PGDATABASE: u.pathname.slice(1) }; }; // la contraseña por el entorno, no por la línea de órdenes
const psql = (q) => {
  if (psqlLocal) {
    try { return execFileSync('psql', ['-At', '-v', 'ON_ERROR_STOP=1'], { input: q, stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, ...conexion() } }).toString().trim(); }
    catch { psqlLocal = false; } // sin psql en este equipo, o no llega a la base: el contenedor
  }
  return execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At`, { input: q }).toString().trim();
};
// prefijo: los dígitos fijos (p. ej. '5705556' + 3 libres → largo 10); sale el primero libre a partir de uno al azar (o de `desde`).
function telefonoLibre(prefijo, desde = null) {
  const libres = 10 - prefijo.length, n = 10 ** libres;
  const k = desde ?? Math.floor(Math.random() * n);
  if (prefijo === PREFIJO) avisarSiLlena(Number(psql(SQL_OCUPADOS)));
  const [libre] = libresDesde(prefijo, k, 1);
  if (libre) return libre;
  throw new Error(prefijo === PREFIJO ? mensajeSinLibres(Number(psql(SQL_OCUPADOS))) : 'no queda un teléfono libre con el prefijo ' + prefijo);
}
// Hasta `cuantos` libres que no son de nadie por su número, a partir de k, por ventanas (de una consulta cada una) hasta dar la vuelta; vacío solo si de verdad no hay.
function libresDesde(prefijo, k, cuantos) {
  const n = 10 ** (10 - prefijo.length), out = [];
  for (let w = 0; w < n && out.length < cuantos; w += VENTANA) {
    for (const x of psql(sqlLibres(prefijo, (k + w) % n, VENTANA)).split(',')) { if (x && !esFijo(prefijo + x) && !yaEntregado(prefijo + x) && !out.includes(prefijo + x)) out.push(prefijo + x); }
  }
  return out.slice(0, cuantos).map(entregar);
}
// Varios de una vez (una consulta, no una por teléfono: fusion9b arma ~50 cuentas por corrida): hasta `cuantos` distintos, libres a esta hora, desde uno al azar.
function telefonosLibres(prefijo, cuantos, desde = null) {
  const n = 10 ** (10 - prefijo.length), k = desde ?? Math.floor(Math.random() * n);
  if (prefijo === PREFIJO) avisarSiLlena(Number(psql(SQL_OCUPADOS)));
  const out = libresDesde(prefijo, k, cuantos);
  if (!out.length) throw new Error(prefijo === PREFIJO ? mensajeSinLibres(Number(psql(SQL_OCUPADOS))) : 'no queda un teléfono libre con el prefijo ' + prefijo);
  return out;
}
// La misma cosa para las pruebas que hablan con la base por su propio q1 (async: q1(sql, params) devuelve la primera fila o nada). Sale '+1570555XXXX'.
async function telNuevo(q1) {
  const uno = async (q) => Object.values((await q1(q)) ?? {})[0];
  if (!revisado) avisarSiLlena(Number(await uno(SQL_OCUPADOS)));
  const k = Math.floor(Math.random() * TOTAL);
  for (let w = 0; w < TOTAL; w += VENTANA) {
    for (const x of String((await uno(sqlLibres(PREFIJO, (k + w) % TOTAL, VENTANA))) ?? '').split(',')) { if (x && !esFijo(PREFIJO + x) && !yaEntregado(PREFIJO + x)) return entregar('+1' + PREFIJO + x); }
  }
  throw new Error(mensajeSinLibres(Number(await uno(SQL_OCUPADOS).catch(() => undefined))));
}
// 3 dic · Cuántos de los 10 000 números están ocupados en la base local (lo que lee scripts/ci/subir.mjs antes de las pruebas locales para recrear la base sola al pasar del 90 %).
const contarOcupados = () => TB.contarOcupados(process.env); // siempre en el contenedor de ENT.DB (el que ordenRecrear borra), nunca por DATABASE_URL
module.exports = { contarOcupados, telefonoLibre, telefonosLibres, telNuevo, entregar, yaEntregado, avisarSiLlena, yaRevisado, reiniciarAviso, ordenRecrear, mensajeSinLibres, TOTAL, UMBRAL };
