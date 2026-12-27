// 9w-2 · El montaje de las pruebas del dinero del repartidor independiente (pruebas/e2e/rep9w2.cjs y pruebas/alreves/alrevesLibro.cjs): los archivos
// REALES de apps/web (lib/repartidor-dinero.ts, la pasarela con su SIMULADOR real —las tablas sim_* de la base—, cobros, dinero-alertas, pagos-banco y
// verificacion), transpilados con pruebas/lib/ts-servidor.cjs, sobre la base que se le pase ({ db, tx }: una transacción que se deshace al final, o una
// conexión aparte para lo que tiene que pasar «a la vez»). Sin Stripe: sin STRIPE_SECRET_KEY la pasarela es el simulador. Lo que se manda a las personas
// (avisos) y al equipo (las alertas) queda anotado aquí para mirarlo.
const path = require('path');
const { cargar } = require('./ts-servidor.cjs');
const { candadoCon } = require('./candado-tramo.cjs');

// 9 dic (modo por cuenta) · `o.llaves` / `o.stripe`: la pasarela con la clave de prueba puesta y un Stripe de mentira (pruebas/e2e/din9mc.cjs); sin ellos,
// como siempre (sin clave: el simulador). `o.pasarelaRD(P)`: la pasarela que ve SOLO lib/repartidor-dinero.ts (para hacer que conteste otra cosa).
function montar(B, o = {}) {
  const avisados = [], CANDADOS = [];
  // Como avisos.avisar: con «unaVez», la misma llave no manda otra vez (allá lo guarda la base; aquí, el registro). `repetidos` cuenta los que no salieron.
  const vistos = new Set(); let repetidos = 0;
  const avisos = { avisar: async (u, t, v, o) => { if (o?.unaVez) { if (vistos.has(o.unaVez)) { repetidos++; return false; } vistos.add(o.unaVez); } avisados.push({ u, t, v, o }); return true; },
    avisarMuchos: async () => undefined, avisarNegocio: async () => undefined };
  const auditar = async (c, a) => c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after, reason) values ('staff', $1, $2, $3, $4, $5, $6, $7)`,
    [a.actor, a.action, a.targetKind ?? null, a.targetId ?? null, a.city ?? null, JSON.stringify(a.after ?? null), a.reason ?? null]);
  const sinStripe = async () => { throw new Error('sin Stripe en esta prueba'); };
  const P = cargar('apps/web/lib/pagos/pasarela.ts', { '../encendido-pendiente': { metaSinCobro: () => false }, '../db': B, '../entorno': { ENTORNO: 'pruebas' }, './stripe': o.stripe ?? { ErrorStripe: class extends Error {}, stripe: sinStripe, stripeArchivo: sinStripe },
    '../tiendas/revision': { pagoBloqueado: async () => null }, ...(o.llaves ? { '../llaves-proveedores': o.llaves } : {}) });
  const K = {}, DC = {}, CF = {};
  const RDX = {};
  const alertas = cargar('apps/web/lib/dinero-alertas.ts', { './db': B, './avisos': avisos, './admin': { auditar }, './consulta-pasarela': K, './devolucion-consulta': DC, './revision-pasarela': {},
    './patrocinio': {}, './evt-liquidacion': {}, './cobro-fuera': CF, './suscripcion': {}, './renovar-retencion': {}, './repartidor-dinero': RDX });
  const cobros = cargar('apps/web/lib/cobros.ts', { './correo/recibos': { reciboPedido: async () => undefined }, './pedido-sin-cobro': { decirSinCobro: async () => true }, './cobro-queda': cargar('apps/web/lib/cobro-queda.ts'), './db': B, './pagos/pasarela': P, './vista-equipo': { soloLectura: () => false }, './avisos': avisos, './dinero-alertas': alertas,
    './soporte-equipo': {}, './soporte': { avisarCaso: async () => undefined }, './consulta-pasarela': K, './devolucion-consulta': DC });
  Object.assign(CF, { SIN_RESPUESTA: new Set(['red', 'api_error', 'error', 'rate_limit', 'rate_limit_error', 'lock_timeout', 'idempotency_key_in_use', 'idempotency_error', 'processing']) });
  // La regla «sin respuesta» es la REAL de lib/cobro-fuera.ts (se lee del archivo: si cambia allá, cambia aquí).
  const fuenteCF = require('fs').readFileSync(path.join(__dirname, '..', '..', 'apps/web/lib/cobro-fuera.ts'), 'utf8');
  const sr = /export const SIN_RESPUESTA = new Set\(\[([^\]]*)\]\)/.exec(fuenteCF);
  if (sr) CF.SIN_RESPUESTA = new Set([...sr[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]));
  // 9w-12 · Y el texto del cobro «viejo» (retenerTramo pasada la llave), el REAL.
  const vj = /export const VIEJO: Bi = \{ es: "([^"]+)", en: "([^"]+)" \}/.exec(fuenteCF);
  CF.VIEJO = vj ? { es: vj[1], en: vj[2] } : { es: 'VIEJO no encontrado en cobro-fuera.ts', en: 'VIEJO not found' };
  const verif = cargar('apps/web/lib/pagos/verificacion.ts', { '../db': B, './pasarela': P, '../cobros': cobros });
  const banco = cargar('apps/web/lib/pagos-banco.ts', { './db': B, './pagos/pasarela': P });
  // 9w-12 · La consulta a la pasarela REAL (lib/consulta-pasarela.ts, contra el simulador) y «Resolver a mano» con la pasarela antes (devolucion-consulta).
  Object.assign(K, cargar('apps/web/lib/consulta-pasarela.ts', { './db': B, './cobros': cobros, './pagos/pasarela': P, './dinero-alertas': alertas }));
  const RD = cargar('apps/web/lib/repartidor-dinero.ts', { './cobro-queda': cargar('apps/web/lib/cobro-queda.ts'), './db': B, './admin': { auditar }, './pagos/pasarela': o.pasarelaRD ? o.pasarelaRD(P) : P, './cobro-fuera': CF, './pagos/verificacion': verif,
    './dinero-alertas': alertas, './cobros': cobros, './avisos': avisos, './pagos-banco': banco, './consulta-pasarela': K,
    // 9w-12k1 · Lo que suelta va por soltarTramoConCandado (pruebas/lib/candado-tramo.cjs), con ESTE módulo.
    './repartidor-ofertas': candadoCon(B, () => RD, CANDADOS) });
  Object.assign(DC, cargar('apps/web/lib/devolucion-consulta.ts', { './db': B, './cobros': cobros, './consulta-pasarela': K, './admin': { auditar }, './repartidor-dinero': RD }));
  // dinero-alertas llama a repartidor-dinero por import() («Preguntar a Stripe ahora»): el mismo módulo.
  Object.assign(RDX, RD);
  return { RD, P: P.pasarela, banco, alertas, cobros, avisados, K, DC, CANDADOS };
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

/* 9w-12 · Un tramo DE VERDAD para el dinero: desde 0278 leg_charges.leg_id y driver_ledger.leg_id tienen su llave foránea a delivery_legs y el cobro es de
   quien LLEVA el tramo (leg_charges_dueno, sin el atajo del tramo que no existe). La operación (Mandao del cliente), su envío, la parte que pide y el tramo,
   con el id que pide la prueba (`id`: así sus consultas por rango siguen valiendo). Se escriben con los triggers apagados (session_replication_role =
   replica, solo en esa sentencia y solo en pruebas): lo que se prueba aquí es el dinero, no el despacho. Los checks de la tabla sí valen (con estado
   aceptado o después, el tramo lleva repartidor; antes, no). `q(sql)`: corre texto SIN parámetros (los valores van validados aquí). */
const UUIDRE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ESTADOS = ['searching', 'offered', 'accepted', 'at_pickup', 'picked_up', 'at_dropoff', 'delivered', 'returning', 'returned', 'no_driver', 'cancelled'];
const CON_REP = new Set(['accepted', 'at_pickup', 'picked_up', 'at_dropoff', 'delivered', 'returning', 'returned']);
async function sinTriggers(q, sql) {
  return q(`set local session_replication_role = replica; ${sql}; set local session_replication_role = origin`);
}
async function tramo(q, v1, o) {
  const id = String(o.id), estado = o.estado ?? 'accepted';
  if (!/^[0-9]{1,15}$/.test(id) || !UUIDRE.test(o.cliente) || (o.drv && !UUIDRE.test(o.drv)) || !ESTADOS.includes(estado)) throw new Error('tramo: datos de prueba no válidos');
  let dd = 'null';
  if (CON_REP.has(estado)) {
    if (!o.drv) throw new Error(`tramo ${id}: «${estado}» lleva repartidor`);
    dd = (await v1(`select id::text from delivery_drivers where user_id = $1::uuid and kind = 'independent' limit 1`, [o.drv]))?.id
      ?? (await v1(`insert into delivery_drivers (kind, user_id, display_name, status) values ('independent', $1::uuid, 'Prueba', 'active') returning id::text`, [o.drv])).id;
  }
  const lista = (await v1(`select l.id::text from shipment_prohibited_lists l order by l.id desc limit 1`)).id;
  await sinTriggers(q, `with op as (insert into operations (number, kind, city_id, user_id, pay_mode, client_key, is_test, status)
      values ('T-${id}', 'mandao', 'hzl', '${o.cliente}', 'app', gen_random_uuid(), true, 'confirmed') returning id),
    sh as (insert into shipments (operation_id, city_id, service, requested_by, type, what, category, size, when_mode, payer, address_by, prohibited_list_id, prohibited_accepted_at)
      select op.id, 'hzl', 'mandao', '${o.cliente}', 'between', 'Prueba del dinero', 'otro', 'bag', 'asap', 'requester', 'requester', ${lista}, now() from op returning operation_id),
    pa as (insert into shipment_parties (operation_id, city_id, role, user_id, name) select op.id, 'hzl', 'requester', '${o.cliente}', 'Prueba' from op returning id, operation_id)
    insert into delivery_legs (id, operation_id, seq, city_id, pickup_kind, pickup_party_id, dropoff_kind, dropoff_party_id, pickup, dropoff, status, driver_id)
      overriding system value
      select ${id}, pa.operation_id, 1, 'hzl', 'party', pa.id, 'party', pa.id, st_setsrid(st_makepoint(-75.979, 40.970), 4326)::geography,
             st_setsrid(st_makepoint(-75.995, 40.953), 4326)::geography, '${estado}', ${dd === 'null' ? 'null' : `${Number(dd)}`} from pa`);
  return id;
}
/* El tramo pasa a otro estado (con su repartidor, si el estado lo pide), sin el despacho. */
async function estadoTramo(q, v1, id, estado, drv) {
  if (!/^[0-9]{1,15}$/.test(String(id)) || !ESTADOS.includes(estado) || (drv && !UUIDRE.test(drv))) throw new Error('estadoTramo: datos no válidos');
  const dd = CON_REP.has(estado) ? (await v1(`select id::text from delivery_drivers where user_id = $1::uuid and kind = 'independent' limit 1`, [drv]))?.id : null;
  if (CON_REP.has(estado) && !dd) throw new Error(`estadoTramo ${id}: «${estado}» lleva repartidor`);
  await sinTriggers(q, `update delivery_legs set status = '${estado}', status_at = now(), driver_id = ${dd ? Number(dd) : 'null'} where id = ${Number(id)}`);
}

module.exports = { montar, encender, repartidor, cliente, cotizacion, PM, tramo, estadoTramo };
