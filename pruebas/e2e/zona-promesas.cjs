// A qué casa llega cada negocio, por las funciones REALES del servidor (lib/visitas.ts, lib/planes.ts, lib/oficios-publico.ts, lib/solicitudes.ts y
// lib/lugar-auto.ts), hasta la cita y el dinero en la base. La regla vive en negocio_llega y punto_de_casa (0730); aquí se mira que cada pantalla la siga:
//   1. Dentro de la zona: todo como siempre (la cita al instante se confirma y su depósito se cobra).
//   2. Fuera, también cuando la casa solo se ubica por su código postal: no se reserva, no se retiene nada, no hay plan.
//   3. Falta la ubicación de la casa: la visita queda como solicitud (sin confirmar, con el depósito sin cobrar) hasta que el negocio la acepte, y el pre-estimado sale: la persona no se queda sin salida.
//      El plan (se cobra cada mes) y la emergencia (sale sola a varios) no: dicen qué falta.
//   4. Falta la ubicación del negocio: lo mismo.
//   5. El carro (Auto a domicilio): sigue estricto y dice la razón verdadera.
// Todo en UNA transacción que se deshace: no deja nada. Uso: node pruebas/e2e/zona-promesas.cjs
const ENT = require('../lib/entorno.cjs');
const path = require('path'), { randomUUID, randomBytes } = require('crypto');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { Client } = require(path.join(ENT.RAIZ, 'apps/web/node_modules/pg'));
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
process.env.TOLATINO_ENTORNO = process.env.TOLATINO_ENTORNO || 'pruebas';
let fallas = 0, checks = 0;
const J = JSON.stringify, id = randomUUID, RUN = randomBytes(4).toString('hex'), PM = `pm_sim_visa_4242_${RUN}`;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + (J(d) ?? '').slice(0, 420)}`); } };
const LAT = 41.9, LNG = -76.9, MI = 0.01449; // un punto lejos de la semilla; una milla de latitud son ~0.01449 grados

(async () => {
  const C = new Client({ connectionString: ENT.DBURL }); await C.connect();
  let n = 0, cola = Promise.resolve();
  // Una conexión, una consulta a la vez, cada una con su punto de guardado; begin, commit y rollback del servidor son puntos de guardado (como hogar-promesas).
  const q = (t, p) => { const r = cola.then(async () => { const s = `l_${++n}`; await C.query(`savepoint ${s}`); try { const x = await C.query(t, p); await C.query(`release savepoint ${s}`); return x; } catch (e) { await C.query(`rollback to savepoint ${s}`); throw e; } }); cola = r.catch(() => undefined); return r; };
  const v1 = async (t, p) => (await q(t, p)).rows[0];
  const conexion = () => { let s = null; return { release() {}, query: async (t, p) => { const w = typeof t === 'string' ? t.trim().toLowerCase() : '';
    if (w === 'begin') { s = `tx_${++n}`; await cola; return C.query(`savepoint ${s}`); }
    if (w === 'commit') { await cola; const r = await C.query(`release savepoint ${s}`); s = null; return r; }
    if (w === 'rollback') { await cola; if (!s) return { rows: [] }; return C.query(`rollback to savepoint ${s}`); }
    if (/^(savepoint|release savepoint|rollback to savepoint) /.test(w)) { await cola; return C.query(t); }
    return q(t, p); } }; };
  const tx = async (f) => { const c = conexion(); await c.query('begin'); try { const r = await f(c); await c.query('commit'); return r; } catch (e) { await c.query('rollback'); throw e; } };
  const D = { db: () => ({ query: q, connect: async () => conexion() }), tx, txAuditada: async (al, f) => tx(async (c) => { const r = await f(c); if (r?.ok && al) await al(c, r); return r; }) };
  const avisados = [];
  const avisos = { __esModule: true, avisar: async (u, tpl, v) => { avisados.push({ u, tpl, v }); return true; }, avisarNegocio: async (b, tpl, v) => { avisados.push({ b, tpl, v }); return true; } };
  const L = (f) => cargarApp(`apps/web/lib/${f}.ts`, { 'apps/web/lib/db.ts': D, 'apps/web/lib/avisos.ts': avisos });
  try {
    await C.query('begin');
    const S = L('solicitudes'), OP = L('oficios-publico'), PL = L('planes'), V = L('visitas'), LA = L('lugar-auto'), tel = require('../lib/telefono-libre.cjs').telNuevo;
    const persona = async (nom) => (await v1(`insert into users (phone, first_name, last_name, home_city_id, phone_verified_at) values ($1, $2, 'Prueba', 'hzl', now()) returning id::text`, [await tel(v1), nom])).id;
    const yo = await persona('Clara'), DU = await persona('Dora');
    // Un código postal con centro conocido (el de la base) y uno de Pensilvania que la base no tiene.
    const CZ = await v1(`select zip, st_y(geom) as lat, st_x(geom) as lng from geo_zips where zip = '18201'`), SINZ = (await v1(`select min(n.z)::text as z from generate_series(17701, 17799) n(z) where not exists (select 1 from geo_zips g where g.zip = n.z::text)`)).z;
    ok(!!CZ && !!SINZ, 'la base tiene el centro de 18201 y no el del otro código postal', { CZ, SINZ });
    const dir = (await v1(`insert into user_addresses (user_id, street, zip, city_id, geo, geo_quality) values ($1, '100 W Broad St', '18201', 'hzl', null, null) returning id::text`, [yo])).id;
    await q(`insert into user_homes (user_id, address_id, tenure, is_default) values ($1, $2::uuid, 'dueno', true)`, [yo, dir]);
    await q(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, simulated) values ($1, $2, 'visa', '4242', '12/30', true, true)`, [yo, PM]);
    /* Cómo está ubicada la casa: con su punto, por el centro de su código postal o sin nada. */
    const casa = async (k) => { await q(`update user_addresses set zip = $2, geo = case when $3 then st_setsrid(st_point($4::float8, $5::float8), 4326)::geography end, geo_quality = case when $3 then 'numero' end where id = $1::uuid`, [dir, k === 'nada' ? SINZ : '18201', k === 'punto', LNG, LAT]); };
    /* desde: 'punto' (cerca del punto lejano), 'zip' (cerca del centro de 18201) o null (sin ubicación pública). */
    const negocio = async (nom, { cat = 'NEG-HOGAR', subs = ['NEG-HOGAR-03'], desde = 'punto', mi = 1, zona = 20, dep = 0 } = {}) => {
      const b = `zpr-${RUN}-${++n}`, la = desde === 'zip' ? Number(CZ.lat) : LAT, lo = desde === 'zip' ? Number(CZ.lng) : LNG;
      await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, subcategory_ids, phone, service_radius_mi, geo) values ($1, 'hzl', $2, $3, 'active', '{svc,citas}', $4::text[], '+15705550999', $5, case when $6 then st_setsrid(st_point($7::float8, $8::float8), 4326)::geography end)`, [b, cat, `${nom} ${RUN}`, subs, zona, desde !== null, lo, la + mi * MI]);
      await q(`insert into business_members (business_id, user_id, kind, status, display_name, takes_bookings, show_on_page) values ($1, $2, 'owner', 'active', 'Dora', true, true)`, [b, DU]);
      await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, 'acct_sim_' || $1, 'enabled', true, true, true)`, [b]);
      await q(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [b]);
      await q(`insert into trade_settings (business_id, h24) values ($1, true) on conflict (business_id) do update set h24 = true`, [b]);
      await q(`insert into booking_policies (business_id, auto_approve, deposit_cents) values ($1, true, $2) on conflict (business_id) do update set auto_approve = true, deposit_cents = $2`, [b, dep]);
      for (let d = 0; d < 7; d++) await q(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, true, '[["08:00","20:00"]]') on conflict (business_id, module, weekday) do update set open = true, ranges = excluded.ranges`, [b, d]);
      const s = async (es, k, cents, a = {}) => (await v1(`insert into items (business_id, module, name, price_cents, svc_kind, duration_min, svc_attrs, sell, status) values ($1, 'svc', $2::jsonb, $3, $4, 60, $5::jsonb, true, 'live') returning id::text`, [b, J({ es, en: es }), cents, k, J(a)])).id;
      return { b, nombre: `${nom} ${RUN}`, s };
    };
    const reserva = async (x, svc) => { let r; const clave = id(); for (let i = 1; i < 6; i++) for (let m = 480; m < 1140; m += 30) { r = await V.enviarVisita(yo, x.b, { svc, opts: {}, adds: [], z: null, w: null, n: 1, i, m, acceso: 'casa', pm: PM, clave }, 'pruebas'); if (r.ok || !r.hora) return r; } return r; };
    /* Lo que quedó en la base de las citas de ese negocio: su estado, el depósito y qué pasó con el dinero en el simulador. */
    const cita = (x) => v1(`select o.status as st, o.deposit_cents as dep, (select count(*) from operations y where y.business_id = $1)::int as cuantas, (select json_agg(json_build_object('st', i.status, 'c', i.captured_cents, 'p', p.status)) from sim_intents i join payments p on p.stripe_payment_intent = i.id where p.operation_id = o.id) as dinero
       from operations o where o.business_id = $1 order by o.id desc limit 1`, [x.b]);
    const retenciones = async () => (await v1(`select count(*)::int as n from sim_intents`)).n;
    const plan = async (x, svc) => { const o = await PL.opcionesPlan(x.b, svc), f = o?.dias[0]?.fechas[0]; return PL.empezarPlan(yo, { negocio: x.b, svc, fecha: f, pm: PM, clave: id(), visto: { total: 5000 } }, 'pruebas'); };
    const planes = async (x) => (await v1(`select count(*)::int as n from operations where business_id = $1`, [x.b])).n;
    const casaVista = async (x) => (await OP.misCasas(yo, x.b))[0];
    const foto = async () => (await v1(`insert into media (owner_kind, owner_id, uploaded_by, url, status) values ('user', $1::text, $1::text::uuid, '/prueba.jpg', 'visible') returning id::text`, [yo])).id;
    const pre = async (x, svc) => S.pedirPre(yo, { negocio: x.b, svc, nota: 'Gotea bajo el fregadero desde ayer', cuando: 'sem', area: 'cocina', fotos: [await foto()], clave: id() });
    const emer = () => S.pedirEm(yo, { ek: 'e:fuga', clave: id(), nota: '' }), abiertas = async () => (await v1(`select count(*)::int as n from service_requests where user_id = $1 and mode = $2`, [yo, 'em'])).n;

    console.log('1 · Dentro de la zona: como siempre');
    await casa('punto');
    const cerca = await negocio('Cerca', { dep: 2500 }), vC = await cerca.s('Visita', 'visita', 12000);
    let r = await reserva(cerca, vC), o = await cita(cerca);
    ok(r.ok && r.st === 'ok' && o.st === 'confirmed' && o.dep === 2500, 'la visita al instante queda confirmada', { r, o });
    ok(o.dinero?.length === 1 && o.dinero[0].st === 'succeeded', 'y su depósito, cobrado', o);
    ok((await casaVista(cerca)).zona === 'dentro', 'la ficha dice que llega', await casaVista(cerca));

    const pC = await cerca.s('Plan', 'plan', 5000, { fr: 'mes' }), n0 = await planes(cerca); r = await plan(cerca, pC); ok(r.ok && (await planes(cerca)) > n0, 'y un plan empieza', r);

    console.log('2 · La casa se ubica por su código postal: cuenta');
    await casa('zip');
    const lejosZ = await negocio('Lejos del código', { desde: 'punto', dep: 2500 }), vL = await lejosZ.s('Visita', 'visita', 12000), pL = await lejosZ.s('Plan', 'plan', 5000, { fr: 'mes' }), cercaZ = await negocio('Cerca del código', { desde: 'zip', dep: 2500 }), vZ = await cercaZ.s('Visita', 'visita', 12000);
    const antes = await retenciones(); r = await reserva(lejosZ, vL);
    ok(!r.ok && /fuera de la zona/.test(r.msg.es) && (await planes(lejosZ)) === 0 && (await retenciones()) === antes, 'el que queda lejos: no hay cita ni dinero retenido', r);
    r = await plan(lejosZ, pL); ok(!r.ok && /fuera de la zona/.test(r.msg?.es) && (await planes(lejosZ)) === 0, 'ni plan', r);
    r = await pre(lejosZ, vL); ok(!r.ok && /fuera de la zona/.test(r.msg.es), 'ni pre-estimado', r);
    ok((await casaVista(lejosZ)).zona === 'fuera', 'la ficha dice que no llega', await casaVista(lejosZ));
    r = await reserva(cercaZ, vZ); o = await cita(cercaZ); ok(r.ok && r.st === 'ok' && o.st === 'confirmed', 'el que queda cerca del código postal: confirmada', { r, o });
    ok((await casaVista(cercaZ)).millas != null, 'y se saben las millas', await casaVista(cercaZ));

    console.log('3 · Falta la ubicación de la casa');
    await casa('nada');
    const elegido = await negocio('Escogido', { dep: 2500 }), vE = await elegido.s('Visita', 'visita', 12000), pE = await elegido.s('Plan', 'plan', 5000, { fr: 'mes' }); await elegido.s('Urgencia', 'emer', 9000);
    const cv = await casaVista(elegido); ok(cv.zona === 'sin_punto_destino' && cv.millas === null, 'la ficha no promete: dice que falta la casa', cv);
    r = await reserva(elegido, vE); o = await cita(elegido);
    ok(r.ok && r.st === 'pend' && o.st === 'pending' && o.dep === 2500 && o.dinero?.length === 1 && o.dinero[0].st === 'requires_capture', 'la visita queda como solicitud, con el depósito retenido y sin cobrar', { r, o });
    r = await plan(elegido, pE); ok(!r.ok && /ubicar tu casa/.test(r.msg?.es ?? '') && (await planes(elegido)) === 1, 'el plan no empieza y dice qué revisar', r);
    r = await pre(elegido, vE); ok(r.ok, 'el pre-estimado al negocio que escogió sí sale', r);
    const a0 = await abiertas(); avisados.length = 0; r = await emer();
    ok(!r.ok && /ubicar tu casa/.test(r.msg.es) && (await abiertas()) === a0 && avisados.length === 0, 'la emergencia no se manda a nadie y dice qué falta, no que nadie llega', { r, avisados });
    ok((await OP.misCasas(yo, null))[0].zona === 'sin_punto_destino', 'y la pantalla de la emergencia, sin negocio, también lo sabe');

    console.log('4 · Falta la ubicación del negocio');
    await casa('punto');
    const sinU = await negocio('Sin ubicación', { desde: null, dep: 2500 }), vS = await sinU.s('Visita', 'visita', 12000), pS = await sinU.s('Plan', 'plan', 5000, { fr: 'mes' }); await sinU.s('Urgencia', 'emer', 9000);
    ok((await casaVista(sinU)).zona === 'sin_punto_negocio', 'la ficha dice que es la del negocio', await casaVista(sinU));
    r = await reserva(sinU, vS); o = await cita(sinU); ok(r.ok && r.st === 'pend' && o.st === 'pending' && o.dinero?.[0]?.st === 'requires_capture', 'la visita queda como solicitud, con el depósito sin cobrar', { r, o });
    ok((await v1(`select count(*)::int as n from operation_events e join operations o on o.id = e.operation_id where o.business_id = $1 and e.kind = 'accepted'`, [sinU.b])).n === 0, 'nadie la aceptó todavía');
    r = await plan(sinU, pS); ok(!r.ok && r.msg?.es.includes(sinU.nombre) && !/fuera de la zona/.test(r.msg.es) && (await planes(sinU)) === 1, 'el plan no empieza y dice que falta la del negocio', r);
    r = await pre(sinU, vS); ok(r.ok, 'el pre-estimado a ese negocio sí sale: contesta él', r);
    r = await emer(); const aQuien = (await q(`select t.business_id as b from request_targets t join service_requests s on s.id = t.request_id where s.number = $1`, [r.numero])).rows.map((x) => x.b);
    ok(r.ok && J(aQuien) === J([elegido.b]), 'la emergencia va solo a quien se sabe que llega', { r, aQuien });

    console.log('5 · El carro: estricto, con la razón verdadera');
    const pt = (x, m = 0) => LA.zonaNegocio(D.db(), x.b, LAT + m * MI, LNG);
    const ta = await negocio('Taller', { cat: 'NEG-AUTO', subs: ['NEG-AUTO-01'] }), ts = await negocio('Taller sin ubicación', { cat: 'NEG-AUTO', subs: ['NEG-AUTO-01'], desde: null });
    ok((await pt(ta)).ok === true, 'dentro: sí'); r = await pt(ta, 60); ok(!r.ok && /fuera de la zona/.test(r.msg.es) && r.fuera !== false, 'fuera: lo dice', r);
    r = await pt(ts); ok(!r.ok && !/fuera de la zona/i.test(r.msg.es) && r.msg.es.includes(ts.nombre) && r.fuera === false && r.msg.en !== r.msg.es, 'el taller sin ubicación: no va, y no dice que tu carro está lejos', r);
    ok((await LA.zonaNegocio(D.db(), 'no-existe', LAT, LNG)).ok === false, 'un negocio que no existe: no');
  } catch (e) { fallas++; console.error('✗ reventó:', e.stack || e); } finally { await C.query('rollback').catch(() => {}); await C.end(); }
  console.log(fallas ? `\n✗ ${fallas} de ${checks} con fallas` : `\n✓ ${checks} comprobaciones`); process.exit(fallas ? 1 : 0);
})();
