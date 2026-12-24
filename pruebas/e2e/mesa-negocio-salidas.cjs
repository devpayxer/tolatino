// 24 dic (CIT-3, pieza 3 de docs/diseno/plan/cierre-con-citas.md) · El restaurante elige otro día y hora para una mesa (solicitud o confirmada), retira esa propuesta o cancela la confirmada. Con los
// archivos reales de apps/web/lib contra la base de pruebas; cada caso con su propio restaurante. No necesita el servidor: el permiso «ord» y la pantalla no se prueban aquí.
//   1. Las horas que se ofrecen.  2. La confirmada: propuesta, aceptar otro día, decir que no, vencer, retirar.  3. La solicitud: propuesta, aceptar, no, «No hay mesa», vencer.
//   4. Qué ocupa mesa.  5. Al aceptar se vuelve a mirar el horario y la mesa.  6. Los topes y una sola propuesta de los dos lados.  7. Cancelar.  8. Las carreras.  9. Lo que ven los dos.
//   Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/mesa-negocio-salidas.cjs
const { sql, telLibre } = require('../lib/negocio-nuevo.cjs'), { cargarApp } = require('../lib/ts-servidor.cjs');
const R = cargarApp('apps/web/lib/reservas.ts'), { db } = cargarApp('apps/web/lib/db.ts'), CV = cargarApp('apps/web/lib/compa/contexto-vecino.ts');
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
const P = (b, x, i, m) => R.proponerMesa(b, x, { i, m }, DUENO, audita), Q = (b, x) => R.retirarMesa(b, x, DUENO), CX = (b, x, mot = 'Se rompió la cocina') => R.cancelarMesaNegocio(b, x, mot, DUENO), yo = (x, q, u = ANA) => R.rsvCliente(u, x, q), H = (b, x, i) => R.horasMesaNegocio(b, x, i);
const hay = (r, m) => !!r?.sl?.find((z) => z.m === m)?.free;

(async () => {
  let r, rs, b, x, y;
  try {
  console.log('1 · Las horas que se ofrecen');
  b = rest(1, 1); x = mesa(b, { d: 2, h: 1140 }); r = await H(b, x, 2);
  ok(r.dias.length === 14 && r.dias[2].off === false && !r.sl.some((z) => z.m === 1140), '14 días; su propia hora no se ofrece'); ok(hay(r, 1170) && r.sl.find((z) => z.m === 1170).area === 'salon', 'media hora después sí: no se cuenta a sí misma, y primero en su área');
  y = mesa(b, { d: 3, h: 1140, u: EVA }); r = await H(b, x, 3); ok(r.sl.find((z) => z.m === 1140).area === 'terraza', 'con el salón ocupado ofrece la terraza, y dice que es la terraza');
  mesa(b, { d: 3, h: 1140, u: EVA, det: { area: 'terraza' } }); r = await H(b, x, 3); ok(!hay(r, 1140) && !hay(r, 1200) && hay(r, 1230) && hay(r, 780), 'con las dos ocupadas, ninguna hora que se cruce; las demás sí');
  sql(`insert into reservation_blocks (business_id, day, period, area) values ('${b}', (now() at time zone '${TZ}')::date + 4, 'all', 'all')`); r = await H(b, x, 4); ok(r.dias[4].off === true && r.sl.every((z) => !z.free) && r.sig?.i === 5, 'un día sin reservaciones no se ofrece, y dice cuál sigue');
  sql(`update reservation_settings set max_days = 30 where business_id = '${b}'`); ok((await H(b, x, 2)).dias.length === 30, 'con 30 días abiertos, los 30');
  const otro = rest(); ok((await H(otro, x, 2)) === null, 'otro negocio no ve nada'); ok((await H(b, "R-1' or 1", 2)) === null, 'un número que no es, nada');

  console.log('2 · La confirmada');
  b = rest(); x = mesa(b); guarda.length = 0; bien(await P(b, x, 5, 1080), 'se propone el día 5 a las 6:00 PM');
  ok(est(x) === 'confirmed|' && cuando(x) === '2|19:00' && prop(x, "p.side || '|' || p.status || '|' || (p.proposed->>'at') || '|' || (p.proposed->>'area')") === 'business|open|18:00|salon', 'sigue confirmada a su hora, con la propuesta abierta');
  ok(prop(x, `(p.proposed->>'ymd')::date - (now() at time zone '${TZ}')::date`) === '5' && guarda[0]?.hora === '6:00 PM', 'guarda el día, y la auditoría lo recibe');
  ok(prop(x, `p.respond_by <= now() + make_interval(hours => cfg_int('cita_prop_h')) and p.respond_by <= o.scheduled_at and p.respond_by > now() + interval '1 hour'`) === 't', 'con plazo: el de las citas, y nunca después de su hora');
  ok(avisos(x, 'rsv_prop') === 1 && /6:00 PM/.test(aviso(x, 'rsv_prop')) && /\d+\/\d+/.test(aviso(x, 'rsv_prop')) && !/[{}]/.test(aviso(x, 'rsv_prop')), `aviso al cliente («${aviso(x, 'rsv_prop')}»)`);
  malo(await P(b, x, 6, 1080), /Ya propusiste otra hora/, 'mientras esté abierta no hay otra'); malo(await yo(x, 'aceptar', EVA), /no existe/, 'otra persona no la acepta');
  bien(await yo(x, 'aceptar'), 'el cliente acepta'); ok(est(x) === 'confirmed|' && cuando(x) === '5|18:00' && abiertas(x) === '0' && avisos(x, 'biz_rsv_prop_ok') === 1, 'la mesa pasa al día 5, y el restaurante lo sabe');
  malo(await yo(x, 'aceptar'), /ya no está/, 'dos veces no');
  x = mesa(b, { h: 720 }); bien(await P(b, x, 6, 1080), 'proponer'); bien(await yo(x, 'nogracias'), 'el cliente dice que no'); ok(est(x) === 'confirmed|' && cuando(x) === '2|12:00' && prop(x, 'p.status') === 'declined' && avisos(x, 'biz_rsv_prop_no') === 1, 'queda como estaba, y el restaurante lo sabe');
  bien(await P(b, x, 6, 1080), 'proponer'); vence(x); malo(await yo(x, 'aceptar'), /ya no está/, 'vencida no se acepta'); await Promise.all([R.vencerMesas({ negocio: b }), R.vencerMesas({ negocio: b })]);
  ok(est(x) === 'confirmed|' && cuando(x) === '2|12:00' && prop(x, 'p.status') === 'expired' && avisos(x, 'biz_rsv_prop_fin') === 1 && eventos(x, 'alt_expired') === 1, 'vencida: solo se cierra la propuesta, y avisa una vez');
  bien(await P(b, x, 6, 1080), 'proponer'); malo(await Q(otro, x), /no existe/, 'otro negocio no la retira'); bien(await Q(b, x), 'se retira'); ok(est(x) === 'confirmed|' && cuando(x) === '2|12:00' && abiertas(x) === '0' && avisos(x, 'rsv_prop_ret') === 1, 'sigue a su hora, y el cliente lo sabe');
  malo(await Q(b, x), /ya no está abierta/, 'dos veces no'); malo(await yo(x, 'aceptar'), /ya no está/, 'retirada no se acepta');
  x = mesa(b, { d: 0, h: 0 }); sql(`update operations set scheduled_at = now() + interval '10 minutes' where number = '${x}'`); malo(await P(b, x, 5, 1200), /Falta muy poco/, 'a 10 minutos ya no se propone');

  console.log('3 · La solicitud');
  b = rest(); x = mesa(b, { st: 'pending' }); bien(await P(b, x, 5, 1080), 'se propone otro día'); ok(est(x) === 'change_proposed|' && prop(x, 'p.respond_by is not null') === 't' && avisos(x, 'rsv_otra') === 1 && !/[{}]/.test(aviso(x, 'rsv_otra')), `queda esperando al cliente («${aviso(x, 'rsv_otra')}»)`);
  malo(await Q(b, x), /ya cambió/, 'en una solicitud no se retira'); bien(await yo(x, 'aceptar'), 'el cliente acepta'); ok(est(x) === 'confirmed|' && cuando(x) === '5|18:00' && op(x, 'confirmed_at is not null') === 't', 'confirmada el día 5');
  x = mesa(b, { st: 'pending', d: 3 }); bien(await P(b, x, 6, 1080), 'proponer'); bien(await yo(x, 'nogracias'), 'no, gracias'); ok(est(x) === 'cancelled|' && op(x, 'cancelled_by') === 'user' && abiertas(x) === '0', 'la solicitud se cierra, como hoy');
  x = mesa(b, { st: 'pending', d: 3 }); bien(await P(b, x, 6, 1080), 'proponer'); malo(await R.rsvPaso(otro, x, 'nohay', DUENO), /no existe/, 'otro negocio no la cierra'); malo(await R.rsvPaso(b, x, 'confirmar', DUENO), /ya cambió/, 'con su propuesta abierta no se confirma'); bien(await R.rsvPaso(b, x, 'nohay', DUENO), '«No hay mesa» con la propuesta abierta'); ok(est(x) === 'declined|' && abiertas(x) === '0', 'se cierran las dos');
  x = mesa(b, { st: 'pending', d: 3 }); bien(await P(b, x, 6, 1080), 'proponer'); sql(`update change_proposals set created_at = now() - interval '3 hours' where operation_id = (select id from operations where number = '${x}')`); await R.vencerMesas({ negocio: b }); ok(est(x) === 'change_proposed|', 'a las 3 horas sigue viva: manda su plazo'); vence(x); await R.vencerMesas({ negocio: b }); ok(est(x) === 'expired|' && prop(x, 'p.status') === 'expired' && avisos(x, 'rsv_alt_fin') === 1, 'vencida: la solicitud se cierra y avisa');
  x = mesa(b, { st: 'pending', d: 4 }); bien(await R.rsvPaso(b, x, 'otra', DUENO), '«Otra hora» de la lista'); ok(prop(x, `(p.proposed->>'ymd')::date = (o.scheduled_at at time zone '${TZ}')::date and p.respond_by <= now() + interval '15 minutes'`) === 't', 'también guarda el día y su plazo');
  x = mesa(b, { st: 'pending', d: 7 }); sql(`insert into change_proposals (operation_id, kind, proposed) select id, 'time', '{"at":"18:00","area":"salon"}'::jsonb from operations where number = '${x}'; update operations set status = 'change_proposed' where number = '${x}'`); bien(await yo(x, 'aceptar'), 'una propuesta de antes, sin día'); ok(cuando(x) === '7|18:00', 'es del mismo día');
  x = mesa(b, { st: 'pending', d: 8 }); sql(`update operations set respond_by = now() - interval '1 minute' where number = '${x}'`); ok((await P(b, x, 9, 1080)).ok === false && est(x) === 'expired|', 'una solicitud vencida no se propone');

  console.log('4 · Qué ocupa mesa');
  b = rest(); x = mesa(b, { st: 'pending', d: 2 }); y = mesa(b, { d: 9, u: EVA }); bien(await P(b, x, 5, 1080), 'proponer');
  ok(hay(await H(b, y, 2), 1140), 'la hora que pidió la solicitud queda libre'); ok(!hay(await H(b, y, 5), 1080) && !hay(await H(b, y, 5), 1140), 'la propuesta ocupa mesa'); malo(await P(b, y, 5, 1080), /No tienes mesa libre/, 'y no se le propone a otro');
  const g = async (i, m) => (await R.rsvHoras(b, i, 4, '')).grupos.flatMap((k) => k.sl).find((z) => z.h === m)?.free; ok((await g(5, 1080)) === false && (await g(2, 1140)) === true, 'lo mismo en su página'); malo(await R.rsvRetener(EVA, b, 5, 1080, 4, ''), /se acaba de ocupar/, 'nadie la retiene');
  vence(x); ok(hay(await H(b, y, 5), 1080), 'vencida, deja de ocupar'); x = mesa(b, { d: 3 }); bien(await P(b, x, 6, 1080), 'proponer en una confirmada'); ok(!hay(await H(b, y, 3), 1140) && !hay(await H(b, y, 6), 1080), 'la confirmada ocupa las dos'); bien(await Q(b, x), 'retirar'); ok(hay(await H(b, y, 6), 1080), 'retirada, la propuesta queda libre');

  console.log('5 · Al aceptar se vuelve a mirar');
  const cierra = (z, d) => sql(`insert into reservation_blocks (business_id, day, period, area) values ('${z}', (now() at time zone '${TZ}')::date + ${d}, 'all', 'all')`), igual = (z, m) => sql(`update operations o set details = details || jsonb_build_object('igual', jsonb_build_object('ymd', p.proposed->>'ymd', 'm', ${m})) from change_proposals p where p.operation_id = o.id and p.status = 'open' and o.number = '${z}'`);
  b = rest(); x = mesa(b); bien(await P(b, x, 5, 1080), 'proponer'); cierra(b, 5); malo(await yo(x, 'aceptar'), /ya no abre a esa hora/, 'cerró ese día: no se acepta'); ok(est(x) === 'confirmed|' && cuando(x) === '2|19:00' && abiertas(x) === '1', 'y no cambia nada'); igual(x, 1080); bien(await yo(x, 'aceptar'), 'si dijo que la atiende igual, sí'); ok(cuando(x) === '5|18:00', 'el día 5');
  x = mesa(b, { d: 3 }); bien(await P(b, x, 6, 1080), 'proponer'); mesa(b, { d: 6, h: 1110, u: EVA }); malo(await yo(x, 'aceptar'), /ya no tiene mesa/, 'otra reservación tomó esa mesa: no se acepta'); igual(x, 1080); malo(await yo(x, 'aceptar'), /ya no tiene mesa/, 'ni diciendo que la atiende igual: no hay dos mesas donde hay una'); bien(await yo(x, 'nogracias'), 'decir que no, sí');
  x = mesa(b, { d: 3, h: 720 }); bien(await P(b, x, 7, 1080), 'proponer'); sql(`update reservation_settings set min_ahead_h = 24, max_days = 7 where business_id = '${b}'`); bien(await yo(x, 'aceptar'), 'la anticipación y los días que ofrece no cuentan: ya la propuso');
  b = rest(); x = mesa(b, { st: 'pending' }); bien(await P(b, x, 5, 1080), 'proponer'); sql(`update businesses set status = 'suspended' where id = '${b}'`); r = await yo(x, 'aceptar'); ok(r.ok === false && est(x) === 'change_proposed|', `con el negocio suspendido una solicitud no se confirma («${r.msg?.es}»)`);

  console.log('6 · Topes y una sola propuesta');
  b = rest(); x = mesa(b); for (const i of [4, 5, 6]) { if (!(await P(b, x, i, 1080)).ok || !(await Q(b, x)).ok) throw new Error('ASSERT tres propuestas'); } malo(await P(b, x, 7, 1080), /Ya propusiste 3/, 'la cuarta no'); ok(avisos(x, 'rsv_prop') === 3, 'tres avisos, no más'); ok(/Ya propusiste 3/.test((await H(b, x, 7)).no?.es), 'y las horas lo dicen');
  x = mesa(b, { d: 3 }); sql(`insert into change_proposals (operation_id, kind, proposed, side, respond_by) select id, 'time', '{"ymd":"2099-01-01","at":"18:00","party":4,"area":"salon"}'::jsonb, 'customer', now() + interval '20 minutes' from operations where number = '${x}'`); malo(await P(b, x, 7, 1080), /El cliente pidió un cambio/, 'con un cambio del cliente abierto, no'); malo(await Q(b, x), /ya no está abierta/, 'ni se retira el del cliente'); malo(await yo(x, 'aceptar'), /ya no está/, 'ni el cliente acepta el suyo');
  x = mesa(b, { d: 4, h: 720 }); r = await R.rsvRetener(ANA, b, 8, 1080, 4, '', x); bien(r, 'el cliente retiene otra hora para cambiarla'); bien(await P(b, x, 7, 1080), 'el restaurante propone antes'); malo(await R.rsvEnviar(ANA, r.hold, {}, 'pruebas'), /te propuso otra hora/, 'el cambio del cliente ya no entra'); malo(await R.rsvRetener(ANA, b, 9, 1080, 4, '', x), /ya no se puede cambiar/, 'ni retiene otra');
  malo(await P(otro, x, 7, 1140), /no existe/, 'otro negocio no propone'); x = mesa(b, { d: 10 });
  for (const [i, m, que] of [[10, 1140, 'su misma hora'], [5, 1085, 'una hora suelta'], [5, 600, 'antes de abrir'], [20, 1080, 'más allá de sus días'], [-1, 1080, 'un día que no es'], [1.5, 1080, 'medio día'], [5, 'x', 'una hora que no es']]) { r = await P(b, x, i, m); if (r.ok) throw new Error('ASSERT ' + que); } ok(abiertas(x) === '0', 'su misma hora, una hora suelta, antes de abrir, fuera de sus días o un valor raro: no');
  sql(`update operations set status_detail = 'seated' where number = '${x}'`); malo(await P(b, x, 5, 1080), /ya cambió/, 'sentados, no se propone'); malo(await CX(b, x), /ya cambió/, 'ni se cancela');
  x = mesa(b, { d: 11 }); bien(await P(b, x, 6, 1200), 'proponer'); sql(`update operations set scheduled_at = now() where number = '${x}'`); bien(await R.rsvPaso(b, x, 'llegaron', DUENO), 'llegaron'); ok(abiertas(x) === '0' && est(x) === 'confirmed|seated', 'si llegan, la propuesta se cierra');

  console.log('7 · Cancelar');
  b = rest(); x = mesa(b); malo(await CX(b, x, ' ab '), /motivo/, 'sin motivo no'); ok((await CX(b, x, 'Llámame al 570-555-0134')).ok === false && est(x) === 'confirmed|', 'con un teléfono en el motivo, no'); malo(await CX(otro, x), /no existe/, 'otro negocio no');
  bien(await P(b, x, 5, 1080), 'proponer'); bien(await CX(b, x), 'cancelar con motivo'); ok(est(x) === 'cancelled|' && op(x, "cancelled_by || '|' || (details->>'motivoNeg')") === 'business|Se rompió la cocina' && abiertas(x) === '0', 'cancelada por el restaurante; la propuesta se cierra');
  ok(avisos(x, 'rsv_biz_cx') === 1 && !/cocina|[{}]/.test(aviso(x, 'rsv_biz_cx')), `aviso sin el motivo («${aviso(x, 'rsv_biz_cx')}»)`); malo(await CX(b, x), /ya cambió/, 'dos veces no'); ok(avisos(x, 'rsv_biz_cx') === 1, 'un solo aviso'); r = await R.rsvDe(ANA, x); ok(r.cxNeg && r.motivoNeg === 'Se rompió la cocina' && r.st === 'cx' && !r.alt, 'el cliente ve quién canceló y por qué');
  y = mesa(b, { u: EVA, d: 6 }); ok(hay(await H(b, y, 2), 1140), 'la mesa queda libre'); x = mesa(b, { st: 'pending' }); malo(await CX(b, x), /ya cambió/, 'una solicitud no se cancela: se dice que no hay mesa');

  console.log('8 · Los dos toques a la vez');
  b = rest(); for (let k = 0; k < 4; k++) {
    x = mesa(b, { d: 1, h: 720 }); if (!(await P(b, x, 5, 1080)).ok) throw new Error('ASSERT proponer'); rs = await Promise.all(k % 2 ? [Q(b, x), yo(x, 'aceptar')] : [yo(x, 'aceptar'), Q(b, x)]); const mueve = cuando(x) === '5|18:00';
    if (rs.filter((z) => z.ok).length !== 1 || est(x) !== 'confirmed|' || abiertas(x) !== '0' || eventos(x, 'proposal_accepted') !== (mueve ? 1 : 0) || eventos(x, 'change_withdrawn') !== (mueve ? 0 : 1)) throw new Error('ASSERT aceptar contra retirar ' + j(rs)); await CX(b, x);
  } ok(true, 'aceptar contra retirar, cuatro veces: gana uno');
  for (let k = 0; k < 4; k++) {
    x = mesa(b, { d: 1, h: 720 }); if (!(await P(b, x, 5, 1080)).ok) throw new Error('ASSERT proponer'); rs = await Promise.all(k % 2 ? [CX(b, x), yo(x, 'aceptar')] : [yo(x, 'aceptar'), CX(b, x)]);
    if (!(k % 2 ? rs[0] : rs[1]).ok || est(x) !== 'cancelled|' || abiertas(x) !== '0' || avisos(x, 'rsv_biz_cx') !== 1) throw new Error('ASSERT cancelar contra aceptar ' + j(rs));
  } ok(true, 'cancelar contra aceptar, cuatro veces: termina cancelada, sin propuesta abierta y con un aviso');
  x = mesa(b, { d: 1 }); rs = await Promise.all([P(b, x, 6, 1080), P(b, x, 7, 1080)]); ok(rs.filter((z) => z.ok).length === 1 && abiertas(x) === '1', 'dos propuestas a la vez: una'); y = mesa(b, { d: 2, u: EVA }); x = mesa(b, { d: 3 }); rs = await Promise.all([P(b, x, 8, 1080), P(b, y, 8, 1080)]); ok(rs.filter((z) => z.ok).length === 1, 'la misma mesa a dos personas a la vez: una');
  x = mesa(b, { d: 4 }); rs = await Promise.all([CX(b, x), CX(b, x)]); ok(rs.filter((z) => z.ok).length === 1 && avisos(x, 'rsv_biz_cx') === 1, 'dos cancelaciones a la vez: una, y un aviso');
  x = mesa(b, { d: 9 }); bien(await P(b, x, 10, 1080), 'proponer'); await assertDeshace();
  async function assertDeshace() { const z = mesa(b, { d: 11 }); await R.cancelarMesaNegocio(b, z, 'Se rompió la cocina', DUENO, async () => { throw new Error('auditoría caída'); }).then(() => ok(false, 'debía caer'), () => ok(est(z) === 'confirmed|' && avisos(z, 'rsv_biz_cx') === 0, 'si la auditoría no entra, nada queda y no se avisa')); }

  console.log('9 · Lo que ven los dos');
  r = await R.rsvDe(ANA, x); ok(r.st === 'ok' && r.alt?.dia === 10 && r.alt.h === 1080 && !!r.alt.hasta?.h, 'el cliente: su mesa confirmada y la propuesta con su día y su plazo'); r = await R.mesaDetalle(b, x); ok(r.salidas.retirar && r.salidas.cancelar && !r.salidas.proponer.puede && !r.salidas.noHay, 'el restaurante: retirar y cancelar; proponer otra, no');
  r = (await R.mesasPanel(b, 'es')).filas.find((z) => z.numero === x); ok(r.prop?.h === 1080 && /propusiste/.test(r.s.es) && /you proposed/.test(r.s.en), `en la lista («${r.s.es}»)`);
  const V = persona('Vera'), z1 = mesa(b, { d: 12, u: V }); bien(await P(b, z1, 13, 1080), 'proponer'); r = (await CV.contextoVecino(V, 'es')).datos.operaciones[0]; ok(/el restaurante le propone otra hora/.test(r.estado) && /sigue igual/.test(r.estado), `El Compa lo sabe («${r.estado}»)`);
  console.log(`\nmesa-negocio-salidas: ${n}/${n}`);
  } finally { sql(`update businesses set status = 'suspended' where id like 'mesa-sal-${RUN}-%'`); } // sus ajustes son de sus propios restaurantes; ninguno queda vivo
})().then(() => 0, (e) => { console.error(e.stack.split('\n').slice(0, 6).join('\n')); return 1; }).then(async (c) => { await db().end().catch(() => undefined); process.exit(c); });
