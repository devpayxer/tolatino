// 24 dic (decisión KC) · Una cita confirmada que nadie marcó, con el motor real y hasta el dinero en la base (payments, refunds, refund_dues y lo que sale de la pasarela), en Belleza (en el local), Hogar y Auto:
//   1. Callan los dos: se pregunta a los 30 minutos, otra vez al día siguiente y, pasado el plazo, el depósito vuelve una vez (el retenido se suelta).   2. Contesta uno, el otro o los dos (distinto: cita-silencio-respuestas).
//   3. Trabajo aprobado, una Ayuda o una disputa: decide el equipo.   4. El proceso se corta; dos barridos seguidos y a la vez; contestar en el mismo instante.   5. Sin depósito, la visita de un plan, el dato en 0,
//   lo que ya se dijo se cumple, y una cita vencida antes no se toca.   6. Las visitas empezadas.   7. De noche no se pregunta.   8. Lo que dicen Tu cita y el panel.
// Corre a cualquier hora: dos ciudades de prueba, una donde ahora es mediodía y otra donde es de madrugada. El tiempo pasa moviendo hacia atrás la cita y lo que se le dijo (pasa).
const { chromium } = require('playwright');
const { detalleOPagina } = require('../lib/detalle.cjs'), preparar = require('../lib/silencio-base.cjs');
const X = require('../lib/citas-negocio-base.cjs'), { sql, ok, bien, malo, op, est, pago, salio, cobros, aviso, avisos, eventos, configurar, deOp, B } = X;

(async () => {
  const br = await chromium.launch(), volver = []; let quitaCiudades = () => undefined;
  try {
    const Z = await preparar(br, 'zz-sm'), { NOCHE, Ana, Dora, N, DS, barre, neg, yo, franja, cita, pasa, sm, debe, devs, alerta, callada, pon } = Z; quitaCiudades = Z.quitaCiudades;
    let x, r;

    console.log('1 · Callan los dos');
    const CASOS = [['bell', {}], ['hogar', { dom: true }], ['auto', {}], ['auto', { dom: true }]];
    for (const [k, o] of CASOS) for (const st of ['captured', 'held']) {
      const q = `${k}${o.dom && k === 'auto' ? ' a domicilio' : ''}, depósito ${st === 'held' ? 'retenido' : 'cobrado'}`;
      const pronto = cita(k, k === 'bell' || (k === 'auto' && !o.dom) ? -80 : -140, { ...o, pago: st }); x = cita(k, -180, { ...o, pago: st });
      await barre(pronto); await barre(x); await Promise.all([barre(x), barre(x)]);
      if (sm(pronto, 'p1') || avisos(pronto, 'cita_sehizo')) throw new Error('ASSERT preguntó antes de los 30 minutos: ' + q);
      if (!(avisos(x, 'cita_sehizo') === 1 && avisos(x, 'biz_cita_sehizo') === 1 && /si nadie contesta/i.test(aviso(x, 'biz_cita_sehizo')) && (st === 'held' ? /suelta la retención de \$20/ : /depósito de \$20 vuelve solo al cliente/).test(aviso(x, 'biz_cita_sehizo')))) throw new Error(`ASSERT la pregunta, ${q}: ${aviso(x, 'biz_cita_sehizo')}`);
      pasa(x, 24); await barre(x); await barre(x); if (!(avisos(x, 'cita_sehizo2') === 1 && avisos(x, 'biz_cita_sehizo2') === 1 && est(x) === 'confirmed||')) throw new Error('ASSERT el segundo aviso, ' + q);
      pasa(x, 21); await barre(x); if (est(x) !== 'confirmed||' || !/^(captured|held)\|0$/.test(pago(x))) throw new Error('ASSERT se cerró antes de su plazo, ' + q);
      pasa(x, 6); await Promise.all([barre(x), barre(x)]); await barre(x);
      ok(est(x) === 'expired|sinmarcar|' && (st === 'held' ? pago(x) === 'released|0' && salio(x) === '0|0' : pago(x) === 'refunded|2000' && salio(x) === '1|2000' && devs(x) === '1|2000') && debe(x) === '1|1' && cobros(x) === '1|2000' && eventos(x, 'expired') === 1 && avisos(x, 'cita_sinmarcar') === 1 && avisos(x, 'biz_cita_sinmarcar') === 1,
        `${q}: dos preguntas a cada uno, y al cumplirse el plazo ${st === 'held' ? 'se suelta' : 'vuelven los $20'} una vez, con aviso a los dos`);
    }
    ok(/tarjeta/.test(aviso(x, 'cita_sinmarcar')) && !/nada nuevo\. No se cobró nada/.test(aviso(x, 'cita_sinmarcar')) && /Nadie dijo cómo terminó/.test(aviso(x, 'cita_sinmarcar')), `lo que se le dice al cliente: «${aviso(x, 'cita_sinmarcar')}»`);
    sql(`update refund_dues set created_at = now() - interval '10 minutes', next_at = now() where operation_id = ${deOp(x)}`); await DS.barrerDeudas(x); await CS_reparar(x); ok(cobros(x) === '1|2000' && avisos(x, 'dev_sola') === 0 && salio(x) === '0|0', 'el barrido de deudas y el de las canceladas no repiten nada');
    async function CS_reparar(n) { await barre(n); await barre(); }

    console.log('2 · Contesta uno');
    for (const [k, o, sigue] of [['bell', {}, 'confirmed|live|'], ['hogar', {}, 'confirmed|ready|'], ['auto', {}, 'confirmed|in|'], ['auto', { dom: true }, 'confirmed|ready|']]) {
      x = cita(k, -180, o); await barre(x); r = await Promise.all([neg(N[k], x, 'sehizo'), neg(N[k], x, 'sehizo')]); if (r.filter((y) => y.ok).length !== 1) throw new Error('ASSERT el negocio, dos veces: ' + JSON.stringify(r));
      pasa(x, 24); await barre(x); ok(est(x) === sigue && pago(x) === 'captured|0' && avisos(x, 'cita_sehizo2') === 0, `${k}: el negocio dice que sí y sigue el camino de siempre (${sigue}); nadie vuelve a preguntar`);
      const dom = k === 'hogar' || o.dom;
      const y = cita(k, dom ? -165 : -180, o); await barre(y); if (dom) { sql(`update operations set status_detail = 'in', updated_at = now() - interval '30 minutes' where number = '${y}'`); sql(`insert into operation_events (operation_id, kind, actor, at) values (${deOp(y)}, 'arrived', 'member', now() - interval '30 minutes')`); } bien(await neg(N[k], y, dom ? 'nadie' : 'nollego'), 'no se dio'); pasa(y, 24); await barre(y); pasa(y, 30); await barre(y); ok(est(y) === 'done|noshow|' && pago(y) === 'captured|0', `${k}: el negocio dice «${dom ? 'No había nadie' : 'No llegó'}»: su camino de siempre, y no se devuelve solo`);
    }
    for (const [k, o] of CASOS) {
      x = cita(k, -180, o); await barre(x); bien(await yo(x, 'sehizo'), 'sí'); bien(await yo(x, 'sehizo'), 'dos veces'); if (avisos(x, 'biz_cita_cliente_si') !== 1 || !/queda hecha/.test(aviso(x, 'biz_cita_cliente_si'))) throw new Error('ASSERT el negocio no supo: ' + aviso(x, 'biz_cita_cliente_si'));
      pasa(x, 24); await barre(x); if (avisos(x, 'cita_sehizo2') || avisos(x, 'biz_cita_sehizo2') !== 1) throw new Error('ASSERT el segundo aviso solo al que calla'); pasa(x, 30); await Promise.all([barre(x), barre(x)]);
      ok(op(x, 'status') === 'done' && op(x, `status_detail is distinct from 'noshow'`) === 't' && pago(x) === 'captured|0' && cobros(x) === '1|2000' && debe(x) === '0|0' && op(x, `total_cents || '|' || (local_paid is null)`) === '8900|true' && avisos(x, 'cita_dijo_si') === 1 && avisos(x, 'biz_cita_dijo_si') === 1, `${k}${o.dom ? ' (a domicilio)' : ''}: el cliente dice que sí y el negocio calla: queda hecha, sin devolver ni cobrar nada nuevo`);
    }
    x = cita('bell', -180, { pago: 'held' }); await barre(x); bien(await yo(x, 'sehizo'), 'sí'); pasa(x, 24); await barre(x); pasa(x, 30); await barre(x); ok(op(x, 'status') === 'done' && pago(x) === 'captured|0', 'con el depósito todavía retenido, el que ya habían acordado se cobra antes de cerrar');
    x = cita('hogar', -300); await barre(x); bien(await yo(x, 'nollego'), 'no llegó'); await barre(x); ok(est(x) === 'cancelled||no_llego' && salio(x) === '1|2000', 'el cliente dice «No llegó»: su camino de siempre, todo vuelve una vez');
    x = cita('bell', -100, { det: {} }); malo(await yo(cita('bell', -70), 'sehizo'), /30 minutos/, 'antes de los 30 minutos no se contesta'); malo(await neg(N.bell, cita('bell', -70), 'sehizo'), /30 minutos/, 'el negocio, tampoco');
    x = cita('hogar', -300); await barre(x); bien(await neg(N.hogar, x, 'sehizo'), 'sí'); malo(await yo(x, 'nollego'), /ya cambió/, 'al revés: con la visita ya marcada, «No llegó» no la tumba'); ok(est(x) === 'confirmed|ready|', 'y le queda su Ayuda');

    console.log('3 · Decide el equipo');
    for (const [k, que] of [['auto', 'trabajo aprobado'], ['hogar', 'trabajo aprobado'], ['bell', 'una Ayuda abierta'], ['hogar', 'una Ayuda abierta'], ['bell', 'una disputa abierta'], ['auto', 'una disputa abierta']]) {
      x = cita(k, -180); pon[que](x); await barre(x); if (!/lo revisa el equipo/.test(aviso(x, 'biz_cita_sehizo'))) throw new Error('ASSERT la pregunta no lo dice: ' + aviso(x, 'biz_cita_sehizo'));
      pasa(x, 24); await barre(x); pasa(x, 30); await Promise.all([barre(x), barre(x)]); pasa(x, 48); await barre(x); await barre();
      ok(est(x) === 'confirmed||' && pago(x) === 'captured|0' && debe(x) === '0|0' && alerta(x) === '1|' && avisos(x, 'cita_equipo') === 1 && avisos(x, 'biz_cita_equipo') === 1 && eventos(x, 'team_review') === 1, `${k}, con ${que}: no se devuelve ni se cierra sola; una alerta al equipo y un aviso a cada uno`);
    }
    // S-107 · El cliente dice que sí y el negocio calla, pero nadie aprobó un precio: no se cierra con uno que nadie acordó.
    for (const [k, det, que] of [['hogar', { desde: true, hasta: 12000 }, 'un rango sin aprobar'], ['auto', { desde: true }, 'un «desde» sin aprobar'], ['hogar', { nose: true, cant: 1 }, 'la medida sin saber']]) {
      x = cita(k, -180, { det }); await barre(x); if (/lo revisa el equipo/.test(aviso(x, 'biz_cita_sehizo'))) throw new Error('ASSERT si nadie dice nada vuelve el depósito: no la decide el equipo'); bien(await yo(x, 'sehizo'), 'sí, se hizo');
      ok(/Si no contestas .*lo revisa el equipo de To'Latino/.test(aviso(x, 'biz_cita_cliente_si')), `${k}, con ${que}: al negocio se le dice que lo revisa el equipo`);
      pasa(x, 24); await barre(x); pasa(x, 30); await Promise.all([barre(x), barre(x)]); await barre(x);
      ok(est(x) === 'confirmed||' && pago(x) === 'captured|0' && debe(x) === '0|0' && alerta(x) === '1|' && op(x, `coalesce(details->>'desde', details->>'nose')`) === 'true' && !avisos(x, 'cita_dijo_si'), `${k}, con ${que}: no queda hecha con un precio que nadie aprobó; la ve el equipo`);
    }
    x = await callada('hogar', { det: { desde: true, hasta: 12000 } }); await barre(x); ok(est(x) === 'expired|sinmarcar|' && salio(x) === '1|2000', 'y si callan los dos con el precio abierto, el depósito vuelve como siempre');
    x = cita('auto', -180);  await barre(x); bien(await yo(x, 'sehizo'), 'sí'); pasa(x, 24); await barre(x); pasa(x, 30); await barre(x); ok(op(x, 'status') === 'done', 'con su precio cerrado, el sí del cliente la deja hecha');
    x = cita('auto', -180); pon['una disputa abierta'](x); await barre(x); pasa(x, 24); await barre(x); pasa(x, 30); await barre(x); await barre(x);
    sql(`insert into money_alert_notes (alert_id, action, note, staff_id) select id, 'resuelta', 'Prueba: hablamos con los dos', '${Dora.id}' from money_alerts where kind = 'visit_stuck' and subject_id = 'cita:' || ${deOp(x)}`); await barre(x); ok(est(x) === 'confirmed||' && pago(x) === 'captured|0' && debe(x) === '0|0', 'el equipo la da por resuelta con la disputa abierta: espera al banco (S-128)');
    sql(`update disputes set status = 'won' where operation_id = ${deOp(x)}`); await barre(x); ok(est(x) === 'expired|sinmarcar|' && pago(x) === 'captured|0' && debe(x) === '0|0', 'y cuando el banco contesta, se cierra sin mover dinero');
    x = await callada('hogar'); pon['trabajo aprobado'](x); await barre(x); bien(await neg(N.hogar, x, 'sehizo'), 'sí'); await barre(x); ok(est(x) === 'confirmed|ready|' && alerta(x) === '1|resuelta_sola', 'y si el negocio la marca, la alerta se cierra sola');

    console.log('4 · Cortes y carreras');
    for (const k of ['bell', 'hogar', 'auto']) {
      x = await callada(k); const real = DS; let corto = false;
      await barre(x, { './devolucion-sola': { ...real, saldar: async () => { corto = true; throw new Error('se apagó'); } } }).catch(() => undefined);
      if (!(corto && est(x) === 'expired|sinmarcar|' && pago(x) === 'captured|0' && debe(x) === '1|0')) throw new Error(`ASSERT el corte: ${est(x)} ${pago(x)} ${debe(x)}`);
      sql(`update refund_dues set created_at = now() - interval '10 minutes', next_at = now() where operation_id = ${deOp(x)}`); await Promise.all([DS.barrerDeudas(x), DS.barrerDeudas(x)]); await DS.barrerDeudas(x); await barre(x);
      ok(pago(x) === 'refunded|2000' && salio(x) === '1|2000' && debe(x) === '1|1' && avisos(x, 'dev_sola') === 1, `${k}: se corta justo después de vencer; el barrido devuelve una vez y lo dice una vez`);
    }
    const masa = []; for (const [k, o] of CASOS) masa.push(await callada(k, o)); await Promise.all([barre(), barre()]); await barre(); ok(masa.every((n) => pago(n) === 'refunded|2000' && salio(n) === '1|2000' && avisos(n, 'cita_sinmarcar') === 1 && avisos(n, 'biz_cita_sinmarcar') === 1), 'dos barridos generales a la vez y otro después: una devolución y un aviso por cita');
    const gana = { cierre: 0, respuesta: 0 };
    for (let i = 0; i < 12; i++) {
      // Desde la cuarta, el plazo se cumple mientras llegan los dos: unas veces gana el cierre y otras la respuesta.
      const k = ['bell', 'hogar', 'auto'][i % 3]; x = await callada(k); if (i > 2) { sql(`update operations set details = jsonb_set(details, '{sm,hasta}', to_jsonb(clock_timestamp() + interval '1200 milliseconds')) where number = '${x}'`); await new Promise((s) => setTimeout(s, 110 * (i - 2))); } const contesta = i % 2 ? () => neg(N[k], x, 'sehizo') : () => yo(x, 'sehizo');
      const [a] = i % 3 ? [(await Promise.all([contesta(), barre(x)]))[0]] : [(await Promise.all([barre(x), contesta()]))[1]]; await barre(x);
      const venc = est(x) === 'expired|sinmarcar|'; gana[venc ? 'cierre' : 'respuesta']++; if (venc ? !(a.ok === false && pago(x) === 'refunded|2000' && salio(x) === '1|2000') : !(a.ok === true && pago(x) === 'captured|0' && debe(x) === '0|0')) throw new Error(`ASSERT a medias (${k}, ${i}): ${est(x)} ${pago(x)} ${JSON.stringify(a)}`);
    }
    ok(true, `contestar en el mismo instante: o vence y vuelve, o vale lo contestado, nunca las dos (${gana.cierre} y ${gana.respuesta})`);

    console.log('5 · Sin depósito, plan, el dato en 0 y las de antes');
    x = await callada('bell', { dep: 0 }); await barre(x); ok(est(x) === 'expired|sinmarcar|' && debe(x) === '0|0' && cobros(x) === '0|0' && !/tarjeta|depósito/.test(aviso(x, 'cita_sinmarcar') + aviso(x, 'biz_cita_sehizo')), `sin depósito: se cierra y no habla de dinero que no hay («${aviso(x, 'biz_cita_sehizo')}»)`);
    x = await callada('hogar', { dep: 0, total: 0, det: { k: 'plan', plan: 'PL-999999' } }); await barre(x); ok(est(x) === 'expired|sinmarcar|' && debe(x) === '0|0', 'la visita de un plan: se cierra, sin nada que devolver');
    x = cita('salud', -180, { dep: 0 }); await barre(x); pasa(x, 24); await barre(x); pasa(x, 30); await barre(x); ok(est(x) === 'expired|sinmarcar|' && avisos(x, 'sal_cita_sehizo') === 1 && avisos(x, 'biz_sal_sehizo') === 1 && avisos(x, 'sal_cita_sinmarcar') === 1 && avisos(x, 'cita_sehizo') === 0, 'Doctores: los mismos avisos, en su versión neutra');
    x = cita('pro', -180, { dep: 0 }); await barre(x); bien(await neg(N.pro, x, 'sehizo'), 'sí'); ok(est(x) === 'confirmed|consulted|', 'Profesionales: sigue en «pasó la consulta»');
    const dicha = cita('bell', -180); await barre(dicha); const quita = configurar('visita_sinmarcar_vuelve', 0); volver.push(quita);
    x = cita('auto', -180); const h0 = cita('hogar', -180, { pago: 'held' }); for (const n of [x, h0]) await barre(n); ok(/queda como está/.test(aviso(x, 'biz_cita_sehizo')) && !/vuelve/.test(aviso(x, 'cita_sehizo')), 'con el dato en 0, la pregunta no promete que vuelve');
    for (const n of [dicha, x, h0]) { pasa(n, 24); await barre(n); pasa(n, 30); await barre(n); }
    ok(est(x) === 'expired|sinmarcar|' && pago(x) === 'captured|0' && debe(x) === '0|0' && pago(h0) === 'released|0', 'y no vuelve; lo que solo estaba retenido se suelta igual'); ok(pago(dicha) === 'refunded|2000', 'a la que ya se le había dicho que volvía, le vuelve');
    volver.pop()(); x = cita('bell', -4 * 1440, { status: 'expired', paso: 'sinmarcar' }); await barre(x); await barre(); await DS.barrerDeudas(x); ok(pago(x) === 'captured|0' && debe(x) === '0|0' && avisos(x, 'cita_sinmarcar') === 0, 'una vencida antes de este cambio no se toca');

    console.log('6 · Las empezadas');
    x = cita('hogar', -3 * 1440, { paso: 'work' }); const w2 = cita('hogar', -100 * 60, { paso: 'work' }), w3 = cita('auto', -100 * 60, { paso: 'work' }); for (const n of [x, w2, w3]) { await barre(n); await barre(n); }
    ok(alerta(x) === '0|' && avisos(x, 'biz_cita_trabajo') === 1 && alerta(w2) === '1|' && avisos(w2, 'cita_equipo') === 1 && alerta(w3) === '0|' && [x, w2, w3].every((n) => est(n) === 'confirmed|work|' && pago(n) === 'captured|0'), 'la visita empezada: primero se le pregunta al negocio y después al equipo, sin devolver; el carro en el taller no molesta a nadie');
    x = cita('bell', -3 * 1440, { paso: 'live' }); await barre(x); ok(op(x, 'status') === 'done' && pago(x) === 'captured|0', '«En atención» se cierra como hoy');
    // S-112 · En medio de un reclamo no se cierra sola; al resolverse, sí.
    for (const que of ['una Ayuda abierta', 'una disputa abierta']) {
      x = cita('bell', -3 * 1440, { paso: 'live', pago: 'held' }); pon[que](x); await barre(x); await barre(x); const antes = [est(x), pago(x)].join(' ');
      if (que === 'una Ayuda abierta') { sql(`update help_requests set status = 'answered', decision = 'no', reply = 'Hicimos lo acordado.', reply_at = now() - interval '1 hour' where operation_id = ${deOp(x)}`); await barre(x); ok(est(x) === 'confirmed|live|', 'recién contestada, tampoco'); sql(`update help_requests set status = 'resolved', resolved_at = now() where operation_id = ${deOp(x)}`); }
      else sql(`update disputes set status = 'won' where operation_id = ${deOp(x)} or payment_id in (select id from payments where operation_id = ${deOp(x)})`);
      await barre(x); ok(antes === 'confirmed|live| held|0' && op(x, 'status') === 'done' && pago(x) === 'captured|0', `«En atención» con ${que}: ni se cierra ni se cobra (${antes}); al resolverse, se cierra como siempre (${est(x)} ${pago(x)})`);
    }

    console.log('7 · De noche no se pregunta');
    x = cita('hogar', -180); sql(`update operations set city_id = '${NOCHE}' where number = '${x}'`); franja(x); await barre(x); ok(sm(x, 'p1') === '' && avisos(x, 'cita_sehizo') + avisos(x, 'biz_cita_sehizo') === 0, 'a las 3 de la mañana, nada'); bien(await yo(x, 'sehizo'), 'pero se puede contestar'); pasa(x, 60); await barre(x); ok(est(x) === 'confirmed||', 'y sin las dos preguntas no se cierra');
    x = cita('bell', -180); await barre(x); sql(`update operations set city_id = '${NOCHE}' where number = '${x}'`); pasa(x, 24); await barre(x); ok(avisos(x, 'cita_sehizo2') === 0, 'el segundo aviso también espera a la mañana');

    if (!process.env.SM_SIN_PANTALLA) {
      console.log('8 · Lo que se ve');
      const c = Ana.p, d = Dora.p, D = detalleOPagina(d), ve = async (p, u, q) => { await p.goto(B + u); return (await p.locator(q ?? 'body').first().innerText({ timeout: 20000 })).replace(/\s+/g, ' '); };
      x = cita('bell', -180); await barre(x); let t = await ve(c, `/cita/${x}`, '[data-pieza="se-hizo"]'); ok(/¿Se hizo\?/.test(t) && /depósito de \$20 vuelve solo a tu tarjeta/.test(t) && /Sí, se hizo/.test(t), `Tu cita pregunta y dice qué pasa («${t}»)`);
      await d.goto(B + `/panel/${N.bell.id}/hoy?det=cita:${x}`); await d.getByText(/Si nadie contesta/).first().waitFor({ timeout: 20000 }); ok(await D.getByRole('button', { name: 'Sí, se hizo' }).count() === 1 && await D.getByRole('button', { name: 'No llegó' }).count() === 1, 'el panel, igual, con sus dos respuestas');
      await c.locator('[data-pieza="se-hizo"]').getByRole('button', { name: 'Sí, se hizo' }).click(); await c.getByText('Dijiste que sí se hizo').waitFor({ timeout: 20000 }); ok(sm(x, 'si') !== '', 'el cliente contesta desde Tu cita');
      await d.goto(B + `/panel/${N.bell.id}/hoy?det=cita:${x}`); await d.getByText(/dice que sí se hizo\. Si no contestas/).first().waitFor({ timeout: 20000 }); await D.getByRole('button', { name: 'Sí, se hizo' }).click(); await d.getByText(/Anotado · sí se hizo/).first().waitFor({ timeout: 20000 }); ok(est(x) === 'confirmed|live|', 'y el negocio desde el panel: en atención');
      for (const k of ['hogar', 'auto']) { x = cita(k, k === 'hogar' ? -165 : -300); await barre(x); t = await ve(c, `/cita/${x}`, '[data-pieza="se-hizo"]'); await d.goto(B + `/panel/${N[k].id}/hoy?det=cita:${x}`); await D.getByRole('button', { name: 'Sí, se hizo' }).waitFor({ timeout: 20000 }); ok((k === 'hogar' ? /Sí, se hizo/ : /Sí, se hizo.*No me atendieron/).test(t) && await D.getByRole('button', { name: 'No se hizo', exact: true }).count() === 1 && await D.getByRole('button', { name: 'No había nadie', exact: true }).count() === 0, `${k}: se contesta en los dos lados (sin «Llegué», el «no» del negocio es «No se hizo»)`); }
      x = await callada('hogar'); await barre(x); t = await ve(c, `/cita/${x}`); ok(/Nadie dijo cómo terminó/.test(t) && /Te devolvimos \$20|Depósito devuelto/.test(t) && !/sigue cobrado|Escríbenos en Soporte/.test(t), 'ya vencida: dice que el depósito volvió');
      x = cita('auto', -180); pon['una disputa abierta'](x); await barre(x); pasa(x, 24); await barre(x); pasa(x, 30); await barre(x); t = await ve(c, `/cita/${x}`, '[data-pieza="se-hizo"]'); ok(/la revisa el equipo/.test(t) && !/vuelve solo/.test(t), 'con una disputa: lo revisa el equipo, sin prometer nada');
    }
  } finally { while (volver.length) volver.pop()(); X.limpiar(); quitaCiudades(); await br.close(); }
  console.log('cita-silencio ✓'); process.exit(0);
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
