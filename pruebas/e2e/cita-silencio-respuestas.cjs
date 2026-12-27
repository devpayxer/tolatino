// 24 dic (decisión KC, revisión) · La cita que nadie marcó cuando alguien SÍ dijo algo: nunca se devuelve sola contra lo que se habló o decidió, y lo que se le promete a cada uno es lo que pasa.
//   1. «No me atendieron» ya resuelto.   2. Una Ayuda contestada, cerrada o con rebaja acordada.   3. El equipo resuelve su alerta, también con la visita empezada.   4. «No se hizo» del negocio: lo revisa el equipo.
//   5. El cliente dijo que sí: el negocio no se queda el depósito con «No llegó».   6. Doctores con depósito, y la silla rentada.   7. Lo que se ve.
const { chromium } = require('playwright');
const { detalleOPagina } = require('../lib/detalle.cjs'), { cargarApp } = require('../lib/ts-servidor.cjs'), preparar = require('../lib/silencio-base.cjs');
const X = require('../lib/citas-negocio-base.cjs'), { sql, ok, bien, malo, op, est, pago, salio, cobros, aviso, avisos, eventos, deOp, primero, B } = X;

(async () => {
  const br = await chromium.launch(); let quitaCiudades = () => undefined;
  try {
    const Z = await preparar(br, 'zz-sr'), { DIA, Ana, Dora, N, barre, neg, yo, franja, cita, pasa, sm, debe, alerta, callada, pon } = Z; quitaCiudades = Z.quitaCiudades;
    let x, r;
    const ayuda = (n, motivo, estado, por) => sql(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, wants, body, status, reply, reply_at, decision, closed_by, resolved_at)
      select 'H-' || nextval('help_request_number_seq'), id, business_id, city_id, user_id, '${motivo}', 'devolver', 'Prueba del silencio.', '${estado}', 'Sí fuimos.', now(), 'no', ${por ? `'${por}', now()` : 'null, null'} from operations where number = '${n}'`);
    const resuelve = (n) => sql(`insert into money_alert_notes (alert_id, action, note, staff_id) select id, 'resuelta', 'Prueba: hablamos con los dos', '${Dora.id}' from money_alerts where kind = 'visit_stuck' and subject_id = 'cita:' || ${deOp(n)}`);
    const sinTocar = (n) => pago(n) === 'captured|0' && debe(n) === '0|0' && salio(n) === '0|0' && cobros(n) === '1|2000', cerrada = 'expired|sinmarcar|';
    const HABLADA = /Nadie dijo|nadie dijo/;

    console.log('1 · «No me atendieron» ya resuelto');
    for (const [k, por, cuando] of [['bell', 'admin', 'antes'], ['bell', 'user', 'antes'], ['auto', 'admin', 'antes'], ['bell', 'admin', 'después'], ['auto', 'user', 'después']]) {
      if (cuando === 'antes') { x = cita(k, -180); ayuda(x, 'noatendio', 'resolved', por); await barre(x); pasa(x, 24); await barre(x); pasa(x, 30); if (avisos(x, 'cita_sehizo') + avisos(x, 'biz_cita_sehizo')) throw new Error('ASSERT vuelve a preguntar lo que ya se contestó'); }
      else { x = await callada(k); ayuda(x, 'noatendio', 'resolved', por); }
      await barre(x); await barre(x);
      ok(est(x) === cerrada && sinTocar(x) && avisos(x, 'cita_sinmarcar') === 0 && avisos(x, 'cita_hablada') === 1 && avisos(x, 'biz_cita_hablada') === 1 && !HABLADA.test(aviso(x, 'cita_hablada') + aviso(x, 'biz_cita_hablada')), `${k}, resuelto por ${por === 'admin' ? 'el equipo' : 'el cliente'} ${cuando} de las preguntas: se cierra sin mover el depósito («${aviso(x, 'cita_hablada')}»)`);
    }
    x = await callada('bell', { pago: 'held' }); ayuda(x, 'noatendio', 'resolved', 'admin'); await barre(x); ok(est(x) === cerrada && pago(x) === 'released|0' && salio(x) === '0|0', 'el que solo estaba retenido se suelta');
    malo(await yo((x = cita('bell', -180), ayuda(x, 'noatendio', 'resolved', 'user'), x), 'sehizo'), /no te atendieron/, 'con eso ya contestado no se dice además «Sí, se hizo»');

    console.log('2 · Una Ayuda contestada, cerrada o con rebaja');
    for (const [k, estado, por] of [['hogar', 'answered'], ['auto', 'answered'], ['hogar', 'resolved', 'admin'], ['auto', 'resolved', 'user']]) {
      x = cita(k, -180, { paso: 'road', dom: true }); ayuda(x, 'win', estado, por); await barre(x); if (!/lo revisa el equipo/.test(aviso(x, 'biz_cita_sehizo')) || /vuelve solo/.test(aviso(x, 'cita_sehizo'))) throw new Error('ASSERT promete que vuelve: ' + aviso(x, 'cita_sehizo'));
      pasa(x, 24); await barre(x); pasa(x, 30); await barre(x); await barre(x);
      ok(est(x) === 'confirmed|road|' && sinTocar(x) && alerta(x) === '1|' && avisos(x, 'cita_equipo') === 1, `${k}, Ayuda «${estado}${por ? ' por ' + por : ''}»: decide el equipo, no vuelve sola`);
    }
    const rebaja = (n, cents) => sql(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, wants, body, status, reply, reply_at, decision, closed_by, resolved_at, agreed_cents, agreed_state, agreed_at)
      select 'H-' || nextval('help_request_number_seq'), id, business_id, city_id, user_id, 'win', 'descuento', 'Prueba del silencio.', 'resolved', 'Rebaja', now(), 'alt', 'user', now(), ${cents}, 'agreed', now() from operations where number = '${n}'`);
    x = cita('hogar', -180, { paso: 'road' }); rebaja(x, 2000); await barre(x); ok(/lo revisa el equipo/.test(aviso(x, 'cita_sehizo')) && !/vuelve solo/.test(aviso(x, 'cita_sehizo') + aviso(x, 'biz_cita_sehizo')), 'con una rebaja acordada, la pregunta no promete que el depósito vuelve');
    pasa(x, 24); await barre(x); pasa(x, 30); await barre(x); ok(est(x) === cerrada && sinTocar(x) && sql(`select status from help_requests where operation_id = ${deOp(x)}`) === 'escalated', 'y callan los dos: la rebaja la revisa el equipo');
    x = cita('hogar', -180, { paso: 'road', total: 2500 }); rebaja(x, 1000); await barre(x); bien(await yo(x, 'sehizo'), 'sí'); if (!/queda hecha/.test(aviso(x, 'biz_cita_cliente_si'))) throw new Error('ASSERT ' + aviso(x, 'biz_cita_cliente_si'));
    pasa(x, 24); await barre(x); pasa(x, 30); await barre(x); await barre(x); ok(op(x, 'status') === 'done' && avisos(x, 'cita_dijo_si') === 1 && sql(`select agreed_state from help_requests where operation_id = ${deOp(x)}`) === 'applied' && salio(x) === '1|500', 'si el cliente dijo que sí, queda hecha con la rebaja que ya habían acordado: de $20 vuelven los $5 que sobran');

    console.log('3 · El equipo resuelve su alerta');
    for (const [k, paso] of [['hogar', 'work'], ['hogar', 'in'], ['auto', 'est'], ['hogar', 'xtra'], ['hogar', 'road']]) {
      x = cita(k, -100 * 60, { paso, dom: true }); pon['trabajo aprobado'](x); if (paso === 'road') { await barre(x); pasa(x, 24); await barre(x); pasa(x, 30); } await barre(x); await barre(x); if (alerta(x) !== '1|') throw new Error(`ASSERT sin alerta (${paso}): ${alerta(x)}`);
      resuelve(x); await barre(x); await barre(x); ok(est(x) === cerrada && sinTocar(x) && alerta(x) === '1|resuelta' && avisos(x, 'cita_hablada') === 1 && avisos(x, 'biz_cita_hablada') === 1, `${k} en «${paso}»: al resolverla, la cita se cierra y el depósito no se mueve`);
    }
    x = cita('hogar', -100 * 60, { paso: 'work' }); pon['trabajo aprobado'](x); sql(`insert into sim_intents (id, amount_cents, destination, status, captured_cents, card) select 'pi_sim_sr_' || id, 4000, 'acct_sim_${N.hogar.id}', 'requires_capture', 0, 'pm_sim_visa_4242' from operations where number = '${x}'`);
    sql(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, simulated) select id, user_id, business_id, city_id, 'estimate', 'card', 'pi_sim_sr_' || id, 4000, 4000, 0, 'held', 'visa', '4242', now(), true from operations where number = '${x}'`);
    await barre(x); resuelve(x); await barre(x); await cargarApp('apps/web/lib/estimados.ts').repararEstimados(N.hogar.id); ok(est(x) === cerrada && sql(`select string_agg(kind || ':' || status || ':' || coalesce(refunded_cents, 0), ',' order by kind) from payments where operation_id = ${deOp(x)}`) === 'deposit:captured:0,estimate:released:0' && salio(x) === '0|0', 'con un estimado retenido: el depósito se queda como está y lo retenido del estimado se suelta');
    x = cita('auto', -100 * 60, { paso: 'work', dom: true, pago: 'held' }); await barre(x); resuelve(x); await barre(x); ok(est(x) === cerrada && pago(x) === 'released|0', 'lo que solo estaba retenido se suelta');
    x = cita('auto', -180); pon['una disputa abierta'](x); await barre(x); pasa(x, 24); await barre(x); pasa(x, 30); await barre(x); if (alerta(x) !== '1|') throw new Error('ASSERT la disputa'); bien(await neg(N.auto, x, 'recibido'), 'recibido'); await barre(x);
    ok(est(x) === 'confirmed|in|' && alerta(x) === '1|resuelta_sola', 'el taller recibe el carro: ya lo dijo, y la alerta se cierra sola'); resuelve(x); await barre(x); ok(est(x) === 'confirmed|in|', 'y el carro en el taller nunca se cierra por una alerta');
    // El negocio la mueve de paso y días después vuelve a quedarse parada: la alerta se reabre, una vez.
    x = cita('hogar', -180); pon['una disputa abierta'](x); await barre(x); pasa(x, 24); await barre(x); pasa(x, 30); await barre(x); sql(`update operations set status_detail = 'in' where number = '${x}'`); await barre(x); if (alerta(x) !== '1|resuelta_sola') throw new Error('ASSERT no se cerró sola');
    pasa(x, 60); sql(`set local session_replication_role = replica; update money_alert_notes set at = at - interval '60 hours' where alert_id in (select id from money_alerts where subject_id = 'cita:' || ${deOp(x)})`); await Promise.all([barre(x), barre(x)]); await barre(x);
    ok(alerta(x) === '1|reabierta_sola' && sql(`select count(*) from money_alert_notes n join money_alerts m on m.id = n.alert_id where m.subject_id = 'cita:' || ${deOp(x)} and n.action = 'reabierta_sola'`) === '1' && est(x) === 'confirmed|in|', 'parada otra vez, ya en la casa: la alerta se reabre una sola vez');
    const esp = () => sql(`select count(*) || '|' || coalesce(max((select n.action from money_alert_notes n where n.alert_id = m.id order by n.id desc limit 1)), '') from money_alerts m where m.kind = 'visit_stuck' and m.subject_id = 'disputa:' || ${deOp(x)}`), banco = (st) => sql(`update disputes set status = '${st}' where operation_id = ${deOp(x)}`);
    // S-128 · Resuelta por el equipo con la disputa todavía abierta: no se cierra; el equipo lo sabe una vez, y al contestar el banco se cierra con lo que ya resolvió.
    resuelve(x); await Promise.all([barre(x), barre(x)]); await barre(x); ok(est(x) === 'confirmed|in|' && sinTocar(x) && esp() === '1|' && alerta(x) === '1|resuelta', 'el equipo la resuelve con la disputa abierta: no se cierra, y se le dice una sola vez');
    banco('under_review'); await barre(x); ok(est(x) === 'confirmed|in|' && esp() === '1|', 'el banco la está revisando: sigue igual, sin otro aviso');
    banco('won'); await barre(x); await barre(x); ok(est(x) === cerrada && sinTocar(x) && esp() === '1|resuelta_sola', 'y cuando el banco contesta, se cierra sola con lo que el equipo resolvió');

    console.log('4 · «No se hizo»: lo revisa el equipo');
    x = cita('auto', -180); await barre(x); r = await Promise.all([neg(N.auto, x, 'nosehizo'), neg(N.auto, x, 'nosehizo')]); bien(r[0], 'uno'); bien(r[1], 'dos');
    ok(est(x) === 'confirmed||' && alerta(x) === '1|' && avisos(x, 'cita_equipo_no') === 1 && avisos(x, 'cita_equipo') === 0 && eventos(x, 'team_review') === 1, `el taller dice que no trajo el carro: lo sabe el equipo en el momento, y el cliente («${aviso(x, 'cita_equipo_no')}»)`);
    pasa(x, 24); await barre(x); pasa(x, 30); await barre(x); await barre(x); ok(est(x) === 'confirmed||' && sinTocar(x) && avisos(x, 'cita_sehizo2') + avisos(x, 'biz_cita_sehizo2') === 0, 'pasan las 48 horas: el depósito no vuelve solo y nadie vuelve a preguntar');
    resuelve(x); await barre(x); ok(est(x) === cerrada && sinTocar(x), 'el equipo resuelve: se cierra sin mover dinero');
    x = cita('hogar', -300); await barre(x); malo(await neg(N.hogar, x, 'nadie'), /Ya pasó el tiempo para marcarlo/, 'a domicilio y sin haber llegado, «No había nadie» no se puede marcar (S-87)'); bien(await neg(N.hogar, x, 'nosehizo'), 'no se hizo'); malo(await yo(x, 'nollego'), /revisa/, 'el cliente ya no la cancela con todo devuelto mientras la revisan'); malo(await yo(x, 'cancelar'), /revisa/, 'ni con «Cancelar»');
    ok(est(x) === 'confirmed||' && sinTocar(x), 'y el dinero no se mueve'); bien(await yo(x, 'sehizo'), 'sí'); pasa(x, 78); await barre(x); await barre(x); ok(est(x) === 'confirmed||' && sinTocar(x), 'dicen lo contrario: tampoco queda hecha sola');
    malo(await neg(N.bell, cita('bell', -70), 'nosehizo'), /30 minutos/, 'antes de los 30 minutos no se dice');
    x = await callada('bell'); const L = await Promise.all([neg(N.bell, x, 'nosehizo'), barre(x)]); await barre(x); ok(L[0].ok ? est(x) === 'confirmed||' && sinTocar(x) : est(x) === cerrada && pago(x) === 'refunded|2000', `en el mismo instante en que vence: o vale lo dicho o ya volvió, nunca las dos (${est(x)})`);

    console.log('5 · El cliente dijo que sí');
    x = cita('bell', -180); await barre(x); bien(await yo(x, 'sehizo'), 'sí'); malo(await neg(N.bell, x, 'nollego'), /dice que sí se hizo/, '«No llegó» ya no le quita el depósito'); bien(await neg(N.bell, x, 'nosehizo'), 'no se hizo'); ok(est(x) === 'confirmed||' && sinTocar(x) && alerta(x) === '1|', 'y si el negocio no está de acuerdo, decide el equipo');
    x = cita('hogar', -165); await barre(x); bien(await yo(x, 'sehizo'), 'sí'); malo(await neg(N.hogar, x, 'nadie'), /dice que sí se hizo/, '«No había nadie», tampoco'); malo(await yo(x, 'cancelar'), /Ya dijiste que sí/, 'y el cliente que dijo que sí no la cancela con todo devuelto'); ok(est(x) === 'confirmed||' && sinTocar(x), 'la cita sigue igual');

    console.log('6 · Doctores y la silla rentada');
    x = cita('salud', -180, { dep: 2500, total: 9000 }); await barre(x); ok(/\$25/.test(aviso(x, 'sal_cita_sehizo')) && /\$25/.test(aviso(x, 'biz_sal_sehizo')) && !/NEG|Negocio/.test(aviso(x, 'sal_cita_sehizo')), `la pregunta neutra dice qué pasa con el depósito («${aviso(x, 'sal_cita_sehizo')}»)`);
    pasa(x, 24); await barre(x); pasa(x, 30); await barre(x); ok(pago(x) === 'refunded|2500' && /\$25/.test(aviso(x, 'sal_cita_sinmarcar')) && !/No se cobró nada\./.test(aviso(x, 'sal_cita_sinmarcar')) && /\$25/.test(aviso(x, 'biz_sal_sinmarcar')), `y al cerrarse, que volvió («${aviso(x, 'sal_cita_sinmarcar')}» · «${aviso(x, 'biz_sal_sinmarcar')}»)`);
    const Rita = await X.persona(br, 'Rita'), silla = X.negocio('NEG-BELL', 'srsilla', Dora, { chair: true }); sql(`update businesses set city_id = '${DIA}' where id = '${silla.id}'`); const mr = X.miembro(silla.id, 'Rita Silla', { uid: Rita.id, kind: 'renter' });
    const de = (n, tpl, u) => Number(sql(`select count(*) from notifications where tpl = '${tpl}' and ref_id = '${n}' and user_id = '${u}'`));
    x = X.cita(silla.id, Ana, '', -180, { dep: 2000, con: mr, det: { cuenta: 'silla' } }); await barre(x); pasa(x, 24); await barre(x); pasa(x, 30); await barre(x); await barre(x);
    ok(pago(x) === 'refunded|2000' && ['biz_cita_sehizo', 'biz_cita_sehizo2', 'biz_cita_sinmarcar'].every((t) => de(x, t, Rita.id) === 1 && de(x, t, Dora.id) === 1), 'el depósito es de la silla: se le pregunta y se le avisa a quien la renta, una vez cada aviso, y al local');
    x = X.cita(silla.id, Ana, '', -180, { dep: 2000, con: mr, det: { cuenta: 'negocio' } }); await barre(x); ok(de(x, 'biz_cita_sehizo', Rita.id) === 0 && de(x, 'biz_cita_sehizo', Dora.id) === 1, 'si el depósito es del local, solo al local');

    if (!process.env.SM_SIN_PANTALLA) {
      console.log('7 · Lo que se ve');
      const c = Ana.p, d = Dora.p, D = detalleOPagina(d), ve = async (u, q) => { await c.goto(B + u); return (await c.locator(q ?? 'body').first().innerText({ timeout: 20000 })).replace(/\s+/g, ' '); }, panel = (k, n) => d.goto(B + `/panel/${N[k].id}/hoy?det=cita:${n}`), boton = (n) => D.getByRole('button', { name: n, exact: true });
      x = cita('auto', -180); await barre(x); await panel('auto', x); await boton('No se hizo').waitFor({ timeout: 20000 }); ok(!/escríbele a Soporte/.test(await d.locator('body').innerText()), 'el taller: «No se hizo», y ya no se le manda a Soporte'); await boton('No se hizo').click(); await d.getByText(/Dijiste que no se hizo/).first().waitFor({ timeout: 20000 });
      ok(alerta(x) === '1|' && sm(x, 'no') !== '', 'el botón frena la devolución de verdad'); let t = await ve(`/cita/${x}`, '[data-pieza="se-hizo"]'); ok(/dice que no se hizo/.test(t) && /el dinero no se mueve/.test(t) && !/No me atendieron|No llegó/.test(t), `Tu cita lo dice («${t}»)`);
      x = cita('bell', -180); await barre(x); bien(await yo(x, 'sehizo'), 'sí'); await panel('bell', x); await boton('No se hizo').waitFor({ timeout: 20000 }); ok(await boton('No llegó').count() === 0 && await boton('Sí, se hizo').count() === 1, 'con el sí del cliente, el panel ya no ofrece «No llegó»'); t = await ve(`/cita/${x}`); ok(/Dijiste que sí se hizo/.test(t) && !/No me atendieron|Si no te atienden/.test(t), 'ni Tu cita «No me atendieron»');
      x = cita('hogar', -300); await barre(x); await panel('hogar', x); await boton('No se hizo').waitFor({ timeout: 20000 }); ok(await boton('No había nadie').count() === 0, 'a domicilio, pasada su hora: «No se hizo»');
      x = await callada('bell'); ayuda(x, 'noatendio', 'resolved', 'admin'); await barre(x); t = await ve(`/cita/${x}`); ok(!HABLADA.test(t) && /después de lo que se habló/.test(t), 'la que se habló no dice «nadie dijo cómo terminó»');
    }
  } finally { X.limpiar(); quitaCiudades(); await br.close(); }
  console.log('cita-silencio-respuestas ✓'); process.exit(0);
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
