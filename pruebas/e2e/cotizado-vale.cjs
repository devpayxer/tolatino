// 24 dic (Seguridad · S-107) · Lo cotizado es lo que vale la cita, por las funciones REALES del servidor y hasta el dinero en la base (operations, operation_lines, payments):
//   1. Un precio contestado es el total (más los extras): cliente, panel, Super Admin, Soporte y El Compa dicen lo mismo, y eso se cobra. Traslado, flota, pre-estimado con fotos y «hasta 3».
//   2. Un rango, o un servicio «Desde» o que «Se cotiza» sin cotización, no es un total: todos ven el rango y no se pasa a «Listo» sin un estimado contestado.
//   3. El depósito se cuenta con lo cotizado y nunca pasa de eso; una pantalla con otro precio no reserva.
//   4. «Hay que verlo» en Hogar: lo que dice la fila es lo que se reserva.   5. Con las cotizaciones en pausa, lo que «Se cotiza» no se reserva.
//   6. Las citas de antes no suben de precio solas (migración 0760).
//   7. Después de reservar: «Algo más» se suma a un solo precio; el estimado cierra uno abierto; las opciones con precio cuentan; y hasta que contesta el cliente, nadie ve otro total.
// Todo en UNA transacción que se deshace. Uso: node pruebas/e2e/cotizado-vale.cjs
const ENT = require('../lib/entorno.cjs');
const path = require('path'), fs = require('fs'), { randomUUID, randomBytes } = require('crypto');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { Client } = require(path.join(ENT.RAIZ, 'apps/web/node_modules/pg'));
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
process.env.TOLATINO_ENTORNO = process.env.TOLATINO_ENTORNO || 'pruebas';
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d).slice(0, 700)}`); } };
const RUN = randomBytes(4).toString('hex'), J = JSON.stringify;
const LAT = 41.9, LNG = -76.9, MI = 0.01449; // un punto lejos de la semilla

(async () => {
  const C = new Client({ connectionString: ENT.DBURL }); await C.connect();
  let n = 0, cola = Promise.resolve();
  // Una consulta a la vez, cada una con su punto de guardado; begin, commit y rollback del servidor son puntos de guardado (como hogar-promesas).
  const q = (t, p) => { const r = cola.then(async () => { const s = `l_${++n}`; await C.query(`savepoint ${s}`); try { const x = await C.query(t, p); await C.query(`release savepoint ${s}`); return x; } catch (e) { await C.query(`rollback to savepoint ${s}`); throw e; } }); cola = r.catch(() => undefined); return r; };
  const v1 = async (t, p) => (await q(t, p)).rows[0];
  // Dos lecturas a la vez cruzan sus puntos de guardado en esta única conexión: el que ya soltó el otro no es un error.
  const suelto = (t) => { const r = cola.then(async () => { const g = `g_${++n}`; await C.query(`savepoint ${g}`); try { return await C.query(t); } catch (e) { await C.query(`rollback to savepoint ${g}`); if (e.code !== '3B001') throw e; return { rows: [] }; } }); cola = r.catch(() => undefined); return r; };
  const conexion = () => { let s = null; return { release() {}, query: async (t, p) => { const w = typeof t === 'string' ? t.trim().toLowerCase() : '';
    if (w === 'begin') { s = `tx_${++n}`; await cola; return C.query(`savepoint ${s}`); }
    if (w === 'commit') { const x = s; s = null; return suelto(`release savepoint ${x}`); }
    if (w === 'rollback') return s ? suelto(`rollback to savepoint ${s}`) : { rows: [] };
    if (/^(savepoint|release savepoint|rollback to savepoint) /.test(w)) { await cola; return C.query(t); }
    return q(t, p); } }; };
  const tx = async (f) => { const c = conexion(); await c.query('begin'); try { const r = await f(c); await c.query('commit'); return r; } catch (e) { await c.query('rollback'); throw e; } };
  const D = { db: () => ({ query: q, connect: async () => conexion() }), tx, txAuditada: async (al, f) => tx(async (c) => { const r = await f(c); if (r?.ok && al) await al(c, r); return r; }) };
  const avisados = [], avisos = { __esModule: true, avisar: async (u, tpl, v) => { avisados.push({ u, tpl, v }); return true; }, avisarNegocio: async (b, tpl, v) => { avisados.push({ b, tpl, v }); return true; } };
  const base = { 'apps/web/lib/db.ts': D, 'apps/web/lib/avisos.ts': avisos }, L = (f) => cargarApp(`apps/web/lib/${f}.ts`, base);
  try {
    await C.query('begin');
    const S = L('solicitudes'), V = L('visitas'), CI = L('citas'), CP = L('citas-panel'), FL = L('citas-flujo'), ES = L('estimados'), TX = L('admin-tx'), CV = L('compa/contexto-vecino'), SP = L('soporte'), OP = L('oficios-publico'), SC = L('solicitudes-comun');
    const { telNuevo: tel } = require('../lib/telefono-libre.cjs');
    const persona = async (nom) => (await v1(`insert into users (phone, first_name, last_name, home_city_id, phone_verified_at, is_test) values ($1, $2, 'Prueba', 'hzl', now(), true) returning id::text`, [await tel(v1), nom])).id;
    const DU = await persona('Dora');
    const nuevo = async () => { const u = await persona('Clara'), a = (await v1(`insert into user_addresses (user_id, street, zip, city_id, geo, geo_quality) values ($1, '100 W Broad St', '18201', 'hzl', st_setsrid(st_point($2::float8, $3::float8), 4326)::geography, 'numero') returning id`, [u, LNG, LAT])).id;
      const h = (await v1(`insert into user_homes (user_id, address_id, tenure, is_default) values ($1, $2, 'dueno', true) returning id::text`, [u, a])).id;
      await q(`insert into user_vehicles (user_id, year, make, model, size, is_default) values ($1::uuid, 2016, 'honda', 'Civic', 'c', true)`, [u]);
      await q(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, simulated) values ($1, $2, 'visa', '4242', '12/30', true, true)`, [u, `pm_sim_visa_4242_${u.slice(0, 8)}`]);
      return { u, casa: h, pm: `pm_sim_visa_4242_${u.slice(0, 8)}` }; };
    const negocio = async (nom, cat, pol = {}, cuenta = true) => { const b = `cov-${RUN}-${++n}`, auto = cat === 'NEG-AUTO';
      await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, subcategory_ids, phone, service_radius_mi, geo) values ($1, 'hzl', $2, $3, 'active', '{svc,citas}', $4::text[], '+15705550999', 20, st_setsrid(st_point($5::float8, $6::float8), 4326)::geography)`, [b, cat, `${nom} ${RUN}`, [auto ? 'NEG-AUTO-01' : 'NEG-HOGAR-03'], LNG, LAT + MI]);
      for (const p of ['Dora', 'Luis', 'Rosa']) await q(`insert into business_members (business_id, user_id, kind, status, display_name, takes_bookings, show_on_page) values ($1, $2, $3, 'active', $4, true, true)`, [b, p === 'Dora' ? DU : null, p === 'Dora' ? 'owner' : 'staff', p]);
      await q(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [b]);
      await q(`insert into booking_policies (business_id, auto_approve, deposit_cents, deposit_big_over_cents, deposit_big_cents) values ($1, true, $2, $3, $4) on conflict (business_id) do update set auto_approve = true, deposit_cents = $2, deposit_big_over_cents = $3, deposit_big_cents = $4`, [b, pol.dep ?? 0, pol.over ?? null, pol.big ?? null]);
      if (cuenta) await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, 'acct_sim_' || $1, 'enabled', true, true, true)`, [b]);
      for (let d = 0; d < 7; d++) await q(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, true, '[["06:00","22:00"]]') on conflict (business_id, module, weekday) do update set open = true, ranges = excluded.ranges`, [b, d]);
      return b; };
    const servicio = async (b, k, cents, a = {}) => (await v1(`insert into items (business_id, module, name, price_cents, svc_kind, duration_min, svc_attrs, sell, status) values ($1, 'svc', '{"es":"Trabajo de prueba","en":"Test job"}', $2, $3, 60, $4::jsonb, true, 'live') returning id::text`, [b, cents, k, J(a)])).id;
    const XTRA = { x: [{ n: { es: 'Lavado', en: 'Wash' }, p: 1500, m: 15 }] };
    // La solicitud nace como la deja cada pantalla y la contesta la función real del negocio.
    const pide = async (p, b, item, { mode = 'pre', auto = true, flota = false, mas = [] } = {}) => { const num = `${mode === 'pre' ? 'P' : 'Q'}-9${String(++n).padStart(7, '0')}`, tr = mode === 'tr';
      const s = (await v1(`insert into service_requests (number, mode, user_id, city_id, category_id, rubro, home_id, form, respond_by, address_text, address_geom, tow_dest, dest_geom) values ($1, $2, $3, 'hzl', $4, $5, $6::uuid, $7::jsonb, now() + interval '4 hours',
          case when $8::boolean then '100 W Broad St' end, case when $8::boolean then st_setsrid(st_point($9::float8, $10::float8), 4326)::geography end, case when $8::boolean then '200 W Broad St' end, case when $8::boolean then st_setsrid(st_point($9::float8, $10::float8), 4326)::geography end) returning id::text`,
        [num, mode, p.u, auto ? 'NEG-AUTO' : 'NEG-HOGAR', auto ? 'auto' : 'hogar', auto ? null : p.casa, J({ clave: randomUUID(), svc: { es: 'Trabajo de prueba', en: 'Test job' }, k: 'cotiza', nota: 'Lo que hace falta', origen: item, ...(flota ? { flota: { n: 3, tipos: ['van'], cada: 'mes' } } : {}) }), tr, LNG, LAT])).id;
      for (const [x, it] of [[b, item], ...mas]) await q(`insert into request_targets (request_id, business_id, item_id) values ($1::bigint, $2, $3::bigint)`, [s, x, it]);
      return num; };
    const contesta = (b, num, lo, hi, mas = {}) => S.responderSolicitud(b, num, DU, { que: 'rng', lo, hi, inc: [], chg: [], nota: '', ...mas });
    const cotiza2 = async (p, b, item, casa) => { const num = await pide({ ...p, casa }, b, item, { auto: false }); await contesta(b, num, 24500, 24500); return num; };
    let dia = 0;
    const manda = async (p, b, svc, visto, mas = {}) => { let r; dia = (dia % 10) + 1; for (let i = dia; i < dia + 3; i++) for (let m = 480; m < 1200; m += 120) { r = await V.enviarVisita(p.u, b, { svc, opts: {}, adds: [], z: null, w: 'deja', visto: visto && { u: null, o: [], hasta: null, ...visto }, pm: p.pm, i, m, acceso: 'casa', lugar: null, ...mas, clave: randomUUID() }, 'pruebas'); if (r.ok || !r.hora) return r; } return r; };
    const equipo = { id: DU, cities: [], ciudadesRol: [], role: 'super', puede: () => true, colas: [] };
    // Lo que dice cada uno de la misma cita: [total, ¿desde?, hasta]. Y lo que quedó en la base.
    const todos = async (p, b, num) => {
      const o = await v1(`select id::text, status, status_detail as paso, total_cents as total, subtotal_cents as sub, coalesce(deposit_cents, 0)::int as dep, details as det, (select sum(line_total_cents)::int from operation_lines where operation_id = operations.id) as lineas,
          (select coalesce(sum(amount_cents - refunded_cents), 0)::int from payments where operation_id = operations.id and status in ('held', 'captured', 'partially_refunded', 'refunded')) as pagos from operations where number = $1`, [num]);
      const cli = await CI.citaVista(p.u, num), pan = await CP.citaPanel(b, num, DU), adm = (await TX.listaTx(equipo, { tab: 'all', st: [], q: num, pag: 1 })).filas.find((x) => x.num === num), cv = await CV.contextoVecino(p.u, 'es'), sop = (await SP.datosSoporte({ userId: p.u })).ops?.find((x) => x.num === num);
      const t = (x) => [x?.total, x?.desde === true, x?.hasta ?? null];
      return { o, cli: t(cli), cot: cli.cotizado, est: cli.est?.dinero, pan: t(pan), adm: t(adm), compa: J(cv).match(new RegExp(`"numero":"${num}"[^}]*?"total":"([^"]*)"`))?.[1], sop: sop && [sop.s, sop.desde === true], vista: cli }; };
    const iguales = (x, total, hasta = null, desde = hasta !== null) => { const e = J([total, desde, hasta]); return x.o.total === total && x.o.sub === total && x.o.lineas === total && [x.cli, x.pan, x.adm].every((y) => J(y) === e); };
    const llega = (num) => q(`update operations set status_detail = 'in', scheduled_at = now() - interval '30 minutes' where number = $1`, [num]);
    const cobrado = (num) => v1(`select total_cents as total, cita_en_persona(id) as persona, (select coalesce(sum(amount_cents - refunded_cents), 0)::int from payments where operation_id = operations.id and status in ('captured', 'partially_refunded', 'refunded')) as app, status as st, details->>'desde' as desde from operations where number = $1`, [num]);
    const termina = async (b, num) => { const l = await FL.citaPaso(b, num, 'listo', DU); if (!l.ok) return l; await q(`update payments set status = 'captured', captured_at = now() where operation_id = (select id from operations where number = $1) and status = 'held' and kind = 'deposit'`, [num]); return FL.citaPaso(b, num, 'entregado', DU, undefined, 0, { pago: 'cash' }); };
    const linea = (t, cents) => [{ t, why: 'Hace falta', urg: 'soon', horas: 0, piezas: [{ n: 'Pieza', cents }] }];
    const libreta = async (num) => (await q(`select kind, status, amount_cents as c from payments where operation_id = (select id from operations where number = $1) order by id`, [num])).rows;

    console.log('1 · Un precio es el total: por debajo y por encima del de lista');
    const T = await negocio('Taller', 'NEG-AUTO'), sC = await servicio(T, 'cotiza', 45000, { rng: [45000, 90000], ...XTRA }), sD = await servicio(T, 'desde', 45000, XTRA);
    for (const [que, svc, opc, precio] of [['traslado', sC, { mode: 'tr' }, 20000], ['traslado', sC, { mode: 'tr' }, 90000], ['flota', sC, { mode: 'pq', flota: true }, 60000], ['pre-estimado con fotos', sD, {}, 12000], ['pre-estimado con fotos', sD, {}, 50000], ['«hasta 3»', sC, { mode: 'pq' }, 33300]]) {
      const p = await nuevo(), num = await pide(p, T, svc, opc), c = await contesta(T, num, precio, precio), r = c.ok ? await manda(p, T, svc, { total: precio, dep: 0 }, { pre: num }) : c; if (!r.ok) { ok(false, `${que} cotizado en $${precio / 100}: se reserva`, r); continue; }
      const x = await todos(p, T, r.numero); ok(iguales(x, precio) && x.cot?.lo === precio && x.cot?.hi === precio && x.compa === `$${precio / 100}` && x.sop?.[0] === `$${precio / 100}` && !x.sop[1], `${que} cotizado en $${precio / 100}: cliente, panel, Super Admin, Soporte y El Compa dicen eso, y así queda guardada`, x);
      await llega(r.numero); const f = await termina(T, r.numero), g = await cobrado(r.numero); ok(f.ok && g.st === 'done' && g.total === precio && g.persona === precio && g.app === 0, `«Terminé» sin estimado: se le paga $${precio / 100}, ni más ni menos`, { f, g });
    }
    { const p = await nuevo(), num = await pide(p, T, sD); await contesta(T, num, 20000, 20000); const r = await manda(p, T, sD, { total: 21500, dep: 0, o: ['Extra|Extra|Lavado|Wash'] }, { pre: num, adds: [0] }), r2 = r.ok ? r : await manda(p, T, sD, { total: 21500, dep: 0, o: undefined }, { pre: num, adds: [0] });
      const x = r2.ok ? await todos(p, T, r2.numero) : null; ok(!!x && iguales(x, 21500), 'con un extra de $15: $215, igual para todos', x ?? r2); }

    console.log('2 · Un rango no es un total');
    for (const [que, svc, opc, lo, hi] of [['flota', sC, { mode: 'pq', flota: true }, 60000, 80000], ['pre-estimado con fotos', sC, {}, 50000, 70000], ['traslado', sC, { mode: 'tr' }, 20000, 30000]]) {
      const p = await nuevo(), num = await pide(p, T, svc, opc); await contesta(T, num, lo, hi); const r = await manda(p, T, svc, { total: lo, hasta: hi, dep: 0 }, { pre: num }); if (!r.ok) { ok(false, `${que} de $${lo / 100} a $${hi / 100}: se reserva`, r); continue; }
      const x = await todos(p, T, r.numero), txt = `$${lo / 100}–$${hi / 100}`; ok(iguales(x, lo, hi) && x.cot?.lo === lo && x.cot?.hi === hi && x.compa === txt && x.sop?.[0] === txt, `${que} de ${txt}: todos ven el rango`, x);
      await llega(r.numero); const f = await termina(T, r.numero), g = await cobrado(r.numero); ok(!f.ok && /estimado/i.test(f.msg.es) && !!f.msg.en && g.st === 'confirmed', '«Lista» sin estimado: no, y dice qué falta', { f, g });
      const e = await ES.mandarEstimado(T, r.numero, DU, linea('Trabajo completo', lo + 5000)), L1 = (await CI.citaVista(p.u, r.numero)).est.estimado?.lineas ?? [], d = await ES.decidirEstimado(p.u, r.numero, L1.map((l) => l.id), p.pm); await FL.citaPaso(T, r.numero, 'listo', DU);
      const h = (await v1(`select status_detail as s from operations where number = $1`, [r.numero])).s, est = await v1(`select sum(line_total_cents)::int as t from estimate_lines where operation_id = (select id from operations where number = $1) and decision = 'ok'`, [r.numero]); const f2 = await FL.citaPaso(T, r.numero, 'entregado', DU, undefined, 0, { pago: 'cash' }), g2 = await cobrado(r.numero);
      ok(e.ok && d.ok && h === 'ready' && f2.ok && g2.total === est.t && g2.app + g2.persona === est.t && g2.desde === 'false', 'con el estimado aprobado, cierra por lo aprobado y ya no dice «Desde»', { e, d, h, f2, g2, est, lib: await libreta(r.numero) });
    }

    console.log('3 · «Desde» y «Se cotiza» sin cotización');
    const sR = await servicio(T, 'cotiza', 250000, { rng: [250000, 450000] }), sE = await servicio(T, 'desde', 16500);
    for (const [que, svc, total, hasta] of [['«Desde $165»', sE, 16500, null], ['«Se cotiza» de $2,500 a $4,500', sR, 250000, 450000]]) {
      const p = await nuevo(), r = await manda(p, T, svc, { total, hasta, dep: 0 }); if (!r.ok) { ok(false, `${que}: se reserva`, r); continue; }
      const x = await todos(p, T, r.numero); ok(iguales(x, total, hasta, true), `${que}: nadie lo ve como un total cerrado`, x);
      await llega(r.numero); const f = await termina(T, r.numero); ok(!f.ok && (await cobrado(r.numero)).st === 'confirmed', 'y no se termina sin un precio aprobado', f);
      const e = await ES.mandarEstimado(T, r.numero, DU, linea('Trabajo completo', 30000)), y = await todos(p, T, r.numero); ok(e.ok && [y.cli, y.pan, y.adm].every((z) => J(z) === J([total, true, hasta])), 'con el estimado mandado y sin contestar, nadie ve todavía un total', y);
    }
    { const f = await servicio(T, 'fijo', 8000), p = await nuevo(), r = await manda(p, T, f, { total: 8000, dep: 0 }), x = await todos(p, T, r.numero); await llega(r.numero); const g = await termina(T, r.numero); ok(iguales(x, 8000) && g.ok && (await cobrado(r.numero)).persona === 8000, 'un precio cerrado sigue como siempre', { x, g }); }

    console.log('4 · El depósito va con lo cotizado');
    const TD = await negocio('Con depósito', 'NEG-AUTO', { dep: 5000, over: 100000, big: 30000 }), sG = await servicio(TD, 'cotiza', 250000, { rng: [250000, 450000] }), sP = await servicio(TD, 'desde', 1000), sF = await servicio(TD, 'cotiza', 40000, { rng: [40000, 60000] });
    for (const [que, svc, lo, hi, dep] of [['cotizado en $30: el depósito de $50 se queda en $30', sF, 3000, 3000, 3000], ['cotizado en $300: el fijo de $50', sG, 30000, 30000, 5000], ['cotizado en $1,500, con lista de $400: el de trabajo grande', sF, 150000, 150000, 30000], ['de $900 a $1,200: el fijo, porque desde $900 no es grande', sG, 90000, 120000, 5000], ['de $20 a $80: nunca más de $20', sP, 2000, 8000, 2000]]) {
      const p = await nuevo(), num = await pide(p, TD, svc); await contesta(TD, num, lo, hi); const mal = await manda(p, TD, svc, { total: lo, hasta: hi > lo ? hi : null, dep: dep - 1 }, { pre: num }), r = await manda(p, TD, svc, { total: lo, hasta: hi > lo ? hi : null, dep }, { pre: num }); if (!r.ok) { ok(false, que, { mal, r }); continue; }
      const x = await todos(p, TD, r.numero); ok(!mal.ok && mal.precio === true && x.o.dep === dep && x.o.pagos === dep && x.cli[0] === lo, que, { mal, dep: x.o.dep, pagos: x.o.pagos });
      if (lo === hi) { await llega(r.numero); const f = await termina(TD, r.numero), g = await cobrado(r.numero); ok(f.ok && g.app + g.persona === lo && g.app === dep, `y al cerrar se paga $${lo / 100} en total, con el depósito descontado`, { f, g, lib: await libreta(r.numero) }); }
    }
    { const p = await nuevo(), num = await pide(p, TD, sG); await contesta(TD, num, 30000, 30000); const r = await manda(p, TD, sG, { total: 30000, dep: 5000 }, { pre: num }); await q(`update operations set scheduled_at = now() + interval '20 minutes' where number = $1`, [r.numero]);
      const v = await CI.citaVista(p.u, r.numero), c = await FL.citaCliente(p.u, r.numero, 'cancelar', undefined, 'user', v.cancelar?.queda ?? 5000), g = await cobrado(r.numero); ok(c.ok && g.st === 'cancelled' && g.app <= 5000 && (await libreta(r.numero)).every((x) => x.kind === 'deposit' && x.c === 5000), 'cancelar tarde: solo el depósito que vio, nada del precio de lista', { c, g, lib: await libreta(r.numero) }); }
    const TS = await negocio('Sin cuenta', 'NEG-AUTO', { dep: 5000 }, false), sS = await servicio(TS, 'cotiza', 45000, { rng: [45000, 90000] });
    { const p = await nuevo(), num = await pide(p, TS, sS); await contesta(TS, num, 20000, 20000); const r = await manda(p, TS, sS, { total: 20000, dep: 0 }, { pre: num }), x = r.ok ? await todos(p, TS, r.numero) : r; ok(r.ok && iguales(x, 20000) && x.o.dep === 0 && x.o.pagos === 0, 'sin cuenta de cobro: mismo precio y sin depósito', x); }

    console.log('5 · Se reserva lo que se vio');
    { const p = await nuevo(), num = await pide(p, T, sC); await contesta(T, num, 20000, 30000); const r = [];
      for (const v of [{ total: 45000, dep: 0 }, { total: 20000, dep: 0 }, { total: 20000, hasta: 25000, dep: 0 }, undefined]) r.push(await manda(p, T, sC, v, { pre: num }));
      ok(r.every((x) => !x.ok && x.precio === true && /\$200/.test(x.msg.es)) && (await S.solicitudVista(p.u, num)).st === 'answered', 'con el precio de lista, sin el tope, con otro tope o sin decirlo, no se reserva y la cotización sigue viva', r);
      await q(`update request_targets set reply = reply || '{"lo":25000}' where request_id = (select id from service_requests where number = $1)`, [num]); const c = await manda(p, T, sC, { total: 20000, hasta: 30000, dep: 0 }, { pre: num }); ok(!c.ok && c.precio === true && /\$250/.test(c.msg.es), 'si lo contestado es otro al mandar, se le enseña antes', c);
      await q(`update service_requests set valid_until = now() - interval '1 minute' where number = $1`, [num]); const v = await manda(p, T, sC, { total: 25000, hasta: 30000, dep: 0 }, { pre: num }); ok(!v.ok, 'y la que venció ya no se reserva', v); }

    console.log('6 · Hogar');
    const H = await negocio('Plomería', 'NEG-HOGAR', { dep: 0 }), hV = await servicio(H, 'visita', 8900), hV2 = await servicio(H, 'visita', 4000), hH = await servicio(H, 'hora', 8500, { mh: 2 }), hA = await servicio(H, 'area', 900, { u: 'pie2', min: 60000, ...XTRA }), hP = await servicio(H, 'pres', 6000);
    { const p = await nuevo(), num = await pide(p, H, hA, { auto: false }); await contesta(H, num, 24500, 24500); const r = await manda(p, H, hA, { total: 24500, dep: 0, u: 'pie2' }, { pre: num, w: null }), x = r.ok ? await todos(p, H, r.numero) : r; ok(r.ok && iguales(x, 24500) && !x.o.det.nose, 'por medida, cotizado en $245: ese es el total', x); await llega(r.numero); const f = await termina(H, r.numero); ok(f.ok && (await cobrado(r.numero)).persona === 24500, 'y se cobra $245', f); }
    { const p = await nuevo(), num = await pide(p, H, hH, { auto: false }); await contesta(H, num, 24500, 29500); const r = await manda(p, H, hH, { total: 24500, hasta: 29500, dep: 0, u: 'hora' }, { pre: num, w: null }), x = r.ok ? await todos(p, H, r.numero) : r; ok(r.ok && iguales(x, 24500, 29500), 'por hora, de $245 a $295: el Super Admin ve lo mismo que el cliente', x); await llega(r.numero); ok(!(await termina(H, r.numero)).ok, 'y no se termina sin el estimado'); }
    { const p = await nuevo(), num = await pide(p, H, hH, { auto: false }); await contesta(H, num, 24500, 29500); const r = await manda(p, H, hH, { total: 24500, hasta: 29500, dep: 0, u: 'hora' }, { pre: num, w: null });
      // La franja se va con el inicio: guarda su final a una hora fija del día y, corriendo solo el inicio, a ciertas horas la cita todavía no había terminado.
      await q(`update operations set scheduled_at = now() - interval '8 hours', confirmed_at = now() - interval '1 day', details = details - 'win' where number = $1`, [r.numero]); const z = await FL.citaPaso(H, r.numero, 'sehizo', DU), g = await v1(`select status as st, status_detail as paso from operations where number = $1`, [r.numero]);
      ok(z.ok && g.st === 'confirmed' && g.paso === 'in', 'nadie la marcó y dice «Sí, se hizo»: con el precio abierto queda en la casa, no en «Lista»', { z, g }); }
    { const p = await nuevo(), r = await manda(p, H, hV, { total: 8900, dep: 0 }, { w: null }), x = await todos(p, H, r.numero); await llega(r.numero); const f = await termina(H, r.numero); ok(iguales(x, 8900) && f.ok, 'la visita sigue con su precio', { x, f }); }
    // «Hay que verlo»: se reserva lo cotizado, no otro servicio del negocio; si ya no se puede, el otro y su precio.
    const reservable = SC.visitaDe ?? ((d) => (d.diag ? { svc: d.diag.id, cents: d.diag.cents } : null));
    for (const [que, item, opc, visita, cents] of [['una visita de $89 cuando el negocio tiene otra de $40', hV, {}, null, 8900], ['un presupuesto con la visita contestada en $25', hP, { mode: 'pq' }, 2500, 2500]]) {
      const p = await nuevo(), num = await pide(p, H, item, { auto: false, ...opc }); await contesta(H, num, 10000, 20000, { que: 'see', visita }); const d = (await S.solicitudVista(p.u, num)).destinos[0], z = reservable(d, opc.mode === 'pq');
      const r = await manda(p, H, z?.svc ?? item, { total: z?.cents, dep: 0 }, { pre: num, w: null }), x = r.ok ? await todos(p, H, r.numero) : r; ok(z?.svc === item && z?.cents === cents && r.ok && x.o.total === cents && x.o.det.svcId === item, `${que}: lo que dice la fila es lo que se reserva`, { z, x });
      const p2 = await nuevo(), n2 = await pide(p2, H, item, { auto: false, ...opc }); await contesta(H, n2, 10000, 20000, { que: 'see', visita }); await q(`update items set sell = false where id = $1::bigint`, [item]); const d2 = (await S.solicitudVista(p2.u, n2)).destinos[0], z2 = reservable(d2, opc.mode === 'pq');
      const r2 = await manda(p2, H, z2?.svc ?? item, { total: z2?.cents, dep: 0 }, { pre: n2, w: null }); ok(z2?.svc === hV2 && z2?.cents === 4000 && r2.ok && (await todos(p2, H, r2.numero)).o.total === 4000, 'si ese ya no se reserva: el otro, con su precio a la vista', { z2, r2 }); await q(`update items set sell = true where id = $1::bigint`, [item]);
    }

    console.log('6b · Dos casas (HGR-60): la visita va a la que se cotizó');
    { const p = await nuevo(), otra = async (calle, lat = LAT) => { const a = (await v1(`insert into user_addresses (user_id, street, zip, city_id, geo, geo_quality) values ($1, $2, '18201', 'hzl', st_setsrid(st_point($3::float8, $4::float8), 4326)::geography, 'numero') returning id`, [p.u, calle, LNG, lat])).id;
        const h = (await v1(`insert into user_homes (user_id, address_id, tenure, is_default) values ($1, $2, 'dueno', false) returning id::text`, [p.u, a])).id; return { a, h }; };
      const principal = (h) => q(`update user_homes set is_default = (id = $2::uuid) where user_id = $1`, [p.u, h]), casaDe = async (r) => (r.ok ? (await v1(`select details->'casa' as c from operations where number = $1`, [r.numero])).c : r);
      const B = await otra('700 Otra St'), cotiza = async () => { const num = await pide(p, H, hA, { auto: false }); await contesta(H, num, 24500, 24500); return num; }, va = (num) => manda(p, H, hA, { total: 24500, dep: 0, u: 'pie2' }, { pre: num, w: null });
      const n1 = await cotiza(); await principal(B.h); // se cotizó la primera y después la principal es otra
      const pv = await S.preVigente(p.u, n1, H, hA), r1 = await va(n1), c1 = await casaDe(r1); ok(pv?.casa === p.casa && c1?.id === p.casa && /100 W Broad St/.test(c1.dir), 'con otra casa de principal, la visita va a la casa cotizada', { pv, c1 });
      const ajena = await nuevo(), na = await pide(ajena, H, hA, { auto: false }); await contesta(H, na, 24500, 24500); const rx = await va(na); ok(!rx.ok, 'con la cotización de otra persona no se reserva', rx);
      const r2 = await manda(p, H, hV, { total: 8900, dep: 0 }, { w: null }), c2 = await casaDe(r2); ok(c2?.id === B.h, 'sin cotización, a la principal', c2);
      const n3 = await cotiza2(p, H, hA, B.h), lejos = await otra('900 Lejos Rd', LAT + 3); await principal(lejos.h); const r3 = await va(n3), c3 = await casaDe(r3); ok(c3?.id === B.h, 'con una principal fuera de la zona, la cotizada sigue valiendo', c3);
      const n4 = await cotiza2(p, H, hA, B.h); await q(`update user_homes set removed_at = now() where id = $1::uuid`, [B.h]); const r4 = await va(n4); ok(!r4.ok && /ya no está en Mi casa/.test(r4.msg.es) && /no longer in My home/.test(r4.msg.en) && (await S.solicitudVista(p.u, n4)).st === 'answered', 'si la cotizada ya no está guardada, no se manda a otra: se dice y la solicitud sigue', r4); }

    console.log('6c · Dos casas en dos estados: el depósito es el de la casa cotizada');
    { // PA tiene tope (un tercio, si pasa de $1,000); NJ no tiene regla en Hogar: allí no se retiene nada.
      const D = await negocio('Plomería de dos estados', 'NEG-HOGAR', { dep: 90000 }), dA = await servicio(D, 'area', 900, { u: 'pie2', min: 60000 }), d0 = await servicio(D, 'visita', 0), T1 = 150000, p = await nuevo(), DEP = L('total-servicio').depositoDe;
      const regla = (await q(`select scope from deposit_rules where category_id = 'NEG-HOGAR' and status = 'on'`)).rows.map((x) => x.scope); ok(regla.includes('PA') && !regla.includes('NJ'), 'la regla: PA sí, NJ no', regla);
      const nj = (await v1(`insert into user_addresses (user_id, street, zip, city_id, geo, geo_quality) values ($1, '7 Jersey Ave', '07001', 'hzl', st_setsrid(st_point($2::float8, $3::float8), 4326)::geography, 'numero') returning id`, [p.u, LNG, LAT])).id;
      const casaNJ = (await v1(`insert into user_homes (user_id, address_id, tenure, is_default) values ($1, $2, 'dueno', false) returning id::text`, [p.u, nj])).id;
      for (const [est, cot, otra, dep] of [['PA', p.casa, casaNJ, 50000], ['NJ', casaNJ, p.casa, 0]]) { const de = `cotizada en ${est}`;
        await q(`update user_homes set is_default = false where user_id = $1`, [p.u]); await q(`update user_homes set is_default = true where id = $1::uuid`, [otra]);
        const num = await pide({ ...p, casa: cot }, D, dA, { auto: false }); await contesta(D, num, T1, T1);
        const op = await OP.oficiosPublico(D, p.u), ve = DEP(op.pol, { k: 'area', a: null }, T1, op.casas.find((x) => x.id === cot).topes), hoja = await S.visitaDeCot({ query: q }, p.u, num, D, dA); ok(ve === dep && hoja?.casa === cot, `${de}: la pantalla usa esa casa y dice $${dep / 100}`, { ve, hoja });
        if (dep) { const m0 = await manda(p, D, dA, { total: T1, dep: 0, u: 'pie2' }, { pre: num, w: null }); ok(!m0.ok && m0.precio === true, `${de}: con el depósito de la otra casa no se reserva sin decirlo`, m0); }
        const r = await manda(p, D, dA, { total: T1, dep, u: 'pie2' }, { pre: num, w: null }), o = r.ok ? await v1(`select total_cents::int as total, coalesce(deposit_cents, 0)::int as dep, details#>>'{casa,id}' as casa, id::text as op, (select coalesce(sum(tax_pct), 0)::int from operation_lines l where l.operation_id = operations.id) as imp, (select coalesce(sum(amount_cents), 0)::int from payments y where y.operation_id = operations.id and y.kind = 'deposit') as cobro from operations where number = $1`, [r.numero]) : r;
        ok(o.total === T1 && o.dep === dep && o.cobro === dep && o.casa === cot && o.imp === 0, `${de}, con la principal en el otro: ${dep ? 'se retiene el tercio que deja PA' : 'no se retiene nada'}, y va a esa casa`, o); // Al aprobar $1,200, PA deja $400: sobran $100. Con el estado de la principal (NJ, sin regla) no sobraría nada.
        if (dep) { const t = await tx((c) => L('deposito-tope').topeAlAprobar(c, o.op, 120000)); ok(t.sobra === 10000, `${de}: al aprobar por menos, el tope también es el de esa casa`, t); }
        // La visita a $0 de «hay que verlo» dice el depósito de la casa cotizada.
        const nv = await pide({ ...p, casa: cot }, D, dA, { auto: false }), rv = await S.responderSolicitud(D, nv, DU, { que: 'see', lo: T1, hi: T1 }), dg = JSON.stringify(await S.solicitudVista(p.u, nv)).match(/"diag":(\{.*?\}[^}]*?\})/)?.[1] ?? ''; ok(rv.ok && dg.includes(`"id":"${d0}"`) && dg.includes(`"dep":${dep ? 90000 : 0}`), `${de}: la visita a $0 dice $${dep ? 900 : 0}`, { rv, dg }); } }

    console.log('7 · Cotizaciones en pausa');
    { const p = await nuevo(), num = await pide(p, T, sC); await contesta(T, num, 20000, 20000); await q(`update businesses set modules_off = '{"cot": {"motivo": "prueba"}}'::jsonb where id = $1`, [T]);
      const r = await manda(p, T, sR, { total: 250000, hasta: 450000, dep: 0 }), h = await V.horasVisita(T, { svc: sR, opts: {}, adds: [], z: null, w: 'deja' }, 1, null, false), d = await manda(p, T, sE, { total: 16500, dep: 0 }), c = await manda(p, T, sC, { total: 20000, dep: 0 }, { pre: num });
      ok(!r.ok && /cotizaciones/.test(r.msg.es) && /quotes/.test(r.msg.en) && h === null, 'lo que «Se cotiza» no se reserva: el servidor lo dice con su motivo y no enseña horas', { r, h }); ok(d.ok && c.ok, 'lo que tiene precio publicado, y lo que ya se cotizó, sí', { d, c }); await q(`update businesses set modules_off = '{}'::jsonb where id = $1`, [T]); }

    console.log('8 · Citas de antes, con el precio de lista guardado');
    const SQL = path.join(ENT.RAIZ, 'packages/db/migrations/0760_lo_cotizado_vale.sql');
    { const V8 = [['bajó', sC, 45000, 20000, 20000, 'in', [20000, false, null]], ['subió', sC, 45000, 90000, 90000, 'in', [45000, true, 90000]], ['rango', sC, 45000, 60000, 80000, null, [60000, true, 80000]], ['lista de rango', sC, 45000, 20000, 30000, 'ready', [20000, false, null]], ['lista más cara', sC, 45000, 90000, 90000, 'ready', [45000, false, null]], ['bajó, con un extra', sC, 46500, 20000, 20000, 'in', [21500, false, null], 1500]], ids = [];
      for (const [que, svc, lista, lo, hi, paso, espera, x = 0] of V8) { const p = await nuevo(), num = await pide(p, T, svc); await contesta(T, num, lo, hi); const r = await manda(p, T, svc, { total: lo + x, hasta: hi > lo ? hi : null, dep: 0, o: undefined }, { pre: num, adds: x ? [0] : [] }); ids.push([que, p, r.numero, espera, paso]);
        if (r.ok) { await q(`update operations set subtotal_cents = $2, total_cents = $2, status_detail = $3, details = details - 'desde' - 'hasta' where number = $1`, [r.numero, lista, paso]); await q(`update operation_lines set unit_price_cents = $2, line_total_cents = $2 where item_id is not null and operation_id = (select id from operations where number = $1)`, [r.numero, lista - x]); } }
      // Un depósito de antes, mayor que lo cotizado: el total baja y lo que sobra vuelve al cerrar.
      const pD = await nuevo(), nD = await pide(pD, TD, sF); await contesta(TD, nD, 3000, 3000); const rD = await manda(pD, TD, sF, { total: 3000, dep: 3000 }, { pre: nD }); if (rD.ok) { await q(`update operations set subtotal_cents = 40000, total_cents = 40000, deposit_cents = 5000, status_detail = 'in' where number = $1`, [rD.numero]); await q(`update payments set amount_cents = 5000, held_cents = case when held_cents is null then null else 5000 end where operation_id = (select id from operations where number = $1)`, [rD.numero]); await q(`update operation_lines set unit_price_cents = 40000, line_total_cents = 40000 where operation_id = (select id from operations where number = $1)`, [rD.numero]); }
      const sinCot = await nuevo(), r0 = await manda(sinCot, T, sE, { total: 16500, dep: 0 }); if (r0.ok) await q(`update operations set details = details - 'desde' where number = $1`, [r0.numero]);
      if (!fs.existsSync(SQL)) ok(false, 'falta la migración 0760'); else { const sql = fs.readFileSync(SQL, 'utf8').replace(/^\s*(begin|commit);\s*$/gmi, '').replace(/^\s*set local [^;]*;\s*$/gmi, ''); await q(sql); const uno = J((await q(`select number, total_cents, subtotal_cents, details from operations where business_id = $1 order by id`, [T])).rows); await q(sql); ok(uno === J((await q(`select number, total_cents, subtotal_cents, details from operations where business_id = $1 order by id`, [T])).rows), 'correrla otra vez no cambia nada'); }
      for (const [que, p, num, espera] of ids) { if (!num) { ok(false, que); continue; } const x = await todos(p, T, num); ok([x.cli, x.pan, x.adm].every((y) => J(y) === J(espera)) && x.o.lineas === espera[0], `${que}: ${J(espera)}, igual para todos`, x); }
      const x0 = await todos(sinCot, T, r0.numero); ok(J(x0.pan) === '[16500,true,null]', '«Desde» de antes: deja de ser un total cerrado', x0.pan);
      for (const [que, , num, espera, paso] of ids) { if (!num || paso !== 'in') continue; await llega(num); const f = await termina(T, num); ok(espera[1] ? !f.ok : f.ok && (await cobrado(num)).persona === espera[0], `${que}: ${espera[1] ? 'no se cobra más sin que el cliente lo apruebe' : 'se cobra lo cotizado'}`, f); }
      { await llega(rD.numero); const f = await termina(TD, rD.numero), g = await cobrado(rD.numero); ok(f.ok && g.total === 3000 && g.app + g.persona === 3000, 'con un depósito mayor que lo cotizado: paga $30 y lo demás vuelve', { f, g, lib: await libreta(rD.numero) }); }
      for (const [que, , num, espera, paso] of ids) { if (!num || paso !== 'ready') continue; const f = await FL.citaPaso(T, num, 'entregado', DU, undefined, 0, { pago: 'cash' }); ok(f.ok && (await cobrado(num)).total === espera[0], `${que}: ya estaba lista y cierra por lo menor`, f); } }

    console.log('9 · Lo que pasa después de reservar');
    const paso = (b, num, p) => FL.citaPaso(b, num, p, DU), foto = async () => (await v1("insert into media (owner_kind, owner_id, url, uploaded_by, status) values ('user', $1::text, $2, $3::uuid, 'visible') returning id::text", [DU, `/m/publico/prueba-${RUN}-${++n}.jpg`, DU])).id, masAlgo = async (num, cents, b = T) => ES.pedirExtra(b, num, DU, { ...linea('Una pieza más', cents)[0], foto: await foto() }), dicen = (x, total, hasta = null, desde = hasta !== null) => [x.cli, x.pan, x.adm].every((y) => J(y) === J([total, desde, hasta]));
    const enTodas = (x, total) => { const t = '$' + (total % 100 ? (total / 100).toFixed(2) : total / 100); return dicen(x, total) && x.compa === t && x.sop?.[0] === t; };
    const aprobado = async (num) => (await v1("select coalesce(sum(line_total_cents), 0)::int as t from estimate_lines where decision = 'ok' and operation_id = (select id from operations where number = $1)", [num])).t;
    const reserva = async (b, svc, lo, hi, visto = {}, mas = {}, opc = {}) => { const p = await nuevo(), num = await pide(p, b, svc, opc), c = await contesta(b, num, lo, hi); if (!c.ok) return { p, r: c }; return { p, num, r: await manda(p, b, svc, { total: lo, hasta: hi > lo ? hi : null, dep: 0, ...visto }, { pre: num, ...mas }) }; };
    for (const [que, si] of [['lo aprueba', true], ['no lo aprueba', false]]) { const { p, r } = await reserva(T, sC, 20000, 20000, {}, {}, { mode: 'tr' }); if (!r.ok) { ok(false, 'cotizado en $200: se reserva', r); continue; } const num = r.numero; await llega(num);
      const e = await ES.mandarEstimado(T, num, DU, linea('Otra cosa', 4000)), i = await paso(T, num, 'empezar'), m = await masAlgo(num, 4000), d = await ES.decidirExtra(p.u, num, si, p.pm), debe = 20000 + (await aprobado(num)), x = await todos(p, T, num);
      ok(!e.ok && i.ok && m.ok && d.ok && (si ? debe > 20000 : debe === 20000) && enTodas(x, debe), 'un solo precio es un precio cerrado: lo que falte se pide con «Algo más»; si ' + que + ', todos dicen lo cotizado' + (si ? ' más eso' : ''), { e, i, m, d, debe, x });
      const f = await termina(T, num), g = await cobrado(num); ok(f.ok && g.total === debe && g.app + g.persona === debe, 'y eso se paga al cerrar', { f, g, debe }); }
    { const { p, r } = await reserva(T, sC, 60000, 80000), num = r.numero; await llega(num); await ES.mandarEstimado(T, num, DU, linea('Trabajo completo', 75000)); const x = await todos(p, T, num);
      ok(dicen(x, 60000, 80000) && x.compa === '$600–$800' && x.sop?.[0] === '$600–$800', 'con el estimado mandado y sin contestar, todos siguen viendo $600–$800', x);
      await ES.decidirEstimado(p.u, num, x.vista.est.estimado.lineas.map((l) => l.id), p.pm); const debe = await aprobado(num), y = await todos(p, T, num); ok(debe >= 75000 && enTodas(y, debe), 'aprobado, todos dicen lo aprobado antes de cerrar', { debe, y }); }
    const OPC = [{ t: { es: 'Pieza', en: 'Part' }, o: [{ n: { es: 'Normal', en: 'Standard' }, p: 0, m: 0 }, { n: { es: 'Original', en: 'OEM' }, p: 18000, m: 0 }] }], conOpc = async (id) => { await q('update items set svc_opts = $2::jsonb where id = $1::bigint', [id, J(OPC)]); return id; };
    const sO = await conOpc(await servicio(T, 'desde', 45000, XTRA)), sL = await servicio(T, 'desde', 9000, { per: 'goma' }), sLO = await conOpc(await servicio(T, 'desde', 9000, { per: 'goma' }));
    { const a = await reserva(T, sO, 20000, 20000, { o: undefined }, { opts: { 0: 1 } }), b = await manda(a.p, T, sO, { total: 38000, dep: 0, o: undefined }, { pre: a.num, opts: { 0: 1 } }), x = b.ok ? await todos(a.p, T, b.numero) : null;
      ok(!a.r.ok && a.r.precio === true && !!x && iguales(x, 38000) && x.cot?.lo === 38000, 'cotizado en $200 y elige la opción de +$180: $380, y con otro total no se reserva', { a: a.r, b, x });
      const c = await reserva(T, sO, 20000, 30000, { total: 39500, hasta: 49500, o: undefined }, { opts: { 0: 1 }, adds: [0] }), y = c.r.ok ? await todos(c.p, T, c.r.numero) : null; ok(!!y && iguales(y, 39500, 49500), 'con un rango, la opción y el extra suman en los dos lados', c.r); }
    { const a = await reserva(T, sL, 20000, 20000, { u: null }, { n: 4 }), x = a.r.ok ? await todos(a.p, T, a.r.numero) : null; ok(!!x && iguales(x, 20000) && !x.o.det.u && !x.o.det.n, 'por llanta y cotizado: es el trabajo entero, sin una cantidad que no se cotizó', { r: a.r, det: x?.o.det });
      const b = await reserva(T, sLO, 20000, 20000, { u: null, o: undefined }, { opts: { 0: 1 }, n: 1 }), y = b.r.ok ? await todos(b.p, T, b.r.numero) : null; ok(!!y && iguales(y, 20000, null, true), 'si la opción cuesta por llanta, el precio queda «Desde»: lo cierra el estimado', b.r); }
    for (const [que, b, k, opc] of [['Auto', T, 'cotiza', {}], ['Hogar', H, 'hora', { auto: false }]]) { const s = await servicio(b, k, 45000, k === 'hora' ? { mh: 1 } : {}), p = await nuevo(), n0 = await pide(p, b, s, opc); await contesta(b, n0, 60000, 80000); await q("update items set svc_kind = 'fijo', svc_attrs = '{}'::jsonb where id = $1::bigint", [s]);
      const r = await manda(p, b, s, { total: 60000, hasta: 80000, dep: 0 }, { pre: n0, w: b === H ? null : 'deja' }); if (!r.ok) { ok(false, que + ': el servicio pasó a precio cerrado', r); continue; } const num = r.numero; await llega(num);
      const i = await paso(b, num, 'empezar'), t = await paso(b, num, 'listo'), e = await ES.mandarEstimado(b, num, DU, linea('Trabajo completo', 70000)), L1 = (await CI.citaVista(p.u, num)).est.estimado?.lineas ?? [], d = await ES.decidirEstimado(p.u, num, L1.map((l) => l.id), p.pm), debe = await aprobado(num), f = await termina(b, num), g = await cobrado(num);
      ok(!i.ok && !t.ok && e.ok && d.ok && f.ok && debe >= 70000 && g.total === debe, que + ': cotizado con un rango y pasado después a precio cerrado, igual lleva su estimado y se cierra por lo aprobado', { i, t, e, d, f, g, debe }); }
    { const { p, r } = await reserva(T, sC, 60000, 80000), o = await v1('select id::text, business_id as b from operations where number = $1', [r.numero]), h = await v1("insert into help_requests (number, operation_id, business_id, user_id, city_id, reason, wants, body, status, escalated_at) values ('H-' || nextval('help_request_number_seq'), $1::bigint, $2, $3, 'hzl', 'otro', 'devolver', 'No quedó bien.', 'escalated', now()) returning id::text", [o.id, o.b, p.u]);
      const c = await v1("insert into queue_items (queue, subject_kind, subject_id, business_id, city_id, priority) values ('sop', 'help_request', $1, $2, 'hzl', 'normal') returning id::text", [h.id, o.b]), x = (await L('admin-colas').caso({ ...equipo, colas: ['sop'] }, c.id))?.ayuda; ok(x?.total === 60000 && x.desde === true && x.hasta === 80000, 'la ficha de una ayuda, en Super Admin, trae el rango', x && { total: x.total, desde: x.desde, hasta: x.hasta }); }

    console.log('10 · Citas de antes: la visita de un presupuesto, y la que ya se trabaja');
    { const p = await nuevo(), n0 = await pide(p, H, hP, { auto: false, mode: 'pq' }); await contesta(H, n0, 50000, 70000, { visita: 5000 }); const r = await manda(p, H, hP, { total: 5000, dep: 0 }, { pre: n0, w: null });
      if (r.ok) await q("update operations set details = details #- '{pre,visita}' where number = $1", [r.numero]); else ok(false, 'visita de un presupuesto: se reserva', r);
      const w = await reserva(T, sC, 20000, 30000), y = await reserva(T, sC, 90000, 90000); for (const z of [w, y]) if (z.r.ok) { await q("update operations set subtotal_cents = 45000, total_cents = 45000, status_detail = $2, details = (details - 'desde' - 'hasta') || '{\"k\":\"fijo\"}' where number = $1", [z.r.numero, z === w ? 'work' : 'in']); await q('update operation_lines set unit_price_cents = 45000, line_total_cents = 45000 where operation_id = (select id from operations where number = $1)', [z.r.numero]); }
      await q(fs.readFileSync(SQL, 'utf8').replace(/^\s*(begin|commit);\s*$/gmi, '').replace(/^\s*set local [^;]*;\s*$/gmi, ''));
      const x = await todos(p, H, r.numero); ok(iguales(x, 5000) && x.o.det.pre.visita === 5000 && x.cot === null, 'la visita de $50 de un presupuesto de $500 a $700 sigue en $50', x);
      await llega(r.numero); const e = await ES.mandarEstimado(H, r.numero, DU, linea('Trabajo completo', 60000)), d = await ES.decidirEstimado(p.u, r.numero, (await CI.citaVista(p.u, r.numero)).est.estimado.lineas.map((l) => l.id), p.pm), f = await termina(H, r.numero), g = await cobrado(r.numero), debe = 5000 + (await aprobado(r.numero)); ok(e.ok && d.ok && f.ok && g.total === debe, 'y al aprobar el trabajo se suma a la visita, no a lo cotizado', { e, d, f, g, debe });
      const a = await todos(w.p, T, w.r.numero), f2 = await termina(T, w.r.numero); ok(dicen(a, 20000) && f2.ok && (await cobrado(w.r.numero)).persona === 20000, 'la que ya se trabaja queda en lo menor y se puede terminar', { a, f2 });
      const b = await todos(y.p, T, y.r.numero), e2 = await llega(y.r.numero).then(() => ES.mandarEstimado(T, y.r.numero, DU, linea('Trabajo completo', 80000))); ok(dicen(b, 45000, 90000) && b.cot === null && b.vista.pre.lo === 90000 && e2.ok, 'la que guardó menos de lo cotizado no dice que $450–$900 es lo que le cotizaron, y admite su estimado', { b, e2 }); }
    await C.query('rollback');
  } catch (e) { fallas++; console.log(`  ✗ error: ${e.stack || e.message}`); await C.query('rollback').catch(() => {}); } finally { await C.end(); }
  console.log(`\n${checks - fallas}/${checks} · ${fallas ? `${fallas} FALLAS` : 'todo en verde'}`);
  process.exit(fallas ? 1 : 0);
})();
