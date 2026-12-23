// 24 dic (Fiestas · FI-1a, P4) · retener_fiesta_dias con el reloj movido: a los 30 días de la fecha sale lo personal de la fiesta (nota, calle, motivos, dirección de internet), termine como termine;
//   con una ayuda, un caso de soporte o una disputa abierta, espera. Queda lo demás. Y lo que se escribe hoy no se copia donde no se puede borrar. También: las dos pantallas después.
const { chromium } = require('playwright');
const X = require('../lib/citas-negocio-base.cjs');
const { tarjeta } = require('../lib/negocio-nuevo.cjs');
const { sql, ok, bien, accion, idDe, op, B, ENT, RUN } = X, CAP = ENT.S + '/cap/';

(async () => {
  const br = await chromium.launch(), hechas = []; const base = Date.now() % 1e9, TK = (i) => `TK-9${base}${i}`;
  try {
    const Ana = await X.persona(br, 'Ana'), Dora = await X.persona(br, 'Dora'), c = Ana.p, d = Dora.p, pm = tarjeta(Ana.tel);
    const n = X.negocio('NEG-FIESTA', 'zfdatos', Dora).id, svc = X.servicio(n, 'fijo', 90000);
    sql(`insert into fiesta_settings (business_id, deposit_cents, events_per_day) values ('${n}', 20000, 9) on conflict (business_id) do update set deposit_cents = 20000, events_per_day = 9`);
    const PEDIR = idDe('pedirFechaAccion', 'fiesta/acciones'), RESP = idDe('fiestaResponder', 'acciones-fiesta'), CXN = idDe('fiestaCancelarNeg', 'acciones-fiesta');
    await d.goto(B + `/panel/${n}/hoy`); await c.goto(B + '/');
    const dia = sql(`select ((now() at time zone '${X.TZ}')::date + 5)::text`);
    const pide = async () => { const r = bien(await accion(c, PEDIR, [n, { svc, day: dia, m: 1080, e: 'quince', g: 40, nota: 'Nota privada', visto: { total: 90000, deposito: 20000 }, vistoCancel: 30, pm, clave: require('crypto').randomUUID() }]), 'pedir'); hechas.push(r.numero); return r.numero; };
    const hace = (f, dias) => sql(`update operations set scheduled_at = now() - interval '${dias} days', details = jsonb_set(details, '{donde}', '{"k":"casa","t":"9 Calle Privada","id":"7","mi":2}') where number = '${f}'`);
    const queda = (f) => sql(`select concat_ws('|', (customer_note is not null)::int, (details->'donde' ? 't')::int, (details->'donde' ? 'id')::int, (details ? 'motivoNeg' or details ? 'motivoEq')::int, (coalesce(details->'terms'->>'ip', '') <> '')::int) from operations where number = '${f}'`);
    const TODO = '1|1|1|1|1', NADA = '0|0|0|0|0', barre = () => X.barrido('retenciones');

    console.log('1 · Se escribe en un solo sitio');
    const f = await pide(); bien(await accion(d, RESP, [n, f, 'confirmar']), 'confirmar'); bien(await accion(d, CXN, [n, f, 'Motivo a mano']), 'cancelar');
    ok(op(f, `details->>'motivoNeg'`) === 'Motivo a mano' && sql(`select count(*) from operation_events where operation_id = ${X.deOp(f)} and note::text like '%Motivo a mano%'`) === '0', 'el motivo no se copia a la línea de tiempo');
    ok(sql(`select count(*) || '|' || count(accepted_ip) from written_totals where operation_id = ${X.deOp(f)}`) === '1|0', 'ni la dirección de internet al acuerdo aceptado');

    ok(sql(`select count(*) || '|' || count(*) filter (where body like '%Motivo a mano%') from notifications where tpl = 'fiesta_biz_cx' and ref_id = '${f}'`) === '1|0', 'ni el motivo al aviso: se lee en la app');

    console.log('2 · A los 30 días, no antes');
    sql(`update operations set details = jsonb_set(details, '{terms,ip}', '"203.0.113.9"') where number = '${f}'`);
    hace(f, 29); await barre(); ok(queda(f) === TODO, 'retener_fiesta_dias (30): a los 29 días sigue todo');
    const dinero = op(f, `status || '|' || total_cents || '|' || (details->'terms'->>'cancel') || '|' || (details->'donde'->>'mi')`);
    sql(`update operations set scheduled_at = now() - interval '31 days' where number = '${f}'`); await barre(); ok(queda(f) === NADA, 'a los 31, nada personal'); ok(op(f, `status || '|' || total_cents || '|' || (details->'terms'->>'cancel') || '|' || (details->'donde'->>'mi')`) === dinero, 'quedan el estado, el dinero, la política y las millas');

    console.log('3 · Termine como termine, y lo abierto espera');
    const llena = async (est) => { const x = await pide(); hace(x, 31); sql(`update operations set status = '${est}', details = jsonb_set(details, '{terms,ip}', '"203.0.113.9"') || '{"motivoEq":"a mano"}' where number = '${x}'`); return x; };
    const [viva, ayuda, caso, disputa] = [await llena('done'), await llena('done'), await llena('done'), await llena('done')];
    sql(`update operations set status = 'confirmed' where number = '${viva}'`);
    sql(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, wants, body, status) select 'H-' || nextval('help_request_number_seq'), id, business_id, city_id, user_id, 'nollego', 'devolver', 'x', 'open' from operations where number = '${ayuda}'`);
    sql(`insert into support_cases (number, user_id, city_id, topic, operation_id, sla_due_at) select '${TK(1)}', user_id, city_id, 'pedido', id, now() from operations where number = '${caso}'`);
    sql(`insert into disputes (stripe_dispute_id, business_id, city_id, operation_id, amount_cents, status, simulated) select 'dp_fd_${RUN}', business_id, city_id, id, 100, 'needs_response', true from operations where number = '${disputa}'`);
    // Un caso unido a otro que sigue abierto, aunque el que quedó no nombre la fiesta.
    const unida = await llena('done'); sql(`insert into support_cases (number, user_id, city_id, topic, sla_due_at) select '${TK(2)}', user_id, city_id, 'pedido', now() from operations where number = '${unida}'; insert into support_cases (number, user_id, city_id, topic, operation_id, sla_due_at, status, merged_into_id) select '${TK(3)}', user_id, city_id, 'pedido', id, now(), 'merged', (select id from support_cases where number = '${TK(2)}') from operations where number = '${unida}'`);
    await barre(); ok(queda(viva) === NADA, 'la que nunca se cerró, también'); for (const [x, q] of [[ayuda, 'una ayuda'], [caso, 'un caso de soporte'], [disputa, 'una disputa'], [unida, 'un caso unido a otro']]) ok(queda(x) === TODO, `con ${q} abierta, espera`);
    sql(`update help_requests set status = 'resolved', resolved_at = now() where operation_id = ${X.deOp(ayuda)}; update support_cases set status = 'resolved', resolved_at = now(), resolved_by = 'staff' where number in ('${TK(1)}', '${TK(2)}'); update disputes set status = 'lost', closed_at = now() where operation_id = ${X.deOp(disputa)}`);
    await barre(); for (const x of [ayuda, caso, disputa, unida]) if (queda(x) !== NADA) throw new Error('ASSERT decidida y no salió: ' + queda(x)); ok(true, 'decididas, salen');

    console.log('4 · Las pantallas después');
    for (const [nom, vp] of [['m', { width: 393, height: 852 }], ['d', { width: 1360, height: 900 }]]) {
      await c.setViewportSize(vp); await c.goto(B + `/fiesta/${f}`); await c.getByText('Dirección borrada').first().waitFor(); await c.getByText(/canceló la fecha/).first().waitFor();
      const t = await c.locator('body').innerText(); ok(!/Calle Privada|Nota privada|Motivo a mano|undefined|«»/.test(t), `${nom}: dice quién canceló, sin lo borrado`); await c.screenshot({ path: CAP + `fi1a-datos-${nom}.png` });
    }
  } finally {
    if (hechas.length) { const L = hechas.map((x) => `'${x}'`).join(','), I = `(select id from operations where number in (${L}))`; sql(`update party_days set removed_at = now() where removed_at is null and operation_id in ${I}; delete from disputes where operation_id in ${I}; update support_cases set status = 'resolved', resolved_at = now(), resolved_by = 'staff' where number in ('${TK(1)}', '${TK(2)}') and status <> 'resolved'; update help_requests set status = 'resolved', resolved_at = coalesce(resolved_at, now()) where operation_id in ${I}; update operations set status = 'cancelled' where number in (${L}) and status in ('pending', 'change_proposed', 'confirmed')`); }
    X.limpiar(); await br.close();
  }
  console.log('✓ fi1a-datos');
})().catch((e) => { console.error(e); process.exit(1); });
