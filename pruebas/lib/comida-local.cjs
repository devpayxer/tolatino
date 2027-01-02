// 30 dic (Comida, parte 4) · Un local de comida propio para una prueba de base: abierto todo el día, con tarjeta y efectivo, y su menú mínimo. Con los archivos REALES de la app.
// Uso: const K = await require('../lib/comida-local.cjs')('c7otra', 'Cocina de prueba'); … await K.fin(fallas)
const ENT = require('./entorno.cjs'), { cargarApp } = require('./ts-servidor.cjs'), crypto = require('crypto');
module.exports = async function local(prefijo, nombre, FL = []) {
  if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
  const B = `${prefijo}-${crypto.randomBytes(4).toString('hex')}`, { Pool } = require(require('path').join(ENT.RAIZ, 'apps/web/node_modules/pg')), db = new Pool({ connectionString: ENT.DBURL, max: 4 }); // el dueño de la base: prepara y mira
  process.env.DATABASE_URL = ENT.sec('DATABASE_URL_APP'); process.env.DB_ACCESO_LLAVE = ENT.sec('DB_ACCESO_LLAVE'); // la app, con su rol: RLS de verdad
  const DBM = cargarApp('apps/web/lib/db.ts');
  const q = async (s, v = []) => (await db.query(s, v)).rows, q1 = async (s, v = []) => (await q(s, v))[0], S = { 'apps/web/lib/db.ts': DBM }, L = (n) => cargarApp(`apps/web/lib/${n}.ts`, S);
  const MARG = L('margenes'), MC = L('margenes-calculo'), PEDIR = L('pedir'), VISA = 'pm_sim_visa_4242';
  const antes = await q(`select key, enabled, scope, cities from feature_flags where key = any($1)`, [FL]);
  const persona = async (n) => (await q1(`insert into users (phone, first_name, last_name) values ($1, $2, 'Prueba') returning id::text`, [await require('./telefono-libre.cjs').telNuevo(q1), n])).id;
  const flag = (k, cities) => q(`update feature_flags set enabled = $2, scope = case when $2::boolean then 'city' else 'all' end, cities = $3::text[] where key = $1`, [k, !!cities?.length, cities ?? []]);
  // Cambia una fila sin sus disparadores (para poner una fecha pasada).
  const mueve = async (id, sql, v = []) => { const c = await db.connect(); try { await c.query('begin'); await c.query('set local session_replication_role = replica'); await c.query(sql, [id, ...v]); await c.query('commit'); } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); } };
  await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, geo, address) values ($1, 'hzl', 'NEG-FOOD', $2, 'active', '{menu,pedidos}', st_geogfromtext('POINT(-75.9746 40.9584)'), '1 Broad St')`, [B, nombre]);
  await q(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [B]);
  for (let d = 0; d < 7; d++) await q(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, true, '[["00:00","00:00"]]')`, [B, d]);
  await q(`insert into delivery_settings (business_id, pickup, delivery, pay_card, pay_cash_pickup, ask_tip, zone_mi, fee_cents, min_order_cents) values ($1, true, true, true, true, true, 5, 300, 0)
    on conflict (business_id) do update set pickup = true, delivery = true, pay_card = true, pay_cash_pickup = true, ask_tip = true, zone_mi = 5, fee_cents = 300, min_order_cents = 0`, [B]);
  await q(`insert into menu_settings (business_id, last_min) values ($1, 0) on conflict (business_id) do update set last_min = 0`, [B]);
  await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [B, `acct_sim_${B}`]);
  const DU = await persona('Duena');
  await q(`insert into business_members (business_id, user_id, kind, status, display_name) values ($1, $2, 'owner', 'active', 'Dueña')`, [B, DU]);
  const sec = (await q1(`insert into item_sections (business_id, module, name) values ($1, 'menu', '{"es":"Todo","en":"All"}') returning id::text`, [B])).id;
  const plato = async (es, en, cents) => (await q1(`insert into items (business_id, module, section_id, name, price_cents, tax_class, channels) values ($1, 'menu', $2::bigint, $3::jsonb, $4, 'comida_preparada', '{pick,dlv}') returning id::text`, [B, sec, JSON.stringify({ es, en }), cents])).id;
  const casa = async (u, lng = -75.9746, lat = 40.9584) => (await q1(`insert into user_addresses (user_id, street, zip, city_id, geo) values ($1::uuid, '450 Alter St', '18201', 'hzl', st_setsrid(st_makepoint($2, $3), 4326)::geography) returning id::text`, [u, lng, lat])).id;
  /* Pide como la pantalla: el primer intento va con un total de cero y vuelve con el precio de verdad; el segundo lo acepta. */
  const pide = async (u, lineas, o = {}) => {
    const RC = await MARG.reglaCargos(DBM.db(), 'hzl'), x = { negocio: B, lineas, cuando: 'asap', clave: crypto.randomUUID(), modo: 'pickup', pago: { tipo: 'tarjeta', pm: VISA }, regla: RC.regla, visto: { envio: 0, propina: 0, total: 0 }, ...o };
    const r = await PEDIR.crearPedido(u, x, 'pruebas'); if (r.ok || !r.precio) return r;
    return PEDIR.crearPedido(u, { ...x, visto: { envio: r.precio.envio ?? 0, propina: r.precio.propina ?? 0, total: r.precio.total } }, 'pruebas');
  };
  const fin = async () => { for (const f of antes) await q(`update feature_flags set enabled = $2, scope = $3, cities = $4 where key = $1`, [f.key, f.enabled, f.scope, f.cities]).catch(() => undefined);
    await q(`update businesses set status = 'suspended' where id = $1`, [B]).catch(() => undefined); await db.end().catch(() => undefined); await DBM.db().end().catch(() => undefined); };
  return { B, DU, db, q, q1, L, S /* los módulos que comparten todas las piezas: para poner la misma pasarela en todas */, PEDIR, MC, VISA, antes, persona, flag, mueve, plato, casa, pide, fin, crypto };
};
