// 23 dic (Hogar H-1b; reglas 1 a 5 y 9 de docs/diseno/plan/plazo-del-negocio.md) · La cuenta del plazo que tiene un negocio para contestar, en la base y con hora fija (0596 y 0597):
//   1. plazo_negocio: el local cerrado, varios tramos, cruce de medianoche, las 24 horas de las dos formas, días especiales, feriado, temporada, vacaciones, «Cerrar por hoy», cierre temporal,
//      los dos cambios de hora, sin horario, y las horas en que los avisos callan.   2. plazo_cita: el tope por la hora de la cita y las 144 horas desde el envío.
//   3. Lo que nunca puede pasar: nulo, infinito, cero, pasado del tope. Con horarios y horas al azar.   4. Al cambiar el horario el plazo solo se alarga (al confirmar la transacción).
// Todo en transacciones que se deshacen: no deja nada. Uso: node pruebas/e2e/plazo-negocio.cjs
const ENT = require('../lib/entorno.cjs');
const path = require('path'), { hoyCiudad } = require('../lib/hoy-ciudad.cjs');
const { Client } = require(path.join(ENT.RAIZ, 'apps/web/node_modules/pg'));
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d).slice(0, 400)}`); } };
const TZ = 'America/New_York', BIZ = 'plz-prueba-' + Date.now().toString(36);

(async () => {
  const C = new Client({ connectionString: ENT.DBURL }); await C.connect();
  const q = (t, p) => C.query(t, p), v1 = async (t, p) => (await q(t, p)).rows[0];
  /* El horario: { día: tramos }. sem = de lunes a viernes; todos = los siete. */
  const horario = async (h) => { await q('delete from business_hours where business_id = $1', [BIZ]); for (const [d, r] of Object.entries(h)) await q(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, true, $3::jsonb)`, [BIZ, Number(d), JSON.stringify(r)]); };
  const sem = (...r) => horario(Object.fromEntries([1, 2, 3, 4, 5].map((d) => [d, r]))), todos = (...r) => horario(Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, r])));
  const especial = (kind, a, b, closed, r = []) => q(`insert into special_hours (business_id, kind, date_from, date_to, closed, ranges) values ($1, $2, $3, $4, $5, $6::jsonb)`, [BIZ, kind, a, b, closed, JSON.stringify(r)]);
  const sinEspeciales = () => q('delete from special_hours where business_id = $1', [BIZ]);
  const L = (x) => (x == null ? null : `${x}`);
  const cuenta = async (desde, min, o = {}) => {
    const r = await v1(`select to_char(z.vence at time zone '${TZ}', 'YYYY-MM-DD HH24:MI') as vence, to_char(z.abre at time zone '${TZ}', 'YYYY-MM-DD HH24:MI') as abre, z.abiertos_min as min, z.con_horario as hor
      from plazo_negocio($1, $2::timestamp at time zone '${TZ}', $3, $4::timestamp at time zone '${TZ}', $5::timestamp at time zone '${TZ}', $6) z`, [BIZ, desde, min, L(o.tope), L(o.piso), !!o.despierto]);
    return r;
  };
  const caso = async (m, desde, min, espera, o = {}) => { const r = await cuenta(desde, min, o); ok(Object.entries(espera).every(([k, v]) => r[k] === v), `${m}: vence ${r.vence}${r.abre ? `, cuenta desde ${r.abre}` : ', sin apertura en 14 días'}`, { espera, r }); };
  try {
    await q('begin');
    await q(`insert into businesses (id, city_id, category_id, name, status, modules_on) values ($1, 'hzl', 'NEG-AUTO', 'Plazo de prueba', 'active', '{svc,citas}')`, [BIZ]);

    console.log('1 · Solo cuenta con el local abierto');
    await sem(['08:00', '17:00']);
    await caso('miércoles 9 PM, abre 8 a 5', '2027-01-06 21:00', 120, { vence: '2027-01-07 10:00', abre: '2027-01-07 08:00' });
    await caso('miércoles 10 AM, abierto: como por reloj', '2027-01-06 10:00', 120, { vence: '2027-01-06 12:00', abre: '2027-01-06 10:00' });
    await caso('viernes 4:30 PM: la media hora de hoy y el resto, el lunes', '2027-01-08 16:30', 120, { vence: '2027-01-11 09:30', abre: '2027-01-08 16:30' });
    await caso('domingo cerrado: el lunes', '2027-01-10 10:00', 120, { vence: '2027-01-11 10:00', abre: '2027-01-11 08:00' });
    await caso('la cita es a las 8 AM: ningún minuto abierto antes', '2027-01-06 21:00', 120, { vence: '2027-01-07 08:00', min: 0 }, { tope: '2027-01-07 08:00' });
    await caso('la cita es a las 8:20 AM: 20 minutos', '2027-01-06 21:00', 120, { vence: '2027-01-07 08:20', min: 20 }, { tope: '2027-01-07 08:20' });
    await caso('24 horas pedidas el sábado: 4 horas abiertas, el lunes', '2027-01-09 17:00', 240, { vence: '2027-01-11 12:00' }, { piso: '2027-01-10 17:00' });
    await caso('24 horas pedidas el martes: el miércoles a la misma hora', '2027-01-05 10:00', 240, { vence: '2027-01-06 10:00' }, { piso: '2027-01-06 10:00' });
    await especial('holiday', '2027-01-07', '2027-01-07', true);
    await caso('el jueves es un feriado que marcó: el viernes', '2027-01-06 21:00', 120, { vence: '2027-01-08 10:00' });
    await especial('own', '2027-01-08', '2027-01-08', false, [['12:00', '13:00']]);
    await caso('y el viernes solo abre de 12 a 1: sigue el lunes', '2027-01-06 21:00', 120, { vence: '2027-01-11 09:00', abre: '2027-01-08 12:00' });
    await sinEspeciales(); await especial('vacation', '2027-01-06', '2027-02-06', true);
    await caso('vacaciones de un mes, sin tope: 14 días, y dice que no abre', '2027-01-06 21:00', 120, { vence: '2027-01-20 21:00', abre: null, hor: true });
    await caso('vacaciones de un mes, con tope: el tope', '2027-01-06 21:00', 120, { vence: '2027-01-09 09:00', abre: null, min: 0 }, { tope: '2027-01-09 09:00' });
    await sinEspeciales(); await especial('season', '2027-01-11', '2027-03-06', false);
    await caso('abre por temporada desde el lunes 11', '2027-01-06 21:00', 120, { vence: '2027-01-11 10:00' });
    await sinEspeciales(); await q(`update businesses set closed_on = '2027-01-06' where id = $1`, [BIZ]);
    await caso('«Cerrar por hoy», miércoles 10 AM: el jueves', '2027-01-06 10:00', 120, { vence: '2027-01-07 10:00', abre: '2027-01-07 08:00' });
    await q('update businesses set closed_on = null where id = $1', [BIZ]);
    await todos(['08:00', '17:00']);
    await q(`update businesses set temp_closed_until = now() + interval '3 days' where id = $1`, [BIZ]);
    const t = await v1(`select z.abre = (((now() + interval '3 days') at time zone '${TZ}')::date + 1 + time '08:00') at time zone '${TZ}' as bien from plazo_negocio($1, now(), 120) z`, [BIZ]);
    ok(t.bien, 'cierre temporal de 3 días: cuenta desde que abre el día después');
    await q('update businesses set temp_closed_until = null where id = $1', [BIZ]);
    await todos(['08:00', '12:00'], ['14:00', '18:00']);
    await caso('dos tramos, 11:30 AM: sigue después de comer', '2027-01-06 11:30', 120, { vence: '2027-01-06 15:30' });
    await todos(['08:00', '12:00'], ['11:00', '13:00']);
    await caso('dos tramos que se pisan no suman doble', '2027-01-06 07:00', 300, { vence: '2027-01-06 13:00' });
    await todos(['18:00', '02:00']);
    await caso('cierra a las 2 AM, viernes 11:30 PM', '2027-01-08 23:30', 120, { vence: '2027-01-09 01:30' });
    await caso('sábado 1:30 AM: sigue abierto desde anoche', '2027-01-09 01:30', 120, { vence: '2027-01-09 19:30', abre: '2027-01-09 01:30' });
    for (const [n, r] of [['00:00–23:59', ['00:00', '23:59']], ['00:00–00:00', ['00:00', '00:00']]]) { await todos(r); await caso(`24 horas guardadas ${n}: por reloj`, '2027-01-06 23:00', 120, { vence: '2027-01-07 01:00', abre: '2027-01-06 23:00', hor: true }); }
    await caso('24 horas, la noche que adelanta el reloj: 2 horas de verdad', '2027-03-14 01:30', 120, { vence: '2027-03-14 04:30' });
    ok((await v1(`select extract(epoch from vence - '2027-11-07 04:30Z'::timestamptz) / 60 as m from plazo_negocio($1, '2027-11-07 04:30Z', 120)`, [BIZ])).m == 120, '24 horas, la noche que atrasa el reloj: 2 horas de verdad');
    await todos(['08:00', '17:00']);
    await caso('sábado 9 PM antes de adelantar el reloj', '2027-03-13 21:00', 120, { vence: '2027-03-14 10:00' });
    await caso('sábado 9 PM antes de atrasarlo', '2027-11-06 21:00', 120, { vence: '2027-11-07 10:00' });
    await horario({});
    await caso('sin horario: por reloj', '2027-01-06 21:00', 120, { vence: '2027-01-06 23:00', hor: false });
    ok((await q(`select * from plazo_negocio('no-existe', '2027-01-06 21:00Z', 120)`)).rows[0]?.vence, 'un negocio que no existe: una fila, con plazo');

    console.log('2 · Las horas en que los avisos callan (citas)');
    const D = { despierto: true };
    await caso('sin horario, 9 PM', '2027-01-06 21:00', 120, { vence: '2027-01-07 08:00' }, D);
    await caso('sin horario, 10 AM', '2027-01-06 10:00', 120, { vence: '2027-01-06 12:00' }, D);
    await todos(['00:00', '23:59']);
    await caso('24 horas, 11 PM', '2027-01-06 23:00', 120, { vence: '2027-01-07 09:00', abre: '2027-01-07 07:00' }, D);
    await caso('24 horas, 3 AM', '2027-01-06 03:00', 120, { vence: '2027-01-06 09:00' }, D);
    await caso('24 horas, 9 PM y la cita a las 7:30 AM: hora y media', '2027-01-06 21:00', 120, { vence: '2027-01-07 07:30', min: 90 }, { ...D, tope: '2027-01-07 07:30' });
    await todos(['18:00', '02:00']); await caso('de 6 PM a 2 AM, viernes 11:30 PM', '2027-01-08 23:30', 120, { vence: '2027-01-09 20:00' }, D);
    await todos(['05:00', '13:00']); await caso('abre a las 5: nunca antes de las 7', '2027-01-08 04:00', 120, { vence: '2027-01-08 09:00', abre: '2027-01-08 07:00' }, D);
    await todos(['22:00', '06:00']); await caso('solo abre de noche: 14 días', '2027-01-08 12:00', 120, { vence: '2027-01-22 12:00', abre: null }, D);

    console.log('3 · Los topes de una cita');
    await todos(['08:00', '17:00']);
    const deCita = async (m, envio, hora, pide, espera, fijo = 'tope') => { const r = await v1(`select to_char(${fijo} at time zone '${TZ}', 'YYYY-MM-DD HH24:MI') as x from plazo_cita($1, $3::timestamp at time zone '${TZ}', $2::timestamp at time zone '${TZ}', $4::timestamp at time zone '${TZ}', $4::timestamp at time zone '${TZ}')`, [BIZ, envio, hora, pide]); ok(r.x === espera, `${m}: ${r.x}`, { espera, r }); };
    await deCita('una hora antes de la cita', '2027-01-06 10:00', '2027-01-06 15:00', '2027-01-06 10:00', '2027-01-06 14:00');
    await deCita('pedida 90 minutos antes: media hora', '2027-01-06 10:00', '2027-01-06 11:30', '2027-01-06 10:00', '2027-01-06 10:30');
    await deCita('pedida 40 minutos antes: media hora', '2027-01-06 10:00', '2027-01-06 10:40', '2027-01-06 10:00', '2027-01-06 10:30');
    await deCita('pedida 20 minutos antes: hasta su hora', '2027-01-06 10:00', '2027-01-06 10:20', '2027-01-06 10:00', '2027-01-06 10:20');
    await deCita('para dentro de dos semanas: 144 horas', '2027-01-06 10:00', '2027-01-19 15:00', '2027-01-06 10:00', '2027-01-12 10:00');
    await deCita('movida al quinto día: el mismo tope, desde que se envió', '2027-01-06 10:00', '2027-01-19 15:00', '2027-01-11 10:00', '2027-01-12 10:00');
    await deCita('sin hora elegida todavía: 144 horas', '2027-01-06 10:00', null, '2027-01-06 10:00', '2027-01-12 10:00');
    await deCita('las horas salen de la política del negocio (2 de fábrica)', '2027-01-06 21:00', '2027-01-19 15:00', '2027-01-06 21:00', '2027-01-07 10:00', 'vence');
    await q(`insert into booking_policies (business_id, expires_h) values ($1, 5) on conflict (business_id) do update set expires_h = 5`, [BIZ]);
    await deCita('y si puso 5, son 5', '2027-01-06 21:00', '2027-01-19 15:00', '2027-01-06 21:00', '2027-01-07 13:00', 'vence');
    // Regla 5 · 24 h o más: esas horas de reloj desde que se pidió y, si es más tarde, 4 con el local abierto.
    const pol = (h) => q(`insert into booking_policies (business_id, expires_h) values ($1, $2) on conflict (business_id) do update set expires_h = $2`, [BIZ, h]);
    const LEJOS = '2027-01-28 15:00'; await pol(48);
    await deCita('48 h pedidas un miércoles: 48 de reloj', '2027-01-06 10:00', LEJOS, '2027-01-06 10:00', '2027-01-08 10:00', 'vence');
    await deCita('48 h con la cita al otro día: una hora antes de la cita', '2027-01-06 10:00', '2027-01-07 15:00', '2027-01-06 10:00', '2027-01-07 14:00', 'vence');
    await horario(Object.fromEntries([1, 2, 3, 4, 5, 6].map((d) => [d, [['08:00', '17:00']]]))); await pol(24);
    await deCita('24 h pedidas el sábado al cerrar, domingo cerrado: el lunes, 4 h después de abrir', '2027-01-09 17:00', LEJOS, '2027-01-09 17:00', '2027-01-11 12:00', 'vence');
    const conH = async (desde, h) => v1(`select to_char(vence at time zone '${TZ}', 'YYYY-MM-DD HH24:MI') as x, horas from plazo_cita($1, '${LEJOS}'::timestamp at time zone '${TZ}', $2::timestamp at time zone '${TZ}', $3::timestamp at time zone '${TZ}', $2::timestamp at time zone '${TZ}', $4)`, [BIZ, '2027-01-09 17:00', desde, h]);
    let H = await conH('2027-01-11 08:00', null); ok(H.x === '2027-01-11 12:00' && H.horas === 24, `las 24 h de reloj van desde que se pidió, no desde que abre: ${H.x}`, H);
    H = await conH('2027-01-11 08:00', 2); ok(H.x === '2027-01-11 10:00' && H.horas === 2, `una solicitud enviada con 2 h sigue con 2 aunque el negocio ahora tenga 24: ${H.x}`, H);
    await pol(23); await deCita('23 h: con el local abierto, como las demás de menos de 24', '2027-01-11 08:00', LEJOS, '2027-01-11 08:00', '2027-01-13 13:00', 'vence');
    await todos(['08:00', '17:00']); await pol(2);

    console.log('4 · Nunca nulo, infinito, cero ni pasado del tope');
    let malos = [], n = 0;
    const HOR = [{}, { 1: [['08:00', '17:00']] }, { 0: [['00:00', '23:59']], 3: [['00:00', '00:00']] }, { 2: [['20:00', '04:00']], 6: [['22:00', '06:00']] }, { 5: [['09:00', '09:15']] }, { 1: [['07:00', '08:00'], ['07:30', '24:00']] }];
    for (const h of HOR) {
      await horario(h);
      const R = (await q(`select d.t as desde, m.m as min, p.tope, z.* from generate_series('2027-03-10 00:13Z'::timestamptz, '2027-03-17 00:00Z', interval '7 hours 11 minutes') d(t), unnest(array[10, 120, 2880]) m(m),
          lateral (values (null::timestamptz), (d.t + interval '7 minutes'), (d.t + interval '144 hours')) p(tope), lateral unnest(array[true, false]) s(s), lateral plazo_negocio($1, d.t, m.m, p.tope, null, s.s) z`, [BIZ])).rows;
      n += R.length; malos.push(...R.filter((r) => !(r.vence instanceof Date) || !Number.isFinite(+r.vence) || r.vence <= r.desde || r.vence - r.desde > 15.1 * 864e5 || (r.tope && r.vence > r.tope) || (r.abre && r.abre < r.desde) || (r.tope && !(r.abiertos_min >= 0))));
    }
    ok(n > 2000 && !malos.length, `${n} cuentas con seis horarios: todas con su plazo, después de pedir y dentro del tope`, malos.slice(0, 2));
    await q('rollback');

    console.log('5 · Si cambia el horario, el plazo solo se alarga');
    await q('begin');
    await q(`insert into businesses (id, city_id, category_id, name, status, modules_on) values ($1, 'hzl', 'NEG-AUTO', 'Plazo de prueba', 'active', '{svc,citas}')`, [BIZ]);
    // Los disparadores son diferidos: «al confirmar» se imita con set constraints immediate, que corre lo pendiente ahí mismo.
    const alConfirmar = async () => { await q('set constraints all immediate'); await q('set constraints all deferred'); };
    await todos(['00:00', '23:59']); await alConfirmar();
    const uid = (await v1(`select id from users limit 1`)).id;
    const poner = async (o = {}) => (await v1(`insert into operations (number, kind, city_id, business_id, user_id, status, status_detail, scheduled_at, sent_at, respond_by, answer_from, details, pay_mode, client_key, is_test, answer_h)
      values ('C-' || nextval('operations_appt_seq'), 'appointment', 'hzl', $1, $2, $3, $4, now() + interval '9 days', now() + $5::interval, now() + $6::interval, now() + $5::interval, '{}', 'local', gen_random_uuid(), true, $7) returning id::text`,
      [BIZ, uid, o.st ?? 'pending', o.detail ?? null, o.envio ?? '-1 hour', o.vence ?? '1 hour', o.h === undefined ? 2 : o.h])).id;
    const lee = async (id) => v1(`select status, respond_by, answer_from, sent_at from operations where id = $1::bigint`, [id]);
    const viva = await poner(), vencida = await poner({ vence: '-1 minute' }), seg = await poner({ detail: 'seg' }), conf = await poner({ st: 'confirmed' }), casi = await poner({ envio: '-143 hours' });
    const A = Object.fromEntries(await Promise.all([viva, vencida, seg, conf, casi].map(async (id) => [id, await lee(id)])));
    // El negocio sube su plazo a 48 h y guarda el mismo horario: lo ya enviado sigue con las horas con que se envió. De aquí en adelante todo corre con esas 48 puestas.
    const otraVez = () => q(`select set_config('tolatino.plazos_horario', '', true)`); // la marca es de cada transacción: aquí es una sola
    await q('savepoint subir'); await q(`insert into booking_policies (business_id, expires_h) values ($1, 48) on conflict (business_id) do update set expires_h = 48`, [BIZ]);
    const sinH = await poner({ h: null }), B0 = await lee(sinH);
    await otraVez(); await todos(['00:00', '23:59']); await alConfirmar();
    const iguales = async (id) => +(await lee(id)).respond_by <= Math.max(+A[id].respond_by, +(await v1(`select vence from plazo_negocio($1, now() - interval '1 hour', 120, null, null, true)`, [BIZ])).vence);
    ok(await iguales(viva), 'sube el plazo a 48 h y guarda el mismo horario: la ya enviada con 2 h no se alarga a 48', await lee(viva));
    ok(+(await lee(sinH)).respond_by === +B0.sent_at + 48 * 36e5, 'una de antes, sin sus horas guardadas, usa las del negocio');
    // La que el cliente movió: su plazo corre desde que la movió, también al alargar.
    await q('savepoint movida'); const mov = await poner({ envio: '-5 hours' }); await q(`insert into operation_events (operation_id, kind, actor, at) values ($1::bigint, 'changed', 'user', now() - interval '10 minutes')`, [mov]);
    await otraVez(); await todos(['00:00', '23:59']); await alConfirmar();
    ok(+(await lee(mov)).respond_by === +(await v1(`select vence from plazo_negocio($1, now() - interval '10 minutes', 120, null, null, true)`, [BIZ])).vence, 'la que el cliente movió cuenta desde que la movió', await lee(mov));
    await q('rollback to savepoint movida'); await otraVez();
    const DIA = (k) => (new Date(hoyCiudad() + 'T12:00:00Z').getUTCDay() + k) % 7;
    await q(`update businesses set closed_on = (now() at time zone '${TZ}')::date where id = $1`, [BIZ]); await alConfirmar();
    let V = await lee(viva);
    const manana = (await v1(`select (((now() at time zone '${TZ}')::date + 1 + time '09:00') at time zone '${TZ}') as t`)).t;
    ok(+V.respond_by === +manana, '«Cerrar por hoy»: la que estaba viva vence mañana, 2 horas después de las 7', V);
    ok(+V.answer_from === +A[viva].answer_from, 'el tiempo de respuesta ya corría: no empieza otra vez');
    for (const [id, m] of [[vencida, 'la vencida no vuelve'], [seg, 'la que espera al paciente no se toca'], [conf, 'la confirmada no se toca']]) ok(+(await lee(id)).respond_by === +A[id].respond_by, m);
    const K = await lee(casi); ok(+K.respond_by <= +K.sent_at + 144 * 36e5 && +K.respond_by >= +A[casi].respond_by, 'la de hace 143 horas no pasa de las 144', K);
    await q(`update businesses set closed_on = null where id = $1`, [BIZ]); await alConfirmar();
    ok(+(await lee(viva)).respond_by === +manana, 'volver a abrir no lo acorta');
    // Como guarda el panel: borra las siete filas y las vuelve a poner, en una transacción. Cierra los próximos tres días.
    await horario(Object.fromEntries([4, 5, 6].map((k) => [DIA(k), [['08:00', '17:00']]]))); await alConfirmar();
    V = await lee(viva);
    const cuarto = (await v1(`select (((now() at time zone '${TZ}')::date + 4 + time '10:00') at time zone '${TZ}') as t`)).t;
    ok(+V.respond_by === +cuarto, 'cierra tres días: vence dos horas después de abrir el cuarto', V);
    await especial('vacation', hoyCiudad(TZ, new Date(Date.now() - 864e5)), hoyCiudad(TZ, new Date(Date.now() + 40 * 864e5)), true); await alConfirmar();
    V = await lee(viva); ok(+V.respond_by === +V.sent_at + 144 * 36e5, 'se va de vacaciones un mes: hasta las 144 horas, no más', V);
    await sinEspeciales(); await alConfirmar(); ok(+(await lee(viva)).respond_by === +V.respond_by, 'y al quitarlas, tampoco se acorta');
    await q('rollback');
    ok(!(await q('select 1 from businesses where id = $1', [BIZ])).rowCount, 'no queda nada');
  } finally { await C.query('rollback').catch(() => {}); await C.end(); }
  console.log(`${checks - fallas}/${checks}`);
  process.exit(fallas ? 1 : 0);
})().catch((e) => { console.error('✗', e); process.exit(1); });
