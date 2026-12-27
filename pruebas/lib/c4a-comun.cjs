// C-4a (K1, Cocina viva) · Lo común de c4a-minutos, c4a-rechazo, c4a-cerrar, c4a-grande y c4a-cola: las acciones REALES del panel con sesiones reales
// (pruebas/lib/panel-acciones.cjs) y TODAS las conexiones de la app con el rol real `tolatino_app` (PGOPTIONS: role al conectar). Lo que prepara la prueba va por
// su propia conexión (q, q1). Negocios, personas y pedidos propios: corre dos veces seguidas y en una base recién sembrada.
const ENT = require('./entorno.cjs');
const { panelAcciones } = require('./panel-acciones.cjs');
const { cargarApp } = require('./ts-servidor.cjs');
const crypto = require('crypto');
const { Pool } = require(require.resolve('pg', { paths: [require('path').join(ENT.RAIZ, 'apps', 'web')] }));
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }

module.exports = async function c4a(nombre) {
  process.env.PGOPTIONS = '-c role=tolatino_app'; const P = panelAcciones();
  const rol = (await P.q1('select current_user as u')).u, adm = new Pool({ connectionString: ENT.DBURL, max: 4, options: '-c timezone=UTC' });
  const q = async (s, v = []) => (await adm.query(s, v)).rows, q1 = async (s, v = []) => (await q(s, v))[0];
  let checks = 0, fallas = 0; const ok = (c, m, x) => { checks++; if (!c) fallas++; console.log(`  ${c ? '✓' : '✗'} ${m}${c || x === undefined ? '' : ` · ${JSON.stringify(x)}`}`); };
  ok(rol === 'tolatino_app', 'la app corre con su rol real (tolatino_app)', rol);
  const RUN = crypto.randomBytes(4).toString('hex'), negocios = [];
  const stubs = { 'apps/web/lib/db.ts': P.D, 'next/headers': { cookies: async () => ({ get: () => undefined }), headers: async () => new Map() }, 'apps/web/lib/app-nativa-comun.ts': { leerRotulo: () => null }, 'apps/web/lib/sms.ts': { enviarSms: async () => null } };
  const L = (f) => cargarApp(`apps/web/lib/${f}.ts`, stubs);
  const persona = async (n) => (await q1(`insert into users (phone, first_name, last_name, home_city_id) values ($1, $2, 'C4a', 'hzl') returning id::text`, [await require('./telefono-libre.cjs').telNuevo(q1), n])).id;
  const negocio = async (cat, dueno, o = {}) => {
    const id = `c4a-${cat === 'NEG-MERC' ? 'm' : 'f'}${negocios.length}-${RUN}`; negocios.push(id);
    await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, phone, address) values ($1, $2, $3, $4, 'active', '{menu,pedidos}', '+15705550142', '12 N Wyoming St, Hazleton PA 18201')`, [id, o.ciudad ?? 'hzl', cat, `${nombre} ${RUN}`]);
    await q(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [id]);
    for (let d = 0; d < 7; d++) await q(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, true, '[["00:00","00:00"]]')`, [id, d]);
    await q(`insert into delivery_settings (business_id, pickup, delivery, pay_cash_pickup, auto_accept) values ($1, true, false, true, $2) on conflict (business_id) do update set pickup = true, auto_accept = $2`, [id, !!o.auto]);
    await q(`insert into menu_settings (business_id) values ($1) on conflict do nothing`, [id]);
    await q(`insert into business_members (business_id, user_id, kind, status, display_name) values ($1, $2, 'owner', 'active', 'Dueña')`, [id, dueno]);
    return id;
  };
  let NUM = Number(String(Date.now()).slice(-7));
  /* o.merc, o.st, o.stage, o.det, o.envio, o.eta, o.prog (minutos desde ahora), o.listo (minutos), o.hace (minutos que lleva esperando), o.vence. */
  const pedido = async (b, u, o = {}) => {
    const num = `${o.merc ? 'M-' : ''}6${String(++NUM).padStart(8, '0')}`, st = o.st ?? 'confirmed';
    const id = (await q1(`insert into operations (number, kind, city_id, business_id, user_id, status, status_detail, stage, mode, scheduled_at, ready_at, sent_at, respond_by, details, subtotal_cents, total_cents, pay_mode, client_key, is_test, confirmed_at)
      values ($1, $2, (select city_id from businesses where id = $3), $3, $4, $5, $6, $7, $8, now() + make_interval(mins => $9::int), now() + make_interval(mins => $10::int), now() - make_interval(mins => $11::int), now() + make_interval(mins => $12::int), $13::jsonb, 2500, 2500, 'local', gen_random_uuid(), true, case when $5 <> 'pending' then now() end) returning id::text`,
      [num, o.merc ? 'market_order' : 'order', b, u, st, o.merc ? o.det ?? 'preparando' : null, o.stage ?? (st === 'pending' ? 'sent' : 'preparing'), o.envio ? 'delivery' : 'pickup', o.prog ?? null, o.listo ?? 20, o.hace ?? 1, o.vence ?? 9,
        JSON.stringify({ est_cents: 2500, ...(o.envio ? { to: { label: 'Casa', street: '450 Alter St', zip: '18201', mi: 1.2 } } : {}), ...(o.eta ? { eta: o.eta } : {}), ...(o.det2 ?? {}) })])).id;
    await q(`insert into operation_lines (operation_id, name, qty, unit_price_cents, line_total_cents, tax_pct, options) values ($1::bigint, '{"es":"Arroz","en":"Rice"}', 1, 2500, 2500, 0, '[]')`, [id]);
    return { id, num };
  };
  const op = (id) => q1(`select status, stage, status_detail as det, extra_min as extra, promised_at as prom, ready_at as listo, scheduled_at as prog, details, cancel_reason as motivo, cancelled_by as por from operations where id = $1::bigint`, [id]);
  const avisos = (num, tpl) => q(`select tpl, user_id::text as u, title, body, href from notifications where ref_id = $1 and tpl = $2 order by id`, [num, tpl]);
  const fin = async () => {
    await q(`update operations set status = 'cancelled' where business_id = any($1::text[]) and status in ('pending', 'confirmed')`, [negocios]).catch(() => undefined);
    await q(`update businesses set status = 'suspended', modules_on = '{}' where id = any($1::text[])`, [negocios]).catch(() => undefined);
    await P.cerrarSesiones().catch(() => undefined); await adm.end().catch(() => undefined);
    console.log(`${checks - fallas} bien · ${fallas} mal`); process.exit(fallas ? 1 : 0);
  };
  const correr = async (f) => { try { await f(); } catch (e) { ok(false, String(e.stack || e).slice(0, 900)); } await fin(); };
  return { P, L, q, q1, ok, persona, negocio, pedido, op, avisos, correr, RUN, PED: P.accion('app/panel/acciones-pedidos'), MERC: P.accion('app/panel/acciones-mercado'), adm };
};
