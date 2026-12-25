// C-11a (24 dic) · La mesa confirmada sin callejón, contra la base y con el código REAL (reservas › rsvPaso, rsvCliente, rsvDe; mensajes › abrirHiloDe): el restaurante la cancela con motivo;
// «No llegaron» se corrige; el cliente dice «Sí fuimos» una vez; el negocio escribe primero solo a quien tiene algo con él. Precondiciones propias (corre dos veces seguidas).
// Uso: node pruebas/e2e/c11-mesa-base.cjs (la base de pruebas arriba; sin servidor). Cada comprobación escribe «✓ …» o «✗ …» (pruebas/lib/alt-fin.cjs › ok).
const A = require('../lib/alt-fin.cjs');
const { db, q1, n1, ok } = A;
const R = A.modulo('apps/web/lib/reservas.ts');
const M = A.modulo('apps/web/lib/mensajes.ts');
const W = A.modulo('apps/web/lib/mesa-espera.ts');

let negocioPropio = null;
(async () => {
  try {
    const u = await A.usuario('MesaSC'), otro = await A.usuario('MesaOtro'), jefe = await A.usuario('MesaJefe');
    const B = negocioPropio = await A.negocio('c11', 'NEG-FOOD', 'Prueba mesa sin callejon'), B2 = await A.negocio('c11b', 'NEG-FOOD', 'Prueba mesa vecino');
    const mesa = async (extra = {}) => {
      const x = { status: 'confirmed', detail: null, cuando: '3 days', hecho: null, kind: 'table', ...extra }, nu = A.num('R');
      const op = (await q1(`insert into operations (number, kind, city_id, business_id, user_id, status, status_detail, scheduled_at, duration_min, party_size, details, pay_mode, confirmed_at, done_at, client_key, is_test)
          values ($1, $7, 'hzl', $2, $3, $4, $5, now() + $6::interval, 90, 4, '{}'::jsonb, 'none', now(), now() - $8::interval, gen_random_uuid(), true) returning id::text`,
        [nu, B, u, x.status, x.detail, x.cuando, x.kind, x.hecho])).id;
      return { num: nu, op };
    };
    const de = (m) => q1(`select status as st, status_detail as det, cancelled_by as por, cancel_reason as motivo from operations where id = $1::bigint`, [m.op]);
    const eventos = (m, k) => n1(`select count(*)::int as n from operation_events where operation_id = $1::bigint and kind = $2`, [m.op, k]);
    const paso = (m, p, motivo, b = B) => R.rsvPaso(b, m.num, p, jefe, undefined, motivo);

    console.log(' · el restaurante cancela una confirmada');
    const X = await mesa();
    ok(!(await paso(X, 'cancelar')).ok && !(await paso(X, 'cancelar', 'porque sí')).ok && !(await paso(X, 'cancelar', 'toString')).ok, 'sin un motivo de la lista no se cancela');
    ok(!(await paso(X, 'cancelar', 'cierre', B2)).ok && (await de(X)).st === 'confirmed', 'otro negocio no la puede cancelar');
    await db.query(`insert into change_proposals (operation_id, kind, proposed, created_by, side, respond_by) values ($1::bigint, 'time', '{"ymd":"2027-01-10","at":"19:00","party":4,"area":"salon"}'::jsonb, $2, 'customer', now() + interval '20 minutes')`, [X.op, u]);
    const r = await Promise.all([paso(X, 'cancelar', 'cierre'), paso(X, 'cancelar', 'cierre'), paso(X, 'cancelar', 'evento')]);
    const d = await de(X);
    ok(r.filter((z) => z.ok).length === 1, 'tres toques a la vez: uno solo la cancela');
    ok(d.st === 'cancelled' && d.por === 'business' && ['cierre', 'evento'].includes(d.motivo), `queda cancelada por el restaurante, con su motivo (${d.st}, ${d.por}, ${d.motivo})`);
    ok((await eventos(X, 'cancelled')) === 1 && (await n1(`select count(*)::int as n from change_proposals where operation_id = $1::bigint and status = 'open'`, [X.op])) === 0, 'una línea en el historial y el cambio que pedía el cliente se cierra');
    const v = await R.rsvDe(u, X.num);
    ok(v.st === 'cx' && v.cxNeg && v.cxNeg.es && v.cxNeg.en && !v.cxPorAlt, `el cliente lee por qué (${v.cxNeg && v.cxNeg.es})`);
    // COM-30 · La cancela el cliente: el restaurante se entera, una vez, también si la canceló El Compa o si era una solicitud.
    const avCx = (m) => A.avisados.filter((z) => z[2] === 'biz_rsv_cx' && JSON.stringify(z).includes(m.num)).length;
    const cl = await mesa(); await R.rsvCliente(u, cl.num, 'cancelar', 'planes'); await R.rsvCliente(u, cl.num, 'cancelar', 'planes'); const cp = await mesa(), sol = await mesa({ status: 'pending' }), aj = await mesa();
    await R.rsvCliente(u, cp.num, 'cancelar', 'otro', 'compa'); await R.rsvCliente(u, sol.num, 'cancelar'); await R.rsvCliente(otro, aj.num, 'cancelar');
    const ng = await mesa({ status: 'change_proposed' }); await db.query(`insert into change_proposals (operation_id, kind, proposed, created_by, side, respond_by) values ($1::bigint, 'time', '{"at":"20:00"}'::jsonb, $2, 'business', now() + interval '1 hour')`, [ng.op, u]);
    const dijo = await R.rsvCliente(u, ng.num, 'nogracias'), otraVez = await R.rsvCliente(u, ng.num, 'nogracias');
    ok(dijo.ok && !otraVez.ok && (await q1(`select status as s from operations where id = $1::bigint`, [ng.op])).s === 'cancelled' && avCx(ng) === 1, `«No, gracias» a la otra hora: queda cancelada y el restaurante recibe un aviso (${avCx(ng)})`, dijo);
    const avT = (m, tpl) => A.avisados.filter((z) => z[2] === tpl && JSON.stringify(z).includes(m.num));
    const vt = await mesa({ cuando: '+1 hour' }), t1 = await R.rsvCliente(u, vt.num, 'tarde', 10), t2 = await R.rsvCliente(u, vt.num, 'tarde', 7);
    ok(t1.ok && !t2.ok && avT(vt, 'biz_rsv_tarde').length === 1 && JSON.stringify(avT(vt, 'biz_rsv_tarde')[0]).includes('"min":"10"'), 'avisa que va tarde: el restaurante recibe un aviso con los minutos', { t1, t2, a: avT(vt, 'biz_rsv_tarde') });
    ok(avCx(cl) === 1 && avCx(cp) === 1 && avCx(sol) === 1 && avCx(aj) === 0 && avCx(X) === 0, `la cancela el cliente: un aviso al restaurante, y ninguno si no la canceló él (${[cl, cp, sol, aj, X].map(avCx)})`);
    ok((await R.rsvDe(u, cl.num)).cxNeg === null, 'la que cancela el cliente no dice que fue el restaurante');
    const sentada = await mesa({ detail: 'seated', cuando: '-10 minutes' }), tarde = await mesa({ cuando: '-2 hours' }), pend = await mesa({ status: 'pending' });
    ok(!(await paso(sentada, 'cancelar', 'otro')).ok && !(await paso(tarde, 'cancelar', 'otro')).ok && !(await paso(pend, 'cancelar', 'otro')).ok, 'ni con la gente sentada, ni pasada la hora que se guarda, ni una sin confirmar');

    console.log(' · «No llegaron», «Sí fuimos» y su corrección');
    ok((await R.rsvDe(u, tarde.num)).siFuimos === null && !(await R.rsvCliente(u, tarde.num, 'sifuimos')).ok, 'sin «No llegaron» no hay «Sí fuimos»');
    ok((await paso(tarde, 'nollegaron')).ok && (await R.rsvDe(u, tarde.num)).siFuimos === 'puede', 'marcada «No llegaron»: el cliente puede decir «Sí fuimos»');
    ok(!(await R.rsvCliente(otro, tarde.num, 'sifuimos')).ok, 'otra persona no lo puede decir');
    const s = await Promise.all([R.rsvCliente(u, tarde.num, 'sifuimos'), R.rsvCliente(u, tarde.num, 'sifuimos')]);
    ok(s.filter((z) => z.ok).length === 1 && (await eventos(tarde, 'noshow_disputed')) === 1 && (await R.rsvDe(u, tarde.num)).siFuimos === 'dicho', 'dos toques: se anota una vez');
    ok((await de(tarde)).det === 'noshow', 'decirlo no cambia nada por sí solo: lo corrige el restaurante');
    const otra = await mesa();
    ok((await R.mesaDetalle(B, otra.num)).historial.nos === 1, 'antes de corregir cuenta en su historial con ese restaurante');
    ok(!(await paso(tarde, 'sivinieron', undefined, B2)).ok && (await paso(tarde, 'sivinieron')).ok && !(await paso(tarde, 'sivinieron')).ok, '«Sí vinieron» lo corrige ese restaurante, una vez');
    // COM-14 · Corregida antes de que acabe la mesa: «Terminada» lleva la hora real, no hora más duración (que todavía no llega).
    const pronto = await mesa({ cuando: '-50 minutes' }); ok((await paso(pronto, 'nollegaron')).ok && (await paso(pronto, 'sivinieron')).ok, 'se corrige con la mesa todavía en su hora');
    const pf = await q1(`select to_char(o.done_at at time zone c.timezone, 'FMHH12:MI AM') as fin, o.done_at <= now() as ya, o.scheduled_at + make_interval(mins => o.duration_min) > now() as falta from operations o join cities c on c.id = o.city_id where o.id = $1::bigint`, [pronto.op]), pv = await R.rsvDe(u, pronto.num);
    ok(pf.ya && pf.falta && pv.st === 'done' && pv.fin === pf.fin, `y su página dice la hora real (${pv.fin})`, { pf, fin: pv.fin });
    // COM-15 · Los textos de los avisos de mesa.
    const T15 = (await db.query(`select key, body::text || coalesce(body_plazo::text, '') as t from notif_templates where key in ('biz_req', 'rsv_biz_cx')`)).rows, t15 = (k) => T15.find((z) => z.key === k).t;
    ok(!/Nuevo \{tipo\}|New \{tipo\}/.test(t15('biz_req')) && /\{min\}/.test(t15('biz_req')) && !/hay otras mesas|other tables/.test(t15('rsv_biz_cx')), 'los avisos no dicen «Nuevo reservación» ni prometen otras mesas');
    const fa15 = require('fs').readFileSync(require('path').join(__dirname, '../../apps/web/app/(app)/n/[id]/acciones-reserva.ts'), 'utf8'); ok(/tipo: \{ es: "Nueva reservación", en: "New reservation" \}, cliente, min: MESA_MIN,/.test(fa15), 'y los minutos son los del plazo de la mesa');
    const h = (await R.mesaDetalle(B, otra.num)).historial;
    ok((await de(tarde)).det === null && h.nos === 0 && h.vino === 2, 'corregida: ya no cuenta como que no llegó, y cuenta como que vino');
    const vieja = await mesa({ status: 'done', detail: 'noshow', cuando: '-9 days', hecho: '8 days' });
    ok((await R.rsvDe(u, vieja.num)).siFuimos === null && !(await R.rsvCliente(u, vieja.num, 'sifuimos')).ok && !(await paso(vieja, 'sivinieron')).ok, 'a los 8 días ya no se dice ni se corrige');

    console.log(' · escribir primero');
    const hilos = () => n1(`select count(*)::int as n from chat_threads where business_id = $1`, [B]);
    ok(!(await M.abrirHiloDe(B2, otra.num)).ok && !(await M.abrirHiloDe(B, vieja.num)).ok && !(await M.abrirHiloDe(B, 'R-0')).ok && (await hilos()) === 0, 'ni otro negocio, ni por algo de hace 8 días, ni con un número inventado');
    const a1 = await M.abrirHiloDe(B, otra.num), a2 = await M.abrirHiloDe(B, otra.num);
    ok(a1.ok && a2.ok && a1.id === a2.id && (await hilos()) === 1, 'abre una sola conversación, y la segunda vez es la misma');
    ok((await M.misHilos(u)).hilos.every((z) => z.negocio !== B), 'el cliente no ve nada hasta que le escriben');
    const c = await q1(`select context as ctx, operation_id::text as op, user_id::text as uid from chat_threads where id = $1::bigint`, [a1.id]);
    ok(c.ctx.es === `Reservación #${otra.num}` && c.op === otra.op && c.uid === u, 'la conversación dice de qué reservación es');
    const ped = await mesa({ kind: 'order' });
    ok((await M.abrirHiloDe(B, ped.num)).ok, 'también por un pedido (el que se recoge)');
    const sinMarcar = await mesa({ cuando: '-20 days' }); await db.query(`update operations set sent_at = now() - interval '21 days' where id = $1::bigint`, [sinMarcar.op]);
    ok(!(await M.abrirHiloDe(B, sinMarcar.num)).ok, 'una mesa vieja que nadie marcó no deja escribir para siempre');
    await db.query(`update operations set sent_at = now() - interval '30 days', scheduled_at = now() - interval '20 days', done_at = now() - interval '20 days' where user_id = $1::uuid and business_id = $2`, [u, B]);
    ok(!(await M.enviarNegocio(B, 'x', jefe, a1.id, 'Hola')).ok, 'una conversación vacía guardada tampoco sirve para escribirle semanas después');
    await db.query(`update operations set sent_at = now(), scheduled_at = now() + interval '1 day' where id = $1::bigint`, [otra.op]);
    await db.query(`update chat_threads set last_text = 'Hola', context = '{"es":"Pedido #1","en":"Order #1"}'::jsonb where id = $1::bigint`, [a1.id]);
    await M.abrirHiloDe(B, otra.num);
    ok((await q1(`select context->>'es' as c from chat_threads where id = $1::bigint`, [a1.id])).c === 'Pedido #1', 'abrirla otra vez no le cambia el tema a la conversación que ya tenían');
    await db.query(`update chat_threads set blocked_at = now() where id = $1::bigint`, [a1.id]);
    ok(!(await M.abrirHiloDe(B, otra.num)).ok && !(await M.puedeEscribirle(B, otra.num)) && !(await M.enviarNegocio(B, 'x', jefe, a1.id, 'Hola')).ok, 'a quien bloqueó no le escribe (no podría contestar)');
    await db.query(`update chat_threads set blocked_at = null where id = $1::bigint`, [a1.id]);

    console.log(' · otra hora para una confirmada');
    await db.query(`insert into reservation_settings (business_id, areas, periods) values ($1, '{"salon":{"on":true,"t":{"2":0,"4":1,"6":0,"8":0}}}'::jsonb, '{"cena":{"on":true,"f":1020,"t":1260}}'::jsonb) on conflict (business_id) do update set areas = excluded.areas, periods = excluded.periods`, [B]);
    await db.query(`update businesses set modules_on = array['rsv'] where id = $1`, [B]);
    for (let w = 0; w < 7; w++) await db.query(`insert into business_hours (business_id, weekday, open, ranges, module) values ($1, $2, true, '[["11:00","23:00"]]'::jsonb, '') on conflict do nothing`, [B, w]);
    const alas = async (h) => { const m = await mesa(); await db.query(`update operations set scheduled_at = (((now() at time zone 'America/New_York')::date + 5) + make_interval(mins => $2::int)) at time zone 'America/New_York' where id = $1::bigint`, [m.op, h]); return m; };
    const hm = async (m) => (await q1(`select to_char(scheduled_at at time zone 'America/New_York', 'HH24:MI') as h, status as st from operations where id = $1::bigint`, [m.op]));
    const P = await alas(1200), lleno = await alas(1050);
    const det = await R.mesaDetalle(B, P.num);
    ok(det.horas.length > 0 && !det.horas.includes(1200) && !det.horas.includes(1050), `las horas que se ofrecen tienen mesa (${det.horas.join(',')})`);
    ok(!(await R.rsvProponer(B, P.num, 1050, jefe)).ok && !(await R.rsvProponer(B, P.num, 1200, jefe)).ok && !(await R.rsvProponer(B2, P.num, det.horas.at(-1), jefe)).ok, 'ni una hora sin mesa, ni la misma, ni otro negocio');
    const N = det.horas.at(-1), at = `${Math.floor(N / 60)}:${String(N % 60).padStart(2, '0')}`;
    const dos = await Promise.all([R.rsvProponer(B, P.num, N, jefe), R.rsvProponer(B, P.num, N, jefe)]);
    ok(dos.filter((z) => z.ok).length === 1 && (await hm(P)).h === '20:00' && (await hm(P)).st === 'confirmed', 'dos toques: una propuesta, y la mesa sigue en pie a su hora');
    const vp = await R.rsvDe(u, P.num);
    const visto = (h) => `${vp.prop.ymd} ${h}`; // lo que se contesta es el día y la hora que se vieron
    ok(vp.st === 'ok' && vp.prop && vp.prop.at === at && vp.prop.visto === visto(at) && vp.prop.ymd === vp.ymd && vp.alt === null, 'el cliente la ve con su mesa todavía confirmada');
    ok(!(await R.mesaDetalle(B, lleno.num)).horas.includes(N), 'la mesa propuesta queda guardada: no se ofrece a otra');
    ok(!(await R.rsvContestar(otro, P.num, true, visto(at))).ok && !(await R.rsvContestar(u, P.num, true, visto('12:00'))).ok && !(await R.rsvContestar(u, P.num, true, at)).ok, 'ni otra persona, ni otra hora de la que vio');
    const tres = await Promise.all([R.rsvContestar(u, P.num, true, visto(at)), R.rsvContestar(u, P.num, true, visto(at))]);
    ok(tres.filter((z) => z.ok).length === 1 && (await hm(P)).h === at, `la acepta una vez y la mesa pasa a esa hora (${(await hm(P)).h})`);
    ok((await R.rsvProponer(B, P.num, 1200, jefe)).ok && (await R.rsvContestar(u, P.num, false, visto('20:00'))).ok && (await hm(P)).h === at, '«Me quedo»: la mesa sigue como estaba');
    await R.rsvProponer(B, P.num, 1200, jefe); await db.query(`update change_proposals set respond_by = now() - interval '1 minute' where operation_id = $1::bigint and status = 'open'`, [P.op]);
    const n0 = A.avisados.length, Q = await alas(1200); await R.rsvProponer(B, Q.num, 1230, jefe);
    const blq = (await q1(`insert into reservation_blocks (business_id, day) select $1, (scheduled_at at time zone 'America/New_York')::date from operations where id = $2::bigint returning id::text`, [B, Q.op])).id;
    ok(!(await R.rsvContestar(u, Q.num, true, visto('20:30'))).ok && (await hm(Q)).h === '20:00', 'si cerró ese día después de proponer, no la mueve a un día cerrado: su mesa sigue');
    await db.query(`update reservation_blocks set removed_at = now() where id = $1::bigint`, [blq]); await db.query(`update operations set status = 'cancelled' where id = $1::bigint`, [Q.op]);
    const lejos = await mesa(); await db.query(`update reservation_settings set max_days = 7 where business_id = $1`, [B]); await db.query(`update operations set scheduled_at = scheduled_at + interval '10 days' where id = $1::bigint`, [lejos.op]);
    ok((await R.mesaDetalle(B, lejos.num)).horas.length === 0, 'más lejos de lo que hoy se reserva: no ofrece horas de otro día'); await db.query(`update reservation_settings set max_days = 30 where business_id = $1`, [B]);

    console.log(' · la nota y lo que contestó: solo mientras el restaurante las necesita');
    const nt = await mesa(); await db.query(`update operations set customer_note = 'Silla de bebé', details = details || '{"occ":"cumple","needs":["bebe"],"otherName":"Ana"}'::jsonb where id = $1::bigint`, [nt.op]);
    const lee = async () => { const a = await R.mesaDetalle(B, nt.num), b = (await R.mesasPanel(B, 'es', { q: nt.num })).filas[0], c = await R.rsvDe(u, nt.num); return `${a.nota ? 1 : 0}${a.needs.length}${a.occ ? 1 : 0}${a.otro ? 1 : 0}|${b.nota ? 1 : 0}${b.needs.length}${b.occ ? 1 : 0}|${c.nota ? 1 : 0}`; };
    ok(await lee() === '1111|111|1', `confirmada: la ve (${await lee()})`);
    await db.query(`update operations set scheduled_at = now() - interval '3 days' where id = $1::bigint`, [nt.op]); ok(await lee() === '0000|000|1', `hace 3 días y sin marcar: ya no; quien la escribió, siempre (${await lee()})`);
    await db.query(`update operations set scheduled_at = now() + interval '1 day', status = 'cancelled' where id = $1::bigint`, [nt.op]); ok(await lee() === '0000|000|1', `cancelada: no (${await lee()})`);
    await R.vencerMesas({ numero: P.num }); await R.vencerMesas({ numero: P.num });
    ok(!(await R.rsvContestar(u, P.num, true, visto('20:00'))).ok && (await hm(P)).h === at && (await hm(P)).st === 'confirmed' && A.avisados.slice(n0).filter((z) => z[2] === 'biz_rsv_prop_fin').length === 1, 'sin respuesta: se cierra, la mesa sigue y el restaurante se entera una vez');
    await db.query(`update users set status = 'banned' where id = $1::uuid`, [u]);
    ok(!(await M.abrirHiloDe(B, otra.num)).ok, 'a una cuenta expulsada no se le escribe');
    await db.query(`update users set status = 'active' where id = $1::uuid`, [u]);

    console.log(' · S12: el restaurante ve cuántos esperan mesa, sin nombres');
    const v2 = await A.usuario('EsperaDos'), ciudad = (await q1(`select city_id as c from businesses where id = $1`, [B])).c;
    const anota = async (uid, dias, hm, per, st, hold = null) => db.query(`insert into reservation_waitlist (city_id, business_id, user_id, day, at_min, starts_at, party_size, status, hold_id) select $1, $2, $3::uuid, d, extract(hour from $5::time)::int * 60, (d + $5::time) at time zone 'America/New_York', $6::int, $7, $8::uuid from (select (now() at time zone 'America/New_York')::date + $4::int as d) x`, [ciudad, B, uid, dias, hm, per, st, hold]);
    const guardada = (await q1(`insert into reservation_holds (business_id, user_id, starts_at, party_size, area, expires_at) values ($1, $2::uuid, now() + interval '3 days', 2, 'salon', now() + interval '10 minutes') returning id::text as id`, [B, u])).id;
    await anota(u, 2, '19:00', 4, 'waiting'); await anota(v2, 2, '19:00', 4, 'waiting'); await anota(u, 2, '20:00', 2, 'offered', guardada); await anota(u, 3, '19:00', 2, 'left'); await anota(v2, 3, '19:00', 2, 'offered', '00000000-0000-4000-8000-000000000000');
    const E = await W.esperanMesa(B);
    ok(E.length === 2 && E[0].h === 1140 && E[0].p === 4 && E[0].esperan === 2 && E[0].dia === 2 && E[1].h === 1200 && E[1].esperan === 0 && E[1].guardadas === 1, 'junta por día, hora y personas; quien se quitó o dejó pasar su mesa no cuenta');
    ok(JSON.stringify(Object.keys(E[0]).sort()) === JSON.stringify(['dia', 'esperan', 'guardadas', 'h', 'p', 'ymd']), 'sin nombre, teléfono ni número de nadie');
    ok((await W.esperanMesa('sabor-dominicano')).every((x) => !(x.dia === 2 && x.h === 1140 && x.p === 4 && x.esperan === 2)), 'cada restaurante ve solo su fila');
    await db.query(`update reservation_waitlist set status = 'left', ended_at = now() where business_id = $1 and status in ('waiting', 'offered')`, [B]);
  } catch (e) { A.fallo(e); }
  finally { // su restaurante queda sin reservas en línea ni horario, como nació
    await db.query(`delete from reservation_settings where business_id = $1`, [negocioPropio]).catch(() => undefined);
    await db.query(`delete from business_hours where business_id = $1`, [negocioPropio]).catch(() => undefined);
  }
  await A.cerrar('c11-mesa-base');
})();
