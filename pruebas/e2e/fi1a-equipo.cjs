// 23 dic (Fiestas · FI-1a, P3; decisión GO) · El equipo y los proveedores que cancelan, con el servidor real:
//   1. El equipo cancela: el negocio falló, sin culpa de nadie o con la política; cierra la que ya pasó; todo con motivo y auditoría.   2. Quién no puede: sin el permiso, lo suyo, lo de su negocio, con un caso abierto.
//   3. Dos canceladas en 90 días: baja en la lista y se abre un caso; la que canceló el equipo sin culpa no cuenta; una muy cerca de la fecha abre el caso con prioridad.   4. A la vez.   5. Pantallas.
// Las comprobaciones salen con «✓» (ok, de la base común).
const { chromium } = require('playwright');
const X = require('../lib/citas-negocio-base.cjs');
const { sql, ok, bien, accion, idDe, op, pago, salio, avisos, B, ENT } = X, CAP = ENT.S + '/cap/';

(async () => {
  const br = await chromium.launch(); let reg = ''; const negs = [];
  try {
    const Ana = await X.persona(br, 'Ana'), Dora = await X.persona(br, 'Dora'), c = Ana.p, d = Dora.p;
    const negocio = (k) => { const id = X.negocio('NEG-FIESTA', k, Dora).id; negs.push(id); sql(`insert into fiesta_settings (business_id, deposit_cents) values ('${id}', 20000) on conflict (business_id) do nothing`); return id; };
    const n = negocio('zeqa'), n2 = negocio('zeqb'), n3 = negocio('zeqc');
    const S = await (await br.newContext(X.TEL)).newPage(); await X.entrar(S, '5705550199'); await S.goto(B + '/admin/transacciones'); const staff = sql(`select id from users where phone = '+15705550199'`);
    await d.goto(B + `/panel/${n}/hoy`); await c.goto(B + '/');
    const EQ = idDe('fiestaEquipo', 'admin/acciones-fiestas'), CXN = idDe('fiestaCancelarNeg', 'acciones-fiesta'), CXC = idDe('fiestaAccion', 'fiesta/[num]/acciones'), NOCHE = idDe('decidirNoche', 'acciones-colas');
    const eq = (num, que, m = 'Los dos nos lo pidieron por teléfono.', p = S) => accion(p, EQ, [num, que, m]), cxNeg = (biz, num) => accion(d, CXN, [biz, num, 'Se nos juntó otra fiesta.']);
    const fiesta = (biz, dias, o = {}) => {
      const num = X.cita(biz, o.quien ?? Ana, '', dias * 1440, { dep: 20000, total: 90000, dur: 240, det: { k: 'fijo', e: 'quince', g: 40, donde: { k: 'local', t: '412 N Wyoming St', mi: null }, terms: { v: 2, pol: 'normal', cancel: 30, arrH: 24, arrD: 7, dep: 20000, ip: null } } });
      const F = 'F-' + (910000000 + Number(num.slice(2))); sql(`update operations set kind = 'party', pay_status = 'captured', number = '${F}', confirmed_at = now() - interval '10 days' where number = '${num}'; insert into party_days (business_id, city_id, day, source, operation_id) select business_id, city_id, (scheduled_at at time zone '${X.TZ}')::date, 'booking', id from operations where number = '${F}' on conflict do nothing`);
      reg += (reg ? ',' : '') + `'${F}'`; return F;
    };
    const est = (num) => op(num, `status || '|' || coalesce(cancelled_by, '') || '|' || coalesce(cancel_reason, '') || '|' || coalesce(details->>'perdio', '')`), todo = (num) => pago(num) === 'refunded|20000' && salio(num) === '1|20000', quieto = (num) => est(num) === 'confirmed|||' && pago(num) === 'captured|0' && salio(num) === '0|0';
    const aud = (num, a) => sql(`select count(*) from audit_entries where action = '${a}' and actor_id = '${staff}' and target_id = ${X.deOp(num)}::text`), baja = (biz) => sql(`select coalesce(baja_hasta > now() + interval '80 days', false) from fiesta_settings where business_id = '${biz}'`);
    const caso = (biz) => sql(`select coalesce(max(priority), '-') || '|' || count(*) from queue_items where queue = 'fcancela' and status = 'open' and business_id = '${biz}'`), diaLibre = (num) => sql(`select count(*) from party_days where operation_id = ${X.deOp(num)} and removed_at is null`) === '0';
    let f, r, a, b;

    console.log('1 · El equipo decide');
    f = fiesta(n, 40); bien(await eq(f, 'todo'), 'todo'); ok(est(f) === 'cancelled|admin|equipo|false' && todo(f) && diaLibre(f) && aud(f, 'fiestas.cancelar') === '1', 'sin culpa de nadie: vuelve todo, el día queda libre y va a la auditoría'); ok(avisos(f, 'fiesta_eq_cx') === 1 && avisos(f, 'biz_fiesta_eq_cx') === 1, 'los dos lo saben, con el motivo');
    f = fiesta(n, 10); bien(await eq(f, 'politica'), 'política'); ok(est(f) === 'cancelled|admin|equipo|true' && pago(f) === 'captured|0', 'con la política, a 10 días de una de 30: se queda con el negocio');
    f = fiesta(n, 40); bien(await eq(f, 'politica'), 'política'); ok(todo(f), 'con la política, a 40 días: vuelve todo'); ok(caso(n) === '-|0' && baja(n) !== 't', 'ninguna de esas le cuenta al negocio');
    f = fiesta(n, -1); bien(await eq(f, 'cerrar'), 'cerrar'); ok(op(f, 'status') === 'done' && pago(f) === 'captured|0' && aud(f, 'fiestas.cerrar') === '1' && avisos(f, 'fiesta_done') === 1, 'la que ya pasó se cierra sin mover dinero');

    console.log('2 · Quién no puede');
    f = fiesta(n, 40); for (const [q, m] of [['cerrar', undefined], ['borrar', undefined], ['todo', 'no']]) { r = await eq(f, q, m); if (r?.ok === true) throw new Error('ASSERT pasó ' + q); } ok(quieto(f), 'cerrar la que no ha pasado, un paso inventado o sin motivo: no');
    r = await eq(f, 'todo', undefined, d); ok(r?.ok === false && quieto(f), 'el dueño del negocio no puede usar la puerta del equipo'); r = await eq(f, 'todo', undefined, c); ok(r?.ok === false && quieto(f), 'ni la clienta');
    const suya = fiesta(n, 40, { quien: { id: staff, tel: '5705550199' } }); r = await eq(suya, 'todo'); ok(r?.ok === false && /tu cuenta/.test(X.msg(r)) && quieto(suya), 'su propia fiesta la decide otra persona');
    sql(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, wants, body, status) select 'H-' || nextval('help_request_number_seq'), id, business_id, city_id, user_id, 'nollego', 'devolver', 'x', 'escalated' from operations where number = '${f}'`); r = await eq(f, 'todo'); ok(r?.ok === false && /caso abierto/.test(X.msg(r)) && quieto(f), 'con un caso abierto, se decide el caso');

    console.log('3 · Los que cancelan');
    f = fiesta(n2, 60); bien(await cxNeg(n2, f), 'cancela'); ok(todo(f) && caso(n2) === '-|0' && baja(n2) !== 't', 'una sola, con tiempo: nada'); f = fiesta(n2, 50); bien(await cxNeg(n2, f), 'cancela'); ok(caso(n2) === 'normal|1' && baja(n2) === 't', 'la segunda en 90 días: caso para el equipo y baja en la lista');
    f = fiesta(n3, 5); bien(await cxNeg(n3, f), 'cancela'); ok(caso(n3) === 'alta|1' && baja(n3) !== 't', 'una a 5 días de la fecha: caso con prioridad, sin bajar por una sola'); f = fiesta(n3, 60); bien(await eq(f, 'falla'), 'falla'); ok(est(f) === 'cancelled|admin|negocio|false' && todo(f) && caso(n3) === 'alta|1' && baja(n3) === 't', 'la que el equipo cancela porque el negocio falló sí cuenta');
    // Dos a la vez, en días distintos: las dos cuentan. Y una que no cuenta no reabre el caso ya cerrado.
    const n4 = negocio('zeqd'), f1 = fiesta(n4, 60), f2 = fiesta(n4, 70); [a, b] = await Promise.all([eq(f1, 'falla'), eq(f2, 'falla')]); bien(a, 'falla 1'); bien(b, 'falla 2'); ok(caso(n4) === 'normal|1' && baja(n4) === 't', 'dos a la vez, en días distintos: cuentan las dos');
    sql(`update queue_items set status = 'decided', decided_at = now() where queue = 'fcancela' and status = 'open' and business_id = '${n4}'`); f = fiesta(n4, 80); sql(`update operations set details = details || '{"visit": true}'::jsonb where number = '${f}'`); bien(await cxNeg(n4, f), 'cancela la visita'); ok(caso(n4) === '-|0', 'cancelar una visita no reabre el caso');
    f = fiesta(n4, 90); sql(`update operations set status = 'pending', confirmed_at = null where number = '${f}'`); r = await eq(f, 'falla'); ok(r?.ok === false && op(f, 'status') === 'pending', 'la que el negocio no había confirmado no se le puede cargar'); bien(await eq(f, 'todo'), 'todo');
    f = fiesta(n2, 45); r = await accion(c, CXC, [f, 'cancelar', 0]); bien(r, 'cancela la clienta'); ok(sql(`select count(*) from operations o where o.business_id = '${n2}' and o.cancel_reason in ('negocio', 'no_llego')`) === '2', 'la que cancela la clienta no le cuenta');

    // En la lista: el mismo negocio, con la baja puesta y quitada (los dos sin Pro y en la misma ciudad).
    const lugar = async () => { const L = []; for (let i = 1; i <= 8; i++) { await c.goto(B + `/c/fiestas?orden=top&p=${i}`); for (const h of await c.locator('a[href^="/n/"]').evaluateAll((x) => x.map((y) => y.getAttribute('href').split(/[?#]/)[0].slice(3)))) if (!L.includes(h)) L.push(h); } return [n2, n].map((x) => L.indexOf(x)); };
    for (const x of [n2, n]) sql(`update businesses set geo = (select center from cities where id = 'hzl') where id = '${x}'; insert into business_stats_cache (business_id, rating_avg) values ('${x}', ${x === n2 ? 5 : 4}) on conflict (business_id) do update set rating_avg = excluded.rating_avg`); const [conBaja, otro] = await lugar(); sql(`update fiesta_settings set baja_hasta = null where business_id = '${n2}'`); const [sin] = await lugar();
    ok(sin >= 0 && otro >= 0 && conBaja > sin && conBaja > otro, `en la lista sale más abajo mientras dura (${sin} → ${conBaja})`); sql(`update fiesta_settings set baja_hasta = now() + interval '89 days' where business_id = '${n2}'`);

    console.log('4 · A la vez');
    for (let i = 0; i < 3; i++) { f = fiesta(n, 40); [a, b] = await Promise.all([eq(f, 'todo'), cxNeg(n, f)]); ok([a, b].filter((z) => z?.ok).length === 1 && todo(f), `el equipo y el negocio: gana uno (${a?.ok ? 'equipo' : 'negocio'}) y una devolución`); }

    console.log('5 · Las pantallas');
    const q = sql(`select id from queue_items where queue = 'fcancela' and status = 'open' and business_id = '${n2}'`); f = fiesta(n, 35); const cx = fiesta(n, 33); bien(await eq(cx, 'todo'), 'todo');
    for (const [nom, vp] of [['m', { width: 393, height: 852 }], ['d', { width: 1360, height: 900 }]]) {
      await S.setViewportSize(vp); await c.setViewportSize(vp); const ver = (p, t) => p.getByText(t).locator('visible=true').first().waitFor({ timeout: 12000 });
      await S.goto(B + `/admin/colas?cola=fcancela&caso=${q}`); await ver(S, 'CADA FIESTA'); await ver(S, 'Sale más abajo'); if (nom === 'd') { await ver(S, /2 fiestas ya confirmadas en 90 días, o canceló una a menos de 14 días/); } await S.screenshot({ path: CAP + `fi1a-equipo-cola-${nom}.png`, fullPage: true });
      await S.goto(B + `/admin/transacciones?q=${f}`); await S.getByRole('button', { name: 'Cancelar fiesta' }).locator('visible=true').first().click(); await ver(S, /Sin culpa de nadie/); await S.screenshot({ path: CAP + `fi1a-equipo-tx-${nom}.png` });
      await c.goto(B + `/fiesta/${cx}`); await ver(c, 'El equipo de To\'Latino la canceló'); await c.screenshot({ path: CAP + `fi1a-equipo-cliente-${nom}.png`, fullPage: true });
    }
    bien(await accion(S, NOCHE, [q, true, 'Canceló varias fiestas ya confirmadas.']), 'pausar'); ok(sql(`select modules_off ? 'svc' from businesses where id = '${n2}'`) === 't' && caso(n2) === '-|0', 'pausar quita «Pedir fecha» y cierra el caso');
    console.log('OK fi1a-equipo');
  } catch (e) { for (const [i, x] of br.contexts().entries()) for (const p of x.pages()) await p.screenshot({ path: CAP + `fi1a-equipo-fallo-${i}.png` }).catch(() => {}); throw e;
  } finally {
    if (reg) sql(`update party_days set removed_at = now() where removed_at is null and operation_id in (select id from operations where number in (${reg})); update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where number in (${reg}) and status = 'confirmed'`);
    for (const id of negs) sql(`update queue_items set status = 'decided', decided_at = now() where queue = 'fcancela' and status = 'open' and business_id = '${id}'; update fiesta_settings set baja_hasta = null where business_id = '${id}'`);
    X.limpiar(); await br.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
