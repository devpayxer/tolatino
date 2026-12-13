// 9al-5 · Lo común de las pruebas de LA decisión de venta de alcohol (pruebas/e2e/alc9al5edad.cjs, alc9al5horas.cjs, alc9al5direccion.cjs), contra la base de
// pruebas, sin servidor. Dos capas:
//  - Lo PROPIO de la corrida, confirmado (con un id de esta corrida; no toca la semilla): un mercado copiado de bodega-don-pepe con su dueña, su licencia de
//    licor verificada por el equipo como la app (lib/alcohol-licencia.ts), sus artículos (cerveza, vino, licor, tabaco y uno sin edad), su repartidor fijo
//    y las personas con sus direcciones.
//  - Lo GLOBAL (las banderas alcohol.venta y alcohol.entrega, una versión de la regla de PA con horas a la medida, una zona sin entrega, el candado), SIEMPRE
//    dentro de una transacción que se deshace al final (mundo()): ninguna otra prueba lo ve y nada queda. La decisión (lib/alcohol-venta.ts › decidirAlcohol)
//    corre con esa misma conexión.
const ENT = require('./entorno.cjs');
const { cargar } = require('./ts-servidor.cjs');
const { telLibre } = require('./negocio-nuevo.cjs');
const crypto = require('crypto');

// cuenta: { ok(c, m, det), resumen() → { checks, fallas } } de la prueba (cada prueba escribe sus propias comprobaciones).
function base(nombre, cuenta) {
  if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
  const t0 = Date.now();
  const ok = cuenta.ok;
  const RUN = crypto.randomBytes(4).toString('hex');
  const D = cargar('apps/web/lib/db.ts');
  const db = D.db();
  const q = async (s, v = []) => (await db.query(s, v)).rows;
  const q1 = async (s, v = []) => (await q(s, v))[0];
  const comun = cargar('apps/web/lib/alcohol-comun.ts');
  const ACC = cargar('apps/web/lib/acceso-db.ts', { './db': D });
  const LIC = cargar('apps/web/lib/alcohol-licencia.ts', { './db': D, './alcohol-comun': comun, './acceso-db': ACC });
  const ED = cargar('apps/web/lib/alcohol-edad.ts', { './acceso-db': ACC });
  const AV = cargar('apps/web/lib/alcohol-venta.ts', { './db': D, './alcohol-comun': comun, './alcohol-edad': ED });
  const enTx = async (f) => { const c = await db.connect(); try { await c.query('begin'); const r = await f(c); await c.query('commit'); return r; } catch (e) { await c.query('rollback').catch(() => {}); throw e; } finally { c.release(); } };
  // La pista (hint) de lo que la base rechaza dentro de un punto de guardado: la transacción del mundo sigue viva.
  const pista = async (c, f) => {
    await c.query('savepoint p');
    try { await f(); await c.query('release savepoint p'); return null; }
    catch (e) { await c.query('rollback to savepoint p'); return e.hint || e.code || String(e.message).slice(0, 80); }
  };
  // Como la app (tolatino_app, sin ser dueña de la base), dentro del mundo: la base exige de verdad. Después vuelve a ser la dueña.
  // Si falla, el punto de guardado de pista() deshace también el cambio de rol (vuelve con el rollback to savepoint).
  const comoApp = async (c, f) => { await c.query('set session authorization tolatino_app'); const r = await f(); await c.query('reset session authorization'); return r; };
  const persona = async (nombre) => (await q1(`insert into users (phone, first_name, last_name, home_city_id, lang, is_test) values ($1, $2, 'Alc9al5', 'hzl', 'es', true) returning id::text`, ['+1' + telLibre(), nombre])).id;
  const hace = (anios) => { const d = new Date(); return `${d.getUTCFullYear() - anios}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(Math.min(d.getUTCDate(), 28)).padStart(2, '0')}`; };

  // ── Lo propio de la corrida (confirmado) ──
  // o.comida: un restaurante (copia de sabor-dominicano, con una sección del menú y sus platos) en vez del mercado.
  async function negocio(o = {}) {
    const ADMIN = (await q1(`select u.id::text from users u join staff_members s on s.user_id = u.id and s.status = 'active' where u.phone = '+15705550199'`))?.id;
    if (!ADMIN) throw new Error('la semilla no trae al admin (+15705550199)');
    const id = `alc5${o.comida ? 'f' : ''}-${RUN}`;
    await q(`insert into businesses (id, city_id, category_id, subcategory_ids, name, status, origin, address, geo, phone, founded_year, about, filter_values, category_attrs, service_radius_mi, works_from_home, is_demo, modules_on)
             select $1, city_id, category_id, subcategory_ids, $2, 'active', 'self', address, geo, null, founded_year, about, filter_values, category_attrs, service_radius_mi, works_from_home, false, modules_on
               from businesses where id = $3`, [id, `Alcohol ${RUN}`, o.comida ? 'sabor-dominicano' : 'bodega-don-pepe']);
    await q(`insert into business_stats_cache (business_id) values ($1) on conflict do nothing`, [id]);
    const DUENA = await persona('Duena');
    await q(`insert into business_members (business_id, kind, display_name, user_id, status) values ($1, 'owner', 'Dueña', $2::uuid, 'active')`, [id, DUENA]);
    const vence = (await q1(`select (fecha_en_ciudad('hzl', now()) + 365)::text as d`)).d;
    const env = await enTx((c) => LIC.enviarLicenciaAlcohol(c, { negocio: id, usuario: DUENA, tipo: 'R', numero: `R-${RUN}${o.comida ? 'F' : ''}`, vence }));
    if (!env.ok) throw new Error(`no se envió la licencia: ${JSON.stringify(env)}`);
    const ver = await enTx(async (c) => { await c.query('set local session authorization tolatino_app'); return LIC.verificarLicenciaAlcohol(c, { licencia: env.licencia, staff: ADMIN, tipo: 'R', vence, permisos: { vino: true, rtd: false, domingo: true, transportista: false } }); });
    if (!ver.ok) throw new Error(`no se verificó la licencia: ${JSON.stringify(ver)}`);
    const sec = o.comida ? (await q1(`insert into item_sections (business_id, module, name) values ($1, 'menu', '{"es":"Bebidas","en":"Drinks"}'::jsonb) returning id::text`, [id])).id : null;
    const item = async (nombre, x) => (await q1(`insert into items (business_id, module, section_id, channels, name, price_cents, tax_pct, shop_kind, unit, sell, status, restricted, age_min, alcohol_class, alcohol_ml, in_store_only)
        values ($1, $9, $10::bigint, '{dlv,pick}', $2::jsonb, $3, $11, $12, $13, true, 'live', $4, $5, $6, $7, $8) returning id::text`,
      [id, JSON.stringify({ es: nombre, en: nombre }), x.cents ?? 999, x.restricted ?? null, x.edad ?? 0, x.clase ?? null, x.ml ?? null, x.tienda ?? false, o.comida ? 'menu' : 'shop', sec,
        x.tax ?? 6, o.comida ? null : x.peso ? 'peso' : 'unid', x.peso ? 'lb' : 'u'])).id;
    const I = {
      cerveza: await item('Cerveza 12 oz', { restricted: 'alcohol', edad: 21, clase: 'cerveza', ml: 355 }),
      vino: await item('Vino 750 ml', { restricted: 'alcohol', edad: 21, clase: 'vino', ml: 750 }),
      licor: await item('Ron 750 ml', { restricted: 'alcohol', edad: 21, clase: 'licor', ml: 750 }),
      tabaco: await item('Cigarros', { restricted: 'tabaco', edad: 21, tienda: true }),
      pan: await item('Pan', {}),
      ...(o.comida ? { postre: await item('Flan', { cents: 450 }) } : { leche: await item('Leche', { cents: 399 }), carne: await item('Carne', { cents: 500, peso: true }) }),
    };
    const REP = await persona('Repartidor');
    const DRV = (await q1(`insert into delivery_drivers (business_id, display_name, user_id, status) values ($1, 'Repartidor', $2::uuid, 'active') returning id::text`, [id, REP])).id;
    // 9al-6: el repartidor del negocio solo lleva alcohol con su certificado RAMP vigente y aprobado.
    const cert = (await q1(`insert into driver_alcohol_certs (user_id, driver_id, business_id, city_id, object_key, expires_on, created_by)
        values ($1::uuid, $2::bigint, $3, 'hzl', 'privado/ramp/' || gen_random_uuid() || '.jpg', current_date + 365, $1::uuid) returning id::text`, [REP, DRV, id])).id;
    await q(`update driver_alcohol_certs set status = 'approved', reviewed_by = $2::uuid, reviewed_at = now() where id = $1::bigint`, [cert, ADMIN]);
    return { ADMIN, B: id, DUENA, LIC: env.licencia, I, REP };
  }
  // Una dirección de esa persona (en hzl, con número: buena para entregar), con su zip.
  // estado: el que la persona guardó (PA por defecto; otro o null para los casos de fuera de PA y sin estado).
  const direccion = async (u, zip, calidad = 'numero', estado = 'PA') => (await q1(`insert into user_addresses (user_id, label, street, zip, city_id, geo, geo_quality, state)
      values ($1::uuid, 'casa', '10 N Wyoming St', $2, 'hzl', st_setsrid(st_makepoint(-75.9746, 40.9584), 4326)::geography, $3, $4) returning id::text`, [u, zip, calidad, estado])).id;

  // ── Lo global, siempre deshecho ──
  // o: { venta, entrega, horas (jsonb del día 1..7), domingo, exige_ramp, entrega_clases, solo_tarjeta, un_pedido_activo, cerveza } · negocio: { vende, pickup, entrega }
  async function mundo(N, o, f) {
    const c = await db.connect();
    try {
      await c.query('begin');
      await c.query(`update feature_flags set enabled = $2, scope = 'city', cities = '{hzl}' where key = $1`, ['alcohol.venta', o.venta !== false]);
      await c.query(`update feature_flags set enabled = $2, scope = 'city', cities = '{hzl}' where key = $1`, ['alcohol.entrega', o.entrega !== false]);
      const todo = JSON.stringify(Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((d) => [String(d), [0, 1440]])));
      await c.query(`insert into alcohol_rules (state, type_key, hours, hours_domingo, cerveza_ml_max, vino_ml_max, rtd_ml_max, licor_ml_max, entrega_clases,
                                                exige_transportista, exige_ramp, solo_tarjeta, un_pedido_activo, fabrica, created_by, reason)
                     values ('PA', 'R', $1::jsonb, null, $2, 3000, 0, 0, $3, false, $4, $5, $6, false, $7::uuid, 'Prueba 9al-5 (se deshace)')`,
        [o.horas ? JSON.stringify(o.horas) : todo, o.cerveza ?? 5678, o.entrega_clases ?? ['cerveza', 'vino'], o.exige_ramp ?? false, o.solo_tarjeta ?? true, o.un_pedido_activo ?? true, N.ADMIN]);
      const n = o.negocio ?? {};
      await comoApp(c, () => c.query(`insert into business_alcohol_rules (business_id, city_id, vende, pickup, entrega_equipo, actor, created_by, reason) values ($1, 'hzl', $2, $3, $4, 'negocio', $5::uuid, 'Prueba 9al-5')`,
        [N.B, n.vende ?? true, n.pickup ?? true, n.entrega ?? true, N.DUENA]));
      return await f(c);
    } finally { await c.query('rollback').catch(() => undefined); c.release(); }
  }
  // LA decisión (lib/alcohol-venta.ts › decidirAlcohol) con la conexión del mundo.
  const decidir = (c, N, x) => AV.decidirAlcohol(c, { negocio: N.B, userId: x.u, lineas: x.lineas, modo: x.modo ?? 'pickup', pago: x.pago ?? 'tarjeta', direccion: x.dir ?? null, cuando: x.cuando ?? null });
  const motivo = (d) => (d.ok ? (d.alcohol ? 'ok' : 'sin_alcohol') : d.motivo);
  // Una operación como la app (con su alcohol en el INSERT, como lib/pedir.ts › crearPedido).
  let NUM = Number(String(Date.now()).slice(-6)) * 10 + 5;
  const operacion = (c, N, u, x = {}) => c.query(`insert into operations (alcohol, alcohol_license_id, alcohol_rule_id, alcohol_ml, number, kind, city_id, business_id, user_id, status, mode, pay_mode, client_key, subtotal_cents, total_cents, is_test)
      values ($1, $2::bigint, $3::bigint, $4::jsonb, $5, $6, 'hzl', $7, $8::uuid, $9, 'pickup', 'app', gen_random_uuid(), 1000, 1000, true) returning id::text`,
    [x.alcohol ?? true, x.lic ?? null, x.regla ?? null, x.ml ? JSON.stringify(x.ml) : null, `A5-${RUN}-${++NUM}`, x.kind ?? 'market_order', N.B, u, x.status ?? 'pending']).then((r) => r.rows[0].id);
  const linea = (c, op, item, qty = 1) => c.query(`insert into operation_lines (operation_id, item_id, name, qty, unit_price_cents, line_total_cents) values ($1::bigint, $2::bigint, '{"es":"x","en":"x"}'::jsonb, $3, 999, $3 * 999)`, [op, item, qty]);
  const fin = async () => {
    await D.db().end?.().catch?.(() => undefined);
    const { checks, fallas } = cuenta.resumen();
    console.log(`\n${nombre}: ${checks - fallas}/${checks} en ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    process.exit(fallas || !checks ? 1 : 0);
  };
  return { ok, RUN, db, q, q1, ED, AV, comun, pista, comoApp, persona, hace, negocio, direccion, mundo, decidir, motivo, operacion, linea, enTx, fin };
}
module.exports = { base };
