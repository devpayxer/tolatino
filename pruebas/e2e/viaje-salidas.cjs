// 23 dic (Transporte TR-1; reglas 1 a 7 y 13 de docs/diseno/plan/transporte-tr1-dinero-salidas.md) · Las salidas de un viaje confirmado, con el servidor real y el simulador de pagos:
//   1. El negocio cancela con motivo: vuelve todo (privado, mudanza, caja sin recoger; una salida, también pasadas 2 horas).   2. «No ha llegado»: aviso, espera por tipo, y vuelve todo.
//   3. Marcó «Salió» o «Abordó»: va al equipo.   4. Si falló el negocio no se cobra la mitad; y nunca más de lo que se dijo.   5. La hora de gracia.   6. Nadie marca: recordatorio, pregunta, cierre;
//   el negocio que se fue, vuelve todo.   7. La caja no se cierra sola.   13. A la vez gana uno: una sola devolución.
// Las partes 1 a 7 van en una transacción que se deshace; las carreras, con conexiones de verdad y sus filas cerradas al final.
const ENT = require('../lib/entorno.cjs');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { Client, Pool } = require('../../apps/web/node_modules/pg');
const ok = (c, m, d) => { if (!c) throw new Error(`ASSERT ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d)}`); console.log('  ✓', m); };
const VN = 'van-express-nyc', MU = 'mudanzas-el-primo', CJ = 'envios-quisqueya-cargo';

(async () => {
  const C = new Client({ connectionString: ENT.DBURL }); await C.connect();
  let n = 0, avisos = [];
  const conSp = async (f) => { const s = `tp_${++n}`; await C.query(`savepoint ${s}`); try { const r = await f(); await C.query(`release savepoint ${s}`); return r; } catch (e) { await C.query(`rollback to savepoint ${s}`); throw e; } };
  let cola = Promise.resolve(); const enFila = (t, p) => { const r = cola.then(() => C.query(t, p)); cola = r.catch(() => undefined); return r; };
  const conexion = () => { const P = []; return { release() {}, query: async (t, p) => { const k = typeof t === 'string' ? t.trim().toLowerCase() : '';
    if (k === 'begin') { const s = `tc_${++n}`; P.push(s); return enFila(`savepoint ${s}`); } if (k === 'commit') return enFila(`release savepoint ${P.pop()}`); if (k === 'rollback') return P.length ? enFila(`rollback to savepoint ${P.pop()}`) : { rows: [] };
    return enFila(t, p); } }; };
  const DB = { db: () => ({ query: enFila, connect: async () => conexion() }), tx: (f) => conSp(() => f(C)) };
  const AV = { avisar: async (_u, t, v, o) => { avisos.push([o?.ref?.[1], t, v]); return true; }, avisarNegocio: async (_b, t, v, o) => { avisos.push([o?.ref?.[1], t, v]); return true; }, avisarMuchos: async () => undefined, avisoParte: async (_n, _t, f) => { await f(); return true; } };
  const app = (DB) => { const st = { 'apps/web/lib/db.ts': DB, 'next/cache': { revalidatePath() {} }, 'apps/web/lib/avisos.ts': AV }, YA = new Map(); return (f) => { if (!YA.has(f)) YA.set(f, cargarApp(`apps/web/lib/${f}.ts`, st)); return YA.get(f); }; };
  const SUF = `${process.pid}${Date.now() % 1e6}`; let k = 0;
  // Un viaje confirmado y cobrado. min: minutos hasta la hora (negativo: ya pasó).
  const hacer = async (q, yo, o) => {
    const num = `V-${SUF.slice(-6)}${++k}`, tot = o.tot ?? 10000, det = { k: o.k ?? 'priv', adults: 1, svc: { es: 'Viaje de prueba', en: 'Test trip' }, ...(o.run ? { run: o.run } : {}), ...(o.svcId ? { svcId: o.svcId } : {}), ...o.det };
    const id = (await q(`insert into operations (number, kind, city_id, business_id, user_id, status, status_detail, scheduled_at, sent_at, duration_min, details, subtotal_cents, total_cents, pay_mode, confirmed_at, answered_at, client_key, is_test, respond_by)
      select $1, 'trip', b.city_id, b.id, $2, $3, $4, now() + make_interval(mins => $5::int), now() - make_interval(mins => $6::int), $7::int, $8::jsonb, $9, $9, 'app', case when $3 = 'confirmed' then now() - make_interval(mins => $10::int) end, now(), gen_random_uuid(), true, null from businesses b where b.id = $11 returning id::text`,
      [num, yo, o.st ?? 'confirmed', o.paso ?? null, o.min, o.pedido ?? 5000, o.dur ?? 60, JSON.stringify(det), tot, o.conf ?? 4000, o.b ?? VN])).rows[0].id;
    if (tot) { const s = o.pay ?? 'captured';
      await q(`update operations set pay_status = $2 where id = $1::bigint`, [id, s]);
      await q(`insert into sim_intents (id, amount_cents, destination, status, captured_cents, card) values ($1, $2::int, $3, $4, $5::int, 'pm_sim_visa_4242')`, ['pi_sim_vs_' + id, tot, 'acct_sim_' + (o.b ?? VN), s === 'held' ? 'requires_capture' : 'succeeded', s === 'held' ? 0 : tot]);
      await q(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, captured_at, simulated)
        select id, user_id, business_id, city_id, 'full', 'card', $2, total_cents, total_cents, 0, $3, 'visa', '4242', now(), case when $3 = 'captured' then now() end, true from operations where id = $1::bigint`, [id, 'pi_sim_vs_' + id, s]); }
    if (o.run) await q(`insert into run_seats (operation_id, run_id, seats, status) values ($1::bigint, $2::bigint, 1, $3)`, [id, o.run, o.asiento ?? 'held']);
    return num;
  };
  const est = async (q, x) => (await q(`select o.status || '|' || coalesce(o.cancel_reason, '') || '|' || coalesce(p.refunded_cents, 0) || '|' || (select count(*) from sim_refunds s where s.payment_intent = p.stripe_payment_intent) as e from operations o left join payments p on p.operation_id = o.id where o.number = $1`, [x])).rows[0].e;
  const de = (x, t) => avisos.filter(([a, b]) => a === x && b === t).length;
  try {
    const q = enFila; await C.query('begin');
    const yo = (await q(`select id::text from users where status = 'active' order by created_at, users.id limit 1`)).rows[0].id;
    const L = app(DB), VJ = L('viajes'), VS = L('viajes-salidas'), h = (o) => hacer(q, yo, o), E = (x) => est(q, x), cl = (x, que, v = 0) => VJ.viajeCliente(yo, x, que, v), barre = () => VS.barrerSalidasViaje(VJ.AVISOS_VIAJE);
    // Lo que ya hubiera en la base no estorba al barrido.
    await q(`update operations set status = 'expired' where kind = 'trip' and status = 'confirmed'`);
    await L('transporte').salidasDe(VN); // las salidas nacen al abrir su página: en una base recién sembrada puede no haberla abierto nadie
    const svcRun = (await q(`select r.item_id::text as i, r.city_id as c from trip_runs r join items i on i.id = r.item_id where r.business_id = $1 and i.removed_at is null and i.svc_attrs->'sal' is not null order by r.id desc limit 1`, [VN])).rows[0]; let km = 0;
    const salida = async (min, st = 'scheduled') => (await q(`insert into trip_runs (business_id, item_id, city_id, run_at, seats_total, seats_outside, seats_booked, status) values ($1, $2::bigint, $3, now() + make_interval(mins => $4::int, secs => $5::int), 14, 0, 1, $6) returning id::text`, [VN, svcRun.i, svcRun.c, min, ++km % 50, st])).rows[0].id;
    let r, x, y;

    console.log('1 · El negocio cancela');
    for (const [b, kk, paso, m] of [[VN, 'priv', null, 'vehículo completo'], [VN, 'priv', 'camino', 'vehículo ya en camino'], [MU, 'cotiza', null, 'mudanza'], [CJ, 'caja', null, 'caja sin recoger']]) {
      x = await h({ b, k: kk, paso, min: 60 }); r = await VJ.negocioCancela(b, x, 'Se dañó la van', yo, true);
      ok(r.ok && (await E(x)) === 'cancelled|negocio|10000|1' && de(x, 'viaje_neg_cx') === 1, `${m}: con motivo, vuelve todo y se avisa`, [r, await E(x)]);
      r = await VJ.negocioCancela(b, x, 'Se dañó la van', yo, true); ok(!r.ok && (await E(x)) === 'cancelled|negocio|10000|1', '  y otra vez no devuelve dos');
    }
    x = await h({ b: CJ, k: 'caja', paso: 'recogida', min: 60 }); ok(!(await VJ.negocioCancela(CJ, x, 'Ya no podemos', yo, true)).ok && (await E(x)) === 'confirmed||0|0', 'la caja ya recogida no');
    x = await h({ min: 60 }); ok(!(await VJ.negocioCancela(VN, x, ' a ', yo, true)).ok && !(await VJ.negocioCancela(MU, x, 'Se dañó la van', yo, true)).ok && (await E(x)) === 'confirmed||0|0', 'sin motivo, o de otro negocio, no');
    let run = await salida(-300); x = await h({ k: 'asiento', run, min: -300 }); ok(!(await VJ.negocioCancela(VN, x, 'Se dañó la van', yo, true)).ok, 'un pasajero se cancela con su salida');
    r = await VJ.cancelarSalida(VN, run, 'Se dañó la van', yo, true); ok(r.ok && (await E(x)) === 'cancelled|salida|10000|1', 'una salida que no salió se cancela también a las 5 horas', r);

    console.log('2 · «No ha llegado»');
    const aero = (await q(`select i.id::text from items i join subcategories s on s.id = i.subcategory_id where s.business_type = 'air' and s.category_id = 'NEG-TRANS' limit 1`)).rows[0]?.id
      ?? (await q(`insert into items (business_id, module, name, price_cents, svc_kind, subcategory_id) select $1, 'svc', '{"es":"Aero","en":"Air"}', 100, 'priv', id from subcategories where business_type = 'air' and category_id = 'NEG-TRANS' limit 1 returning id::text`, [VN])).rows[0].id;
    for (const [m, o, antes, ya] of [['privado (30)', {}, -20, -31], ['aeropuerto (15)', { svcId: aero }, -10, -16], ['mudanza (60)', { k: 'cotiza', b: MU }, -50, -61], ['caja (60)', { k: 'caja', b: CJ }, -50, -61]]) {
      x = await h({ ...o, min: antes }); r = await cl(x, 'nollego'); ok(!r.ok && /Todavía puede llegar\. Desde las/.test(r.msg.es) && (await E(x)) === 'confirmed||0|0', `${m}: antes, todavía no`, r);
      x = await h({ ...o, min: ya }); r = await cl(x, 'nollego'); ok(r.ok && (await E(x)) === 'cancelled|no_llego|10000|1' && de(x, 'viaje_cx') === 1 && de(x, 'biz_viaje_nollego') === 1, `${m}: después, vuelve todo y se avisa a los dos`, [r, await E(x)]);
    }
    run = await salida(-70); x = await h({ k: 'asiento', run, min: -70 }); await q(`update trip_runs set late_until = run_at + interval '45 minutes' where id = $1`, [run]);
    ok(!(await cl(x, 'nollego')).ok, 'una salida que avisó «Va tarde» cuenta desde la hora nueva'); await q(`update trip_runs set late_until = null where id = $1`, [run]);
    ok((await cl(x, 'nollego')).ok && (await E(x)) === 'cancelled|no_llego|10000|1' && (await q(`select seats_booked as s from trip_runs where id = $1`, [run])).rows[0].s === 0, 'a los 60 vuelve todo y suelta su asiento');
    x = await h({ min: -20 }); y = await h({ min: -10 }); await barre(); await barre();
    ok(de(x, 'viaje_sin_llegar') === 1 && de(x, 'biz_viaje_espera') === 1 && de(y, 'viaje_sin_llegar') === 0, 'a los 15 minutos se avisa a los dos, una vez');

    console.log('3 · Marcó que salió: lo ve el equipo');
    run = await salida(-90); y = await h({ k: 'asiento', run, min: -90, asiento: 'boarded' });
    for (const z of [await h({ paso: 'camino', min: -90 }), y]) {
      r = await cl(z, 'nollego'); const a = (await q(`select h.status, h.escalated_at is not null as e, (select count(*)::int from queue_items i where i.subject_kind = 'help_request' and i.subject_id = h.id::text and i.status = 'open') as c from help_requests h join operations o on o.id = h.operation_id where o.number = $1`, [z])).rows[0];
      ok(r.ok && (await E(z)) === 'confirmed||0|0' && a?.status === 'escalated' && a.e && a.c === 1 && de(z, 'biz_viaje_reclamo') === 1, 'no vuelve solo: queda en la cola del equipo', [r, a]);
      ok(!(await cl(z, 'nollego')).ok && !(await cl(z, 'cancelar')).ok, '  una sola vez, y tampoco se cancela');
    }
    x = await h({ min: -400 }); r = await cl(x, 'nollego'); ok(r.ok && (await E(x)) === 'confirmed||0|0', 'y si nadie marcó y ya terminó hace rato, también', r);
    ok((await VJ.negocioCancela(VN, x, 'Es verdad, no fuimos', yo, true)).ok && (await q(`select h.status || '|' || i.status as s from help_requests h join operations o on o.id = h.operation_id join queue_items i on i.subject_id = h.id::text and i.subject_kind = 'help_request' where o.number = $1`, [x])).rows[0].s === 'resolved|decided', 'si el negocio lo reconoce y cancela, el reclamo se cierra');

    console.log('4 y 5 · La mitad, solo cuando toca, y la hora de gracia');
    x = await h({ min: 600 }); r = await cl(x, 'cancelar'); ok(!r.ok && /Cancelar ahora cuesta \$50/.test(r.msg.es) && (await E(x)) === 'confirmed||0|0', 'si la pantalla no dijo que se cobra, no se cobra', r);
    r = await VJ.viajeCliente(yo, x, 'cancelar'); ok(!r.ok && (await E(x)) === 'confirmed||0|0', 'y si la pantalla no mandó cuánto, tampoco', r);
    ok((await cl(x, 'cancelar', 5000)).ok && (await E(x)) === 'cancelled|tarde|5000|1', 'dicho y aceptado, la mitad');
    x = await h({ min: 1500 }); ok((await cl(x, 'cancelar')).ok && (await E(x)) === 'cancelled|a_tiempo|10000|1', 'con más de 24 horas, todo');
    x = await h({ min: -40 }); ok((await cl(x, 'cancelar')).ok && (await E(x)) === 'cancelled|no_llego|10000|1', '«Cancelar» cuando el negocio no llegó: todo, no la mitad');
    x = await h({ min: 600, pedido: 90, conf: 50 }); ok((await cl(x, 'cancelar')).ok && (await E(x)) === 'cancelled|gracia|10000|1', 'pedido hoy y confirmado hace 50 minutos: gratis');
    x = await h({ min: 600, pedido: 90, conf: 61 }); ok(!(await cl(x, 'cancelar')).ok, 'hace 61, ya no'); x = await h({ min: 600, pedido: 3000, conf: 10 }); ok(!(await cl(x, 'cancelar')).ok, 'pedido con más de 24 horas, no hay gracia');
    x = await h({ min: 600, pedido: 90, conf: 10, paso: 'camino' }); ok(!(await cl(x, 'cancelar', 9999)).ok, 'ya en camino no se cancela');
    x = await h({ min: 600, tot: 0 }); ok((await cl(x, 'cancelar')).ok && (await E(x)).startsWith('cancelled|tarde|0'), 'uno gratis se cancela sin más');

    console.log('8 · El precio de una mudanza, nunca pasada su fecha');
    const EN = L('envios'), mud = (await q(`select id::text from items where business_id = $1 and svc_kind = 'cotiza' and removed_at is null order by items.id limit 1`, [MU])).rows[0].id;
    const cot = (min) => h({ b: MU, k: 'cotiza', st: 'pending', tot: 0, min, svcId: mud, det: { drop: 'Hazleton, PA 18201' } }), vence = async (z) => (await q(`select round(extract(epoch from w.valid_until - now()) / 60)::int as v, round(extract(epoch from o.respond_by - now()) / 60)::int as o, w.version as n from written_totals w join operations o on o.id = w.operation_id where o.number = $1 order by w.version desc limit 1`, [z])).rows[0];
    x = await cot(-10); r = await EN.mandarPrecio(MU, x, 50000, 'Camión y dos personas', yo); ok(!r.ok && /ya pasó/.test(r.msg.es), 'pasada la fecha no se manda', r);
    x = await cot(600); r = await EN.mandarPrecio(MU, x, 50000, 'Camión y dos personas', yo); let v = await vence(x); ok(r.ok && v.v === 600 && v.o === 600, 'mandado hoy para hoy, vale hasta su hora y no 48', [r, v]);
    y = await cot(6000); await EN.mandarPrecio(MU, y, 50000, 'Camión y dos personas', yo); ok((await vence(y)).v === 2880, 'para dentro de cuatro días, 48 horas');
    const acepta = (z, ver) => EN.aceptarPrecio(yo, z, ver, 'pm_sim_visa_4242', null, require('crypto').randomUUID());
    await EN.mandarPrecio(MU, y, 60000, 'Camión y tres personas', yo); r = await acepta(y, 1); ok(!r.ok && /precio nuevo/.test(r.msg.es), 'el que se nombró ya no es el último: no se acepta', r);
    await q(`update operations set scheduled_at = now() - interval '1 minute' where number = $1`, [x]); r = await acepta(x, 1); ok(!r.ok && /ya pasó/.test(r.msg.es) && (await E(x)).startsWith('pending'), 'llegó su hora sin aceptarlo: ya no se acepta', r);

    console.log('9 · Cambiar la hora o el precio de lo confirmado, con el OK del cliente');
    const CB = L('viajes-cambios'), pide = (z, o, b = VN) => CB.proponerCambio(b, z, { motivo: 'Hay nieve en la ruta', ...o }, yo, true), abierto = async (z) => (await VJ.viajeVista(yo, z)).cambio, hora = async (z) => (await q(`select to_char(scheduled_at at time zone 'America/New_York', 'YYYY-MM-DD HH24:MI') as h from operations where number = $1`, [z])).rows[0].h;
    const vivo = (await q(`select i.id::text from items i where i.business_id = $1 and i.svc_kind = 'priv' and i.sell and i.removed_at is null order by i.id limit 1`, [VN])).rows[0].id, d3 = (await q(`select ((now() at time zone 'America/New_York')::date + 3)::text as d`)).rows[0].d;
    const h9 = (o = {}) => h({ min: 2000, svcId: vivo, ...o });
    x = await h9(); const era = await hora(x); r = await pide(x, { day: d3, m: 840 }); ok(r.ok && (await hora(x)) === era && (await E(x)) === 'confirmed||0|0' && de(x, 'viaje_cambio') === 1, 'pedir otra hora no mueve nada', r);
    ok(!(await pide(x, { day: d3, m: 900 })).ok, 'un cambio a la vez'); let c9 = await abierto(x); ok(c9?.m === 840 && c9.ymd === d3 && c9.motivo === 'Hay nieve en la ruta', 'el cliente lo ve con su motivo');
    ok(!(await CB.responderCambio(yo, x, String(Number(c9.id) + 1), true)).ok && (await hora(x)) === era, 'contestar otro que no es el que vio, no');
    ok((await CB.responderCambio(yo, x, c9.id, false)).ok && (await hora(x)) === era && de(x, 'biz_viaje_cambio_no') === 1, 'no lo acepta: queda como estaba');
    await pide(x, { day: d3, m: 840 }); r = await CB.responderCambio(yo, x, (await abierto(x)).id, true); ok(r.ok && (await hora(x)) === `${d3} 14:00` && (await E(x)) === 'confirmed||0|0' && de(x, 'biz_viaje_cambio_ok') === 1, 'lo acepta: cambia la hora y no el dinero', r);
    ok(!(await pide(x, { cents: 10000 })).ok && !(await pide(x, { cents: 12000 })).ok, 'un precio igual o mayor no entra por aquí');
    await pide(x, { cents: 7000 }); r = await CB.responderCambio(yo, x, (await abierto(x)).id, true); ok(r.ok && (await E(x)) === 'confirmed||3000|1' && (await q(`select total_cents as t from operations where number = $1`, [x])).rows[0].t === 7000, 'un precio menor devuelve la diferencia', r);
    ok((await VJ.negocioCancela(VN, x, 'Se dañó la van', yo, true)).ok && (await E(x)) === 'cancelled|negocio|10000|2', 'y si después se cancela, vuelve el resto y no más');
    x = await h9({ min: 600 }); await pide(x, { cents: 7000 }); await CB.responderCambio(yo, x, (await abierto(x)).id, true); ok((await cl(x, 'cancelar', 3500)).ok && (await E(x)) === 'cancelled|tarde|6500|2', 'cancelar tarde cobra la mitad del precio nuevo');
    x = await h9(); await pide(x, { cents: 7000 }); await q(`update change_proposals set respond_by = now() where operation_id = (select id from operations where number = $1)`, [x]); c9 = await abierto(x); await CB.barrerCambiosViaje(); await CB.barrerCambiosViaje(); ok(c9 === null && de(x, 'biz_viaje_cambio_no') === 1 && (await E(x)) === 'confirmed||0|0', 'sin respuesta a tiempo queda lo acordado, y se dice una vez');
    x = await h9(); await pide(x, { cents: 7000 }); const idp = (await abierto(x)).id; await q(`update change_proposals set status = 'accepted', answered_at = now() - interval '6 minutes' where id = $1`, [idp]); await q(`update operations set total_cents = 7000 where number = $1`, [x]); await CB.barrerCambiosViaje(); await CB.barrerCambiosViaje(); ok((await E(x)) === 'confirmed||3000|1', 'aceptado y cortado antes de devolver: el barrido lo devuelve una vez');
    ok(!(await pide(await h9({ paso: 'camino' }), { cents: 7000 })).ok && !(await pide(await h9({ min: -5 }), { cents: 7000 })).ok && !(await pide(await h9(), { cents: 7000 }, MU)).ok, 'en camino, pasada la hora o de otro negocio, no');
    const R1 = await salida(3000), R2 = await salida(4000), R3 = await salida(4500); await q(`update trip_runs set seats_booked = 0 where id = any ($1)`, [[R2, R3]]); const cupo = async (z) => (await q(`select seats_booked as s from trip_runs where id = $1`, [z])).rows[0].s;
    x = await h({ k: 'asiento', run: R1, min: 3000, svcId: svcRun.i }); r = await pide(x, { run: R2 }); ok(r.ok, 'a un pasajero se le propone otra salida', r); await q(`update trip_runs set seats_outside = seats_total where id = $1`, [R2]);
    ok(!(await CB.responderCambio(yo, x, (await abierto(x)).id, true)).ok && (await cupo(R1)) === 1, 'si se llenó, conserva su asiento'); await q(`update trip_runs set seats_outside = 0 where id = $1`, [R2]);
    ok((await CB.responderCambio(yo, x, (await abierto(x)).id, true)).ok && (await cupo(R1)) === 0 && (await cupo(R2)) === 1, 'si cabe, pasa a la nueva y suelta la suya');
    // Lo mismo antes de confirmar: la otra salida que se llenó no le quita el asiento que ya tenía.
    x = await h({ k: 'asiento', run: R1, min: 3000, svcId: svcRun.i, st: 'pending', pay: 'held' }); await q(`update trip_runs set seats_booked = 1 where id = $1`, [R1]); r = await VJ.responderViaje(VN, x, 'otra', yo, { run: R3 }); ok(r.ok, 'por confirmar: se propone otra salida', r);
    await q(`update trip_runs set seats_outside = seats_total where id = $1`, [R3]); r = await cl(x, 'aceptar'); ok(!r.ok && /se llenó/.test(r.msg.es) && (await cupo(R1)) === 1 && (await E(x)).startsWith('change_proposed'), 'se llenó: conserva el suyo', r);
    await q(`update trip_runs set seats_outside = 0 where id = $1`, [R3]); r = await cl(x, 'aceptar'); ok(r.ok && (await cupo(R1)) === 0 && (await cupo(R3)) === 1, 'si cabe, pasa a la nueva', r);

    console.log('6 y 7 · Nadie marcó «Llegó»');
    x = await h({ min: -200 }); await barre(); await barre(); ok(de(x, 'biz_viaje_sinmarcar') === 1 && de(x, 'viaje_bien') === 0, 'a las 2 horas se le recuerda al negocio, una vez');
    x = await h({ min: -25 * 60 - 10 }); const caja = await h({ b: CJ, k: 'caja', paso: 'camino', min: -100 * 60 }), amb = await h({ min: -30 * 60, paso: 'camino' }); await cl(amb, 'nollego'); await barre(); await barre();
    ok(de(x, 'viaje_bien') === 1 && de(amb, 'viaje_bien') === 0 && (await E(x)) === 'confirmed||0|0', 'a las 24, «¿Llegaste bien?»; con un reclamo abierto no se pregunta');
    ok((await cl(x, 'llegue')).ok && (await E(x)) === 'done||0|0' && !(await cl(x, 'llegue')).ok, '«Llegué bien» lo cierra, una vez');
    x = await h({ min: 90 }); ok(!(await cl(x, 'llegue')).ok, 'antes de la hora no se puede decir');
    x = await h({ min: -60 * 60 }); await barre(); ok((await E(x)) === 'confirmed||0|0', 'preguntado hace un momento, todavía no se cierra');
    await q(`update operations set details = details || jsonb_build_object('preguntado', now() - interval '25 hours') where number = any ($1)`, [[x, amb]]); await barre();
    ok((await E(x)) === 'done||0|0' && de(x, 'viaje_cerrado') === 1 && (await E(amb)) === 'confirmed||0|0' && (await E(caja)) === 'confirmed||0|0', 'a las 48 sin respuesta se cierra; con reclamo abierto o una caja, no', [await E(x), await E(amb), await E(caja)]);
    x = await h({ b: MU, k: 'cotiza', min: -60 * 60 }); y = await h({ b: MU, k: 'cotiza', min: 600 }); await q(`update businesses set status = 'closed' where id = $1`, [MU]);
    ok((await q(`select negocio_se_fue($1) as s`, [MU])).rows[0].s, 'un negocio que cierra'); await barre();
    ok((await E(x)) === 'cancelled|sin_servicio|10000|1' && de(x, 'viaje_sin_servicio') === 1, 'ya no da servicio y nadie marcó: vuelve todo', await E(x));
    ok((await cl(y, 'cancelar')).ok && (await E(y)) === 'cancelled|sin_servicio|10000|1', 'y si cancela el cliente, tampoco paga la mitad');

    console.log('12 · El equipo');
    const AD = L('admin-viajes'), otra = (await q(`select id::text from users where status = 'active' and id <> $1 order by created_at, users.id offset 3 limit 1`, [yo])).rows[0].id, jefe = (z = {}) => ({ id: otra, cities: [], ciudadesRol: [], puede: () => true, ...z }), eq = (z, que, s = jefe(), motivo = 'La van se dañó') => AD.viajeEquipo(s, { numero: z, que, motivo });
    const aud = async (a) => (await q(`select count(*)::int as n from audit_entries where action = $1 and reason = 'La van se dañó' and at >= now()`, [a])).rows[0].n;
    x = await h({ min: -300, paso: 'camino' });
    ok((await AD.viajesPasados(jefe())).some((z) => z.num === x) && !(await AD.viajesPasados(jefe({ cities: ['no-es-mia'] }))).some((z) => z.num === x), 've el que ya pasó y nadie cerró, solo en sus ciudades');
    for (const [s, m2, por] of [[jefe({ puede: () => false }), 'La van se dañó', 'sin permiso de dinero'], [jefe({ ciudadesRol: ['no-es-mia'] }), 'La van se dañó', 'de otra ciudad'], [jefe({ id: yo }), 'La van se dañó', 'de su propia cuenta'], [jefe(), ' ', 'sin motivo']]) ok(!(await eq(x, 'cancelar', s, m2)).ok && (await E(x)).startsWith('confirmed'), `no: ${por}`);
    r = await eq(x, 'cancelar'); ok(r.ok && (await E(x)) === 'cancelled|equipo|10000|1' && de(x, 'viaje_equipo_cx') === 1 && de(x, 'biz_viaje_equipo_cx') === 1 && (await aud('viajes.cancelar')) === 1, 'cancela aunque ya salió: vuelve todo, avisa a los dos y queda en la auditoría', [r, await E(x)]);
    ok(!(await eq(x, 'cancelar')).ok && !(await eq(x, 'cerrar')).ok && (await E(x)).endsWith('|10000|1'), 'otra vez: nada');
    x = await h({ b: CJ, k: 'caja', min: -9000, paso: 'recogida' }); r = await eq(x, 'cerrar'); ok(r.ok && (await E(x)) === 'done||0|0' && de(x, 'viaje_equipo_fin') === 1 && (await aud('viajes.cerrar')) === 1, 'cierra una caja que nadie cerró: no devuelve ni cobra', r);
    x = await h({ min: 600 }); ok(!(await eq(x, 'cerrar')).ok, 'lo que no ha empezado no se cierra');

    console.log('10 · Ayuda con el viaje en marcha');
    const AYU = L('ayuda-cita');
    x = await h({ min: 60 }); y = await AYU.ayudaDeCita(yo, x); ok(!y.puede, 'antes de salir, todavía no');
    x = await h({ min: -20, paso: 'camino' }); y = await AYU.ayudaDeCita(yo, x); ok(y.puede && y.motivos.includes('inseguro'), 'en camino ya se puede pedir', y);
    // Una ayuda ya resuelta de otra cosa no deja a nadie sin su «No llegó»; ya decidida, no se abre otra vez.
    const ayuda = (z, reason, st) => q(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, wants, body, status, resolved_at) select 'H-' || nextval('help_request_number_seq'), id, business_id, city_id, user_id, $2, 'devolver', 'Una queja de antes', $3, case when $3 = 'resolved' then now() end from operations where number = $1`, [z, reason, st]);
    const hr = async (z) => (await q(`select h.reason || '|' || h.status || '|' || (select count(*) from queue_items q where q.subject_kind = 'help_request' and q.subject_id = h.id::text and q.status = 'open') as e from help_requests h join operations o on o.id = h.operation_id where o.number = $1`, [z])).rows[0].e;
    x = await h({ min: -50, paso: 'camino' }); await ayuda(x, 'tarde', 'resolved'); r = await cl(x, 'nollego'); ok(r.ok && (await hr(x)) === 'nollego|escalated|1', '«No llegó» con una ayuda ya resuelta: llega al equipo', [r, await hr(x)]);
    ok(!(await cl(x, 'nollego')).ok, 'con el reclamo abierto, no se pide otra vez');
    x = await h({ min: -50, paso: 'camino' }); await ayuda(x, 'nollego', 'resolved'); ok(!(await cl(x, 'nollego')).ok && (await hr(x)) === 'nollego|resolved|0', 'un «no llegó» ya decidido no se abre otra vez');
    x = await h({ min: -4000, paso: 'camino' }); await ayuda(x, 'nollego', 'resolved'); await q(`update payments set status = 'refunded', refunded_cents = amount_cents where operation_id = (select id from operations where number = $1)`, [x]); await barre(); await barre();
    ok((await E(x)).startsWith('cancelled|equipo|') && de(x, 'viaje_bien') === 0 && de(x, 'viaje_cerrado') === 0, 'el equipo devolvió todo: queda cancelado, no «Llegaste», y no se pregunta', await E(x));
    for (const [reason, queda] of [['inseguro', 'escalated'], ['equipaje', 'open'], ['cobro', 'resolved']]) {
      x = await h({ min: -20, paso: 'camino' });
      await q(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, wants, body, status) select 'H-' || nextval('help_request_number_seq'), id, business_id, city_id, user_id, $2, 'devolver', 'Prueba de una queja abierta', $3 from operations where number = $1`, [x, reason, queda === 'escalated' ? 'escalated' : 'open']);
      r = await VJ.negocioCancela(VN, x, 'Se dañó la van', yo, true); y = (await q(`select h.status from help_requests h join operations o on o.id = h.operation_id where o.number = $1`, [x])).rows[0].status;
      ok(r.ok && y === queda, `el negocio cancela con una queja «${reason}» abierta: queda ${queda}`, [r, y]);
    }
    x = await h({ b: CJ, k: 'caja', min: -20000, paso: 'recogida' }); y = await AYU.ayudaDeCita(yo, x); ok(y.puede, 'la caja recogida, también a las dos semanas', y);

    console.log('13 · Lo que se quedó a medias');
    for (const [razon, por, t] of [['no_llego', 'user', 'biz_viaje_nollego'], ['negocio', 'business', 'viaje_neg_cx'], ['a_tiempo', 'user', 'viaje_cx'], ['gracia', 'user', 'viaje_cx']]) {
      x = await h({ min: 60 }); await q(`update operations set status = 'cancelled', cancel_reason = $2, cancelled_by = $3, cancelled_at = now() - interval '6 minutes' where number = $1`, [x, razon, por]); await barre(); await barre();
      ok((await E(x)) === `cancelled|${razon}|10000|1` && de(x, t) === 1, `${razon}: guardado sin devolver, el barrido lo devuelve una vez`, await E(x));
    }
    x = await h({ min: 60 }); await q(`update operations set status = 'cancelled', cancel_reason = 'negocio', cancelled_by = 'business', cancelled_at = now() - interval '1 minute' where number = $1`, [x]); await barre(); ok((await E(x)).endsWith('|0|0'), 'recién cancelado no se toca: lo está pidiendo quien canceló');
    // Canceló tarde ($100, la mitad es $50) con otra devolución de $30 en camino: faltan $20, y salen solas al terminar la otra.
    const tarde = async (nota) => { const z = await h({ min: 600 }), id = (await q(`select id from operations where number = $1`, [z])).rows[0].id;
      await q(`update operations set status = 'cancelled', cancel_reason = 'tarde', cancelled_by = 'user', cancelled_at = now() - interval '6 minutes', details = details || '{"cobroMitad":5000}' where id = $1`, [id]);
      await q(`insert into refunds (payment_id, amount_cents, reason, idem_key, status, initiated_by) select id, 3000, 'Prueba', 'otra-' || $1::text, 'pending', 'admin' from payments where operation_id = $1::bigint`, [id]);
      const al = (await q(`insert into money_alerts (kind, subject_id, amount_cents, detail) values ('refund_stuck', 'cancelacion:vcx-' || $1::text, 2000, '{"es":"x","en":"x"}') returning id`, [z])).rows[0].id;
      if (nota) await q(`insert into money_alert_notes (alert_id, action, staff_id, note) values ($1, 'me_hago_cargo', $2, 'La miro')`, [al, yo]);
      const de2 = async () => (await q(`select p.refunded_cents || '|' || (select count(*) from refunds r where r.payment_id = p.id and r.idem_key like 'vcx-%') || '|' || (select count(*) from money_alert_notes n where n.alert_id = $2 and n.action = 'resuelta_sola') as e from payments p where p.operation_id = $1`, [id, al])).rows[0].e;
      const acaba = () => q(`with r as (update refunds set status = 'done', done_at = now() where idem_key = 'otra-' || $1::text returning payment_id) update payments p set refunded_cents = 3000, status = 'partially_refunded' from r where p.id = r.payment_id`, [id]);
      return { de2, acaba }; };
    { const t1 = await tarde(false); await barre(); const a1 = await t1.de2(); await t1.acaba(); await barre(); await barre(); const a2 = await t1.de2(); ok(a1 === '0|0|0' && a2 === '5000|1|1', 'tarde con otra en camino: el resto sale solo, una vez, y el negocio se queda su mitad', [a1, a2]);
      const t2 = await tarde(true); await t2.acaba(); await barre(); ok((await t2.de2()) === '3000|0|0', 'si alguien del equipo ya la tomó, la lleva esa persona', await t2.de2()); }
    await C.query('rollback');

    console.log('13 · A la vez, gana uno');
    const P = new Pool({ connectionString: ENT.DBURL, max: 8 }), tx = async (f) => { const c = await P.connect(); try { await c.query('begin'); const r = await f(c); await c.query('commit'); return r; } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); } };
    const LP = app({ db: () => P, tx }), W = LP('viajes'), qp = (t, p) => P.query(t, p), hp = (o) => hacer(qp, yo, o); const mias = [];
    try {
      for (let i = 0; i < 6; i++) {
        x = await hp({ min: -45 }); mias.push(x); const [a, b] = await Promise.all([W.viajeCliente(yo, x, 'nollego'), W.pasoViaje(VN, x, 'salio', yo)]), e = await est(qp, x);
        if (!((e === 'cancelled|no_llego|10000|1' && a.ok && !b.ok) || (e === 'confirmed||0|0' && b.ok))) throw new Error('ASSERT no llegó contra salió ' + JSON.stringify([a, b, e]));
        x = await hp({ min: -45 }); mias.push(x); const R = await Promise.all([W.viajeCliente(yo, x, 'nollego'), W.negocioCancela(VN, x, 'No pudimos ir', yo, true), W.viajeCliente(yo, x, 'llegue'), W.viajeCliente(yo, x, 'nollego')]), e2 = await est(qp, x);
        if (R.filter((z) => z.ok).length !== 1 || !/^(cancelled\|(no_llego|negocio)\|10000\|1|done\|\|0\|0)$/.test(e2)) throw new Error('ASSERT cuatro a la vez ' + JSON.stringify([R, e2]));
      }
      ok(true, '«no llegó» contra «Salió», y contra cancelar, «Llegué bien» y otro «no llegó», seis veces: gana uno y una sola devolución');
    } finally { await qp(`update operations set status = 'expired', user_id = user_id where number = any ($1) and status = 'confirmed'`, [mias]); await P.end(); }
    console.log('VIAJE-SALIDAS en verde');
  } finally { await C.query('rollback').catch(() => undefined); await C.end(); }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
