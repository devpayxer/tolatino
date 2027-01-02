// Seguridad · S-70 (23 dic) · ¿Ya se puede marcar? La función común contra la base de verdad (lib/ya-es-hora.ts) y su primer enganche, «Llegó · en atención» de una cita.
//   Con el reloj real, a N minutos de ahora. Para no depender de la hora a la que corre, se mira con la ciudad en una zona donde ahora es mediodía (dentro de una transacción que se deshace). Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/ya-es-hora.cjs
require('../lib/entorno.cjs');
const { lejosDeMedianoche, sql, telLibre } = require('../lib/negocio-nuevo.cjs');
const { cargarApp } = require('../lib/ts-servidor.cjs');
let n = 0; const ok = (x, m) => { if (!x) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };

(async () => {
  await lejosDeMedianoche();
  const H = cargarApp('apps/web/lib/ya-es-hora.ts'), F = cargarApp('apps/web/lib/citas-flujo.ts'), { tx } = cargarApp('apps/web/lib/db.ts');
  const BIZ = 'barberia-el-primo', tel = telLibre(), M = sql(`select id || '|' || user_id from business_members where business_id = '${BIZ}' and kind = 'owner'`).split('|');
  const U = sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ('+1${tel}', now(), 'Hora', 'Prueba', 'hzl', true) returning id`).split('\n')[0];
  const cita = (cuando) => { const num = 'C-' + (9e7 + Math.floor(Math.random() * 9e6));
    return { num, id: sql(`insert into operations (number, kind, business_id, user_id, city_id, status, scheduled_at, duration_min, member_id, subtotal_cents, total_cents, deposit_cents, service_fee_cents, small_order_fee_cents, pay_mode, client_key, details, sent_at, confirmed_at)
      values ('${num}', 'appointment', '${BIZ}', '${U}', 'hzl', 'confirmed', ${cuando}, 30, '${M[0]}', 2200, 2200, 0, 0, 0, 'local', gen_random_uuid(), '{"svc":{"es":"Corte","en":"Cut"},"para":"me"}', now(), now()) returning id`).split('\n')[0] }; };
  const en = (min) => `now() + interval '${min} minutes'`, TZ = sql(`select 'Etc/GMT' || case when h > 0 then '+' else '-' end || abs(h) from (select extract(hour from now() at time zone 'UTC')::int - 12 as h) x`).replace('GMT-0', 'GMT').replace('GMT+0', 'GMT');
  const mira = async (id, x = {}, tz = TZ) => { let r; await tx(async (c) => { await c.query(`update cities set timezone = $1 where id = 'hzl'`, [tz]); r = await H.yaEsHora(c, { op: id, paso: 'llego', que: 'hecho', ...x }); throw new Error('deshacer'); }).catch((e) => { if (e.message !== 'deshacer') throw e; }); return r; };
  const ops = []; const nueva = (...a) => { const x = cita(...a); ops.push(x.id); return x; };
  try {
    console.log('1 · «Hecho»: el margen de la categoría, el mismo día');
    const a = nueva(en(110)), b = nueva(en(130)), c = nueva(en(-5));
    let r = await mira(a.id); ok(r.vale && r.antes && !r.conSi, 'a 110 minutos (margen de Belleza: 2 h): ya se puede');
    r = await mira(b.id); ok(!r.vale && r.puedeProponer && /^Todavía es temprano: se puede marcar desde las \d/.test(r.msg.es) && /^It is still early: you can mark it from \d/.test(r.msg.en), `a 130 minutos no: «${r.msg?.es}»`);
    r = await mira(c.id); ok(r.vale && !r.antes, 'pasada la hora: sí');
    const m0 = sql(`select extract(hour from now() at time zone '${TZ}') * 60 + extract(minute from now() at time zone '${TZ}')`) | 0, hoy = sql(`select (now() at time zone '${TZ}')::date`), D = (k) => sql(`select (now() at time zone '${TZ}')::date + ${k}`);
    r = await mira(a.id, { cuando: { ymd: D(1), m: 30 } }); ok(!r.vale && /mañana a las 12 AM/.test(r.msg.es), 'mañana a las 12:30 AM: se abre a medianoche, nunca el día antes');
    r = await mira(a.id, { cuando: { ymd: hoy, m: 1470 } }); ok(!r.vale && !/mañana/.test(r.msg.es), 'la noche que cruza la medianoche: 12:30 AM de la noche de hoy se abre hoy a las 10:30 PM');
    r = await mira(a.id, { cuando: { ymd: D(-1), m: 1440 + m0 + 60 } }); ok(r.vale, 'y pasada la medianoche sigue siendo la noche de ayer');

    console.log('2 · Un día sin hora (una renta)');
    ok((await mira(a.id, { cuando: { ymd: hoy, m: null } })).vale, 'el mismo día, a cualquier hora: sí');
    r = await mira(a.id, { cuando: { ymd: D(3), m: null } }); ok(!r.vale && /desde el \d+ (?:ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic) a las 12 AM/.test(r.msg.es), `tres días antes no: «${r.msg?.es}»`);
    r = await mira(a.id, { que: 'falto', cuando: { ymd: hoy, m: null } }); ok(!r.vale && /mañana/.test(r.msg.es), '«no llegó» solo cuando ese día termina'); ok((await mira(a.id, { que: 'falto', cuando: { ymd: D(-1), m: null } })).vale, 'ayer: ya');

    console.log('3 · «Falto»: nunca antes de la hora, ni con su sí');
    r = await mira(a.id, { que: 'falto' }); ok(!r.vale && !r.puedeProponer, 'a 110 minutos no, y no se puede proponer'); ok((await mira(c.id, { que: 'falto' })).vale, 'pasada la hora: sí');

    console.log('4 · La hora es la del lugar');
    // Con la ciudad 6 horas más al este, el mismo instante es otra hora allá: el mismo día sin hora sigue abierto, y lo que faltaba dice la hora de allá.
    const E6 = sql(`select 'Etc/GMT' || case when h > 0 then '+' else '-' end || abs(h) from (select extract(hour from now() at time zone 'UTC')::int - 18 as h) x`).replace('GMT-0', 'GMT').replace('GMT+0', 'GMT');
    const aqui = (await mira(b.id)).msg.es, alla = (await mira(b.id, {}, E6)).msg.es; ok(/desde las 12(:\d\d)? PM|desde las 1(:\d\d)? PM/.test(aqui) && /desde las [67](:\d\d)? PM/.test(alla), `la misma cita: aquí «${aqui.slice(-12)}», allá «${alla.slice(-12)}»`);

    console.log('5 · Adelantar: lo propone el negocio y lo decide la persona');
    const det = { es: 'Con tu sí empieza antes.', en: 'With your yes it starts early.' }, d = nueva(en(400)), P = (x = {}) => tx((k) => H.proponerAdelanto(k, { op: d.id, paso: 'llego', que: 'hecho', detalle: det, actorId: M[1], ...x }));
    const p1 = await P(); ok(p1.ok, 'se propone'); ok(!(await P()).ok, 'una sola vez');
    r = await mira(d.id); ok(!r.vale && r.pedido === 'open' && !r.puedeProponer && /esperas el sí/.test(r.msg.es), 'sin su respuesta no se marca');
    ok((await H.adelantoAbierto(d.id, U)).detalle.es === det.es && (await H.adelantoAbierto(d.id, M[1])) === null, 'la persona ve qué le piden; nadie más');
    const C = (x) => tx((k) => H.contestarAdelanto(k, { id: p1.id, op: d.id, userId: U, si: true, viva: true, ...x }));
    ok(!(await C({ userId: M[1] })).ok && !(await C({ viva: false })).ok, 'no contesta otra persona, ni si la operación ya no está viva');
    const dos = await Promise.all([C({}), C({ si: false })]); ok(dos.filter((x) => x.ok).length === 1, 'dos respuestas a la vez: vale una');
    { const v = nueva(en(400)), q = await tx((k) => H.proponerAdelanto(k, { op: v.id, paso: 'llego', que: 'hecho', detalle: det, actorId: M[1] })); sql(`update operations set scheduled_at = scheduled_at + interval '1 day' where id = ${v.id}`);
      ok((await H.adelantoAbierto(v.id, U)) === null && !(await C({ id: q.id, op: v.id })).ok, 'si la cita cambió de hora, el pedido viejo ya no se ve ni se contesta'); }
    sql(`update early_requests set status = 'accepted' where id = ${p1.id}`); r = await mira(d.id); ok(r.vale && r.conSi, 'con su sí ya se puede');
    ok(!(await mira(d.id, { que: 'falto' })).vale && !(await mira(d.id, { paso: 'entrego' })).vale, 'su sí no vale para «no llegó» ni para otro paso');
    sql(`update operations set scheduled_at = scheduled_at + interval '1 minute' where id = ${d.id}`); ok(!(await mira(d.id)).vale, 'si la hora cambia, hay que pedirlo otra vez');
    const e = nueva(en(400)), p2 = await tx((k) => H.proponerAdelanto(k, { op: e.id, paso: 'llego', que: 'hecho', detalle: det, actorId: M[1] })); await C({ id: p2.id, op: e.id, si: false });
    r = await mira(e.id); ok(!r.vale && r.pedido === 'declined' && !r.puedeProponer, 'dijo que no: no se marca ni se le insiste');

    console.log('6 · El primer enganche: «Llegó · en atención»');
    const g = nueva(en(400)), r6 = await F.citaPaso(BIZ, g.num, 'llego', M[1]); ok(!r6.ok && /propónle otra hora/.test(r6.msg.es) && sql(`select coalesce(status_detail, '') from operations where id = ${g.id}`) === '', `horas antes no: «${r6.msg?.es}»`);
    const nl = await F.citaPaso(BIZ, nueva(en(5)).num, 'nollego', M[1]); ok(!nl.ok && /Todavía no es la hora/.test(nl.msg.es), 'cinco minutos antes, «No llegó» no');
    ok((await F.citaPaso(BIZ, nueva(en(5)).num, 'llego', M[1])).ok, 'a cinco minutos, sí');
  } finally { sql(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where id = any('{${ops.join(',')}}'::bigint[])`); }
  console.log(`\n${n} comprobaciones: ya es hora`); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
