// Seguridad · S-03 (0468) · Las pruebas que declaran quién pide a mano, como el rol de la app (sin pasar por el servidor), lo declaran FIRMADO, igual que
// apps/web/lib/acceso-db.ts › ponerAcceso: «tolatino.acceso» y «tolatino.acceso_firma» = HMAC-SHA256 con la llave de prueba (DB_ACCESO_LLAVE, la que
// pruebas/servir/base.sh deja en secretos.env y roles.sh en la base) sobre «<texto>|<pid de la conexión>|<now() en µs>», pedidos a la base en la MISMA
// transacción (la firma vale solo para ella). La firma la calcula firmaAcceso de la app (la misma función que sirve, por ts-servidor.cjs › cargar).
// declarar(c, texto): c es el cliente pg con la transacción abierta (o el savepoint de la prueba); texto puede ir vacío o mal armado a propósito.
const ENT = require('./entorno.cjs');
const { cargar } = require('./ts-servidor.cjs');
let AC = null;
const app = () => (AC ??= cargar('apps/web/lib/acceso-db.ts', { './db': {} }));
const llave = () => {
  const h = ENT.sec('DB_ACCESO_LLAVE');
  if (!/^[0-9a-f]{64,128}$/i.test(h)) throw new Error('acceso-firmado: DB_ACCESO_LLAVE no es hex de 64 a 128 caracteres (corre pruebas/servir/base.sh)');
  return Buffer.from(h, 'hex');
};
async function declarar(c, texto) {
  const t = String(texto ?? '');
  const { rows: [x] } = await c.query("select pg_backend_pid()::text as pid, ((extract(epoch from now()) * 1000000)::bigint)::text as us");
  await c.query("select set_config('tolatino.acceso', $1, true), set_config('tolatino.acceso_firma', $2, true)", [t, app().firmaAcceso(t, x.pid, x.us, llave())]);
}
module.exports = { declarar, llave };
