// 23 dic (Fiestas · FI-1a, P2; decisión GO; docs/diseno/plan/fiestas-fi1a.md) · El día de la fiesta, con el servidor real:
//   1. «Ya llegué»: desde 3 horas antes; cerca, lejos o sin medir; la coordenada no se guarda.   2. «No ha llegado»: desde 15 min; avisa; «Voy»; «Ya está todo bien»; cancelar a los 60 y vuelve todo, una vez.
//   3. «No voy»: se cancela en el acto.   4. Con una llegada que se sostiene no se devuelve solo: caso del equipo. Marcada lejos, no frena.   5. Nadie lo cierra: a las 3 h va al equipo, sin mover dinero.
//   6. «El cliente no estaba»: llegada, espera y dos llamadas; «Sí estaba» va al equipo; sin respuesta se cierra con su política.   7. «Terminó»: solo al acabar y sin nada abierto; el cliente también; se le pregunta una vez.
//   8. Carreras: cancelar y «Ya llegué»; dos veces cancelar; «Terminó» y «No ha llegado».   9. De otro no.   10. El dinero que quedó a medias.   11. Pantallas ES/EN, teléfono y computadora.
// Las comprobaciones salen con «✓» (ok, de la base común).
const { chromium } = require('playwright');
const X = require('../lib/citas-negocio-base.cjs');
const { sql, ok, bien, accion, idDe, op, pago, salio, aviso, avisos, eventos, barrido, B, ENT } = X;
const CAP = ENT.S + '/cap/', CAMBIO = /ya cambió/;

(async () => {
  const br = await chromium.launch(); let reg = '';
  try {
    const Ana = await X.persona(br, 'Ana'), Dora = await X.persona(br, 'Dora'), Eva = await X.persona(br, 'Eva'), c = Ana.p, d = Dora.p; [c, d].forEach((p) => p.setDefaultTimeout(12000));
    const n = X.negocio('NEG-FIESTA', 'zdia', Dora).id; sql(`update businesses set geo = st_setsrid(st_makepoint(-75.9746, 40.9584), 4326)::geography, phone = '+15705550777' where id = '${n}'`);
    sql(`insert into fiesta_settings (business_id, deposit_cents) values ('${n}', 20000) on conflict (business_id) do update set deposit_cents = 20000`);
    await d.goto(B + `/panel/${n}/hoy`); await c.goto(B + '/'); await Eva.p.goto(B + '/');
    const ID = Object.fromEntries(['fiestaLlegue', 'fiestaContestar', 'fiestaLlamar', 'fiestaNoEstaba', 'fiestaTerminar', 'fiestaCancelarNeg'].map((k) => [k, idDe(k, 'acciones-fiesta')])), DIA = idDe('fiestaDiaAccion', 'fiesta/[num]/acciones'), SOP = idDe('decidirSop', 'acciones-colas');
    const S = await (await br.newContext(X.TEL)).newPage(); await X.entrar(S, '5705550199'); await S.goto(B + '/admin/colas');
    const neg = (k, num, ...a) => accion(d, ID[k], [n, num, ...a]), yo = (num, que) => accion(c, DIA, [num, que]);
    const AQUI = { lat: 40.9585, lng: -75.9747 }, LEJOS = { lat: 40.90, lng: -75.90 };
    /* Una fiesta confirmada y cobrada que empezó hace «min» minutos (dura 4 horas). */
    const fiesta = (min, o = {}) => {
      const num = X.cita(n, Ana, '', -min, { dep: 20000, total: 90000, dur: 240, ...o, det: { k: 'fijo', e: 'quince', g: 40, donde: { k: 'local', t: '412 N Wyoming St', mi: null }, terms: { v: 2, pol: 'normal', cancel: o.dias ?? 30, arrH: 24, arrD: 7, dep: 20000, ip: null }, ...(o.det ?? {}) } });
      const F = 'F-' + (900000000 + Number(num.slice(2))); sql(`update operations set kind = 'party', pay_status = 'captured', number = '${F}' where number = '${num}'; insert into party_days (business_id, city_id, day, source, operation_id) select business_id, city_id, (scheduled_at at time zone '${X.TZ}')::date, 'booking', id from operations where number = '${F}' on conflict do nothing`);
      reg += (reg ? ',' : '') + `'${F}'`; return F;
    };
    const mover = (num, min) => sql(`update operations set scheduled_at = now() - interval '${min} minutes' where number = '${num}'`), dia = (num, que) => sql(`select ${que} from fiesta_dia where operation_id = ${X.deOp(num)}`);
    const nega = (r, m, re = CAMBIO) => ok(r?.ok !== true && re.test(X.msg(r)), m), est = (num) => op(num, `status || '|' || coalesce(cancel_reason, '')`), quieto = (num) => est(num) === 'confirmed|' && pago(num) === 'captured|0' && salio(num) === '0|0';
    const caso = (num) => sql(`select h.status || '|' || h.reason || '|' || count(q.id) from help_requests h left join queue_items q on q.subject_kind = 'help_request' and q.subject_id = h.id::text and q.status = 'open' where h.operation_id = ${X.deOp(num)} group by h.reason, h.status`), todo = (num) => pago(num) === 'refunded|20000' && salio(num) === '1|20000';
    let f, r, a, b;

    console.log('1 · Ya llegué');
    f = fiesta(-200); nega(await neg('fiestaLlegue', f, AQUI), 'a más de 3 horas, no'); mover(f, -170);
    r = bien(await neg('fiestaLlegue', f, AQUI), 'llegué'); ok(r.donde === 'cerca' && dia(f, 'arrived_where') === 'cerca' && avisos(f, 'fiesta_llego') === 1, 'a menos de 3 horas y en el lugar: cerca, y el cliente lo sabe');
    nega(await neg('fiestaLlegue', f, AQUI), 'una sola vez');
    ok(sql(`select count(*) from operation_events where operation_id = ${X.deOp(f)} and note::text ~ '40\\.9|75\\.9'`) === '0' && sql(`select count(*) from information_schema.columns where table_name = 'fiesta_dia' and column_name ~ '(^|_)(lat|lng|lon|geo|point)($|_)'`) === '0', 'la coordenada no queda en ninguna parte');
    f = fiesta(0); r = bien(await neg('fiestaLlegue', f, LEJOS), 'lejos'); ok(r.donde === 'lejos' && avisos(f, 'fiesta_llego') === 0, 'lejos del lugar: se dice y no se avisa que llegó');
    r = bien(await neg('fiestaLlegue', f, AQUI), 'otra vez, ya en el lugar'); ok(r.donde === 'cerca' && avisos(f, 'fiesta_llego') === 1, 'marcado lejos por adelantarse, lo marca otra vez al llegar');
    f = fiesta(0); r = bien(await neg('fiestaLlegue', f, null), 'sin permiso'); ok(r.donde === 'sin_medir', 'sin ubicación: no se pudo medir');
    f = fiesta(0, { det: { donde: { k: 'casa', id: 'no-es-uuid', t: 'x', mi: 1 } } }); r = bien(await neg('fiestaLlegue', f, AQUI), 'casa sin punto'); ok(r.donde === 'sin_medir', 'el lugar sin punto en el mapa: no se pudo medir');

    console.log('2 · No ha llegado');
    f = fiesta(10); nega(await yo(f, 'nollego'), 'a los 10 minutos, todavía no'); mover(f, 16); bien(await yo(f, 'nollego'), 'no llegó'); ok(avisos(f, 'biz_fiesta_tarde') === 1, 'el negocio recibe el aviso');
    nega(await yo(f, 'cancelar'), 'a los 16 minutos no se cancela'); ok(quieto(f), 'nada se movió');
    bien(await neg('fiestaContestar', f, 'voy'), 'voy'); ok(avisos(f, 'fiesta_voy') === 1, '«Voy en camino» le llega al cliente');
    bien(await yo(f, 'yallego'), 'todo bien'); ok(dia(f, 'late_at is null') === 't', '«Ya está todo bien» lo cierra'); mover(f, 61); bien(await yo(f, 'nollego'), 'otra vez'); 
    bien(await yo(f, 'cancelar'), 'cancelar'); ok(est(f) === 'cancelled|no_llego' && todo(f), 'a los 61 minutos: cancelada y vuelve todo, una devolución');
    ok(/Te devolvimos \$200/.test(aviso(f, 'fiesta_nollego')) && avisos(f, 'biz_fiesta_nollego') === 1 && sql(`select count(*) from party_days where operation_id = ${X.deOp(f)} and removed_at is null`) === '0', 'los dos avisos dicen lo que pasó y el día queda libre');

    console.log('3 · No voy');
    f = fiesta(20); bien(await yo(f, 'nollego'), 'no llegó'); bien(await neg('fiestaContestar', f, 'no_voy'), 'no voy'); ok(avisos(f, 'fiesta_novoy') === 1, 'el cliente lo sabe'); bien(await yo(f, 'yallego'), 'al final sí'); ok(dia(f, 'reply is null') === 't', '«Ya está todo bien» borra también el «No voy»'); bien(await yo(f, 'nollego'), 'no llegó'); bien(await neg('fiestaContestar', f, 'no_voy'), 'no voy'); bien(await yo(f, 'cancelar'), 'cancelar'); ok(todo(f), 'se cancela a los 20 minutos y vuelve todo');

    console.log('4 · Con una llegada');
    for (const [p, que] of [[AQUI, 'en el lugar'], [null, 'sin medir']]) {
      f = fiesta(5); bien(await neg('fiestaLlegue', f, p), 'llegué'); mover(f, 70); bien(await yo(f, 'nollego'), 'no llegó'); nega(await yo(f, 'cancelar'), `llegada ${que}: no se devuelve solo`);
      bien(await yo(f, 'revisar'), 'revisar'); ok(caso(f) === 'escalated|nollego|1' && quieto(f) && avisos(f, 'fiesta_caso') === 1 && avisos(f, 'biz_fiesta_caso') === 1, `llegada ${que}: un caso para el equipo y nada se mueve`);
      nega(await yo(f, 'cancelar'), 'con el caso abierto no se cancela'); mover(f, 300); r = await neg('fiestaTerminar', f); ok(r?.ok !== true && quieto(f), 'ni se da por terminada');
    }
    f = fiesta(5); bien(await neg('fiestaLlegue', f, LEJOS), 'lejos'); mover(f, 70); bien(await yo(f, 'nollego'), 'no llegó'); bien(await yo(f, 'cancelar'), 'cancelar'); ok(todo(f), 'marcado lejos: no frena la devolución');

    console.log('5 · Nadie lo cierra');
    f = fiesta(200); bien(await yo(f, 'nollego'), 'no llegó'); await barrido('fiestas'); ok(caso(f) === '', 'antes de 3 horas no pasa nada');
    sql(`update fiesta_dia set late_at = now() - interval '181 minutes' where operation_id = ${X.deOp(f)}`); await barrido('fiestas'); await barrido('fiestas'); ok(caso(f) === 'escalated|nollego|1' && quieto(f) && avisos(f, 'fiesta_caso') === 1, 'a las 3 horas va al equipo, una vez, sin mover dinero');
    bien(await yo(f, 'cancelar'), 'cancelar'); ok(todo(f) && caso(f) === 'resolved|nollego|0', 'sin ninguna llegada el cliente todavía puede cancelar: vuelve todo y su caso se cierra');

    console.log('6 · El cliente no estaba');
    f = fiesta(5); nega(await neg('fiestaNoEstaba', f), 'sin haber llegado, no'); bien(await neg('fiestaLlegue', f, AQUI), 'llegué');
    r = bien(await neg('fiestaLlamar', f), 'llamar'); ok(r.tel === `+1${Ana.tel}`, 'ese día ve el teléfono'); bien(await neg('fiestaLlamar', f), 'llamar seguido'); ok(dia(f, 'call2_at is null') === 't', 'dos toques seguidos cuentan como uno');
    sql(`update fiesta_dia set call1_at = now() - interval '6 minutes' where operation_id = ${X.deOp(f)}`); bien(await neg('fiestaLlamar', f), 'segunda'); nega(await neg('fiestaNoEstaba', f), 'con dos llamadas pero sin esperar, no');
    mover(f, 45); nega(await neg('fiestaNoEstaba', f), 'cuentan 30 minutos desde que llegó, no solo desde la hora'); sql(`update fiesta_dia set arrived_at = now() - interval '31 minutes' where operation_id = ${X.deOp(f)}`);
    bien(await neg('fiestaNoEstaba', f), 'no estaba'); ok(quieto(f) && /24 horas/.test(aviso(f, 'fiesta_noestaba')), 'no cierra nada: le pregunta al cliente y le dice su plazo');
    const noEsta = (min, o) => { const z = fiesta(min, o); sql(`insert into fiesta_dia (operation_id, business_id, city_id, arrived_at, arrived_where, call1_at, call2_at, noshow_at) select id, business_id, city_id, now() - interval '2 hours', 'cerca', now(), now(), now() - interval '25 hours' from operations where number = '${z}'`); return z; };
    bien(await yo(f, 'siestaba'), 'sí estaba'); ok(caso(f) === 'escalated|nollego|1' && quieto(f), '«Sí estaba»: lo decide el equipo');
    f = noEsta(1500); const g0 = noEsta(1500, { dias: 0 }); await barrido('fiestas'); ok(est(f) === 'cancelled|no_estaba' && op(f, `details->>'perdio'`) === 'true' && pago(f) === 'captured|0' && avisos(f, 'fiesta_noestaba_fin') === 1 && avisos(f, 'biz_fiesta_noestaba_fin') === 1, 'sin respuesta en 24 horas: se cierra con su política y el depósito se queda');
    ok(est(g0) === 'cancelled|no_estaba' && todo(g0), 'si su política devolvía hasta el mismo día, vuelve todo'); nega(await yo(f, 'siestaba'), 'ya cerrada, no se reabre desde aquí');

    console.log('7 · Terminó');
    f = fiesta(200); r = await neg('fiestaTerminar', f); ok(r?.ok !== true, 'antes de acabar, no'); mover(f, 241); await barrido('fiestas'); await barrido('fiestas'); ok(avisos(f, 'fiesta_fin') === 1 && est(f) === 'confirmed|', 'al acabar se le pregunta al cliente, una vez');
    bien(await yo(f, 'termino'), 'terminó'); ok(est(f) === 'done|' && eventos(f, 'done') === 1, 'el cliente la cierra');
    f = fiesta(250); bien(await yo(f, 'nollego'), 'no llegó'); r = await neg('fiestaTerminar', f); ok(r?.ok !== true && quieto(f), 'con un «No ha llegado» abierto el negocio no la da por terminada');
    a = fiesta(1700); b = fiesta(1700); sql(`insert into fiesta_dia (operation_id, business_id, city_id, late_at, late_kind) select id, business_id, city_id, now(), 'no_llego' from operations where number = '${b}'`); await barrido('fiestas'); ok(est(a) === 'done|' && quieto(b), 'a las 24 horas se cierra sola, menos la que tiene un «No ha llegado»');

    console.log('8 · Dos a la vez');
    for (let i = 0; i < 4; i++) {
      f = fiesta(62); bien(await yo(f, 'nollego'), 'no llegó'); [a, b] = await Promise.all([yo(f, 'cancelar'), neg('fiestaLlegue', f, AQUI)]);
      ok([a, b].filter((z) => z?.ok).length === 1 && (a?.ok ? todo(f) && dia(f, 'arrived_at is null') === 't' : quieto(f)), `cancelar y «Ya llegué»: gana uno (${a?.ok ? 'cancelar' : 'llegué'})`);
    }
    f = fiesta(62); bien(await yo(f, 'nollego'), 'no llegó'); [a, b] = await Promise.all([yo(f, 'cancelar'), yo(f, 'cancelar')]); ok([a, b].filter((z) => z?.ok).length === 1 && todo(f), 'cancelar dos veces: una devolución');
    f = fiesta(245); [a, b] = await Promise.all([neg('fiestaTerminar', f), yo(f, 'nollego')]); ok([a, b].filter((z) => z?.ok).length === 1, '«Terminó» y «No ha llegado»: gana uno');

    console.log('8b · Decide el equipo');
    const cola = (num) => sql(`select q.id from queue_items q join help_requests h on q.subject_kind = 'help_request' and q.subject_id = h.id::text where h.operation_id = ${X.deOp(num)} and q.status = 'open'`), decide = (num, monto) => accion(S, SOP, [cola(num), 'Lo revisamos con los dos.', monto, require('crypto').randomUUID(), null, null, sql(`select extract(epoch from h.updated_at)::text as v from help_requests h join queue_items q on h.id::text = q.subject_id where q.id = ${cola(num) || 0}`)]);
    const conCaso = async (o) => { const z = fiesta(5, o); bien(await neg('fiestaLlegue', z, AQUI), 'llegué'); mover(z, 70); bien(await yo(z, 'nollego'), 'no llegó'); bien(await yo(z, 'revisar'), 'revisar'); return z; };
    f = await conCaso(); r = await decide(f, '50'); ok(r?.ok === false && /todo lo pagado \(\$200/.test(X.msg(r)) && quieto(f), 'a medias no: todo o nada mientras la fiesta siga abierta');
    bien(await decide(f, '200'), 'decide'); ok(est(f) === 'cancelled|no_llego' && op(f, 'cancelled_by') === 'admin' && todo(f) && caso(f) === 'resolved|nollego|0' && avisos(f, 'fiesta_caso_fin') === 1 && avisos(f, 'biz_fiesta_caso_fin') === 1, 'le da la razón al cliente: cancelada y vuelve todo, una vez');
    ok(sql(`select count(*) from audit_entries where action = 'transacciones.devolver' and target_id = ${X.deOp(f)}::text`) === '1', 'queda en la auditoría');
    f = await conCaso(); bien(await decide(f, null), 'sin monto'); ok(quieto(f), 'sin monto la fiesta sigue y el depósito no se mueve'); nega(await yo(f, 'cancelar'), 'lo decidido no se reabre'); mover(f, 250); bien(await neg('fiestaTerminar', f), 'terminó'); ok(est(f) === 'done|', 'y se cierra como cualquiera');
    f = noEsta(1500); sql(`update fiesta_dia set noshow_at = now() where operation_id = ${X.deOp(f)}`); bien(await yo(f, 'siestaba'), 'sí estaba'); bien(await decide(f, null), 'sin monto'); ok(est(f) === 'cancelled|no_estaba' && pago(f) === 'captured|0' && op(f, `details->>'perdio'`) === 'true', '«no estaba» confirmado: se cierra con su política');
    f = await conCaso(); sql(`update fiesta_dia set reply = 'no_voy', reply_at = now() where operation_id = ${X.deOp(f)}`); [a, b] = await Promise.all([decide(f, '200'), yo(f, 'cancelar')]); ok(todo(f) && est(f) === 'cancelled|no_llego' && caso(f) === 'resolved|nollego|0', 'el equipo y el cliente a la vez: una devolución');

    console.log('9 · De otro');
    f = fiesta(70); for (const q of ['nollego', 'cancelar', 'siestaba', 'termino', 'revisar']) { r = await accion(Eva.p, DIA, [f, q]); if (r?.ok === true) throw new Error('ASSERT otra persona pudo ' + q); }
    for (const k of Object.keys(ID)) { r = await accion(Eva.p, ID[k], [n, f, null]); if (r?.ok === true || r?.tel) throw new Error('ASSERT otra persona pudo ' + k); } r = await accion(c, DIA, [f, 'borrar']); ok(r?.ok === false && quieto(f), 'otra persona no puede nada, ni con el negocio ni con el cliente; un paso inventado tampoco');

    console.log('10 · A medias');
    f = fiesta(70); sql(`update operations set status = 'cancelled', cancelled_by = 'user', cancel_reason = 'no_llego', cancelled_at = now() - interval '6 minutes' where number = '${f}'`); a = fiesta(70); sql(`update operations set status = 'cancelled', cancelled_by = 'user', cancel_reason = 'tarde', details = details || '{"perdio":true}', cancelled_at = now() - interval '6 minutes' where number = '${a}'`);
    await barrido('fiestas'); await barrido('fiestas'); ok(todo(f) && pago(a) === 'captured|0', 'el barrido pide la que faltaba, una vez, y no toca la que se quedó el negocio');
    f = fiesta(70); sql(`update operations set status = 'cancelled', cancelled_by = 'user', cancel_reason = 'tarde', details = details || '{"perdio":false}', cancelled_at = now() - interval '6 minutes' where number = '${f}'`); await barrido('fiestas'); ok(todo(f), 'cancelada tarde viendo «gratis» y cobrada a la vez: también vuelve');

    console.log('11 · Las pantallas');
    f = fiesta(20); const g = fiesta(70); bien(await yo(g, 'nollego'), 'no llegó');
    for (const [nom, vp] of [['m', { width: 393, height: 852 }], ['d', { width: 1360, height: 900 }]]) {
      await c.setViewportSize(vp); await d.setViewportSize(vp); const ver = (p, re) => p.getByText(re).locator('visible=true').first().waitFor();
      await c.goto(B + `/fiesta/${f}`); await ver(c, /¿El salón está cerrado u ocupado\?/); await c.screenshot({ path: CAP + `fi1a-dia-cliente-${nom}.png`, fullPage: true });
      await c.goto(B + `/fiesta/${g}`); await ver(c, /Ya puedes cancelar/); await c.getByRole('button', { name: 'Cancelar porque no llegaron' }).click(); await ver(c, /Sí, cancelar la fiesta/); await c.screenshot({ path: CAP + `fi1a-dia-cancelar-${nom}.png`, fullPage: true });
      await d.goto(B + `/panel/${n}/hoy?det=fiesta:${g}`); await ver(d, /El cliente dice que no has llegado/); await ver(d, 'Voy en camino'); await d.screenshot({ path: CAP + `fi1a-dia-panel-${nom}.png`, fullPage: true });
    }
    await c.context().addCookies([{ name: 'tl_lang', value: 'en', url: B }]); await c.goto(B + `/fiesta/${g}`); r = await c.locator('body').innerText(); await c.screenshot({ path: CAP + 'fi1a-dia-en-d.png', fullPage: true }); ok(/Cancel because they did not come/.test(r) && !/no llegaron|Ya está todo/.test(r), 'en inglés, sin restos en español');
    console.log('OK fi1a-dia');
  } catch (e) { for (const [i, x] of br.contexts().entries()) for (const p of x.pages()) await p.screenshot({ path: CAP + `fi1a-dia-fallo-${i}.png` }).catch(() => {}); throw e;
  } finally {
    if (reg) sql(`update party_days set removed_at = now() where removed_at is null and operation_id in (select id from operations where number in (${reg})); update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where number in (${reg}) and status = 'confirmed'`);
    X.limpiar(); await br.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
