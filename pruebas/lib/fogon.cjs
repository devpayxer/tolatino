// F-2 · Lo común de las pruebas del Fogón: los archivos REALES del servidor contra la base y el simulador de pagos, un negocio con cuenta de cobro simulada y ventas hechas a mano. Datos propios.
const ENT = require('./entorno.cjs');
const { cargarApp } = require('./ts-servidor.cjs');
const crypto = require('crypto');
module.exports = function fogon(extra = {}) {
  if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
  const X = { checks: 0, fallas: 0, RUN: crypto.randomBytes(4).toString('hex') };
  X.ok = (c, m) => { X.checks++; if (c) console.log(`  ✓ ${m}`); else { X.fallas++; console.log(`  ✗ ${m}`); } };
  const D = cargarApp('apps/web/lib/db.ts'), db = D.db(), q1 = async (s, v = []) => (await db.query(s, v)).rows[0];
  // Las funciones de la app entran a la base como el servidor (tolatino_app: con sus permisos y su RLS); la prueba prepara y mira como dueña. Con la dueña en los dos lados, cancelar una venta
  // con mensaje pasaba aquí y fallaba en el servidor (27 dic).
  const APP = process.env.DATABASE_URL_APP; if (!APP) { console.error('✗ falta DATABASE_URL_APP (la pone pruebas/servir/base.sh)'); process.exit(1); }
  const DA = cargarApp('apps/web/lib/db.ts'), suya = process.env.DATABASE_URL; process.env.DATABASE_URL = APP; DA.db(); process.env.DATABASE_URL = suya;
  const PAS = cargarApp('apps/web/lib/pagos/pasarela.ts', { 'apps/web/lib/db.ts': DA });
  const S = { 'apps/web/lib/db.ts': DA, 'apps/web/lib/pagos/pasarela.ts': PAS, 'apps/web/lib/vista-equipo.ts': { soloLectura: () => false, vistaEquipo: () => null },
    'apps/web/lib/cuenta.ts': { mismoOrigen: async () => true, yo: async () => X.yo ?? null }, 'apps/web/lib/panel.ts': { accesoPanel: async (id, parte) => (X.panel && X.panel.negocio.id === id && X.panel.partes.includes(parte) ? X.panel : null) }, ...extra };
  Object.assign(X, { D, DA, db, q1, PAS, S, L: (f) => cargarApp(`apps/web/lib/${f}.ts`, S) });
  const FL = 'comida.fogon';
  X.persona = async (n) => { const id = (await q1(`insert into users (phone, first_name, last_name) values ($1, $2, 'Fogon') returning id::text`, [await require('./telefono-libre.cjs').telNuevo(q1), n])).id;
    await db.query(`update users set email = $2, email_verified = true, home_city_id = 'hzl' where id = $1::uuid`, [id, `${n.toLowerCase()}-${crypto.randomBytes(4).toString('hex')}@ejemplo.test`]); return id; };
  X.negocio = async (o = {}) => { const id = `fgn-${crypto.randomBytes(4).toString('hex')}`;
    await db.query(`insert into businesses (id, city_id, category_id, name, status, modules_on) values ($1, 'hzl', 'NEG-FOOD', $2, 'active', '{menu,pedidos}')`, [id, o.nombre ?? `Fogón ${id}`]);
    await db.query(`insert into business_stats_cache (business_id, plan) values ($1, $2) on conflict (business_id) do update set plan = excluded.plan`, [id, o.plan ?? 'pro']);
    await db.query(`insert into delivery_settings (business_id, pickup, pay_card, auto_accept) values ($1, true, true, false) on conflict (business_id) do update set pay_card = true`, [id]); await db.query(`update delivery_settings set ask_tip = true where business_id = $1`, [id]);
    await db.query(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [id, `acct_sim_${id}`]);
    const du = await X.persona('Duena'); await db.query(`insert into business_members (business_id, user_id, kind, status, display_name) values ($1, $2, 'owner', 'active', 'Dueña')`, [id, du]);
    X.panel = { yo: { id: du }, negocio: { id, city_id: 'hzl' }, partes: ['ord', 'cat', 'din', 'staff'], esDueno: true };
    return { id, du }; };
  // Una venta abierta: un día dentro de 3, de 11 a 2 cada 30 min. productos: { nombre: { hay, cents, grupo, usa, piezas, sabores, suelto, tax } }
  X.venta = async (biz, productos, o = {}) => {
    const v = (await q1(`insert into fogones (business_id, city_id, titulo, abre_at, cierra_at, reloj_min, tope_persona, recoge, lleva, created_by) values ($1, 'hzl', '{"es":"Venta","en":"Sale"}', now() + make_interval(secs => $2), now() + make_interval(secs => $3), $4, $5, true, $6, (select user_id from business_members where business_id = $1 and kind = 'owner')) returning id::text`, [biz, o.abre ?? -60, o.cierra ?? 86400, o.reloj ?? 5, o.tope ?? null, !!o.lleva])).id;
    const d = (await q1(`insert into fogon_dias (fogon_id, fecha, desde_min, hasta_min, cada_min, cap_hora, antes_min, city_id) values ($1::bigint, coalesce($4::date, (now() at time zone 'America/New_York')::date + $5::int), $6, $7, 30, $2, $3, 'hzl') returning id::text`, [v, o.capHora ?? null, o.antes ?? 0, o.fecha ?? null, o.dias ?? 3, o.desde ?? 660, o.hasta ?? 840])).id;
    await db.query(`select fogon_poner_horas($1::bigint)`, [d]);
    const g = {}; for (const [n, hay] of Object.entries(o.grupos ?? {})) g[n] = (await q1(`insert into fogon_grupos (fogon_id, nombre, hay, city_id) values ($1::bigint, $2::jsonb, $3, 'hzl') returning id::text`, [v, JSON.stringify({ es: n, en: n }), hay])).id;
    const p = {}; for (const [n, x] of Object.entries(productos)) p[n] = (await q1(`insert into fogon_productos (fogon_id, grupo_id, grupo_usa, nombre, precio_cents, opciones, tax_pct, piezas, sabores, suelto, hay, sort, city_id) values ($1::bigint, $2::bigint, $3, $4::jsonb, $5, $6::jsonb, $7, $8, $9::bigint[], $10, $11, $12, 'hzl') returning id::text`,
      [v, x.grupo ? g[x.grupo] : null, x.usa ?? 1, JSON.stringify({ es: n, en: n }), x.cents ?? 1000, JSON.stringify(x.opciones ?? []), x.tax ?? 6, x.piezas ?? null, (x.sabores ?? []).map((s) => p[s]), x.suelto ?? true, x.hay ?? 10, Object.keys(p).length])).id;
    await db.query(`update fogones set estado = 'programada', publicada_at = now() where id = $1::bigint`, [v]);
    return { v, d, g, p, h: (await db.query(`select id::text from fogon_horas where dia_id = $1::bigint order by inicio`, [d])).rows.map((r) => r.id) }; };
  X.cuentas = async (v) => ({ p: Object.fromEntries((await db.query(`select nombre->>'es' as n, apartado as a, vendido as v from fogon_productos where fogon_id = $1::bigint`, [v])).rows.map((r) => [r.n, `${r.a}/${r.v}`])), h: (await q1(`select sum(apartado)::int as a, sum(vendido)::int as v from fogon_horas where fogon_id = $1::bigint`, [v])) });
  // Pagar como la pantalla: mira la cuenta y paga eso.
  X.pagar = async (F, u, ap, o = {}) => { const c = await F.carritoFogon(u, ap, o); if (!c.ok) return c; const K = c.cuenta;
    return F.pagarFogon(u, { apartado: ap, pm: o.pm ?? 'pm_sim_visa_4242', regla: K.regla, visto: { envio: K.envio, propina: K.propina, total: K.total }, ...o }, 'pruebas'); };
  X.op = (n) => q1(`select o.*, o.id::text as id, p.status as pst, p.transfer_group as grupo, p.fee_cents as fee, p.service_cents as serv, p.amount_cents as cobrado, p.refunded_cents as devuelto, p.stripe_payment_intent as pi, e.clase from operations o left join operation_encargos e on e.operation_id = o.id left join payments p on p.operation_id = o.id where o.number = $1`, [n]);
  X.correr = async (f) => { const antes = await q1(`select enabled, scope, cities from feature_flags where key = $1`, [FL]); const flag = (x) => db.query(`update feature_flags set enabled = $2, scope = $3, cities = $4 where key = $1`, [FL, x.enabled, x.scope, x.cities]); X.flag = flag;
    try { await flag({ enabled: true, scope: 'all', cities: [] }); await f(X); } catch (e) { X.fallas++; console.log('  ✗ se cayó:', e); } finally { await flag(antes); await db.end(); await DA.db().end(); }
    console.log(X.fallas ? `✗ ${X.fallas} de ${X.checks} comprobaciones` : `✓ ${X.checks} comprobaciones`); process.exit(X.fallas ? 1 : 0); };
  return X;
};
