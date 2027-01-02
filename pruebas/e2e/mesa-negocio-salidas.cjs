// 24 dic (CIT-3 y pieza A) · El restaurante propone otro día u otra hora para una mesa, confirmada o solicitud, por UNA puerta (reservas.ts › rsvProponer): desde el detalle y desde «Proponer otra hora a
// todas» (cierre-citas.ts). Con los archivos reales de apps/web/lib y la acción real del cliente contra la base de pruebas; cada caso con su propio restaurante. No necesita el servidor: el permiso «ord»
// del panel lo mira el guardián mesaSinCallejon, y la pantalla, c11-mesa-ui.cjs.
//   1. Los días y horas que se ofrecen.  2. La confirmada: proponer, aceptar lo que vio, preferir la suya, vencer, retirar.  3. La solicitud: aceptar, no, vencer, y el «Otra hora» rápido.  4. El plazo.
//   5. Qué ocupa mesa.  6. Al aceptar se mira otra vez el día.  7. Topes y una sola propuesta.  8. Dos a la vez.  9. Un día que cierra con mesas dentro.  10. Lo que ven los dos.
//   Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/mesa-negocio-salidas.cjs
const { sql, telLibre } = require('../lib/negocio-nuevo.cjs'), { cargarApp } = require('../lib/ts-servidor.cjs');
const R = cargarApp('apps/web/lib/reservas.ts'), { db } = cargarApp('apps/web/lib/db.ts'), CC = cargarApp('apps/web/lib/cierre-citas.ts');
let QUIEN = null; const AC = cargarApp('apps/web/app/(app)/reserva/[num]/acciones.ts', { 'apps/web/lib/cuenta.ts': { mismoOrigen: async () => true, yo: async () => (QUIEN ? { id: QUIEN } : null) } });
const RUN = String(Date.now()).slice(-7), TZ = 'America/New_York';
let n = 0, seq = 0;
const ok = (x, m) => { n++; if (!x) { console.log('  ✗', m); throw new Error('ASSERT ' + m); } console.log('  ✓', m); };
const uno = (q) => sql(q).split('\n')[0], j = (r) => JSON.stringify(r), bien = (r, m) => ok(r?.ok === true, `${m}${r?.ok ? '' : ': ' + j(r)}`), malo = (r, re, m) => ok(r?.ok === false && re.test(r.msg.es) && !!r.msg.en, `${m} («${r?.msg?.es ?? j(r)}»)`);
const persona = (nom) => uno(`insert into users (phone, first_name, last_name, phone_verified_at) values ('+1${telLibre()}', '${nom}', 'Mesa', now()) returning id`);
const DUENO = persona('Duena'), ANA = persona('Ana'), EVA = persona('Eva');
/* Un restaurante abierto todos los días de 11 a 23, con `mesas` mesas de 4 en el salón y una de 2 en la terraza. */
const rest = (mesas = 1, terraza = 0) => {
  const id = `mesa-sal-${RUN}-${++seq}`;
  sql(`insert into businesses (id, city_id, category_id, name, status, modules_on) values ('${id}', 'hzl', 'NEG-FOOD', 'Mesa Prueba ${RUN} ${seq}', 'active', array['rsv'])`);
  sql(`insert into business_stats_cache (business_id, plan) values ('${id}', 'pro') on conflict (business_id) do update set plan = 'pro'`);
  sql(`insert into business_members (business_id, user_id, kind, display_name, status) values ('${id}', '${DUENO}', 'owner', 'Duena', 'active') on conflict do nothing`);
  sql(`delete from business_hours where business_id = '${id}'; insert into business_hours (business_id, module, weekday, open, ranges) select '${id}', '', d, true, '[["11:00","23:00"]]'::jsonb from generate_series(0, 6) d`);
  sql(`insert into reservation_settings (business_id, areas, join_tables, max_days) values ('${id}', '{"salon":{"on":true,"t":{"2":0,"4":${mesas},"6":0,"8":0}},"terraza":{"on":${terraza > 0},"t":{"2":0,"4":${terraza},"6":0,"8":0}},"barra":{"on":false,"t":{"2":0,"4":0,"6":0,"8":0}}}'::jsonb, false, 14)`);
  return id;
};
/* Una mesa para 4 dentro de `d` días a las `h` (minutos). */
const mesa = (biz, { st = 'confirmed', d = 2, h = 1140, u = ANA, det = {} } = {}) => {
  const num = 'R-' + sql(`select nextval('operations_table_seq')`);
  sql(`insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, duration_min, party_size, details, pay_mode, respond_by, confirmed_at, client_key, sent_at, is_test)
    values ('${num}', 'table', 'hzl', '${biz}', '${u}', '${st}', ((now() at time zone '${TZ}')::date + ${d} + make_interval(mins => ${h})) at time zone '${TZ}', 90, 4, '${j({ area: 'salon', sms: true, ...det })}'::jsonb, 'none', ${st === 'pending' ? "now() + interval '30 minutes'" : 'null'}, ${st === 'confirmed' ? 'now()' : 'null'}, gen_random_uuid(), now(), true)`);
  return num;
};
const op = (x, q) => uno(`select ${q} from operations o where number = '${x}'`), est = (x) => op(x, `status || '|' || coalesce(status_detail, '')`), cuando = (x) => op(x, `((scheduled_at at time zone '${TZ}')::date - (now() at time zone '${TZ}')::date) || '|' || to_char(scheduled_at at time zone '${TZ}', 'HH24:MI')`);
const prop = (x, q) => uno(`select ${q} from change_proposals p join operations o on o.id = p.operation_id where o.number = '${x}' order by p.id desc limit 1`), abiertas = (x) => sql(`select count(*) from change_proposals p join operations o on o.id = p.operation_id where o.number = '${x}' and p.status = 'open'`);
const avisos = (x, t) => Number(sql(`select count(*) from notifications where ref_id = '${x}' and tpl = '${t}'`)), aviso = (x, t) => uno(`select body from notifications where ref_id = '${x}' and tpl = '${t}' order by id desc limit 1`), eventos = (x, k) => Number(op(x, `(select count(*) from operation_events e where e.operation_id = o.id and e.kind = '${k}')`));
const vence = (x) => sql(`update change_proposals set respond_by = now() - interval '1 minute' where status = 'open' and operation_id = (select id from operations where number = '${x}')`);
const guarda = []; const audita = async (c, x) => { guarda.push(x); await c.query('select 1'); };
const ymd = (i) => uno(`select ((now() at time zone '${TZ}')::date + ${i})::text`), hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const P = (b, x, i, m) => R.proponerMesa(b, x, { ymd: typeof i === 'number' ? ymd(i) : i, m }, DUENO, audita), Q = (b, x) => R.retirarMesa(b, x, DUENO), CX = (b, x) => R.rsvPaso(b, x, 'cancelar', DUENO, undefined, 'otro');
const si = (x, i, m, u = ANA) => R.rsvContestar(u, x, true, `${ymd(i)} ${hhmm(m)}`), suya = (x, i, m, u = ANA) => R.rsvContestar(u, x, false, `${ymd(i)} ${hhmm(m)}`), gracias = (x) => R.rsvCliente(ANA, x, 'nogracias');
const V = async (b, x) => (await R.mesaDetalle(b, x)).proponer, hay = async (b, x, i, m) => !!(await V(b, x)).dias.find((z) => z.dia === i)?.horas.includes(m);
const cierra = (z, i) => sql(`insert into reservation_blocks (business_id, day, period, area) values ('${z}', '${ymd(i)}', 'all', 'all')`);
const igual = (z, i, m) => sql(`update operations set details = details || jsonb_build_object('igual', jsonb_build_object('ymd', '${ymd(i)}', 'm', ${m})) where number = '${z}'`);
const debe = async (r, m) => { r = await r; if (!r.ok) throw new Error(`ASSERT ${m} ${j(r)}`); };

(async () => {
  let r, rs, b, x, y;
  try {
  console.log('1 · Los días y horas que se ofrecen');
  b = rest(1, 1); x = mesa(b, { d: 2, h: 1140 }); r = await V(b, x);
  // Hoy sale solo mientras le queden horas (de noche ya no): los otros 13, siempre.
  ok(r.dias.filter((z) => z.dia > 0).length === 13 && r.dias.every((z) => z.dia >= 0 && z.dia <= 13) && !(await hay(b, x, 2, 1140)) && (await hay(b, x, 2, 1170)), '14 días; su propia hora no se ofrece y media hora después sí: no se cuenta a sí misma');
  mesa(b, { d: 3, h: 1140, u: EVA }); ok(await hay(b, x, 3, 1140), 'con el salón ocupado, en la terraza'); mesa(b, { d: 3, h: 1140, u: EVA, det: { area: 'terraza' } }); ok(!(await hay(b, x, 3, 1140)) && !(await hay(b, x, 3, 1200)) && (await hay(b, x, 3, 1230)), 'con las dos ocupadas, ninguna hora que se cruce');
  cierra(b, 4); r = await V(b, x); ok(!r.dias.some((z) => z.dia === 4) && r.dias.some((z) => z.dia === 5), 'un día sin reservaciones no se ofrece');
  const otro = rest(); ok((await R.mesaDetalle(otro, x)) === null, 'otro negocio no ve nada'); malo(await P(otro, x, 5, 1080), /no existe/, 'ni propone');

  console.log('2 · La confirmada');
  b = rest(); x = mesa(b); guarda.length = 0; bien(await P(b, x, 5, 1080), 'se propone el día 5 a las 6:00 PM');
  ok(est(x) === 'confirmed|' && cuando(x) === '2|19:00' && prop(x, "p.side || '|' || p.status || '|' || (p.proposed->>'at') || '|' || (p.proposed->>'area')") === 'business|open|18:00|salon' && prop(x, "p.proposed->>'ymd'") === ymd(5) && guarda.length === 1, 'sigue confirmada a su hora, con la propuesta abierta en su día, y queda en la auditoría');
  const [, mm, dd] = ymd(5).split('-').map(Number), dia5 = `${dd} ${['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'][mm - 1]}`, a = aviso(x, 'rsv_prop'); // el mes en letras: «6 ene», no «6/1»
  ok(avisos(x, 'rsv_prop') === 1 && a.includes(`${dia5} a las 6:00 PM`) && /antes de las \d+:\d\d [AP]M/.test(a) && !/[{}]/.test(a), `aviso al cliente con el día, la hora y el plazo («${a}»)`);
  malo(await P(b, x, 6, 1080), /esperando respuesta/, 'mientras esté abierta no hay otra'); malo(await si(x, 5, 1080, EVA), /no existe/, 'otra persona no la acepta');
  malo(await si(x, 2, 1080), /ya no está/, 'la misma hora de otro día no es lo que vio'); malo(await R.rsvContestar(ANA, x, true, '18:00'), /ya no está/, 'ni la hora sin su día'); ok(cuando(x) === '2|19:00' && abiertas(x) === '1', 'y no cambia nada');
  const vis = (await R.rsvDe(ANA, x)).prop.visto; QUIEN = ANA; bien(await AC.reservaContestar(x, true, vis), 'el cliente acepta lo que vio, por su pantalla'); ok(est(x) === 'confirmed|' && cuando(x) === '5|18:00' && abiertas(x) === '0' && avisos(x, 'biz_rsv_prop_ok') === 1, 'la mesa pasa al día 5, y el restaurante lo sabe');
  malo(await si(x, 5, 1080), /ya no está/, 'dos veces no');
  x = mesa(b, { h: 720 }); await debe(P(b, x, 6, 1080), 'proponer'); bien(await AC.reservaContestar(x, false, (await R.rsvDe(ANA, x)).prop.visto), 'prefiere la suya'); ok(cuando(x) === '2|12:00' && prop(x, 'p.status') === 'declined' && avisos(x, 'biz_rsv_prop_no') === 1, 'queda como estaba, y el restaurante lo sabe');
  await debe(P(b, x, 6, 1080), 'proponer'); vence(x); malo(await si(x, 6, 1080), /ya no está/, 'vencida no se acepta'); await Promise.all([R.vencerMesas({ negocio: b }), R.vencerMesas({ negocio: b })]);
  ok(est(x) === 'confirmed|' && cuando(x) === '2|12:00' && prop(x, 'p.status') === 'expired' && avisos(x, 'biz_rsv_prop_fin') === 1, 'vencida: solo se cierra la propuesta, y avisa una vez');
  await debe(P(b, x, 6, 1080), 'proponer'); malo(await Q(otro, x), /ya no está abierta/, 'otro negocio no la retira'); bien(await Q(b, x), 'se retira'); ok(cuando(x) === '2|12:00' && abiertas(x) === '0' && avisos(x, 'rsv_prop_ret') === 1, 'sigue a su hora, y el cliente lo sabe'); malo(await si(x, 6, 1080), /ya no está/, 'retirada no se acepta');
  x = mesa(b); await debe(P(b, x, 2, 1230), 'proponer el mismo día'); ok(aviso(x, 'rsv_prop').includes('8:30 PM'), 'el mismo día también por aquí'); bien(await si(x, 2, 1230), 'aceptar'); ok(cuando(x) === '2|20:30', 'la mesa pasa a las 8:30 PM');

  console.log('3 · La solicitud');
  b = rest(); x = mesa(b, { st: 'pending' }); bien(await P(b, x, 5, 1080), 'se propone otro día'); ok(est(x) === 'change_proposed|' && prop(x, 'p.respond_by is not null') === 't' && avisos(x, 'rsv_otra') === 1 && avisos(x, 'rsv_prop') === 0 && aviso(x, 'rsv_otra').includes(`${dia5} a las 6:00 PM`) && !/[{}]/.test(aviso(x, 'rsv_otra')), `queda esperando al cliente («${aviso(x, 'rsv_otra')}»)`);
  malo(await Q(b, x), /ya no está abierta/, 'en una solicitud no se retira'); malo(await R.rsvPaso(b, x, 'confirmar', DUENO), /ya cambió/, 'ni se confirma a la hora vieja'); malo(await suya(x, 5, 1080), /ya no está/, 'no tiene hora suya con qué quedarse'); malo(await si(x, 2, 1080), /ya no está/, 'otro día del que vio, no');
  bien(await AC.reservaContestar(x, true, (await R.rsvDe(ANA, x)).alt.visto), 'el cliente acepta'); ok(est(x) === 'confirmed|' && cuando(x) === '5|18:00' && op(x, 'confirmed_at is not null') === 't' && avisos(x, 'biz_rsv_prop_ok') === 1, 'confirmada el día 5, y el restaurante lo sabe');
  x = mesa(b, { st: 'pending', d: 3 }); await debe(P(b, x, 6, 1080), 'proponer'); bien(await gracias(x), 'no, gracias'); ok(est(x) === 'cancelled|' && op(x, 'cancelled_by') === 'user' && abiertas(x) === '0', 'la solicitud se cierra, como hoy');
  x = mesa(b, { st: 'pending', d: 3 }); await debe(P(b, x, 6, 1080), 'proponer'); sql(`update change_proposals set created_at = now() - interval '3 hours' where operation_id = (select id from operations where number = '${x}')`); await R.vencerMesas({ negocio: b }); ok(est(x) === 'change_proposed|', 'a las 3 horas sigue viva: manda su plazo');
  vence(x); malo(await si(x, 6, 1080), /ya no está/, 'vencida no se acepta'); await R.vencerMesas({ negocio: b }); ok(est(x) === 'expired|' && prop(x, 'p.status') === 'expired' && avisos(x, 'rsv_alt_fin') === 1 && avisos(x, 'biz_rsv_alt_fin') === 1, 'la solicitud se cierra y avisa a los dos, una vez');
  x = mesa(b, { st: 'pending', d: 4 }); bien(await R.rsvPaso(b, x, 'otra', DUENO), '«Otra hora» rápido'); r = (await R.rsvDe(ANA, x)).alt; ok(prop(x, 'p.respond_by is null') === 't' && r.dia === 4 && r.h === 1170 && r.ymd === ymd(4), 'es del mismo día y no cambia su plazo');
  sql(`update change_proposals set created_at = now() - interval '14 minutes' where operation_id = (select id from operations where number = '${x}')`); await R.vencerMesas({ negocio: b }); ok(est(x) === 'change_proposed|', 'a los 14 minutos sigue'); sql(`update change_proposals set created_at = now() - interval '16 minutes' where operation_id = (select id from operations where number = '${x}')`); await R.vencerMesas({ negocio: b }); ok(est(x) === 'expired|', 'a los 16 vence');
  x = mesa(b, { st: 'pending', d: 7 }); await debe(R.rsvPaso(b, x, 'otra', DUENO), 'otra'); bien(await si(x, 7, 1170), 'el rápido también se acepta por la misma puerta'); ok(est(x) === 'confirmed|' && cuando(x) === '7|19:30', 'confirmada a las 7:30 PM');
  x = mesa(b, { st: 'pending', d: 8 }); sql(`update operations set respond_by = now() - interval '1 minute' where number = '${x}'`); ok((await P(b, x, 9, 1080)).ok === false && est(x) === 'expired|' && abiertas(x) === '0', 'una solicitud vencida no se propone');

  console.log('4 · El plazo');
  b = rest(); const min = (z) => Number(prop(z, `round(extract(epoch from p.respond_by - now()) / 60)`)), H = Number(uno(`select cfg_int('cita_prop_h')`)) * 60, cerca = (a1, b1) => Math.abs(a1 - b1) <= 2;
  x = mesa(b, { d: 9 }); await debe(P(b, x, 9, 1080), 'proponer'); ok(cerca(min(x), 120), 'el mismo día: 2 horas'); await debe(Q(b, x), 'retirar'); await debe(P(b, x, 10, 1080), 'proponer'); ok(cerca(min(x), H), `otro día: las de Configuración (${H / 60} h)`); await debe(Q(b, x), 'retirar');
  sql(`update operations set scheduled_at = now() + interval '90 minutes' where number = '${x}'`); await debe(P(b, x, 10, 1080), 'proponer'); ok(cerca(min(x), 75), 'nunca después de 15 minutos antes de la hora vieja');
  x = mesa(b, { d: 9, st: 'pending' }); const enUno = Number(uno(`select round(extract(epoch from (('${ymd(1)}'::date + interval '12 hours') at time zone '${TZ}') - now()) / 60)`)); if (enUno > 75) { await debe(P(b, x, 1, 720), 'proponer'); ok(cerca(min(x), Math.min(H, enUno - 15)), 'ni de 15 minutos antes de la propuesta'); }
  x = mesa(b, { d: 0, h: 0 }); sql(`update operations set scheduled_at = now() + interval '30 minutes' where number = '${x}'`); malo(await P(b, x, 5, 1200), /Falta muy poco/, 'a 30 minutos de su hora ya no se propone');

  console.log('5 · Qué ocupa mesa');
  b = rest(); y = mesa(b, { d: 9, u: EVA }); const g = async (i, m) => (await R.rsvHoras(b, i, 4, '')).grupos.flatMap((k) => k.sl).find((z) => z.h === m)?.free;
  for (const st of ['pending', 'confirmed']) {
    x = mesa(b, { st, d: 2 }); await debe(P(b, x, 5, 1080), 'proponer');
    ok(!(await hay(b, y, 5, 1080)) && !(await hay(b, y, 5, 1140)) && (await hay(b, y, 5, 1200)) && (await g(5, 1080)) === false && (await g(2, 1140)) === false, `${st}: la propuesta ocupa mesa en su día, y la suya también`);
    malo(await P(b, y, 5, 1080), /Ya no tienes mesa/, 'no se le propone a otro'); malo(await R.rsvRetener(EVA, b, 5, 1080, 4, ''), /se acaba de ocupar/, 'ni la retiene nadie'); vence(x); ok(await hay(b, y, 5, 1080), 'vencida, deja de ocupar'); await R.vencerMesas({ negocio: b }); sql(`update operations set status = 'cancelled' where number = '${x}'`);
  }
  x = mesa(b, { st: 'pending', d: 3 }); await debe(R.rsvPaso(b, x, 'otra', DUENO), 'otra'); ok((await g(3, 1260)) !== true, 'el «Otra hora» rápido también guarda la hora que propuso');

  console.log('6 · Al aceptar se mira otra vez el día');
  for (const st of ['confirmed', 'pending']) {
    b = rest(); x = mesa(b, { st }); const antes = st === 'pending' ? 'change_proposed|' : 'confirmed|'; await debe(P(b, x, 5, 1080), 'proponer'); cierra(b, 5); malo(await si(x, 5, 1080), st === 'pending' ? /ya no puede/ : /cerró esa hora/, `${st}: cerró ese día, no se acepta`); ok(est(x) === antes && cuando(x) === '2|19:00' && abiertas(x) === '1', 'y no cambia nada');
    if (st === 'pending') malo(await R.rsvCliente(ANA, x, 'aceptar'), /ya no abre/, 'tampoco por la función de la solicitud'); igual(x, 5, 1080); bien(await si(x, 5, 1080), 'si dijo que la atiende igual, sí'); ok(est(x) === 'confirmed|' && cuando(x) === '5|18:00', 'el día 5');
    x = mesa(b, { st, d: 3 }); await debe(P(b, x, 6, 1080), 'proponer'); mesa(b, { d: 6, h: 1110, u: EVA }); r = await si(x, 6, 1080); igual(x, 6, 1080); rs = await si(x, 6, 1080); ok(!r.ok && !rs.ok && cuando(x) === '3|19:00', 'sin mesa libre no se acepta, ni diciendo que la atiende igual');
    x = mesa(b, { st, d: 4 }); await debe(P(b, x, 7, 720), 'proponer'); sql(`update reservation_settings set periods = '{"almuerzo":{"on":false,"f":720,"t":930},"cena":{"on":true,"f":1050,"t":1230}}'::jsonb where business_id = '${b}'`); ok(!(await si(x, 7, 720)).ok, 'sin ese turno, no');
    x = mesa(b, { st, d: 8, h: 1080 }); await debe(P(b, x, 9, 1080), 'proponer'); sql(`update reservation_settings set min_ahead_h = 24, max_days = 7 where business_id = '${b}'`); bien(await si(x, 9, 1080), 'la anticipación y los días que ofrece no cuentan: ya la propuso');
  }
  b = rest(); x = mesa(b, { st: 'pending' }); await debe(P(b, x, 5, 1080), 'proponer'); sql(`update businesses set status = 'suspended' where id = '${b}'`); r = await si(x, 5, 1080); ok(r.ok === false && est(x) === 'change_proposed|', `con el negocio suspendido una solicitud no se confirma («${r.msg?.es}»)`);

  console.log('7 · Topes y una sola propuesta');
  b = rest(); x = mesa(b); for (const i of [4, 5, 6]) { await debe(P(b, x, i, 1080), 'proponer'); await debe(Q(b, x), 'retirar'); } malo(await P(b, x, 7, 1080), /Ya propusiste 3/, 'la cuarta no'); ok(avisos(x, 'rsv_prop') === 3, 'tres avisos, no más'); r = await V(b, x); ok(/Ya propusiste 3/.test(r.tope?.es) && !r.dias.length, 'y la pantalla lo dice');
  x = mesa(b, { d: 3 }); sql(`insert into change_proposals (operation_id, kind, proposed, side, respond_by) select id, 'time', '{"ymd":"2099-01-01","at":"18:00","party":4,"area":"salon"}'::jsonb, 'customer', now() + interval '20 minutes' from operations where number = '${x}'`); malo(await P(b, x, 7, 1080), /esperando respuesta/, 'con un cambio del cliente abierto, no'); malo(await Q(b, x), /ya no está abierta/, 'ni se retira el del cliente'); ok((await R.rsvContestar(ANA, x, true, '2099-01-01 18:00')).ok === false, 'ni el cliente acepta el suyo');
  x = mesa(b, { d: 10 }); for (const [i, m, que] of [[10, 1140, 'su misma hora'], [5, 1085, 'una hora suelta'], [5, 600, 'antes de abrir'], [20, 1080, 'más allá de sus días'], [-1, 1080, 'ayer'], ['2026-99-99', 1080, 'un día que no es'], ["1' or 1", 1080, 'un texto'], [5, NaN, 'una hora que no es']]) { r = await P(b, x, i, m); if (r.ok) throw new Error('ASSERT ' + que); } ok(abiertas(x) === '0', 'su misma hora, una hora suelta, antes de abrir, fuera de sus días o un valor raro: no');
  sql(`update operations set status_detail = 'seated' where number = '${x}'`); malo(await P(b, x, 5, 1080), /ya cambió/, 'sentados, no se propone');
  x = mesa(b, { d: 11 }); await debe(P(b, x, 8, 1200), 'proponer'); bien(await CX(b, x), 'el restaurante cancela con la propuesta abierta'); ok(est(x) === 'cancelled|' && abiertas(x) === '0' && !(await si(x, 8, 1200)).ok, 'la propuesta se cierra con ella');

  console.log('8 · Dos a la vez');
  b = rest(); for (let k = 0; k < 4; k++) {
    x = mesa(b, { d: 1, h: 720 }); await debe(P(b, x, 5, 1080), 'proponer'); rs = await Promise.all(k % 2 ? [Q(b, x), si(x, 5, 1080)] : [si(x, 5, 1080), Q(b, x)]); const mueve = cuando(x) === '5|18:00';
    if (rs.filter((z) => z.ok).length !== 1 || est(x) !== 'confirmed|' || abiertas(x) !== '0' || eventos(x, 'proposal_accepted') !== (mueve ? 1 : 0) || eventos(x, 'change_withdrawn') !== (mueve ? 0 : 1)) throw new Error('ASSERT aceptar contra retirar ' + j(rs)); await debe(CX(b, x), 'cancelar');
  } ok(true, 'aceptar contra retirar, cuatro veces: gana uno');
  x = mesa(b, { d: 1 }); rs = await Promise.all([P(b, x, 6, 1080), P(b, x, 7, 1080)]); ok(rs.filter((z) => z.ok).length === 1 && abiertas(x) === '1', 'dos propuestas a la vez para una reservación: una');
  y = mesa(b, { d: 2, u: EVA, st: 'pending' }); x = mesa(b, { d: 3 }); rs = await Promise.all([P(b, x, 8, 1080), P(b, y, 8, 1080)]); ok(rs.filter((z) => z.ok).length === 1, 'la misma mesa a dos personas a la vez: una');
  x = mesa(b, { d: 4, st: 'pending' }); r = await Promise.all([P(b, x, 9, 1080), R.rsvRetener(EVA, b, 9, 1080, 4, '')]); ok(r.filter((z) => z.ok).length === 1, 'la última mesa, propuesta y pedida a la vez: una');
  x = mesa(b, { d: 12 }); await debe(P(b, x, 13, 1080), 'proponer'); rs = await Promise.all([si(x, 13, 1080), si(x, 13, 1080)]); ok(rs.filter((z) => z.ok).length === 1 && eventos(x, 'proposal_accepted') === 1, 'aceptar dos veces a la vez: una');

  console.log('9 · Un día que cierra con mesas dentro');
  b = rest(); x = mesa(b, { d: 5 }); y = mesa(b, { d: 5, h: 780, u: EVA, st: 'pending' }); cierra(b, 5); const F = await CC.porResolver(b); r = await CC.proponerTodas(b, F.map((z) => z.clave), true);
  ok(r.length === 2 && r.every((z) => z.hora && z.hora.ymd === ymd(6)) && Math.abs(r[0].hora.m - r[1].hora.m) >= 90, `«a todas»: a la confirmada y a la solicitud, el día siguiente y a horas que no se cruzan en la única mesa (${r.map((z) => z.l).join(', ')})`);
  rs = await CC.decidir(b, r.map((z) => ({ clave: z.clave, que: 'mover', hora: z.hora })), 'Ese día cerramos.', DUENO, true, async (c) => { await c.query('select 1'); }); ok(rs.length === 2 && rs.every((z) => z.ok) && est(x) === 'confirmed|' && est(y) === 'change_proposed|' && avisos(x, 'rsv_prop') === 1 && avisos(y, 'rsv_otra') === 1, `quedan propuestas y avisadas (${j(rs.map((z) => z.msg?.es ?? 'ok'))})`);
  bien(await si(x, 6, r.find((z) => z.numero === x).hora.m), 'la confirmada acepta'); bien(await si(y, 6, r.find((z) => z.numero === y).hora.m, EVA), 'la solicitud acepta'); ok(cuando(x).startsWith('6|') && cuando(y).startsWith('6|') && est(y) === 'confirmed|' && (await CC.porResolver(b)).length === 0, 'las dos pasan al día siguiente y ya no queda nada por resolver');
  x = mesa(b, { d: 7 }); await debe(P(b, x, 8, 1080), 'proponer'); await debe(Q(b, x), 'retirar'); cierra(b, 8); r = await R.primeraMesa(b, x, []); const r2 = await R.primeraMesa(b, x, [{ ymd: ymd(7), start: 1050, party: 4, area: 'salon', dur: 150 }]); ok(r.ymd === ymd(7) && r.m === 1170 && r2.ymd === ymd(7) && r2.m === 1200, 'la primera hora salta las que se cruzan con las que ya se dieron'); cierra(b, 7); r = await R.primeraMesa(b, x, []); ok(r.ymd === ymd(9), 'y los días cerrados');

  console.log('10 · Lo que ven los dos');
  b = rest(); x = mesa(b); await debe(P(b, x, 10, 1080), 'proponer'); r = await R.rsvDe(ANA, x); ok(r.st === 'ok' && r.alt === null && r.prop.dia === 10 && r.prop.ymd === ymd(10) && r.prop.h === 1080 && !!r.prop.hasta.h && !!r.prop.hasta.ymd, 'el cliente: su mesa confirmada y la propuesta con su día y su plazo');
  r = await R.mesaDetalle(b, x); ok(r.prop.dia === 10 && !r.proponer.dias.length && !r.proponer.tope && r.tl.some((z) => /otro día/.test(z.t.es) && /another day/.test(z.t.en)), 'el restaurante: lo que propuso, con su día, también en el historial; proponer otra, no');
  console.log(`\nmesa-negocio-salidas: ${n}/${n}`);
  } finally { sql(`update businesses set status = 'suspended' where id like 'mesa-sal-${RUN}-%'`); } // ninguno queda vivo
})().then(() => 0, (e) => { console.error(e.stack.split('\n').slice(0, 6).join('\n')); return 1; }).then(async (c) => { await db().end().catch(() => undefined); process.exit(c); });
