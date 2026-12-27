// 24 dic (S-103, HGR-20 y HGR-21) · Una solicitud (pre-estimado, presupuesto, pieza, traslado, flota o urgencia) y cada negocio al que se le mandó, por las funciones REALES del servidor:
//   A · Quien ya no puede contestar ni se quedó el trabajo (perdió, venció, dijo que no, la dejó, se canceló) conserva número, tipo, fecha, estado y su respuesta; nada de la persona: ni en el
//       detalle, ni en «Respondidas», ni en la vista del equipo, ni en sus fotos, ni en los avisos guardados, ni en su archivo de datos. Quien puede contestar y quien se la quedó, lo suyo.
//       Un negocio que nunca la recibió, nada. La visita, solo si es de ese negocio.
//   B · El negocio elegido dice «No puedo» (o cancela): la persona elige a otro de los que contestaron, si su precio vale; si no, la manda otra vez. El que no pudo no vuelve. Una sola cita viva,
//       al precio que ese negocio dio. Los demás ven otra vez la solicitud solo si la persona puede elegirlos.
// Todo en UNA transacción que se deshace. Uso: node pruebas/e2e/solicitud-cerrada.cjs
const ENT = require('../lib/entorno.cjs');
const path = require('path'), fs = require('fs'), { randomUUID, randomBytes } = require('crypto');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { Client } = require(path.join(ENT.RAIZ, 'apps/web/node_modules/pg'));
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
process.env.TOLATINO_ENTORNO = process.env.TOLATINO_ENTORNO || 'pruebas';
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d).slice(0, 500)}`); } };
const RUN = randomBytes(4).toString('hex'), J = JSON.stringify;
const LAT = 41.9, LNG = -76.9, MI = 0.01449; // un punto lejos de la semilla; una milla de latitud

(async () => {
  const C = new Client({ connectionString: ENT.DBURL }); await C.connect();
  let n = 0, cola = Promise.resolve();
  // Una consulta a la vez, cada una con su punto de guardado; begin, commit y rollback del servidor son puntos de guardado (como hogar-promesas).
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
  const dichos = [], avisos = { __esModule: true, avisar: async (u, tpl, v, o) => { dichos.push({ u, tpl, v, o }); return true; }, avisarNegocio: async (b, tpl, v, o) => { dichos.push({ b, tpl, v, o }); return true; } };
  const base = { 'apps/web/lib/db.ts': D, 'apps/web/lib/avisos.ts': avisos }, L = (f, mas = {}) => cargarApp(`apps/web/lib/${f}.ts`, { ...base, ...mas });
  try {
    await C.query('begin');
    const retenido = [], cobros = { __esModule: true, comision: async () => 0, cobrarOperacion: async () => undefined, registrarRetencion: async () => undefined, soltarSuelta: async () => undefined };
    const S = L('solicitudes'), V = L('visitas', { 'apps/web/lib/cobros.ts': cobros, 'apps/web/lib/tarjeta-viva.ts': { tarjetaParaCobrar: async () => ({ ok: true }) }, 'apps/web/lib/pagos/pasarela.ts': { pasarela: { cuentaUsable: (c) => c, cliente: async () => null, retener: async (o) => { retenido.push(o.centavos); return { ok: true, pi: `pi_${randomUUID()}`, estado: 'ok' }; } } } }), TS = L('total-servicio'), SC = L('solicitudes-comun'), CI = L('citas'), tel = require('../lib/telefono-libre.cjs').telNuevo, SUB = 'NEG-HOGAR-21';
    await q(`update categories set catalog_on = true where id = 'NEG-HOGAR'`); await q(`update subcategory_profiles set ask = ask || '{"fotos": "opt"}' where subcategory_id = $1`, [SUB]);
    const persona = async (nom) => (await v1(`insert into users (phone, first_name, last_name, home_city_id, phone_verified_at, is_test) values ($1, $2, 'Prueba', 'hzl', now(), true) returning id::text`, [await tel(v1), nom])).id;
    const casa = async (u) => { const a = (await v1(`insert into user_addresses (user_id, street, zip, city_id, geo, geo_quality) values ($1, '100 W Broad St', '18201', 'hzl', st_setsrid(st_point($2::float8, $3::float8), 4326)::geography, 'numero') returning id`, [u, LNG, LAT])).id; await q(`insert into user_homes (user_id, address_id, tenure, is_default) values ($1, $2, 'dueno', true)`, [u, a]); };
    const DU = await persona('Dora'), nuevo = async () => { const u = await persona('Clara'); await casa(u); return u; };
    const negocio = async (nom, mi) => { const b = `hvv-${RUN}-${++n}`;
      await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, subcategory_ids, phone, service_radius_mi, geo) values ($1, 'hzl', 'NEG-HOGAR', $2, 'active', '{svc,citas}', $3::text[], '+15705550999', 20, st_setsrid(st_point($4::float8, $5::float8), 4326)::geography)`, [b, `${nom} ${RUN}`, [SUB], LNG, LAT + mi * MI]);
      await q(`insert into business_members (business_id, user_id, kind, status, display_name, takes_bookings, show_on_page) values ($1, $2, 'owner', 'active', 'Dora', true, true)`, [b, DU]);
      await q(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [b]);
      await q(`insert into booking_policies (business_id, auto_approve, deposit_cents) values ($1, true, 0) on conflict (business_id) do update set auto_approve = true, deposit_cents = 0`, [b]);
      for (let d = 0; d < 7; d++) await q(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, true, '[["06:00","22:00"]]') on conflict (business_id, module, weekday) do update set open = true, ranges = excluded.ranges`, [b, d]);
      return b; };
    const servicio = async (b, cents, opts = []) => (await v1(`insert into items (business_id, module, name, price_cents, svc_kind, duration_min, svc_attrs, svc_opts, sell, status, subcategory_id, is_free) values ($1, 'svc', '{"es":"Baño nuevo","en":"New bathroom"}', $2, 'pres', 60, '{}', $3::jsonb, true, 'live', $4, $5) returning id::text`, [b, cents, J(opts), SUB, cents === 0])).id;
    const precio = (id, c) => q(`update items set price_cents = $2, is_free = ($2::int = 0) where id = $1::bigint`, [id, c]);
    const A = await negocio('Cobra', 1), G = await negocio('Gratis', 2), sA = await servicio(A, 4950), sG = await servicio(G, 0), svc = { [A]: sA, [G]: sG };
    const pide = (u, vistas, clave = randomUUID()) => S.pedirPq(u, { negocio: A, svc: sA, negocios: [A, G], areas: ['bano'], nota: 'Cambiar la bañera por una ducha con piso nuevo.', fotos: [], clave, ...(vistas ? { vistas } : {}) });
    const contesta = (b, num, visita, mas = {}) => S.responderSolicitud(b, num, DU, { que: 'rng', lo: 120000, hi: 160000, inc: [], chg: [], nota: '', visita, ...mas });
    const guardada = (num, b) => v1(`select t.shown_visit_cents as vista, t.reply->>'visita' as contesto, t.status as st from request_targets t join service_requests r on r.id = t.request_id where r.number = $1 and t.business_id = $2`, [num, b]);
    const dijo = (r) => r?.msg?.es ?? J(r);
    const compara = async (u, num, b) => { const d = (await S.solicitudVista(u, num)).destinos.find((x) => x.negocio.id === b); return d.reply?.visita ?? d.vista ?? d.precio; };
    const enBooking = async (u, num, b) => { const p = await S.preVigente(u, num, b, svc[b]); const h = await V.horasVisita(b, { svc: svc[b], opts: {}, adds: [], z: null, w: null }, 1, null, true, false, p?.visita ?? null); return [p?.visita, h?.cents]; };
    const reserva = async (u, num, b, total, dep = 0, mas = {}) => { let r; for (let i = 1; i < 8; i++) for (let m = 480; m < 1200; m += 120) { r = await V.enviarVisita(u, b, { svc: svc[b], opts: {}, adds: [], z: null, w: null, visto: { total, dep, u: null, o: [] }, pm: 'pm_prueba', i, m, acceso: 'casa', pre: num, ...mas, clave: randomUUID() }, 'pruebas'); if (r.ok || !r.hora) return r; } return r; };
    const cita = async (u, num) => { const o = await v1(`select total_cents as total, details->'pre' as pre from operations where number = $1`, [num]), l = await v1(`select sum(line_total_cents)::int as t from operation_lines l join operations o on o.id = l.operation_id where o.number = $1`, [num]), c = await CI.citaVista(u, num); return { total: o.total, lineas: l.t, pre: o.pre, ve: c.total, cotizado: c.cotizado }; };


    console.log('A · Lo que ve cada negocio, por tipo y por estado');
    let SOLO = false; const VE = { 'apps/web/lib/vista-equipo.ts': { __esModule: true, soloLectura: () => SOLO, conVistaEquipo: async (f) => f() } };
    const SP = L('solicitudes', VE), AV = cargarApp('apps/web/lib/avisos.ts', { 'apps/web/lib/db.ts': D }), FP = L('fotos-privadas'), EX = L('datos/exportar');
    const mia = (await v1(`insert into users (phone, first_name, last_name, home_city_id, phone_verified_at, is_test) values ($1, 'Zorayda', 'Wenceslao', 'hzl', now(), true) returning id::text`, [await tel(v1)])).id; await casa(mia);
    await q(`update user_addresses set street = '77 Calle Reservada' where user_id = $1`, [mia]);
    const home = (await v1(`select id::text from user_homes where user_id = $1`, [mia])).id, otro = await persona('Ulises'), N1 = await negocio('Mira', 3), N2 = await negocio('Ajeno', 4), sN = await servicio(N1, 5000);
    await q(`update business_members set user_id = $2 where business_id = $1`, [N2, otro]);
    const MARCAS = ['Zorayda', 'Wenceslao', 'W.', 'NOTAMIA', 'VEHMIO', 'RESPMIA', 'Reservada', 'DIRMIA', 'REFMIA', 'DESTMIO', 'ENTRADAMIA', 'PIEZAMIA', 'PARTEMIA', 'MEDIDAMIA', 'ABC1234', '1HGCM82633A004352', '/api/medios/privada/'];
    const TIPOS = [['pre', 'hogar', 'P'], ['pre', 'auto', 'P'], ['pq', 'hogar', 'Q'], ['pq', 'auto', 'Q'], ['flota', 'auto', 'Q'], ['pz', 'auto', 'Z'], ['tr', 'auto', 'Q'], ['em', 'hogar', 'E'], ['em', 'auto', 'E']];
    const P1 = `st_setsrid(st_point(${LNG}, ${LAT}), 4326)::geography`;
    let seq = 900000000 + Math.floor(Math.random() * 90000000);
    // Una solicitud de ese tipo con el destino de N1 en el estado dado; op: cómo quedó la cita de quien se la quedó.
    const armar = async (tipo, rubro, pre, { t, r, op = null, mas = '', vence = '1 hour', vale = null, de = N1 }) => {
      const mode = tipo === 'flota' ? 'pq' : tipo, num = `${pre}-${++seq}`, lugar = tipo === 'tr' || (tipo === 'em' && rubro === 'auto') || (tipo === 'pre' && rubro === 'auto');
      const form = { svc: { es: 'Trabajo pedido', en: 'Requested job' }, nota: 'NOTAMIA', ...(rubro === 'auto' ? { veh: { t: '2016 VEHMIO', mi: 5 } } : { casa: { dir: '77 Calle Reservada, 18201', tenure: 'dueno' }, acceso: 'ENTRADAMIA', medidas: 'MEDIDAMIA' }),
        ...(tipo === 'em' ? { ek: rubro === 'auto' ? 'u:grua' : 'e:fuga' } : {}), ...(tipo === 'pz' ? { pieza: 'PIEZAMIA', parte: 'PARTEMIA' } : {}), ...(tipo === 'tr' ? { tr: { fecha: '2027-01-15', enc: true, rueda: true } } : {}), ...(tipo === 'flota' ? { flota: { n: 4, tipos: ['c'], cada: 'mes' } } : {}) };
      const rid = (await v1(`insert into service_requests (number, mode, user_id, city_id, category_id, rubro, home_id, form, respond_by, status, valid_until, customer_answers, customer_plate, customer_vin, address_text, address_ref, address_geom, tow_dest, dest_geom)
        values ($1, $2, $3, 'hzl', $4, $5, $6::uuid, $7::jsonb, now() + $8::interval, $9, now() + $10::interval, $11::jsonb, $12, $13, $14, $15, ${lugar ? P1 : 'null'}, $16, ${tipo === 'tr' ? P1 : 'null'}) returning id::text`,
        [num, mode, mia, rubro === 'auto' ? 'NEG-AUTO' : 'NEG-HOGAR', rubro, rubro === 'hogar' ? home : null, J(form), vence, r, vale, J([{ q: { es: 'Pregunta', en: 'Question' }, a: 'RESPMIA' }]), rubro === 'auto' ? 'ABC1234' : null, rubro === 'auto' ? '1HGCM82633A004352' : null, lugar ? 'DIRMIA 5' : null, lugar ? 'REFMIA' : null, lugar && tipo !== 'pre' ? 'DESTMIO' : null])).id;
      const dio = ['rng', 'see', 'ten', 'con', 'used', 'closed', 'no'].includes(t) && tipo !== 'em';
      const reply = !dio ? null : t === 'no' ? { nota: 'Eso no.' } : tipo === 'pz' ? { precio: 12300, cond: 'nueva', gar: 30, nota: null, hasta: new Date(Date.now() + 36e5).toISOString() } : { lo: 12300, hi: 45600, inc: [], chg: [], nota: 'Lo hago el martes' };
      await q(`insert into request_targets (request_id, business_id, item_id, status, reply, answered_at, notified_at) values ($1::bigint, $2, $3::bigint, $4, $5::jsonb, case when $6::boolean then now() end, now())`, [rid, de, sN, t, reply && J(reply), dio]);
      if (mas) await q(`update request_targets set ${mas} where request_id = $1::bigint`, [rid]);
      let cita = null;
      if (op) { cita = `C-${++seq}`;
        const o = (await v1(`insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, details, pay_mode, is_test, client_key, cancelled_by, cancelled_at) values ($1, 'appointment', 'hzl', $2, $3, $4, now() + interval '2 days', $5::jsonb, 'local', true, gen_random_uuid(), case when $4 = 'cancelled' then 'user' end, case when $4 = 'cancelled' then now() end) returning id::text`,
          [cita, op.de ?? N1, mia, op.st, J({ rubro, svc: { es: 'Trabajo', en: 'Job' }, svcId: sN, ...(tipo === 'em' ? { emer: { num } } : { pre: { num, lo: 1, hi: 2 } }) })])).id;
        await q(`update service_requests set operation_id = $2::bigint, accepted_business_id = case when mode = 'em' then $3 end where id = $1::bigint`, [rid, o, op.de ?? N1]); }
      const f = (await v1(`with n as (select gen_random_uuid() as id) insert into media (id, owner_kind, owner_id, uploaded_by, url, status, private) select id, 'request', $1, $2::uuid, '/api/medios/privada/' || id, 'visible', true from n returning id::text`, [rid, mia])).id;
      return { num, rid, f, cita };
    };
    const mira = async (b, x, em) => em ? (await SP.emergenciasPanel(b, x.num))[0] ?? null : SP.solicitudPanel(b, x.num);
    const foto = async (u, x) => (await FP.permisoFotoPrivada({ query: q }, x.f, { userId: u })).ok;
    const limpio = (o) => !MARCAS.some((m) => J(o ?? null).includes(m));
    for (const [tipo, rubro, pre] of TIPOS) {
      const em = tipo === 'em', nom = `${tipo} de ${rubro}`, dio = tipo === 'pz' ? 'ten' : 'rng', gan = em ? 'taken' : 'used';
      const MUERTOS = em ? [['perdió', { t: 'lost', r: 'taken', op: { st: 'confirmed', de: N2 } }], ['venció', { t: 'expired', r: 'nobody', vence: '-1 hour' }], ['la dejó', { t: 'closed', r: 'sent', mas: `fell_at = now(), fell_why = 'cancelled'` }], ['se canceló', { t: 'cancelled', r: 'cancelled' }], ['se canceló después de tomarla', { t: 'taken', r: 'taken', op: { st: 'cancelled' } }]]
        : [['perdió', { t: 'closed', r: 'used', op: { st: 'confirmed', de: N2 } }], ['venció sin contestar', { t: 'expired', r: 'expired', vence: '-1 hour' }], ['su precio venció', { t: dio, r: 'answered', vale: '-1 hour', mas: tipo === 'pz' ? `reply = jsonb_set(reply, '{hasta}', to_jsonb(now() - interval '1 hour'))` : '' }], ['dijo que no', { t: 'no', r: 'answered' }],
          ['la dejó', { t: 'used', r: 'used', op: { st: 'declined' } }], ['se canceló', { t: 'cancelled', r: 'cancelled' }]];
      for (const [que, o] of MUERTOS) { const x = await armar(tipo, rubro, pre, o), v = await mira(N1, x, em); SOLO = true; const e = await mira(N1, x, em); SOLO = false;
        const bien = !!v && v.vivo === false && limpio(v) && limpio(e) && v.quien === '' && !v.lugar && v.millas == null && !v.zona && !v.casa && v.fotos.length === 0 && !v.veh;
        const queda = !!v && v.numero === x.num && (em ? v.que : v.svc)?.es === 'Trabajo pedido' && !!(em ? v.fecha : v.vence)?.es && v.st === o.t && (em || !['closed', 'used', dio].includes(o.t) || v.reply?.precio === 12300 || v.reply?.lo === 12300);
        const fila = em ? null : (await SP.solicitudesRespondidas(N1)).filas.find((z) => z.numero === x.num);
        ok(bien && queda && (await foto(DU, x)) === false && (!fila || (fila.quien === '' && limpio(fila))), `${nom} · ${que}: su historial, y nada de la persona (tampoco sus fotos ni la vista del equipo)`, { v, fila, foto: await foto(DU, x) });
        if (em) ok(v.cita === (o.op && !o.op.de ? x.cita : null), `${nom} · ${que}: «Ver la visita» solo si es suya`, v.cita); }
      const VIVOS = [['todavía puede contestar', { t: 'sent', r: 'sent' }], ['se la quedó', { t: gan, r: gan, op: { st: 'confirmed' } }], ['la terminó', { t: gan, r: gan, op: { st: 'done' } }], ...(em ? [] : [['su precio vale', { t: dio, r: 'answered', vale: '1 day' }]])];
      for (const [que, o] of VIVOS) { const x = await armar(tipo, rubro, pre, o), v = await mira(N1, x, em);
        ok(v?.vivo === true && v.quien === 'Zorayda W.' && (em ? v.nota : v.form.nota) === 'NOTAMIA' && J(v).includes('RESPMIA') && v.fotos.length === 1 && (await foto(DU, x)) === true && (rubro !== 'auto' || J(v).includes('VEHMIO')), `${nom} · ${que}: ve lo suyo`, v);
        if (o.t === 'sent') { ok((await mira(N2, x, em)) === null && (await foto(otro, x)) === false, `${nom} · quien nunca la recibió: nada`);
          const L1 = em ? [] : (await SP.solicitudesPanel(N1)); ok(em || L1.some((z) => z.numero === x.num && z.quien === 'Zorayda W.'), `${nom} · y está en su lista de Hoy`); } }
    }

    console.log('A2 · Los avisos guardados y su archivo');
    const guarda = async (x, tpl, href, body) => q(`insert into notifications (user_id, city_id, tpl, title, body, href, ref_kind, ref_id, sms_status, push_status) values ($1, 'hzl', $2, 'Te piden un presupuesto', $3, $4, 'request', $5, 'respaldo', 'no')`, [DU, tpl, body, href, x.num]);
    const vivaA = await armar('pq', 'hogar', 'Q', { t: 'sent', r: 'sent' }), muertaA = await armar('pq', 'hogar', 'Q', { t: 'closed', r: 'used', op: { st: 'confirmed', de: N2 } }), emA = await armar('em', 'hogar', 'E', { t: 'lost', r: 'taken', op: { st: 'confirmed', de: N2 } });
    for (const x of [vivaA, muertaA]) await guarda(x, 'biz_pq', `/panel/${N1}/hoy?det=sol:${x.num}`, 'Zorayda pide presupuesto.');
    await guarda(emA, 'biz_em', `/panel/${N1}/hoy?det=sol:${emA.num}`, 'Fuga a 2.4 mi.'); await guarda(muertaA, 'pq_cerrado', null, 'Zorayda eligió otro presupuesto.');
    const B = (await AV.misAvisos(DU, null)).filas, de = (x, tpl) => B.find((z) => z.tpl === tpl && (z.body.includes(x.num) || (z.href ?? '').includes(x.num)))?.body ?? '';
    ok(de(vivaA, 'biz_pq') === 'Zorayda pide presupuesto.', 'el aviso de la que puede contestar se lee entero', B);
    ok([de(muertaA, 'biz_pq'), de(muertaA, 'pq_cerrado')].every((t) => t === `La solicitud ${muertaA.num} ya no está abierta para tu negocio.`) && de(emA, 'biz_em') === `La solicitud ${emA.num} ya no está abierta para tu negocio.`, 'el de la que perdió, solo el número', B);
    await q(`update users set lang = 'en' where id = $1`, [DU]); ok((await AV.misAvisos(DU, null)).filas.some((z) => z.body === `Request ${muertaA.num} is no longer open for your business.`), 'y en inglés'); await q(`update users set lang = 'es' where id = $1`, [DU]);
    const nid = (await v1(`select id::text from notifications where ref_id = $1 and tpl = 'biz_pq'`, [muertaA.num])).id; ok((await AV.smsRespaldo(nid)) === 'apagado', 'su mensaje de texto de respaldo ya no sale');
    const Qx = (await EX.datosDeCuenta(DU, conexion())).filter((z) => z.tabla === 'notifications'), fx = (await EX.vistaPrevia(Qx, conexion(), 50)).flatMap((z) => z.filas);
    ok(fx.length === 4 && fx.filter((z) => z.body === 'Zorayda pide presupuesto.').length === 1 && fx.filter((z) => z.body === null).length === 3 && !Object.keys(fx[0]).includes('__cerrado__'), 'en el archivo con sus datos, igual', fx);

    console.log('B · El elegido dice «No puedo»: se elige a otro');
    const CF = L('citas-flujo', { 'apps/web/lib/cobros.ts': { ...cobros, seDebe: async () => null, saldar: async () => [], devDe: () => '', dicho: async () => undefined } }), CN = L('citas-negocio');
    const N3 = await negocio('Tercero', 2.5); svc[N3] = await servicio(N3, 3000); for (const b of [A, G, N3]) await q(`update booking_policies set auto_approve = false where business_id = $1`, [b]); await precio(sA, 4950); await precio(sG, 0);
    const pide3 = async (u) => { const r = await S.pedirPq(u, { negocio: A, svc: sA, negocios: [A, G, N3], areas: ['bano'], nota: 'Cambiar la bañera por una ducha con piso nuevo.', fotos: [], clave: randomUUID() }); if (!r.ok) throw new Error(J(r)); return r.numero; };
    const est = async (num) => J((await v1(`select r.status as r, r.operation_id is null as sin, jsonb_object_agg(t.business_id, t.status) as t from request_targets t join service_requests r on r.id = t.request_id where r.number = $1 group by r.id`, [num])));
    const da = (b, num, lo) => S.responderSolicitud(b, num, DU, { que: 'rng', lo, hi: lo + 10000, inc: [], chg: [], nota: '', visita: null });
    const vivas = async (num) => (await v1(`select count(*)::int as n from operations where details#>>'{pre,num}' = $1 and status in ('pending', 'confirmed')`, [num])).n;
    const noPuedo = (b, cita) => CF.citaPaso(b, cita, 'nopuedo', DU);
    const uB = await nuevo(), QB = await pide3(uB); await da(A, QB, 100000); await da(G, QB, 90000); // N3 no contesta
    const vale = (await v1(`select valid_until::text as v from service_requests where number = $1`, [QB])).v;
    const c1 = await reserva(uB, QB, A, 4950); ok(c1.ok && (await S.solicitudPanel(G, QB)).vivo === false && (await S.solicitudPanel(G, QB)).quien === '', 'elige a uno: los otros se cierran y ya no ven a la persona', c1);
    ok(dichos.filter((z) => z.tpl === 'pq_cerrado').length >= 2 && dichos.filter((z) => z.tpl === 'pq_cerrado').every((z) => z.v.cliente.es === 'El cliente'), 'y el aviso que reciben no lleva el nombre');
    ok(dichos.filter((z) => z.tpl === 'pq_cerrado').every((z) => z.o?.href === `/panel/${z.b}/hoy?det=sol:${z.o.ref[1]}`), 'HGR-33 · y lleva a esa solicitud en su panel');
    ok((await S.presupuestoDeCita(uB, c1.numero)) === null, 'con la cita en pie, no se ofrece elegir a otro');
    const np1 = await noPuedo(A, c1.numero), v1b = await S.solicitudVista(uB, QB), D1 = Object.fromEntries(v1b.destinos.map((x) => [x.negocio.id, x]));
    ok(np1.ok && v1b.st === 'answered' && !v1b.vencida && v1b.cita === null && D1[G].st === 'rng' && D1[A].st === 'closed' && D1[A].solto && D1[N3].st === 'expired', '«No puedo»: el otro que contestó vuelve a ser opción; el que no pudo y el que no contestó, no', [np1, await est(QB)]);
    ok((await v1(`select valid_until::text as v from service_requests where number = $1`, [QB])).v === vale, 'su precio vale hasta la misma fecha');
    ok(J(await S.presupuestoDeCita(uB, c1.numero)) === J({ numero: QB, hay: true }) && (await S.presupuestoDeCita(mia, c1.numero)) === null, 'y la cita lleva a elegir a otro (solo a su dueña)');
    ok((await S.solicitudPanel(G, QB)).quien === 'Clara P.' && (await S.solicitudPanel(A, QB)).quien === '' && (await S.solicitudPanel(N3, QB)).quien === '', 'recupera lo que veía solo quien la persona puede elegir');
    const otraVezA = await reserva(uB, QB, A, 4950); ok(!otraVezA.ok, 'al que dijo que no podía no se le reserva otra vez', otraVezA);
    const nD = dichos.length, c2 = await reserva(uB, QB, G, 0), pc2 = c2.ok ? await cita(uB, c2.numero) : c2;
    ok(c2.ok && (await vivas(QB)) === 1 && pc2.pre.lo === 90000 && pc2.total === 0 && !(await reserva(uB, QB, G, 0)).ok && (await vivas(QB)) === 1, 'elige al otro: una sola cita viva, al precio que ese negocio dio', pc2);
    ok(!dichos.slice(nD).some((z) => z.tpl === 'pq_cerrado' && z.b === A), 'y al que no pudo no se le avisa que eligieron a otro');
    await CF.citaPaso(G, c2.numero, 'confirmar', DU); const np2 = await CN.cancelarCitaNegocio(G, c2.numero, 'Se dañó el camión', DU, true), v2 = await S.solicitudVista(uB, QB);
    ok(np2.ok && v2.st === 'expired' && v2.destinos.filter((x) => x.solto).length === 2 && J(await S.presupuestoDeCita(uB, c2.numero)) === J({ numero: QB, hay: false }), 'dos veces seguidas (la segunda, cancelando la cita): ya no queda ningún precio', [np2, await est(QB)]);
    const re = await S.solicitudCliente(uB, QB, 'reenviar'); ok(re.ok && J(JSON.parse(await est(QB)).t) === J(Object.fromEntries([[A, 'closed'], [G, 'closed'], [N3, 'sent']].sort((x, y) => x[0].length - y[0].length || (x[0] < y[0] ? -1 : 1)))), 'se manda otra vez, y sale solo a quien no dijo que no podía', [re, await est(QB)]);
    const uV = await nuevo(), QV = await pide3(uV); await da(A, QV, 100000); await da(G, QV, 90000); const cV = await reserva(uV, QV, A, 4950);
    await q(`update service_requests set valid_until = now() - interval '1 minute' where number = $1`, [QV]); const npV = await noPuedo(A, cV.numero), vV = await S.solicitudVista(uV, QV);
    ok(npV.ok && vV.vencida && !(await reserva(uV, QV, G, 0)).ok && (await S.presupuestoDeCita(uV, cV.numero)).hay === false && (await S.solicitudPanel(G, QV)).quien === '', 'con los demás precios vencidos: no se reserva con ellos ni recuperan lo que veían', [cV, npV, await est(QV)]);
    const reV = await S.solicitudCliente(uV, QV, 'reenviar'); ok(reV.ok && JSON.parse(await est(QV)).t[A] === 'closed' && JSON.parse(await est(QV)).t[G] === 'sent', 'y se pide otra vez a los demás', [reV, await est(QV)]);
    const uC = await nuevo(), QC = await pide3(uC); await da(A, QC, 100000); await da(G, QC, 90000); const cC = await reserva(uC, QC, A, 4950), cx = await CF.citaCliente(uC, cC.numero, 'cancelar', undefined, 'user', 0);
    ok(cx.ok && JSON.parse(await est(QC)).r === 'used' && (await S.solicitudPanel(G, QC)).quien === '' && (await S.solicitudPanel(A, QC)).quien === '', 'si cancela la persona no se abre otra vez, y nadie ve sus datos', [cx, await est(QC)]);
  } catch (e) { fallas++; console.log(`  ✗ error: ${e.stack || e.message}`); await C.query('rollback').catch(() => {}); } finally { await C.end(); }
  console.log(`\n${checks - fallas}/${checks} · ${fallas ? `${fallas} FALLAS` : 'todo en verde'}`);
  process.exit(fallas ? 1 : 0);
})();
