// 24 dic · Las citas con el servidor de verdad (lib/citas, visitas, citas-flujo, cobros, avisos y la pasarela simulada) contra la base de la prueba, CONFIRMANDO cada
// operación: así se ve lo que queda en payments, refunds, refund_dues y sim_intents, y dos envíos a la vez se cruzan de verdad. Crea su taller, su salón, su persona y su
// casa; al cerrar lo recoge todo (negocios suspendidos, servicios fuera de la venta, citas canceladas y nada retenido). Con `ref` (un commit) carga apps/web de ese commit.
// Lo usan deposito-y-llave.cjs, visita-garantia.cjs y visita-garantia-ui.cjs.
const path = require('path'), { randomBytes, randomUUID } = require('crypto');
const ENT = require('./entorno.cjs');
const { cargarApp } = require('./ts-servidor.cjs');
module.exports = async function citasDeVerdad({ prefijo = 'cdv', ref = null } = {}) {
  if (!ENT.DBURL) throw new Error('falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)');
  process.env.TOLATINO_ENTORNO = process.env.TOLATINO_ENTORNO || 'pruebas';
  const DB = cargarApp('apps/web/lib/db.ts', {}, ref ? { ref } : {}), pool = DB.db(), RUN = randomBytes(3).toString('hex');
  const q = (t, p) => pool.query(t, p), v1 = async (t, p) => (await q(t, p)).rows[0];
  const nextHeaders = { cookies: async () => ({ get: () => undefined, set() {}, delete() {} }), headers: async () => new Map([['host', 'pruebas.local']]) };
  const L = (f) => cargarApp(`apps/web/lib/${f}.ts`, { 'apps/web/lib/db.ts': DB, 'next/headers': nextHeaders }, ref ? { ref } : {});
  const negocios = [];
  const tel = async () => require('./telefono-libre.cjs').telNuevo(v1);
  const persona = async (nom) => (await v1(`insert into users (phone, first_name, last_name, home_city_id, phone_verified_at, is_test) values ($1, $2, 'Prueba', 'hzl', now(), true) returning id::text`, [await tel(), nom])).id;
  const duena = await persona('Dora'), ana = await persona('Ana');
  const negocio = async (cat, pol, gente = 1) => {
    const b = `${prefijo}-${RUN}-${negocios.length + 1}`; negocios.push(b);
    await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, geo, service_radius_mi, phone) values ($1, 'hzl', $2, $3, 'active', '{svc,citas}', st_setsrid(st_makepoint(-75.97, 40.96), 4326)::geography, 25, '+15705550100')`, [b, cat, `${cat === 'NEG-AUTO' ? 'Taller' : cat === 'NEG-HOGAR' ? 'Plomería' : 'Salón'} ${RUN}`]);
    await q(`insert into business_members (business_id, user_id, kind, status, display_name, show_on_page, takes_bookings) values ($1, $2, 'owner', 'active', 'Dora', true, true)`, [b, duena]);
    for (let i = 1; i < gente; i++) await q(`insert into business_members (business_id, kind, status, display_name, show_on_page, takes_bookings) values ($1, 'staff', 'active', $2, true, true)`, [b, `Persona ${i}`]);
    await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [b, `acct_sim_${b}`]);
    await q(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [b]);
    for (let d = 0; d < 7; d++) await q(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, true, '[["06:00","22:00"]]') on conflict (business_id, module, weekday) do update set open = true, ranges = excluded.ranges`, [b, d]);
    await q(`insert into booking_policies (business_id, auto_approve, deposit_cents) values ($1, $2, $3) on conflict (business_id) do update set auto_approve = excluded.auto_approve, deposit_cents = excluded.deposit_cents`, [b, !!pol.auto, pol.dep ?? 0]);
    return b;
  };
  const servicio = async (b, nombre, cents, o = {}) => (await v1(
    `insert into items (business_id, module, name, price_cents, svc_kind, duration_min, svc_attrs, svc_opts, sell, status) values ($1, 'svc', $2::jsonb, $3, $4, $5, $6::jsonb, $7::jsonb, true, 'live') returning id::text`,
    [b, JSON.stringify({ es: nombre, en: `${nombre} EN` }), cents, o.k ?? 'fijo', o.dur ?? 60, JSON.stringify(o.a ?? {}), JSON.stringify(o.opts ?? [])])).id;
  const auto = (b, si) => q(`update booking_policies set auto_approve = $2 where business_id = $1`, [b, si]);
  const vehiculo = async (u) => (await v1(`insert into user_vehicles (user_id, make, model, year, size, is_default) values ($1, 'toyota', 'Camry', 2018, 'c', true) returning id::text`, [u])).id;
  const casa = async (u) => { const d = (await v1(`insert into user_addresses (user_id, label, street, apt, zip, city_id, is_default, geo, geo_quality) values ($1, 'casa', '112 W Oak St', '', '18201', 'hzl', true, st_geogfromtext('POINT(-75.9746 40.9584)'), 'numero') returning id::text`, [u])).id;
    return (await v1(`insert into user_homes (user_id, address_id, kind, tenure, is_default) values ($1, $2, 'casa', 'dueno', true) returning id::text`, [u, d])).id; };
  const tarjeta = async (u, l4 = '4242', def = false) => { const pm = `pm_sim_visa_${l4}_${randomBytes(4).toString('hex')}`; await q(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, simulated, status) values ($1, $2, 'visa', $3, '12/30', $4, true, 'active')`, [u, pm, l4, def]); return pm; };
  const foto = async (u, estado = 'visible') => (await v1(`insert into media (owner_kind, owner_id, url, status, uploaded_by) values ('user', $1::text, $2, $3, $1::uuid) returning id::text`, [u, `n/${randomUUID()}.jpg`, estado])).id;
  const cita = async (numero) => (await v1(`select o.id::text, o.status, o.total_cents as total, o.deposit_cents as dep, o.pay_mode as modo, o.duration_min as dur, o.details as det, o.vehicle_id::text as veh, o.address_text as dir, o.free_quota_month as cupo, o.customer_plate as placa from operations o where o.number = $1`, [numero])) ?? null;
  const pago = async (numero) => (await v1(`select p.id::text, p.status as st, p.stripe_payment_intent as pi, p.amount_cents as monto, p.failure_code as fallo, s.status as sim, s.captured_cents as cap from payments p join operations o on o.id = p.operation_id left join sim_intents s on s.id = p.stripe_payment_intent where o.number = $1 and p.kind = 'deposit' order by p.id desc limit 1`, [numero])) ?? null;
  const lineas = async (numero) => (await q(`select l.item_id::text as item, l.name->>'es' as n, l.qty, l.line_total_cents as tot from operation_lines l join operations o on o.id = l.operation_id where o.number = $1 order by l.id`, [numero])).rows;
  const avisos = async (u, numero) => (await q(`select tpl, title, body from notifications where user_id = $1 and ref_id = $2 order by id`, [u, numero])).rows;
  const vivas = async (u) => (await q(`select id, status from sim_intents where status = 'requires_capture' and card in (select stripe_pm_id from payment_methods where user_id = $1)`, [u])).rows;
  /* Una cita ya cerrada con «que vuelva sin cargo» aceptado por el negocio: { num: C-…, h: H-… }. `det` se suma al detalle; `o` cambia columnas (dur, lugar). */
  const conGarantia = async (u, b, det, o = {}) => {
    const op = await v1(`insert into operations (number, kind, city_id, business_id, user_id, member_id, status, status_detail, scheduled_at, duration_min, buffer_min, details, subtotal_cents, total_cents, deposit_cents, pay_mode, confirmed_at, answered_at, done_at, client_key, is_test, vehicle_id, address_text, address_ref, address_geom)
      values ('C-' || nextval('operations_appt_seq'), 'appointment', 'hzl', $1, $2, (select id from business_members where business_id = $1 and kind = 'owner'), 'done', 'done', now() - interval '1 day', $4, 0, $3::jsonb, $5, $5, 0, 'local', now() - interval '2 days', now() - interval '2 days', now() - interval '20 hours', gen_random_uuid(), true, $6, $7, $8, case when $7::text is not null then st_setsrid(st_makepoint(-75.98, 40.95), 4326)::geography end) returning id::text, number`,
    [b, u, JSON.stringify(det), o.dur ?? 60, o.total ?? 12000, det.veh?.id ?? null, o.lugar ?? null, o.ref ?? null]);
    const h = (await v1(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, wants, body, status, decision, reply, reply_at) values ('H-' || nextval('help_request_number_seq'), $1::bigint, $2, 'hzl', $3::uuid, 'igual', 'reponer', 'Quedó igual que antes', $4, 'ok', 'Volvemos sin cargo', now()) returning number`, [op.id, b, u, o.st ?? 'answered'])).number;
    return { id: op.id, num: op.number, h };
  };
  /* Un cobro vivo con la misma regla que el barrido: lo que quedó retenido de un negocio se cobra o se suelta, y la cita lo dice. */
  const cerrar = async () => {
    for (const b of negocios) {
      await q(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now(), updated_at = now() where business_id = $1 and status in ('pending', 'confirmed', 'change_proposed')`, [b]).catch((e) => console.log('  (cerrar citas)', e.message));
      await L('cobros').repararPagos(b).catch(() => undefined);
      await q(`update items set status = 'hidden', sell = false where business_id = $1`, [b]).catch((e) => console.log('  (cerrar servicios)', e.message));
      await q(`update businesses set status = 'suspended' where id = $1`, [b]).catch((e) => console.log('  (cerrar negocio)', e.message));
    }
    await pool.end().catch(() => undefined);
  };
  return { RUN, DB, q, v1, L, ana, duena, persona, negocio, servicio, auto, vehiculo, casa, tarjeta, foto, cita, conGarantia, pago, lineas, avisos, vivas, cerrar, uuid: randomUUID };
};
