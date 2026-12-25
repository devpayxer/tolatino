// 24 dic (S-104, POR-10, BEL-9 y BEL-10) · Después de «No llegó», con el servidor real, en Belleza y Doctores:
//   1. El aviso dice hasta cuándo puede contestar y que su depósito está detenido; nada se mueve; «Cita terminada» no aparece.
//   2. «Sí fui»: vale sin explicar nada, una sola vez, solo quien pidió la cita y solo a tiempo.
//   3. El negocio le da la razón → vuelve todo, una vez. Dice que no → pasa solo al equipo y el depósito sigue sin moverse.   4. No contesta → vuelve todo, con sus avisos; dos barridos no lo repiten.
//   5. Su respuesta y el barrido a la vez: gana uno.   6. Sin depósito también se puede decir, y pedir ayuda después.   7. «Me equivoqué»: 15 minutos, y nunca si ella ya contestó.
const { chromium } = require('playwright');
const X = require('../lib/citas-negocio-base.cjs');
const { sql, ok, bien, malo, accion, idDe, cita, op, est, pago, salio, aviso, avisos, eventos, barrido, B, deOp } = X;

(async () => {
  const br = await chromium.launch(), volver = [];
  try {
    volver.push(X.configurar('ayuda_tope_dia', 50));
    const Ana = await X.persona(br, 'Ana'), Dora = await X.persona(br, 'Dora'), c = Ana.p;
    const Z = X.negocio('NEG-BELL', 'fbell', Dora), S = X.negocio('NEG-SALUD', 'fsalud', Dora);
    await Dora.p.goto(B + `/panel/${Z.id}/hoy`); await c.goto(B + '/');
    const PASO = idDe('citaResponder', 'acciones-citas'), NEG = idDe('citaAyudaResponder', 'acciones-citas'), PEDIR = idDe('ayudaCitaPedir', 'ayuda/acciones'), uuid = () => require('crypto').randomUUID();
    const paso = (n, num, p) => accion(Dora.p, PASO, [n.id, num, p, null, null]);
    const pide = (num, reason = 'sifui', o = {}, quien = c) => accion(quien, PEDIR, [num, { reason, wants: 'rev', body: '', amount: null, fotos: [], ...o }]);
    const contesta = (n, num, dec, monto = null) => accion(Dora.p, NEG, [n.id, num, dec, 'Esto fue lo que pasó.', monto, uuid()]);
    const ay = (num) => sql(`select reason || '|' || status || '|' || coalesce(closed_by, '') || '|' || refunded_cents from help_requests where operation_id = ${deOp(num)}`);
    const vence = (num) => sql(`update help_requests set respond_by = now() - interval '1 minute', created_at = created_at - interval '3 days' where operation_id = ${deOp(num)}`);
    const falta = async (n, o = {}, rubro = '') => { const x = cita(n.id, Ana, rubro, -40, o); bien(await paso(n, x, 'nollego'), 'no llegó'); return x; };
    const ve = async (num) => { await c.goto(B + `/cita/${num}`); await c.locator('h1').first().waitFor(); return c.locator('body').innerText(); };

    console.log('1 · Lo que se le dice y el depósito detenido');
    const a = await falta(Z, { dep: 1500 });
    ok(est(a) === 'done|noshow|' && pago(a) === 'captured|0' && /Si sí fuiste, dilo en tu cita antes de las .* tu depósito de \$15 queda detenido/.test(aviso(a, 'cita_noshow')), 'el aviso dice hasta cuándo y qué pasa con sus $15');
    let t = await ve(a); ok(/Marcaron que no llegaste/.test(t) && /está detenido/.test(t) && /¿Sí fuiste\?/.test(t) && !/Cita terminada|se lo queda el negocio/.test(t), 'su cita lo dice y ofrece «Sí fui»');
    const s = await falta(S, {}, 'salud'); t = await ve(s);
    ok(/Marcaron que no llegaste/.test(t) && !/Pagaste en la consulta|Cita terminada/.test(t) && /dilo en tu cita/.test(aviso(s, 'sal_cita_noshow')) && !/Negocio|Servicio/.test(aviso(s, 'sal_cita_noshow')), 'en Doctores igual, y el aviso no dice de quién ni de qué era la cita');

    console.log('2 · «Sí fui»');
    malo(await pide(a, 'sifui', {}, Dora.p), /no existe/, 'solo quien pidió la cita');
    const [r1, r2] = await Promise.all([pide(a), pide(a)]);
    ok([r1, r2].filter((r) => r?.ok).length === 1 && ay(a) === 'sifui|open||0' && pago(a) === 'captured|0', 'dos toques: una solicitud, sin explicar nada, y el dinero quieto');
    const b = await falta(Z, { dep: 1500 }); sql(`update operations set details = jsonb_set(details, '{nl,hasta}', to_jsonb(now() - interval '1 minute')) where number = '${b}'`);
    malo(await pide(b), /Ya pasó el tiempo/, 'pasadas las 24 horas, ya no'); t = await ve(b); ok(/se lo queda el negocio/.test(t) && !/¿Sí fuiste\?/.test(t), 'y entonces sí se lo queda el negocio');

    console.log('3 · El negocio contesta');
    malo(await contesta(Z, a, 'alt', '5'), /aceptar que sí fue/, 'no propone a medias'); malo(await contesta(Z, a, 'ok', '5'), /vuelve todo/, 'ni acepta a medias');
    bien(await contesta(Z, a, 'ok'), 'le da la razón'); ok(pago(a) === 'refunded|1500' && salio(a) === '1|1500' && /^sifui\|answered/.test(ay(a)), 'le da la razón: vuelven los $15, una vez'); { const t = await ve(a); ok(/Quedó que sí fuiste/.test(t) && /Te devolvimos \$15/.test(t) && !/Marcaron que no llegaste|No se cobró nada/.test(t), 'su cita ya no dice «no llegaste» ni «no se cobró nada» (BEL-44)'); }
    const d = await falta(Z, { dep: 1500 }); bien(await pide(d), 'sí fui'); bien(await contesta(Z, d, 'no'), 'dice que no');
    ok(/^sifui\|escalated/.test(ay(d)) && pago(d) === 'captured|0' && sql(`select count(*) from queue_items where subject_kind = 'help_request' and status = 'open' and subject_id = (select id::text from help_requests where operation_id = ${deOp(d)})`) === '1', 'dice que no: pasa al equipo y el depósito no se mueve');
    t = await ve(d); ok(/está detenido mientras se resuelve/.test(t), 'su cita dice que sigue detenido');

    console.log('4 · El negocio no contesta');
    const e = await falta(Z, { dep: 1500 }), es = await falta(S, {}, 'salud'); bien(await pide(e), 'sí fui'); bien(await pide(es), 'sí fui en Doctores');
    await barrido('citasSiFui', 'ayudas'); ok(ay(e) === 'sifui|open||0' && pago(e) === 'captured|0', 'dentro de su plazo no pasa nada');
    vence(e); vence(es); await barrido('citasSiFui', 'ayudas'); await barrido('citasSiFui', 'ayudas');
    ok(/^sifui\|resolved\|system/.test(ay(e)) && pago(e) === 'refunded|1500' && salio(e) === '1|1500', 'vuelve todo, una sola vez en dos barridos');
    ok(ay(e).endsWith('|1500') && avisos(e, 'cita_sifui_ok') === 1 && avisos(e, 'biz_cita_sifui_ok') === 1 && eventos(e, 'noshow_reply') === 1, 'queda sumado en la solicitud y lo saben los dos');
    ok(/^sifui\|resolved\|system/.test(ay(es)) && avisos(es, 'sal_sifui_ok') === 1 && !/Negocio/.test(aviso(es, 'biz_sal_sifui_ok') + aviso(es, 'sal_sifui_ok')), 'sin depósito también se cierra a su favor, con avisos neutros en Doctores');

    { const x = await falta(Z, { dep: 1500 }); bien(await pide(x), 'sí fui'); vence(x); sql(`insert into disputes (payment_id, stripe_dispute_id, amount_cents, status) select id, 'dp_sifui_${x}', 1500, 'needs_response' from payments where operation_id = ${deOp(x)}`);
      await barrido('citasSiFui', 'ayudas'); ok(ay(x) === 'sifui|open||0' && pago(x) === 'captured|0', 'con el cobro en disputa en el banco no se cierra ni se devuelve solo (S-112)');
      sql(`update disputes set status = 'won' where stripe_dispute_id = 'dp_sifui_${x}'`); await barrido('citasSiFui', 'ayudas'); ok(/^sifui\|resolved\|system/.test(ay(x)) && pago(x) === 'refunded|1500', 'cuando el banco termina, sigue su camino'); }

    console.log('5 · Su respuesta y el barrido a la vez');
    for (let i = 0; i < 3; i++) {
      const x = await falta(Z, { dep: 1500 }); bien(await pide(x), 'sí fui'); vence(x);
      await Promise.all([contesta(Z, x, 'ok'), barrido('citasSiFui')]); await barrido('citasSiFui');
      if (pago(x) !== 'refunded|1500' || salio(x) !== '1|1500') throw new Error(`ASSERT carrera: ${ay(x)} ${pago(x)} ${salio(x)}`);
    }
    ok(true, 'tres carreras: siempre una sola devolución');

    console.log('6 · Sin depósito, y después de las 24 horas');
    const g = await falta(Z), h = 'Llegué a las cinco y no había nadie.'; sql(`update operations set details = jsonb_set(details, '{nl,hasta}', to_jsonb(now() - interval '1 minute')) where number = '${g}'`);
    malo(await pide(g, 'dep', { body: h }), /no tenía depósito/, 'no se reclama un depósito que no hubo'); bien(await pide(g, 'otro', { body: h }), 'pedir ayuda sin depósito'); ok(/^otro\|open/.test(ay(g)), 'la ayuda se puede pedir aunque no hubiera depósito');

    console.log('7 · «Me equivoqué»');
    const m = await falta(Z, { dep: 1500 }); bien(await paso(Z, m, 'deshacer'), 'deshacer'); ok(est(m) === 'confirmed||' && op(m, `details ? 'nl'`) === 'f' && op(m, 'done_at is null') === 't' && avisos(m, 'cita_noshow_fix') === 1 && pago(m) === 'captured|0', 'la cita vuelve a como estaba y se le avisa');
    malo(await pide(m), /Ya pasó el tiempo|sigue abierta|cuando la cita/, 'y ya no hay «Sí fui»'); bien(await paso(Z, m, 'nollego'), 'otra vez'); ok(avisos(m, 'cita_noshow') === 2, 'si vuelve a marcarla, se le avisa otra vez');
    sql(`update operations set done_at = now() - interval '16 minutes' where number = '${m}'`); malo(await paso(Z, m, 'deshacer'), /durante 15 minutos/, 'pasados 15 minutos, no');
    const n = await falta(Z, { dep: 1500 }); bien(await pide(n), 'sí fui'); malo(await paso(Z, n, 'deshacer'), /ya contestó que no fue así/, 'si ella ya contestó, se le contesta'); ok(est(n) === 'done|noshow|', 'y no cambia nada');

    console.log('8 · Un negocio delicado: el aviso no dice de qué era la cita');
    const T = X.negocio('NEG-NINOS', 'fterapia', Dora), CANC = idDe('citaAccion', 'cita/[num]'); sql(`update businesses set subcategory_ids = '{NEG-NINOS-27}' where id = '${T.id}'`);
    const q = cita(T.id, Ana, '', { d: 3, h: 11 }), z = cita(Z.id, Ana, '', { d: 3, h: 11 }); for (const x of [q, z]) { const r = await accion(c, CANC, [x, 'cancelar', null, 0]); bien(r, 'cancelar'); }
    ok(/canceló una cita del/.test(aviso(q, 'biz_cita_cx')) && !/Servicio CN/.test(aviso(q, 'biz_cita_cx')) && /canceló Servicio CN del/.test(aviso(z, 'biz_cita_cx')), 'terapias: «canceló una cita»; en Belleza, el servicio');
    console.log('cita-si-fui ✓');
  } finally { volver.forEach((f) => f()); X.limpiar(); await br.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
