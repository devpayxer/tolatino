// 23 dic (Hogar H-1b; reglas 1 a 6, 9, 12 y 13 de docs/diseno/plan/plazo-del-negocio.md) · El plazo del negocio en las citas, con el servidor real (las acciones de la app y del panel), en Belleza,
// Doctores, Profesionales, Auto y Hogar:
//   1. Pedir con el local cerrado: sigue viva pasadas las 2 horas de reloj y vence dos horas después de abrir.   2. Mover la solicitud: el plazo se calcula otra vez, el tope sale del envío y la
//   vencida no vuelve.   3. «Otra hora» en la hora 143: el cliente nunca acepta con la retención muerta.   4. Confirmada tarde y cancelada: gratis si la pidió antes; con costo si no.
//   5. El negocio cierra por hoy o cambia su horario: se alarga; la vencida no vuelve.   6. Cuatro por negocio y seis en total, también con dos envíos a la vez.
// Uso: node pruebas/e2e/plazo-citas.cjs (base y app arriba). Los negocios y las personas son de esta prueba.
const { chromium } = require('playwright'); const { randomUUID } = require('crypto');
const X = require('../lib/citas-negocio-base.cjs');
const { sql, ok, bien, malo, msg, accion, idDe, cita, op, est, pago, salio, barrido, deOp, B, TZ } = X;
const HOY = `(now() at time zone '${TZ}')::date`, dow = Number(sql(`select extract(dow from ${HOY})`));
/* El horario de un negocio: los días desde hoy (0 = hoy) en que abre, con sus tramos. */
const abre = (n, dias, ...r) => sql(`begin; delete from business_hours where business_id = '${n.id}'; insert into business_hours (business_id, module, weekday, open, ranges) values ${dias.map((d) => `('${n.id}', '', ${(dow + d) % 7}, true, '${JSON.stringify(r)}'::jsonb)`).join(', ')}; commit;`);
const vence = (num) => op(num, `(respond_by at time zone '${TZ}')::date - ${HOY} || '|' || to_char(respond_by at time zone '${TZ}', 'HH24:MI')`), dia = (num) => op(num, `(scheduled_at at time zone '${TZ}')::date - ${HOY} || '|' || to_char(scheduled_at at time zone '${TZ}', 'HH24:MI')`);
const rec = (num) => op(num, `(answer_from at time zone '${TZ}')::date - ${HOY} || '|' || to_char(answer_from at time zone '${TZ}', 'HH24:MI')`);
const pone = (num, q) => sql(`update operations set ${q} where number = '${num}'`);

(async () => {
  const br = await chromium.launch(), errores = [];
  try {
    const gente = {}; for (const k of ['Ana', 'Eva', 'Leo', 'Mia', 'Noe', 'Dora']) { gente[k] = await X.persona(br, k); gente[k].p.on('pageerror', (e) => errores.push(e.message)); }
    const { Ana, Eva, Leo, Mia, Noe, Dora } = gente;
    for (const g of [Ana, Eva, Leo, Mia, Noe]) {
      sql(`insert into user_vehicles (user_id, year, make, model, size, is_default) values ('${g.id}', 2019, 'toyota', 'Corolla', 's', true)`);
      sql(`with d as (insert into user_addresses (user_id, street, zip, city_id) values ('${g.id}', '100 W Broad St', '18201', 'hzl') returning id) insert into user_homes (user_id, address_id, tenure, is_default) select '${g.id}', id, 'dueno', true from d`);
    }
    const N = { bell: X.negocio('NEG-BELL', 'pbell', Dora), salud: X.negocio('NEG-SALUD', 'psalud', Dora), pro: X.negocio('NEG-PRO', 'ppro', Dora), auto: X.negocio('NEG-AUTO', 'pauto', Dora), hogar: X.negocio('NEG-HOGAR', 'phogar', Dora) };
    const S = { bell: X.servicio(N.bell.id, null, 3000), salud: X.servicio(N.salud.id, 'cons', 5000), pro: X.servicio(N.pro.id, 'cons', 5000), auto: X.servicio(N.auto.id, 'fijo', 8900), hogar: X.servicio(N.hogar.id, 'fijo', 8900) };
    X.hace(S.bell, N.bell.dueno);
    const RUTA = { bell: ['pedirCita', 'acciones-cita'], salud: ['pedirConsulta', 'consulta/acciones'], pro: ['pedirTramite', 'tramite/acciones'], auto: ['pedirVisita', 'visita/acciones'], hogar: ['pedirVisita', 'visita/acciones'] };
    const CON = { bell: { con: 'any', opts: {}, adds: [], para: 'me' }, salud: { con: 'any', seg: 'none', para: 'yo' }, pro: { con: 'any', modo: 'oficina', sit: 'primera' }, auto: { opts: {}, adds: [], z: null, w: 'deja', n: 1 }, hogar: { opts: {}, adds: [], z: null, w: null, n: 1, acceso: 'casa' } };
    const A = Object.fromEntries(Object.entries(RUTA).map(([k, [f, a]]) => [k, idDe(f, a)]));
    for (const g of Object.values(gente)) await g.p.goto(B + '/');
    const pide = (k, g, i, m, x = {}) => accion(g.p, A[k], [N[k].id, { svc: S[k], ...CON[k], i, m, nota: '', sms: true, clave: randomUUID(), ...x }]);
    const pedida = async (k, g, i, m, x) => { const r = await pide(k, g, i, m, x); bien(r, `pedir en ${k}`); return r.numero; };
    await Dora.p.goto(B + `/panel/${N.auto.id}/hoy`);
    const PASO = idDe('citaResponder', 'acciones-citas'), QUE = idDe('citaAccion', 'cita/[num]/acciones'), VIS = idDe('pedirCambio', 'visita/acciones'), PLAZO = idDe('plazoDeCita', 'acciones-cita');
    const paso = (n, num, p) => accion(Dora.p, PASO, [n.id, num, p, null, null]), yo = (num, que, g, visto = 0) => accion(g.p, QUE, [num, que, ...(que === 'cancelar' ? [null, visto] : [])]); // al cancelar se manda el costo que la persona vio (S-62)
    let r;

    console.log('1 · Pedir con el local cerrado, en las cinco categorías');
    for (const n of Object.values(N)) abre(n, [1, 2, 3, 4, 5, 6], ['08:00', '17:00']); // hoy no abre
    const Q = { bell: Ana, salud: Ana, pro: Eva, auto: Eva, hogar: Leo }, C = {};
    for (const k of Object.keys(N)) {
      r = await accion(Q[k].p, PLAZO, [N[k].id, 3, 600]); // lo que se le dice antes de enviar
      ok(r && r.abierto === false && r.abre?.dias === 1 && r.abre?.h === '8:00 AM' && r.hasta.dias === 1 && r.hasta.h === '10:00 AM' && !r.poco, `${k}: antes de enviar ya se sabe que abre mañana a las 8 y contesta hasta las 10`);
      const c = C[k] = await pedida(k, Q[k], 3, 600);
      ok(vence(c) === '1|10:00' && rec(c) === '1|08:00', `${k}: vence mañana a las 10 (${vence(c)}) y el tiempo de respuesta cuenta desde las 8`); ok(op(c, 'answer_h') === '2', `${k}: guarda con cuántas horas se envió`);
    }
    // Pasan 2 horas y 5 minutos de reloj: todo lo de la cita, dos horas antes.
    for (const c of Object.values(C)) pone(c, `sent_at = sent_at - interval '125 minutes', respond_by = respond_by - interval '125 minutes', answer_from = answer_from - interval '125 minutes', scheduled_at = scheduled_at - interval '125 minutes'`);
    await barrido('citas'); for (const [k, c] of Object.entries(C)) ok(est(c) === 'pending||', `${k}: 2 horas de reloj después sigue viva`);
    for (const c of Object.values(C)) pone(c, `respond_by = now() - interval '1 second'`);
    await barrido('citas'); for (const [k, c] of Object.entries(C)) ok(op(c, 'status') === 'expired', `${k}: pasada su hora límite, vence sola`);
    // Con poco margen: el negocio abre mañana a las 9 y la cita es a las 10; a una hora de la cita ya venció.
    abre(N.auto, [1, 2, 3], ['09:45', '17:00']); r = await accion(Eva.p, PLAZO, [N.auto.id, 1, 600]); ok(r.poco === true && r.margen < 30, `si no alcanza a abrir media hora antes del límite, se avisa (${r.margen} minutos)`);
    // Se acepta de madrugada: el tiempo de respuesta es cero, nunca negativo.
    abre(N.auto, [1, 2, 3, 4, 5, 6], ['08:00', '17:00']); const mad = await pedida('auto', Eva, 3, 600); bien(await paso(N.auto, mad, 'confirmar'), 'confirmar con el local cerrado');
    ok(op(mad, `status || '|' || (answered_at < answer_from)::text || '|' || greatest(0, extract(epoch from answered_at - coalesce(answer_from, sent_at)))::int`) === 'confirmed|true|0', 'contestada antes de abrir: confirmada, y tardó cero');

    console.log('2 · Mover la solicitud');
    const HOG = N.hogar; abre(HOG, [0, 1, 2, 3, 4, 5, 6], ['00:00', '23:59']);
    const mv = await pedida('hogar', Leo, 9, 600);
    // El tiempo de respuesta que ya corría sigue corriendo; solo pasa a la apertura si ahora está cerrado o si todavía no empezaba (de noche, la prueba cae ahí).
    const desde = (num) => op(num, 'answer_from');
    const cuadra = (num, antes) => sql(`select abs(extract(epoch from o.respond_by - z.vence)) < 30 and case when z.abre > now() or '${antes}'::timestamptz > now() then abs(extract(epoch from o.answer_from - z.abre)) < 30 else o.answer_from = '${antes}'::timestamptz end and o.respond_by <= cita_tope_envio(o.sent_at) from operations o cross join lateral plazo_cita(o.business_id, o.scheduled_at, o.sent_at) z where o.number = '${num}'`) === 't';
    for (const [k, h, d] of [[1, 5, 10], [2, 100, 11], [3, 143, 12]]) {
      pone(mv, `sent_at = now() - interval '${h} hours', respond_by = now() + interval '3 minutes'`); const a0 = desde(mv); bien(await accion(Leo.p, VIS, [HOG.id, mv, d, 840]), `mover ${k}`);
      ok(dia(mv) === `${d}|14:00` && op(mv, 'status') === 'pending' && cuadra(mv, a0), `se mueve ${k === 1 ? 'una vez' : `${k} veces`} (a las ${h} horas de enviada): plazo nuevo, con el tope desde el envío`);
    }
    pone(mv, `sent_at = now() - interval '143 hours 45 minutes', respond_by = now() + interval '3 minutes'`); const antes = op(mv, 'respond_by::text || scheduled_at::text');
    malo(await accion(Leo.p, VIS, [HOG.id, mv, 13, 840]), /casi 6 días/, 'a 15 minutos de las 144 horas ya no se mueve, y se explica'); ok(op(mv, 'respond_by::text || scheduled_at::text') === antes, 'y nada cambia');
    pone(mv, `sent_at = now() - interval '5 hours', respond_by = now() - interval '1 minute'`); r = await accion(Leo.p, VIS, [HOG.id, mv, 13, 840]); ok(r?.ok === false && dia(mv) === '12|14:00' && op(mv, 'respond_by < now()') === 't', `la vencida no vuelve al moverla («${msg(r)}»)`);
    // Regla 8 · Pedida con el local abierto y movida a los 5 minutos: no es «lo que pidieron mientras no contaba».
    const m5 = await pedida('hogar', Mia, 6, 600); pone(m5, `sent_at = now() - interval '5 minutes', answer_from = now() - interval '5 minutes'`); bien(await accion(Mia.p, VIS, [HOG.id, m5, 7, 840]), 'mover a los 5 minutos'); await barrido('citasAlAbrir');
    ok(sql(`select count(*) from notif_once where key like 'biz_cita_abrir:${HOG.id}:%'`) === '0', 'movida con el local abierto: no sale el aviso «al abrir»');
    // Belleza, por su propia acción.
    abre(N.bell, [0, 1, 2, 3, 4, 5, 6], ['00:00', '23:59']); const mb = await pedida('bell', Ana, 9, 600); pone(mb, `sent_at = now() - interval '100 hours', respond_by = now() + interval '3 minutes'`); const b0 = desde(mb);
    bien(await pide('bell', Ana, 10, 840, { cambiar: mb }), 'mover en Belleza'); ok(dia(mb) === '10|14:00' && cuadra(mb, b0), 'Belleza: igual');
    pone(mb, `sent_at = now() - interval '143 hours 45 minutes', respond_by = now() + interval '3 minutes'`); malo(await pide('bell', Ana, 11, 840, { cambiar: mb }), /casi 6 días/, 'Belleza: tampoco se mueve cerca del tope');
    // El cambio que pide el cliente en una confirmada: el plazo del negocio, con el local abierto.
    abre(HOG, [1, 2, 3, 4, 5, 6], ['08:00', '17:00']); const cc = cita(HOG.id, Leo, 'hogar', { d: 9, h: 10 }); bien(await accion(Leo.p, VIS, [HOG.id, cc, 10, 840]), 'pedir el cambio');
    ok(sql(`select (respond_by at time zone '${TZ}')::date - ${HOY} || '|' || to_char(respond_by at time zone '${TZ}', 'HH24:MI') from change_proposals where operation_id = ${deOp(cc)} and side = 'customer' and status = 'open'`) === '1|10:00', 'el cambio que pide el cliente espera a que el negocio abra');

    console.log('3 · «Otra hora» cuando la retención está por terminar');
    const pend = (k, at, o) => { const c = cita(N[k].id, Leo, k === 'bell' ? '' : k, at, { status: 'pending', ...o }); pone(c, `confirmed_at = null, answered_at = null, respond_by = now() + interval '40 minutes'`); return c; };
    for (const [m, dep] of [['con depósito retenido', 2000], ['sin depósito', 0]]) {
      const o = pend('hogar', { d: 8, h: 10 }, { dep, pago: 'held' }); pone(o, `sent_at = now() - interval '143 hours'`);
      bien(await paso(HOG, o, 'otra'), 'otra'); const mins = Number(sql(`select round(extract(epoch from respond_by - now()) / 60) from change_proposals where operation_id = ${deOp(o)} and side = 'business'`));
      ok(op(o, 'status') === 'change_proposed' && (dep ? mins > 50 && mins <= 60 : mins > 23 * 60), `${m}: el cliente tiene ${mins} minutos para contestar`);
    }

    console.log('4 · El negocio confirmó tarde');
    // CIT-3 · Hoy este negocio no abre, y fuera de su horario no se confirma sin decirlo: son citas que dijo que atiende igual.
    const igual = (n) => sql(`update operations o set details = o.details || jsonb_build_object('igual', jsonb_build_object('ymd', (o.scheduled_at at time zone '${TZ}')::date::text, 'm', (extract(hour from o.scheduled_at at time zone '${TZ}') * 60 + extract(minute from o.scheduled_at at time zone '${TZ}'))::int)) where o.number = '${n}'`);
    const sin = pend('hogar', 300, {}); r = await paso(HOG, sin, 'confirmar'); ok(r?.ok === false && /ya no abres/.test(msg(r)), 'un día en que no abre no se confirma sin decir que la atiende igual');
    sql(`insert into booking_policies (business_id, cancel_free_h) values ('${HOG.id}', 24) on conflict (business_id) do update set cancel_free_h = 24`);
    const tarde = pend('hogar', 300, { dep: 2000, pago: 'held' }); igual(tarde); pone(tarde, `sent_at = now() - interval '30 hours'`); bien(await paso(HOG, tarde, 'confirmar'), 'confirmar'); ok(pago(tarde) === 'captured|0', 'confirmada a 5 horas de la cita: el depósito se cobra');
    await Leo.p.goto(B + `/cita/${tarde}`); ok(/te? ?confirmó cuando ya faltaban menos de 24 h: es gratis/.test((await Leo.p.locator('body').innerText()).replace(/\s+/g, ' ')) || await (async () => { await Leo.p.getByRole('button', { name: /^Cancelar/ }).first().click(); await Leo.p.getByText(/confirmó cuando ya faltaban menos de 24 h: es gratis/).first().waitFor({ timeout: 8000 }); return true; })(), 'al ir a cancelar, dice que es gratis y por qué');
    bien(await yo(tarde, 'cancelar', Leo), 'cancelar'); ok(est(tarde) === 'cancelled||a_tiempo' && salio(tarde) === '1|2000', 'la pidió antes de que empezara el plazo: vuelve todo');
    const sabia = pend('hogar', 420, { dep: 2000, pago: 'held' }); igual(sabia); pone(sabia, `sent_at = now() - interval '1 hour'`); bien(await paso(HOG, sabia, 'confirmar'), 'confirmar'); bien(await yo(sabia, 'cancelar', Leo, 2000), 'cancelar'); ok(est(sabia) === 'cancelled||tarde' && salio(sabia) === '0|0', 'la pidió ya dentro del plazo: el depósito se queda');
    const movio = pend('hogar', 540, { dep: 2000, pago: 'held' }); igual(movio); pone(movio, `sent_at = now() - interval '30 hours'`); sql(`insert into operation_events (operation_id, kind, actor, actor_id) values (${deOp(movio)}, 'changed', 'user', '${Leo.id}')`); bien(await paso(HOG, movio, 'confirmar'), 'confirmar'); bien(await yo(movio, 'cancelar', Leo, 2000), 'cancelar');
    ok(est(movio) === 'cancelled||tarde' && salio(movio) === '0|0', 'la movió él a una hora ya dentro del plazo: se queda');
    const pasada = cita(N.bell.id, Leo, '', -5, { dep: 2000, dur: 60 }); sql(`insert into booking_policies (business_id, cancel_free_h) values ('${N.bell.id}', 24) on conflict (business_id) do update set cancel_free_h = 24`); pone(pasada, `sent_at = now() - interval '30 hours', confirmed_at = now() - interval '3 hours'`);
    r = await yo(pasada, 'cancelar', Leo, 2000); ok(salio(pasada) === '0|0', `pasada la hora, no presentarse no sale gratis (${r?.ok ? est(pasada) : msg(r)})`);

    console.log('5 · El negocio cierra o cambia su horario');
    abre(N.auto, [0, 1, 2, 3, 4, 5, 6], ['00:00', '23:59']);
    const vv = cita(N.auto.id, Mia, 'auto', { d: 9, h: 10 }, { status: 'pending' }), mu = cita(N.auto.id, Mia, 'auto', { d: 9, h: 14 }, { status: 'pending' });
    pone(vv, `confirmed_at = null, answered_at = null, sent_at = now() - interval '1 minute', answer_from = now() - interval '1 minute', respond_by = now() + interval '30 minutes'`); pone(mu, `confirmed_at = null, answered_at = null, sent_at = now() - interval '3 hours', respond_by = now() - interval '1 minute'`);
    const CERRAR = idDe('cerrarPorHoy', 'panel/acciones'); bien(await accion(Dora.p, CERRAR, [N.auto.id, true]), 'cerrar por hoy'); ok(vence(vv) === '1|09:00', `«Cerrar por hoy»: la solicitud espera a mañana (${vence(vv)})`);
    ok(op(mu, 'respond_by < now()') === 't', 'la vencida no vuelve'); r = await paso(N.auto, mu, 'confirmar'); ok(r?.ok === false && op(mu, "status <> 'confirmed'") === 't', `ni se puede confirmar («${msg(r)}»)`);
    bien(await accion(Dora.p, CERRAR, [N.auto.id, false]), 'abrir otra vez'); ok(vence(vv) === '1|09:00', 'y al volver a abrir no se acorta');

    console.log('6 · Cuatro por negocio, seis en total');
    abre(N.auto, [1, 2, 3, 4, 5, 6], ['08:00', '17:00']); abre(N.bell, [1, 2, 3, 4, 5, 6], ['08:00', '17:00']);
    const p2 = await Noe.p.context().newPage(); await p2.goto(B + '/'); const Noe2 = { ...Noe, p: p2 };
    const vivas = (n) => sql(`select count(*) from operations where user_id = '${Noe.id}' and status = 'pending' ${n ? `and business_id = '${n.id}'` : ''}`);
    for (const h of [8, 9, 14]) await pedida('auto', Noe, 3, h * 60); r = await Promise.all([pide('auto', Noe, 3, 660), pide('auto', Noe2, 3, 780)]);
    ok(r.filter((x) => x?.ok).length === 1 && vivas(N.auto) === '4', 'la cuarta y la quinta al mismo negocio a la vez: entra una'); malo(r.find((x) => !x?.ok), /hasta 4 citas esperando respuesta de Negocio pauto/, 'y la otra lo explica');
    malo(await pide('auto', Noe, 4, 660), /hasta 4 citas/, 'una quinta después, tampoco');
    abre(N.pro, [1, 2, 3, 4, 5, 6], ['08:00', '17:00']); await pedida('bell', Noe, 4, 540); r = await Promise.all([pide('bell', Noe, 3, 660), pide('pro', Noe2, 3, 660)]);
    ok(r.filter((x) => x?.ok).length === 1 && vivas() === '6', 'a dos negocios distintos a la vez, con cinco ya puestas: entra una sola'); malo(r.find((x) => !x?.ok), /hasta 6 citas esperando respuesta a la vez/, 'y la otra lo explica');
    sql(`update operations set respond_by = now() - interval '1 second' where user_id = '${Noe.id}' and business_id = '${N.auto.id}' and status = 'pending'`); bien(await pide('auto', Noe, 5, 540), 'pedir'); ok(true, 'las que ya vencieron no cuentan como en espera');
    if (errores.length) throw new Error('errores de página: ' + errores.slice(0, 3).join(' · '));
    console.log('  ✓ sin errores en las páginas'); console.log('LISTO');
  } finally {
    sql(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where business_id like 'cn-p%-${X.RUN}' and status in ('pending', 'change_proposed', 'confirmed')`); X.limpiar(); await br.close();
  }
})().catch((e) => { console.error('✗', e); process.exit(1); });
