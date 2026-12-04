// 9w-2 · El montaje de las pruebas del dinero del repartidor independiente (pruebas/e2e/rep9w2.cjs y pruebas/alreves/alrevesLibro.cjs): los archivos
// REALES de apps/web (lib/repartidor-dinero.ts, la pasarela con su SIMULADOR real —las tablas sim_* de la base—, cobros, dinero-alertas, pagos-banco y
// verificacion), transpilados con pruebas/lib/ts-servidor.cjs, sobre la base que se le pase ({ db, tx }: una transacción que se deshace al final, o una
// conexión aparte para lo que tiene que pasar «a la vez»). Sin Stripe: sin STRIPE_SECRET_KEY la pasarela es el simulador. Lo que se manda a las personas
// (avisos) y al equipo (las alertas) queda anotado aquí para mirarlo.
const path = require('path');
const { cargar } = require('./ts-servidor.cjs');

function montar(B) {
  const avisados = [];
  // Como avisos.avisar: con «unaVez», la misma llave no manda otra vez (allá lo guarda la base; aquí, el registro). `repetidos` cuenta los que no salieron.
  const vistos = new Set(); let repetidos = 0;
  const avisos = { avisar: async (u, t, v, o) => { if (o?.unaVez) { if (vistos.has(o.unaVez)) { repetidos++; return false; } vistos.add(o.unaVez); } avisados.push({ u, t, v, o }); return true; },
    avisarMuchos: async () => undefined, avisarNegocio: async () => undefined };
  const auditar = async (c, a) => c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after, reason) values ('staff', $1, $2, $3, $4, $5, $6, $7)`,
    [a.actor, a.action, a.targetKind ?? null, a.targetId ?? null, a.city ?? null, JSON.stringify(a.after ?? null), a.reason ?? null]);
  const sinStripe = async () => { throw new Error('sin Stripe en esta prueba'); };
  const P = cargar('apps/web/lib/pagos/pasarela.ts', { '../db': B, '../entorno': { ENTORNO: 'pruebas' }, './stripe': { ErrorStripe: class extends Error {}, stripe: sinStripe, stripeArchivo: sinStripe },
    '../tiendas/revision': { pagoBloqueado: async () => null } });
  const K = {}, DC = {}, CF = {};
  const alertas = cargar('apps/web/lib/dinero-alertas.ts', { './db': B, './avisos': avisos, './admin': { auditar }, './consulta-pasarela': K, './devolucion-consulta': DC, './revision-pasarela': {},
    './patrocinio': {}, './evt-liquidacion': {}, './cobro-fuera': CF, './suscripcion': {}, './renovar-retencion': {} });
  const cobros = cargar('apps/web/lib/cobros.ts', { './db': B, './pagos/pasarela': P, './vista-equipo': { soloLectura: () => false }, './avisos': avisos, './dinero-alertas': alertas,
    './soporte-equipo': {}, './soporte': { avisarCaso: async () => undefined }, './consulta-pasarela': K, './devolucion-consulta': DC });
  Object.assign(CF, { SIN_RESPUESTA: new Set(['red', 'api_error', 'error', 'rate_limit', 'rate_limit_error', 'lock_timeout', 'idempotency_key_in_use', 'idempotency_error', 'processing']) });
  // La regla «sin respuesta» es la REAL de lib/cobro-fuera.ts (se lee del archivo: si cambia allá, cambia aquí).
  const fuenteCF = require('fs').readFileSync(path.join(__dirname, '..', '..', 'apps/web/lib/cobro-fuera.ts'), 'utf8');
  const sr = /export const SIN_RESPUESTA = new Set\(\[([^\]]*)\]\)/.exec(fuenteCF);
  if (sr) CF.SIN_RESPUESTA = new Set([...sr[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]));
  const verif = cargar('apps/web/lib/pagos/verificacion.ts', { '../db': B, './pasarela': P, '../cobros': cobros });
  const banco = cargar('apps/web/lib/pagos-banco.ts', { './db': B, './pagos/pasarela': P });
  const RD = cargar('apps/web/lib/repartidor-dinero.ts', { './db': B, './admin': { auditar }, './pagos/pasarela': P, './cobro-fuera': CF, './pagos/verificacion': verif,
    './dinero-alertas': alertas, './cobros': cobros, './avisos': avisos, './pagos-banco': banco });
  return { RD, P: P.pasarela, banco, alertas, cobros, avisados };
}

// Lo de la base que las dos pruebas necesitan: los interruptores encendidos (en la transacción de quien llama) y un repartidor de Hazleton con su perfil y
// su cuenta de pagos lista en el simulador. `v1(q, p)` corre una consulta y devuelve la primera fila.
async function encender(v1) {
  await v1(`update feature_flags set enabled = true, scope = 'all' where key in ('repartidor.dinero', 'repartidor.cobrar_ahora') returning key`);
}
async function repartidor(v1, RD, nombre) {
  const tel = require('./telefono-libre.cjs');
  const u = (await v1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ($1, now(), $2, 'Prueba', 'hzl', true) returning id::text`,
    [await tel.telNuevo((q, p) => v1(q, p)), nombre])).id;
  await v1(`insert into driver_profiles (user_id, city_id, display_name) values ($1, 'hzl', $2) returning user_id`, [u, `${nombre} Prueba`]);
  const a = await RD.abrirCuentaRepartidor(u);
  if (!a.ok) throw new Error(`la cuenta de pagos de ${nombre} no se abrió: ${JSON.stringify(a.msg)}`);
  if ((await RD.simAltaRepartidor(u, `acct_sim_drv-${u}`)) == null) throw new Error(`el alta simulada de ${nombre} no quedó`);
  return u;
}
async function cliente(v1, nombre) {
  const tel = require('./telefono-libre.cjs');
  return (await v1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ($1, now(), $2, 'Prueba', 'hzl', true) returning id::text`,
    [await tel.telNuevo((q, p) => v1(q, p)), nombre])).id;
}
// Una cotización de Hazleton guardada por la base (cotizar_tramo, 0268), de `metros` de recogida a entrega.
async function cotizacion(v1, metros) {
  return v1(`select (q).id::text as id, (q).customer_price_cents as cliente, (q).driver_pay_cents as repartidor from (select cotizar_tramo('hzl', 'mandao', st_setsrid(st_makepoint(-75.979, 40.970), 4326)::geography,
    st_setsrid(st_makepoint(-75.995, 40.953), 4326)::geography, null, null, $1::int, $1::int, 300, 0, now(), null) as q) x`, [metros]);
}
const PM = 'pm_sim_visa_4242';

module.exports = { montar, encender, repartidor, cliente, cotizacion, PM };
