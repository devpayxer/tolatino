// 23 dic (Citas · salidas, B4; reglas 8, 9, 10, 11 y 13 de docs/diseno/plan/citas-dinero-salidas.md) · El negocio con una cita confirmada que no empezó, con el servidor real (las acciones del
// panel y de «Tu cita»), en Auto, Hogar, Belleza, Doctores y Profesionales:
//   1. «Voy en camino», solo cerca de la hora, y el valor se cambia en Configuración.   2. Pasarla a otra persona: solo a quien hace el servicio, trabaja y está libre con su margen; licencia; sillas.
//   3. Proponer otra hora: la cita sigue confirmada; una sola propuesta; aceptar mueve la franja; rechazar o vencer no cambia nada.   4. Cancelar: vuelve todo aunque sea tarde, con motivo y permiso.
//   5. Las carreras: gana uno y el dinero va con él.   6. La vista del equipo de To'Latino no escribe.
const { chromium } = require('playwright');
const X = require('../lib/citas-negocio-base.cjs');
const { sql, ok, bien, malo, msg, accion, idDe, cita, op, est, pago, salio, avisos, aviso, eventos, abiertas, barrido, deOp, primero, B, TZ, RUN } = X;
const M1 = { d: 1, h: 10 }, hora = (n) => op(n, `to_char(scheduled_at at time zone '${TZ}', 'HH24:MI') || '|' || ((scheduled_at at time zone '${TZ}')::date - (now() at time zone '${TZ}')::date)`);
const quien = (n) => op(n, 'member_id');

(async () => {
  const br = await chromium.launch(); let volver = null;
  try {
    const Ana = await X.persona(br, 'Ana'), Eva = await X.persona(br, 'Eva'), Dora = await X.persona(br, 'Dora'), Sol = await X.persona(br, 'Sol'), Leo = await X.persona(br, 'Leo');
    const N = { auto: X.negocio('NEG-AUTO', 'auto', Dora), hogar: X.negocio('NEG-HOGAR', 'hogar', Dora), bell: X.negocio('NEG-BELL', 'bell', Dora), silla: X.negocio('NEG-BELL', 'silla', Dora, { chair: true }), salud: X.negocio('NEG-SALUD', 'salud', Dora), pro: X.negocio('NEG-PRO', 'pro', Dora) };
    await Dora.p.goto(B + `/panel/${N.auto.id}/hoy`); await Ana.p.goto(B + '/'); await Eva.p.goto(B + '/');
    const AC = 'acciones-citas', PASO = idDe('citaResponder', AC), VER = idDe('citaSalidas', AC), HORAS = idDe('citaHorasNuevas', AC), PASAR = idDe('citaPasar', AC), PROP = idDe('citaProponer', AC), CX = idDe('citaCancelar', AC), CAMBIO = idDe('citaCambioResponder', AC);
    const QUE = idDe('citaAccion', 'cita/[num]/acciones');
    const paso = (n, num, p, q = Dora.p) => accion(q, PASO, [n.id, num, p, null, null]), ver = (n, num, q = Dora.p) => accion(q, VER, [n.id, num]), horas = (n, num, i, q = Dora.p) => accion(q, HORAS, [n.id, num, i]);
    const pasar = (n, num, m, q = Dora.p) => accion(q, PASAR, [n.id, num, m]), prop = (n, num, i, m, q = Dora.p) => accion(q, PROP, [n.id, num, i, m]), cx = (n, num, mot = 'Se enfermó quien atiende', q = Dora.p) => accion(q, CX, [n.id, num, mot]);
    const yo = (num, que, q = Ana.p) => accion(q, QUE, [num, que, null, 999999]); // S-62 · acepta lo que cueste cancelar: lo que se compara es de cita-costo-visto
    let r, rs;

    console.log('1 · «Voy en camino»');
    const c1 = cita(N.hogar.id, Ana, 'hogar', 200), c2 = cita(N.hogar.id, Ana, 'hogar', 100), c3 = cita(N.auto.id, Ana, 'auto', 200, { dom: true });
    malo(await paso(N.hogar, c1, 'camino'), /desde 2 horas antes de las? /, 'Hogar, 200 minutos antes: todavía no'); malo(await paso(N.auto, c3, 'camino'), /2 horas antes/, 'Auto a domicilio, igual'); ok(est(c1) === 'confirmed||' && est(c3) === 'confirmed||', 'y nada cambia');
    ok((await ver(N.hogar, c1))?.camino?.puede === false && (await ver(N.hogar, c2))?.camino?.puede === true, 'el panel lo sabe antes de tocar'); bien(await paso(N.hogar, c2, 'camino'), 'camino'); ok(est(c2) === 'confirmed|road|', '100 minutos antes, sí');
    // Desde Configuración, por su acción real: lo que se sale de los límites no entra; lo que entra aplica ya.
    const S = await (await br.newContext(X.TEL)).newPage(); await X.entrar(S, '5705550199'); await S.goto(B + '/admin'); const CFG = idDe('configCambiar', 'acciones-config'); volver = X.configurar('cita_camino_min', 120);
    r = await accion(S, CFG, ['cita_camino_min', '20', 'prueba']); ok(r?.ok === false && /30/.test(r.mensaje), `fuera de los límites no (${r?.mensaje})`);
    bien(await accion(S, CFG, ['cita_camino_min', '240', 'prueba']), 'configuración'); bien(await paso(N.hogar, c1, 'camino'), 'camino con 240'); ok(est(c1) === 'confirmed|road|', 'con 240 minutos, la de 200 sí'); volver(); volver = null;

    console.log('2 · Pasarla a otra persona');
    for (const [k, rubro] of [['auto', 'auto'], ['hogar', 'hogar'], ['bell', '']]) {
      const n = N[k], it = X.servicio(n.id, rubro ? 'fijo' : null, 8900), nadie = [[23, 24], [23, 24], [23, 24], [23, 24], [23, 24], [23, 24], [23, 24]];
      const sabe = X.miembro(n.id, 'Rita Mora'), noSabe = X.miembro(n.id, 'Beto Ruiz'), noRecibe = X.miembro(n.id, 'Tito Paz', { recibe: false }), noTrabaja = X.miembro(n.id, 'Lola Gil', { wk: nadie }), ocupada = X.miembro(n.id, 'Nora Sanz');
      X.hace(it, n.dueno, sabe, noRecibe, noTrabaja, ocupada); const otra = cita(n.id, Eva, rubro, { d: 1, h: 12 }, { con: ocupada, svc: it });
      // La de Nora empieza a las 12:00: la de 10:00 a 12:00 cabe justo, pero con 30 minutos de margen ya no.
      const x = cita(n.id, Ana, rubro, M1, { svc: it, dep: 2000, dur: 120, buf: 30 }), v = await ver(n, x), L = v?.pasar?.personas ?? [];
      ok(v?.pasar?.puede === true && L.map((p) => p.id).join() === sabe, `${k}: la lista del servidor solo trae a quien puede (${L.map((p) => p.nombre).join(', ')})`);
      for (const [m, por] of [[noSabe, 'no hace el servicio'], [noRecibe, 'no recibe citas'], [noTrabaja, 'no trabaja a esa hora'], [ocupada, 'la tiene ocupada con su margen'], [N.silla.dueno, 'es de otro negocio']]) { r = await pasar(n, x, m); if (r?.ok !== false || quien(x) !== n.dueno) throw new Error('ASSERT ' + por); }
      ok(true, `${k}: a quien no hace el servicio, no recibe, no trabaja, está ocupada o es de otro negocio, no`);
      const antes = hora(x); bien(await pasar(n, x, sabe), 'pasar');
      ok(quien(x) === sabe && hora(x) === antes && est(x) === 'confirmed||' && pago(x) === 'captured|0' && salio(x) === '0|0', `${k}: la tiene Rita, a la misma hora y sin tocar el dinero`);
      ok(avisos(x, 'cita_pasada_libre') === 1 && /Rita/.test(aviso(x, 'cita_pasada_libre')) && !/Oak St/.test(aviso(x, 'cita_pasada_libre')) && eventos(x, 'reassigned') === 1, `${k}: el cliente recibe el nombre («${aviso(x, 'cita_pasada_libre')}»)`);
      ok(sql(`select count(*) from audit_entries where action = 'cita.pasar' and after->>'cita' = '${x}' and after->>'ahora' = 'Rita Mora'`) === '1', `${k}: queda en la auditoría`);
      // Dos citas a la misma hora para la misma persona, a la vez: entra una.
      const h1 = { d: 2, h: 14 }, a = cita(n.id, Ana, rubro, h1, { svc: it }), b = cita(n.id, Eva, rubro, h1, { svc: it }); rs = await Promise.all([pasar(n, a, sabe), pasar(n, b, sabe)]);
      ok(rs.filter((y) => y?.ok).length === 1 && [a, b].filter((y) => quien(y) === sabe).length === 1, `${k}: dos a la vez a la misma persona y hora, una`);
      const emp = cita(n.id, Ana, rubro, 30, { svc: it, paso: rubro ? 'in' : 'live' }); r = await ver(n, emp); ok((k === 'hogar' ? r?.pasar?.puede === false && r.hora.puede === false && r.cancelar.puede === true : r === null) && (await pasar(n, emp, sabe))?.ok === false, `${k}: empezada, ya no${k === 'hogar' ? ' (en la casa, solo cancelar)' : ''}`);
      void otra;
    }
    const its = X.servicio(N.silla.id, null, 4000), r1 = X.miembro(N.silla.id, 'Raúl Silla', { kind: 'renter', silla: 1 }), r2 = X.miembro(N.silla.id, 'Ciro Silla', { kind: 'renter', silla: 2 });
    const s1 = cita(N.silla.id, Ana, '', M1, { con: r1, svc: its, dep: 1000 }), s2 = cita(N.silla.id, Ana, '', { d: 1, h: 15 }, { con: r1, svc: its }), s3 = cita(N.silla.id, Ana, '', { d: 1, h: 18 }, { con: N.silla.dueno, svc: its, dep: 1000 });
    r = await ver(N.silla, s1); ok(r?.pasar?.puede === false && /cuenta de esa silla/.test(r.pasar.no.es) && r.cancelar.puede === true, 'silla rentada con depósito: no se pasa, y se dice por qué'); malo(await pasar(N.silla, s1, r2), /Cancela la cita/, 'tampoco por la acción'); ok(quien(s1) === r1, 'sigue en su silla');
    r = await pasar(N.silla, s3, r2); ok(r?.ok === false && quien(s3) === N.silla.dueno, 'ni a una silla rentada, si el depósito ya está en la cuenta del local'); bien(await pasar(N.silla, s2, r2), 'silla sin depósito'); ok(quien(s2) === r2, 'sin depósito, sí');
    for (const [k, tpl] of [['salud', 'sal_cita_pasada_libre'], ['pro', 'cita_pasada_libre']]) {
      const n = N[k], it = X.servicio(n.id, 'cons', 5000), sin = X.miembro(n.id, 'Dr. Sin Licencia'), vencida = X.miembro(n.id, 'Dr. Vencido'), con = X.miembro(n.id, 'Dra. Vera Luz');
      const lic = (m, st, hasta) => { const id = primero(sql(`insert into licenses (business_id, kind, title, status, city_id, member_id) values ('${n.id}', 'prueba', '{"es":"Licencia","en":"License"}'::jsonb, 'review', 'hzl', '${m}') returning id`)); if (st === 'valid') sql(`update licenses set status = 'valid', checked_at = now(), expires_on = current_date + ${hasta} where id = ${id}`); };
      lic(sin, 'review', 300); lic(vencida, 'valid', -5); const justa = X.miembro(n.id, 'Dr. Vence Pronto'); lic(justa, 'valid', 0); /* vigente hoy, pero no el día de la cita */ const x = cita(n.id, Ana, k, M1, { svc: it }); malo(await pasar(n, x, sin), /licencia verificada/, `${k}: nadie más con licencia verificada, no se pasa`);
      lic(con, 'valid', 300); r = await ver(n, x); ok(r.pasar.personas.map((p) => p.id).join() === con, `${k}: solo quien la tiene verificada y sin vencer`); for (const m of [sin, vencida, justa]) if ((await pasar(n, x, m))?.ok !== false) throw new Error('ASSERT licencia');
      bien(await pasar(n, x, con), 'con licencia'); ok(quien(x) === con && avisos(x, tpl) === 1 && (k === 'pro' || !/Vera|Negocio/.test(aviso(x, tpl))), `${k}: se pasa, con su aviso («${aviso(x, tpl)}»)`);
    }

    console.log('3 · Proponer otra hora');
    const viejo = { rec24: '2026-01-01', rec2: '2026-01-01', late: 10 };
    for (const [k, rubro] of [['auto', 'auto'], ['hogar', 'hogar'], ['bell', '']]) {
      const n = N[k], x = cita(n.id, Ana, rubro, { d: 3, h: 10 }, { dep: 2000, det: viejo }), antes = hora(x);
      r = await horas(n, x, 3); ok(r?.dias?.length === 14 && r.sl.some((h) => h.m === 840 && h.free) && !r.sl.some((h) => h.m === 600), `${k}: las horas salen de su agenda, sin la que ya tiene`);
      malo(await prop(n, x, 3, 600), /no está libre/, `${k}: su misma hora no`); rs = await Promise.all([prop(n, x, 3, 840), prop(n, x, 4, 960)]);
      ok(rs.filter((y) => y?.ok).length === 1 && abiertas(x) === '1' && est(x) === 'confirmed||' && hora(x) === antes, `${k}: dos a la vez, queda una propuesta; la cita sigue confirmada a su hora`);
      ok(avisos(x, 'cita_prop') === 1 && !/Oak St/.test(aviso(x, 'cita_prop')), `${k}: aviso al cliente («${aviso(x, 'cita_prop')}»)`); malo(await prop(n, x, 5, 840), /sin responder/, `${k}: mientras esté abierta, no hay otra`);
      r = await ver(n, x); ok(r?.propuesta?.de === 'negocio' && r.hora.puede === false && r.pasar.puede === false, `${k}: el panel dice que espera respuesta`);
      const m = Number(sql(`select proposed->>'m' from change_proposals where status = 'open' and operation_id = ${deOp(x)}`)); r = await yo(x, 'aceptar', Eva.p); ok(r?.ok === false && hora(x) === antes, `${k}: solo la contesta su dueña`);
      rs = await Promise.all([yo(x, 'aceptar'), yo(x, 'aceptar')]);
      ok(rs.filter((y) => y?.ok).length === 1 && op(x, `(extract(hour from scheduled_at at time zone '${TZ}') * 60)::int`) === String(m) && est(x) === 'confirmed||' && pago(x) === 'captured|0' && X.cobros(x) === '1|2000', `${k}: aceptada una vez; se mueve sin cobrar otra vez`);
      ok(op(x, `details ?| array['rec24', 'rec2', 'late']`) === 'f' && (rubro !== 'hogar' || op(x, `(details->>'win')::int`) === String(m + 120)) && avisos(x, 'biz_cita_alt_ok') === 1, `${k}: la franja y los recordatorios van con la hora nueva, y el negocio lo sabe`);
    }
    const p1 = cita(N.bell.id, Ana, '', { d: 4, h: 9 }), h1 = hora(p1); bien(await prop(N.bell, p1, 4, 660), 'proponer'); bien(await yo(p1, 'nogracias'), 'no gracias');
    ok(est(p1) === 'confirmed||' && hora(p1) === h1 && abiertas(p1) === '0' && avisos(p1, 'biz_cita_prop_no') === 1, 'rechazada: la cita sigue igual, y el negocio lo sabe');
    const p2 = cita(N.bell.id, Ana, '', { d: 4, h: 14 }), h2 = hora(p2); bien(await prop(N.bell, p2, 4, 660), 'proponer'); sql(`update change_proposals set respond_by = now() - interval '1 minute' where status = 'open' and operation_id = ${deOp(p2)}`);
    r = await yo(p2, 'aceptar'); ok(r?.ok === false && est(p2) === 'confirmed||' && hora(p2) === h2, `vencida no se acepta (${msg(r)})`); await barrido('citas'); ok(abiertas(p2) === '0' && avisos(p2, 'biz_cita_prop_fin') === 1 && eventos(p2, 'alt_expired') === 1 && est(p2) === 'confirmed||', 'vence sola: nada cambia, y se avisa una vez'); bien(await prop(N.bell, p2, 4, 720), 'otra después de vencer');
    // Mientras tanto, otra cita tomó esa hora: aceptar lo revisa otra vez.
    cita(N.bell.id, Eva, '', { d: 4, h: 12 }); malo(await yo(p2, 'aceptar'), /ya no está libre/, 'si otra persona tomó esa hora, no se acepta'); ok(hora(p2) === h2 && est(p2) === 'confirmed||', 'y la cita sigue como estaba');
    // Del lado del cliente: con una propuesta abierta no pide otro cambio, y con un cambio pedido el negocio no propone.
    // Decisión DE · con la página oculta, lo ya aceptado se termina: el negocio propone y pasa, y el cliente acepta.
    const ph = cita(N.bell.id, Ana, '', { d: 4, h: 18 }); sql(`update businesses set status = 'hidden' where id = '${N.bell.id}'`);
    ok(Array.isArray((await horas(N.bell, ph, 4))?.dias), 'página oculta: el negocio ve sus horas para lo aceptado'); bien(await prop(N.bell, ph, 4, 1200), 'página oculta: propone'); bien(await yo(ph, 'aceptar'), 'página oculta: el cliente acepta'); ok(/^20:00/.test(hora(ph)), 'página oculta: la cita se movió');
    sql(`update businesses set status = 'active' where id = '${N.bell.id}'`);
    const VIS = idDe('pedirCambio', 'visita/acciones'), p3 = cita(N.hogar.id, Ana, 'hogar', { d: 5, h: 10 }); bien(await prop(N.hogar, p3, 5, 960), 'proponer'); await Ana.p.goto(B + `/cita/${p3}`);
    malo(await accion(Ana.p, VIS, [N.hogar.id, p3, 5, 1080]), /contesta esa primero/, 'el cliente contesta esa antes de pedir otra'); bien(await yo(p3, 'nogracias'), 'no'); bien(await accion(Ana.p, VIS, [N.hogar.id, p3, 5, 1080]), 'pide un cambio');
    malo(await prop(N.hogar, p3, 5, 960), /sin responder/, 'con el cambio del cliente abierto, el negocio no propone'); ok(abiertas(p3) === '1', 'nunca dos'); bien(await accion(Dora.p, CAMBIO, [N.hogar.id, p3, 'aceptar']), 'cambio'); ok(hora(p3).startsWith('18:00') && op(p3, `details->>'win'`) === '1200', 'la del cliente se acepta y mueve la franja');
    const p4 = cita(N.hogar.id, Ana, 'hogar', { d: 6, h: 10 }, { det: { emer: { num: 'S-1' } } }), p5 = cita(N.hogar.id, Ana, 'hogar', { d: 6, h: 14 }, { det: { k: 'plan', plan: 'PL-0' } }), p6 = cita(N.bell.id, Ana, '', 10);
    malo(await prop(N.hogar, p4, 6, 960), /urgencia/, 'una urgencia no cambia de hora'); malo(await prop(N.hogar, p5, 6, 960), /plan/, 'una visita de plan, tampoco'); malo(await prop(N.bell, p6, 1, 960), /muy poco/, 'a 10 minutos, no da tiempo');
    const p7 = cita(N.hogar.id, Ana, 'hogar', 60); sql(`insert into change_proposals (operation_id, kind, proposed, side, respond_by) values (${deOp(p7)}, 'time', '{"ymd":"2099-01-01","m":600}'::jsonb, 'business', now() + interval '30 minutes')`); bien(await paso(N.hogar, p7, 'camino'), 'camino'); ok(abiertas(p7) === '0', 'al empezar la cita se cierra la propuesta');

    // Cada propuesta y cada cambio de persona le llegan al cliente: tres por cita, y no más.
    const pv = cita(N.auto.id, Ana, 'auto', { d: 12, h: 10 }); for (let i = 0; i < 3; i++) { bien(await prop(N.auto, pv, 12, 840 + i * 60), 'proponer'); bien(await yo(pv, 'nogracias'), 'no gracias'); }
    malo(await prop(N.auto, pv, 12, 1080), /Ya propusiste 3 horas/, 'la cuarta hora no se propone'); ok(avisos(pv, 'cita_prop') === 3 && abiertas(pv) === '0', 'y el cliente recibió tres avisos, no más');
    const itv = X.servicio(N.auto.id, 'fijo', 8900), ma = X.miembro(N.auto.id, 'Ada Sol'), mb = X.miembro(N.auto.id, 'Bea Mar'); X.hace(itv, ma, mb); const px = cita(N.auto.id, Ana, 'auto', { d: 13, h: 10 }, { svc: itv });
    for (const m of [ma, mb, ma]) bien(await pasar(N.auto, px, m), 'pasar'); malo(await pasar(N.auto, px, mb), /Ya cambiaste 3 veces/, 'ni se pasa de mano una cuarta vez'); ok(quien(px) === ma && avisos(px, 'cita_pasada_libre') === 3, 'sigue con la última persona');
    // Con confirmación al instante, un cambio dentro del plazo de cancelar tarde lo acepta el negocio; uno a tiempo queda solo.
    sql(`insert into booking_policies (business_id, auto_approve, cancel_free_h) values ('${N.hogar.id}', true, 24) on conflict (business_id) do update set auto_approve = true, cancel_free_h = 24`);
    const tarde = cita(N.hogar.id, Ana, 'hogar', 5 * 60, { dep: 2000 }), aTiempo = cita(N.hogar.id, Ana, 'hogar', { d: 12, h: 10 }, { dep: 2000 }), hT = hora(tarde), hA = hora(aTiempo); await Ana.p.goto(B + `/cita/${tarde}`);
    bien(await accion(Ana.p, VIS, [N.hogar.id, tarde, 12, 840]), 'cambio tardío'); ok(hora(tarde) === hT && abiertas(tarde) === '1', 'cambiar tarde: la cita no se mueve hasta que el negocio acepta');
    bien(await accion(Ana.p, VIS, [N.hogar.id, aTiempo, 13, 840]), 'cambio a tiempo'); ok(hora(aTiempo) !== hA && abiertas(aTiempo) === '0', 'cambiar a tiempo: queda sola');
    bien(await yo(tarde, 'cancelar'), 'cancelar tarde'); ok(est(tarde) === 'cancelled||tarde' && salio(tarde) === '0|0', 'y cancelarla después sigue siendo tarde: el depósito se queda');
    sql(`update booking_policies set auto_approve = false, cancel_free_h = 2 where business_id = '${N.hogar.id}'`);

    console.log('4 · Cancelar');
    for (const [n, uid, acc] of [[N.auto, Sol.id, 'ord'], [N.hogar, Sol.id, 'ord'], [N.bell, Sol.id, 'ord'], [N.auto, Leo.id, 'svc']]) X.miembro(n.id, 'Equipo CN', { uid, acc, recibe: false }); await Sol.p.goto(B + '/'); await Leo.p.goto(B + '/');
    for (const [k, rubro] of [['auto', 'auto'], ['hogar', 'hogar'], ['bell', '']]) {
      const n = N[k], x = cita(n.id, Ana, rubro, 45, { dep: 2000 }); malo(await cx(n, x, ' a '), /motivo/, `${k}: sin motivo no`);
      r = await ver(n, x, Sol.p); ok(r?.cancelar?.puede === false && r.cancelar.vuelve === 0, `${k}: sin permiso de Cobros, el panel dice que no (y no manda cuánto volvería)`); malo(await cx(n, x, 'No puedo llegar', Sol.p), /permiso de Cobros/, `${k}: y el servidor tampoco`); ok(est(x) === 'confirmed||' && salio(x) === '0|0', `${k}: nada cambió`);
      bien(await prop(n, x, 2, 1200), 'proponer'); rs = await Promise.all([cx(n, x), cx(n, x)]); const g = rs.find((y) => y?.ok);
      ok(rs.filter((y) => y?.ok).length === 1 && est(x) === 'cancelled||negocio' && op(x, `cancelled_by || '|' || (details->>'perdio') || '|' || (details->>'motivoNeg')`) === 'business|false|Se enfermó quien atiende', `${k}: dos a la vez, una; cancelada por el negocio, con su motivo`);
      ok(pago(x) === 'refunded|2000' && salio(x) === '1|2000' && g.devolucion.hechas === 1, `${k}: a 45 minutos, vuelven los $20 enteros, una vez`);
      ok(avisos(x, 'cita_biz_cx') === 1 && /\$20/.test(aviso(x, 'cita_biz_cx')) && !/Oak St|enfermó/.test(aviso(x, 'cita_biz_cx')) && avisos(x, 'biz_cita_cx') === 0 && abiertas(x) === '0', `${k}: aviso al cliente («${aviso(x, 'cita_biz_cx')}»); la propuesta se cierra`);
      ok(sql(`select count(*) from audit_entries where action = 'cita.cancelar' and after->>'cita' = '${x}'`) === '1', `${k}: queda en la auditoría`);
      const y = cita(n.id, Ana, rubro, 45); bien(await cx(n, y, 'No puedo llegar', Sol.p), 'sin dinero'); ok(est(y) === 'cancelled||negocio' && salio(y) === '0|0', `${k}: sin dinero de por medio basta «Hoy y pedidos»`);
    }
    const z0 = cita(N.auto.id, Ana, 'auto', 500); for (const q of [Leo.p, Eva.p]) for (const f of [() => cx(N.auto, z0, 'No puedo', q), () => pasar(N.auto, z0, N.auto.dueno, q), () => prop(N.auto, z0, 2, 600, q)]) if ((await f())?.ok !== false) throw new Error('ASSERT permiso'); ok(est(z0) === 'confirmed||' && (await ver(N.auto, z0, Leo.p)) === null, 'sin «Hoy y pedidos», o de fuera, nada'); r = await cx(N.hogar, z0); ok(r?.ok === false && est(z0) === 'confirmed||', 'ni desde otro negocio');
    await Ana.p.goto(B + `/cita/${cita(N.auto.id, Ana, 'auto', 700)}`); const z1 = cita(N.hogar.id, Ana, 'hogar', 45, { dep: 1500, pago: 'held' }), z2 = cita(N.hogar.id, Ana, 'hogar', 45, { dep: 1500, pago: 'held', sim: 'succeeded' }), z3 = cita(N.hogar.id, Ana, 'hogar', 45, { dep: 1500, paso: 'road' }), z4 = cita(N.hogar.id, Ana, 'hogar', 45, { dep: 1500, paso: 'in' });
    bien(await cx(N.hogar, z1), 'retenido'); ok(pago(z1) === 'released|0' && salio(z1) === '0|0', 'lo retenido se suelta'); bien(await cx(N.hogar, z2), 'ya cobrado'); ok(pago(z2) === 'refunded|1500' && salio(z2) === '1|1500', 'lo que decía «retenido» y ya estaba cobrado, vuelve');
    bien(await cx(N.hogar, z3), 'en camino'); ok(est(z3) === 'cancelled|road|negocio' && salio(z3) === '1|1500', 'también si ya iba en camino: el cliente no pierde nada'); bien(await cx(N.hogar, z4), 'en la casa'); ok(est(z4) === 'cancelled|in|negocio' && salio(z4) === '1|1500', 'y ya en la casa, sin nada aprobado: vuelve todo');
    const z4b = cita(N.hogar.id, Ana, 'hogar', 45, { dep: 1500, paso: 'work' }), z4c = cita(N.auto.id, Ana, 'auto', 45, { dep: 1500, paso: 'in' }); malo(await cx(N.hogar, z4b), /ya aprobó/, 'trabajando, no'); r = await cx(N.auto, z4c); ok(r?.ok === false && est(z4b) === 'confirmed|work|' && est(z4c) === 'confirmed|in|' && salio(z4b) === '0|0' && salio(z4c) === '0|0', 'ni el carro que ya está en el taller');
    await Ana.p.goto(B + `/cita/${z1}`); ok(/motivoNeg\\?":\\?"Se enfermó quien atiende/.test(await Ana.p.content()), 'el cliente lee el motivo en su cita');
    const z5 = cita(N.salud.id, Ana, 'salud', 300); bien(await cx(N.salud, z5, 'Motivo privado del consultorio'), 'salud'); ok(avisos(z5, 'sal_cita_biz_cx') === 1 && !/Negocio|privado/.test(aviso(z5, 'sal_cita_biz_cx')) && sql(`select count(*) from audit_entries where after->>'cita' = '${z5}' and after::text like '%privado%'`) === '0', 'Doctores: aviso neutro, y el motivo no va a la auditoría');
    const zp = cita(N.pro.id, Ana, 'pro', 300); malo(await cx(N.pro, zp, 'Llámame al 570-555-0142 y lo vemos'), /teléfonos/, 'un teléfono en el motivo no pasa'); bien(await cx(N.pro, zp, 'Tu caso necesita otra oficina'), 'pro');
    ok(sql(`select count(*) from audit_entries where after->>'cita' = '${zp}' and after::text ~ 'otra oficina'`) === '0' && sql(`select count(*) from operation_events where operation_id = ${deOp(zp)} and note::text ~ 'otra oficina'`) === '0' && op(zp, `details->>'motivoNeg'`) === 'Tu caso necesita otra oficina', 'en Profesionales el motivo lo ve el cliente; no queda en la auditoría ni en la línea de tiempo');
    // La hora queda libre para quien la esperaba, y la visita del plan se repone.
    const z6 = cita(N.bell.id, Ana, '', { d: 7, h: 10 }); sql(`insert into appointment_alerts (user_id, business_id, day) select '${Eva.id}', '${N.bell.id}', (now() at time zone '${TZ}')::date + 7`); r = await horas(N.bell, cita(N.bell.id, Eva, '', { d: 7, h: 16 }), 7); ok(!r.sl.some((h) => h.m === 600 && h.free), 'antes, esa hora no estaba libre');
    bien(await cx(N.bell, z6), 'libera'); ok(avisos(z6, 'cita_libre') === 1, 'se libera una hora: aviso a quien lo pidió');
    const it = X.servicio(N.hogar.id, 'plan', 14900), PL = 'PL-8' + String(Math.floor(Math.random() * 900000) + 100000);
    const pid = primero(sql(`insert into operations (number, kind, city_id, business_id, user_id, status, details, subtotal_cents, total_cents, pay_mode, client_key, is_test) select '${PL}', 'plan', b.city_id, b.id, '${Ana.id}', 'confirmed', '${JSON.stringify({ svc: { es: 'Plan CN', en: 'Plan CN' }, svcId: it, casa: { dir: '112 W Oak St, 18201', tenure: 'dueno' } })}'::jsonb, 14900, 14900, 'app', gen_random_uuid(), true from businesses b where b.id = '${N.hogar.id}' returning id`));
    const v1 = cita(N.hogar.id, Ana, 'hogar', { d: 8, h: 10 }, { total: 0, det: { k: 'plan', plan: PL } }), dia = op(v1, `(scheduled_at at time zone '${TZ}')::date`);
    sql(`insert into plan_subscriptions (operation_id, business_id, user_id, city_id, item_id, price_cents, dow, nth, window_m, charge_day, first_visit_on, next_visit_on, next_charge_on, payment_method) select ${pid}, '${N.hogar.id}', '${Ana.id}', 'hzl', ${it}, 14900, extract(dow from '${dia}'::date), 1, 600, 1, '${dia}', '${dia}', '${dia}'::date + 20, 'pm_sim_visa_4242'`);
    try {
      bien(await cx(N.hogar, v1, 'No puedo ese día', Sol.p), 'visita de plan'); const v2 = op(v1, `details->>'repuesta'`); ok(op(v2, `status || '|' || total_cents || '|' || ((scheduled_at at time zone '${TZ}')::date - '${dia}'::date)`) === 'confirmed|0|7', 'la visita del plan se repone una semana después, sin costo');
      await barrido('planes'); ok(sql(`select count(*) from operations where kind = 'appointment' and details->>'plan' = '${PL}'`) === '2', 'y el plan no vuelve a crear la de ese día');
      // Con la página oculta: la visita que ya se pagó se repone; una de después del próximo cobro no (la base no deja crear nada nuevo). Las dos se cancelan igual.
      const oculta = async (d, proximo) => { const v = cita(N.hogar.id, Ana, 'hogar', { d, h: 10 }, { total: 0, det: { k: 'plan', plan: PL } }); sql(`update plan_subscriptions set charges_ok = 1, next_charge_on = (now() at time zone '${TZ}')::date + ${proximo} where operation_id = ${pid}`);
        const viva = sql(`select enabled from feature_flags where key = 'operaciones.partes_vivas'`); let z; sql(`update feature_flags set enabled = true where key = 'operaciones.partes_vivas'; update businesses set status = 'hidden' where id = '${N.hogar.id}'`);
        try { z = await cx(N.hogar, v, 'No puedo ese día'); } finally { sql(`update feature_flags set enabled = ${viva === 't'} where key = 'operaciones.partes_vivas'; update businesses set status = 'active' where id = '${N.hogar.id}'`); } return [z?.ok === true && est(v) === 'cancelled||negocio', op(v, `details ? 'repuesta'`) === 't', eventos(v, 'plan_no_replacement')].join(); };
      const o1 = await oculta(9, 40), o2 = await oculta(10, 12); ok(o1 === 'true,true,0' && o2 === 'true,false,1', `página oculta: la visita pagada se repone; la que no, se cancela y queda anotado (${o1} · ${o2})`);
    } finally { sql(`update plan_subscriptions set status = 'cancelled', cancelled_at = now() where operation_id = ${pid}`); sql(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where (details->>'plan' = '${PL}' or number = '${PL}') and status = 'confirmed'`); }

    console.log('5 · Las carreras');
    for (let i = 0; i < 3; i++) for (const [k, rubro, p] of [['hogar', 'hogar', 'llegue'], ['auto', 'auto', 'recibido'], ['bell', '', 'llego']]) {
      const x = cita(N[k].id, Ana, rubro, 20, { dep: 1000 }); rs = i % 2 ? await Promise.all([paso(N[k], x, p), cx(N[k], x)]) : await Promise.all([cx(N[k], x), paso(N[k], x, p)]); const e = est(x), d = salio(x);
      // 24 dic · A domicilio, «Llegué» primero no le quita al negocio cancelar: queda cancelada siempre y vuelve todo, una vez.
      if (k === 'hogar') ok((i % 2 ? rs[1] : rs[0])?.ok && /^cancelled\|(in)?\|negocio$/.test(e) && d === '1|1000', `hogar: cancelar a la vez que «llegue»: cancelada y vuelve todo, una vez (${e} · ${d})`);
      else ok(rs.filter((y) => y?.ok).length === 1 && (/^cancelled/.test(e) ? d === '1|1000' : /^confirmed\|(in|live)\|$/.test(e) && d === '0|0'), `${k}: cancelar a la vez que «${p}», gana uno (${e} · ${d})`);
    }
    for (let i = 0; i < 3; i++) {
      const x = cita(N.bell.id, Ana, '', 40, { dep: 1000 }); rs = await Promise.all(i % 2 ? [yo(x, 'cancelar'), cx(N.bell, x)] : [cx(N.bell, x), yo(x, 'cancelar')]); const e = est(x), d = salio(x);
      ok(rs.filter((y) => y?.ok).length === 1 && (e === 'cancelled||negocio' ? d === '1|1000' : e === 'cancelled||tarde' && d === '0|0'), `cancelan los dos a la vez: uno, y el dinero va con él (${e} · ${d})`);
      const y = cita(N.auto.id, Ana, 'auto', { d: 9, h: 10 + i * 2 }, { dep: 1000 }), t = hora(y); bien(await prop(N.auto, y, 10, 600 + i * 120), 'proponer'); rs = await Promise.all([yo(y, 'aceptar'), cx(N.auto, y)]);
      ok(rs[1]?.ok && est(y) === 'cancelled||negocio' && salio(y) === '1|1000' && (rs[0]?.ok ? hora(y) !== t : hora(y) === t), 'aceptar a la vez que cancela el negocio: queda cancelada y vuelve todo, una vez');
    }

    console.log('6 · El equipo de To\'Latino solo mira');
    const e0 = cita(N.auto.id, Ana, 'auto', { d: 11, h: 10 }); for (const f of [() => cx(N.auto, e0, 'Prueba del equipo', S), () => pasar(N.auto, e0, N.auto.dueno, S), () => prop(N.auto, e0, 11, 720, S)]) if ((await f())?.ok !== false) throw new Error('ASSERT el equipo no escribe');
    ok((await ver(N.auto, e0, S)) === null && est(e0) === 'confirmed||' && abiertas(e0) === '0', 'no pasa, no propone y no cancela');
  } finally { volver?.(); X.limpiar(); await br.close(); }
  console.log('cita-negocio-salidas ✓'); process.exit(0);
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
